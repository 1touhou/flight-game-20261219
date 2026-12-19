// Chase / cockpit camera and perspective projection of world points.
import { VIEW } from './config.js';

export function makeCamera(plane, cockpit) {
  const sinH = Math.sin(plane.heading), cosH = Math.cos(plane.heading);
  const back = cockpit ? 2 : 42;
  return {
    x: plane.x - sinH * back,
    z: plane.z - cosH * back,
    alt: plane.alt + (cockpit ? 3.2 : 11),
    sinH, cosH,
    horizonY: VIEW.height * VIEW.horizon + plane.pitch * 260 + (cockpit ? 26 : 0),
    roll: plane.roll * (cockpit ? 0.92 : 0.38),
  };
}

// World point -> camera space {right, up, fwd}; fwd <= 0 is behind the camera.
export function toCameraSpace(cam, x, alt, z) {
  const dx = x - cam.x, dz = z - cam.z;
  return {
    right: dx * cam.cosH - dz * cam.sinH,
    up: alt - cam.alt,
    fwd: dx * cam.sinH + dz * cam.cosH,
  };
}

export function project(cam, p) {
  const s = VIEW.focal / Math.max(1, p.fwd);
  let sx = VIEW.width / 2 + p.right * s;
  let sy = cam.horizonY - p.up * s;
  if (cam.roll) { // bank the whole world a little against the aircraft
    const cx = VIEW.width / 2, cy = VIEW.height * 0.52;
    const dx = sx - cx, dy = sy - cy, c = Math.cos(-cam.roll), sn = Math.sin(-cam.roll);
    sx = cx + dx * c - dy * sn; sy = cy + dx * sn + dy * c;
  }
  return { x: sx, y: sy, scale: s, fwd: p.fwd };
}

export function projectWorld(cam, x, alt, z) {
  const p = toCameraSpace(cam, x, alt, z);
  return p.fwd > 4 ? project(cam, p) : null;
}

// Clip a camera-space polygon to fwd >= near so ground tiles crossing the
// camera still draw their visible part instead of vanishing.
export function clipNear(poly, near = 16) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const aIn = a.fwd >= near, bIn = b.fwd >= near;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = (near - a.fwd) / (b.fwd - a.fwd);
      out.push({
        right: a.right + (b.right - a.right) * t,
        up: a.up + (b.up - a.up) * t,
        fwd: near,
      });
    }
  }
  return out;
}

export function drawWorldPolygon(ctx, cam, corners) {
  const clipped = clipNear(corners.map(([x, alt, z]) => toCameraSpace(cam, x, alt, z)));
  if (clipped.length < 3) return false;
  ctx.beginPath();
  clipped.forEach((p, i) => {
    const s = project(cam, p);
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
  return true;
}
