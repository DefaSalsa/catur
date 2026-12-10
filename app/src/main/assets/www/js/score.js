/* Skor: tally lokal (satu HP) + rekor online + papan peringkat (Firebase players/) */
(function () {
  'use strict';
  var Catur = window.Catur, O = Catur.online;
  var KS = 'catur.stat', KD = 'catur.scored';

  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function num(v) { return Math.max(0, parseInt(v, 10) || 0); }
  function pts(o) { return o.w * 3 + o.d; }

  function load() {
    var s = {};
    try { s = JSON.parse(lsGet(KS)) || {}; } catch (e) {}
    var l = s.local || {}, o = s.online || {};
    return {
      local: { w: num(l.w), b: num(l.b), d: num(l.d) },
      online: { w: num(o.w), l: num(o.l), d: num(o.d) }
    };
  }
  function save(s) { lsSet(KS, JSON.stringify(s)); }
  function scored() { try { return JSON.parse(lsGet(KD)) || []; } catch (e) { return []; } }
  function markScored(k) { var a = scored(); a.push(k); lsSet(KD, JSON.stringify(a.slice(-30))); }

  /* Dipanggil ui.js sekali per game selesai; mengembalikan teks tambahan untuk dialog hasil */
  Catur.onEnd = function (st) {
    var key = Catur.endKey(), s, ctx, res, o;
    if (scored().indexOf(key) >= 0) return '';
    markScored(key);
    if (Catur.game.hist.length < 2) return 'Game terlalu singkat, skor tidak dihitung.';
    s = load(); ctx = O.ctx();
    if (!ctx) {
      res = st.result === 'draw' ? 'd' : st.result;
      s.local[res]++;
      save(s);
      return 'Skor: Putih ' + s.local.w + ' \u00b7 Hitam ' + s.local.b + ' \u00b7 Remis ' + s.local.d;
    }
    res = st.result === 'draw' ? 'd' : (st.result === ctx.color ? 'w' : 'l');
    s.online[res]++;
    save(s);
    o = s.online;
    O.put('players/' + O.id, { name: ctx.name, w: o.w, l: o.l, d: o.d, pts: pts(o), t: Date.now() }).catch(function () {});
    return 'Skor online: ' + o.w + 'M \u00b7 ' + o.l + 'K \u00b7 ' + o.d + 'R \u00b7 ' + pts(o) + ' poin';
  };

  /* ---------- tampilan di menu ---------- */
  function line(t) { var d = document.createElement('div'); d.textContent = t; return d; }
  function renderScore() {
    var s = load(), el = $('hScore'), o = s.online;
    el.innerHTML = '';
    el.appendChild(line('Main berdua: Putih ' + s.local.w + ' \u00b7 Hitam ' + s.local.b + ' \u00b7 Remis ' + s.local.d));
    el.appendChild(line('Online: menang ' + o.w + ' \u00b7 kalah ' + o.l + ' \u00b7 remis ' + o.d + ' \u00b7 ' + pts(o) + ' poin'));
  }
  Catur.onHome = renderScore;

  function row(i, p, me) {
    var d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'), c = document.createElement('span'), e = document.createElement('span');
    d.className = 'row' + (me ? ' me' : '');
    a.className = 'rk'; a.textContent = i + 1;
    b.className = 'nm'; b.textContent = p.name || 'Pemain';
    c.className = 'c-mut'; c.textContent = num(p.w) + '/' + num(p.l) + '/' + num(p.d);
    e.className = 'pt'; e.textContent = num(p.pts);
    d.appendChild(a); d.appendChild(b); d.appendChild(c); d.appendChild(e);
    return d;
  }
  function showBoard(data) {
    var el = $('hBoardList'), list = [], k, i;
    for (k in (data || {})) if (data[k] && typeof data[k] === 'object') list.push({ id: k, p: data[k] });
    list.sort(function (x, y) { return num(y.p.pts) - num(x.p.pts) || num(y.p.w) - num(x.p.w); });
    list = list.slice(0, 10);
    el.innerHTML = '';
    if (!list.length) { el.textContent = 'Belum ada pemain di papan peringkat.'; return; }
    el.appendChild(line('Menang/Kalah/Remis \u00b7 Poin (menang 3, remis 1)'));
    for (i = 0; i < list.length; i++) el.appendChild(row(i, list[i].p, list[i].id === O.id));
  }
  function loadBoard() {
    var el = $('hBoardList');
    el.className = 'show'; el.textContent = 'Memuat...';
    O.get('players', '?orderBy=%22pts%22&limitToLast=10').catch(function () {
      return O.get('players');   /* cadangan bila indeks pts belum dipasang di rules */
    }).then(showBoard).catch(function () { el.textContent = 'Tidak bisa memuat papan peringkat.'; });
  }

  $('hBoard').onclick = function () {
    var el = $('hBoardList');
    if (el.className.indexOf('show') >= 0) { el.className = 'hidden'; return; }
    loadBoard();
  };
  $('hReset').onclick = function () {
    Catur.showModal('Reset skor?', 'Semua skor di perangkat ini dan rekor online kamu akan dihapus.', [
      { t: 'Batal' },
      { t: 'Reset', pri: true, f: function () {
        save({ local: {}, online: {} });
        O.del('players/' + O.id).catch(function () {});
        renderScore();
        if ($('hBoardList').className.indexOf('show') >= 0) loadBoard();
      } }
    ]);
  };

  renderScore();
})();
