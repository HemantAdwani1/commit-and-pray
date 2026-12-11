/* LAST LIGHT - storage.js : LocalStorage persistence (progress, scores, settings) */
(function (LL) {
  'use strict';

  const KEY = 'lastlight.save.v1';

  // Unlockable flashlight colours (cosmetic rewards, unlocked by total campaign stars)
  LL.BEAMS = [
    { id: 'cyan',    name: 'Cyan',    rgb: [90, 210, 255],  stars: 0 },
    { id: 'amber',   name: 'Amber',   rgb: [255, 190, 80],  stars: 3 },
    { id: 'violet',  name: 'Violet',  rgb: [190, 140, 255], stars: 8 },
    { id: 'emerald', name: 'Emerald', rgb: [90, 255, 170],  stars: 14 },
    { id: 'crimson', name: 'Crimson', rgb: [255, 100, 120], stars: 20 },
    { id: 'gold',    name: 'Gold',    rgb: [255, 235, 140], stars: 24 }
  ];

  function defaults() {
    return {
      version: 1,
      unlocked: 1,
      levels: {},                         // id -> { stars, score, time, kills }
      highScore: 0,
      endless: { bestWave: 0, bestScore: 0 },
      practice: { bestTime: 0, kills: 0 },
      totalKills: 0,
      settings: { master: 0.7, music: true, sfx: true, shake: true, beam: 'cyan' }
    };
  }

  function merge(base, src) {
    for (const k in src) {
      if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) &&
          base[k] && typeof base[k] === 'object') {
        merge(base[k], src[k]);
      } else {
        base[k] = src[k];
      }
    }
    return base;
  }

  const S = {
    data: defaults(),
    available: true,

    load() {
      try {
        const raw = window.localStorage.getItem(KEY);
        if (raw) S.data = merge(defaults(), JSON.parse(raw));
      } catch (e) {
        S.available = false;
        S.data = defaults();
      }
      const d = S.data;
      d.unlocked = Math.max(1, Math.min(8, d.unlocked | 0));
    },

    save() {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(S.data));
      } catch (e) {
        S.available = false;       // private mode / quota: the game keeps working in memory
      }
    },

    reset() {
      S.data = defaults();
      S.save();
    },

    totalStars() {
      let n = 0;
      for (const id in S.data.levels) n += S.data.levels[id].stars || 0;
      return n;
    },

    campaignScore() {
      let n = 0;
      for (const id in S.data.levels) n += S.data.levels[id].score || 0;
      return n;
    },

    beamUnlocked(b) { return S.totalStars() >= b.stars; },

    currentBeam() {
      const b = LL.BEAMS.find(x => x.id === S.data.settings.beam);
      return b && S.beamUnlocked(b) ? b : LL.BEAMS[0];
    },

    /** Record a finished campaign level. Returns { newBest, newlyUnlockedBeams }. */
    recordLevel(id, r) {
      const d = S.data;
      const before = S.totalStars();
      const prev = d.levels[id] || { stars: 0, score: 0, time: 0, kills: 0 };
      const newBest = r.score > prev.score;
      d.levels[id] = {
        stars: Math.max(prev.stars, r.stars),
        score: Math.max(prev.score, r.score),
        time: prev.time ? Math.min(prev.time, r.time) : r.time,
        kills: Math.max(prev.kills, r.kills)
      };
      d.unlocked = Math.max(d.unlocked, Math.min(8, id + 1));
      d.highScore = Math.max(d.highScore, r.score);
      d.totalKills += r.kills;
      S.save();
      const after = S.totalStars();
      const fresh = LL.BEAMS.filter(b => b.stars > before && b.stars <= after);
      return { newBest, fresh };
    },

    recordEndless(wave, score, kills) {
      const e = S.data.endless;
      const best = wave > e.bestWave || score > e.bestScore;
      e.bestWave = Math.max(e.bestWave, wave);
      e.bestScore = Math.max(e.bestScore, score);
      S.data.highScore = Math.max(S.data.highScore, score);
      S.data.totalKills += kills || 0;
      S.save();
      return best;
    },

    recordPractice(time, kills) {
      const p = S.data.practice;
      p.bestTime = Math.max(p.bestTime, time);
      p.kills += kills || 0;
      S.data.totalKills += kills || 0;
      S.save();
    }
  };

  LL.Storage = S;
})(window.LL = window.LL || {});
