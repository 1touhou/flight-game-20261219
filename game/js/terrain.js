// The Vale: a seeded, hand-placed landscape — patchwork fields, a river,
// a lake and coast, pine hills, a town, farms and the home runway.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const hash2 = (x, z) => {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
};

export const riverCenterX = (z) => -1050 + 520 * Math.sin(z / 1500) + 180 * Math.sin(z / 620);
export const lakeAt = (x, z) => ((x - 1750) / 780) ** 2 + ((z - 1250) / 620) ** 2 < 1;

const FIELD_COLORS = ['#7fae4c', '#93bd55', '#c9b458', '#6d9c46', '#a8c25e', '#d9c26a', '#5f9448', '#b5a04e'];
export function groundColorAt(x, z) {
  if (x > 3050) return '#2e7fa8';                       // eastern sea
  if (x > 2780) return '#e4d29a';                       // sand shore
  if (lakeAt(x, z)) return '#3d93c4';                   // lake
  if (Math.abs(x - riverCenterX(z)) < 130) return '#3a8fbf'; // river
  if (Math.abs(x) < 190 && Math.abs(z) < 900) return '#8fae5f'; // airfield grass
  const townDist = Math.hypot(x + 1250, z + 60);
  if (townDist < 430) return hash2(x, z) > 0.5 ? '#b8a888' : '#a99a7c';
  const cell = hash2(Math.floor(x / 300), Math.floor(z / 300));
  const hill = Math.max(0, (-x - 1900) / 1600) + Math.max(0, (z - 2600) / 1800);
  if (hill > 0.55) return cell > 0.5 ? '#4e7d4a' : '#59854e';
  return FIELD_COLORS[Math.floor(cell * FIELD_COLORS.length) % FIELD_COLORS.length];
}

export function buildWorld() {
  const rand = seededRandom(20261219);
  const trees = [], houses = [], clouds = [], mountains = [], boats = [];
  for (let i = 0; i < 900; i++) {
    const x = -3400 + rand() * 6200, z = -3400 + rand() * 7000;
    if (Math.abs(x) < 260 && Math.abs(z) < 980) continue;
    if (Math.abs(x - riverCenterX(z)) < 170 || lakeAt(x, z) || x > 2720) continue;
    trees.push({ x, z, h: 14 + rand() * 16, pine: rand() > 0.45 });
  }
  // Town of Millbrook, west of the field.
  for (let i = 0; i < 90; i++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 380;
    houses.push({ x: -1250 + Math.cos(a) * r, z: -60 + Math.sin(a) * r * 0.8,
      w: 26 + rand() * 26, h: 12 + rand() * 22, roof: ['#b5563c', '#8a4a3a', '#c46a45', '#6e5a4e'][i % 4] });
  }
  // Farmsteads scattered through the fields.
  for (let i = 0; i < 26; i++) {
    houses.push({ x: -2400 + rand() * 4600, z: -2600 + rand() * 5600,
      w: 30 + rand() * 22, h: 11 + rand() * 9, roof: '#a85038', barn: true });
  }
  const peaks = [
    [-3400, 900, 720, 950], [-3200, 2700, 860, 1050], [-1600, 4000, 780, 1100],
    [300, 4400, 920, 1200], [2000, 4000, 700, 950], [-3700, -900, 640, 900],
    [3500, -2700, 560, 850], [-3000, -3000, 600, 900],
  ];
  for (const [x, z, h, r] of peaks) mountains.push({ x, z, h, r });
  for (let i = 0; i < 46; i++) {
    clouds.push({ x: -4200 + rand() * 8400, z: -4200 + rand() * 9000,
      alt: 560 + rand() * 420, scale: 130 + rand() * 220, puff: 4 + Math.floor(rand() * 4) });
  }
  for (let i = 0; i < 7; i++) boats.push({ x: 3250 + rand() * 500, z: -2200 + rand() * 4400 });
  return { trees, houses, clouds, mountains, boats };
}

export function mountainHeightAt(world, x, z) {
  let best = 0;
  for (const m of world.mountains) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < m.r) best = Math.max(best, m.h * (1 - d / m.r));
  }
  return best;
}
