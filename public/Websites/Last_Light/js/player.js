/* LAST LIGHT - player.js : the player, their flashlight, battery and burst energy */
(function (LL) {
  'use strict';

  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class Player {
    constructor(g) {
      this.g = g;
      this.r = 12;
      this.reset();
    }

    reset() {
      const g = this.g;
      this.x = g.W / 2; this.y = g.H / 2;
      this.vx = 0; this.vy = 0;
      this.maxHp = 100; this.hp = 100;
      this.battery = 100; this.energy = 100;
      this.aim = -Math.PI / 2;
      this.focus = 0.45; this.focusT = 0.45;
      this.lightWanted = true; this.beamActive = true;
      this.spread = 0.3; this.range = 300; this.beamDps = 0.7;
      this.burstCd = 0; this.inv = 0; this.shield = 0; this.speedT = 0; this.hurtFlash = 0;
      this.stepT = 0; this.anim = 0;
      this.lowWarned = false; this.emptyWarned = false;
      this.dist = 0; this.aimTurn = 0;       // used by the tutorial
    }

    collide() {
      const g = this.g, r = this.r;
      const obs = g.obstacles;
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        const dx = this.x - o.x, dy = this.y - o.y;
        const d = Math.hypot(dx, dy), min = o.r + r;
        if (d < min) {
          const nx = d > 0.001 ? dx / d : 1, ny = d > 0.001 ? dy / d : 0;
          this.x = o.x + nx * min; this.y = o.y + ny * min;
        }
      }
      this.x = clamp(this.x, r, g.W - r);
      this.y = clamp(this.y, r, g.H - r);
    }

    update(dt) {
      const C = LL.Controls, g = this.g;
      C.poll();

      // ---- movement (smoothed acceleration) ----
      const sp = 190 * (this.speedT > 0 ? 1.45 : 1);
      const k = Math.min(1, dt * 14);
      this.vx += (C.move.x * sp - this.vx) * k;
      this.vy += (C.move.y * sp - this.vy) * k;
      const ox = this.x, oy = this.y;
      this.x += this.vx * dt; this.y += this.vy * dt;
      this.collide();
      const moved = Math.hypot(this.x - ox, this.y - oy);
      this.dist += moved;
      this.anim += moved * 0.05;
      this.stepT -= dt;
      if (moved > 1.5 && this.stepT <= 0) { LL.Audio.play('step'); this.stepT = 0.3; }
      if (this.speedT > 0 && moved > 1.5 && Math.random() < dt * 40) {
        LL.Particles.emit(this.x, this.y, { n: 1, color: [255, 220, 90], speed: 20, life: 0.35, size: 3 });
      }

      // ---- aim (smooth) ----
      const a = C.getAim(this.x, this.y, g.toWorld);
      if (a !== null) {
        let d = a - this.aim;
        while (d > Math.PI) d -= 6.2832;
        while (d < -Math.PI) d += 6.2832;
        const turn = d * Math.min(1, dt * 20);
        this.aim += turn;
        this.aimTurn += Math.abs(turn);
      }

      // ---- flashlight controls ----
      if (C.flags.focus) {
        this.focusT = clamp(this.focusT + C.flags.focus * 0.22, 0, 1);
        C.flags.focus = 0;
      }
      this.focus += (this.focusT - this.focus) * Math.min(1, dt * 8);
      if (C.flags.light) {
        C.flags.light = false;
        this.lightWanted = !this.lightWanted;
        LL.Audio.play('light');
      }
      const f = this.focus;
      this.spread = lerp(0.62, 0.2, f);                 // wide beam <-> narrow beam
      this.range = g.lightRange * lerp(0.78, 1.3, f);   // narrow beam reaches further
      this.beamDps = lerp(0.5, 1.15, f);                // narrow beam burns faster

      // ---- battery ----
      this.beamActive = this.lightWanted && this.battery > 0;
      if (this.beamActive) {
        this.battery = Math.max(0, this.battery - g.drain * (1 + f * 0.25) * dt);
        if (this.battery <= 0 && !this.emptyWarned) {
          this.emptyWarned = true;
          g.say('Battery empty! Find a battery pack', '#ff9a6a');
        } else if (this.battery < 20 && !this.lowWarned) {
          this.lowWarned = true;
          g.say('Battery low!', '#ffd36a');
        }
      }
      if (this.battery > 30) { this.lowWarned = false; this.emptyWarned = false; }

      // ---- special energy + timers ----
      this.energy = Math.min(100, this.energy + 3.2 * dt);
      this.burstCd = Math.max(0, this.burstCd - dt);
      this.inv = Math.max(0, this.inv - dt);
      this.shield = Math.max(0, this.shield - dt);
      this.speedT = Math.max(0, this.speedT - dt);
      this.hurtFlash = Math.max(0, this.hurtFlash - dt);
      if (g.mode === 'practice') this.hp = Math.min(this.maxHp, this.hp + 2.5 * dt);
    }

    /** Returns true if damage was dealt. */
    hurt(dmg, fx, fy) {
      const g = this.g;
      if (this.inv > 0) return false;
      if (this.shield > 0) {
        this.inv = 0.3;
        LL.Audio.play('shield');
        LL.Particles.ring(this.x, this.y, 40, [120, 200, 255], 0.3, 3);
        return false;
      }
      this.hp -= dmg;
      g.stats.damage += dmg;
      this.inv = 0.75; this.hurtFlash = 0.35;
      const a = Math.atan2(this.y - fy, this.x - fx);
      this.vx += Math.cos(a) * 300; this.vy += Math.sin(a) * 300;
      LL.Audio.play('hurt');
      LL.Particles.emit(this.x, this.y, { n: 14, color: [255, 90, 90], speed: 140, life: 0.5, size: 2.6 });
      g.shake(7);
      if (this.hp <= 0) {
        if (g.mode === 'practice') { this.hp = this.maxHp * 0.5; }
        else { this.hp = 0; g.playerDied(); }
      }
      return true;
    }

    draw(ctx) {
      const c = LL.Lighting.color;
      ctx.save();
      ctx.translate(this.x, this.y);
      if (this.shield > 0) {
        const pulse = 0.6 + 0.4 * Math.sin(performance.now() * 0.012);
        ctx.strokeStyle = 'rgba(130,210,255,' + (0.5 + 0.4 * pulse) + ')';
        ctx.fillStyle = 'rgba(120,200,255,0.10)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, this.r + 8 + pulse * 2, 0, 6.2832); ctx.fill(); ctx.stroke();
      }
      if (this.inv > 0 && this.shield <= 0) ctx.globalAlpha = Math.sin(performance.now() * 0.05) > 0 ? 1 : 0.35;
      const bob = 1 + 0.05 * Math.sin(this.anim * 3);
      ctx.rotate(this.aim);
      ctx.scale(bob, 2 - bob);
      // lamp barrel
      ctx.fillStyle = '#9fb7d8';
      ctx.fillRect(this.r - 3, -4, 11, 8);
      // body
      const bg = ctx.createRadialGradient(-3, -3, 2, 0, 0, this.r);
      bg.addColorStop(0, this.hurtFlash > 0 ? '#ff9a9a' : '#4a78b8');
      bg.addColorStop(1, '#14264a');
      ctx.fillStyle = bg;
      ctx.strokeStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, this.r, 0, 6.2832); ctx.fill(); ctx.stroke();
      // visor
      ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.9)';
      ctx.fillRect(2, -5, 5, 10);
      ctx.restore();
    }

    /** Post-darkness glow of the lamp lens. */
    drawGlow(ctx) {
      const lx = this.x + Math.cos(this.aim) * (this.r + 9), ly = this.y + Math.sin(this.aim) * (this.r + 9);
      const c = LL.Lighting.color, on = this.beamActive;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, on ? 16 : 7);
      g.addColorStop(0, on ? 'rgba(255,255,255,0.95)' : 'rgba(200,200,220,0.35)');
      g.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lx, ly, on ? 16 : 7, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
  }

  LL.Player = Player;
})(window.LL = window.LL || {});
