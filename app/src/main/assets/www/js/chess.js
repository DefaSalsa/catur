/* Mesin catur: aturan lengkap (rokade, en passant, promosi, skak mat, remis) */
(function (g) {
  'use strict';
  var FILES = 'abcdefgh';
  var KN = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  var KG = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  var BD = [[-1,-1],[-1,1],[1,-1],[1,1]];
  var RD = [[-1,0],[1,0],[0,-1],[0,1]];

  function isW(p) { return p >= 'A' && p <= 'Z'; }
  function colorOf(p) { return isW(p) ? 'w' : 'b'; }
  function name(s) { return FILES[s & 7] + (8 - (s >> 3)); }
  function parse(n) { return (8 - parseInt(n[1], 10)) * 8 + FILES.indexOf(n[0]); }
  function opp(c) { return c === 'w' ? 'b' : 'w'; }

  function Pos() {}
  Pos.start = function () {
    return fromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  };
  Pos.prototype.clone = function () {
    var p = new Pos();
    p.b = this.b.slice(); p.turn = this.turn; p.castle = this.castle;
    p.ep = this.ep; p.half = this.half; p.full = this.full;
    return p;
  };

  function fromFen(fen) {
    var f = fen.split(' '), p = new Pos(), r, c, i, ch;
    p.b = [];
    var rows = f[0].split('/');
    for (r = 0; r < 8; r++) {
      for (i = 0; i < rows[r].length; i++) {
        ch = rows[r][i];
        if (ch >= '1' && ch <= '8') { for (c = 0; c < +ch; c++) p.b.push(null); }
        else p.b.push(ch);
      }
    }
    p.turn = f[1] || 'w';
    p.castle = (f[2] && f[2] !== '-') ? f[2] : '';
    p.ep = (f[3] && f[3] !== '-') ? parse(f[3]) : -1;
    p.half = parseInt(f[4] || '0', 10);
    p.full = parseInt(f[5] || '1', 10);
    return p;
  }

  function attacked(p, s, by) {
    var r = s >> 3, c = s & 7, b = p.b, i, x, y, d, t;
    var pr = by === 'w' ? r + 1 : r - 1, pawn = by === 'w' ? 'P' : 'p';
    if (pr >= 0 && pr < 8) {
      if (c > 0 && b[pr * 8 + c - 1] === pawn) return true;
      if (c < 7 && b[pr * 8 + c + 1] === pawn) return true;
    }
    var kn = by === 'w' ? 'N' : 'n', kg = by === 'w' ? 'K' : 'k';
    for (i = 0; i < 8; i++) {
      d = KN[i]; x = r + d[0]; y = c + d[1];
      if (x >= 0 && x < 8 && y >= 0 && y < 8 && b[x * 8 + y] === kn) return true;
      d = KG[i]; x = r + d[0]; y = c + d[1];
      if (x >= 0 && x < 8 && y >= 0 && y < 8 && b[x * 8 + y] === kg) return true;
    }
    var bi = by === 'w' ? 'B' : 'b', ro = by === 'w' ? 'R' : 'r', qu = by === 'w' ? 'Q' : 'q';
    for (i = 0; i < 4; i++) {
      d = BD[i]; x = r + d[0]; y = c + d[1];
      while (x >= 0 && x < 8 && y >= 0 && y < 8) {
        t = b[x * 8 + y];
        if (t) { if (t === bi || t === qu) return true; break; }
        x += d[0]; y += d[1];
      }
      d = RD[i]; x = r + d[0]; y = c + d[1];
      while (x >= 0 && x < 8 && y >= 0 && y < 8) {
        t = b[x * 8 + y];
        if (t) { if (t === ro || t === qu) return true; break; }
        x += d[0]; y += d[1];
      }
    }
    return false;
  }

  function findKing(p, color) { return p.b.indexOf(color === 'w' ? 'K' : 'k'); }
  function inCheck(p) {
    var k = findKing(p, p.turn);
    return k >= 0 && attacked(p, k, opp(p.turn));
  }

  function pseudo(p) {
    var out = [], b = p.b, us = p.turn, them = opp(us), s, i, d, x, y, tp, ts;
    function add(from, to, pc, cap, flag) { out.push({ from: from, to: to, piece: pc, captured: cap || null, flag: flag || 'n' }); }
    function addP(from, to, pc, cap, last) {
      if (to >> 3 === last) {
        ['q', 'r', 'b', 'n'].forEach(function (pr) {
          out.push({ from: from, to: to, piece: pc, captured: cap || null, flag: 'p', promo: pr });
        });
      } else add(from, to, pc, cap, 'n');
    }
    for (s = 0; s < 64; s++) {
      var pc = b[s];
      if (!pc || colorOf(pc) !== us) continue;
      var r = s >> 3, c = s & 7, t = pc.toUpperCase();
      if (t === 'P') {
        var dir = us === 'w' ? -1 : 1, start = us === 'w' ? 6 : 1, last = us === 'w' ? 0 : 7, r1 = r + dir;
        if (r1 >= 0 && r1 < 8) {
          if (!b[r1 * 8 + c]) {
            addP(s, r1 * 8 + c, pc, null, last);
            if (r === start && !b[(r + 2 * dir) * 8 + c]) add(s, (r + 2 * dir) * 8 + c, pc, null, 'd');
          }
          for (i = -1; i <= 1; i += 2) {
            var cc = c + i;
            if (cc < 0 || cc > 7) continue;
            ts = r1 * 8 + cc; tp = b[ts];
            if (tp && colorOf(tp) === them) addP(s, ts, pc, tp, last);
            else if (!tp && ts === p.ep) add(s, ts, pc, us === 'w' ? 'p' : 'P', 'e');
          }
        }
      } else if (t === 'N' || t === 'K') {
        var tab = t === 'N' ? KN : KG;
        for (i = 0; i < 8; i++) {
          d = tab[i]; x = r + d[0]; y = c + d[1];
          if (x < 0 || x > 7 || y < 0 || y > 7) continue;
          tp = b[x * 8 + y];
          if (!tp || colorOf(tp) === them) add(s, x * 8 + y, pc, tp);
        }
        if (t === 'K') {
          if (us === 'w' && s === 60 && !attacked(p, 60, them)) {
            if (p.castle.indexOf('K') >= 0 && !b[61] && !b[62] && b[63] === 'R' && !attacked(p, 61, them) && !attacked(p, 62, them)) add(60, 62, pc, null, 'k');
            if (p.castle.indexOf('Q') >= 0 && !b[59] && !b[58] && !b[57] && b[56] === 'R' && !attacked(p, 59, them) && !attacked(p, 58, them)) add(60, 58, pc, null, 'q');
          }
          if (us === 'b' && s === 4 && !attacked(p, 4, them)) {
            if (p.castle.indexOf('k') >= 0 && !b[5] && !b[6] && b[7] === 'r' && !attacked(p, 5, them) && !attacked(p, 6, them)) add(4, 6, pc, null, 'k');
            if (p.castle.indexOf('q') >= 0 && !b[3] && !b[2] && !b[1] && b[0] === 'r' && !attacked(p, 3, them) && !attacked(p, 2, them)) add(4, 2, pc, null, 'q');
          }
        }
      } else {
        var dirs = t === 'B' ? BD : t === 'R' ? RD : BD.concat(RD);
        for (i = 0; i < dirs.length; i++) {
          d = dirs[i]; x = r + d[0]; y = c + d[1];
          while (x >= 0 && x < 8 && y >= 0 && y < 8) {
            tp = b[x * 8 + y];
            if (!tp) add(s, x * 8 + y, pc, null);
            else { if (colorOf(tp) === them) add(s, x * 8 + y, pc, tp); break; }
            x += d[0]; y += d[1];
          }
        }
      }
    }
    return out;
  }

  function apply(p, m) {
    var n = p.clone(), b = n.b, us = p.turn, pc = m.piece, cs = p.castle;
    b[m.from] = null;
    b[m.to] = m.flag === 'p' ? (us === 'w' ? m.promo.toUpperCase() : m.promo) : pc;
    if (m.flag === 'e') b[(m.from >> 3) * 8 + (m.to & 7)] = null;
    if (m.flag === 'k') { b[m.to + 1] = null; b[m.to - 1] = us === 'w' ? 'R' : 'r'; }
    if (m.flag === 'q') { b[m.to - 2] = null; b[m.to + 1] = us === 'w' ? 'R' : 'r'; }
    if (pc === 'K') cs = cs.replace('K', '').replace('Q', '');
    if (pc === 'k') cs = cs.replace('k', '').replace('q', '');
    [m.from, m.to].forEach(function (q) {
      if (q === 63) cs = cs.replace('K', '');
      if (q === 56) cs = cs.replace('Q', '');
      if (q === 7) cs = cs.replace('k', '');
      if (q === 0) cs = cs.replace('q', '');
    });
    n.castle = cs;
    n.ep = m.flag === 'd' ? (m.from + m.to) / 2 : -1;
    n.half = (pc.toUpperCase() === 'P' || m.captured) ? 0 : p.half + 1;
    if (us === 'b') n.full = p.full + 1;
    n.turn = opp(us);
    return n;
  }

  function legal(p) {
    return pseudo(p).filter(function (m) {
      var n = apply(p, m), k = findKing(n, p.turn);
      return k < 0 || !attacked(n, k, n.turn);
    });
  }

  function perft(p, d) {
    if (d === 0) return 1;
    var L = legal(p), n = 0, i;
    if (d === 1) return L.length;
    for (i = 0; i < L.length; i++) n += perft(apply(p, L[i]), d - 1);
    return n;
  }

  function insufficient(p) {
    var minors = [], i, pc, t;
    for (i = 0; i < 64; i++) {
      pc = p.b[i];
      if (!pc) continue;
      t = pc.toUpperCase();
      if (t === 'K') continue;
      if (t === 'N' || t === 'B') minors.push({ t: t, sq: ((i >> 3) + (i & 7)) % 2 });
      else return false;
    }
    if (minors.length <= 1) return true;
    return minors.every(function (m) { return m.t === 'B' && m.sq === minors[0].sq; });
  }

  function key(p) {
    var ep = -1;
    if (p.ep >= 0 && legal(p).some(function (m) { return m.flag === 'e'; })) ep = p.ep;
    return p.b.map(function (x) { return x || '.'; }).join('') + p.turn + p.castle + ep;
  }

  function san(p, m, L) {
    if (m.flag === 'k') return 'O-O';
    if (m.flag === 'q') return 'O-O-O';
    var t = m.piece.toUpperCase(), s = '';
    if (t !== 'P') {
      s += t;
      var others = L.filter(function (o) { return o !== m && o.piece === m.piece && o.to === m.to; });
      if (others.length) {
        var sf = others.some(function (o) { return (o.from & 7) === (m.from & 7); });
        var sr = others.some(function (o) { return (o.from >> 3) === (m.from >> 3); });
        if (!sf) s += FILES[m.from & 7];
        else if (!sr) s += String(8 - (m.from >> 3));
        else s += name(m.from);
      }
    }
    if (m.captured) { if (t === 'P') s += FILES[m.from & 7]; s += 'x'; }
    s += name(m.to);
    if (m.flag === 'p') s += '=' + m.promo.toUpperCase();
    return s;
  }

  function Game() { this.reset(); }
  Game.prototype.reset = function () {
    this.pos = Pos.start();
    this.hist = [];
    this.keys = [key(this.pos)];
    this._legal = null;
  };
  Game.prototype.legal = function () {
    if (!this._legal) this._legal = legal(this.pos);
    return this._legal;
  };
  Game.prototype.movesFrom = function (s) {
    return this.legal().filter(function (m) { return m.from === s; });
  };
  Game.prototype.play = function (from, to, promo) {
    var L = this.legal(), m = null, i;
    for (i = 0; i < L.length; i++) {
      if (L[i].from === from && L[i].to === to && (L[i].flag !== 'p' || L[i].promo === (promo || 'q'))) { m = L[i]; break; }
    }
    if (!m) return null;
    var s = san(this.pos, m, L), prev = this.pos, n = apply(prev, m);
    var nl = legal(n), chk = inCheck(n);
    if (chk) s += nl.length ? '+' : '#';
    this.pos = n; this._legal = nl;
    this.keys.push(key(n));
    var uci = name(from) + name(to) + (m.flag === 'p' ? m.promo : '');
    this.hist.push({ m: m, san: s, uci: uci, prev: prev });
    return this.hist[this.hist.length - 1];
  };
  Game.prototype.playUci = function (u) {
    return this.play(parse(u.substr(0, 2)), parse(u.substr(2, 2)), u.length > 4 ? u[4] : undefined);
  };
  Game.prototype.undo = function () {
    if (!this.hist.length) return null;
    var h = this.hist.pop();
    this.pos = h.prev; this.keys.pop(); this._legal = null;
    return h;
  };
  Game.prototype.ucis = function () { return this.hist.map(function (h) { return h.uci; }); };
  Game.prototype.loadUcis = function (list) {
    this.reset();
    for (var i = 0; i < list.length; i++) if (!this.playUci(list[i])) return false;
    return true;
  };
  Game.prototype.status = function () {
    var p = this.pos, chk = inCheck(p);
    if (!this.legal().length) {
      if (chk) return { over: true, result: opp(p.turn), reason: 'skakmat', check: true };
      return { over: true, result: 'draw', reason: 'kebuntuan', check: false };
    }
    if (insufficient(p)) return { over: true, result: 'draw', reason: 'materi', check: chk };
    var k = this.keys[this.keys.length - 1], cnt = 0, i;
    for (i = 0; i < this.keys.length; i++) if (this.keys[i] === k) cnt++;
    if (cnt >= 3) return { over: true, result: 'draw', reason: 'pengulangan', check: chk };
    if (p.half >= 100) return { over: true, result: 'draw', reason: 'limapuluh', check: chk };
    return { over: false, check: chk };
  };

  g.Chess = { Pos: Pos, Game: Game, fromFen: fromFen, legal: legal, apply: apply, perft: perft, inCheck: inCheck, name: name, parse: parse, colorOf: colorOf };
})(typeof window !== 'undefined' ? window : globalThis);
