// Lit instrument panel and HUD: compass strip, speed/altitude tapes,
// attitude ball, throttle, fuel and hull gauges, minimap, warnings.
import { VIEW } from './config.js';
import { projectWorld } from './camera.js';
import { stallSpeed, normAngle } from './aircraft.js';
import { currentObjective, formatClock } from './missions.js';
import { clamp } from './input.js';

const INK = '#f5ecd7', AMBER = '#ffb52e', CYAN = '#6fe3f2', RED = '#ff5a4e', GREEN = '#5ee08a';

export function drawHud(ctx, state) {
  const { plane, sortie, cam } = state;
  drawTopBar(ctx, state);
  drawCompass(ctx, plane);
  drawTape(ctx, 26, plane.knots, 'KT', 20, stallSpeed(plane), plane.knots < stallSpeed(plane) + 8);
  drawTape(ctx, VIEW.width - 96, plane.alt * 3.281, 'FT', 200, null, plane.alt < 60);
  drawObjectiveMarker(ctx, cam, plane, sortie);
  drawInstrumentPanel(ctx, state);
  drawMinimap(ctx, state);
  drawWarnings(ctx, state);
  if (sortie.elapsed < sortie.messageUntil && sortie.message) {
    banner(ctx, sortie.message, VIEW.height * 0.20, 25, INK);
  }
  if (sortie.ringFlash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.5, sortie.ringFlash * 0.5);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, VIEW.width - 10, VIEW.height - 10);
    ctx.restore();
  }
}

function panel(ctx, x, y, w, h, fill = 'rgba(16,24,34,0.78)') {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,181,46,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function banner(ctx, text, y, size, color) {
  ctx.save();
  ctx.font = `700 ${size}px Georgia, serif`; ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 44;
  panel(ctx, VIEW.width / 2 - w / 2, y - size - 12, w, size + 24, 'rgba(16,24,34,0.72)');
  ctx.fillStyle = color; ctx.fillText(text, VIEW.width / 2, y);
  ctx.restore();
}

function drawTopBar(ctx, { plane, sortie }) {
  panel(ctx, 18, 14, 430, 58);
  ctx.fillStyle = AMBER; ctx.font = '700 21px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(sortie.mission.name.toUpperCase(), 36, 40);
  const obj = currentObjective(sortie);
  ctx.fillStyle = INK; ctx.font = '600 17px Verdana, sans-serif';
  ctx.fillText(obj ? obj.label : 'Sortie complete', 36, 63);
  panel(ctx, VIEW.width - 330, 14, 312, 58);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK; ctx.font = '700 24px Verdana, sans-serif';
  ctx.fillText(`SCORE ${sortie.score.toLocaleString('en-US')}`, VIEW.width - 38, 41);
  ctx.font = '600 16px Verdana, sans-serif'; ctx.fillStyle = CYAN;
  const crates = sortie.mission.id === 'cargo' ? `   CRATES ${sortie.cratesLeft}` : '';
  ctx.fillText(`TIME ${formatClock(sortie.elapsed)}${crates}`, VIEW.width - 38, 64);
  void plane;
}

function drawCompass(ctx, plane) {
  const cx = VIEW.width / 2, y = 16, w = 360;
  panel(ctx, cx - w / 2, y, w, 46);
  const headingDeg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - w / 2 + 6, y + 4, w - 12, 38); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = Math.round((headingDeg + d) / 15) * 15;
    const off = (deg - headingDeg) * 2.6;
    const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW', 360: 'N' }[((deg % 360) + 360) % 360];
    ctx.fillStyle = label ? AMBER : 'rgba(245,236,215,0.65)';
    ctx.font = label ? '700 19px Verdana, sans-serif' : '600 13px Verdana, sans-serif';
    const tens = ((deg % 360) + 360) % 360;
    ctx.fillText(label || (tens % 30 === 0 ? String(tens / 10) : ''), cx + off, y + 30);
    ctx.fillRect(cx + off - 1, y + 34, 2, 7);
  }
  ctx.restore();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(cx - 8, y + 46); ctx.lineTo(cx + 8, y + 46); ctx.lineTo(cx, y + 58);
  ctx.closePath(); ctx.fill();
  ctx.font = '700 15px Verdana, sans-serif'; ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, cx, y + 76);
}

function drawTape(ctx, x, value, unit, step, redBelow, alarm) {
  const y = 292, h = 238;
  panel(ctx, x, y, 70, h, 'rgba(16,24,34,0.66)');
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 3, y + 6, 64, h - 12); ctx.clip();
  ctx.textAlign = 'center';
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const yy = y + h / 2 - (v - value) * (unit === 'KT' ? 2.1 : 0.34);
    ctx.fillStyle = redBelow !== null && v < redBelow ? RED : 'rgba(245,236,215,0.8)';
    ctx.font = '600 15px Verdana, sans-serif';
    ctx.fillText(String(v), x + 35, yy + 5);
    ctx.fillRect(x + 6, yy, 10, 2); ctx.fillRect(x + 54, yy, 10, 2);
  }
  ctx.restore();
  ctx.fillStyle = alarm ? RED : AMBER;
  ctx.beginPath(); ctx.roundRect(x - 4, y + h / 2 - 21, 78, 42, 8); ctx.fill();
  ctx.fillStyle = '#1c1408'; ctx.font = '800 24px Verdana, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), x + 35, y + h / 2 + 8);
  ctx.fillStyle = INK; ctx.font = '700 14px Verdana, sans-serif';
  ctx.fillText(unit, x + 35, y - 8);
}

