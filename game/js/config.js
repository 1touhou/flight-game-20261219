// Amber Skylark — Courier of the Vale. Shared constants and mission data.
export const VIEW = { width: 1280, height: 720, focal: 700, horizon: 0.455 };
export const RUNWAY = { halfWidth: 32, halfLength: 720, touchdownMin: -560, touchdownMax: -80 };
export const PLANE_LIMITS = {
  maxRoll: 0.95, maxPitch: 0.38, stallKnots: 58, maxKnots: 178,
  cruiseThrottle: 0.62, fuelBurnPerSecond: 0.16,
};
export const SKIES = {
  dawn:  { top: '#2e5f8a', mid: '#7fb2d9', low: '#f6c177', sun: '#ffd9a0', sunX: 0.78, sunY: 0.30, fog: 'rgba(246,193,119,', groundTint: 0.0 },
  noon:  { top: '#1d6fb8', mid: '#6db7e8', low: '#cfeaf7', sun: '#fff3c4', sunX: 0.72, sunY: 0.16, fog: 'rgba(190,225,245,', groundTint: 0.0 },
  dusk:  { top: '#2b2a5e', mid: '#8a4b7a', low: '#ff9a5c', sun: '#ffb37a', sunX: 0.24, sunY: 0.38, fog: 'rgba(255,154,92,', groundTint: 0.16 },
};

// Each mission is a list of objectives flown in order, ending on the runway.
export const MISSIONS = [
  {
    id: 'rings', name: '1 · Ring Courier', sky: 'dawn', wind: { x: 2, z: 0 },
    brief: 'Thread 8 courier rings over the vale, then land on runway 36.',
    start: { x: -720, z: -2050, alt: 225, heading: 0.32, knots: 112, throttle: 0.62, gear: false },
    objectives: [
      { type: 'ring', x: -330, z: -1020, alt: 225, r: 62, label: 'Ring 1 · river bend' },
      { type: 'ring', x: 420, z: -420, alt: 265, r: 58, label: 'Ring 2 · over the fields' },
      { type: 'ring', x: 1180, z: 420, alt: 330, r: 58, label: 'Ring 3 · pine ridge' },
      { type: 'ring', x: 760, z: 1420, alt: 300, r: 55, label: 'Ring 4 · lake shore' },
      { type: 'ring', x: -260, z: 1980, alt: 360, r: 55, label: 'Ring 5 · north farms' },
      { type: 'ring', x: -1280, z: 1180, alt: 300, r: 55, label: 'Ring 6 · west hills' },
      { type: 'ring', x: -1180, z: -120, alt: 245, r: 52, label: 'Ring 7 · town roofs' },
      { type: 'ring', x: -420, z: -1180, alt: 190, r: 50, label: 'Ring 8 · final gate' },
      { type: 'land', label: 'Land on runway 36' },
    ],
  },
  {
    id: 'cargo', name: '2 · Cargo Drops', sky: 'noon', wind: { x: -3, z: 1 },
    brief: 'Drop 3 supply crates (SPACE) into the lit zones. Low and slow scores best.',
    start: { x: -980, z: -1560, alt: 150, heading: 0.42, knots: 96, throttle: 0.55, gear: false },
    objectives: [
      { type: 'drop', x: -460, z: -340, r: 150, label: 'Drop 1 · farmstead' },
      { type: 'drop', x: 880, z: 620, r: 140, label: 'Drop 2 · ridge camp' },
      { type: 'drop', x: -760, z: 1560, r: 140, label: 'Drop 3 · north village' },
      { type: 'land', label: 'Land on runway 36' },
    ],
  },
  {
    id: 'dusk', name: '3 · Dusk Landing', sky: 'dusk', wind: { x: 7, z: 0 },
    brief: 'Crosswind final at dusk. Gear down (G), flaps (F), touch down in the lit zone.',
    start: { x: -160, z: -2850, alt: 238, heading: 0.06, knots: 86, throttle: 0.34, gear: true },
    objectives: [
      { type: 'ring', x: -60, z: -1750, alt: 205, r: 56, label: 'Approach gate' },
      { type: 'land', label: 'Touch down in the lit zone', zone: true },
    ],
  },
  {
    id: 'free', name: '4 · Free Flight', sky: 'noon', wind: { x: 1, z: 0 },
    brief: 'Take off from runway 36 and wander the vale. Land whenever you like.',
    start: { x: 0, z: -620, alt: 2, heading: 0, knots: 0, throttle: 0, gear: true, onGround: true },
    objectives: [{ type: 'land', label: 'Free flight — land to finish', optional: true }],
  },
];

export const CONTROLS_TEXT = [
  ['W / Up', 'climb'], ['S / Down', 'descend'], ['A D / Left Right', 'bank & turn'],
  ['SHIFT / CTRL', 'throttle up / down'], ['mouse wheel', 'throttle'],
  ['hold mouse', 'steer toward pointer'], ['SPACE', 'drop crate / action'],
  ['G', 'landing gear'], ['F', 'flaps'], ['C', 'chase / cockpit camera'],
  ['P', 'pause'], ['R', 'restart sortie'], ['M', 'mute'],
];
