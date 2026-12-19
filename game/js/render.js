// Scene renderer: sky, patchwork terrain, river and lake, runway with
// lights, town, trees, mountains, clouds, courier rings and drop zones.
import { RUNWAY, SKIES, VIEW } from './config.js';
import { drawWorldPolygon, projectWorld, toCameraSpace } from './camera.js';
import { groundColorAt, riverCenterX } from './terrain.js';
import { currentObjective } from './missions.js';

export function drawScene(ctx, state) {
  const { cam, plane, world, sortie } = state;
  const sky = SKIES[sortie.mission.sky];
  drawSky(ctx, cam, plane, sky);
  drawGroundTiles(ctx, cam, plane, sky);
  drawRunway(ctx, cam, sortie);
  drawObjectiveMarkers(ctx, cam, sortie, state.time);
  drawSortedObjects(ctx, cam, plane, world, sortie, sky);
  drawCrates(ctx, cam, sortie);
  drawPlaneShadow(ctx, cam, plane);
}

function drawSky(ctx, cam, plane, sky) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height * 0.72);
  grad.addColorStop(0, sky.top); grad.addColorStop(0.55, sky.mid); grad.addColorStop(1, sky.low);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // sun with a warm halo, swinging as the heading turns
  const sunBearing = Math.atan2(Math.sin(2.2 - plane.heading), Math.cos(2.2 - plane.heading));
  const sunX = VIEW.width / 2 + Math.tan(sunBearing) * VIEW.focal * 0.8;
  const sunY = VIEW.height * sky.sunY + plane.pitch * 200;
  if (sunX > -220 && sunX < VIEW.width + 220) {
    const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 240);
    halo.addColorStop(0, sky.sun); halo.addColorStop(0.18, 'rgba(255,220,160,0.55)');
    halo.addColorStop(1, 'rgba(255,220,160,0)');
    ctx.fillStyle = halo; ctx.fillRect(sunX - 240, sunY - 240, 480, 480);
    ctx.fillStyle = '#fff8e2';
    ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();
  }
  // distant ridge silhouette for depth at the horizon
  ctx.fillStyle = 'rgba(70,90,120,0.45)';
  ctx.beginPath();
  ctx.moveTo(0, cam.horizonY + 4);
  for (let x = 0; x <= VIEW.width; x += 64) {
    const n = Math.sin((x / VIEW.width) * 9 + plane.heading * 3.1) * 16
      + Math.sin((x / VIEW.width) * 23 - plane.heading * 5.7) * 8;
    ctx.lineTo(x, cam.horizonY - 22 - Math.abs(n));
  }
  ctx.lineTo(VIEW.width, cam.horizonY + 4); ctx.closePath(); ctx.fill();
}

function drawGroundTiles(ctx, cam, plane, sky) {
  const CELL = 300, RANGE = 7200;
  const tiles = [];
  const gx0 = Math.floor((plane.x - RANGE) / CELL), gx1 = Math.floor((plane.x + RANGE) / CELL);
  const gz0 = Math.floor((plane.z - RANGE) / CELL), gz1 = Math.floor((plane.z + RANGE) / CELL);
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      const x = gx * CELL + CELL / 2, z = gz * CELL + CELL / 2;
      const p = toCameraSpace(cam, x, 0, z);
      if (p.fwd < -CELL || p.fwd > RANGE) continue;
      if (Math.abs(p.right) > p.fwd * 1.35 + 700) continue;
      tiles.push({ gx, gz, fwd: p.fwd });
    }
  }
  tiles.sort((a, b) => b.fwd - a.fwd);
  for (const t of tiles) {
    const x0 = t.gx * CELL, z0 = t.gz * CELL;
    if (!drawWorldPolygon(ctx, cam, [
      [x0, 0, z0], [x0 + CELL, 0, z0], [x0 + CELL, 0, z0 + CELL], [x0, 0, z0 + CELL],
    ])) continue;
    ctx.fillStyle = groundColorAt(x0 + CELL / 2, z0 + CELL / 2);
    ctx.fill();
    if (sky.groundTint) { ctx.fillStyle = `rgba(70,30,60,${sky.groundTint})`; ctx.fill(); }
    if (t.fwd < 3400) {
      ctx.strokeStyle = 'rgba(46,74,36,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    }
    const fog = Math.min(0.82, Math.max(0, (t.fwd - 2600) / 5200));
    if (fog > 0.02) { ctx.fillStyle = `${sky.fog}${fog})`; ctx.fill(); }
  }
  drawRoads(ctx, cam);
}

