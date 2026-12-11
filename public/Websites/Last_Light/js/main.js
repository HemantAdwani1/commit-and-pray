/* LAST LIGHT - main.js : boot sequence */
(function (LL) {
  'use strict';

  function boot() {
    LL.Storage.load();
    LL.UI.init();
    LL.Game.init();
    LL.Controls.init(document.getElementById('app'), document.getElementById('touch'));
    LL.Controls.on.pause = LL.Game.onEsc;
    LL.Controls.on.mute = function () {
      const st = LL.Storage.data.settings, on = !(st.sfx || st.music);
      st.sfx = on; st.music = on; LL.Storage.save(); LL.Audio.refresh();
      LL.Game.say(on ? 'Sound on' : 'Sound off', '#9fd8ff');
    };
    LL.UI.show('menu');
    window.addEventListener('beforeunload', function () { LL.Game.leaveRun(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.LL = window.LL || {});
