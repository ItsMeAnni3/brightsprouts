// BrightSprouts Academy: the floating hologram.
//
// A small "4D hologram" that drifts slowly around the screen: a tesseract (the four dimensional
// cousin of a cube) turning itself inside out around the BrightSprouts seedling, beamed up from a
// little projector. It is decoration, but honest decoration: the cube inside a cube really is a
// four dimensional shape being turned in four dimensions and then flattened twice to reach the
// screen, which is exactly how a shadow of it would behave.
//
// It lives on a transparent layer over the whole page, and it keeps to these rules, because this
// is a children's reading site and not a toy shop:
//   * It never takes a click. The layer is pointer-events:none, so every button, link and drawing
//     surface underneath works exactly as if it were not there.
//   * It is see-through, and it gets out of the way: it dodges the mouse, and it fades right down
//     while a child is typing, writing or drawing, dragging something or watching a lesson video.
//     A finger cannot be dodged, so while it is used by finger it is paler all the time, it fades
//     right down by itself whenever it is over something that can be pressed, and a tap on it
//     fades it right down for a few seconds.
//   * One small button switches it off, and the choice is remembered (localStorage "bs_holo").
//   * Anyone whose device asks for reduced motion, forced colours or more contrast does not get it
//     unless they switch it on themselves. With reduced motion it is then a still picture parked
//     in a corner.
//   * It never flashes. The shimmer stays within a few percent of brightness, and every change
//     of state, including a change of quality, is a fade.
//   * It paints about thirty times a second when calm, not on every screen refresh, and stops
//     when the tab is hidden. It times what its frames cost the page, and when that is too much
//     it paints half as often and then draws a plainer picture.
//   * It does not print, and it does not appear at all unless its own edition of the stylesheet
//     rules has arrived.
//
// To remove it entirely: delete this file's <script> tag from index.html and its line in sw.js.
//
// Written without em dashes.
(function () {
  "use strict";
  if (typeof window === "undefined" || !window.document) return;

  // ==================== 1. The art ====================
  //
  // One function, draw(ctx, t, o), paints one frame into a transparent box 240 wide and 300 tall.
  // It is a pure function of its inputs: the same time and settings always give the same pixels,
  // which is what lets audit_holo.html measure it frame by frame.

  var CX = 120, CY = 126;           // where the tesseract's centre sits in the box
  var BASE_Y = 268;                 // where the projector sits
  var TAU = Math.PI * 2;
  var D4 = 3.2;                     // how far the "4D eye" stands from the shape, along w
  var D3 = 6.2;                     // how far the ordinary eye stands back, along z
  var K = 31;                       // pixels per unit once everything is projected

  // ---------- the tesseract ----------
  // Sixteen corners: every way of choosing +1 or -1 on four axes. Two corners share an edge when
  // they differ on exactly one axis, which gives 32 edges, four at every corner. A face is what you
  // get by letting two axes vary and holding the other two still: 24 of them.
  var VERTS = [], EDGES = [], FACES = [];
  (function () {
    var i, j, k, a, b;
    for (i = 0; i < 16; i++) VERTS.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
    for (i = 0; i < 16; i++) for (k = 0; k < 4; k++) { j = i ^ (1 << k); if (i < j) EDGES.push([i, j]); }
    for (a = 0; a < 4; a++) for (b = a + 1; b < 4; b++) for (i = 0; i < 16; i++) {
      if (!(i & (1 << a)) && !(i & (1 << b))) FACES.push([i, i | (1 << a), i | (1 << a) | (1 << b), i | (1 << b)]);
    }
  })();

  // Turn a 4D point by `angle` in the plane of axes i and j (0 = x, 1 = y, 2 = z, 3 = w).
  // In four dimensions things turn about a plane, not about a line, so a rotation is named by the
  // two axes that move. The other two stay exactly where they were.
  function rot4(v, i, j, angle) {
    var c = Math.cos(angle), s = Math.sin(angle), r = [v[0], v[1], v[2], v[3]];
    r[i] = v[i] * c - v[j] * s;
    r[j] = v[i] * s + v[j] * c;
    return r;
  }

  // The colour of the fourth dimension. A corner's w tells you which of the two "cubes" it is on
  // right now: teal at one end, through blue and violet, to pink at the other. These are the
  // site's own teal, blue, purple and pink, deepened a little so they hold up on a white page.
  var RAMP = [[0, 190, 196], [38, 140, 255], [124, 84, 232], [255, 64, 150]];
  var PAL = [], PALN = 48;
  (function () {
    for (var n = 0; n < PALN; n++) {
      var f = n / (PALN - 1) * (RAMP.length - 1), a = Math.min(RAMP.length - 2, Math.floor(f)), u = f - a;
      var p = RAMP[a], q = RAMP[a + 1];
      PAL.push("rgb(" + Math.round(p[0] + (q[0] - p[0]) * u) + "," + Math.round(p[1] + (q[1] - p[1]) * u) + "," +
        Math.round(p[2] + (q[2] - p[2]) * u) + ")");
    }
  })();
  // A second, rainbow palette for the panes of "glass" between the edges, so they shift colour
  // like holographic foil as the shape turns. Kept apart from the w colours so those stay honest.
  var FOIL = ["rgb(255,84,170)", "rgb(255,150,70)", "rgb(240,205,60)", "rgb(70,214,140)", "rgb(40,186,255)", "rgb(150,104,255)"];
  function hue(w) {                 // w in -1..1
    var n = Math.round((w * 0.5 + 0.5) * (PALN - 1));
    return PAL[n < 0 ? 0 : (n >= PALN ? PALN - 1 : n)];
  }

  // Per-frame scratch space, made once. A frame still makes a handful of small things (the
  // gradients that move, a few colour strings), but none of the arrays.
  var PX = new Float32Array(16), PY = new Float32Array(16), PZ = new Float32Array(16);
  var PS = new Float32Array(16), PW = new Float32Array(16);
  var EZ = new Float32Array(32), EORD = [], FZ = new Float32Array(24), FORD = [];
  (function () { var i; for (i = 0; i < 32; i++) EORD.push(i); for (i = 0; i < 24; i++) FORD.push(i); })();
  var cam = { cy: 1, sy: 0, cp: 1, sp: 0 };
  var pt = { x: 0, y: 0, s: 1, z: 0 };

  // Ordinary 3D point to the screen: turn it by the camera, then things further away get smaller.
  function to2d(x, y, z, out) {
    var x1 = x * cam.cy + z * cam.sy, z1 = -x * cam.sy + z * cam.cy;
    var y1 = y * cam.cp - z1 * cam.sp, z2 = y * cam.sp + z1 * cam.cp;
    var k = D3 / (D3 - z2);
    out.x = CX + x1 * k * K; out.y = CY - y1 * k * K; out.s = k; out.z = z2;
    return out;
  }
  function setCam(yaw, pitch) {
    cam.cy = Math.cos(yaw); cam.sy = Math.sin(yaw); cam.cp = Math.cos(pitch); cam.sp = Math.sin(pitch);
  }

  // Where the two turns that involve w have got to at time t. The first goes all the way round
  // and is the famous one: the small cube slides out sideways through a wall of the big one,
  // grows, and becomes the big one. Four times in each turn it passes through the pose everyone
  // knows, a small cube sitting square inside a big one, and it lingers there: the turn slows to
  // under a third of its speed at each of those poses and hurries through the tangle between
  // them, so the picture is readable most of the time. It never stops and never goes back. The
  // second turn only rocks a little, at a different speed, so the dance does not come round again
  // for about ten minutes.
  function turnXW(t) { var a = t * 0.34; return a - 0.175 * Math.sin(4 * a); }
  function turnYW(t) { return 0.30 * Math.sin(t * 0.23); }

  // Every corner to the screen. Each is turned in 4D, then the 4D eye flattens it to 3D exactly
  // the way an ordinary eye flattens 3D to 2D: things further away along w get smaller. That is
  // the whole trick behind the small cube inside the big one. They are the same size. One is
  // just further off in w.
  function placeTesseract(t, yaw, pitch) {
    var a1 = turnXW(t), a2 = turnYW(t);
    var c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2);
    var i, v, x, y, z, w, n, k4;
    setCam(yaw, pitch);
    for (i = 0; i < 16; i++) {
      v = VERTS[i]; x = v[0]; y = v[1]; z = v[2]; w = v[3];
      n = x * c1 - w * s1; w = x * s1 + w * c1; x = n;       // the x-w plane: the cubes swap sideways
      n = y * c2 - w * s2; w = y * s2 + w * c2; y = n;       // the y-w plane: a slow lift through it
      k4 = D4 / (D4 - w);
      to2d(x * k4, y * k4, z * k4, pt);
      PX[i] = pt.x; PY[i] = pt.y; PZ[i] = pt.z; PS[i] = pt.s * k4; PW[i] = w / 1.5;
    }
    for (i = 0; i < 32; i++) EZ[i] = PZ[EDGES[i][0]] + PZ[EDGES[i][1]];
    for (i = 0; i < 24; i++) FZ[i] = PZ[FACES[i][0]] + PZ[FACES[i][1]] + PZ[FACES[i][2]] + PZ[FACES[i][3]];
    sortBy(EORD, EZ); sortBy(FORD, FZ);
  }
  // Furthest first, so nearer things are painted over further ones. An insertion sort, because the
  // order barely changes from one frame to the next and it needs no memory.
  function sortBy(ord, key) {
    for (var i = 1; i < ord.length; i++) {
      var o = ord[i], k = key[o], j = i - 1;
      while (j >= 0 && key[ord[j]] > k) { ord[j + 1] = ord[j]; j--; }
      ord[j + 1] = o;
    }
  }

  // ---------- the seedling ----------
  // The same two-leaf sprout as the logo, traced from the logo's own curves, but built in 3D: the
  // leaves cup toward you and the whole thing turns gently on the spot, like something standing
  // on a turntable. It is the heart of the hologram, so it is drawn boldly.
  function qp(p0, p1, p2, u) {
    var a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]];
  }
  function makeLeaf(base, c1, tip, c2) {
    var outline = [], veins = [], rib = [], i, u, m, e;
    var mid = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2];
    for (i = 0; i < 8; i++) outline.push(qp(base, c1, tip, i / 8));
    for (i = 0; i < 8; i++) outline.push(qp(tip, c2, base, i / 8));
    for (i = 0; i <= 6; i++) rib.push(qp(base, mid, tip, i / 6 * 0.92));
    veins.push(rib);
    // side veins sweep forward from the midrib toward each edge, as they do on a real leaf
    for (i = 0; i < 2; i++) {
      u = 0.28 + i * 0.26; m = qp(base, mid, tip, u);
      e = qp(base, c1, tip, u + 0.17); veins.push([m, [m[0] + (e[0] - m[0]) * 0.7, m[1] + (e[1] - m[1]) * 0.7]]);
      e = qp(base, c2, tip, u + 0.17); veins.push([m, [m[0] + (e[0] - m[0]) * 0.7, m[1] + (e[1] - m[1]) * 0.7]]);
    }
    return { outline: outline, veins: veins };
  }
  var LEAF_L = makeLeaf([0, -0.10], [-0.73, 0.03], [-0.90, 0.67], [-0.13, 0.77]);
  var LEAF_R = makeLeaf([0, 0.07], [0.73, 0.23], [0.90, 0.90], [0.10, 0.93]);
  var SPROUT = 1.08;                // size of the seedling, in the tesseract's own units
  var SPROUT_Y = -0.20;             // it sits a little low so the leaves are at the centre
  var RING = [];                    // a ring of light on the "ground" where the stem starts
  (function () { for (var i = 0; i < 20; i++) RING.push([Math.cos(i / 20 * TAU) * 0.36, Math.sin(i / 20 * TAU) * 0.36]); })();

  function sproutPt(p, out) {
    // leaves cup toward the viewer the further they are from the stem
    return to2d(p[0] * SPROUT, p[1] * SPROUT + SPROUT_Y, p[0] * p[0] * 0.5 * SPROUT, out);
  }
  function tracePoly(ctx, pts, close) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      sproutPt(pts[i], pt);
      if (i) ctx.lineTo(pt.x, pt.y); else ctx.moveTo(pt.x, pt.y);
    }
    if (close) ctx.closePath();
  }
  function drawLeaf(ctx, L, fill, w1) {
    var keep = ctx.globalAlpha, i;
    tracePoly(ctx, L.outline, true);
    // the blade is tinted, not painted solid, so the page's colours come through it. With its
    // rims and veins on top a word right under a leaf is still hard to read until it drifts on.
    ctx.globalAlpha = keep * 0.62; ctx.fillStyle = fill; ctx.fill(); ctx.globalAlpha = keep;
    ctx.lineWidth = 2.4; ctx.strokeStyle = "#0a7d54"; ctx.stroke();        // a dark rim, for white pages
    ctx.lineWidth = 0.9; ctx.strokeStyle = "#dcfff0"; ctx.stroke();        // and a lit one inside it
    if (w1 > 0) {
      ctx.globalAlpha = keep * 0.85 * w1; ctx.lineWidth = 0.9; ctx.strokeStyle = "#eafff5";
      for (i = 0; i < L.veins.length; i++) { tracePoly(ctx, L.veins[i], false); ctx.stroke(); }
      ctx.globalAlpha = keep;
    }
  }
  function drawSprout(ctx, t, o, alpha) {
    var w1 = o.w1, i, x0, y0, g;
    var sway = o.still ? 0.3 : 0.5 * Math.sin(t * 0.55);
    var keepCy = cam.cy, keepSy = cam.sy;
    // its own turn on top of a share of the camera's, so it does not simply ride along with the cage
    var yaw = Math.atan2(keepSy, keepCy) * 0.35 + sway;
    cam.cy = Math.cos(yaw); cam.sy = Math.sin(yaw);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    if (w1 > 0) {
      // a pool of light around it, so it reads as lit from inside
      to2d(0, SPROUT_Y + 0.4, 0, pt);
      g = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, 44);
      g.addColorStop(0, "rgba(170,255,220,.42)"); g.addColorStop(1, "rgba(170,255,220,0)");
      ctx.globalAlpha = alpha * w1;
      ctx.fillStyle = g; ctx.fillRect(pt.x - 44, pt.y - 44, 88, 88);
      // the ring it stands on
      ctx.beginPath();
      for (i = 0; i < RING.length; i++) {
        to2d(RING[i][0], SPROUT_Y - 0.80 * SPROUT, RING[i][1], pt);
        if (i) ctx.lineTo(pt.x, pt.y); else ctx.moveTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.globalAlpha = alpha * 0.8 * w1; ctx.lineWidth = 1.2; ctx.strokeStyle = "#19c9b0"; ctx.stroke();
      ctx.globalAlpha = alpha;
    }
    // stem
    to2d(0, SPROUT_Y - 0.80 * SPROUT, 0, pt); x0 = pt.x; y0 = pt.y;
    to2d(0, SPROUT_Y + 0.20 * SPROUT, 0, pt);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(pt.x, pt.y);
    ctx.lineWidth = 5; ctx.strokeStyle = "#0a7d54"; ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = "#2fd68a"; ctx.stroke();
    ctx.lineWidth = 0.9; ctx.strokeStyle = "#dcfff0"; ctx.stroke();
    // Whichever leaf is turned away goes down first. Each leaf keeps its own colour whatever the
    // order, otherwise the two would swap shades the instant the seedling turns past centre.
    if (cam.sy > 0) {
      drawLeaf(ctx, LEAF_R, "#2bcf80", w1);
      drawLeaf(ctx, LEAF_L, "#56e89a", w1);
    } else {
      drawLeaf(ctx, LEAF_L, "#56e89a", w1);
      drawLeaf(ctx, LEAF_R, "#2bcf80", w1);
    }
    ctx.restore();
    cam.cy = keepCy; cam.sy = keepSy;
  }

  // ---------- sparkles ----------
  // Motes of light carried up the beam on a slow spiral. Their paths are fixed when the file loads,
  // from a tiny seeded generator, so nothing here is random at drawing time.
  var MOTES = [];
  (function () {
    var seed = 20261;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < 30; i++) {
      MOTES.push({ a: rnd() * TAU, r: 0.5 + rnd() * 1.9, y0: rnd(), v: 0.035 + rnd() * 0.05, w: 0.15 + rnd() * 0.3,
        tw: rnd() * TAU, sz: 0.7 + rnd() * 1.1, c: rnd() });
    }
  })();
  // How strongly mote number i shows. The cheapest picture has eight; the middle one adds eight
  // more; the best adds six on top. The rest only come out when someone is close (e).
  function moteShare(i, w1, w2, e) {
    if (i < 8) return 1;
    if (i < 16) return w1;
    if (i < 22) return w1 * (e + (1 - e) * w2);
    if (i < 24) return w1 * e;
    return w2 * e;
  }
  function drawMotes(ctx, t, o, alpha) {
    var w1 = o.w1, w2 = o.w2;
    var i, m, life, a, y, r, tw, sz, al, share;
    for (i = 0; i < MOTES.length; i++) {
      share = moteShare(i, w1, w2, o.energy);
      if (share <= 0) continue;
      m = MOTES[i];
      life = (m.y0 + t * m.v) % 1;
      a = m.a + t * m.w;
      y = -2.6 + life * 5.0;                      // from just above the projector to above the cage
      r = m.r * (0.35 + 0.65 * life);             // the beam widens as it rises
      to2d(Math.cos(a) * r, y, Math.sin(a) * r, pt);
      tw = o.still ? 0.8 : 0.6 + 0.4 * Math.sin(t * 1.7 + m.tw);
      al = alpha * tw * Math.sin(Math.PI * life) * share;
      if (al < 0.02) continue;
      sz = m.sz * pt.s * (1 + 0.5 * o.energy);
      ctx.globalAlpha = al;
      ctx.fillStyle = hue(m.c * 2 - 1);
      ctx.beginPath(); ctx.arc(pt.x, pt.y, sz * 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(pt.x, pt.y, sz * 0.7, 0, TAU); ctx.fill();
      if (w1 > 0 && pt.z > 0.2) {                 // near ones grow a four point glint, gradually
        ctx.globalAlpha = al * w1 * Math.min(1, (pt.z - 0.2) / 0.8);
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(pt.x - sz * 3.2, pt.y); ctx.lineTo(pt.x + sz * 3.2, pt.y);
        ctx.moveTo(pt.x, pt.y - sz * 3.2); ctx.lineTo(pt.x, pt.y + sz * 3.2);
        ctx.stroke();
      }
    }
  }

  // A few four point stars standing in the air around the cage. They hold still and breathe
  // slowly in and out, which is calmer than blinking, and being placed in 3D they slide past the
  // cage as the view leans.
  var STARS = [
    { x: -2.25, y: 1.15, z: 0.6, s: 3.2, p: 0.0, c: "#ffb627" },
    { x: 2.30, y: 0.20, z: 0.9, s: 2.8, p: 1.7, c: "#ff5fa2" },
    { x: -2.35, y: -0.95, z: -0.4, s: 2.4, p: 3.1, c: "#19c9b0" },
    { x: 2.15, y: 1.75, z: -0.7, s: 2.6, p: 4.4, c: "#8a6cff" },
    { x: 1.95, y: -1.50, z: 1.2, s: 2.2, p: 2.3, c: "#ffb627" },
    { x: -1.80, y: 2.05, z: -1.0, s: 2.0, p: 5.2, c: "#3aa8ff" }
  ];
  function drawStars(ctx, t, o, alpha) {
    var i, st, r, k, share;
    for (i = 0; i < STARS.length; i++) {
      share = i < 3 ? 1 : o.w1;                   // the cheapest picture keeps three of the six
      if (share <= 0) continue;
      st = STARS[i];
      to2d(st.x, st.y, st.z, pt);
      k = o.still ? 0.85 : 0.62 + 0.38 * Math.sin(t * 0.9 + st.p);
      r = st.s * pt.s * k * (1 + 0.25 * o.energy);
      ctx.globalAlpha = alpha * (0.45 + 0.5 * k) * share;
      ctx.fillStyle = st.c;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - r * 2); ctx.quadraticCurveTo(pt.x, pt.y, pt.x + r * 2, pt.y);
      ctx.quadraticCurveTo(pt.x, pt.y, pt.x, pt.y + r * 2); ctx.quadraticCurveTo(pt.x, pt.y, pt.x - r * 2, pt.y);
      ctx.quadraticCurveTo(pt.x, pt.y, pt.x, pt.y - r * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 0.42, 0, TAU); ctx.fill();
    }
  }

  // ---------- the projector ----------
  var LIGHTS = ["#ff6b9d", "#ffd166", "#6bcb77"];
  function ellipse(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); }
  // The puck's two gradients never change, so each canvas makes them once and keeps them.
  function puckTop(ctx) {
    var g = ctx.createLinearGradient(CX - 31, 0, CX + 31, 0);
    g.addColorStop(0, "#6a4fc0"); g.addColorStop(0.5, "#9a7ff0"); g.addColorStop(1, "#5b3fa8");
    return g;
  }
  function puckLens(ctx) {
    var g = ctx.createRadialGradient(CX, BASE_Y - 2, 0, CX, BASE_Y - 2, 15);
    g.addColorStop(0, "rgba(255,255,255,.98)"); g.addColorStop(0.45, "rgba(150,240,255,.9)"); g.addColorStop(1, "rgba(60,200,255,0)");
    return g;
  }
  function drawProjector(ctx, t, o, alpha) {
    var e = o.energy, i, f;
    ctx.save();
    ctx.globalAlpha = alpha;
    // rings of light lifting off the lens
    if (!o.still && o.w1 > 0) {
      for (i = 0; i < 3; i++) {
        f = (t * 0.33 + i / 3) % 1;
        ctx.globalAlpha = alpha * o.w1 * (1 - f) * (1 - f) * 0.55 * Math.min(1, f * 8);
        ctx.lineWidth = 1.4; ctx.strokeStyle = "#35c8f0";
        ellipse(ctx, CX, BASE_Y - 6 - f * 46, 18 + f * 30, 4.5 + f * 7); ctx.stroke();
      }
      ctx.globalAlpha = alpha;
    }
    // the puck: a dark body, a purple top, a glowing rim and a bright lens
    ctx.fillStyle = "rgba(45,42,74,.20)"; ellipse(ctx, CX, BASE_Y + 9, 36, 7); ctx.fill();     // its shadow
    ctx.fillStyle = "#3a2c78"; ellipse(ctx, CX, BASE_Y + 4, 31, 8.5); ctx.fill();
    ctx.fillRect(CX - 31, BASE_Y - 1, 62, 5);
    ctx.fillStyle = ctx.__holoTop || (ctx.__holoTop = puckTop(ctx));
    ellipse(ctx, CX, BASE_Y - 1, 31, 8.5); ctx.fill();
    // The puck is the one solid thing here, and a solid thing hides the word it is over. So thin
    // the whole finished body in one go, which keeps it even: tinted glass, not a lid. One path
    // made of all three shapes, so no part is thinned twice.
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = 0.36 * alpha;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(CX, BASE_Y + 4, 31, 8.5, 0, 0, TAU);
    ctx.rect(CX - 31, BASE_Y - 1, 62, 5);
    ctx.moveTo(CX + 31, BASE_Y - 1);
    ctx.ellipse(CX, BASE_Y - 1, 31, 8.5, 0, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    // its light goes on afterwards, at full strength
    ctx.lineWidth = 1.6; ctx.strokeStyle = "#35d6f5";
    ctx.globalAlpha = alpha * (0.75 + 0.25 * e);
    ellipse(ctx, CX, BASE_Y - 1, 24, 6.2); ctx.stroke();
    ctx.globalAlpha = alpha * 0.85;
    ctx.fillStyle = ctx.__holoLens || (ctx.__holoLens = puckLens(ctx));
    ellipse(ctx, CX, BASE_Y - 2, 15, 4.2); ctx.fill();
    // three little status lights on the front of the puck, in the site's pink, yellow and green
    for (i = 0; i < 3; i++) {
      ctx.globalAlpha = alpha * (o.still ? 1 : 0.72 + 0.28 * Math.sin(t * 1.1 + i * 2.1));
      ctx.fillStyle = LIGHTS[i];
      ctx.beginPath(); ctx.arc(CX - 11 + i * 11, BASE_Y + 9.2 - Math.abs(i - 1) * 0.7, 1.5, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // The beam: a soft cone of light from the lens up through the cage, fading out toward the top.
  function drawBeam(ctx, alpha, e) {
    var g = ctx.createLinearGradient(0, BASE_Y, 0, 38);
    g.addColorStop(0, "rgba(90,210,255," + (0.34 + 0.08 * e) + ")");
    g.addColorStop(0.35, "rgba(120,150,255,.16)");
    g.addColorStop(1, "rgba(160,120,255,0)");
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(CX - 13, BASE_Y - 2); ctx.lineTo(CX - 86, 38); ctx.lineTo(CX + 86, 38); ctx.lineTo(CX + 13, BASE_Y - 2);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(CX - 7, BASE_Y - 2); ctx.lineTo(CX - 50, 38); ctx.lineTo(CX + 50, 38); ctx.lineTo(CX + 7, BASE_Y - 2);
    ctx.closePath(); ctx.fill();
  }

  // ---------- one frame ----------
  var OO = { w1: 1, w2: 1, still: false, energy: 0 };   // handed to the helpers; reused every frame
  function draw(ctx, t, o) {
    o = o || {};
    var boot = o.boot === undefined ? 1 : +o.boot;
    if (!(boot > 0)) return;
    if (boot > 1) boot = 1;
    // Quality runs from 0 (cheapest) to 2 (everything). It may be a fraction: the controller
    // slides it from one whole number to the next so a change is a fade, never a jump. w1 is how
    // much of the middle tier's extras to show, w2 how much of the top tier's.
    var q = o.quality === undefined ? 2 : +o.quality;
    if (!(q > 0)) q = 0; else if (q > 2) q = 2;
    var w1 = q < 1 ? q : 1, w2 = q > 1 ? q - 1 : 0;
    var still = !!o.still, e = Math.max(0, Math.min(1, +o.energy || 0));
    var tiltX = Math.max(-1, Math.min(1, +o.tiltX || 0)), tiltY = Math.max(-1, Math.min(1, +o.tiltY || 0));
    var oo = OO;
    oo.w1 = w1; oo.w2 = w2; oo.still = still; oo.energy = e;
    var i, k, ed, a, b, w, z, depth, col, f, g;

    // A breath of shimmer, a few percent at most, slow enough that no frame differs visibly from
    // the last. This is the only thing that changes overall brightness, and it cannot flash.
    // It only ever dims from full strength. A canvas silently ignores an opacity above 1 and keeps
    // whatever opacity it had before, which would wash out a random part of the picture for a frame.
    var shimmer = still ? 1 : 1 - 0.03 * (0.5 + 0.5 * Math.sin(t * 5.1)) - 0.012 * (0.5 + 0.5 * Math.sin(t * 12.7));
    var ease = boot * boot * (3 - 2 * boot);
    var body = Math.min(1, boot * 2.2) * shimmer;          // overall strength of the light
    var scanY = BASE_Y - 4 - ease * (BASE_Y + 10);         // everything below this line has been "printed"

    ctx.save();
    ctx.lineCap = "round"; ctx.lineJoin = "round";

    // While booting, only the part the scan line has already passed exists.
    ctx.save();
    if (boot < 1) { ctx.beginPath(); ctx.rect(0, scanY, 240, 300 - scanY); ctx.clip(); }

    // 1. a halo of coloured light with a little dark glass at its heart. The glass is what lets
    //    the bright lines read on a white page; the halo is what makes it look lit, not printed.
    g = ctx.createRadialGradient(CX, CY, 4, CX, CY, 104);
    g.addColorStop(0, "rgba(52,36,128," + (0.30 + 0.05 * e) + ")");
    g.addColorStop(0.42, "rgba(84,70,200,.20)");
    g.addColorStop(0.75, "rgba(70,170,255,.09)");
    g.addColorStop(1, "rgba(70,170,255,0)");
    ctx.globalAlpha = body;
    ctx.fillStyle = g; ctx.fillRect(CX - 104, CY - 104, 208, 208);

    // 2. the beam
    drawBeam(ctx, body, e);

    // 3. the tesseract. The camera sways a little on its own so the shape has depth, and leans
    //    a little toward the viewer's pointer for parallax. It never swings far (about 34 degrees
    //    at the very most): seen nearly straight on is how the cube inside the cube is easiest
    //    to recognise, and it keeps the cage in step with the projector, which does not tilt.
    var yaw = (still ? 0.30 : 0.40 * Math.sin(t * 0.19)) + tiltX * 0.2;
    var pitch = 0.30 + (still ? 0 : 0.05 * Math.sin(t * 0.13)) + tiltY * 0.12;
    placeTesseract(t, yaw, pitch);

    // faces first, as the faintest panes of coloured glass
    if (w2 > 0) {
      for (k = 0; k < 24; k++) {
        f = FACES[FORD[k]];
        // which colour a pane shows depends on where it sits in w and on which pane it is, and
        // it changes only as the shape turns, never on a timer
        w = (PW[f[0]] + PW[f[1]] + PW[f[2]] + PW[f[3]]) * 0.25;
        ctx.globalAlpha = body * 0.07 * w2;
        ctx.fillStyle = FOIL[(Math.floor((w * 0.5 + 0.5) * 5.999) + FORD[k]) % 6];
        ctx.beginPath(); ctx.moveTo(PX[f[0]], PY[f[0]]); ctx.lineTo(PX[f[1]], PY[f[1]]);
        ctx.lineTo(PX[f[2]], PY[f[2]]); ctx.lineTo(PX[f[3]], PY[f[3]]); ctx.closePath(); ctx.fill();
      }
    }

    var sproutDone = false;
    for (k = 0; k < 32; k++) {
      ed = EDGES[EORD[k]]; a = ed[0]; b = ed[1];
      z = EZ[EORD[k]] * 0.5;
      // the seedling lives at the centre, so it goes in once the far half of the cage is down
      if (!sproutDone && z > 0) { drawSprout(ctx, t, oo, body); sproutDone = true; ctx.lineCap = "round"; }
      depth = (PS[a] + PS[b]) * 0.5;                    // bigger means nearer, in 3D and in 4D
      depth = depth < 0.6 ? 0.6 : (depth > 2.2 ? 2.2 : depth);
      w = (PW[a] + PW[b]) * 0.5;
      col = hue(w);
      var near = 0.45 + 0.55 * Math.min(1, (depth - 0.6) / 1.1);
      ctx.beginPath(); ctx.moveTo(PX[a], PY[a]); ctx.lineTo(PX[b], PY[b]);
      if (w1 > 0) {                                      // soft outer glow
        ctx.globalAlpha = body * 0.20 * near * w1; ctx.strokeStyle = col; ctx.lineWidth = 5.5 * depth; ctx.stroke();
      }
      // a dark companion under every line: the reason it survives a white background
      ctx.globalAlpha = body * 0.42 * near; ctx.strokeStyle = "#241a5e"; ctx.lineWidth = 2.6 * depth; ctx.stroke();
      ctx.globalAlpha = body * (0.55 + 0.45 * near); ctx.strokeStyle = col; ctx.lineWidth = 1.7 * depth; ctx.stroke();
      if (w1 > 0) {                                      // the lit core
        ctx.globalAlpha = body * (0.35 + 0.35 * near + 0.2 * e) * w1; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.55 * depth; ctx.stroke();
      }
    }
    if (!sproutDone) drawSprout(ctx, t, oo, body);

    // When someone comes close, light starts running along the wires. Each bead fades in at one
    // corner and out at the next, and the whole effect scales with the excitement, so it arrives
    // and leaves as gently as the excitement does.
    if (e > 0.02 && w1 > 0 && !still) {
      ctx.fillStyle = "#ffffff";
      for (k = 0; k < 32; k++) {
        ed = EDGES[k]; a = ed[0]; b = ed[1];
        f = (t * 0.45 + k * 0.618) % 1;
        depth = PS[a] + (PS[b] - PS[a]) * f;
        depth = depth < 0.6 ? 0.6 : (depth > 2.2 ? 2.2 : depth);
        ctx.globalAlpha = body * e * 0.9 * w1 * Math.sin(Math.PI * f);
        ctx.beginPath(); ctx.arc(PX[a] + (PX[b] - PX[a]) * f, PY[a] + (PY[b] - PY[a]) * f, 1.25 * depth, 0, TAU); ctx.fill();
      }
    }

    // corners as little nodes of light
    for (i = 0; i < 16; i++) {
      depth = PS[i] < 0.6 ? 0.6 : (PS[i] > 2.2 ? 2.2 : PS[i]);
      ctx.globalAlpha = body * 0.9;
      ctx.fillStyle = hue(PW[i]);
      ctx.beginPath(); ctx.arc(PX[i], PY[i], 2.3 * depth, 0, TAU); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(PX[i], PY[i], 1.0 * depth, 0, TAU); ctx.fill();
    }

    // 4. motes riding the beam
    setCam(yaw, pitch);
    drawMotes(ctx, t, oo, body);
    drawStars(ctx, t, oo, body);

    // 5. scan lines: thin gaps cut out of everything so far, so the page shows through them.
    //    They crawl upward slowly. Cutting (not painting) is what keeps it a hologram and not a
    //    picture with stripes on it.
    if (w1 > 0) {
      var gap = 3, off = still ? 0 : (t * 9) % gap;
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 0.20 * w1;
      ctx.fillStyle = "#000";
      for (var y = 20 - off; y < BASE_Y - 8; y += gap) ctx.fillRect(14, y, 212, 0.9);
      // 6. a soft band of extra light sweeping up through it, and a slanted sheen like foil
      ctx.globalCompositeOperation = "source-atop";
      if (!still) {
        // it fades in as it leaves the lens and out as it reaches the top, so it never pops
        var ph = (t * 0.13) % 1, sy = BASE_Y - 10 - ph * (BASE_Y - 20);
        g = ctx.createLinearGradient(0, sy - 16, 0, sy + 16);
        g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(210,250,255," + (0.30 + 0.15 * e) + ")"); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = body * w1 * Math.sin(Math.PI * ph); ctx.fillStyle = g; ctx.fillRect(0, sy - 16, 240, 32);
      }
      if (w2 > 0) {
        var sx = still ? 120 : -80 + ((t * 26) % 400);     // off the box at both ends of its run
        g = ctx.createLinearGradient(sx - 40, 0, sx + 40, 60);
        g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.45, "rgba(255,214,246," + (0.16 + 0.12 * e) + ")");
        g.addColorStop(0.55, "rgba(190,255,250," + (0.16 + 0.12 * e) + ")"); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = body * w2; ctx.fillStyle = g; ctx.fillRect(0, 0, 240, BASE_Y - 6);
      }
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();          // end of the boot clip

    // 7. the projector itself, in front of everything and never striped
    drawProjector(ctx, t, oo, Math.min(1, boot * 6));

    // 8. while printing, the bright line doing the printing
    if (boot < 1) {
      var half = 14 + (BASE_Y - scanY) * 0.27;
      if (half > 92) half = 92;
      g = ctx.createLinearGradient(CX - half, 0, CX + half, 0);
      g.addColorStop(0, "rgba(120,240,255,0)"); g.addColorStop(0.5, "rgba(235,255,255,.95)"); g.addColorStop(1, "rgba(120,240,255,0)");
      ctx.globalAlpha = Math.min(1, boot * 8) * Math.min(1, (1 - boot) * 5);
      ctx.fillStyle = g; ctx.fillRect(CX - half, scanY - 1.2, half * 2, 2.4);
      ctx.globalAlpha *= 0.35; ctx.fillRect(CX - half, scanY - 4, half * 2, 8);
    }
    ctx.restore();
  }

  var Art = {
    draw: draw,
    // For audit_holo.html. corners() runs the very code the drawing uses and hands back where it
    // put each corner, so the audit can check the picture itself against its own 4D arithmetic.
    _test: {
      VERTS: VERTS, EDGES: EDGES, FACES: FACES, rot4: rot4,
      D4: D4, D3: D3, K: K, CX: CX, CY: CY, turnXW: turnXW, turnYW: turnYW,
      corners: function (t, yaw, pitch) {
        placeTesseract(t, yaw, pitch);
        var out = [], i;
        for (i = 0; i < 16; i++) out.push({ x: PX[i], y: PY[i], z: PZ[i], s: PS[i], w: PW[i] });
        return out;
      }
    }
  };

  // ==================== 2. Floating it around the screen ====================
  //
  // The art above only knows how to paint one frame into a 240 by 300 box. Everything from here
  // down decides where that box is, when it is painted, and when it should keep quiet.

  var KEY = "bs_holo";              // "0" = switched off, "1" = switched on, missing = never chosen
  var SHY_ON_TOUCH = true;          // used by finger, fade right down over anything that can be pressed (see shyLook)
  var W = 240, H = 300;             // the art's own drawing space
  var doc = document;

  var layer = null, canvas = null, ctx = null, btn = null;
  var mqMotion = null, mqForced = null, mqContrast = null;
  var downs = {};                   // which fingers, pens and mouse buttons are down right now

  var S = {
    on: false,                      // what the family chose
    choice: null,                   // the same choice kept in memory, for a browser that refuses storage
    mounted: false,
    reduce: false,                  // the device asked for reduced motion: a still picture, if any
    plain: false,                   // reduced motion, forced colours or more contrast: off until invited
    dead: false,                    // its stylesheet is not here, so it stays away for this visit
    broken: false,                  // drawing failed: off until someone presses the switch again
    boot: 0, bootDir: 1,            // 0 = not there, 1 = fully materialised
    clock: 0, last: 0,              // art time (only runs while visible), previous frame's timestamp
    raf: 0, timer: 0, waited: 0,    // the frame asked for, the wait before asking, how long that wait was
    mark: 0, t0: 0, cost: -1,       // the timer that times a frame, when the frame began, what it cost (-1 = not known)
    cw: W, ch: H,                   // size on screen, in CSS pixels
    vw: 0, vh: 0,
    bx0: 0, by0: 0, bx1: 0, by1: 0, // where its top left corner is allowed to drift
    x: 0, y: 0, placed: false,      // where the drift has it now
    ox: 0, oy: 0, vx: 0, vy: 0,     // the dodge: an offset held on a spring, and its speed
    sx: 0, sy: 0,                   // where it actually is on screen (drift + dodge, kept in view)
    fx: 0, fy: 0,                   // the part of that which is less than one screen pixel (see place)
    px: 0, py: 0, hasPointer: false,
    movedAt: -1e9, shovedAt: -1e9,  // when the mouse last really moved, when a finger last shoved it
    tiltX: 0, tiltY: 0, energy: 0,
    // the reasons to fade right down, and the one flag that sums them up
    typing: false, holding: false, stroke: false, video: false, ghost: false, shy: false, dim: false,
    touch: false,                   // it is being used by finger: paler, and shy of anything that can be pressed
    shyAt: -1e9,                    // when its middle was last over something that can be pressed
    ink: false,                     // the writing pen is on (the stylesheet does that fade by itself)
    covered: false,                 // something else has the whole screen, such as a video
    down: 0, holdTimer: 0, releaseTimer: 0, ghostTimer: 0, watch: 0,
    // keeping up: the quality asked for, the quality showing (it slides), half speed, and the tallies
    quality: 2, shown: 2, slow: false, busy: 0, late: 0, spend: 0, rest: 0, good: 0,
    climbAfter: 6, climbedAt: -1e9, frames: 0,
    hold: null                      // audit_holo.html sets this to {x, y} to pin it somewhere
  };
  var opts = { tiltX: 0, tiltY: 0, energy: 0, quality: 2, still: false, boot: 1 };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function readPref() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function writePref(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function pref() { var p = readPref(); return p === null ? S.choice : p; }

  // Should it be showing? Never chosen means yes, unless the device asked for less motion, forced
  // colours or more contrast. Then it waits to be invited.
  function wantOn(p, plain) { return p === "1" || (p !== "0" && !plain); }

  // ---------- where it drifts ----------
  // Two slow sine waves of different lengths, so it is about an hour and a half before it traces
  // the same path again. The sideways one is bent so the hologram lingers near the edges of the
  // screen and crosses the middle, where the lesson text is, without loitering. A small bob on
  // top is what makes it read as hovering.
  function driftAt(t, out) {
    var a = Math.sin(t * (TAU / 97) + 0.6);
    var b = Math.sin(t * (TAU / 61) - 0.7);
    a = Math.sin(a * Math.PI / 2);
    var u = 0.5 + 0.5 * a, v = 0.5 + 0.5 * b;
    out.x = S.bx0 + (S.bx1 - S.bx0) * u + 5 * Math.sin(t * 0.37 + 1.0);
    out.y = S.by0 + (S.by1 - S.by0) * v + 7 * Math.sin(t * 1.15);
    return out;
  }
  var target = { x: 0, y: 0 };

  // ---------- size and bounds ----------
  // Returns true when the canvas had to be resized. Resizing wipes a canvas, so whoever called
  // must paint again before the browser shows the next frame.
  function measure() {
    var de = doc.documentElement, wiped = false;
    S.vw = de.clientWidth || window.innerWidth;
    S.vh = window.innerHeight || de.clientHeight;
    // The purple bar is sticky, so its height is room the hologram does not have. On a phone the
    // menu wraps and the bar gets tall; on a phone held sideways it can be most of the screen.
    var barH = 0, bar = doc.querySelector(".topbar");
    if (bar && bar.getBoundingClientRect) barH = bar.getBoundingClientRect().height;
    var s = clamp(Math.min(S.vw, S.vh) * 0.27, 96, 224);
    // never taller than the room under the bar, down to a size where it is still recognisable
    s = Math.min(s, Math.max(72, (S.vh - Math.min(barH, S.vh * 0.6) - 16) * W / H));
    S.cw = Math.round(s);
    S.ch = Math.round(s * H / W);
    if (canvas) {
      // Past 2 the extra pixels cost a lot on a big picture. A phone's small one can afford 3,
      // and without them its fine lines are soft.
      var dpr = Math.min(window.devicePixelRatio || 1, S.cw <= 128 ? 3 : 2);
      var pw = Math.round(S.cw * dpr), ph = Math.round(S.ch * dpr);
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; wiped = true; }
      canvas.style.width = S.cw + "px";
      canvas.style.height = S.ch + "px";
    }
    // Stay below the bar, but never let it claim more than 40% of the screen.
    var top = clamp(barH + 6, 8, S.vh * 0.4);
    S.bx0 = 8;
    S.bx1 = Math.max(S.bx0, S.vw - S.cw - 8);
    S.by0 = top;
    S.by1 = Math.max(S.by0, S.vh - S.ch - 8);
    return wiped;
  }

  // The still version sits in the bottom left corner, just above its own switch. On a screen too
  // short for that (a phone held sideways, where the purple bar takes half of it) it sits beside
  // the switch instead, so the two never cover each other.
  function parkedSpot(out) {
    var y = S.vh - S.ch - 140, x = 10, top = Math.min(S.by0, S.vh - S.ch - 4), r;
    if (btn && btn.getBoundingClientRect) {
      // The switch grows a little under a pointer. Ask where it sits, not how big it is drawn.
      r = btn.getBoundingClientRect();
      y = Math.min(y, r.top + (r.height - btn.offsetHeight) / 2 - S.ch - 8);
      if (y < top) { x = r.left + (r.width + btn.offsetWidth) / 2 + 10; y = S.vh - S.ch - 8; }
    }
    // whole pixels: this one frame is all a reduced motion visitor gets, so it must not be blurred
    out.x = Math.round(Math.min(x, Math.max(4, S.vw - S.cw - 4)));
    out.y = Math.round(Math.max(top, y));
    return out;
  }

  // ---------- painting ----------
  function paint() {
    if (!ctx || S.broken) return;
    var k = canvas.width / W;
    opts.tiltX = S.tiltX; opts.tiltY = S.tiltY; opts.energy = S.energy;
    opts.quality = S.shown; opts.still = S.reduce; opts.boot = S.boot;
    try {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // the leftover from place() is in page pixels; the canvas may hold two or three for each
      var per = canvas.width / S.cw;
      ctx.setTransform(k, 0, 0, k, S.fx * per, S.fy * per);
      Art.draw(ctx, S.clock, opts);
    } catch (e) {
      fail();
    }
  }
  // Decoration must never be the reason a lesson page stops working. If it cannot draw, take it
  // off the page and show the switch as off, which is the truth. Pressing the switch tries again.
  function fail() {
    S.broken = true;
    S.on = false;
    unmount();
    paintButton();
  }
  // The canvas is only ever moved by whole screen pixels. What is left over, less than a pixel,
  // is given to the drawing as a small shift instead. A canvas parked between pixels is blurred
  // by the browser as it is put on screen; lines drawn between pixels are simply drawn there.
  // The art keeps a clear margin of several pixels, so the shift cannot push anything off the edge.
  function place() {
    if (!canvas) return;
    var r = window.devicePixelRatio || 1;
    var x = Math.floor(S.sx * r + 1e-6) / r, y = Math.floor(S.sy * r + 1e-6) / r;
    S.fx = S.sx - x; S.fy = S.sy - y;
    canvas.style.transform = "translate3d(" + x.toFixed(4) + "px," + y.toFixed(4) + "px,0)";
  }

  // ---------- one step of time ----------
  function step(dt) {
    S.clock += dt;

    // materialise, or fade back into the projector when switched off
    if (S.bootDir > 0) S.boot = Math.min(1, S.boot + dt / 1.6);
    else S.boot = Math.max(0, S.boot - dt / 0.5);

    // a change of quality slides over about a second, so it is a fade and never a jump
    if (S.shown < S.quality) S.shown = Math.min(S.quality, S.shown + dt);
    else if (S.shown > S.quality) S.shown = Math.max(S.quality, S.shown - dt);

    // the drift, eased so that a resize or a phone's address bar sliding away cannot make it jump
    if (S.hold) { target.x = S.hold.x; target.y = S.hold.y; }      // audits pin it in place
    else driftAt(S.clock, target);
    if (!S.placed) { S.x = target.x; S.y = target.y; S.placed = true; }
    var ease = 1 - Math.exp(-dt * 5);
    var prevX = S.x;
    S.x += (target.x - S.x) * ease;
    S.y += (target.y - S.y) * ease;

    // the dodge: a mouse that comes close pushes it away, and a spring brings it home again
    var cx = S.x + S.ox + S.cw / 2, cy = S.y + S.oy + S.ch * 0.45;
    var ax = -14 * S.ox - 7.5 * S.vx, ay = -14 * S.oy - 7.5 * S.vy;
    var near = 0;
    if (S.hasPointer) {
      var dx = cx - S.px, dy = cy - S.py;
      var d = Math.sqrt(dx * dx + dy * dy), R = S.ch * 0.8;
      if (d < R) {
        near = 1 - d / R;
        if (d < 1) { dx = 0; dy = -1; d = 1; }
        ax += dx / d * 2600 * near * near;
        ay += dy / d * 2600 * near * near;
      }
    }
    S.vx += ax * dt; S.vy += ay * dt;
    S.ox += S.vx * dt; S.oy += S.vy * dt;

    // keep the whole thing on screen, and do not let the spring wind up against the edge
    var nx = clamp(S.x + S.ox, 4, Math.max(4, S.vw - S.cw - 4));
    var ny = clamp(S.y + S.oy, 4, Math.max(4, S.vh - S.ch - 4));
    if (nx !== S.x + S.ox) { S.ox = nx - S.x; S.vx = 0; }
    if (ny !== S.y + S.oy) { S.oy = ny - S.y; S.vy = 0; }
    S.sx = nx; S.sy = ny;

    // excitement follows the mouse in and out gently, so there is never a sudden change in brightness
    var want = Math.max(near, 0);
    S.energy += (want - S.energy) * (1 - Math.exp(-dt * (want > S.energy ? 3 : 1.2)));

    // lean toward the mouse if there is one, otherwise bank gently into the direction of travel
    var tx, ty;
    if (S.hasPointer) {
      tx = clamp((S.px - cx) / (S.vw * 0.45), -1, 1);
      ty = clamp((S.py - cy) / (S.vh * 0.45), -1, 1);
    } else {
      tx = clamp((S.x - prevX) / Math.max(dt, 0.001) / 60, -1, 1) * 0.6;
      ty = 0.15 * Math.sin(S.clock * 0.5);
    }
    var lean = 1 - Math.exp(-dt * 3);
    S.tiltX += (tx - S.tiltX) * lean;
    S.tiltY += (ty - S.tiltY) * lean;
  }

  // ---------- is this device keeping up? ----------
  // Two things are measured. Neither depends on how often the screen refreshes, so a screen on a
  // 30, 40 or 144 a second beat is never mistaken for a slow device.
  //
  // 1. What a frame costs. A timer with no delay is set at the end of every frame. The browser
  //    runs it as soon as it has finished its own work for that frame (styles, layout, painting),
  //    so the gap is how long the page was kept busy. `busy` is a slow running average of that
  //    cost as a share of the time between frames. On a page with a lot going on, most of it is
  //    the browser's work for everything else that is animating, which each frame of this sets
  //    off; a plainer picture does not make that part cheaper, and painting less often does.
  // 2. Frames that come at less than half the pace asked for (`late`). That catches a device
  //    whose graphics are the bottleneck, where the page itself is not being kept busy.
  //
  // When it takes more than two fifths of the page's time it asks for less, one step at a time:
  // first it paints half as often, which halves everything, then a plainer picture, then the
  // plainest. Climbing back is the same steps in reverse, and only when the sums say there is
  // room, because going back to the full pace doubles its share. If a climb has to be undone
  // straight away, the wait before the next try grows. After every change, and when it first
  // appears, it rests for a couple of seconds before judging again: the page is still settling,
  // and without the rest one slow spell would knock it down three steps in a row.
  function settle() { S.busy = 0.32; S.late = 0.25; S.good = 0; S.rest = 2.5; }
  function judge(ms, now) {
    var wait = S.waited, cost = S.cost;
    S.waited = 0; S.cost = -1;
    if (!wait) return;                            // the first frame after a pause has no pace to be judged against
    if (cost >= 0) S.spend += ((cost > 50 ? 50 : cost) - S.spend) * 0.1;
    if (S.rest > 0) { S.rest -= ms / 1000; return; }
    if (cost >= 0) {
      // against the calm pace at least, so a burst of quick frames is not counted as twice the load
      var share = cost / (ms > 32 ? ms : 32);
      S.busy += ((share > 1 ? 1 : share) - S.busy) * 0.03;    // one long hitch on its own must not decide anything
    }
    var limit = 2 * wait + 18;
    S.late += ((ms > (limit > 70 ? limit : 70) ? 1 : 0) - S.late) * 0.04;
    if (S.busy > 0.4 || S.late > 0.5) {
      if (S.slow && S.quality === 0) { S.good = 0; return; }  // already as little as it can ask for
      if (now - S.climbedAt < 20000) S.climbAfter = Math.min(300, S.climbAfter * 2.5);
      if (!S.slow) S.slow = true; else S.quality--;
      settle();
    } else if (S.busy < 0.25 && S.late < 0.2) {
      S.good += ms / 1000;
      if (S.good > S.climbAfter && (S.slow || S.quality < 2)) {
        // a finer picture costs somewhat more, the full pace costs double: is there room for it?
        if ((S.quality < 2 ? S.busy * 1.4 : S.busy * 2) < 0.3) {
          if (S.quality < 2) S.quality++; else S.slow = false;
          S.climbedAt = now;
          settle();
        }
      }
    } else {
      S.good = 0;
    }
  }

  // ---------- the loop ----------
  // It does not paint on every refresh of the screen. Asking the browser for a frame every time
  // makes it redo the layout work for everything else that is animating on the page, sixty or a
  // hundred and twenty times a second, for a shape that turns slowly. So every frame waits on a
  // timer first: about 30 frames a second when calm, and about 15 while it is faded right down or
  // the device is slow. Only while it is materialising, or stepping aside from a mouse that is
  // really moving, is the wait short enough to catch each refresh of a 60 a second screen, and
  // only on a device where a frame has been cheap so far. A mouse that is merely resting nearby
  // is not a reason to paint faster.
  function lively() {
    if (S.boot < 1) return true;
    var t = performance.now();
    return (t - S.movedAt < 400 || t - S.shovedAt < 900) && Math.abs(S.vx) + Math.abs(S.vy) > 12;
  }
  function ask() {
    S.timer = 0;
    if (S.mounted && !S.raf && !doc.hidden && !S.covered) S.raf = requestAnimationFrame(frame);
  }
  function marked() { S.mark = 0; S.cost = performance.now() - S.t0; }
  function next() {
    if (!S.mounted || S.raf || S.timer) return;
    var wait = 26;
    if (S.slow || S.dim || S.ink) wait = 58;
    else if (S.quality === 2 && S.spend < 5.5 && lively()) wait = 12;
    S.waited = wait;
    // count the wait from when this frame began, so a slow paint does not stretch the pace
    var spent = performance.now() - S.last;
    S.timer = setTimeout(ask, Math.max(4, wait - (spent > 0 ? spent : 0)));
  }
  function frame(now) {
    S.raf = 0;
    if (!S.mounted) return;
    var t = performance.now();
    // The timer that times the last frame has not even run yet: the page has been busy ever since.
    if (S.mark) { clearTimeout(S.mark); S.mark = 0; S.cost = t - S.t0; }
    S.t0 = t;
    var ms = now - S.last;
    S.last = now;
    if (!(ms > 0)) ms = 16;
    judge(ms, now);
    S.frames++;
    var dt = ms > 100 ? 0.1 : ms / 1000;         // coming back from a long pause must not teleport it
    // The purple bar changes height when someone logs in, and the pixel ratio changes with zoom.
    // Neither sends a resize, so look again every few seconds. Every frame paints, so a canvas
    // wiped by a change of size here is painted again before anyone can see it empty.
    if (S.frames % 150 === 149) measure();
    if (dt > 0.045) { step(dt / 2); step(dt / 2); }      // two half steps keep the spring steady
    else step(dt);
    if (S.boot <= 0 && S.bootDir < 0) { unmount(); return; }
    if (S.touch && S.frames % 8 === 0) shyLook(t);
    place();
    paint();
    S.mark = setTimeout(marked, 0);
    next();
  }
  function running() { return !!(S.raf || S.timer); }
  function run() {
    if (!S.mounted || S.reduce || running() || doc.hidden || S.covered) return;
    S.last = performance.now();
    S.waited = 0; S.cost = -1;
    S.raf = requestAnimationFrame(frame);
  }
  function halt() {
    if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
    if (S.timer) { clearTimeout(S.timer); S.timer = 0; }
    if (S.mark) { clearTimeout(S.mark); S.mark = 0; }
    S.cost = -1;
  }

  // The reduced motion version: one clean frame, parked, never animated. Time zero is the
  // textbook pose, the small cube square in the middle of the big one.
  function paintStill() {
    S.boot = 1; S.bootDir = 1; S.clock = 0; S.tiltX = -0.25; S.tiltY = 0.1; S.energy = 0;
    S.shown = S.quality = 2;
    parkedSpot(target);
    S.sx = target.x; S.sy = target.y;
    place();
    paint();
  }

  // ---------- staying out of the way ----------
  function paintDim() {
    S.dim = !!(S.typing || S.holding || S.video || S.ghost || S.shy);
    if (layer) {
      layer.classList.toggle("holo-dim", S.dim);
      layer.classList.toggle("holo-touch", S.touch);       // the stylesheet makes it paler for fingers
    }
  }
  function isTextField(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName;
    if (tag === "TEXTAREA" || tag === "SELECT") return true;
    if (tag === "INPUT") return !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/i.test(el.type || "");
    return !!el.isContentEditable;
  }
  // Somewhere a child draws or drags: any canvas, and anything that has told the browser to leave
  // touches alone (the writing pad and the pen layer do).
  function isSurface(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName === "CANVAS") return true;
    try { return window.getComputedStyle(el).touchAction === "none"; } catch (e) { return false; }
  }
  // On a touch screen there is no pointer to step aside from, and a floating toy invites a poke.
  // The layer never takes a tap, so a poke lands on whatever is underneath: a quiz answer, a
  // lesson tile, "Log Out". So while it is being used by finger it is shy. Whenever its middle
  // is over something that can be pressed it fades right down by itself, and stays down for a
  // couple of seconds after, so there is never something bright to poke at on top of a button,
  // and the button can be read. Over plain words and pictures it shows as usual.
  var PRESS = "a[href],button,input,select,textarea,label,summary,[role=button],[role=link],[onclick]";
  var PROBE = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]];   // its middle, and a little way out each side
  function pressable(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest && el.closest(PRESS)) return true;
    try { return window.getComputedStyle(el).cursor === "pointer"; } catch (e) { return false; }
  }
  function shyLook(now) {
    var over = false, x, y, r, i;
    if (SHY_ON_TOUCH && S.touch && doc.elementFromPoint) {
      x = S.sx + S.cw / 2; y = S.sy + S.ch * 0.45; r = S.cw * 0.24;
      for (i = 0; i < 5 && !over; i++) over = pressable(doc.elementFromPoint(x + r * PROBE[i][0], y + r * PROBE[i][1]));
    }
    if (over) S.shyAt = now;
    var shy = S.touch && now - S.shyAt < 2500;
    if (shy !== S.shy) { S.shy = shy; paintDim(); }
  }
  function videoPlaying() {
    var v = doc.getElementsByTagName("video"), i;      // only ever holds videos that are on the page
    for (i = 0; i < v.length; i++) if (!v[i].paused && !v[i].ended) return true;
    return false;
  }
  // Once a second, look at the page itself and not at what the events said. Events get lost: the
  // app redraws a screen and the text box that had focus is simply gone, with no "blur" in most
  // browsers; a video is removed while playing and never says "pause". A timer, not the animation
  // loop, so the parked still picture is kept honest too.
  function look() {
    if (S.typing && !isTextField(doc.activeElement)) S.typing = false;
    S.video = videoPlaying();
    S.ink = !!(doc.body && doc.body.classList.contains("inkon"));
    shyLook(performance.now());
    paintDim();
  }
  function tidy() { if (S.mounted && !doc.hidden) look(); }
  function onFocusIn(e) { S.typing = isTextField(e.target); paintDim(); }
  function onFocusOut() { S.typing = false; paintDim(); }
  function onMove(e) {
    var id = e.pointerId || 0;
    // A press whose start was missed or forgotten (see dropPointers) counts again as soon as it
    // moves, so a long stroke is never left without its fade; and a mouse that comes back with no
    // button down has let go, whatever happened to the release.
    if (e.buttons & 1) { if (!downs[id]) press(id, e.pointerType, isSurface(e.target)); }
    else if (downs[id] && e.pointerType === "mouse") onUp(e);
    if (e.pointerType === "touch") return;      // a finger does not hover, so it has no "near"
    if (e.pointerType === "mouse" && S.touch) { S.touch = false; S.shy = false; paintDim(); }
    if (e.clientX !== S.px || e.clientY !== S.py) S.movedAt = performance.now();
    S.px = e.clientX; S.py = e.clientY; S.hasPointer = true;
  }
  function onLeave(e) { if (!e.relatedTarget) S.hasPointer = false; }

  // Pressing and holding means drawing, tracing or dragging, so fade right down until it stops.
  // Every pointer that is down is counted, so a second finger lifting cannot end the fade while
  // the first is still drawing.
  function release() {
    clearTimeout(S.holdTimer); S.holdTimer = 0;
    if (!S.holding) return;
    clearTimeout(S.releaseTimer);
    // Handwriting is many short strokes. Stay faded for a couple of seconds after each one, so a
    // word being written is one quiet spell and not a fade down and up on every letter.
    S.releaseTimer = setTimeout(function () {
      S.releaseTimer = 0; S.holding = false; S.stroke = false; paintDim();
    }, S.stroke ? 2000 : 500);
  }
  // A press whose release never reaches the page must not leave it faded for good. When the
  // window loses focus or the tab is hidden, forget them all. A context menu only swallows the
  // release of the mouse press that opened it, so forget just the mouse: a finger or a pen that
  // is still drawing stays counted.
  function dropPointers(kind) {
    var id;
    for (id in downs) if (!kind || downs[id] === kind) { delete downs[id]; S.down--; }
    if (S.down <= 0) { S.down = 0; release(); }
  }
  function onMenu() { dropPointers("mouse"); }
  function press(id, kind, surface) {
    if (!downs[id]) { downs[id] = kind || "mouse"; S.down++; }
    clearTimeout(S.releaseTimer); S.releaseTimer = 0;
    if (surface) {
      clearTimeout(S.holdTimer); S.holdTimer = 0;
      S.stroke = true; S.holding = true; paintDim();          // drawing: no need to wait and see
    } else if (!S.holding && !S.holdTimer) {
      S.holdTimer = setTimeout(function () {
        S.holdTimer = 0;
        if (S.down > 0) { S.holding = true; paintDim(); }
      }, 260);
    }
  }
  function onDown(e) {
    if (e.pointerType === "mouse" && e.button) return;       // only the main button draws or drags
    var surface = isSurface(e.target);
    if (e.pointerType === "touch") {
      S.hasPointer = false;                                   // wherever the mouse was left no longer matters
      if (!S.touch) { S.touch = true; paintDim(); }
    }
    if (e.pointerType === "touch" && !surface) {
      var dx = S.sx + S.cw / 2 - e.clientX, dy = S.sy + S.ch * 0.45 - e.clientY;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < S.ch * 0.6) {
        // A finger cannot be dodged in advance. So a tap right on it gives it a friendly shove,
        // and fades it right down for a few seconds so whatever is under it can be read.
        if (!S.reduce) {
          if (d < 1) { dx = 0; dy = -1; d = 1; }
          S.vx += dx / d * 520; S.vy += dy / d * 520;
          S.shovedAt = performance.now();
        }
        S.ghost = true;
        clearTimeout(S.ghostTimer);
        S.ghostTimer = setTimeout(function () { S.ghostTimer = 0; S.ghost = false; paintDim(); }, 7000);
        paintDim();
      }
    }
    press(e.pointerId || 0, e.pointerType, surface);
  }
  function onUp(e) {
    var id = e.pointerId || 0;
    if (e.pointerType === "pen") S.hasPointer = false;        // a lifted pen is not a mouse resting there
    if (!downs[id]) return;
    delete downs[id];
    S.down--;
    if (S.down <= 0) { S.down = 0; release(); }
  }
  function onBlur() { S.hasPointer = false; dropPointers(""); }
  function onPlay(e) { if (e.target && e.target.tagName === "VIDEO") { S.video = true; paintDim(); } }
  function onPause(e) { if (e.target && e.target.tagName === "VIDEO") { S.video = videoPlaying(); paintDim(); } }
  function onResize() {
    placeButton();
    if (!S.mounted) return;
    var wiped = measure();
    if (S.reduce) paintStill();
    else if (wiped) paint();        // a resized canvas is empty, and an empty frame would be a blink
  }
  function onVisibility() {
    if (doc.hidden) { halt(); dropPointers(""); }
    else { look(); run(); }
  }
  // A lesson video taken full screen covers everything, the hologram included. Painting a picture
  // nobody can see is wasted work on top of the video's own.
  function coverCheck() {
    var el = doc.fullscreenElement || doc.webkitFullscreenElement || null;
    S.covered = !!(el && layer && !el.contains(layer));
  }
  function onFullscreen() {
    coverCheck();
    if (S.covered) halt(); else run();
  }

  var wired = false;
  function wire(add) {
    if (add === wired) return;
    wired = add;
    var f = add ? "addEventListener" : "removeEventListener";
    var passive = { passive: true }, capture = true;
    window[f]("pointermove", onMove, passive);
    window[f]("pointerdown", onDown, passive);
    window[f]("pointerup", onUp, passive);
    window[f]("pointercancel", onUp, passive);
    window[f]("contextmenu", onMenu, passive);
    window[f]("blur", onBlur);
    doc.documentElement[f]("mouseleave", onLeave);
    doc[f]("focusin", onFocusIn);
    doc[f]("focusout", onFocusOut);
    doc[f]("visibilitychange", onVisibility);
    doc[f]("fullscreenchange", onFullscreen);
    doc[f]("webkitfullscreenchange", onFullscreen);
    doc[f]("play", onPlay, capture);       // media events do not bubble, so listen on the way down
    doc[f]("pause", onPause, capture);
    doc[f]("ended", onPause, capture);
  }

  // ---------- putting it on the page and taking it off ----------
  function mount() {
    if (S.mounted || S.broken || S.dead || !doc.body) return;
    layer = doc.createElement("div");
    layer.className = "holo-layer no-print";
    layer.setAttribute("aria-hidden", "true");
    canvas = doc.createElement("canvas");
    canvas.className = "holo-canvas";
    layer.appendChild(canvas);
    ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) { layer = canvas = ctx = null; fail(); return; }
    doc.body.appendChild(layer);
    S.mounted = true;
    S.placed = false;
    S.ox = S.oy = S.vx = S.vy = 0;
    S.holding = S.stroke = S.ghost = S.shy = false;
    S.shyAt = -1e9;
    downs = {}; S.down = 0;
    // every mount is a fresh start for the quality, so one bad spell does not last all day
    S.quality = S.shown = 2; S.slow = false; S.busy = 0; S.late = 0; S.spend = 0; S.rest = 2; S.good = 0;
    S.climbAfter = 6; S.climbedAt = -1e9; S.frames = 0; S.cost = -1;
    measure();
    wire(true);
    // what is already going on: a text box in use, a video that started before this arrived
    S.typing = isTextField(doc.activeElement);
    look();
    coverCheck();
    S.watch = setInterval(tidy, 1000);
    if (S.reduce) { paintStill(); return; }
    S.boot = 0; S.bootDir = 1;
    step(0);
    place();
    run();
  }
  function unmount() {
    halt();
    wire(false);
    clearTimeout(S.holdTimer); clearTimeout(S.releaseTimer); clearTimeout(S.ghostTimer);
    clearInterval(S.watch);
    S.holdTimer = S.releaseTimer = S.ghostTimer = S.watch = 0;
    if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    layer = canvas = ctx = null;
    S.mounted = false;
    S.boot = 0;
    S.dim = false;
  }

  // ---------- the switch ----------
  // A cube inside a cube. When it is off the corner struts go and one bold stroke crosses it, cut
  // out of the squares so it reads as struck through and not as one more strut.
  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" ' +
    'stroke-linejoin="round" stroke-linecap="round">' +
    '<rect x="3" y="3" width="18" height="18" rx="1.5"/><rect x="8.5" y="8.5" width="7" height="7" rx=".8"/>' +
    '<path class="ht-strut" d="M3 3l5.5 5.5M21 3l-5.5 5.5M3 21l5.5-5.5M21 21l-5.5-5.5"/>' +
    '<path class="ht-cut" d="M2.5 21.5l19-19" stroke-width="5.4"/>' +
    '<path class="ht-slash" d="M2.5 21.5l19-19" stroke-width="2.4"/></svg>';
  var baseBottom = 88;              // where the stylesheet puts the switch; read back in init()
  var STYLES = "2";                 // which edition of the stylesheet rules this script was written for

  function paintButton() {
    if (!btn) return;
    btn.setAttribute("aria-pressed", S.on ? "true" : "false");
    btn.title = S.on ? "Turn the floating hologram off" : "Turn the floating hologram on";
    btn.classList.toggle("is-on", S.on);
  }
  function makeButton() {
    if (btn || !doc.body) return;
    btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "holo-toggle no-print";
    btn.setAttribute("aria-label", "Floating hologram");
    btn.innerHTML = ICON;
    btn.addEventListener("click", function () { set(!S.on, true); });
    // First in the page, so it is the first stop for anyone using the Tab key. The way to stop
    // something that moves should not be 140 presses away. It is fixed in place, so where it sits
    // in the page changes nothing on screen.
    doc.body.insertBefore(btn, doc.body.firstChild);
  }
  // Keep the switch clear of two things that can grow into its corner: the "install the app" bar
  // on a phone, and the purple bar on a very short screen.
  function placeButton() {
    if (!btn) return;
    var vh = window.innerHeight || doc.documentElement.clientHeight, want = baseBottom, b = 12;
    var bar = doc.getElementById("installbar"), top = doc.querySelector(".topbar");
    if (bar && bar.offsetHeight) {
      try { b = parseFloat(window.getComputedStyle(bar).bottom) || 0; } catch (e) {}
      want = Math.max(want, b + bar.offsetHeight + 8);
    }
    if (top && top.getBoundingClientRect) want = Math.max(8, Math.min(want, vh - top.getBoundingClientRect().bottom - 52));
    var css = Math.round(want) === baseBottom ? "" : Math.round(want) + "px";
    if (btn.style.bottom === css) return;
    btn.style.bottom = css;
    if (S.mounted && S.reduce) paintStill();     // the parked picture sits just above the switch
  }
  // The install bar comes and goes, and on an iPhone it swaps its words for taller ones.
  var barSeen = null, barWatch = null;
  function onPageChange() {
    var bar = doc.getElementById("installbar");
    if (bar !== barSeen) {
      if (barWatch) barWatch.disconnect();
      barSeen = bar; barWatch = null;
      if (bar && window.MutationObserver) {
        barWatch = new MutationObserver(placeButton);
        barWatch.observe(bar, { childList: true, subtree: true, characterData: true });
      }
    }
    placeButton();
  }

  // Turn it on or off. `remember` is true when a person pressed the switch, so the choice sticks.
  function set(on, remember) {
    if (S.dead) return;
    on = !!on;
    if (remember) { S.choice = on ? "1" : "0"; writePref(S.choice); }
    if (on) S.broken = false;                   // being asked for by name earns another try
    S.on = on;
    paintButton();
    if (on) {
      if (S.mounted) { S.bootDir = 1; run(); }
      else mount();
    } else if (S.mounted) {
      if (S.reduce || doc.hidden || !running()) unmount();   // nothing is animating, so there is nothing to fade
      else S.bootDir = -1;                                  // let it sink back into the projector, then go
    }
  }

  // ---------- what the device asked for ----------
  function watchMedia(q) {
    var m = window.matchMedia ? window.matchMedia(q) : null;
    if (m) {
      if (m.addEventListener) m.addEventListener("change", onDevicePref);
      else if (m.addListener) m.addListener(onDevicePref);          // Safari before 14
    }
    return m;
  }
  function readDevice() {
    S.reduce = !!(mqMotion && mqMotion.matches);
    S.plain = S.reduce || !!(mqForced && mqForced.matches) || !!(mqContrast && mqContrast.matches);
  }
  // The setting changed while the page was open. Do exactly what a fresh visit would do now, in
  // both directions: a family that never chose loses it when "reduce motion" goes on and gets it
  // back when that goes off, and a family that did choose keeps their choice.
  function onDevicePref() {
    var wasReduce = S.reduce, wasPlain = S.plain;
    readDevice();
    if (S.dead || (wasReduce === S.reduce && wasPlain === S.plain)) return;
    var want = wantOn(pref(), S.plain);
    // drifting and parked are two different mounts, so swap; and go at once if it is no longer wanted
    if (S.mounted && (wasReduce !== S.reduce || !want)) unmount();
    S.on = want && !S.broken;
    paintButton();
    if (S.on && !S.mounted) mount();
  }

  function init() {
    mqMotion = watchMedia("(prefers-reduced-motion: reduce)");
    mqForced = watchMedia("(forced-colors: active)");
    mqContrast = watchMedia("(prefers-contrast: more)");
    readDevice();
    makeButton();
    if (!btn) return;
    // Everything that makes this safe lives in the stylesheet: fixed in place, never taking a
    // click. A returning visitor can be handed this script with last week's stylesheet for one
    // visit, and without those rules the layer would be a block in the page that does take
    // clicks. The switch is styled by the same file, and that file says which edition of the
    // rules it holds (--holo-css), so ask it. No styles, or older ones, no hologram.
    var styled = false;
    try {
      var cs = window.getComputedStyle(btn);
      styled = cs.position === "fixed" && String(cs.getPropertyValue("--holo-css")).replace(/\s/g, "") === STYLES;
      if (styled) baseBottom = Math.round(parseFloat(cs.bottom)) || 88;
    } catch (e) {}
    if (!styled) {
      btn.parentNode.removeChild(btn);
      btn = null;
      S.dead = true;
      return;
    }
    // A device with nothing to hover with is used by finger from the start. After that the last
    // thing that touched the screen decides: a finger makes it pale and shy, a mouse brings it back.
    try { S.touch = !!(window.matchMedia && window.matchMedia("(hover: none)").matches); } catch (e) {}
    S.on = wantOn(pref(), S.plain);
    paintButton();
    placeButton();
    window.addEventListener("resize", onResize);
    if (window.MutationObserver) new MutationObserver(onPageChange).observe(doc.body, { childList: true });
    onPageChange();
    if (!S.on) return;
    // On a first visit the welcome sprout is walking across the screen right now. Let it finish
    // its bow before a second thing starts moving.
    var wait = doc.querySelector(".ws-stage") ? 5200 : 700;
    setTimeout(function () { if (S.on && !S.mounted) mount(); }, wait);
  }

  window.Hologram = {
    on: function () { set(true, true); },
    off: function () { set(false, true); },
    toggle: function () { set(!S.on, true); },
    isOn: function () { return S.on; },
    // A small test surface, used only by audit_holo.html.
    _test: {
      art: Art,
      state: S,
      driftAt: function (t) { return driftAt(t, { x: 0, y: 0 }); },
      measure: measure,
      step: step,
      place: place,
      paint: paint,
      mount: mount,
      unmount: unmount,
      isTextField: isTextField,
      isSurface: isSurface,
      wantOn: wantOn,
      judge: judge,
      lively: lively,
      pressable: pressable,
      tidy: tidy,
      running: running,
      placeButton: placeButton,
      layer: function () { return layer; },
      canvas: function () { return canvas; },
      button: function () { return btn; }
    }
  };

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init);
  else init();
})();
