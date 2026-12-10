/* Antarmuka papan catur (mode lokal: dua pemain satu perangkat) */
(function () {
  'use strict';
  var C = window.Chess;
  var game = new C.Game();
  var orient = 'w', sel = -1, targets = [], last = null, prevLen = 0, endSeen = null, hint = null, hintText = '';
  function newGid() { return Date.now() + ':' + Math.random().toString(36).slice(2, 7); }
  var GLYPH = { K: '\u265A', Q: '\u265B', R: '\u265C', B: '\u265D', N: '\u265E', P: '\u265F' };
  var VS = '\uFE0E';
  var NAMA = { w: 'Putih', b: 'Hitam' };
  var ALASAN = {
    kebuntuan: 'Remis: kebuntuan (stalemate)',
    materi: 'Remis: materi tidak cukup',
    menyerah: 'Menyerah',
    pengulangan: 'Remis: posisi berulang tiga kali',
    limapuluh: 'Remis: aturan 50 langkah'
  };

  function $(id) { return document.getElementById(id); }
  var boardEl = $('board'), cells = [];

  /* Titik sambung untuk mode online (Part 3):
     canMove(warna) -> boleh jalan?  onMove(uci) dipanggil setelah langkah lokal. */
  var Catur = window.Catur = {
    game: game,
    canMove: function () { return true; },
    onMove: null,
    onNewGame: null,
    gid: newGid(),
    endKey: function () { return Catur.gid; },
    sfx: null,
    sfxEnd: null,
    onEnd: null,
    onHome: null,
    setHint: function (m, text) { hint = m ? { from: m.from, to: m.to } : null; hintText = text || ''; render(); },
    newHandler: null,
    noUndo: false,
    forced: null,
    labels: { w: null, b: null },
    showModal: showModal,
    markLast: markLast,
    forceResult: forceResult,
    render: render,
    setOrient: function (o) { orient = o; render(); },
    afterMove: afterMove,
    reset: resetGame
  };

  function curSt() {
    if (Catur.forced) return { over: true, result: Catur.forced.result, reason: Catur.forced.reason, check: false };
    return game.status();
  }
  function wn(c) { return Catur.labels[c] || NAMA[c]; }
  function lab(c) { return Catur.labels[c] ? Catur.labels[c] + ' (' + NAMA[c] + ')' : NAMA[c]; }
  function markLast() {
    var h = game.hist[game.hist.length - 1];
    last = h ? { from: h.m.from, to: h.m.to } : null;
    sel = -1; targets = []; hint = null; hintText = '';
  }
  function forceResult(r) {
    Catur.forced = r;
    sel = -1; targets = [];
    render();
    showResult(curSt());
  }

  function build() {
    var i, d;
    boardEl.innerHTML = '';
    for (i = 0; i < 64; i++) {
      d = document.createElement('div');
      d.className = 'sq';
      d.setAttribute('data-i', i);
      boardEl.appendChild(d);
      cells.push(d);
    }
    boardEl.addEventListener('click', function (e) {
      var t = e.target;
      while (t && t !== boardEl && !t.getAttribute('data-i')) t = t.parentNode;
      if (!t || t === boardEl) return;
      var i = parseInt(t.getAttribute('data-i'), 10);
      click(orient === 'w' ? i : 63 - i);
    });
  }

  function render() {
    var p = game.pos, st = curSt(), i, s, r, c, d, pc, cls, html;
    var kingSq = st.check ? p.b.indexOf(p.turn === 'w' ? 'K' : 'k') : -1;
    var n = game.hist.length, anim = null;
    if (n > prevLen && n - prevLen <= 2) {
      anim = game.hist[n - 1];
      if (Catur.sfx) Catur.sfx(anim, st);
    }
    prevLen = n;
    for (i = 0; i < 64; i++) {
      s = orient === 'w' ? i : 63 - i;
      r = s >> 3; c = s & 7;
      pc = p.b[s];
      cls = 'sq ' + (((r + c) % 2) ? 'd' : 'l');
      if (s === sel) cls += ' sel';
      if (hint && s === hint.from) cls += ' hf';
      if (hint && s === hint.to) cls += ' ht';
      if (last && (s === last.from || s === last.to)) cls += ' lm';
      if (s === kingSq) cls += ' ck';
      if (targets.indexOf(s) >= 0) cls += pc ? ' tc' : ' tg';
      html = '';
      if (i % 8 === 0) html += '<span class="co r">' + (8 - r) + '</span>';
      if (i >= 56) html += '<span class="co f">' + 'abcdefgh'[c] + '</span>';
      if (pc) html += '<span class="pc ' + (C.colorOf(pc) === 'w' ? 'pw' : 'pb') + '">' + GLYPH[pc.toUpperCase()] + VS + '</span>';
      d = cells[i];
      d.className = cls;
      d.innerHTML = html;
    }
    var top = orient === 'w' ? 'b' : 'w', bot = orient;
    $('topName').textContent = lab(top);
    $('botName').textContent = lab(bot);
    var cap = captured(), vc = Catur.voice || {};
    $('topCap').innerHTML = cap[top]; $('botCap').innerHTML = cap[bot];
    $('topVoice').style.display = vc[top] ? '' : 'none';
    $('botVoice').style.display = vc[bot] ? '' : 'none';
    $('topDot').className = 'dot' + (!st.over && p.turn === top ? ' on' : '');
    $('botDot').className = 'dot' + (!st.over && p.turn === bot ? ' on' : '');
    $('status').textContent = statusText(st);
    $('hintInfo').textContent = hintText;
    $('btnUndo').disabled = game.hist.length === 0;
    $('btnUndo').style.display = Catur.noUndo ? 'none' : '';
    renderMoves();
    if (anim) animateMove(anim.m);
  }

  /* bidak lawan yang sudah dimakan tiap pemain + selisih nilai */
  var VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9 }, ORD = 'QRBNP';
  function captured() {
    var by = { w: [], b: [] }, sc = { w: 0, b: 0 }, out = { w: '', b: '' };
    game.hist.forEach(function (h) {
      var cp = h.m.captured, k;
      if (!cp) return;
      k = C.colorOf(cp) === 'w' ? 'b' : 'w';
      by[k].push(cp); sc[k] += VAL[cp.toUpperCase()] || 0;
    });
    ['w', 'b'].forEach(function (k) {
      by[k].sort(function (a, b) { return ORD.indexOf(a.toUpperCase()) - ORD.indexOf(b.toUpperCase()); });
      out[k] = by[k].map(function (cp) {
        return '<span class="pc ' + (C.colorOf(cp) === 'w' ? 'pw' : 'pb') + '">' + GLYPH[cp.toUpperCase()] + VS + '</span>';
      }).join('');
      if (sc[k] > sc[k === 'w' ? 'b' : 'w']) out[k] += '<span class="adv">+' + (sc[k] - sc[k === 'w' ? 'b' : 'w']) + '</span>';
    });
    return out;
  }

  /* ---------- animasi bidak ---------- */
  function reduced() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function di(s) { return orient === 'w' ? s : 63 - s; }
  function pieceAt(s) {
    var c = cells[di(s)];
    return c && c.querySelector ? c.querySelector('.pc') : null;
  }
  function slide(from, to, promo) {
    var el = pieceAt(to), a = di(from), b = di(to), size, dx, dy, dist, an, t;
    if (!el || !el.animate) return;
    size = boardEl.clientWidth / 8;
    dx = ((a & 7) - (b & 7)) * size; dy = ((a >> 3) - (b >> 3)) * size;
    dist = Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
    t = Math.min(300, 140 + dist * 24);
    el.style.zIndex = 6;
    an = el.animate([
      { transform: 'translate(' + dx + 'px,' + dy + 'px)' + (promo ? ' scale(.7)' : '') },
      { transform: 'translate(0,0) scale(1)' }
    ], { duration: t, easing: 'cubic-bezier(.22,.8,.25,1)' });
    an.onfinish = an.oncancel = function () { el.style.zIndex = ''; };
  }
  function ghost(sq, piece) {
    var c = cells[di(sq)], g;
    if (!c || !c.appendChild) return;
    g = document.createElement('span');
    g.className = 'pc ' + (C.colorOf(piece) === 'w' ? 'pw' : 'pb');
    g.style.position = 'absolute';
    g.textContent = GLYPH[piece.toUpperCase()] + VS;
    c.appendChild(g);
    if (!g.animate) { c.removeChild(g); return; }
    g.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.5)' }], { duration: 260, easing: 'ease-out' })
      .onfinish = function () { if (g.parentNode) g.parentNode.removeChild(g); };
  }
  function animateMove(m) {
    if (reduced()) return;
    if (m.captured) ghost(m.flag === 'e' ? (m.from >> 3) * 8 + (m.to & 7) : m.to, m.captured);
    slide(m.from, m.to, m.flag === 'p');
    if (m.flag === 'k') slide(m.to + 1, m.to - 1);
    if (m.flag === 'q') slide(m.to - 2, m.to + 1);
  }

  function statusText(st) {
    if (st.over) {
      if (st.result === 'draw') return ALASAN[st.reason] || 'Remis';
      if (st.reason === 'menyerah') return wn(st.result) + ' menang: lawan menyerah';
      return 'Skakmat! ' + wn(st.result) + ' menang';
    }
    return (st.check ? 'Skak! ' : '') + 'Giliran ' + NAMA[game.pos.turn];
  }

  function renderMoves() {
    var el = $('moves'), out = '', i;
    for (i = 0; i < game.hist.length; i++) {
      if (i % 2 === 0) out += (i ? '</span>' : '') + '<span class="mv"><b>' + (i / 2 + 1) + '.</b>';
      out += ' ' + game.hist[i].san;
    }
    if (out) out += '</span>';
    el.innerHTML = out;
    el.scrollTop = el.scrollHeight;
  }

  function click(s) {
    var st = curSt(), p = game.pos, pc = p.b[s];
    if (st.over || !Catur.canMove(p.turn)) return;
    if (sel >= 0 && targets.indexOf(s) >= 0) {
      var ms = game.movesFrom(sel).filter(function (m) { return m.to === s; });
      if (ms.length && ms[0].flag === 'p') askPromotion(sel, s);
      else doMove(sel, s);
      return;
    }
    if (pc && C.colorOf(pc) === p.turn && s !== sel) {
      sel = s;
      targets = game.movesFrom(s).map(function (m) { return m.to; });
    } else { sel = -1; targets = []; }
    render();
  }

  function doMove(from, to, promo) {
    var h = game.play(from, to, promo);
    sel = -1; targets = []; hint = null; hintText = '';
    if (!h) { render(); return; }
    last = { from: from, to: to };
    render();
    if (Catur.onMove) Catur.onMove(h.uci);
    afterMove();
  }

  function afterMove() {
    var st = curSt();
    if (st.over) setTimeout(function () { showResult(st); }, 350);
  }

  function showResult(st) {
    var title, text = '', extra = '', key = Catur.endKey(), fresh = key !== endSeen;
    endSeen = key;
    if (fresh) {
      if (Catur.sfxEnd) Catur.sfxEnd(st);
      if (Catur.onEnd) extra = Catur.onEnd(st) || '';
    }
    if (st.result === 'draw') { title = 'Remis'; text = (ALASAN[st.reason] || '').replace('Remis: ', ''); }
    else { title = wn(st.result) + ' menang'; text = st.reason === 'menyerah' ? 'Lawan menyerah' : 'Skakmat'; }
    if (extra) text += '\n\n' + extra;
    showModal(title, text, [
      { t: 'Tutup' },
      { t: 'Game baru', pri: true, f: newGame }
    ]);
  }

  function askPromotion(from, to) {
    var white = game.pos.turn === 'w', box = $('mb'), mt = $('mt'), mx = $('mx');
    mt.textContent = 'Promosi bidak'; mx.textContent = 'Pilih bidak pengganti';
    box.innerHTML = '';
    ['Q', 'R', 'B', 'N'].forEach(function (k) {
      var b = document.createElement('button');
      b.className = 'pbtn';
      b.innerHTML = '<span class="pc ' + (white ? 'pw' : 'pb') + '" style="background:#cbd5e1;border-radius:.5rem;display:block;padding:.1rem 0">' + GLYPH[k] + VS + '</span>';
      b.onclick = function () { hideModal(); doMove(from, to, k.toLowerCase()); };
      box.appendChild(b);
    });
    $('modal').className = 'fixed inset-0 z-50 bg-black/70 items-center justify-center p-6 show';
  }

  function showModal(title, text, btns) {
    $('mt').textContent = title; $('mx').textContent = text;
    var box = $('mb'); box.innerHTML = '';
    btns.forEach(function (x) {
      var b = document.createElement('button');
      b.className = 'mbtn' + (x.pri ? ' pri' : '');
      b.textContent = x.t;
      b.onclick = function () { hideModal(); if (x.f) x.f(); };
      box.appendChild(b);
    });
    $('modal').className = 'fixed inset-0 z-50 bg-black/70 items-center justify-center p-6 show';
  }
  function hideModal() { $('modal').className = 'hidden fixed inset-0 z-50 bg-black/70 items-center justify-center p-6'; }

  function resetGame() {
    game.reset(); Catur.gid = newGid(); endSeen = null; hint = null; hintText = ''; Catur.forced = null; sel = -1; targets = []; last = null; render();
  }
  function newGame() {
    if (Catur.newHandler) { Catur.newHandler(); return; }
    resetGame();
    if (Catur.onNewGame) Catur.onNewGame();
  }

  $('btnUndo').onclick = function () {
    if (Catur.noUndo) return;
    game.undo();
    var h = game.hist[game.hist.length - 1];
    last = h ? { from: h.m.from, to: h.m.to } : null;
    sel = -1; targets = []; hint = null; hintText = '';
    render();
  };
  $('btnFlip').onclick = function () { orient = orient === 'w' ? 'b' : 'w'; render(); };
  $('btnNew').onclick = function () {
    if (Catur.newHandler) { Catur.newHandler(); return; }
    if (!game.hist.length || curSt().over) { newGame(); return; }
    showModal('Game baru?', 'Permainan yang sedang berjalan akan dihapus.', [
      { t: 'Batal' },
      { t: 'Mulai baru', pri: true, f: newGame }
    ]);
  };

  build();
  render();
})();
