// Fleet Console controller:
// 1. API client & wire logger (api, logExchange, checkHealth)
// 2. Telemetry, roster & record rendering (renderMetrics, renderRoster, selectVehicle, renderRecord)
// 3. Exact VIN lookup & sample seeding (lookup, seed)
// 4. Register/Edit/Delete dialogs & 3D garage bindings (openForm, serializeForm, save, removeVehicle, startGarage)
import { icon } from './icons.js?v=3';
import { samples, paints, bodyStyle } from './presets.js?v=3';

const byId = id => document.getElementById(id);
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const fields = [
  ['vin', 'VIN'], ['manufacturerName', 'Manufacturer'], ['modelName', 'Model name'],
  ['modelYear', 'Model year'], ['horsePower', 'Horsepower'], ['purchasePrice', 'Purchase price (USD)'],
  ['fuelType', 'Fuel type'], ['description', 'Description'],
];
const numerical = new Set(['modelYear', 'horsePower', 'purchasePrice']);
let fleet = [];
let loaded = false;
let loadError = '';
let selected = samples[0];
let garage;
let paint = paints[0][1];
let view = 'exterior';
let cutaway = false;
let editingVin = null;
let deletingVin = null;
let seeding = false;
let seedInterrupted = false;
let noticeTimer;
let lookupSequence = 0;
let refreshSequence = 0;

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = value;
  return node;
}

function endpoint(vin) { return '/vehicle/' + encodeURIComponent(vin); }

function notify(message) {
  clearTimeout(noticeTimer);
  byId('notice').textContent = message;
  byId('notice').hidden = false;
  noticeTimer = setTimeout(() => { byId('notice').hidden = true; }, 4200);
}

function logExchange(method, path, status, duration, sent, received) {
  const row = element('details', 'log-entry');
  const summary = element('summary');
  summary.append(element('span', 'method', method), element('span', 'endpoint', path),
    element('span', 'count', status), element('span', 'duration', duration + ' ms'));
  const bodies = element('div', 'log-body');
  for (const [label, raw] of [['Request body', sent], ['Response body', received]]) {
    const column = element('div');
    column.append(element('h3', '', label), element('pre', '', raw || '(empty body)'));
    bodies.append(column);
  }
  row.append(summary, bodies);
  const list = byId('log-list');
  list.prepend(row);
  if (list.children.length > 60) list.lastElementChild.remove();
  byId('log-count').textContent = list.children.length;
}

// Keep the original request and response text so the inspector shows decimal
// scale, server error envelopes, and the empty DELETE response exactly as sent.
async function api(method, path, body) {
  const started = performance.now();
  let response, raw;
  try {
    response = await fetch(path, {
      method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body, cache: 'no-store',
    });
    raw = await response.text();
  } catch {
    const duration = Math.round(performance.now() - started);
    logExchange(method, path, 'Network', duration, body, '');
    throw Object.assign(new Error('Could not reach the vehicle service.'), { duration });
  }
  const duration = Math.round(performance.now() - started);
  logExchange(method, path, response.status, duration, body, raw);
  let data = null;
  if (raw) {
    try { data = JSON.parse(raw); } catch { /* Keep non-JSON HTTP errors in the wire log. */ }
  }
  if (!response.ok || (raw && data === null)) {
    const message = data?.message || (response.ok ? 'The service returned an unexpected response.' : response.statusText || 'Request failed.');
    throw Object.assign(new Error(message), { status: response.status, duration, data });
  }
  return { data, status: response.status, duration };
}

function showLog() {
  byId('wire-log').open = true;
  byId('wire-log').querySelector('summary').focus();
}

async function checkHealth() {
  const health = byId('health');
  try {
    const { data } = await api('GET', '/health');
    if (data.status !== 'UP') throw new Error('Service unavailable');
    health.classList.add('online');
    health.lastElementChild.textContent = data.database + ' online';
  } catch {
    health.classList.remove('online');
    health.lastElementChild.textContent = 'Service offline';
  }
}

function renderMetrics() {
  byId('roster-count').textContent = loaded ? fleet.length : '—';
  byId('metric-count').textContent = loaded ? String(fleet.length).padStart(2, '0') : '—';
  // Each validated price fits in 12 decimal digits. Sum integer cents before formatting.
  const cents = fleet.reduce((total, car) => total + Math.round(car.purchasePrice * 100), 0);
  byId('metric-value').textContent = loaded ? currency.format(cents / 100) : '—';
  const average = fleet.length ? fleet.reduce((total, car) => total + car.horsePower, 0) / fleet.length : 0;
  byId('metric-power').textContent = loaded ? Math.round(average).toLocaleString('en-US') : '—';
}

