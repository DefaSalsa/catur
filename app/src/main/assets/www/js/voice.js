/* Obrolan suara (WebRTC). Sinyal lewat Firebase di rooms/<kode>/voice dan rooms/<kode>/rtc.
   - voice/<host|guest> ada  = pemain itu sedang menyalakan mic
   - Sambungan dibuat otomatis begitu salah satu pemain menyalakan mic.
   - Pemain yang mic-nya mati tetap mendengar lawan, tapi suaranya tidak dikirim. */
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
  var V = { on: false, busy: false, stream: null, pc: null, sid: null, code: null, role: null, applied: {}, q: null, rtc: null,
    audio: null, peerOn: null, cleaning: false, settingAns: false, failToast: false, rt: null };

  var pubSig = '';
  function publish() {
    var c = O.ctx(), v = { w: false, b: false };
    if (c) { v[c.color] = V.on; v[c.color === 'w' ? 'b' : 'w'] = !!V.peerOn; }
    var sig = (v.w ? 1 : 0) + '' + (v.b ? 1 : 0) + (c ? c.color : '');
    if (sig === pubSig) return;
    pubSig = sig; Catur.voice = v;
    if (Catur.render) Catur.render();
  }

  function setUi() {
    var live = !!(V.pc && V.pc.connectionState === 'connected');
    var st = V.on ? (live ? 'live' : 'wait') : (V.peerOn ? 'listen' : 'off');
    var b = $('btnVoice');
    b.className = 'mbtn' + (V.on ? ' pri' : '') + (V.on && !live ? ' wait' : '');
    b.innerHTML = '<i class="fa-solid fa-' + (st === 'off' ? 'microphone-slash' : st === 'listen' ? 'volume-high' : 'microphone') + '"></i>';
    b.title = st === 'off' ? 'Nyalakan mic' : st === 'listen' ? 'Kamu mendengar lawan (ketuk untuk nyalakan mic)'
      : st === 'live' ? 'Mic menyala dan tersambung (ketuk untuk matikan)' : 'Mic menyala, menunggu sambungan (ketuk untuk matikan)';
    publish();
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
    clearTimeout(V.rt);
    if (V.pc) { try { V.pc.onicecandidate = null; V.pc.ontrack = null; V.pc.onconnectionstatechange = null; V.pc.close(); } catch (e) {} }
    V.pc = null; V.sid = null; V.applied = {}; V.q = null; V.settingAns = false;
    if (V.audio) { try { V.audio.srcObject = null; } catch (e) {} }
  }

  function audioTr(pc) {
    var l = pc.getTransceivers(), i;
    for (i = 0; i < l.length; i++) if (l[i].receiver && l[i].receiver.track && l[i].receiver.track.kind === 'audio') return l[i];
    return null;
  }

  /* pasang / lepas suara kita ke sambungan yang sudah ada, tanpa negosiasi ulang */
  function attachMic() {
    if (!V.pc) return;
    var tr = audioTr(V.pc);
    if (!tr) return;
    var t = V.stream ? V.stream.getAudioTracks()[0] : null;
    try { tr.sender.replaceTrack(t || null).catch(noop); } catch (e) {}
  }

  function postIce(c) {
    O.post('rooms/' + V.code + '/rtc/ice_' + V.role, { sid: V.sid, c: c }).catch(noop);
  }

  function makePc(sid, offerer) {
    var pc = new RTCPeerConnection(ICE);
    V.pc = pc; V.sid = sid; V.applied = {};
    if (offerer) pc.addTransceiver('audio', { direction: 'sendrecv' });
    pc.onicecandidate = function (e) {
      if (!e.candidate || V.pc !== pc) return;
      var c = e.candidate.toJSON();
      if (V.q) V.q.push(c); else postIce(c);
    };
    pc.ontrack = function (e) {
      var a = audioEl();
      a.srcObject = (e.streams && e.streams[0]) || new MediaStream([e.track]);
      var p = a.play(); if (p && p.catch) p.catch(noop);
    };
    pc.onconnectionstatechange = function () {
      if (V.pc !== pc) return;
      var s = pc.connectionState;
      if (s === 'connected') { V.failToast = false; clearTimeout(V.rt); }
      else if (s === 'failed' || s === 'disconnected') {
        clearTimeout(V.rt);
        if (V.role === 'host') {
          V.rt = setTimeout(function () {   /* host membuat sesi baru kalau sambungan mati */
            if (V.pc === pc && pc.connectionState !== 'connected') { closePc(); if (Catur.refresh) Catur.refresh(); }
          }, s === 'failed' ? 500 : 5000);
        }
      }
      setUi();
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

  function makeOffer() {
    closePc();
    var sid = rnd(), pc = makePc(sid, true);
    V.q = [];
    attachMic();
    pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () {
      if (V.pc !== pc) return;
      var d = pc.localDescription;
      return O.put('rooms/' + V.code + '/rtc', { sid: sid, offer: { type: d.type, sdp: d.sdp } });
    }).then(function () {
      if (V.pc !== pc) return;
      var q = V.q || []; V.q = null;
      q.forEach(postIce);
    }).catch(function () { if (V.pc === pc) { closePc(); } });
    setUi();
  }

  function answerOffer(rtc) {
    closePc();
    var pc = makePc(rtc.sid, false);
    pc.setRemoteDescription({ type: rtc.offer.type, sdp: rtc.offer.sdp }).then(function () {
      if (V.pc !== pc) return;
      var tr = audioTr(pc);
      if (tr) { try { tr.direction = 'sendrecv'; } catch (e) {} }
      attachMic();
      return pc.createAnswer();
    }).then(function (a) { if (V.pc === pc) return pc.setLocalDescription(a); }).then(function () {
      if (V.pc !== pc) return;
      var d = pc.localDescription;
      return O.put('rooms/' + V.code + '/rtc/answer', { sid: rtc.sid, type: d.type, sdp: d.sdp });
    }).then(applyIce).catch(function () { if (V.pc === pc) closePc(); });
    setUi();
  }

  function watchPeer(on) {
    V.peerOn = on;
  }

  function onRoom(room, info) {
    V.code = info.code; V.role = info.me;
    var vo = room.voice || {}, rtc = room.rtc || {};
    V.rtc = rtc;
    watchPeer(!!(info.me === 'host' ? vo.guest : vo.host));
    var need = !!(vo.host || vo.guest);

    if (!need) {
      if (V.pc) closePc();
      if (info.me === 'host' && room.rtc && !V.cleaning) {
        V.cleaning = true;
        O.del('rooms/' + V.code + '/rtc').catch(noop).then(function () { V.cleaning = false; });
      }
      setUi();
      return;
    }
    if (info.me === 'host') {
      if (!V.pc) { makeOffer(); return; }
      var a = rtc.answer;
      if (a && a.sid === V.sid && rtc.sid === V.sid && !V.pc.remoteDescription && !V.settingAns) {
        var pc = V.pc;
        V.settingAns = true;
        pc.setRemoteDescription({ type: a.type, sdp: a.sdp }).then(function () { V.settingAns = false; applyIce(); })
          .catch(function () { V.settingAns = false; });
      } else applyIce();
    } else {
      if (rtc.offer && rtc.sid && rtc.sid !== V.sid) { answerOffer(rtc); return; }
      applyIce();
    }
    setUi();
  }

  function stopMic(del) {
    var was = V.on;
    if (V.stream) { V.stream.getTracks().forEach(function (t) { t.stop(); }); V.stream = null; }
    V.on = false;
    attachMic();
    if (was && del && V.code && V.role) O.del('rooms/' + V.code + '/voice/' + V.role).catch(noop);
    setUi();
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
        V.code = c.code; V.role = c.me;
        attachMic();
        setUi();
        return O.put('rooms/' + V.code + '/voice/' + V.role, rnd()).then(function () {
          if (Catur.refresh) Catur.refresh();
        }).catch(function () { stopMic(false); toast('Gagal menyalakan suara. Periksa koneksi.'); });
      }).catch(function (e) {
        V.busy = false;
        toast(e && e.name === 'NotAllowedError' ? 'Izin mikrofon ditolak' : 'Mikrofon tidak bisa dipakai');
      });
  }

  var prevRoom = Catur.onRoom, prevStop = Catur.onStop;
  Catur.onRoom = function (r, i) { if (prevRoom) prevRoom(r, i); onRoom(r, i); };
  Catur.onStop = function () {
    if (prevStop) prevStop();
    stopMic(true);
    closePc();
    V.peerOn = null; V.rtc = null; V.code = null;
    setUi();
  };

  $('btnVoice').onclick = function () {
    if (V.on) { stopMic(true); if (Catur.refresh) setTimeout(Catur.refresh, 400); }
    else start();
  };
  setUi();
})();
