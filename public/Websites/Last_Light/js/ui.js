/* LAST LIGHT - ui.js : screens, HUD, toasts, settings, level select, result screens */
(function (LL) {
  'use strict';

  const $ = id => document.getElementById(id);
  const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const num = n => Math.round(n).toLocaleString('en-US');

  const SUBMENUS = ['levels', 'howto', 'settings', 'credits'];

  const UI = LL.UI = {
    current: null,
    els: {},
    cache: {},

    init() {
      const E = UI.els;
      ['hud', 'toast', 'banner', 'banner-t', 'banner-s', 'hint', 'h-mode', 'h-score', 'h-obj', 'h-enemies', 'h-fx',
        'b-hp', 'b-bat', 'b-sp', 'boss', 'b-boss', 'level-grid', 'levels-sub', 'menu-stats', 'btn-sound'
      ].forEach(id => { E[id] = $(id); });
      UI.screens = Array.prototype.slice.call(document.querySelectorAll('.screen'));

      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
      window.addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });

      // one delegated click handler for every button with data-act
      $('app').addEventListener('click', e => {
        const el = e.target.closest('[data-act]');
        if (!el || el.disabled) return;
        LL.Audio.init();
        LL.Audio.play('click');
        UI.act(el.getAttribute('data-act'), el);
      });
      $('app').addEventListener('mouseover', e => {
        const el = e.target.closest('.btn, .lvl:not(.locked), .toggle, .beam');
        if (el && !el.contains(e.relatedTarget)) LL.Audio.play('hover');
      });
      // browsers only allow audio after a user gesture
      ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, () => LL.Audio.init(), { passive: true }));

      const master = $('set-master');
      master.addEventListener('input', () => {
        LL.Storage.data.settings.master = master.value / 100;
        LL.Audio.refresh();
      });
      master.addEventListener('change', () => { LL.Storage.save(); LL.Audio.play('click'); });

      UI.buildBeams();
      UI.refreshSettings();
      UI.menuStats();
    },

    // ------------------------------------------------------------ screens
    show(id) {
      UI.current = id;
      if (id === 'levels') UI.buildLevels();
      if (id === 'menu') UI.menuStats();
      if (id === 'settings') UI.refreshSettings();
      if (id === 'pause') UI.refreshSound();
      for (const s of UI.screens) s.classList.toggle('active', s.id === id);
      const first = document.querySelector('#' + id + ' .btn.primary, #' + id + ' .btn');
      if (first && typeof first.focus === 'function' && id !== 'levels') { try { first.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    },

    hideScreens() {
      UI.current = null;
      for (const s of UI.screens) s.classList.remove('active');
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    },

    enterGame(g) {
      UI.hideScreens();
      document.body.classList.add('playing');
      UI.els.hud.classList.remove('hidden');
      UI.cache = {};
      UI.els.boss.classList.add('hidden');
      UI.hint(g.hintText || '');
      const lv = g.lvl;
      UI.els['h-mode'].textContent = g.mode === 'campaign' ? 'LEVEL ' + lv.id : g.mode === 'endless' ? 'ENDLESS' : 'PRACTICE';
    },

    leaveGame() {
      document.body.classList.remove('playing');
      UI.els.hud.classList.add('hidden');
      UI.els.banner.classList.remove('show');
      UI.els.toast.classList.remove('show');
      UI.hint('');
    },

    hudHide() { UI.els.hud.classList.add('hidden'); },

    // -------------------------------------------------------------- actions
    act(a, el) {
      const G = LL.Game, S = LL.Storage, st = S.data.settings;
      switch (a) {
        case 'campaign': UI.show('levels'); break;
        case 'endless': G.start('endless'); break;
        case 'practice': G.start('practice'); break;
        case 'howto': case 'settings': case 'credits': UI.show(a); break;
        case 'menu-show': UI.show('menu'); break;
        case 'pause': G.pause(); break;
        case 'resume': G.resume(); break;
        case 'restart': G.restart(); break;
        case 'menu': G.toMenu(); break;
        case 'next': G.nextLevel(); break;
        case 'sound': {
          const on = !(st.sfx || st.music);
          st.sfx = on; st.music = on; S.save(); LL.Audio.refresh(); UI.refreshSound(); UI.refreshSettings();
          break;
        }
        case 'tog-music': st.music = !st.music; S.save(); LL.Audio.refresh(); UI.refreshSettings(); break;
        case 'tog-sfx': st.sfx = !st.sfx; S.save(); LL.Audio.refresh(); UI.refreshSettings(); if (st.sfx) LL.Audio.play('click'); break;
        case 'tog-shake': st.shake = !st.shake; S.save(); UI.refreshSettings(); break;
        case 'beam': {
          const b = LL.BEAMS.find(x => x.id === el.getAttribute('data-id'));
          if (b && S.beamUnlocked(b)) { st.beam = b.id; S.save(); UI.refreshSettings(); }
          break;
        }
        case 'level': {
          const id = parseInt(el.getAttribute('data-id'), 10);
          if (id <= S.data.unlocked) G.start('campaign', id);
          break;
        }
        case 'reset':
          if (window.confirm('Erase all saved progress, scores and unlocks?')) { S.reset(); LL.Audio.refresh(); UI.refreshSettings(); UI.menuStats(); }
          break;
      }
    },

    // ------------------------------------------------------------ settings
    buildBeams() {
      const box = $('beam-opts');
      box.innerHTML = '';
      LL.BEAMS.forEach(b => {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'beam'; btn.setAttribute('data-act', 'beam'); btn.setAttribute('data-id', b.id);
        btn.style.setProperty('--c', 'rgb(' + b.rgb.join(',') + ')');
        btn.innerHTML = '<i></i><span>' + b.name + '</span><small></small>';
        box.appendChild(btn);
      });
    },

    refreshSettings() {
      const st = LL.Storage.data.settings;
      $('set-master').value = Math.round(st.master * 100);
      const set = (id, on) => { const b = $(id); b.textContent = on ? 'ON' : 'OFF'; b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); };
      set('tog-music', st.music); set('tog-sfx', st.sfx); set('tog-shake', st.shake);
      const cur = LL.Storage.currentBeam().id;
      document.querySelectorAll('.beam').forEach(btn => {
        const b = LL.BEAMS.find(x => x.id === btn.getAttribute('data-id'));
        const ok = LL.Storage.beamUnlocked(b);
        btn.classList.toggle('locked', !ok);
        btn.classList.toggle('sel', ok && b.id === cur);
        btn.querySelector('small').textContent = ok ? '' : b.stars + ' ★';
      });
      UI.refreshSound();
    },

    refreshSound() {
      const st = LL.Storage.data.settings;
      UI.els['btn-sound'].textContent = 'Sound: ' + (st.sfx || st.music ? 'ON' : 'OFF');
    },

    // ----------------------------------------------------- menu / level grid
    menuStats() {
      const d = LL.Storage.data;
      UI.els['menu-stats'].innerHTML =
        '<span>High score <b>' + num(d.highScore) + '</b></span>' +
        '<span>Stars <b>' + LL.Storage.totalStars() + '/24</b></span>' +
        '<span>Endless best <b>wave ' + d.endless.bestWave + '</b></span>';
    },

    buildLevels() {
      const d = LL.Storage.data, grid = UI.els['level-grid'];
      grid.innerHTML = '';
      UI.els['levels-sub'].textContent = 'Stars ' + LL.Storage.totalStars() + ' / 24   -   High score ' + num(d.highScore);
      LL.LEVELS.forEach(lv => {
        const rec = d.levels[lv.id], locked = lv.id > d.unlocked;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lvl' + (locked ? ' locked' : '');
        b.setAttribute('data-act', 'level'); b.setAttribute('data-id', lv.id);
        if (locked) b.disabled = true;
        const stars = rec ? rec.stars : 0;
        b.innerHTML =
          '<span class="n">' + lv.id + '</span>' +
          '<span class="t"><b>' + lv.name + '</b><small>' + (locked ? 'Locked - clear level ' + (lv.id - 1) : lv.desc) + '</small></span>' +
          '<span class="s">' + (locked ? '🔒' : '★'.repeat(stars) + '<u>' + '★'.repeat(3 - stars) + '</u>') + '</span>' +
          (rec ? '<span class="b">Best ' + num(rec.score) + '</span>' : '');
        grid.appendChild(b);
      });
    },

    // ----------------------------------------------------------- HUD / toasts
    hint(txt) {
      const h = UI.els.hint;
      h.textContent = txt || '';
      h.classList.toggle('show', !!txt);
    },

    toast(msg, color) {
      const t = UI.els.toast;
      t.textContent = msg;
      t.style.color = color || '#dff6ff';
      t.classList.remove('show');
      void t.offsetWidth;                  // restart the CSS animation
      t.classList.add('show');
    },

    banner(title, sub) {
      const b = UI.els.banner;
      $('banner-t').textContent = title;
      $('banner-s').textContent = sub || '';
      b.classList.remove('show');
      void b.offsetWidth;
      b.classList.add('show');
    },

    /** Called every frame; only touches the DOM when a displayed value changes. */
    hud(g) {
      const c = UI.cache, E = UI.els, p = g.player;
      const hp = Math.round(p.hp / p.maxHp * 100), bat = Math.round(p.battery),
        sp = Math.round(p.energy), sc = g.score, en = g.enemies.length;
      if (hp !== c.hp) { c.hp = hp; E['b-hp'].style.width = hp + '%'; E['b-hp'].parentNode.classList.toggle('low', hp < 30); }
      if (bat !== c.bat) { c.bat = bat; E['b-bat'].style.width = bat + '%'; E['b-bat'].parentNode.classList.toggle('low', bat < 20); }
      if (sp !== c.sp) { c.sp = sp; E['b-sp'].style.width = sp + '%'; E['b-sp'].parentNode.classList.toggle('ready', sp >= 34); }
      if (sc !== c.sc) { c.sc = sc; E['h-score'].textContent = num(sc); }
      if (en !== c.en) { c.en = en; E['h-enemies'].textContent = 'Enemies ' + en; }
      const obj = g.objText();
      if (obj !== c.obj) { c.obj = obj; E['h-obj'].textContent = obj; }
      const fx = (p.speedT > 0 ? 'SPEED ' + Math.ceil(p.speedT) + 's  ' : '') + (p.shield > 0 ? 'SHIELD ' + Math.ceil(p.shield) + 's' : '') +
        (!p.lightWanted ? 'LIGHT OFF' : '');
      if (fx !== c.fx) { c.fx = fx; E['h-fx'].textContent = fx; }
      let boss = null;
      for (let i = 0; i < g.enemies.length; i++) if (g.enemies[i].type === 'boss') { boss = g.enemies[i]; break; }
      const bv = boss ? Math.max(0, Math.round(boss.hp / boss.maxHp * 100)) : -1;
      if (bv !== c.boss) {
        c.boss = bv;
        E.boss.classList.toggle('hidden', bv < 0);
        if (bv >= 0) E['b-boss'].style.width = bv + '%';
      }
      if (g.lvl.tutorial && g.hintText !== c.hint) { c.hint = g.hintText; UI.hint(g.hintText); }
      if (g.lvl.tutorial && g.tStep >= 5 && c.hint !== '') { c.hint = ''; UI.hint(''); }
    },

    // ---------------------------------------------------------- result screens
    showComplete(r) {
      $('c-name').textContent = 'Level ' + r.id + ' - ' + r.name;
      $('c-score').textContent = num(r.score);
      $('c-kills').textContent = r.kills;
      $('c-time').textContent = fmt(r.time);
      const stars = $('c-stars').children;
      for (let i = 0; i < 3; i++) {
        stars[i].classList.remove('on');
        stars[i].style.animationDelay = (0.35 + i * 0.35) + 's';
        if (i < r.stars) stars[i].classList.add('on');
      }
      $('c-bonus').innerHTML = r.bonuses.map(b => '<li>' + b.name + '<b>+' + num(b.pts) + '</b></li>').join('');
      $('c-crit').innerHTML = r.criteria.map(c => '<li class="' + (c.ok ? 'ok' : 'no') + '">' + (c.ok ? '✔ ' : '✖ ') + c.text + '</li>').join('');
      const notes = [];
      if (r.newBest) notes.push('New personal best!');
      r.beams.forEach(b => notes.push('Unlocked: ' + b.name + ' flashlight'));
      if (r.id < 8) notes.push('Level ' + (r.id + 1) + ' unlocked');
      $('c-new').textContent = notes.join('   -   ');
      $('btn-next').style.display = r.id < 8 ? '' : 'none';
      UI.show('complete');
      LL.Audio.play('complete');
    },

    showOver(r) {
      const campaign = r.mode === 'campaign';
      $('o-sub').textContent = campaign ? 'Level - ' + r.level : r.mode === 'endless' ? 'Endless Survival' : 'Practice';
      $('o-score').textContent = num(r.score);
      $('o-time').textContent = fmt(r.time);
      if (r.mode === 'endless') { $('o-xl').textContent = 'Wave reached'; $('o-xv').textContent = r.wave; }
      else { $('o-xl').textContent = 'Enemies defeated'; $('o-xv').textContent = r.kills; }
      let line = 'High score ' + num(r.best);
      if (r.mode === 'endless') line = (r.newBest ? 'New record!  ' : '') + 'Best wave ' + r.bestWave + '   -   ' + line;
      else if (r.score >= r.best && r.score > 0) line = 'New high score!';
      $('o-best').textContent = line;
      UI.show('over');
    },

    showVictory(r) {
      const S = LL.Storage;
      $('v-score').textContent = num(r.score);
      $('v-total').textContent = num(S.campaignScore());
      $('v-allstars').textContent = S.totalStars() + ' / 24';
      $('v-kills').textContent = num(S.data.totalKills);
      const stars = $('v-stars').children;
      for (let i = 0; i < 3; i++) {
        stars[i].classList.toggle('on', i < r.stars);
        stars[i].style.animationDelay = (0.6 + i * 0.4) + 's';
      }
      const notes = [];
      if (r.newBest) notes.push('New personal best!');
      r.beams.forEach(b => notes.push('Unlocked: ' + b.name + ' flashlight'));
      $('v-new').textContent = notes.join('   -   ');
      UI.show('victory');
    }
  };
})(window.LL = window.LL || {});
