// Amber Skylark — Courier of the Vale. Game state machine and main loop:
// title / mission select, flying, pause, sortie complete and crash screens.
import { CONTROLS_TEXT, MISSIONS, VIEW } from './config.js';
import { createInput, clamp } from './input.js';
import { createAudio } from './audio.js';
import { buildWorld } from './terrain.js';
import { makeCamera } from './camera.js';
import { createPlane, updateFlight, drawAircraft, drawCockpitFrame } from './aircraft.js';
import { createSortie, updateSortie, dropCrate, formatClock, currentObjective } from './missions.js';
import { drawScene } from './render.js';
import { drawHud, banner, panel, INK, AMBER, CYAN, RED, GREEN } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width; canvas.height = VIEW.height;

const world = buildWorld();
const audio = createAudio();
let mode = 'title';           // title | flying | paused | complete | crashed
let selectedMission = 0;
let cockpit = false;
let plane = createPlane(MISSIONS[0].start);
let sortie = createSortie(MISSIONS[0]);
let time = 0, lastStallHorn = 0, crashReason = '', shake = 0;

const input = createInput(canvas, {
  onGesture: () => audio.ensureStarted(),
  onKey: handleKey,
});

function startSortie(index) {
  selectedMission = index;
  plane = createPlane(MISSIONS[index].start);
  sortie = createSortie(MISSIONS[index]);
  mode = 'flying'; crashReason = '';
  audio.ensureStarted();
}
function handleKey(code) {
  audio.ensureStarted();
  if (code === 'KeyM') { audio.toggleMute(); return; }
  if (mode === 'title') {
    const digit = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code);
    if (digit >= 0) startSortie(digit);
    else if (code === 'Enter' || code === 'Space') startSortie(selectedMission);
    else if (code === 'ArrowLeft' || code === 'KeyA') selectedMission = (selectedMission + 3) % 4;
    else if (code === 'ArrowRight' || code === 'KeyD') selectedMission = (selectedMission + 1) % 4;
    return;
  }
  if (code === 'KeyP' && (mode === 'flying' || mode === 'paused')) {
    mode = mode === 'flying' ? 'paused' : 'flying';
  } else if (code === 'KeyR') startSortie(selectedMission);
  else if (code === 'KeyC') cockpit = !cockpit;
  else if (code === 'KeyG' && mode === 'flying') plane.gearDown = !plane.gearDown;
  else if (code === 'KeyF' && mode === 'flying') plane.flaps = (plane.flaps + 1) % 3;
  else if (code === 'Enter' && (mode === 'complete' || mode === 'crashed')) mode = 'title';
}

canvas.addEventListener('click', (e) => {
  audio.ensureStarted();
  if (mode !== 'title') return;
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * VIEW.width;
  const y = (e.clientY - r.top) / r.height * VIEW.height;
  MISSIONS.forEach((_, i) => {
    const card = missionCardRect(i);
    if (x >= card.x && x <= card.x + card.w && y >= card.y && y <= card.y + card.h) startSortie(i);
  });
});
const missionCardRect = (i) => ({ x: 56 + i * 298, y: 512, w: 278, h: 128 });

function step(dt) {
  time += dt;
  if (mode === 'title') { attractFlight(dt); return; }
  if (mode !== 'flying') return;
  const events = [];
  input.poll();
  if (input.consumeAction) {
    input.consumeAction = false;
    if (dropCrate(sortie, plane, events)) audio.dropThud();
  }
  updateFlight(plane, input, sortie.mission.wind, world, dt, events);
  updateSortie(sortie, plane, dt, events);
  for (const ev of events) {
    if (ev.type === 'ring') audio.ringChime();
    else if (ev.type === 'touchdown') { audio.touchdown(); shake = Math.min(9, Math.abs(ev.sink) * 2); }
    else if (ev.type === 'crash') { audio.crash(); crashReason = ev.reason; mode = 'crashed'; shake = 14; }
    else if (ev.type === 'belly') { audio.crash(); shake = 10; }
    else if (ev.type === 'complete') { audio.fanfare(); mode = 'complete'; }
    else if (ev.type === 'failed') { mode = 'complete'; }
  }
  if (plane.stallWarning && time - lastStallHorn > 0.85) {
    lastStallHorn = time; audio.stallHorn(); shake = Math.max(shake, 2.4);
  }
  audio.updateEngine(plane.throttle, plane.knots, mode === 'flying');
}

// The title screen flies itself over the vale so the game shows its world.
function attractFlight(dt) {
  const t = time * 0.055;
  plane.x = Math.sin(t) * 1500 - 200;
  plane.z = Math.cos(t) * 1700 - 300;
  plane.alt = 300 + Math.sin(time * 0.35) * 36;
  plane.heading = Math.atan2(Math.cos(t), -Math.sin(t)) + Math.PI;
  plane.roll = -0.34; plane.pitch = 0.03; plane.knots = 112;
  plane.throttle = 0.62; plane.propAngle += dt * 34; plane.gearDown = false;
  sortie = sortie.mission === MISSIONS[0] ? sortie : createSortie(MISSIONS[0]);
}

function draw() {
  const cam = makeCamera(plane, cockpit && mode !== 'title');
  ctx.save();
  if (shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    shake *= 0.86;
  }
  drawScene(ctx, { cam, plane, world, sortie, time });
  if (mode === 'title') {
    drawAircraft(ctx, plane, VIEW.width * 0.70, VIEW.height * 0.40, 1.06);
    drawTitleScreen();
  } else {
    if (cockpit) drawCockpitFrame(ctx, plane, VIEW.width, VIEW.height);
    else drawAircraft(ctx, plane, VIEW.width / 2, VIEW.height * 0.605, 0.97);
    drawHud(ctx, { cam, plane, sortie, time });
    if (mode === 'paused') drawPauseScreen();
    if (mode === 'complete') drawCompleteScreen();
    if (mode === 'crashed') drawCrashScreen();
  }
  ctx.restore();
}

