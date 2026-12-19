// Keyboard and mouse input, translated into pilot intentions each frame.
export function createInput(canvas, hooks) {
  const keys = new Set();
  const input = {
    pitch: 0, roll: 0, throttleDelta: 0, mouseSteer: null,
    consumeAction: false,
  };
  const GAME_KEYS = new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space',
    'KeyW','KeyA','KeyS','KeyD','KeyG','KeyF','KeyC','KeyP','KeyR','KeyM','Enter',
    'Digit1','Digit2','Digit3','Digit4','ShiftLeft','ShiftRight','ControlLeft','ControlRight']);

  addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') input.consumeAction = true;
    hooks.onKey(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  let mouseDown = false;
  canvas.addEventListener('pointerdown', (e) => { mouseDown = true; setMouse(e); hooks.onGesture(); });
  addEventListener('pointerup', () => { mouseDown = false; input.mouseSteer = null; });
  canvas.addEventListener('pointermove', (e) => { if (mouseDown) setMouse(e); });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.throttleDelta += e.deltaY < 0 ? 0.06 : -0.06;
  }, { passive: false });

  function setMouse(e) {
    const r = canvas.getBoundingClientRect();
    input.mouseSteer = {
      x: ((e.clientX - r.left) / r.width) * 2 - 1,
      y: ((e.clientY - r.top) / r.height) * 2 - 1,
    };
  }

  input.poll = () => {
    const has = (...codes) => codes.some((c) => keys.has(c));
    input.pitch = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0);
    input.roll = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0);
    if (has('ShiftLeft', 'ShiftRight')) input.throttleDelta += 0.012;
    if (has('ControlLeft', 'ControlRight')) input.throttleDelta -= 0.012;
    if (input.mouseSteer) {
      input.roll = clamp(input.mouseSteer.x * 1.6, -1, 1);
      input.pitch = clamp(-input.mouseSteer.y * 1.6, -1, 1);
    }
    return input;
  };
  return input;
}
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
