/* Neutral Lab rendering and manual input settings; no coaching policy. */
(function (root) {
  'use strict';
  const colors = {
    I: '#00bbee',
    J: '#3355ff',
    L: '#ff8800',
    O: '#ffee00',
    S: '#33cc55',
    T: '#bb55ee',
    Z: '#ff4444',
    X: '#999999',
    '#': '#999999',
  };
  function paintCell(ctx, x, y, type, size = 20, outline = false) {
    ctx.fillStyle = colors[type] || '#999';
    ctx.strokeStyle = outline ? '#aaa' : '#222';
    ctx.lineWidth = outline ? 2 : 1;
    if (!outline) ctx.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
    ctx.strokeRect(x * size + 1, y * size + 1, size - 2, size - 2);
  }
  function miniature(canvas, types, rules) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    types.forEach((type, index) => {
      if (!type) return;
      rules
        .cells({ type, x: 0, y: 0, rotation: 0 })
        .forEach(([x, y]) => paintCell(ctx, x, y + index * 4, type, 15));
    });
  }
  function settings(storage) {
    const defaults = [
      'ArrowLeft',
      'ArrowRight',
      'ArrowDown',
      'Space',
      'ShiftLeft',
      'KeyX',
      'KeyZ',
      'KeyC',
      'KeyR',
      'KeyT',
      'KeyY',
      '160',
      '30',
      '15',
      '20',
      '100',
    ];
    let config;
    try {
      const saved = JSON.parse(storage.getItem('config'));
      config = Array.isArray(saved) && saved.length >= 16 ? saved : defaults;
    } catch {
      config = defaults;
    }
    const actions = [
      'L',
      'R',
      'SD',
      'HD',
      'HOLD',
      'CW',
      'CCW',
      'R180',
      'RESET',
      'UNDO',
    ];
    const keys = Object.fromEntries(
      actions.map((action, i) => [config[i], action]),
    );
    const number = (value, fallback, min, max) =>
      Number.isFinite(Number(value))
        ? Math.min(max, Math.max(min, Number(value)))
        : fallback;
    const das = number(config[11], 160, 0, 1000),
      arr = number(config[12], 30, 0, 1000),
      sdr = number(config[13], 15, 1, 1000);
    return { keys, das, arr, sdr, actions, config };
  }
  function bag(random = Math.random) {
    const pieces = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    }
    return pieces;
  }
  function repeat(repeating, code, action, act, { arr, sdr, das }) {
    const token = { timeout: null, interval: null };
    repeating.set(code, token);
    const repeatStep = () => {
      if (action !== 'SD' && arr === 0) {
        for (let i = 0; i < 10; i++) act(action);
      } else act(action);
    };
    token.timeout = setTimeout(
      () => {
        repeatStep();
        token.interval = setInterval(
          repeatStep,
          action === 'SD' ? sdr : Math.max(10, arr),
        );
      },
      action === 'SD' ? sdr : das,
    );
  }
  const api = { colors, paintCell, miniature, settings, bag, repeat };
  if (typeof module === 'object') module.exports = api;
  else root.LabPlayer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