function renderRoster() {
  const demos = loaded && fleet.length === 0;
  const needle = byId('filter').value.trim().toLowerCase();
  const source = demos ? samples : fleet;
  const matches = source.filter(car =>
    [car.vin, car.manufacturerName + ' ' + car.modelName].some(value => value.toLowerCase().includes(needle)));
  const list = byId('roster-list');
  const fragment = document.createDocumentFragment();
  for (const car of matches) {
    const row = element('button', 'roster-row');
    const active = car.vin === selected.vin;
    row.setAttribute('aria-pressed', String(active));
    row.setAttribute('aria-label', (demos ? 'Preview ' : 'Inspect ') + car.manufacturerName + ' ' + car.modelName + ', ' + car.vin);
    const mark = element('span', 'row-mark');
    mark.append(icon(bodyStyle(car)));
    const text = element('span', 'row-body');
    text.append(element('span', 'row-make', car.manufacturerName), element('span', 'row-title', car.modelName));
    row.append(mark, text);
    if (active) {
      const arrow = element('span', 'row-arrow');
      arrow.append(icon('chevron'));
      row.append(arrow);
    }
    row.addEventListener('click', () => {
      selectVehicle(car);
      // The list is re-rendered to update aria-pressed and the focus marker.
      list.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
    const li = element('li');
    li.append(row);
    fragment.append(li);
  }
  list.replaceChildren(fragment);
  const status = byId('roster-status');
  status.textContent = loadError || (!loaded ? 'Loading fleet…' : !matches.length && needle
    ? 'No matches for this filter.' : demos ? 'No registered vehicles.' : '');
  status.hidden = !status.textContent;
  byId('roster-label').hidden = !demos;
  byId('seed').hidden = !(demos || seedInterrupted || seeding);
  byId('seed').disabled = seeding || !loaded;
  byId('seed').querySelector('span').textContent = seeding ? 'Seeding sample fleet…' : seedInterrupted ? 'Resume sample fleet' : 'Seed sample fleet';
  byId('retry-fleet').hidden = !loadError;
}

function selectVehicle(car) {
  if (selected.vin !== car.vin) byId('lookup-result').hidden = true;
  selected = car;
  byId('view-source').textContent = car.id ? 'Registered vehicle' : 'Studio preview';
  byId('scene-make').textContent = car.manufacturerName;
  byId('scene-model').textContent = car.modelName;
  byId('register-preview').hidden = Boolean(car.id);
  byId('edit').hidden = byId('delete').hidden = !car.id;
  garage?.setVehicle(car);
  garage?.setPaint(paint);
  garage?.setCutaway(cutaway);
  renderRecord();
  renderRoster();
}

function renderRecord() {
  const spec = element('dl', 'spec');
  function add(label, value, className = '', mono = false) {
    const pair = element('div', className);
    const dd = element('dd', mono ? 'mono' : '', value);
    pair.append(element('dt', '', label), dd);
    spec.append(pair);
    return dd;
  }
  add('Model year', selected.modelYear, '', true);
  add('Horsepower', selected.horsePower.toLocaleString('en-US') + ' HP', '', true);
  add('Fuel type', selected.fuelType);
  add('Purchase price', currency.format(selected.purchasePrice), '', true);
  add('VIN', selected.vin, 'wide', true);
  if (selected.id) add('Vehicle ID', selected.id, 'wide', true);
  add('Description', selected.description, 'full');
  byId('specifications').replaceChildren(spec);
}

async function refreshFleet(preferredVin) {
  const sequence = ++refreshSequence;
  try {
    const { data } = await api('GET', '/vehicle');
    if (sequence !== refreshSequence) return;
    fleet = data;
    loaded = true;
    loadError = '';
    const current = fleet.find(car => car.vin === (preferredVin || selected.vin));
    selectVehicle(current || fleet[0] || (!selected.id ? selected : samples[0]));
  } catch (error) {
    if (sequence !== refreshSequence) return;
    loadError = error.message;
    renderRoster();
  }
  renderMetrics();
}

function showLookup(result, message) {
  const box = byId('lookup-result');
  const badge = element('span', 'http-badge', (result.status ? 'HTTP ' + result.status : 'Network') + ' · ' + result.duration + ' ms');
  box.replaceChildren(badge, document.createTextNode(message));
  box.hidden = false;
}

async function lookup(event) {
  event.preventDefault();
  const vin = byId('lookup-vin').value.trim();
  if (!vin) {
    byId('lookup-vin').setCustomValidity('Enter a VIN to look up.');
    byId('lookup-vin').reportValidity();
    return;
  }
  const sequence = ++lookupSequence;
  const submit = byId('lookup').querySelector('button');
  submit.disabled = true;
  try {
    const result = await api('GET', endpoint(vin));
    if (sequence !== lookupSequence) return;
    selectVehicle(result.data);
    // A record may have been registered by a different client since the list loaded.
    const index = fleet.findIndex(car => car.id === result.data.id && car.vin === result.data.vin);
    if (index < 0) {
      await refreshFleet(result.data.vin);
    } else {
      fleet[index] = result.data;
      renderMetrics();
      renderRoster();
    }
    if (sequence !== lookupSequence) return;
    showLookup(result, result.data.vin + ' · ' + result.data.manufacturerName + ' ' + result.data.modelName);
    chooseView('exterior');
    byId('studio-heading').scrollIntoView({ block: 'nearest' });
  } catch (error) {
    if (sequence === lookupSequence) showLookup(error, error.message);
  } finally {
    if (sequence === lookupSequence) submit.disabled = false;
  }
}

async function seed() {
  if (seeding) return;
  seeding = true;
  renderRoster();
  const preferred = selected.vin;
  const existing = new Set(fleet.map(car => car.vin));
  try {
    for (const sample of samples) {
      if (existing.has(sample.vin)) continue;
      try {
        await api('POST', '/vehicle', JSON.stringify(sample));
      } catch (error) {
        // Another client can seed the same preset between the list and insert.
        if (error.status !== 409) throw error;
      }
    }
    seedInterrupted = false;
    notify('Sample fleet is ready.');
  } catch (error) {
    seedInterrupted = true;
    notify(error.message);
  } finally {
    seeding = false;
    await refreshFleet(preferred);
  }
}

function buildForm() {
  const grid = byId('form-fields');
  for (const [name, label] of fields) {
    const wrapper = element('div', 'form-field' + (name === 'vin' || name === 'description' ? ' full' : ''));
    const caption = element('label', '', label);
    caption.htmlFor = 'input-' + name;
    const input = element(name === 'description' ? 'textarea' : 'input');
    input.id = caption.htmlFor;
    input.name = name;
    input.required = true;
    if (numerical.has(name)) input.inputMode = name === 'purchasePrice' ? 'decimal' : 'numeric';
    if (numerical.has(name) || name === 'vin') input.className = 'mono';
    if (name === 'vin') { input.autocomplete = 'off'; input.spellcheck = false; }
    const hint = element('span', 'field-error');
    hint.id = 'error-' + name;
    hint.hidden = true;
    input.setAttribute('aria-describedby', hint.id);
    wrapper.append(caption, input, hint);
    grid.append(wrapper);
  }
  for (const car of samples) {
    const button = element('button', '', car.manufacturerName + ' ' + car.modelName);
    button.type = 'button';
    button.addEventListener('click', () => fillForm(car));
    byId('preset-buttons').append(button);
  }
}

function clearFormErrors() {
  byId('form-errors').hidden = true;
  for (const [name] of fields) {
    byId('input-' + name).removeAttribute('aria-invalid');
    byId('error-' + name).hidden = true;
  }
}

function fillForm(car) {
  clearFormErrors();
  for (const [name] of fields) {
    byId('input-' + name).value = name === 'purchasePrice' && car[name] != null
      ? car[name].toFixed(2) : car[name] ?? '';
  }
}

function openForm(car = {}, edit = false) {
  editingVin = edit ? car.vin : null;
  byId('quick-presets').hidden = edit;
  byId('drawer-title').textContent = edit ? 'Edit vehicle' : 'Register vehicle';
  byId('submit-form').textContent = edit ? 'Save changes' : 'Register vehicle';
  fillForm(car);
  byId('drawer').showModal();
  byId('input-vin').focus();
}

function serializeForm() {
  // Preserve the user's decimal token all the way to BigDecimal, including
  // extra fractional digits that the server must reject with a field error.
  const properties = [];
  const jsonNumber = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
  for (const [name] of fields) {
    const input = byId('input-' + name).value;
    let value = JSON.stringify(input);
    if (numerical.has(name)) {
      const token = input.trim();
      value = !token ? 'null' : jsonNumber.test(token) ? token : JSON.stringify(token);
    }
    properties.push(JSON.stringify(name) + ':' + value);
  }
  return '{' + properties.join(',') + '}';
}

function showFormErrors(error) {
  byId('form-errors').textContent = (error.status ? 'HTTP ' + error.status + ' · ' : '') + error.message;
  byId('form-errors').hidden = false;
  let first;
  const errors = error.data?.errors || [];
  for (const issue of errors) {
    const input = byId('input-' + issue.field);
    if (!input || !fields.some(([name]) => name === issue.field)) continue;
    first ??= input;
    input.setAttribute('aria-invalid', 'true');
    const hint = byId('error-' + issue.field);
    hint.textContent = hint.hidden ? issue.message : hint.textContent + ' ' + issue.message;
    hint.hidden = false;
  }
  if (first) first.focus();
}

function lockDialog(dialog, busy) {
  for (const control of dialog.querySelectorAll('button, input, textarea')) control.disabled = busy;
  dialog.setAttribute('aria-busy', String(busy));
}

async function save(event) {
  event.preventDefault();
  const drawer = byId('drawer');
  if (drawer.getAttribute('aria-busy') === 'true') return;
  clearFormErrors();
  lockDialog(drawer, true);
  try {
    const { data } = await api(editingVin ? 'PUT' : 'POST', editingVin ? endpoint(editingVin) : '/vehicle', serializeForm());
    const index = fleet.findIndex(car => car.id === data.id);
    if (index >= 0) fleet[index] = data;
    else fleet.push(data);
    selectVehicle(data);
    renderMetrics();
    lockDialog(drawer, false);
    drawer.close();
    notify(editingVin ? 'Vehicle updated.' : 'Vehicle registered.');
    await refreshFleet(data.vin);
  } catch (error) {
    lockDialog(drawer, false);
    showFormErrors(error);
  }
}

function confirmDelete() {
  deletingVin = selected.vin;
  byId('delete-description').textContent = selected.manufacturerName + ' ' + selected.modelName + ' (' + deletingVin + ') will be removed from the fleet.';
  byId('delete-error').hidden = true;
  byId('confirm-delete').showModal();
}

async function removeVehicle() {
  const dialog = byId('confirm-delete');
  if (dialog.getAttribute('aria-busy') === 'true') return;
  lockDialog(dialog, true);
  try {
    await api('DELETE', endpoint(deletingVin));
    fleet = fleet.filter(car => car.vin !== deletingVin);
    selectVehicle(fleet[0] || samples[0]);
    renderMetrics();
    lockDialog(dialog, false);
    dialog.close();
    notify('Vehicle deleted.');
    await refreshFleet();
  } catch (error) {
    lockDialog(dialog, false);
    byId('delete-error').textContent = (error.status ? 'HTTP ' + error.status + ' · ' : '') + error.message;
    byId('delete-error').hidden = false;
  }
}

function chooseView(next) {
  view = next;
  garage?.setView(next);
  for (const button of byId('view-presets').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === next));
  }
}

