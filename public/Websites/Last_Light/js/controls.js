/* LAST LIGHT - controls.js : keyboard, mouse and touch (virtual joystick + aim stick) input */
(function (LL) {
  'use strict';

  const JOY_MAX = 56;          // px of knob travel
  const offs = [];             // registered listeners, so destroy() can remove every one of them

  const C = {
    enabled: false,            // only true while actually playing
    keys: {},
    move: { x: 0, y: 0 },
    mouse: { x: 0, y: 0 },
    lastInput: 'move',         // 'move' | 'mouse' | 'touch'
    touchSeen: false,
    aimUsed: false,
    aimAngle: 0,
    flags: { burst: false, light: false, focus: 0, spawn: 0 },
    on: { pause: null, mute: null },

    init(app, layer) {
      C.layer = layer;
      C.joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, base: document.getElementById('joy-base'), knob: document.getElementById('joy-knob') };
      C.aim = { id: null, ox: 0, oy: 0, base: document.getElementById('aim-base'), knob: document.getElementById('aim-knob') };
      let lastTouch = 0;

      const on = (t, type, fn, opt) => { t.addEventListener(type, fn, opt); offs.push(() => t.removeEventListener(type, fn, opt)); };

      // ---------- keyboard ----------
      on(window, 'keydown', e => {
        const k = e.code;
        if (k === 'Escape' || k === 'KeyP') {
          if (!e.repeat && C.on.pause) C.on.pause();
          return;
        }
        if (!C.enabled) return;
        if (k === 'Space' || k.indexOf('Arrow') === 0) e.preventDefault();
        if (e.repeat) return;
        C.keys[k] = true;
        if (k === 'Space') C.flags.burst = true;
        else if (k === 'KeyF') C.flags.light = true;
        else if (k === 'KeyQ') C.flags.focus -= 1;
        else if (k === 'KeyE') C.flags.focus += 1;
        else if (k === 'KeyM' && C.on.mute) C.on.mute();
        else if (k === 'Digit1') C.flags.spawn = 1;
        else if (k === 'Digit2') C.flags.spawn = 2;
        else if (k === 'Digit3') C.flags.spawn = 3;
        else if (k === 'Digit4') C.flags.spawn = 4;
      });
      on(window, 'keyup', e => { C.keys[e.code] = false; });
      on(window, 'blur', () => { C.reset(); if (C.enabled && C.on.pause) C.on.pause(); });

      // ---------- mouse ----------
      on(window, 'mousemove', e => {
        C.mouse.x = e.clientX; C.mouse.y = e.clientY;
        if (performance.now() - lastTouch > 800) C.lastInput = 'mouse';
      });
      on(app, 'mousedown', e => {
        if (!C.enabled || performance.now() - lastTouch < 800) return;
        if (e.target.closest('button, .tbtn, input, label')) return;
        if (e.button === 0) C.flags.burst = true;
        else if (e.button === 2) C.flags.light = true;
      });
      on(app, 'contextmenu', e => { if (C.enabled) e.preventDefault(); });
      on(app, 'wheel', e => {
        if (!C.enabled) return;
        C.flags.focus += e.deltaY < 0 ? 1 : -1;
        e.preventDefault();
      }, { passive: false });

      // ---------- touch ----------
      const half = () => window.innerWidth * 0.5;
      const place = (el, x, y) => { el.style.transform = 'translate(' + (x - 60) + 'px,' + (y - 60) + 'px)'; };
      const show = (st, v) => { st.base.classList.toggle('on', v); st.knob.classList.toggle('on', v); };
      const knob = (st, dx, dy) => { st.knob.style.transform = 'translate(' + (st.ox + dx - 28) + 'px,' + (st.oy + dy - 28) + 'px)'; };

      on(layer, 'touchstart', e => {
        C.touchSeen = true; C.lastInput = 'touch'; lastTouch = performance.now();
        if (!C.enabled) return;
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.target.closest && t.target.closest('.tbtn')) continue;
          if (t.clientX < half() && C.joy.id === null) {
            C.joy.id = t.identifier; C.joy.ox = t.clientX; C.joy.oy = t.clientY;
            place(C.joy.base, t.clientX, t.clientY); knob(C.joy, 0, 0); show(C.joy, true);
          } else if (t.clientX >= half() && C.aim.id === null) {
            C.aim.id = t.identifier; C.aim.ox = t.clientX; C.aim.oy = t.clientY;
            place(C.aim.base, t.clientX, t.clientY); knob(C.aim, 0, 0); show(C.aim, true);
          }
        }
      }, { passive: false });

      on(layer, 'touchmove', e => {
        if (!C.enabled) return;
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier === C.joy.id) {
            let dx = t.clientX - C.joy.ox, dy = t.clientY - C.joy.oy;
            const len = Math.hypot(dx, dy) || 1, k = Math.min(1, len / JOY_MAX);
            dx = dx / len * k * JOY_MAX; dy = dy / len * k * JOY_MAX;
            knob(C.joy, dx, dy);
            C.joy.x = dx / JOY_MAX; C.joy.y = dy / JOY_MAX;
          } else if (t.identifier === C.aim.id) {
            let dx = t.clientX - C.aim.ox, dy = t.clientY - C.aim.oy;
            const len = Math.hypot(dx, dy);
            if (len > 12) { C.aimAngle = Math.atan2(dy, dx); C.aimUsed = true; }
            const k = Math.min(1, len / JOY_MAX), l = len || 1;
            knob(C.aim, dx / l * k * JOY_MAX, dy / l * k * JOY_MAX);
          }
        }
      }, { passive: false });

      const end = e => {
        for (const t of e.changedTouches) {
          if (t.identifier === C.joy.id) { C.joy.id = null; C.joy.x = 0; C.joy.y = 0; show(C.joy, false); }
          if (t.identifier === C.aim.id) { C.aim.id = null; show(C.aim, false); }
        }
        if (C.enabled) e.preventDefault();
      };
      on(layer, 'touchend', end, { passive: false });
      on(layer, 'touchcancel', end, { passive: false });

      // On-screen buttons (touch + mouse so they also work on hybrid devices)
      const bind = (id, fn) => {
        const el = document.getElementById(id);
        if (!el) return;
        const h = e => { if (C.enabled) { fn(); el.classList.add('press'); setTimeout(() => el.classList.remove('press'), 120); } e.preventDefault(); e.stopPropagation(); };
        on(el, 'touchstart', h, { passive: false });
        on(el, 'mousedown', h);
      };
      bind('btn-burst', () => { C.flags.burst = true; });
      bind('btn-focus', () => { C.flags.focus += 1; });
      bind('btn-light', () => { C.flags.light = true; });

      // Block browser gestures (pinch zoom / iOS gesture events)
      ['gesturestart', 'gesturechange', 'gestureend'].forEach(g => on(document, g, e => e.preventDefault()));
    },

    /** Combine keyboard + joystick into C.move (unit length max). Call once per frame. */
    poll() {
      const k = C.keys;
      let x = 0, y = 0;
      if (k.KeyA || k.ArrowLeft) x -= 1;
      if (k.KeyD || k.ArrowRight) x += 1;
      if (k.KeyW || k.ArrowUp) y -= 1;
      if (k.KeyS || k.ArrowDown) y += 1;
      if (x && y) { x *= 0.7071; y *= 0.7071; }
      if (C.joy && C.joy.id !== null) {
        const m = Math.hypot(C.joy.x, C.joy.y);
        if (m > 0.14) { x += C.joy.x; y += C.joy.y; }
      }
      const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      C.move.x = x; C.move.y = y;
    },

    /** Desired aim angle in radians, or null to keep the current one. */
    getAim(px, py, toWorld) {
      const mv = Math.hypot(C.move.x, C.move.y);
      if (C.lastInput === 'touch') {
        if (C.aimUsed) return C.aimAngle;
        return mv > 0.2 ? Math.atan2(C.move.y, C.move.x) : null;
      }
      if (C.lastInput === 'mouse') {
        const w = toWorld(C.mouse.x, C.mouse.y);
        return Math.atan2(w.y - py, w.x - px);
      }
      return mv > 0.1 ? Math.atan2(C.move.y, C.move.x) : null;
    },

    reset() {
      C.keys = {};
      C.move.x = 0; C.move.y = 0;
      C.flags.burst = false; C.flags.light = false; C.flags.focus = 0; C.flags.spawn = 0;
      if (C.joy) {
        C.joy.id = null; C.joy.x = 0; C.joy.y = 0;
        C.aim.id = null;
        [C.joy.base, C.joy.knob, C.aim.base, C.aim.knob].forEach(el => el && el.classList.remove('on'));
      }
    },

    destroy() {
      while (offs.length) offs.pop()();
      C.reset();
    }
  };

  LL.Controls = C;
})(window.LL = window.LL || {});