function drawObjectiveMarker(ctx, cam, plane, sortie) {
  const obj = currentObjective(sortie);
  if (!obj) return;
  const tx = obj.type === 'land' ? 0 : obj.x;
  const tz = obj.type === 'land' ? -320 : obj.z;
  const tAlt = obj.type === 'ring' ? obj.alt : obj.type === 'land' ? 40 : 30;
  const dist = Math.hypot(plane.x - tx, plane.z - tz);
  const p = projectWorld(cam, tx, tAlt, tz);
  const bearing = Math.atan2(tx - plane.x, tz - plane.z);
  const rel = normAngle(bearing - plane.heading);
  let x, y;
  if (p && Math.abs(rel) < 1.15 && p.x > 90 && p.x < VIEW.width - 90 && p.y > 110 && p.y < VIEW.height - 190) {
    x = p.x; y = p.y - 84;
  } else {
    x = VIEW.width / 2 + clamp(Math.sin(rel), -1, 1) * 470;
    y = 150 + (rel > 2.4 || rel < -2.4 ? 70 : 0);
    ctx.fillStyle = AMBER; ctx.font = '700 26px Verdana, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(rel > 0 ? '▶' : '◀', x, y - 26);
  }
  ctx.save();
  ctx.translate(x, y); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(255,181,46,0.92)';
  ctx.fillRect(-11, -11, 22, 22);
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2.4; ctx.strokeRect(-11, -11, 22, 22);
  ctx.restore();
  ctx.fillStyle = INK; ctx.font = '700 16px Verdana, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`, x, y + 34);
}

