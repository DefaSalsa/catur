/* Obrolan teks (dengan emoji) + stiker Font Awesome untuk mode online */
(function () {
  'use strict';
  var Catur = window.Catur;
  if (!Catur || !Catur.online) return;
  var O = Catur.online;
  function $(id) { return document.getElementById(id); }

  var STK = {
    laugh: ['face-laugh-beam', '#f59e0b'], love: ['face-grin-hearts', '#ec4899'], cry: ['face-sad-cry', '#3b82f6'],
    angry: ['face-angry', '#ef4444'], wow: ['face-surprise', '#f59e0b'], cool: ['face-grin-stars', '#eab308'],
    dizzy: ['face-dizzy', '#a855f7'], tongue: ['face-grin-tongue-wink', '#f97316'], heart: ['heart', '#ef4444'],
    crack: ['heart-crack', '#9ca3af'], like: ['thumbs-up', '#22c55e'], dislike: ['thumbs-down', '#ef4444'],
    fire: ['fire', '#f97316'], skull: ['skull', '#9ca3af'], crown: ['crown', '#eab308'],
    clap: ['hands-clapping', '#f59e0b'], ghost: ['ghost', '#8b5cf6'], shake: ['handshake', '#14b8a6'],
    star: ['star', '#eab308'], bolt: ['bolt', '#facc15'], trophy: ['trophy', '#eab308'],
    peace: ['hand-peace', '#f59e0b'], queen: ['chess-queen', '#ec4899'], gem: ['gem', '#06b6d4']
  };
  var EMO = ['😀', '😁', '😂', '🤣', '😊', '😍', '😘', '😎', '🤔', '😅', '😭', '😡', '😱', '🥳', '🤯', '😴',
    '🙄', '😏', '😬', '🥲', '🤝', '👍', '👎', '👏', '🙏', '💪', '👀', '🔥', '❤️', '💔', '✨', '🎉',
    '💯', '⚡', '♟️', '👑', '🏆', '🤡', '💀', '🙈'];

  var st = { code: null, seen: null, open: false, unread: 0, mine: {}, tray: null, keys: '' };
  var stkT;

  function esc(t) { return String(t == null ? '' : t); }
  function nonce() { return Math.random().toString(36).slice(2, 10); }

  function showSticker(key, who) {
    var d = STK[key], el = $('stk');
    if (!d) return;
    el.innerHTML = '';
    var box = document.createElement('div'); box.className = 'box';
    var i = document.createElement('i'); i.className = 'fa-solid fa-' + d[0]; i.style.color = d[1];
    var w = document.createElement('div'); w.className = 'who'; w.textContent = esc(who);
    box.appendChild(i); box.appendChild(w); el.appendChild(box);
    el.className = 'show';
    clearTimeout(stkT);
    stkT = setTimeout(function () { el.className = ''; el.innerHTML = ''; }, 2700);
  }

  function badge() {
    var b = $('chatBadge');
    b.textContent = st.unread > 9 ? '9+' : st.unread;
    b.className = 'badge' + (st.unread > 0 ? ' on' : '');
  }

  function render(list) {
    var el = $('chatList'), atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
    el.innerHTML = '';
    if (!list.length) {
      var e = document.createElement('div'); e.className = 'c-mut text-center py-4'; e.textContent = 'Belum ada pesan. Sapa lawanmu!';
      el.appendChild(e);
    }
    list.forEach(function (m) {
      var d = document.createElement('div'), b = document.createElement('b');
      d.className = 'cm' + (m.v.id === O.id ? ' me' : '');
      b.textContent = esc(m.v.n || 'Pemain');
      d.appendChild(b);
      if (m.v.s && STK[m.v.s]) {
        var i = document.createElement('i');
        i.className = 'fa-solid fa-' + STK[m.v.s][0] + ' stk-i'; i.style.color = STK[m.v.s][1];
        d.appendChild(i);
      } else d.appendChild(document.createTextNode(esc(m.v.x)));
      el.appendChild(d);
    });
    if (atEnd) el.scrollTop = el.scrollHeight;
  }

  function onRoom(room, info) {
    if (info.code !== st.code) { st.code = info.code; st.seen = null; st.unread = 0; st.mine = {}; st.keys = ''; badge(); }
    var raw = room.chat || {}, list = Object.keys(raw).sort().map(function (k) { return { k: k, v: raw[k] }; })
      .filter(function (m) { return m.v && typeof m.v === 'object'; });
    var sig = list.length ? list.length + ':' + list[list.length - 1].k : '0';
    if (st.seen === null) {
      st.seen = {};
      list.forEach(function (m) { st.seen[m.k] = 1; });
    } else {
      list.forEach(function (m) {
        if (st.seen[m.k]) return;
        st.seen[m.k] = 1;
        if (m.v.id === O.id) return;
        if (Catur.play) Catur.play('notify');
        if (m.v.s) showSticker(m.v.s, m.v.n);
        if (!st.open) { st.unread++; badge(); }
      });
    }
    if (sig !== st.keys) { st.keys = sig; render(list); }
  }

  function trim(code, room) {
    O.get('rooms/' + code + '/chat', '?shallow=true').then(function (keys) {
      var ks = Object.keys(keys || {}).sort();
      if (ks.length <= 60) return;
      var del = {};
      ks.slice(0, ks.length - 60).forEach(function (k) { del[k] = null; });
      return O.patch('rooms/' + code + '/chat', del);
    }).catch(function () {});
  }

  function send(payload) {
    var c = O.ctx();
    if (!c) { Catur.toast('Belum terhubung ke room'); return; }
    var q = nonce();
    payload.id = O.id; payload.n = c.name; payload.q = q;
    O.post('rooms/' + c.code + '/chat', payload).then(function () {
      if (Catur.refresh) Catur.refresh();
      trim(c.code);
    }).catch(function () { Catur.toast('Pesan gagal terkirim. Periksa koneksi.'); });
  }

  function sendText() {
    var inp = $('chatInp'), t = inp.value.replace(/^\s+|\s+$/g, '');
    if (!t) return;
    inp.value = '';
    send({ x: t.slice(0, 200) });
  }

  function sendSticker(key) {
    var c = O.ctx();
    if (!STK[key] || !c) return;
    showSticker(key, c.name);
    send({ s: key });
  }

  function setTray(kind) {
    var el = $('chatTray');
    if (!kind || st.tray === kind) { st.tray = null; el.className = ''; el.innerHTML = ''; return; }
    st.tray = kind; el.innerHTML = '';
    if (kind === 'emo') {
      EMO.forEach(function (e) {
        var b = document.createElement('button'); b.textContent = e;
        b.onclick = function () { var i = $('chatInp'); i.value = (i.value + e).slice(0, 200); i.focus(); };
        el.appendChild(b);
      });
    } else {
      Object.keys(STK).forEach(function (k) {
        var b = document.createElement('button'), i = document.createElement('i');
        i.className = 'fa-solid fa-' + STK[k][0]; i.style.color = STK[k][1];
        b.appendChild(i);
        b.onclick = function () { sendSticker(k); };
        el.appendChild(b);
      });
    }
    el.className = 'show';
  }

  function openChat(on) {
    st.open = on;
    $('chat').className = on ? 'show' : '';
    if (on) {
      st.unread = 0; badge();
      var l = $('chatList'); l.scrollTop = l.scrollHeight;
    } else setTray(null);
  }

  var prevRoom = Catur.onRoom, prevStop = Catur.onStop;
  Catur.onRoom = function (r, i) { if (prevRoom) prevRoom(r, i); onRoom(r, i); };
  Catur.onStop = function () {
    if (prevStop) prevStop();
    st.code = null; st.seen = null; st.unread = 0; st.keys = ''; badge();
    openChat(false); $('chatList').innerHTML = ''; $('stk').className = '';
  };

  $('btnChat').onclick = function () { openChat(!st.open); };
  $('chatClose').onclick = function () { openChat(false); };
  $('chatEmoji').onclick = function () { setTray('emo'); };
  $('chatStk').onclick = function () { setTray('stk'); };
  $('chatSend').onclick = sendText;
  $('chatInp').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); sendText(); } });
})();
