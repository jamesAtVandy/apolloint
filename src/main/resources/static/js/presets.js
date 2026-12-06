// Sample specifications and synthetic VINs for the optional local demo.
export const samples = [
  { vin: 'WP0AF2A96RS268421', manufacturerName: 'Porsche', description: 'Track-focused GT coupe with a naturally aspirated flat-six and an adjustable rear wing.', horsePower: 518, modelName: '911 GT3 RS', modelYear: 2024, purchasePrice: 241300.00, fuelType: 'Gasoline' },
  { vin: 'WBS33AY03RFR12428', manufacturerName: 'BMW', description: 'Competition sedan with a twin-turbo inline-six and adaptive M suspension.', horsePower: 503, modelName: 'M3 Competition', modelYear: 2024, purchasePrice: 83595.00, fuelType: 'Gasoline' },
];

export const paints = [
  ['Motorsport amber', '#efaa32'], ['Arctic silver', '#b8bdc5'],
  ['Glacier white', '#eef0eb'], ['Rosso red', '#a83b34'], ['Carbon graphite', '#454a51'],
];

export function bodyStyle(vehicle) {
  const name = ((vehicle?.manufacturerName ?? '') + ' ' + (vehicle?.modelName ?? '') + ' ' + (vehicle?.description ?? ''));
  if (/hypercar|supercar|aventador|chiron|valkyrie|regera|senna|jesko|765lt/i.test(name)) return 'hypercar';
  if (/\b(suv|r1s|truck|crossover|cayenne|urus|defender|sport utility|range rover)\b/i.test(name)) return 'suv';
  if (/sedan|saloon|sapphire|\bm[35]\b|panamera|taycan|model [3s]\b/i.test(name)) return 'sedan';
  return 'coupe';
}

export function modelVariant(vehicle) {
  const name = ((vehicle?.manufacturerName ?? '') + ' ' + (vehicle?.modelName ?? '')).toLowerCase();
  if (name.includes('911') || name.includes('gt3')) return 'gt3rs';
  if (name.includes('bmw') && /\bm[234]\b/.test(name)) return 'm3';
  return bodyStyle(vehicle);
}
