// Flight model (throttle, stall, flaps, gear, fuel, damage) and the
// hand-drawn Amber Skylark courier plane seen from the chase camera.
import { PLANE_LIMITS, RUNWAY } from './config.js';
import { clamp, lerp } from './input.js';
import { mountainHeightAt } from './terrain.js';

export function createPlane(start) {
  return {
    x: start.x, z: start.z, alt: start.alt, heading: start.heading,
    knots: start.knots, throttle: start.throttle, pitch: 0, roll: 0,
    verticalSpeed: 0, fuel: 100, hull: 100, gearDown: !!start.gear,
    flaps: 0, onGround: !!start.onGround, crashed: false, landed: false,
    stallWarning: false, propAngle: 0, touchdown: null,
  };
}

export function stallSpeed(plane) {
  return PLANE_LIMITS.stallKnots - plane.flaps * 6 + Math.abs(plane.roll) * 9;
}

export function updateFlight(plane, input, wind, world, dt, events) {
  plane.throttle = clamp(plane.throttle + input.throttleDelta, 0, 1);
  input.throttleDelta = 0;
  const speedMs = plane.knots * 0.5144;
  plane.propAngle += dt * (6 + plane.throttle * 46);

  if (plane.onGround) return updateGroundRoll(plane, input, dt, events);

  // Attitude: inputs ask for bank/pitch, the airframe answers with lag.
  const targetRoll = input.roll * PLANE_LIMITS.maxRoll;
  plane.roll = lerp(plane.roll, targetRoll, 1 - Math.exp(-dt * 3.4));
  let targetPitch = input.pitch * PLANE_LIMITS.maxPitch;
  const stalling = plane.knots < stallSpeed(plane);
  plane.stallWarning = stalling && plane.alt > 12;
  if (stalling) targetPitch = Math.min(targetPitch, -0.24); // nose drops itself
  plane.pitch = lerp(plane.pitch, targetPitch, 1 - Math.exp(-dt * 2.6));

  // Coordinated turn: bank is what turns you, and it costs speed.
  const turnRate = Math.tan(plane.roll) * 9.81 / Math.max(24, speedMs);
  plane.heading += turnRate * dt;

  const thrust = plane.fuel > 0 ? plane.throttle : 0;
  const accel = thrust * 11.5 - Math.max(0, plane.knots - 44) * 0.105
    - plane.pitch * 46 - Math.abs(plane.roll) * 2.6
    - plane.flaps * 1.7 - (plane.gearDown ? 1.1 : 0);
  plane.knots = clamp(plane.knots + accel * dt, 0, PLANE_LIMITS.maxKnots);

  let climb = Math.sin(plane.pitch) * speedMs;
  if (stalling) climb -= (stallSpeed(plane) - plane.knots) * 0.55;
  if (plane.flaps) climb += plane.flaps * 0.7;
  plane.verticalSpeed = lerp(plane.verticalSpeed, climb, 1 - Math.exp(-dt * 2.2));
  plane.alt += plane.verticalSpeed * dt;

  plane.x += (Math.sin(plane.heading) * speedMs + wind.x) * dt;
  plane.z += (Math.cos(plane.heading) * speedMs + wind.z) * dt;
  plane.fuel = Math.max(0, plane.fuel - dt * (0.02 + thrust * PLANE_LIMITS.fuelBurnPerSecond));

  const peak = mountainHeightAt(world, plane.x, plane.z);
  if (peak > 40 && plane.alt < peak + 4) {
    plane.crashed = true; plane.hull = 0;
    events.push({ type: 'crash', reason: 'You flew into the mountainside.' });
    return;
  }
  if (plane.alt <= 2) touchDown(plane, events);
}

function updateGroundRoll(plane, input, dt, events) {
  plane.roll = lerp(plane.roll, 0, dt * 4);
  plane.pitch = lerp(plane.pitch, 0, dt * 4);
  plane.verticalSpeed = 0; plane.alt = 2; plane.stallWarning = false;
  const thrust = plane.fuel > 0 ? plane.throttle : 0;
  const accel = thrust * 13 - plane.knots * 0.045 - (plane.throttle < 0.08 ? 6 : 0);
  plane.knots = clamp(plane.knots + accel * dt, 0, 120);
  plane.heading += input.roll * dt * clamp(plane.knots / 60, 0, 0.5);
  plane.x += Math.sin(plane.heading) * plane.knots * 0.5144 * dt;
  plane.z += Math.cos(plane.heading) * plane.knots * 0.5144 * dt;
  plane.fuel = Math.max(0, plane.fuel - dt * thrust * 0.1);
  if (input.pitch > 0 && plane.knots > stallSpeed(plane) + 6) {
    plane.onGround = false; plane.pitch = 0.16; plane.alt = 3;
    events.push({ type: 'liftoff' });
  } else if (plane.touchdown && plane.knots < 14) {
    plane.landed = true;
  }
  if (Math.abs(plane.x) > 2400 || Math.abs(plane.z) > 2400) plane.knots = Math.min(plane.knots, 30);
}

