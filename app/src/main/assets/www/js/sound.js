/* Efek suara (Howler + data-URI dari sfx-data.js) */
(function () {
  'use strict';
  var Catur = window.Catur, H = {}, muted = false;

  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  muted = lsGet('catur.mute') === '1';

  if (window.Howl && window.SFX) {
    Object.keys(window.SFX).forEach(function (k) {
      try { H[k] = new window.Howl({ src: [window.SFX[k]], format: ['wav'], volume: 0.9 }); } catch (e) {}
    });
  }

  function play(name) {
    if (muted || !H[name]) return;
    try { H[name].play(); } catch (e) {}
  }

  /* Dipanggil ui.js setiap ada satu langkah baru (langkah sendiri maupun lawan) */
  Catur.sfx = function (h, st) {
    var m = h.m, n = 'move';
    if (st.check) n = 'check';
    else if (m.flag === 'p') n = 'promote';
    else if (m.flag === 'k' || m.flag === 'q') n = 'castle';
    else if (m.captured) n = 'capture';
    play(n);
  };

  /* Dipanggil ui.js sekali saat game selesai */
  Catur.sfxEnd = function (st) {
    var n = 'draw', ctx = Catur.online && Catur.online.ctx && Catur.online.ctx();
    if (st.result !== 'draw') n = (!ctx || st.result === ctx.color) ? 'win' : 'lose';
    setTimeout(function () { play(n); }, 250);
  };

  Catur.play = play;

  function paint() {
    var b = $('btnSound');
    if (b) b.innerHTML = '<i class="fa-solid ' + (muted ? 'fa-volume-xmark' : 'fa-volume-high') + '"></i>';
  }
  $('btnSound').onclick = function () {
    muted = !muted;
    lsSet('catur.mute', muted ? '1' : '0');
    paint();
    if (!muted) play('move');
  };
  paint();
})();
