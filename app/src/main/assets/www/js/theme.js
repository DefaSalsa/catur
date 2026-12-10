/* Tema: dasar putih + hitam, aksen bisa diganti (default pink). Dimuat di <head> agar tidak berkedip. */
(function () {
  'use strict';
  var DEF = '#ec4899', KEY = 'catur.accent';
  var PRESETS = [
    ['Pink', '#ec4899'], ['Fuchsia', '#d946ef'], ['Merah', '#ef4444'], ['Oranye', '#f97316'],
    ['Hijau', '#22c55e'], ['Tosca', '#14b8a6'], ['Biru', '#3b82f6'], ['Ungu', '#8b5cf6'], ['Hitam', '#18181b']
  ];
  var cur = DEF, mode = 'light';
  var MODES = [['light', 'Terang'], ['dark', 'Gelap'], ['auto', 'Otomatis']];

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

  function norm(v) {
    v = String(v || '').replace(/^\s+|\s+$/g, '').replace(/^#/, '').toLowerCase();
    if (/^[0-9a-f]{3}$/.test(v)) v = v[0] + v[0] + v[1] + v[1] + v[2] + v[2];
    return /^[0-9a-f]{6}$/.test(v) ? '#' + v : null;
  }
  function rgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function hex(a) {
    return '#' + a.map(function (x) { x = Math.max(0, Math.min(255, Math.round(x))); return (x < 16 ? '0' : '') + x.toString(16); }).join('');
  }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function lum(h) {
    var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

  function isDark() {
    if (mode === 'dark') return true;
    if (mode !== 'auto') return false;
    try { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; }
  }

  function apply(h) {
    var root = document.documentElement, st = root.style, dark = isDark(), a = h;
    var l = mix(h, '#ffffff', 0.9), d = mix(h, '#ffffff', 0.45);
    if (lum(d) > 0.6) d = mix(h, '#000000', 0.2);          /* aksen terang: petak gelap tetap terlihat */
    if (lum(l) < 0.6) l = mix(h, '#ffffff', 0.8);
    cur = h;
    if (dark && contrast(h, '#000000') < 2.5) a = '#ffffff';   /* aksen gelap tak terlihat di latar hitam */
    root.className = dark ? 'dark' : '';
    st.setProperty('--acc', a);
    st.setProperty('--acc-on', contrast(a, '#000000') >= contrast(a, '#ffffff') ? '#000000' : '#ffffff');
    st.setProperty('--acc-text', dark
      ? (contrast(a, '#000000') >= 3 ? a : mix(a, '#ffffff', 0.45))
      : (contrast(a, '#ffffff') >= 3 ? a : mix(a, '#000000', 0.45)));
    st.setProperty('--sq-l', l);
    st.setProperty('--sq-d', d);
    try { if (window.CaturAndroid) window.CaturAndroid.setBars(dark ? '#000000' : '#ffffff', dark); } catch (e) {}
  }

  mode = lsGet('catur.mode');
  if (mode !== 'dark' && mode !== 'auto') mode = 'light';
  var saved = norm(lsGet(KEY));
  apply(saved || DEF);
  try {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onSys = function () { if (mode === 'auto') { apply(cur); paintMode(); } };
    if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys);
  } catch (e) {}
  var paintMode = function () {};

  function ready() {
    var box = document.getElementById('hSwatches'), inp = document.getElementById('hHex'), msg = document.getElementById('hAccMsg');
    if (!box) return;
    var mbox = document.getElementById('hMode');
    paintMode = function () {
      var i, b;
      mbox.innerHTML = '';
      for (i = 0; i < MODES.length; i++) {
        b = document.createElement('button');
        b.className = 'seg' + (MODES[i][0] === mode ? ' on' : '');
        b.textContent = MODES[i][1];
        b.setAttribute('data-m', MODES[i][0]);
        b.onclick = function () {
          mode = this.getAttribute('data-m');
          lsSet('catur.mode', mode === 'light' ? null : mode);
          apply(cur); paintMode(); paint();
        };
        mbox.appendChild(b);
      }
    };
    function paint() {
      var i, b;
      box.innerHTML = '';
      for (i = 0; i < PRESETS.length; i++) {
        b = document.createElement('button');
        b.className = 'sw' + (PRESETS[i][1] === cur ? ' on' : '');
        b.style.background = PRESETS[i][1];
        b.setAttribute('aria-label', PRESETS[i][0]);
        b.setAttribute('data-c', PRESETS[i][1]);
        b.onclick = function () { pick(this.getAttribute('data-c')); };
        box.appendChild(b);
      }
      inp.value = cur;
    }
    function pick(h) {
      msg.textContent = '';
      apply(h);
      lsSet(KEY, h === DEF ? null : h);
      paint();
    }
    document.getElementById('hHexOk').onclick = function () {
      var h = norm(inp.value);
      if (!h) { msg.textContent = 'Kode warna tidak valid. Contoh: #ec4899'; return; }
      pick(h);
    };
    inp.oninput = function () { msg.textContent = ''; };
    document.getElementById('hAccReset').onclick = function () { pick(DEF); };
    paintMode();
    paint();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
