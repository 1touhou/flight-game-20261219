// Mission state: ordered objectives (rings, cargo drops, landing),
// scoring, and the crate physics for drops.
import { RUNWAY } from './config.js';
import { clamp } from './input.js';

export function createSortie(mission) {
  return {
    mission, objectiveIndex: 0, score: 0, elapsed: 0,
    crates: [], cratesLeft: mission.objectives.filter((o) => o.type === 'drop').length + 2,
    message: mission.brief, messageUntil: 4.6, finished: false, grade: '',
    ringFlash: 0, lastRingQuality: '',
  };
}
export const currentObjective = (sortie) => sortie.mission.objectives[sortie.objectiveIndex] || null;

export function updateSortie(sortie, plane, dt, events) {
  if (sortie.finished) return;
  sortie.elapsed += dt;
  sortie.ringFlash = Math.max(0, sortie.ringFlash - dt);
  const obj = currentObjective(sortie);
  updateCrates(sortie, dt, events);
  if (!obj || plane.crashed) return;

  if (obj.type === 'ring') {
    const dist = Math.hypot(plane.x - obj.x, plane.z - obj.z);
    const altErr = Math.abs(plane.alt - obj.alt);
    if (dist < obj.r * 0.92 && altErr < obj.r * 0.92) {
      const centering = 1 - Math.hypot(dist, altErr) / (obj.r * 1.3);
      const points = Math.round(600 + clamp(centering, 0, 1) * 600);
      sortie.score += points;
      sortie.lastRingQuality = centering > 0.72 ? 'DEAD CENTRE' : centering > 0.42 ? 'CLEAN' : 'CLIPPED IT';
      sortie.ringFlash = 1.1;
      advance(sortie, `${sortie.lastRingQuality}  +${points}`);
      events.push({ type: 'ring', points });
    }
  }
  if (obj.type === 'land' && plane.landed && plane.touchdown) {
    finishLanding(sortie, plane, obj);
    events.push({ type: 'complete' });
  }
}

export function dropCrate(sortie, plane, events) {
  const obj = currentObjective(sortie);
  if (!obj || obj.type !== 'drop' || sortie.cratesLeft <= 0 || plane.onGround) return false;
  sortie.cratesLeft--;
  sortie.crates.push({
    x: plane.x, z: plane.z, alt: plane.alt - 4,
    vx: Math.sin(plane.heading) * plane.knots * 0.5144,
    vz: Math.cos(plane.heading) * plane.knots * 0.5144,
    vy: plane.verticalSpeed, chuteAt: plane.alt - 55, landed: false, scored: false,
  });
  events.push({ type: 'drop' });
  return true;
}

function updateCrates(sortie, dt, events) {
  for (const crate of sortie.crates) {
    if (crate.landed) continue;
    const underChute = crate.alt < crate.chuteAt;
    crate.vy = Math.max(crate.vy - 9.81 * dt, underChute ? -6.5 : -42);
    if (underChute) { crate.vx *= 1 - dt * 0.55; crate.vz *= 1 - dt * 0.55; }
    crate.x += crate.vx * dt; crate.z += crate.vz * dt; crate.alt += crate.vy * dt;
    if (crate.alt <= 2) {
      crate.alt = 2; crate.landed = true;
      const obj = currentObjective(sortie);
      if (obj && obj.type === 'drop' && !crate.scored) {
        crate.scored = true;
        const miss = Math.hypot(crate.x - obj.x, crate.z - obj.z);
        if (miss <= obj.r) {
          const points = Math.round(500 + (1 - miss / obj.r) * 900);
          sortie.score += points;
          advance(sortie, `CRATE ON TARGET (${Math.round(miss)} m)  +${points}`);
          events.push({ type: 'ring', points });
        } else {
          sortie.message = `Crate ${Math.round(miss)} m off — ${sortie.cratesLeft} left. Line up again.`;
          sortie.messageUntil = sortie.elapsed + 4;
          events.push({ type: 'miss' });
          if (sortie.cratesLeft <= 0) {
            sortie.finished = true; sortie.grade = 'Out of crates — the village goes without.';
            events.push({ type: 'failed' });
          }
        }
      }
    }
  }
}

function advance(sortie, message) {
  sortie.objectiveIndex++;
  const next = currentObjective(sortie);
  sortie.message = next ? `${message}   →   ${next.label}` : message;
  sortie.messageUntil = sortie.elapsed + 4.5;
}

function finishLanding(sortie, plane, obj) {
  const td = plane.touchdown;
  let points = 0; const notes = [];
  if (td.onRunway) { points += 700; notes.push('on the runway'); }
  else { points += 180; notes.push('in a field'); }
  const sink = Math.abs(td.sink);
  if (sink < 1.2) { points += 600; notes.push('butter-smooth'); }
  else if (sink < 2.6) { points += 380; notes.push('firm but fair'); }
  else { points += 120; notes.push('heavy arrival'); }
  if (obj.zone && td.z >= RUNWAY.touchdownMin && td.z <= RUNWAY.touchdownMax && td.onRunway) {
    points += 650; notes.push('in the lit touchdown zone');
  }
  points += Math.round(plane.fuel * 4 + plane.hull * 3);
  sortie.score += points;
  sortie.finished = true;
  sortie.grade = `Landed ${notes.join(', ')}. Landing +${points}.`;
  sortie.message = sortie.grade;
  sortie.messageUntil = sortie.elapsed + 99;
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
