// Small, local interface symbols. Vehicle records are always rendered with textContent.
const symbols = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  enter: '<path d="M20 5v9H5m5-5-5 5 5 5"/>',
  terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="m6.5 9 3 3-3 3M13 15h4"/>',
  fleet: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  valuation: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 10v4m12-4v4"/>',
  gauge: '<path d="M3.5 17a9 9 0 1 1 17 0M6 14h1m1-6 1 1m7-1-1 1m3 5h-1m-5 1 3.5-5"/><circle cx="12" cy="16" r="1"/>',
  filter: '<path d="M3 6h18M6 12h12m-9 6h6"/>',
  list: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 8h1m3 0h6M7 12h1m3 0h6M7 16h1m3 0h6"/>',
  cube: '<path d="m12 2.5 9 5v9l-9 5-9-5v-9zM3 7.5l9 5 9-5m-9 5v9m-4.5-16.5 9 5"/>',
  car: '<path d="M2 15v-3l3-1 3.5-4h6l4 4 3 1v3h-2m-4 0h-7m-4 0H2"/><circle cx="6.5" cy="15.5" r="2"/><circle cx="17.5" cy="15.5" r="2"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.1"/><path d="m3.7 9 6.5 1.9m10.1-1.9-6.5 1.9M12 14v7"/>',
  chassis: '<rect x="7" y="2.5" width="10" height="19" rx="4"/><path d="m8.5 7 1 3h5l1-3M8.5 17l1-3h5l1 3"/>',
  orbit: '<ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-30 12 12)"/><circle cx="12" cy="12" r="2"/>',
  zoom: '<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 5v4"/>',
  layers: '<path d="m12 3 9.5 5-9.5 5-9.5-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  refresh: '<path d="M20 5v5h-5M4 19v-5h5m10.2-5.5a7.5 7.5 0 0 0-13-2m-1.4 9a7.5 7.5 0 0 0 13 2"/>',
  spec: '<rect x="4.5" y="3" width="15" height="18" rx="2"/><path d="M8.5 7h7m-7 5h7m-7 5h4"/>',
  edit: '<path d="m4 15 11-11a2.3 2.3 0 0 1 3.3 0l1.7 1.7a2.3 2.3 0 0 1 0 3.3L9 20l-6 1zM14 6l4 4"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7"/>',
};

const silhouettes = {
  coupe: 'M2 15v-3l5-2 5-4 7-.5 6 4 6 1.6 1 4h-3m-5 0H11m-5 0H2M12 7l-3 3h12l-4-3',
  sedan: 'M2 15v-3l5-2 3.5-4.5h10L25 10l6 1.5 1 3.5h-3m-5 0H11m-5 0H2M12 7.2 9.5 10H22l-2.5-2.8M15 7v3',
  suv: 'M2 15V8l2-2.8h17L25 9.5l6 2V15h-2m-5 0H11m-5 0H2M6 7v3h16l-3-3M12 7v3',
  hypercar: 'M2 15v-2.8L8 10l6-4h6l6 4.2 5 2 1 2.8h-3m-5 0H11m-5 0H2M12 9.5l3-2h4l3.5 2.5M2 9.5h5',
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const body = silhouettes[name];
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', body ? '0 0 34 22' : '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.innerHTML = body
    ? '<path d="' + body + '"/><circle cx="8.5" cy="15" r="2.5"/><circle cx="26.5" cy="15" r="2.5"/>'
    : symbols[name];
  return svg;
}