function drawTitleScreen() {
  ctx.fillStyle = 'rgba(10,18,30,0.34)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10,18,30,0.55)';
  ctx.beginPath(); ctx.roundRect(46, 40, 640, 196, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,181,46,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = AMBER; ctx.font = '800 64px Georgia, serif';
  ctx.fillText('AMBER SKYLARK', 74, 112);
  ctx.fillStyle = INK; ctx.font = 'italic 700 30px Georgia, serif';
  ctx.fillText('Courier of the Vale', 76, 154);
  ctx.font = '600 18px Verdana, sans-serif'; ctx.fillStyle = CYAN;
  ctx.fillText('Thread the rings · drop the crates · bring her home to runway 36', 76, 192);
  ctx.fillStyle = 'rgba(245,236,215,0.9)'; ctx.font = '600 16px Verdana, sans-serif';
  ctx.fillText('Pick a sortie (click, or keys 1–4).  W/S climb & dive · A/D bank · SHIFT/CTRL throttle', 76, 220);

  MISSIONS.forEach((mission, i) => {
    const card = missionCardRect(i);
    const chosen = i === selectedMission;
    panel(ctx, card.x, card.y, card.w, card.h, chosen ? 'rgba(58,38,14,0.90)' : 'rgba(16,24,34,0.82)');
    if (chosen) { ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(card.x, card.y, card.w, card.h, 12); ctx.stroke(); }
    ctx.fillStyle = AMBER; ctx.font = '800 21px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText(mission.name, card.x + 18, card.y + 36);
    ctx.fillStyle = INK; ctx.font = '600 15px Verdana, sans-serif';
    wrapText(mission.brief, card.x + 18, card.y + 64, card.w - 34, 21, 3);
  });
  drawControlsCard(46, 262);
}
function drawControlsCard(x, y) {
  panel(ctx, x, y, 372, 226, 'rgba(16,24,34,0.78)');
  ctx.fillStyle = AMBER; ctx.font = '800 18px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('PILOT NOTES', x + 18, y + 32);
  ctx.font = '600 14.5px Verdana, sans-serif';
  CONTROLS_TEXT.slice(0, 9).forEach(([key, action], i) => {
    ctx.fillStyle = CYAN; ctx.fillText(key, x + 18, y + 60 + i * 20);
    ctx.fillStyle = INK; ctx.fillText(action, x + 168, y + 60 + i * 20);
  });
}
function wrapText(text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      line = word; lines++;
      if (lines >= maxLines) return;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

function drawPauseScreen() {
  dimScreen();
  banner(ctx, 'PAUSED — P to resume · R to restart', 250, 34, AMBER);
  drawControlsCard(VIEW.width / 2 - 186, 300);
}
function drawCompleteScreen() {
  dimScreen();
  const won = plane.landed;
  panel(ctx, VIEW.width / 2 - 330, 150, 660, 330, 'rgba(16,28,24,0.92)');
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? GREEN : AMBER; ctx.font = '800 46px Georgia, serif';
  ctx.fillText(won ? 'SORTIE COMPLETE' : 'SORTIE OVER', VIEW.width / 2, 222);
  ctx.fillStyle = INK; ctx.font = '600 20px Verdana, sans-serif';
  wrapCentered(sortie.grade || sortie.message, 268, 560, 28);
  ctx.font = '800 34px Verdana, sans-serif'; ctx.fillStyle = AMBER;
  ctx.fillText(`SCORE  ${sortie.score.toLocaleString('en-US')}`, VIEW.width / 2, 356);
  ctx.font = '600 18px Verdana, sans-serif'; ctx.fillStyle = CYAN;
  ctx.fillText(`Time ${formatClock(sortie.elapsed)} · Fuel ${Math.round(plane.fuel)}% · Hull ${Math.round(plane.hull)}%`,
    VIEW.width / 2, 392);
  ctx.fillStyle = INK; ctx.font = '700 19px Verdana, sans-serif';
  ctx.fillText('ENTER — mission board      R — fly it again', VIEW.width / 2, 440);
}
function drawCrashScreen() {
  dimScreen();
  panel(ctx, VIEW.width / 2 - 330, 170, 660, 280, 'rgba(40,16,14,0.92)');
  ctx.textAlign = 'center';
  ctx.fillStyle = RED; ctx.font = '800 48px Georgia, serif';
  ctx.fillText('THE SKYLARK IS DOWN', VIEW.width / 2, 242);
  ctx.fillStyle = INK; ctx.font = '600 20px Verdana, sans-serif';
  wrapCentered(crashReason || 'A hard arrival in the vale.', 288, 560, 28);
  ctx.fillStyle = AMBER; ctx.font = '800 28px Verdana, sans-serif';
  ctx.fillText(`SCORE  ${sortie.score.toLocaleString('en-US')}`, VIEW.width / 2, 360);
  ctx.fillStyle = INK; ctx.font = '700 19px Verdana, sans-serif';
  ctx.fillText('R — try the sortie again      ENTER — mission board', VIEW.width / 2, 412);
}
function wrapCentered(text, y, maxWidth, lineHeight) {
  const words = String(text).split(' ');
  let line = '', row = 0;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      ctx.fillText(line, VIEW.width / 2, y + row * lineHeight);
      line = word; row++;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, VIEW.width / 2, y + row * lineHeight);
}
function dimScreen() {
  ctx.fillStyle = 'rgba(8,12,20,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = clamp((now - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = now;
  step(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
void currentObjective;