function drawInstrumentPanel(ctx, { plane, sortie }) {
  const y = VIEW.height - 160;
  const grad = ctx.createLinearGradient(0, y, 0, VIEW.height);
  grad.addColorStop(0, 'rgba(38,32,28,0.94)'); grad.addColorStop(1, 'rgba(18,16,15,0.97)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(120, VIEW.height); ctx.lineTo(170, y + 18);
  ctx.quadraticCurveTo(VIEW.width / 2, y - 26, VIEW.width - 170, y + 18);
  ctx.lineTo(VIEW.width - 120, VIEW.height); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,181,46,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // rivets along the glareshield
  ctx.fillStyle = 'rgba(220,200,160,0.8)';
  for (let x = 230; x <= VIEW.width - 230; x += 64) {
    ctx.beginPath(); ctx.arc(x, y + 14 + Math.abs(x - VIEW.width / 2) / 90, 3, 0, Math.PI * 2); ctx.fill();
  }
  drawAttitudeBall(ctx, VIEW.width / 2 - 250, y + 68, 50, plane);
  drawRoundGauge(ctx, VIEW.width / 2 - 118, y + 68, 44, plane.knots / 180, 'AIRSPEED', `${Math.round(plane.knots)} kt`, CYAN);
  drawRoundGauge(ctx, VIEW.width / 2 + 118, y + 68, 44, (plane.alt * 3.281) / 4000, 'ALTITUDE', `${Math.round(plane.alt * 3.281)} ft`, GREEN);
  drawRoundGauge(ctx, VIEW.width / 2 + 250, y + 68, 44, clamp(plane.verticalSpeed / 14, -1, 1) * 0.5 + 0.5,
    'CLIMB', `${plane.verticalSpeed >= 0 ? '+' : ''}${plane.verticalSpeed.toFixed(1)} m/s`, AMBER);
  // throttle quadrant
  const tx = VIEW.width / 2 - 34;
  ctx.fillStyle = '#241d18'; ctx.beginPath(); ctx.roundRect(tx, y + 22, 68, 112, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,181,46,0.6)'; ctx.stroke();
  ctx.fillStyle = '#120e0b'; ctx.fillRect(tx + 29, y + 34, 10, 76);
  const leverY = y + 104 - plane.throttle * 66;
  ctx.fillStyle = RED; ctx.beginPath(); ctx.roundRect(tx + 12, leverY, 44, 15, 7); ctx.fill();
  ctx.fillStyle = INK; ctx.font = '700 13px Verdana, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('THROTTLE', VIEW.width / 2, y + 150);
  ctx.fillStyle = AMBER; ctx.font = '800 17px Verdana, sans-serif';
  ctx.fillText(`${Math.round(plane.throttle * 100)}%`, VIEW.width / 2, y + 24);
  // fuel + hull bars, gear/flap lamps
  barGauge(ctx, 188, y + 42, 132, 'FUEL', plane.fuel / 100, plane.fuel < 18 ? RED : AMBER);
  barGauge(ctx, 188, y + 86, 132, 'HULL', plane.hull / 100, plane.hull < 40 ? RED : GREEN);
  barGauge(ctx, VIEW.width - 346, y + 44, 150, 'SCORE', clamp(sortie.score / 6000, 0, 1), CYAN);
  lamp(ctx, VIEW.width - 316, y + 100, 'GEAR', plane.gearDown, GREEN);
  lamp(ctx, VIEW.width - 238, y + 100, `FLAP ${plane.flaps}`, plane.flaps > 0, AMBER);
}

function drawAttitudeBall(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * 90;
  ctx.fillStyle = '#3d8fc4'; ctx.fillRect(-r, -r + pitchPx, r * 2, r);
  ctx.fillStyle = '#8a6238'; ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.fillStyle = '#f5ecd7'; ctx.fillRect(-r, pitchPx - 1.5, r * 2, 3);
  for (const d of [-30, -15, 15, 30]) {
    ctx.fillRect(-16, pitchPx - d * 0.9, 32, 2);
  }
  ctx.restore();
  ctx.strokeStyle = '#0e0c0a'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx, cy + 8);
  ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 34, cy); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = '700 13px Verdana, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', cx, cy + r + 20);
}
function drawRoundGauge(ctx, cx, cy, r, frac, label, value, color) {
  ctx.fillStyle = '#141210'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(245,236,215,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i > 8 ? RED : 'rgba(245,236,215,0.75)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12)); ctx.stroke();
  ctx.fillStyle = '#e8e2d4'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK; ctx.font = '700 12px Verdana, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r + 20);
  ctx.fillStyle = color; ctx.font = '800 15px Verdana, sans-serif';
  ctx.fillText(value, cx, cy + 26);
}
function barGauge(ctx, x, y, w, label, frac, color) {
  ctx.fillStyle = INK; ctx.font = '700 14px Verdana, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 6);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 15, 7); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(8, w * clamp(frac, 0, 1)), 15, 7); ctx.fill();
  ctx.textAlign = 'right'; ctx.fillStyle = INK;
  ctx.fillText(`${Math.round(frac * 100)}%`, x + w, y - 6);
}
function lamp(ctx, x, y, label, on, color) {
  ctx.fillStyle = on ? color : 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
  if (on) { ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.stroke(); }
  ctx.fillStyle = INK; ctx.font = '700 14px Verdana, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x + 18, y + 5);
}

function drawMinimap(ctx, { plane, sortie }) {
  const x = VIEW.width - 196, y = 88, w = 178, h = 168;
  panel(ctx, x, y, w, h, 'rgba(16,24,34,0.72)');
  const mapX = (wx) => x + w / 2 + wx / 46;
  const mapY = (wz) => y + h / 2 - wz / 46;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 10); ctx.clip();
  ctx.fillStyle = '#4c7a44'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#2e7fa8'; ctx.fillRect(mapX(2780), y, w, h);
  ctx.strokeStyle = '#3a8fbf'; ctx.lineWidth = 7; ctx.beginPath();
  for (let z = -3400; z <= 3400; z += 300) {
    const rx = -1050 + 520 * Math.sin(z / 1500) + 180 * Math.sin(z / 620);
    if (z === -3400) ctx.moveTo(mapX(rx), mapY(z)); else ctx.lineTo(mapX(rx), mapY(z));
  }
  ctx.stroke();
  ctx.fillStyle = '#3c4148'; ctx.fillRect(mapX(0) - 3, mapY(720), 6, mapY(-720) - mapY(720));
  sortie.mission.objectives.forEach((obj, i) => {
    if (obj.x === undefined || i < sortie.objectiveIndex) return;
    ctx.fillStyle = i === sortie.objectiveIndex ? AMBER : CYAN;
    ctx.beginPath(); ctx.arc(mapX(obj.x), mapY(obj.z), i === sortie.objectiveIndex ? 6 : 4, 0, Math.PI * 2); ctx.fill();
  });
  ctx.translate(mapX(plane.x), mapY(plane.z)); ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = INK; ctx.font = '700 13px Verdana, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('VALE CHART', x + 10, y + 20);
  ctx.fillStyle = AMBER; ctx.textAlign = 'right'; ctx.fillText('N ↑', x + w - 10, y + 20);
}

function drawWarnings(ctx, { plane, sortie, time }) {
  const blink = Math.sin(time * 9) > -0.2;
  if (plane.stallWarning && blink) {
    banner(ctx, '⚠ STALL — nose down, add throttle', 238, 27, RED);
  } else if (plane.fuel < 15 && plane.fuel > 0 && blink) {
    banner(ctx, 'LOW FUEL — head for the runway', 238, 24, AMBER);
  } else if (plane.fuel <= 0 && !plane.onGround) {
    banner(ctx, 'ENGINE OUT — glide her home', 238, 24, RED);
  }
  const obj = currentObjective(sortie);
  if (obj && obj.type === 'land' && !plane.gearDown && plane.alt < 190 && blink) {
    banner(ctx, 'GEAR UP — press G before landing', 286, 23, AMBER);
  }
}
export { banner, panel, INK, AMBER, CYAN, RED, GREEN };
