/* Mabar online lewat Firebase Realtime Database (REST + SSE, tanpa library) */
(function () {
  'use strict';
  var DB = 'https://catur-26-default-rtdb.asia-southeast1.firebasedatabase.app';
  var Catur = window.Catur, game = Catur.game;
  var CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var mode = 'local';
  var S = { code: null, me: null, room: null, color: 'w', round: -1, es: null, poll: null, kt: null, tick: 0, applied: 0, waited: false, synced: false };

  function $(id) { return document.getElementById(id); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function rnd(n, set) { var o = ''; for (var i = 0; i < n; i++) o += set[Math.floor(Math.random() * set.length)]; return o; }

  var myId = lsGet('catur.id');
  if (!myId) { myId = rnd(14, 'abcdefghijklmnopqrstuvwxyz0123456789'); lsSet('catur.id', myId); }

  /* ---------- jaringan ---------- */
  function url(p) { return DB + '/' + p + '.json'; }
  function ok(r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }
  function jget(p) { return fetch(url(p), { cache: 'no-store' }).then(ok); }
  function jput(p, v) { return fetch(url(p), { method: 'PUT', body: JSON.stringify(v) }).then(ok); }
  function jpatch(p, v) { return fetch(url(p), { method: 'PATCH', body: JSON.stringify(v) }).then(ok); }
  function jdel(p) { return fetch(url(p), { method: 'DELETE' }).then(ok); }
  function retry(fn, n) {
    return fn().catch(function (e) {
      if (n <= 1) throw e;
      return new Promise(function (res) { setTimeout(res, 1200); }).then(function () { return retry(fn, n - 1); });
    });
  }
  function toList(v) {
    var out = [], k, keys;
    if (!v) return out;
    if (Array.isArray(v)) { for (k = 0; k < v.length; k++) { if (v[k] == null) break; out.push(v[k]); } return out; }
    keys = Object.keys(v).map(Number).sort(function (a, b) { return a - b; });
    for (k = 0; k < keys.length; k++) { if (keys[k] !== k) break; out.push(v[keys[k]]); }
    return out;
  }

  /* ---------- UI bantu ---------- */
  var toastT;
  function toast(t) {
    var el = $('toast'); el.textContent = t;
    el.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-50 c-toast text-sm px-4 py-2 rounded-xl shadow-lg';
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.className = 'hidden fixed bottom-6 left-1/2 -translate-x-1/2 z-50 c-toast text-sm px-4 py-2 rounded-xl shadow-lg'; }, 3000);
  }
  function msg(t) { $('hMsg').textContent = t || ''; }
  var homeT = null;
  function showHome() {
    clearTimeout(homeT);
    $('home').className = $('home').className.replace(' out', '');
    $('home').style.display = 'block';
    $('hName').value = lsGet('catur.name') || $('hName').value;
    renderResume();
    if (Catur.onHome) Catur.onHome();
  }
  function hideHome() {
    var h = $('home');
    if (h.style.display === 'none') return;
    h.className += ' out';
    clearTimeout(homeT);
    homeT = setTimeout(function () { h.style.display = 'none'; h.className = h.className.replace(' out', ''); }, 180);
  }
  function getName() {
    var n = $('hName').value.replace(/^\s+|\s+$/g, '');
    if (n) lsSet('catur.name', n);
    return n;
  }
  /* jembatan ke aplikasi Android (notifikasi HP + menjaga koneksi saat di latar belakang) */
  function droid(fn) {
    var args = Array.prototype.slice.call(arguments, 1), A = window.CaturAndroid;
    try { if (A && A[fn]) A[fn].apply(A, args); } catch (e) {}
  }
  var PN = { P: 'Pion', N: 'Kuda', B: 'Gajah', R: 'Benteng', Q: 'Ratu', K: 'Raja' };
  function sqName(i) { return 'abcdefgh'[i & 7] + (8 - (i >> 3)); }
  function describe(m) {
    if (m.flag === 'k') return 'Rokade pendek';
    if (m.flag === 'q') return 'Rokade panjang';
    var nm = PN[String(m.piece).toUpperCase()] || 'Bidak', t = nm + (m.captured ? ' makan ' + (PN[String(m.captured).toUpperCase()] || 'bidak') + ' di ' : ' ke ') + sqName(m.to);
    if (m.flag === 'p' && m.promo) t += ', jadi ' + (PN[String(m.promo).toUpperCase()] || 'bidak baru');
    return t;
  }
  function opp(c) { return c === 'w' ? 'b' : 'w'; }

  /* ---------- mode ---------- */
  function setLocal() {
    stopSync();
    mode = 'local';
    Catur.canMove = function () { return true; };
    Catur.onMove = null; Catur.newHandler = null; Catur.noUndo = false;
    Catur.endKey = function () { return Catur.gid; };
    Catur.labels = { w: null, b: null };
    $('onbar').className = 'hidden w-full items-center justify-between gap-2 c-card rounded-xl px-3 py-2 text-sm';
    Catur.reset(); Catur.setOrient('w');
  }

  function enter(code, role) {
    stopSync();
    mode = 'online';
    S.code = code; S.me = role; S.room = null; S.round = -1; S.applied = 0; S.tick = 0; S.waited = false; S.synced = false;
    Catur.endKey = function () { return 'online:' + S.code + ':' + S.round; };
    lsSet('catur.session', JSON.stringify({ code: code, me: role }));
    Catur.canMove = function (color) {
      return !!(S.room && S.room.guest && color === S.color && !Catur.forced);
    };
    Catur.onMove = sendMove;
    Catur.noUndo = true;
    Catur.newHandler = rematch;
    Catur.labels = { w: null, b: null };
    $('onbar').className = 'w-full items-center justify-between gap-2 c-card rounded-xl px-3 py-2 text-sm show';
    $('onInfo').textContent = 'Menghubungkan...';
    Catur.reset();
    hideHome();
    startSync();
    droid('askNotif'); droid('keepAlive', true);
  }

  function leaveToHome(text) {
    stopSync();
    lsSet('catur.session', null);
    S.code = null; S.room = null;
    setLocal();
    showHome();
    msg(text || '');
  }

  /* ---------- sinkronisasi ---------- */
  function startSync() {
    refresh();
    try {
      S.es = new EventSource(url('rooms/' + S.code));
      S.es.addEventListener('put', kick);
      S.es.addEventListener('patch', kick);
    } catch (e) { S.es = null; }
    S.poll = setInterval(refresh, 4000);
  }
  function stopSync() {
    if (S.es) { try { S.es.close(); } catch (e) {} S.es = null; }
    if (S.poll) { clearInterval(S.poll); S.poll = null; }
    clearTimeout(S.kt);
    droid('keepAlive', false);
    if (Catur.onStop) { try { Catur.onStop(); } catch (e) {} }
  }
  function kick() { clearTimeout(S.kt); S.kt = setTimeout(refresh, 60); }
  function refresh() {
    if (!S.code) return;
    var code = S.code, t = ++S.tick;
    jget('rooms/' + code).then(function (room) {
      if (code !== S.code || t < S.applied) return;
      S.applied = t;
      applyRoom(room);
    }).catch(function () {});
  }

  function applyRoom(room) {
    if (room === null) { leaveToHome('Room sudah dihapus'); return; }
    S.room = room;
    var hc = room.hostColor || 'w';
    S.color = S.me === 'host' ? hc : opp(hc);
    if (S.me === 'guest' && (!room.guest || room.guest.id !== myId)) { leaveToHome('Room sudah penuh'); return; }

    var r = room.round || 0;
    if (r !== S.round) {
      var firstRound = S.round === -1;
      S.round = r;
      Catur.reset();
      Catur.setOrient(S.color);
      if (!firstRound && Catur.play) Catur.play('notify');
    }
    if (room.guest) {
      if (S.waited && Catur.play) Catur.play('notify');
      S.waited = false;
    } else S.waited = true;

    var myName = S.me === 'host' ? room.host.name : room.guest.name;
    var oppName = S.me === 'host' ? (room.guest && room.guest.name) : room.host.name;
    var labels = { w: null, b: null };
    labels[S.color] = myName || 'Kamu';
    labels[opp(S.color)] = oppName || 'Menunggu lawan...';
    Catur.labels = labels;
    $('onInfo').innerHTML = room.guest
      ? 'Room <b>' + S.code + '</b> · kamu ' + (S.color === 'w' ? 'Putih' : 'Hitam')
      : 'Kode room: <b class="c-acc text-base">' + S.code + '</b> · menunggu lawan...';

    var srv = toList(room.moves), loc = game.ucis(), i, same = true, changed = false;
    for (i = 0; i < Math.min(loc.length, srv.length); i++) if (loc[i] !== srv[i]) { same = false; break; }
    if (!same) {
      game.loadUcis(srv); changed = true;
    } else if (srv.length > loc.length) {
      for (i = loc.length; i < srv.length; i++) {
        if (!game.playUci(srv[i])) { toast('Langkah lawan tidak valid'); break; }
      }
      changed = true;
      if (S.synced) {
        var lh = game.hist[game.hist.length - 1], gs = game.status(), who = (Catur.labels[opp(S.color)] || 'Lawan');
        if (gs.over) droid('pushNote', who + ' sudah jalan', gs.result === 'draw' ? 'Game berakhir remis' : 'Skakmat! Kamu kalah');
        else droid('pushNote', who + ' sudah jalan', 'Giliranmu. ' + (lh ? describe(lh.m) : '') + (gs.check ? ' - Skak!' : ''));
      }
    }
    if (changed) { Catur.markLast(); Catur.render(); Catur.afterMove(); }

    if (room.result && !game.status().over && !Catur.forced) {
      Catur.forceResult({ result: room.result.winner, reason: room.result.reason });
      if (S.synced) droid('pushNote', 'Game selesai', room.result.reason === 'menyerah' ? 'Lawan menyerah. Kamu menang!' : 'Game telah berakhir');
    } else if (!changed) {
      Catur.render();
    }
    S.synced = true;
    if (Catur.onRoom) { try { Catur.onRoom(room, { code: S.code, me: S.me }); } catch (e) {} }
  }

  /* ---------- aksi ---------- */
  function sendMove(uci) {
    var code = S.code, n = game.hist.length - 1;
    retry(function () { return jput('rooms/' + code + '/moves/' + n, uci); }, 6).then(function () {
      var st = game.status();
      if (st.over) return retry(function () { return jput('rooms/' + code + '/result', { winner: st.result, reason: st.reason }); }, 6);
    }).catch(function () { toast('Gagal mengirim langkah. Periksa koneksi.'); });
  }

  function resign() {
    if (!S.room || !S.room.guest || Catur.forced || game.status().over) return;
    Catur.showModal('Menyerah?', 'Kamu akan dianggap kalah.', [
      { t: 'Batal' },
      { t: 'Menyerah', pri: true, f: function () {
        var res = { winner: opp(S.color), reason: 'menyerah' };
        retry(function () { return jput('rooms/' + S.code + '/result', res); }, 4)
          .then(function () { Catur.forceResult(res); })
          .catch(function () { toast('Gagal menyerah. Periksa koneksi.'); });
      } }
    ]);
  }

  function rematch() {
    if (!S.room || !S.room.guest) return;
    if (!(Catur.forced || game.status().over)) { toast('Gunakan tombol Menyerah untuk mengakhiri game'); return; }
    var code = S.code, cur = S.round;
    jget('rooms/' + code).then(function (room) {
      if (!room || (room.round || 0) !== cur) return refresh();
      return jpatch('rooms/' + code, { round: cur + 1, hostColor: opp(room.hostColor || 'w'), moves: null, result: null }).then(refresh);
    }).catch(function () { toast('Gagal memulai game baru'); });
  }

  async function create() {
    var name = getName();
    if (!name) { msg('Isi nama dulu'); $('hName').focus(); return; }
    msg('Membuat room...');
    try {
      for (var t = 0; t < 6; t++) {
        var code = rnd(5, CH), ex = await jget('rooms/' + code);
        if (ex === null) {
          await jput('rooms/' + code, { host: { id: myId, name: name }, hostColor: hc === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : hc, round: 0, created: Date.now() });
          msg(''); enter(code, 'host'); return;
        }
      }
      msg('Gagal membuat room, coba lagi');
    } catch (e) { msg('Tidak bisa terhubung ke server'); }
  }

  async function join() {
    var name = getName(), code = $('hCode').value.replace(/\s/g, '').toUpperCase();
    if (!name) { msg('Isi nama dulu'); $('hName').focus(); return; }
    if (code.length !== 5) { msg('Kode room harus 5 karakter'); return; }
    msg('Menggabung...');
    try {
      var room = await jget('rooms/' + code);
      if (!room) { msg('Room tidak ditemukan'); return; }
      if (room.host && room.host.id === myId) { msg(''); enter(code, 'host'); return; }
      if (room.guest && room.guest.id !== myId) { msg('Room sudah penuh'); return; }
      if (!room.guest) {
        await jput('rooms/' + code + '/guest', { id: myId, name: name });
        var chk = await jget('rooms/' + code + '/guest');
        if (!chk || chk.id !== myId) { msg('Room sudah penuh'); return; }
      }
      msg(''); enter(code, 'guest');
    } catch (e) { msg('Tidak bisa terhubung ke server'); }
  }

  function renderResume() {
    var el = $('hResume'), ses = null;
    try { ses = JSON.parse(lsGet('catur.session')); } catch (e) {}
    if (!ses || !ses.code) { el.className = 'hidden'; el.innerHTML = ''; return; }
    el.className = 'flex-col gap-2 show';
    el.innerHTML = '';
    var b = document.createElement('button');
    b.className = 'hbtn'; b.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Lanjut room ' + ses.code;
    b.onclick = function () { msg(''); enter(ses.code, ses.me); };
    var x = document.createElement('button');
    x.className = 'text-sm c-mut underline'; x.textContent = 'Tinggalkan room ini';
    x.onclick = function () {
      jget('rooms/' + ses.code).then(function (room) {
        if (room && !room.guest && room.host && room.host.id === myId) return jdel('rooms/' + ses.code);
      }).catch(function () {});
      lsSet('catur.session', null); renderResume();
    };
    el.appendChild(b); el.appendChild(x);
  }

  /* ---------- untuk skor (score.js) ---------- */
  Catur.online = {
    id: myId,
    get: function (p, q) { return fetch(url(p) + (q || ''), { cache: 'no-store' }).then(ok); },
    put: function (p, v) { return retry(function () { return jput(p, v); }, 3); },
    del: function (p) { return jdel(p); },
    post: function (p, v) { return fetch(url(p), { method: 'POST', body: JSON.stringify(v) }).then(ok); },
    patch: function (p, v) { return retry(function () { return jpatch(p, v); }, 3); },
    ctx: function () {
      if (mode !== 'online' || !S.room) return null;
      var r = S.room, nm = S.me === 'host' ? (r.host && r.host.name) : (r.guest && r.guest.name);
      return { code: S.code, me: S.me, round: S.round, color: S.color, name: nm || lsGet('catur.name') || 'Pemain' };
    }
  };

  Catur.refresh = refresh;
  Catur.toast = toast;

  /* ---------- pilihan warna host ---------- */
  var hc = lsGet('catur.hc');
  if (hc !== 'w' && hc !== 'b') hc = 'r';
  function paintHc() {
    [['w', 'hcW'], ['b', 'hcB'], ['r', 'hcR']].forEach(function (x) {
      $(x[1]).className = 'seg' + (hc === x[0] ? ' on' : '');
    });
  }
  [['w', 'hcW'], ['b', 'hcB'], ['r', 'hcR']].forEach(function (x) {
    $(x[1]).onclick = function () { hc = x[0]; lsSet('catur.hc', hc); paintHc(); };
  });
  paintHc();

  /* ---------- pemasangan tombol ---------- */
  $('hCreate').onclick = create;
  $('hJoin').onclick = join;
  $('hLocal').onclick = function () {
    if (mode !== 'local') setLocal();
    hideHome();
  };
  $('btnHome').onclick = showHome;
  $('btnResign').onclick = resign;
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });

  $('hName').value = lsGet('catur.name') || '';
  showHome();
})();
