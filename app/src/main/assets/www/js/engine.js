/* Mesin saran langkah: alpha-beta + iterative deepening dengan batas waktu */
(function (g) {
  'use strict';
  var C = g.Chess;
  var VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
  var MATE = 30000;

  function evalPos(p) {
    var s = 0, i, pc, t, r, c, v, cen;
    for (i = 0; i < 64; i++) {
      pc = p.b[i];
      if (!pc) continue;
      t = pc.toUpperCase(); r = i >> 3; c = i & 7;
      v = VAL[t];
      cen = 3.5 - Math.abs(c - 3.5) + 3.5 - Math.abs(r - 3.5);   /* 0..7, makin ke tengah makin besar */
      if (t === 'N' || t === 'B') v += cen * 6;
      else if (t === 'Q') v += cen * 2;
      else if (t === 'P') {
        var adv = C.colorOf(pc) === 'w' ? 6 - r : r - 1;          /* kemajuan pion */
        v += adv * ((c === 3 || c === 4) ? 10 : (c === 2 || c === 5) ? 5 : 2) + ((c === 3 || c === 4) ? cen * 3 : 0);
      } else if (t === 'K') {
        v += (C.colorOf(pc) === 'w' ? (r === 7 ? 15 : 0) : (r === 0 ? 15 : 0)) + (c === 6 || c === 2 ? 15 : 0);
      }
      s += C.colorOf(pc) === 'w' ? v : -v;
    }
    return p.turn === 'w' ? s : -s;   /* dari sudut pandang pemain yang jalan */
  }

  function order(L) {
    return L.map(function (m) {
      var sc = 0;
      if (m.captured) sc += 10 * VAL[m.captured.toUpperCase()] - VAL[m.piece.toUpperCase()] / 10 + 1000;
      if (m.flag === 'p') sc += m.promo === 'q' ? 900 : 0;
      return { m: m, sc: sc };
    }).sort(function (a, b) { return b.sc - a.sc; }).map(function (x) { return x.m; });
  }

  function best(pos, ms) {
    var t0 = Date.now(), nodes = 0, stop = false, bestMove = null, bestScore = 0, depth;

    function search(p, d, alpha, beta, ply) {
      if ((++nodes & 255) === 0 && Date.now() - t0 > ms) stop = true;
      if (stop) return 0;
      var L = C.legal(p), i, sc, n;
      if (!L.length) return C.inCheck(p) ? -MATE + ply : 0;
      if (p.half >= 100) return 0;
      if (d === 0) return evalPos(p);
      L = order(L);
      for (i = 0; i < L.length; i++) {
        n = C.apply(p, L[i]);
        sc = -search(n, d - 1, -beta, -alpha, ply + 1);
        if (stop) return 0;
        if (sc >= beta) return beta;
        if (sc > alpha) alpha = sc;
      }
      return alpha;
    }

    var root = order(C.legal(pos));
    if (!root.length) return null;
    bestMove = root[0];
    for (depth = 1; depth <= 4; depth++) {
      var alpha = -Infinity, curBest = null, curScore = -Infinity, i, sc, done = true;
      for (i = 0; i < root.length; i++) {
        sc = -search(C.apply(pos, root[i]), depth - 1, -Infinity, -alpha, 1);
        if (stop) { done = false; break; }
        if (sc > curScore) { curScore = sc; curBest = root[i]; }
        if (sc > alpha) alpha = sc;
      }
      if (!done) break;
      bestMove = curBest; bestScore = curScore;
      root.splice(root.indexOf(curBest), 1); root.unshift(curBest);   /* langkah terbaik dicoba dulu di kedalaman berikutnya */
      if (Math.abs(curScore) > MATE - 100) break;
    }
    return { from: bestMove.from, to: bestMove.to, promo: bestMove.promo, piece: bestMove.piece, score: bestScore, depth: depth - 1 };
  }

  C.best = best;
})(typeof window !== 'undefined' ? window : globalThis);
