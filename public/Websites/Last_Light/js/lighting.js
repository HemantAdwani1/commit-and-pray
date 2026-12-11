/* LAST LIGHT - lighting.js : darkness layer, flashlight cone, ambient glow, light queries */
(function (LL) {
  'use strict';

  let dark = null, dctx = null;

  const L = {
    // Light state (written by the Game every frame, read by enemies for visibility tests)
    x: 0, y: 0, angle: 0,
    range: 300, spread: 0.4,         // beam length and half-angle (rad)
    ambient: 80,                     // always-on glow radius around the player
    beamOn: false,
    flicker: 1,                      // 0..1 brightness multiplier (low-battery flicker)
    color: [90, 210, 255],
    darkness: 0.965,
    burstT: 0, burstLife: 0.3,       // light burst flash timer
    burstRange: 250, burstSpread: 0.78,
    boost: 0,                        // extra ambient radius (victory sequence)

    resize(pw, ph) {
      if (!dark) dark = document.createElement('canvas');
      dark.width = pw; dark.height = ph;
      dctx = dark.getContext('2d');
    },

    angDiff(a, b) {
      let d = a - b;
      while (d > Math.PI) d -= 6.2832;
      while (d < -Math.PI) d += 6.2832;
      return Math.abs(d);
    },

    ambientR() { return L.ambient + L.boost; },

    /** Is a point of radius r inside the flashlight beam? */
    inBeam(x, y, r, spread, range) {
      if (!L.beamOn) return false;
      const dx = x - L.x, dy = y - L.y, d = Math.hypot(dx, dy);
      const rg = range || L.range;
      if (d > rg + r) return false;
      if (d < r + 6) return true;
      return L.angDiff(Math.atan2(dy, dx), L.angle) <= (spread || L.spread) + Math.atan2(r, d);
    },

    /** Is a point lit at all (beam or ambient glow)? */
    isLit(x, y, r) {
      const d = Math.hypot(x - L.x, y - L.y);
      if (d < L.ambientR() + r) return true;
      return L.inBeam(x, y, r);
    },

    burst() { L.burstT = L.burstLife; },

    update(dt) { if (L.burstT > 0) L.burstT = Math.max(0, L.burstT - dt); },

    cone(c, range, spread, alpha) {
      const g = c.createRadialGradient(L.x, L.y, 0, L.x, L.y, range);
      g.addColorStop(0, 'rgba(0,0,0,' + alpha + ')');
      g.addColorStop(0.65, 'rgba(0,0,0,' + (alpha * 0.8).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(L.x, L.y);
      c.arc(L.x, L.y, range, L.angle - spread, L.angle + spread);
      c.closePath();
      c.fill();
    },

    /**
     * Draw the darkness over the already-rendered world.
     * view = { k, ox, oy, pw, ph }: world->device transform (device pixels).
     */
    render(ctx, view) {
      if (!dctx) return;
      dctx.setTransform(1, 0, 0, 1, 0, 0);
      dctx.globalCompositeOperation = 'source-over';
      dctx.clearRect(0, 0, view.pw, view.ph);
      dctx.fillStyle = 'rgba(1,3,10,' + L.darkness + ')';
      dctx.fillRect(0, 0, view.pw, view.ph);

      dctx.setTransform(view.k, 0, 0, view.k, view.ox, view.oy);
      dctx.globalCompositeOperation = 'destination-out';

      // ambient glow
      const ar = L.ambientR();
      const ag = dctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, ar);
      ag.addColorStop(0, 'rgba(0,0,0,1)');
      ag.addColorStop(0.5, 'rgba(0,0,0,0.8)');
      ag.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = ag;
      dctx.beginPath(); dctx.arc(L.x, L.y, ar, 0, 6.2832); dctx.fill();

      // flashlight cone: soft outer + bright core
      if (L.beamOn) {
        L.cone(dctx, L.range * 0.96, L.spread * 1.3, 0.38 * L.flicker);
        L.cone(dctx, L.range, L.spread, 0.95 * L.flicker);
      }
      // light burst flash
      if (L.burstT > 0) {
        const k = L.burstT / L.burstLife;
        L.cone(dctx, L.burstRange * (1.25 - k * 0.25), L.burstSpread, Math.min(1, k * 1.4));
      }

      // composite darkness onto the main canvas
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(dark, 0, 0);

      // coloured glow on top of the lit area
      ctx.setTransform(view.k, 0, 0, view.k, view.ox, view.oy);
      ctx.globalCompositeOperation = 'lighter';
      const c = L.color, rgb = c[0] + ',' + c[1] + ',' + c[2];
      const g2 = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, ar);
      g2.addColorStop(0, 'rgba(' + rgb + ',0.13)');
      g2.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.arc(L.x, L.y, ar, 0, 6.2832); ctx.fill();
      if (L.beamOn) {
        const g3 = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.range);
        g3.addColorStop(0, 'rgba(' + rgb + ',' + (0.20 * L.flicker).toFixed(3) + ')');
        g3.addColorStop(1, 'rgba(' + rgb + ',0)');
        ctx.fillStyle = g3;
        ctx.beginPath();
        ctx.moveTo(L.x, L.y);
        ctx.arc(L.x, L.y, L.range, L.angle - L.spread, L.angle + L.spread);
        ctx.closePath(); ctx.fill();
      }
      if (L.burstT > 0) {
        const k = L.burstT / L.burstLife;
        const g4 = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.burstRange);
        g4.addColorStop(0, 'rgba(255,255,255,' + (0.5 * k).toFixed(3) + ')');
        g4.addColorStop(1, 'rgba(' + rgb + ',0)');
        ctx.fillStyle = g4;
        ctx.beginPath();
        ctx.moveTo(L.x, L.y);
        ctx.arc(L.x, L.y, L.burstRange, L.angle - L.burstSpread, L.angle + L.burstSpread);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  LL.Lighting = L;
})(window.LL = window.LL || {});