function drawRoads(ctx, cam) {
  // coast road + the lane from Millbrook to the airfield
  ribbon(ctx, cam, Array.from({ length: 25 }, (_, i) => [2620, 0, -3600 + i * 300]), 26, '#9a8f7a');
  ribbon(ctx, cam, [[-1250, 0, -60], [-700, 0, -140], [-190, 0, -260]], 22, '#a89a80');
  ribbon(ctx, cam, Array.from({ length: 21 }, (_, i) => {
    const z = -3000 + i * 300; return [riverCenterX(z) + 190, 0, z];
  }), 18, '#b3a284');
}
function ribbon(ctx, cam, points, width, color) {
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, , az] = points[i], [bx, , bz] = points[i + 1];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len * width / 2, nz = dx / len * width / 2;
    if (drawWorldPolygon(ctx, cam, [
      [ax - nx, 0.4, az - nz], [ax + nx, 0.4, az + nz],
      [bx + nx, 0.4, bz + nz], [bx - nx, 0.4, bz - nz],
    ])) { ctx.fillStyle = color; ctx.fill(); }
  }
}

function drawRunway(ctx, cam, sortie) {
  const W = RUNWAY.halfWidth, L = RUNWAY.halfLength;
  // apron, strip, threshold bars, centreline dashes, touchdown zone
  flat(ctx, cam, [[-150, 0.5, -L - 90], [150, 0.5, -L - 90], [150, 0.5, -L + 240], [-150, 0.5, -L + 240]], '#8d9299');
  flat(ctx, cam, [[-W, 0.6, -L], [W, 0.6, -L], [W, 0.6, L], [-W, 0.6, L]], '#3c4148');
  const obj = currentObjective(sortie);
  if (obj && obj.type === 'land') {
    const pulse = 0.35 + 0.25 * Math.sin(performance.now() / 280);
    flat(ctx, cam, [[-W, 0.8, RUNWAY.touchdownMin], [W, 0.8, RUNWAY.touchdownMin],
      [W, 0.8, RUNWAY.touchdownMax], [-W, 0.8, RUNWAY.touchdownMax]], `rgba(255,190,60,${pulse})`);
  }
  for (let i = 0; i < 8; i++) {
    const x = -W + 6 + i * ((W * 2 - 12) / 7);
    flat(ctx, cam, [[x - 2.4, 0.9, -L + 14], [x + 2.4, 0.9, -L + 14], [x + 2.4, 0.9, -L + 74], [x - 2.4, 0.9, -L + 74]], '#f4f6f8');
    flat(ctx, cam, [[x - 2.4, 0.9, L - 74], [x + 2.4, 0.9, L - 74], [x + 2.4, 0.9, L - 14], [x - 2.4, 0.9, L - 14]], '#f4f6f8');
  }
  for (let z = -L + 130; z < L - 100; z += 120) {
    flat(ctx, cam, [[-2.2, 0.9, z], [2.2, 0.9, z], [2.2, 0.9, z + 58], [-2.2, 0.9, z + 58]], '#f4f6f8');
  }
  // edge lights and PAPI-style approach lights
  for (let z = -L; z <= L; z += 120) {
    for (const side of [-1, 1]) {
      const p = projectWorld(cam, side * (W + 7), 2, z);
      if (p) glowDot(ctx, p.x, p.y, Math.max(1.6, p.scale * 2.2), '#ffe9a8');
    }
  }
  for (let i = 1; i <= 5; i++) {
    const p = projectWorld(cam, 0, 2, -L - i * 90);
    if (p) glowDot(ctx, p.x, p.y, Math.max(1.8, p.scale * 2.6), '#ffffff');
  }
  drawHangarAndTower(ctx, cam);
}
function flat(ctx, cam, corners, color) {
  if (drawWorldPolygon(ctx, cam, corners)) { ctx.fillStyle = color; ctx.fill(); }
}
function glowDot(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function drawHangarAndTower(ctx, cam) {
  // hangar: arched roof block east of the apron
  box(ctx, cam, 150, -560, 130, 34, 90, '#b8bcc2', '#7d838c');
  box(ctx, cam, -170, -640, 34, 74, 34, '#e8e2d4', '#8a4a3a'); // tower shaft
  box(ctx, cam, -170, -640, 48, 16, 48, '#2e4a5e', '#1d3242', 74); // cab glass
  // windsock
  const base = projectWorld(cam, 95, 0, -430), top = projectWorld(cam, 95, 26, -430);
  if (base && top) {
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = Math.max(1, base.scale * 0.8);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const tip = projectWorld(cam, 95 + 20, 23, -430);
    if (tip) {
      ctx.fillStyle = '#e8641e';
      ctx.beginPath(); ctx.moveTo(top.x, top.y - 4 * top.scale);
      ctx.lineTo(tip.x, tip.y); ctx.lineTo(top.x, top.y + 4 * top.scale);
      ctx.closePath(); ctx.fill();
    }
  }
}
// Axis-aligned box drawn as roof + two visible walls (good enough at range).
function box(ctx, cam, cx, cz, w, h, d, wall, roof, baseAlt = 0) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  flat(ctx, cam, [[x0, baseAlt, z0], [x0, baseAlt + h, z0], [x0, baseAlt + h, z1], [x0, baseAlt, z1]], shade(wall, -18));
  flat(ctx, cam, [[x1, baseAlt, z0], [x1, baseAlt + h, z0], [x1, baseAlt + h, z1], [x1, baseAlt, z1]], shade(wall, -6));
  flat(ctx, cam, [[x0, baseAlt, z0], [x1, baseAlt, z0], [x1, baseAlt + h, z0], [x0, baseAlt + h, z0]], wall);
  flat(ctx, cam, [[x0, baseAlt + h, z0], [x1, baseAlt + h, z0], [x1, baseAlt + h, z1], [x0, baseAlt + h, z1]], roof);
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

function drawObjectiveMarkers(ctx, cam, sortie, time) {
  const objectives = sortie.mission.objectives;
  objectives.forEach((obj, i) => {
    if (i < sortie.objectiveIndex) return;
    const isNext = i === sortie.objectiveIndex;
    if (obj.type === 'ring') drawRing(ctx, cam, obj, objectives[i - 1], isNext, time);
    if (obj.type === 'drop') drawDropZone(ctx, cam, obj, isNext, time);
  });
}
function drawRing(ctx, cam, obj, prev, isNext, time) {
  // ring faces the incoming course so it reads as a gate to thread
  const fromX = prev && prev.x !== undefined ? prev.x : obj.x - 400;
  const fromZ = prev && prev.z !== undefined ? prev.z : obj.z - 800;
  let dx = obj.x - fromX, dz = obj.z - fromZ;
  const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
  const px = -dz, pz = dx; // horizontal axis of the ring plane
  const pulse = isNext ? 1 + Math.sin(time * 4) * 0.035 : 1;
  const pts = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const p = projectWorld(cam,
      obj.x + px * Math.cos(a) * obj.r * pulse,
      obj.alt + Math.sin(a) * obj.r * pulse,
      obj.z + pz * Math.cos(a) * obj.r * pulse);
    if (!p) return;
    pts.push(p);
  }
  const center = projectWorld(cam, obj.x, obj.alt, obj.z);
  if (!center) return;
  const color = isNext ? '#ffb52e' : 'rgba(90,220,235,0.75)';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = isNext ? 'rgba(255,150,30,0.35)' : 'rgba(90,220,235,0.18)';
  ctx.lineWidth = Math.max(5, center.scale * 11);
  pathPoints(ctx, pts); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.4, center.scale * 4.6);
  pathPoints(ctx, pts); ctx.stroke();
  if (isNext) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(1, center.scale * 1.4);
    ctx.setLineDash([Math.max(4, center.scale * 7), Math.max(4, center.scale * 7)]);
    pathPoints(ctx, pts); ctx.stroke();
    ctx.setLineDash([]);
  }
  // beacon pylon of light under the next ring
  if (isNext) {
    const ground = projectWorld(cam, obj.x, 0, obj.z);
    if (ground) {
      ctx.strokeStyle = 'rgba(255,181,46,0.30)';
      ctx.lineWidth = Math.max(2, center.scale * 3);
      ctx.beginPath(); ctx.moveTo(ground.x, ground.y); ctx.lineTo(center.x, center.y); ctx.stroke();
    }
  }
  ctx.restore();
}
function pathPoints(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath();
}
function drawDropZone(ctx, cam, obj, isNext, time) {
  const pts = [];
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const p = projectWorld(cam, obj.x + Math.cos(a) * obj.r, 1.2, obj.z + Math.sin(a) * obj.r);
    if (!p) return;
    pts.push(p);
  }
  ctx.save();
  ctx.fillStyle = isNext ? 'rgba(255,181,46,0.20)' : 'rgba(90,220,235,0.10)';
  pathPoints(ctx, pts); ctx.fill();
  ctx.strokeStyle = isNext ? '#ffb52e' : 'rgba(90,220,235,0.7)';
  ctx.lineWidth = 3; pathPoints(ctx, pts); ctx.stroke();
  const center = projectWorld(cam, obj.x, 1.2, obj.z);
  const top = projectWorld(cam, obj.x, 190 + Math.sin(time * 2.4) * 14, obj.z);
  if (center && top && isNext) {
    ctx.strokeStyle = 'rgba(255,181,46,0.4)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(center.x, center.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    glowDot(ctx, top.x, top.y, 5, '#ffb52e');
  }
  ctx.restore();
}