function touchDown(plane, events) {
  const sink = plane.verticalSpeed;
  const onRunway = Math.abs(plane.x) <= RUNWAY.halfWidth + 6 && Math.abs(plane.z) <= RUNWAY.halfLength;
  const headingErr = Math.min(
    Math.abs(normAngle(plane.heading)), Math.abs(normAngle(plane.heading - Math.PI)));
  plane.alt = 2;
  if (!plane.gearDown) {
    plane.hull -= 55; plane.crashed = plane.hull <= 0 || sink < -3;
    events.push({ type: plane.crashed ? 'crash' : 'belly',
      reason: 'Gear-up landing — the Skylark scraped in on its belly.' });
    plane.onGround = !plane.crashed; plane.knots *= 0.4;
    plane.touchdown = { sink, x: plane.x, z: plane.z, onRunway, belly: true };
    return;
  }
  if (sink < -6.5 || headingErr > 0.65 || plane.knots > 132) {
    plane.crashed = true; plane.hull = Math.max(0, plane.hull - 80);
    events.push({ type: 'crash', reason: sink < -6.5
      ? `Slammed in at ${Math.abs(sink).toFixed(1)} m/s sink.`
      : 'Touched down too fast / sideways and ground-looped.' });
    return;
  }
  const rough = !onRunway;
  const damage = rough ? 18 : sink < -3.4 ? 12 : 0;
  plane.hull = Math.max(0, plane.hull - damage);
  plane.onGround = true;
  plane.touchdown = { sink, x: plane.x, z: plane.z, onRunway, rough, headingErr };
  events.push({ type: 'touchdown', rough, sink });
  if (plane.hull <= 0) { plane.crashed = true; events.push({ type: 'crash', reason: 'The airframe gave up.' }); }
}
export const normAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---- Drawing: the Skylark from behind-above, banking and pitching ----
export function drawAircraft(ctx, plane, cx, cy, scale = 1) {
  const bank = plane.roll, pitchLift = -plane.pitch * 130;
  ctx.save();
  ctx.translate(cx, cy + pitchLift * scale);
  ctx.rotate(bank * 0.82);
  ctx.scale(scale, scale * (1 - Math.abs(plane.pitch) * 0.35));

  // soft shadow blob is drawn in world space by the renderer; here the plane.
  const wingY = 6, span = 196;
  // tailplane + fin
  poly(ctx, [[-58, 52], [58, 52], [44, 66], [-44, 66]], '#c75b39');
  poly(ctx, [[-7, 30], [7, 30], [10, 68], [-10, 68]], '#a84a2e');
  poly(ctx, [[0, 8], [16, 44], [4, 58], [-6, 34]], '#d96f45'); // fin
  ctx.fillStyle = '#f7e8c9'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('S', 3, 42);
  // main wing with dihedral, ailerons and roundels
  const droop = Math.sin(bank) * 10;
  poly(ctx, [[-span, wingY + 16 - droop], [-24, wingY - 4], [24, wingY - 4], [span, wingY + 16 + droop],
             [span - 14, wingY + 34 + droop], [24, wingY + 18], [-24, wingY + 18], [-span + 14, wingY + 34 - droop]], '#e8a13c');
  poly(ctx, [[-span, wingY + 16 - droop], [-24, wingY - 4], [-24, wingY + 18], [-span + 14, wingY + 34 - droop]], '#d98f2e');
  ctx.strokeStyle = 'rgba(90,50,20,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-span + 30, wingY + 26 - droop); ctx.lineTo(-40, wingY + 12);
  ctx.moveTo(span - 30, wingY + 26 + droop); ctx.lineTo(40, wingY + 12); ctx.stroke();
  roundel(ctx, -span + 52, wingY + 20 - droop * 0.8);
  roundel(ctx, span - 52, wingY + 20 + droop * 0.8);
  // fuselage: tapered body, cream top, amber belly, courier stripe
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, '#b45a30'); body.addColorStop(0.5, '#f2c063'); body.addColorStop(1, '#b45a30');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.bezierCurveTo(26, -70, 32, -28, 27, 18);
  ctx.bezierCurveTo(23, 52, 12, 72, 0, 74);
  ctx.bezierCurveTo(-12, 72, -23, 52, -27, 18);
  ctx.bezierCurveTo(-32, -28, -26, -70, 0, -78);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,40,15,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#8a3b22';
  ctx.beginPath(); ctx.ellipse(0, 34, 24, 7, 0, 0, Math.PI * 2); ctx.fill(); // stripe
  // canopy glass with a pilot silhouette and sun glint
  const glass = ctx.createLinearGradient(-16, -46, 16, -6);
  glass.addColorStop(0, '#bfe6f2'); glass.addColorStop(0.55, '#3d7ea6'); glass.addColorStop(1, '#1d4e6e');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -26, 17, 27, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5a3418'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#20303c';
  ctx.beginPath(); ctx.arc(0, -30, 8, 0, Math.PI * 2); ctx.fill(); // helmet
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-7, -40, 4, 10, 0.4, 0, Math.PI * 2); ctx.fill();
  // engine cowling + blurred propeller disc
  ctx.fillStyle = '#7a3c20';
  ctx.beginPath(); ctx.ellipse(0, -74, 21, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(0, -82);
  ctx.fillStyle = 'rgba(40,32,28,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 0, 62, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(plane.propAngle) * 0.16);
  ctx.fillStyle = 'rgba(52,38,30,0.85)';
  ctx.beginPath(); ctx.ellipse(-44, 0, 46, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(44, 0, 46, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8a13c';
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // landing gear legs and wheels when down
  if (plane.gearDown) {
    ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-26, 26); ctx.lineTo(-44, 58);
    ctx.moveTo(26, 26); ctx.lineTo(44, 58);
    ctx.moveTo(0, 66); ctx.lineTo(0, 84); ctx.stroke();
    ctx.fillStyle = '#22252a';
    for (const [x, y, r] of [[-46, 64, 11], [46, 64, 11], [0, 88, 7]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cfd6dd'; ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22252a';
    }
  }
  // wingtip nav lights: red left, green right, strobing white tail
  navLight(ctx, -span + 4, wingY + 24 - droop, '#ff4444');
  navLight(ctx, span - 4, wingY + 24 + droop, '#37e08b');
  if (Math.sin(plane.propAngle * 0.7) > 0.86) navLight(ctx, 0, 74, '#ffffff');
  ctx.restore();
}
function poly(ctx, pts, fill) {
  ctx.fillStyle = fill; ctx.beginPath();
  pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(80,40,15,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
}
function roundel(ctx, x, y) {
  ctx.fillStyle = '#f7e8c9'; ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c75b39'; ctx.beginPath(); ctx.arc(x, y, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c063'; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
}
function navLight(ctx, x, y, color) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 16);
  glow.addColorStop(0, color); glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fill();
}

// Cockpit view: nose, prop arc and a glareshield over the instrument panel.
export function drawCockpitFrame(ctx, plane, width, height) {
  ctx.save();
  ctx.fillStyle = '#4a3220';
  ctx.beginPath();
  ctx.moveTo(width * 0.30, height); ctx.lineTo(width * 0.42, height * 0.74);
  ctx.quadraticCurveTo(width / 2, height * 0.66, width * 0.58, height * 0.74);
  ctx.lineTo(width * 0.70, height); ctx.closePath(); ctx.fill();
  const nose = ctx.createLinearGradient(width * 0.42, 0, width * 0.58, 0);
  nose.addColorStop(0, '#b45a30'); nose.addColorStop(0.5, '#f2c063'); nose.addColorStop(1, '#b45a30');
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(width * 0.44, height * 0.80);
  ctx.quadraticCurveTo(width / 2, height * 0.60, width * 0.56, height * 0.80);
  ctx.lineTo(width * 0.60, height); ctx.lineTo(width * 0.40, height);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(52,38,30,0.55)'; ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 0.66, 150, 26, Math.sin(plane.propAngle) * 0.05, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30,24,20,0.9)'; ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(6, height); ctx.lineTo(width * 0.16, height * 0.30);
  ctx.moveTo(width - 6, height); ctx.lineTo(width * 0.84, height * 0.30);
  ctx.stroke();
  ctx.restore();
}
