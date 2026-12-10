/* Tombol Petunjuk: hitung langkah terbaik untuk pemain yang sedang jalan lalu tandai di papan */
(function () {
  'use strict';
  var Catur = window.Catur, C = window.Chess, game = Catur.game;
  var NAMA = { K: 'Raja', Q: 'Menteri', R: 'Benteng', B: 'Gajah', N: 'Kuda', P: 'Pion' };
  var busy = false;

  function $(id) { return document.getElementById(id); }

  $('btnHint').onclick = function () {
    var st = game.status(), turn = game.pos.turn, btn = $('btnHint');
    if (busy) return;
    if (st.over || Catur.forced) { Catur.setHint(null, 'Game sudah selesai'); return; }
    if (!Catur.canMove(turn)) { Catur.setHint(null, 'Petunjuk hanya saat giliranmu'); return; }
    busy = true; btn.disabled = true;
    Catur.setHint(null, 'Sedang berpikir...');
    setTimeout(function () {
      var m = null, san = '';
      try { m = C.best(game.pos, 1200); } catch (e) {}
      busy = false; btn.disabled = false;
      if (!m) { Catur.setHint(null, 'Tidak ada langkah'); return; }
      var h = game.play(m.from, m.to, m.promo);
      if (h) { san = h.san; game.undo(); }
      Catur.setHint(m, 'Coba: ' + NAMA[m.piece.toUpperCase()] + ' ' + C.name(m.from) + ' \u2192 ' + C.name(m.to) + (san ? ' (' + san + ')' : ''));
    }, 30);
  };
})();