function drawSortedObjects(ctx, cam, plane, world, sortie, sky) {
  const items = [];
  for (const m of world.mountains) items.push({ kind: 'mountain', o: m, d: dist2(plane, m) });
  for (const h of world.houses) { const d = dist2(plane, h); if (d < 3600 ** 2) items.push({ kind: 'house', o: h, d }); }
  for (const t of world.trees) { const d = dist2(plane, t); if (d < 3000 ** 2) items.push({ kind: 'tree', o: t, d }); }
  for (const b of world.boats) items.push({ kind: 'boat', o: b, d: dist2(plane, b) });
  for (const c of world.clouds) items.push({ kind: 'cloud', o: c, d: dist2(plane, c) });
  items.sort((a, b) => b.d - a.d);
  for (const item of items) {
    if (item.kind === 'mountain') drawMountain(ctx, cam, item.o, sky);
    else if (item.kind === 'house') drawHouse(ctx, cam, item.o);
    else if (item.kind === 'tree') drawTree(ctx, cam, item.o);
    else if (item.kind === 'boat') drawBoat(ctx, cam, item.o);
    else drawCloud(ctx, cam, item.o);
  }
}
const dist2 = (plane, o) => (plane.x - o.x) ** 2 + (plane.z - o.z) ** 2;

function drawMountain(ctx, cam, m, sky) {
  const apex = projectWorld(cam, m.x, m.h, m.z);
  const left = projectWorld(cam, m.x - m.r, 0, m.z);
  const right = projectWorld(cam, m.x + m.r, 0, m.z);
  const midL = projectWorld(cam, m.x - m.r * 0.34, m.h * 0.55, m.z + m.r * 0.1);
  const midR = projectWorld(cam, m.x + m.r * 0.4, m.h * 0.5, m.z - m.r * 0.06);
  if (!apex || !left || !right || !midL || !midR) return;
  if (Math.min(apex.fwd, left.fwd, right.fwd) < 260) return; // no edge shards
  ctx.fillStyle = '#5d7d8c';
  tri(ctx, left, apex, midL); ctx.fill();
  ctx.fillStyle = '#48687c';
  tri(ctx, midL, apex, midR); ctx.fill();
  ctx.fillStyle = '#3d5a6e';
  tri(ctx, midR, apex, right); ctx.fill();
  // snow cap
  const s1 = lerpPt(apex, left, 0.19), s2 = lerpPt(apex, right, 0.19);
  const s3 = lerpPt(apex, midR, 0.27), s4 = lerpPt(apex, midL, 0.27);
  ctx.fillStyle = 'rgba(248,251,255,0.95)';
  ctx.beginPath();
  ctx.moveTo(apex.x, apex.y); ctx.lineTo(s2.x, s2.y); ctx.lineTo(s3.x, s3.y);
  ctx.lineTo(apex.x, apex.y + (s3.y - apex.y) * 0.55); ctx.lineTo(s4.x, s4.y); ctx.lineTo(s1.x, s1.y);
  ctx.closePath(); ctx.fill();
  const fog = Math.min(0.55, Math.max(0, (apex.fwd - 3800) / 9000));
  if (fog > 0.02) { ctx.fillStyle = `${sky.fog}${fog})`; tri(ctx, left, apex, right); ctx.fill(); }
}
function tri(ctx, a, b, c) {
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.closePath();
}
const lerpPt = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function drawHouse(ctx, cam, h) {
  const wall = h.barn ? '#a85038' : '#e0d2b2';
  box(ctx, cam, h.x, h.z, h.w, h.h, h.w * 0.85, wall, shade(h.roof, -24));
  const x0 = h.x - h.w * 0.58, x1 = h.x + h.w * 0.58;
  const z0 = h.z - h.w * 0.5, z1 = h.z + h.w * 0.5, ridge = h.h + h.w * 0.34;
  flat(ctx, cam, [[x0, h.h, z0], [x1, h.h, z0], [x1, ridge, h.z], [x0, ridge, h.z]], h.roof);
  flat(ctx, cam, [[x0, h.h, z1], [x1, h.h, z1], [x1, ridge, h.z], [x0, ridge, h.z]], shade(h.roof, -30));
}
function drawTree(ctx, cam, t) {
  const base = projectWorld(cam, t.x, 0, t.z);
  const top = projectWorld(cam, t.x, t.h, t.z);
  if (!base || !top) return;
  const w = Math.max(1.2, base.scale * (t.pine ? 7 : 10));
  ctx.strokeStyle = '#5a4230'; ctx.lineWidth = Math.max(1, base.scale * 1.4);
  ctx.beginPath(); ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x, base.y - (base.y - top.y) * 0.32); ctx.stroke();
  if (t.pine) {
    ctx.fillStyle = '#2f6b3e';
    for (let i = 0; i < 3; i++) {
      const y0 = base.y - (base.y - top.y) * (0.22 + i * 0.26);
      const y1 = base.y - (base.y - top.y) * (0.55 + i * 0.26);
      const ww = w * (1 - i * 0.26);
      ctx.beginPath();
      ctx.moveTo(base.x - ww, y0); ctx.lineTo(base.x, y1); ctx.lineTo(base.x + ww, y0);
      ctx.closePath(); ctx.fill();
    }
  } else {
    ctx.fillStyle = '#4c8a42';
    ctx.beginPath();
    ctx.ellipse(base.x, top.y + (base.y - top.y) * 0.24, w, (base.y - top.y) * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,200,0.18)';
    ctx.beginPath();
    ctx.ellipse(base.x - w * 0.3, top.y + (base.y - top.y) * 0.14, w * 0.55, (base.y - top.y) * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
function drawBoat(ctx, cam, b) {
  const p = projectWorld(cam, b.x, 0, b.z);
  if (!p) return;
  const s = Math.max(2, p.scale * 16);
  ctx.fillStyle = '#f2ede0';
  ctx.beginPath();
  ctx.moveTo(p.x - s, p.y); ctx.lineTo(p.x + s, p.y); ctx.lineTo(p.x + s * 0.6, p.y + s * 0.3);
  ctx.lineTo(p.x - s * 0.6, p.y + s * 0.3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - s * 1.5); ctx.lineTo(p.x + s * 0.85, p.y);
  ctx.closePath(); ctx.fill();
}
function drawCloud(ctx, cam, c) {
  const p = projectWorld(cam, c.x, c.alt, c.z);
  if (!p || p.fwd < 260) return;
  const w = c.scale * p.scale;
  if (w < 6) return;
  ctx.save();
  ctx.fillStyle = 'rgba(255,252,248,0.88)';
  for (let i = 0; i < c.puff; i++) {
    const off = (i / (c.puff - 1) - 0.5) * w * 1.5;
    const r = w * (0.34 - Math.abs(i / (c.puff - 1) - 0.5) * 0.3);
    ctx.beginPath();
    ctx.ellipse(p.x + off, p.y + Math.sin(i * 2.3) * w * 0.05, r, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(170,190,215,0.35)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.13, w * 0.78, w * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawCrates(ctx, cam, sortie) {
  for (const crate of sortie.crates) {
    const p = projectWorld(cam, crate.x, crate.alt, crate.z);
    if (!p) continue;
    const s = Math.max(2.5, p.scale * 5);
    if (!crate.landed && crate.alt < crate.chuteAt) {
      ctx.fillStyle = '#e8641e';
      ctx.beginPath(); ctx.arc(p.x, p.y - s * 2.6, s * 1.9, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(60,40,30,0.7)'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x - s * 1.9, p.y - s * 2.6); ctx.lineTo(p.x, p.y);
      ctx.moveTo(p.x + s * 1.9, p.y - s * 2.6); ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a6238'; ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2);
    ctx.strokeStyle = '#5f4226'; ctx.lineWidth = Math.max(1, s * 0.18);
    ctx.strokeRect(p.x - s, p.y - s, s * 2, s * 2);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - s); ctx.lineTo(p.x + s, p.y + s);
    ctx.moveTo(p.x + s, p.y - s); ctx.lineTo(p.x - s, p.y + s);
    ctx.stroke();
  }
}

function drawPlaneShadow(ctx, cam, plane) {
  if (plane.alt > 420) return;
  const p = projectWorld(cam, plane.x + plane.alt * 0.22, 0.7, plane.z - plane.alt * 0.1);
  if (!p) return;
  const r = Math.max(4, p.scale * 26) * (1 - plane.alt / 700);
  ctx.fillStyle = `rgba(20,40,25,${0.34 * (1 - plane.alt / 460)})`;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 1.7, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
}
