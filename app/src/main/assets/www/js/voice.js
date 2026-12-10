/* Obrolan suara (WebRTC). Sinyal lewat Firebase di rooms/<kode>/voice dan rooms/<kode>/rtc */
(function () {
  'use strict';
  var Catur = window.Catur;
  if (!Catur || !Catur.online) return;
  var O = Catur.online;
  function $(id) { return document.getElementById(id); }
  function noop() {}
  function rnd() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  function toast(t) { if (Catur.toast) Catur.toast(t); }

  var ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };
  var V = { on: false, busy: false, stream: null, pc: null, sid: null, tok: null, peerTok: null, code: null, role: null, applied: {}, q: null, rtc: null, audio: null, state: 'off', peerOn: null };

  function setUi(state) {
    if (state) V.state = state;
    if (!V.on) V.state = 'off';
    var b = $('btnVoice');
    var ring = V.state === 'off' && V.peerOn;
    b.className = 'mbtn' + (V.state === 'off' ? '' : ' pri') + (V.state === 'wait' || ring ? ' wait' : '');
    b.innerHTML = '<i class="fa-solid fa-microphone' + (V.state === 'off' ? '-slash' : '') + '"></i>';
    b.title = ring ? 'Lawan mengaktifkan suara (ketuk untuk gabung)' : V.state === 'off' ? 'Aktifkan obrolan suara' : (V.state === 'live' ? 'Suara tersambung (ketuk untuk keluar)' : 'Menunggu lawan (ketuk untuk keluar)');
  }

  function audioEl() {
    if (!V.audio) {
      V.audio = document.createElement('audio');
      V.audio.autoplay = true;
      V.audio.setAttribute('playsinline', '');
      V.audio.style.display = 'none';
      document.body.appendChild(V.audio);
    }
    return V.audio;
  }

  function closePc() {
    if (V.pc) { try { V.pc.onicecandidate = null; V.pc.ontrack = null; V.pc.onconnectionstatechange = null; V.pc.close(); } catch (e) {} }
    V.pc = null; V.sid = null; V.applied = {}; V.q = null;
    if (V.audio) { try { V.audio.srcObject = null; } catch (e) {} }
  }

  function postIce(pc, c) {
    O.post('rooms/' + V.code + '/rtc/ice_' + V.role, { sid: V.sid, c: c }).catch(noop);
  }

  function makePc(sid) {
    var pc = new RTCPeerConnection(ICE);
    V.pc = pc; V.sid = sid; V.applied = {};
    V.stream.getTracks().forEach(function (t) { pc.addTrack(t, V.stream); });
    pc.onicecandidate = function (e) {
      if (!e.candidate || V.pc !== pc) return;
      var c = e.candidate.toJSON();
      if (V.q) V.q.push(c); else postIce(pc, c);
    };
    pc.ontrack = function (e) {
      var a = audioEl();
      a.srcObject = (e.streams && e.streams[0]) || new MediaStream([e.track]);
      var p = a.play(); if (p && p.catch) p.catch(noop);
    };
    pc.onconnectionstatechange = function () {
      if (V.pc !== pc) return;
      if (pc.connectionState === 'connected') { setUi('live'); toast('Suara tersambung'); }
      else if (pc.connectionState === 'failed') { setUi('wait'); toast('Koneksi suara gagal. Jaringan mungkin memblokir sambungan langsung.'); }
    };
    return pc;
  }

  function applyIce() {
    var pc = V.pc, rtc = V.rtc;
    if (!pc || !pc.remoteDescription || !rtc) return;
    var ice = rtc['ice_' + (V.role === 'host' ? 'guest' : 'host')];
    if (!ice) return;
    Object.keys(ice).forEach(function (k) {
      var x = ice[k];
      if (V.applied[k] || !x || x.sid !== V.sid || !x.c) return;
      V.applied[k] = 1;
      pc.addIceCandidate(new RTCIceCandidate(x.c)).catch(noop);
    });
  }

  function makeOffer(peerTok) {
    closePc();
    var sid = rnd(), pc = makePc(sid);
    V.q = [];
    pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () {
      if (V.pc !== pc) return;
      var d = pc.localDescription;
      return O.put('rooms/' + V.code + '/rtc', { sid: sid, 'for': peerTok, offer: { type: d.type, sdp: d.sdp } });
    }).then(function () {
      if (V.pc !== pc) return;
      var q = V.q || []; V.q = null;
      q.forEach(function (c) { postIce(pc, c); });
    }).catch(function () { if (V.pc === pc) toast('Gagal memulai suara'); });
  }

  function answerOffer(rtc) {
    closePc();
    var pc = makePc(rtc.sid);
    pc.setRemoteDescription({ type: rtc.offer.type, sdp: rtc.offer.sdp }).then(function () { return pc.createAnswer(); })
      .then(function (a) { return pc.setLocalDescription(a); }).then(function () {
        if (V.pc !== pc) return;
        var d = pc.localDescription;
        return O.put('rooms/' + V.code + '/rtc/answer', { sid: rtc.sid, type: d.type, sdp: d.sdp });
      }).then(applyIce).catch(function () { if (V.pc === pc) toast('Gagal menjawab suara'); });
  }

  function watchPeer(room, info) {
    var vo = room.voice || {}, on = !!(info.me === 'host' ? vo.guest : vo.host);
    if (V.peerOn !== null && on !== V.peerOn) {
      if (on) {
        toast('Lawanmu mengaktifkan suara. Ketuk 🎤 untuk bergabung.');
        if (!V.on && Catur.play) Catur.play('notify');
      } else toast('Lawanmu mematikan suara');
    }
    V.peerOn = on;
    if (!V.on) setUi();
  }

  function onRoom(room, info) {
    watchPeer(room, info);
    if (!V.on) return;
    if (info.code !== V.code) { stop(true); return; }
    var vo = room.voice || {}, rtc = room.rtc || {};
    var peer = V.role === 'host' ? vo.guest : vo.host;
    V.rtc = rtc;
    if (!peer) {
      if (V.pc) closePc();
      V.peerTok = null;
      if (V.state !== 'wait') setUi('wait');
      return;
    }
    if (V.role === 'host') {
      if (V.peerTok !== peer) { V.peerTok = peer; makeOffer(peer); return; }
      var a = rtc.answer;
      if (V.pc && a && a.sid === V.sid && rtc.sid === V.sid && !V.pc.remoteDescription && !V.settingAns) {
        var pc = V.pc;
        V.settingAns = true;
        pc.setRemoteDescription({ type: a.type, sdp: a.sdp }).then(function () { V.settingAns = false; applyIce(); })
          .catch(function () { V.settingAns = false; });
      } else applyIce();
    } else {
      if (rtc.offer && rtc['for'] === V.tok && rtc.sid && rtc.sid !== V.sid) { answerOffer(rtc); return; }
      applyIce();
    }
  }

  function stop(local) {
    var code = V.code, role = V.role, was = V.on;
    closePc();
    if (V.stream) { V.stream.getTracks().forEach(function (t) { t.stop(); }); V.stream = null; }
    V.on = false; V.tok = null; V.peerTok = null; V.settingAns = false;
    if (was && code && !local) {
      O.del('rooms/' + code + '/voice/' + role).catch(noop);
      if (role === 'host') O.del('rooms/' + code + '/rtc').catch(noop);
    }
    setUi('off');
  }

  function start() {
    if (V.on || V.busy) return;
    var c = O.ctx();
    if (!c) { toast('Belum terhubung ke room'); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) {
      toast('Perangkat ini tidak mendukung obrolan suara'); return;
    }
    V.busy = true;
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })
      .then(function (s) {
        var c2 = O.ctx();
        if (!c2 || c2.code !== c.code) { s.getTracks().forEach(function (t) { t.stop(); }); V.busy = false; return; }
        V.stream = s; V.on = true; V.busy = false;
        V.code = c.code; V.role = c.me; V.tok = rnd(); V.peerTok = null;
        setUi('wait');
        toast('Suara aktif. Menunggu lawan ikut mengaktifkan suara.');
        return O.put('rooms/' + V.code + '/voice/' + V.role, V.tok).then(function () {
          if (Catur.refresh) Catur.refresh();
        }).catch(function () { stop(true); toast('Gagal mengaktifkan suara. Periksa koneksi.'); });
      }).catch(function (e) {
        V.busy = false;
        toast(e && e.name === 'NotAllowedError' ? 'Izin mikrofon ditolak' : 'Mikrofon tidak bisa dipakai');
      });
  }

  var prevRoom = Catur.onRoom, prevStop = Catur.onStop;
  Catur.onRoom = function (r, i) { if (prevRoom) prevRoom(r, i); onRoom(r, i); };
  Catur.onStop = function () { if (prevStop) prevStop(); V.peerOn = null; if (V.on) stop(false); setUi(); };

  $('btnVoice').onclick = function () { if (V.on) stop(false); else start(); };
  setUi('off');
})();