async function startGarage() {
  try {
    const { createGarage } = await import('./garage3d.js?v=3');
    garage = await createGarage(byId('scene'));
    garage.setVehicle(selected);
    garage.setPaint(paint);
    garage.setCutaway(cutaway);
    garage.setView(view);
    byId('scene-message').hidden = true;
  } catch {
    byId('scene-message').textContent = '3D view unavailable. Enable WebGL 2 in your browser to inspect the model.';
    for (const control of document.querySelectorAll('.studio button, .studio select')) control.disabled = true;
    document.querySelector('.stage-footer').hidden = true;
  }
}

document.querySelectorAll('[data-icon]').forEach(node => node.replaceWith(icon(node.dataset.icon)));
for (const [label, color] of paints) {
  const swatch = element('button', 'swatch');
  swatch.title = label;
  swatch.setAttribute('aria-label', label);
  swatch.setAttribute('aria-pressed', String(color === paint));
  const chip = element('span');
  chip.style.backgroundColor = color;
  swatch.append(chip);
  swatch.addEventListener('click', () => {
    paint = color;
    garage?.setPaint(color);
    for (const item of byId('swatches').children) item.setAttribute('aria-pressed', String(item === swatch));
  });
  byId('swatches').append(swatch);
}
for (const button of byId('view-presets').querySelectorAll('button')) {
  button.addEventListener('click', () => chooseView(button.dataset.view));
}
byId('cutaway').addEventListener('click', () => {
  cutaway = !cutaway;
  byId('cutaway').setAttribute('aria-pressed', String(cutaway));
  garage?.setCutaway(cutaway);
});
byId('lookup').addEventListener('submit', lookup);
byId('lookup-vin').addEventListener('input', event => event.target.setCustomValidity(''));
byId('filter').addEventListener('input', renderRoster);
byId('seed').addEventListener('click', seed);
byId('retry-fleet').addEventListener('click', () => { checkHealth(); refreshFleet(); });
byId('wire-link').addEventListener('click', showLog);
byId('new-vehicle').addEventListener('click', () => openForm());
byId('register-preview').addEventListener('click', () => openForm(selected));
byId('edit').addEventListener('click', () => openForm(selected, true));
byId('close-drawer').addEventListener('click', () => byId('drawer').close());
byId('cancel-form').addEventListener('click', () => byId('drawer').close());
byId('vehicle-form').addEventListener('submit', save);
byId('delete').addEventListener('click', confirmDelete);
byId('cancel-delete').addEventListener('click', () => byId('confirm-delete').close());
byId('do-delete').addEventListener('click', removeVehicle);
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('cancel', event => { if (dialog.getAttribute('aria-busy') === 'true') event.preventDefault(); });
}
buildForm();
selectVehicle(selected);
checkHealth();
refreshFleet();
startGarage();
