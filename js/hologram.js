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
//     while a child is typing, writing with the pen, dragging something or watching a lesson video.
//   * One small button switches it off, and the choice is remembered (localStorage "bs_holo").
//   * Anyone whose device asks for reduced motion does not get it unless they switch it on
//     themselves, and then it is a still picture parked in a corner.
//   * It never flashes. The shimmer stays within a few percent of brightness.
//   * It stops drawing when the tab is hidden, and it lowers its own quality on slow devices.
//   * It does not print.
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

  // Per-frame scratch space, made once so a frame allocates nothing.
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
  // A 4D point to the screen. First the 4D eye flattens it to 3D exactly the way an ordinary eye
  // flattens 3D to 2D: things further away along w get smaller. That is the whole trick behind the
  // small cube inside the big one. They are the same size. One is just further off in w.
  function project(v) {
    var k4 = D4 / (D4 - v[3]);
    setCam(0, 0.34);
    var o = to2d(v[0] * k4, v[1] * k4, v[2] * k4, { x: 0, y: 0, s: 1, z: 0 });
    return { x: o.x, y: o.y, s: o.s * k4 };
  }

  function placeTesseract(t, yaw, pitch) {
    // Two turns that involve w. The first goes all the way round and is the famous one: the small
    // cube slides out sideways through a wall of the big one, grows, and becomes the big one. The
    // second only rocks a little, at a speed with no common beat, so the dance never quite repeats.
    var a1 = t * 0.34, a2 = 0.30 * Math.sin(t * 0.23);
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
  function drawLeaf(ctx, L, fill, q) {
    var keep = ctx.globalAlpha, i;
    tracePoly(ctx, L.outline, true);
    ctx.globalAlpha = keep * 0.8; ctx.fillStyle = fill; ctx.fill(); ctx.globalAlpha = keep;
    ctx.lineWidth = 2.4; ctx.strokeStyle = "#0a7d54"; ctx.stroke();        // a dark rim, for white pages
    ctx.lineWidth = 0.9; ctx.strokeStyle = "#dcfff0"; ctx.stroke();        // and a lit one inside it
    if (q > 0) {
      ctx.globalAlpha = keep * 0.85; ctx.lineWidth = 0.9; ctx.strokeStyle = "#eafff5";
      for (i = 0; i < L.veins.length; i++) { tracePoly(ctx, L.veins[i], false); ctx.stroke(); }
      ctx.globalAlpha = keep;
    }
  }
  function drawSprout(ctx, t, o, alpha) {
    var q = o.quality | 0, i, x0, y0, g;
    var sway = o.still ? 0.3 : 0.5 * Math.sin(t * 0.55);
    var keepCy = cam.cy, keepSy = cam.sy;
    // its own turn on top of a share of the camera's, so it does not simply ride along with the cage
    var yaw = Math.atan2(keepSy, keepCy) * 0.35 + sway;
    cam.cy = Math.cos(yaw); cam.sy = Math.sin(yaw);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    if (q > 0) {
      // a pool of light around it, so it reads as lit from inside
      to2d(0, SPROUT_Y + 0.4, 0, pt);
      g = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, 44);
      g.addColorStop(0, "rgba(170,255,220,.55)"); g.addColorStop(1, "rgba(170,255,220,0)");
      ctx.fillStyle = g; ctx.fillRect(pt.x - 44, pt.y - 44, 88, 88);
      // the ring it stands on
      ctx.beginPath();
      for (i = 0; i < RING.length; i++) {
        to2d(RING[i][0], SPROUT_Y - 0.80 * SPROUT, RING[i][1], pt);
        if (i) ctx.lineTo(pt.x, pt.y); else ctx.moveTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.globalAlpha = alpha * 0.8; ctx.lineWidth = 1.2; ctx.strokeStyle = "#19c9b0"; ctx.stroke();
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
      drawLeaf(ctx, LEAF_R, "#2bcf80", q);
      drawLeaf(ctx, LEAF_L, "#56e89a", q);
    } else {
      drawLeaf(ctx, LEAF_L, "#56e89a", q);
      drawLeaf(ctx, LEAF_R, "#2bcf80", q);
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
  function drawMotes(ctx, t, o, alpha) {
    var q = o.quality | 0, n = q === 0 ? 8 : (q === 1 ? 16 : 22), extra = q === 0 ? 0 : 8;
    var i, m, life, a, y, r, tw, sz, al;
    for (i = 0; i < n + extra; i++) {
      m = MOTES[i];
      life = (m.y0 + t * m.v) % 1;
      a = m.a + t * m.w;
      y = -2.6 + life * 5.0;                      // from just above the projector to above the cage
      r = m.r * (0.35 + 0.65 * life);             // the beam widens as it rises
      to2d(Math.cos(a) * r, y, Math.sin(a) * r, pt);
      tw = o.still ? 0.8 : 0.6 + 0.4 * Math.sin(t * 1.7 + m.tw);
      al = alpha * tw * Math.sin(Math.PI * life) * (i < n ? 1 : o.energy);
      if (al < 0.02) continue;
      sz = m.sz * pt.s * (1 + 0.5 * o.energy);
      ctx.globalAlpha = al;
      ctx.fillStyle = hue(m.c * 2 - 1);
      ctx.beginPath(); ctx.arc(pt.x, pt.y, sz * 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(pt.x, pt.y, sz * 0.7, 0, TAU); ctx.fill();
      if (q > 0 && pt.z > 0.2) {                  // near ones grow a four point glint, gradually
        ctx.globalAlpha = al * Math.min(1, (pt.z - 0.2) / 0.8);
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
    var n = (o.quality | 0) === 0 ? 3 : STARS.length, i, st, r, k;
    for (i = 0; i < n; i++) {
      st = STARS[i];
      to2d(st.x, st.y, st.z, pt);
      k = o.still ? 0.85 : 0.62 + 0.38 * Math.sin(t * 0.9 + st.p);
      r = st.s * pt.s * k * (1 + 0.25 * o.energy);
      ctx.globalAlpha = alpha * (0.45 + 0.5 * k);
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
  function drawProjector(ctx, t, o, alpha) {
    var e = o.energy, i, f, g;
    ctx.save();
    ctx.globalAlpha = alpha;
    // rings of light lifting off the lens
    if (!o.still && o.quality > 0) {
      for (i = 0; i < 3; i++) {
        f = (t * 0.33 + i / 3) % 1;
        ctx.globalAlpha = alpha * (1 - f) * (1 - f) * 0.55 * Math.min(1, f * 8);
        ctx.lineWidth = 1.4; ctx.strokeStyle = "#35c8f0";
        ellipse(ctx, CX, BASE_Y - 6 - f * 46, 18 + f * 30, 4.5 + f * 7); ctx.stroke();
      }
      ctx.globalAlpha = alpha;
    }
    // the puck: a dark body, a purple top, a glowing rim and a bright lens
    ctx.fillStyle = "rgba(45,42,74,.20)"; ellipse(ctx, CX, BASE_Y + 9, 36, 7); ctx.fill();     // its shadow
    ctx.fillStyle = "#3a2c78"; ellipse(ctx, CX, BASE_Y + 4, 31, 8.5); ctx.fill();
    ctx.fillRect(CX - 31, BASE_Y - 1, 62, 5);
    g = ctx.createLinearGradient(CX - 31, 0, CX + 31, 0);
    g.addColorStop(0, "#6a4fc0"); g.addColorStop(0.5, "#9a7ff0"); g.addColorStop(1, "#5b3fa8");
    ctx.fillStyle = g; ellipse(ctx, CX, BASE_Y - 1, 31, 8.5); ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = "#35d6f5";
    ctx.globalAlpha = alpha * (0.75 + 0.25 * e);
    ellipse(ctx, CX, BASE_Y - 1, 24, 6.2); ctx.stroke();
    ctx.globalAlpha = alpha;
    g = ctx.createRadialGradient(CX, BASE_Y - 2, 0, CX, BASE_Y - 2, 15);
    g.addColorStop(0, "rgba(255,255,255,.98)"); g.addColorStop(0.45, "rgba(150,240,255,.9)"); g.addColorStop(1, "rgba(60,200,255,0)");
    ctx.fillStyle = g; ellipse(ctx, CX, BASE_Y - 2, 15, 4.2); ctx.fill();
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
  function draw(ctx, t, o) {
    o = o || {};
    var boot = o.boot === undefined ? 1 : +o.boot;
    if (!(boot > 0)) return;
    if (boot > 1) boot = 1;
    var q = o.quality === undefined ? 2 : (o.quality | 0);
    var still = !!o.still, e = Math.max(0, Math.min(1, +o.energy || 0));
    var tiltX = Math.max(-1, Math.min(1, +o.tiltX || 0)), tiltY = Math.max(-1, Math.min(1, +o.tiltY || 0));
    var oo = { quality: q, still: still, energy: e };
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
    //    toward the viewer's pointer for parallax. It never swings far: seen nearly straight on is
    //    how the cube inside the cube is easiest to recognise.
    var yaw = (still ? 0.30 : 0.40 * Math.sin(t * 0.19)) + tiltX * 0.5;
    var pitch = 0.30 + (still ? 0 : 0.05 * Math.sin(t * 0.13)) + tiltY * 0.3;
    placeTesseract(t, yaw, pitch);

    // faces first, as the faintest panes of coloured glass
    if (q === 2) {
      for (k = 0; k < 24; k++) {
        f = FACES[FORD[k]];
        // which colour a pane shows depends on where it sits in w and on which pane it is, and
        // it changes only as the shape turns, never on a timer
        w = (PW[f[0]] + PW[f[1]] + PW[f[2]] + PW[f[3]]) * 0.25;
        ctx.globalAlpha = body * 0.07;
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
      if (q > 0) {                                       // soft outer glow
        ctx.globalAlpha = body * 0.20 * near; ctx.strokeStyle = col; ctx.lineWidth = 5.5 * depth; ctx.stroke();
      }
      // a dark companion under every line: the reason it survives a white background
      ctx.globalAlpha = body * 0.42 * near; ctx.strokeStyle = "#241a5e"; ctx.lineWidth = 2.6 * depth; ctx.stroke();
      ctx.globalAlpha = body * (0.55 + 0.45 * near); ctx.strokeStyle = col; ctx.lineWidth = 1.7 * depth; ctx.stroke();
      if (q > 0) {                                       // the lit core
        ctx.globalAlpha = body * (0.35 + 0.35 * near + 0.2 * e); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.55 * depth; ctx.stroke();
      }
    }
    if (!sproutDone) drawSprout(ctx, t, oo, body);

    // When someone comes close, light starts running along the wires. Each bead fades in at one
    // corner and out at the next, and the whole effect scales with the excitement, so it arrives
    // and leaves as gently as the excitement does.
    if (e > 0.02 && q > 0 && !still) {
      ctx.fillStyle = "#ffffff";
      for (k = 0; k < 32; k++) {
        ed = EDGES[k]; a = ed[0]; b = ed[1];
        f = (t * 0.45 + k * 0.618) % 1;
        depth = PS[a] + (PS[b] - PS[a]) * f;
        depth = depth < 0.6 ? 0.6 : (depth > 2.2 ? 2.2 : depth);
        ctx.globalAlpha = body * e * 0.9 * Math.sin(Math.PI * f);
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
    if (q > 0) {
      var gap = q === 2 ? 3 : 4, off = still ? 0 : (t * 9) % gap;
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 0.20;
      ctx.fillStyle = "#000";
      for (var y = 20 - off; y < BASE_Y - 8; y += gap) ctx.fillRect(14, y, 212, 0.9);
      // 6. a soft band of extra light sweeping up through it, and a slanted sheen like foil
      ctx.globalCompositeOperation = "source-atop";
      if (!still) {
        // it fades in as it leaves the lens and out as it reaches the top, so it never pops
        var ph = (t * 0.13) % 1, sy = BASE_Y - 10 - ph * (BASE_Y - 20);
        g = ctx.createLinearGradient(0, sy - 16, 0, sy + 16);
        g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(210,250,255," + (0.30 + 0.15 * e) + ")"); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = body * Math.sin(Math.PI * ph); ctx.fillStyle = g; ctx.fillRect(0, sy - 16, 240, 32);
      }
      if (q === 2) {
        var sx = still ? 120 : -80 + ((t * 26) % 400);     // off the box at both ends of its run
        g = ctx.createLinearGradient(sx - 40, 0, sx + 40, 60);
        g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.45, "rgba(255,214,246," + (0.16 + 0.12 * e) + ")");
        g.addColorStop(0.55, "rgba(190,255,250," + (0.16 + 0.12 * e) + ")"); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = body; ctx.fillStyle = g; ctx.fillRect(0, 0, 240, BASE_Y - 6);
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
    _test: { VERTS: VERTS, EDGES: EDGES, FACES: FACES, rot4: rot4, project: project }
  };

  // ==================== 2. Floating it around the screen ====================
  //
  // The art above only knows how to paint one frame into a 240 by 300 box. Everything from here
  // down decides where that box is, when it is painted, and when it should keep quiet.

  var KEY = "bs_holo";              // "0" = switched off, "1" = switched on, missing = never chosen
  var W = 240, H = 300;             // the art's own drawing space
  var doc = document;

  var layer = null, canvas = null, ctx = null, btn = null, mq = null;

  var S = {
    on: false,                      // what the family chose
    mounted: false,
    reduce: false,                  // the device asked for reduced motion
    boot: 0, bootDir: 1,            // 0 = not there, 1 = fully materialised
    clock: 0, last: 0, raf: 0,      // art time (only runs while visible), previous timestamp, frame handle
    cw: W, ch: H,                   // size on screen, in CSS pixels
    vw: 0, vh: 0,
    bx0: 0, by0: 0, bx1: 0, by1: 0, // where its top left corner is allowed to drift
    x: 0, y: 0, placed: false,      // where the drift has it now
    ox: 0, oy: 0, vx: 0, vy: 0,     // the dodge: an offset held on a spring, and its speed
    sx: 0, sy: 0,                   // where it actually is on screen (drift + dodge, kept in view)
    px: 0, py: 0, hasPointer: false,
    tiltX: 0, tiltY: 0, energy: 0,
    typing: false, holding: false, holdTimer: 0, releaseTimer: 0, video: null,
    quality: 2, slowFrames: 0, frames: 0, every: 1,
    hold: null,                     // audit_holo.html sets this to {x, y} to pin it somewhere
    broken: false
  };
  var opts = { tiltX: 0, tiltY: 0, energy: 0, quality: 2, still: false, boot: 1 };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function readPref() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function writePref(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  // ---------- where it drifts ----------
  // Two slow sine waves of different lengths, so the path never quite repeats. The sideways one is
  // bent so the hologram lingers near the edges of the screen and crosses the middle, where the
  // lesson text is, without loitering. A small bob on top is what makes it read as hovering.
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
  function measure() {
    var de = doc.documentElement;
    S.vw = de.clientWidth || window.innerWidth;
    S.vh = window.innerHeight || de.clientHeight;
    var s = clamp(Math.min(S.vw, S.vh) * 0.27, 124, 224);
    S.cw = Math.round(s);
    S.ch = Math.round(s * H / W);
    if (canvas) {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);   // past 2 the extra pixels cost a lot and show nothing
      var pw = Math.round(S.cw * dpr), ph = Math.round(S.ch * dpr);
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
      canvas.style.width = S.cw + "px";
      canvas.style.height = S.ch + "px";
    }
    // Stay below the purple bar. It is sticky, so its bottom edge is always its height; on a phone
    // the menu wraps and the bar gets tall, so never let it claim more than 40% of the screen.
    var top = 8, bar = doc.querySelector(".topbar");
    if (bar && bar.getBoundingClientRect) top = clamp(bar.getBoundingClientRect().height + 6, 8, S.vh * 0.4);
    S.bx0 = 8;
    S.bx1 = Math.max(S.bx0, S.vw - S.cw - 8);
    S.by0 = top;
    S.by1 = Math.max(S.by0, S.vh - S.ch - 8);
  }

  // The still version sits in the bottom left corner, just above its own switch.
  function parkedSpot(out) {
    out.x = 10;
    out.y = Math.max(S.by0, S.vh - S.ch - 140);
    return out;
  }

  // ---------- painting ----------
  function paint() {
    if (!ctx || S.broken) return;
    var k = canvas.width / W;
    opts.tiltX = S.tiltX; opts.tiltY = S.tiltY; opts.energy = S.energy;
    opts.quality = S.quality; opts.still = S.reduce; opts.boot = S.boot;
    try {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      Art.draw(ctx, S.clock, opts);
    } catch (e) {
      // Decoration must never be the reason a lesson page stops working.
      S.broken = true;
      unmount();
    }
  }
  function place() {
    if (canvas) canvas.style.transform = "translate3d(" + S.sx.toFixed(1) + "px," + S.sy.toFixed(1) + "px,0)";
  }

  // ---------- one step of time ----------
  function step(dt) {
    S.clock += dt;
    S.frames++;

    // materialise, or fade back into the projector when switched off
    if (S.bootDir > 0) S.boot = Math.min(1, S.boot + dt / 1.6);
    else S.boot = Math.max(0, S.boot - dt / 0.5);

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

    // a lesson video that was removed from the page while playing never says "pause"
    if (S.video && (S.frames % 30 === 0) && (!S.video.isConnected || S.video.paused || S.video.ended)) {
      S.video = null; paintDim();
    }
  }

  function frame(now) {
    S.raf = 0;
    if (!S.mounted) return;
    var dt = (now - S.last) / 1000;
    S.last = now;
    if (!(dt > 0)) dt = 0.016;
    // A slow frame is a sign the device is struggling. After two seconds of them, ask the art for
    // less; if it is already at its cheapest, paint every other frame instead. Never climb back up,
    // so it cannot flip-flop.
    if (S.frames > 90) {
      if (dt > 0.026) S.slowFrames++; else if (S.slowFrames > 0) S.slowFrames--;
      if (S.slowFrames > 120) {
        S.slowFrames = 0;
        if (S.quality > 0) S.quality--; else S.every = 2;
      }
    }
    if (dt > 0.05) dt = 0.05;       // coming back from a hidden tab must not teleport it
    // The purple bar changes height when someone logs in, and the pixel ratio changes with zoom.
    // Neither sends a resize, so look again every few seconds.
    if (S.frames % 240 === 239) measure();
    step(dt);
    if (S.boot <= 0 && S.bootDir < 0) { unmount(); return; }
    place();
    if (S.frames % S.every === 0) paint();
    if (S.mounted) S.raf = requestAnimationFrame(frame);
  }
  function run() {
    if (!S.mounted || S.reduce || S.raf || doc.hidden) return;
    S.last = performance.now();
    S.raf = requestAnimationFrame(frame);
  }
  function halt() { if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; } }

  // The reduced motion version: one clean frame, parked, never animated.
  function paintStill() {
    S.boot = 1; S.bootDir = 1; S.clock = 4.2; S.tiltX = -0.25; S.tiltY = 0.1; S.energy = 0;
    parkedSpot(target);
    S.sx = target.x; S.sy = target.y;
    place();
    paint();
  }

  // ---------- staying out of the way ----------
  function paintDim() {
    if (layer) layer.classList.toggle("holo-dim", !!(S.typing || S.holding || S.video));
  }
  function isTextField(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName;
    if (tag === "TEXTAREA" || tag === "SELECT") return true;
    if (tag === "INPUT") return !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/i.test(el.type || "");
    return !!el.isContentEditable;
  }
  function onFocusIn(e) { S.typing = isTextField(e.target); paintDim(); }
  function onFocusOut() { S.typing = false; paintDim(); }
  function onMove(e) {
    if (e.pointerType === "touch") return;      // a finger does not hover, so it has no "near"
    S.px = e.clientX; S.py = e.clientY; S.hasPointer = true;
  }
  function onLeave(e) { if (!e.relatedTarget) S.hasPointer = false; }
  function onBlur() { S.hasPointer = false; }
  function onDown(e) {
    // A finger tap right on it gives it a friendly shove, since a finger cannot be dodged in advance.
    if (e.pointerType === "touch" && !S.reduce) {
      var dx = S.sx + S.cw / 2 - e.clientX, dy = S.sy + S.ch * 0.45 - e.clientY;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < S.ch * 0.6) {
        if (d < 1) { dx = 0; dy = -1; d = 1; }
        S.vx += dx / d * 520; S.vy += dy / d * 520;
      }
    }
    // Holding down means drawing, tracing or dragging. Fade right down until they let go.
    clearTimeout(S.holdTimer); clearTimeout(S.releaseTimer);
    S.holdTimer = setTimeout(function () { S.holding = true; paintDim(); }, 260);
  }
  function onUp() {
    clearTimeout(S.holdTimer);
    if (S.holding) {
      clearTimeout(S.releaseTimer);
      S.releaseTimer = setTimeout(function () { S.holding = false; paintDim(); }, 500);
    }
  }
  function onPlay(e) { if (e.target && e.target.tagName === "VIDEO") { S.video = e.target; paintDim(); } }
  function onPause(e) { if (e.target === S.video) { S.video = null; paintDim(); } }
  function onResize() {
    if (!S.mounted) return;
    measure();
    if (S.reduce) paintStill();
  }
  function onVisibility() { if (doc.hidden) halt(); else run(); }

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
    window[f]("blur", onBlur);
    window[f]("resize", onResize);
    doc.documentElement[f]("mouseleave", onLeave);
    doc[f]("focusin", onFocusIn);
    doc[f]("focusout", onFocusOut);
    doc[f]("visibilitychange", onVisibility);
    doc[f]("play", onPlay, capture);       // media events do not bubble, so listen on the way down
    doc[f]("pause", onPause, capture);
    doc[f]("ended", onPause, capture);
  }

  // ---------- putting it on the page and taking it off ----------
  function mount() {
    if (S.mounted || S.broken || !doc.body) return;
    layer = doc.createElement("div");
    layer.className = "holo-layer no-print";
    layer.setAttribute("aria-hidden", "true");
    canvas = doc.createElement("canvas");
    canvas.className = "holo-canvas";
    layer.appendChild(canvas);
    ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) { layer = canvas = ctx = null; S.broken = true; return; }
    doc.body.appendChild(layer);
    S.mounted = true;
    S.placed = false;
    S.ox = S.oy = S.vx = S.vy = 0;
    S.typing = isTextField(doc.activeElement);
    S.holding = false; S.video = null;
    measure();
    wire(true);
    paintDim();
    if (S.reduce) { paintStill(); return; }
    S.boot = 0; S.bootDir = 1;
    step(0);
    place();
    run();
  }
  function unmount() {
    halt();
    wire(false);
    clearTimeout(S.holdTimer); clearTimeout(S.releaseTimer);
    if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    layer = canvas = ctx = null;
    S.mounted = false;
    S.boot = 0;
  }

  // ---------- the switch ----------
  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" ' +
    'stroke-linejoin="round" stroke-linecap="round">' +
    '<rect x="3" y="3" width="18" height="18" rx="1.5"/><rect x="8.5" y="8.5" width="7" height="7" rx=".8"/>' +
    '<path d="M3 3l5.5 5.5M21 3l-5.5 5.5M3 21l5.5-5.5M21 21l-5.5-5.5"/>' +
    '<path class="ht-slash" d="M3.5 20.5l17-17" stroke-width="2.6"/></svg>';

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
    doc.body.appendChild(btn);
    paintButton();
  }

  // Turn it on or off. `remember` is true when a person pressed the switch, so the choice sticks.
  function set(on, remember) {
    on = !!on;
    if (remember) writePref(on ? "1" : "0");
    S.on = on;
    paintButton();
    if (on) {
      if (S.mounted) { S.bootDir = 1; run(); }
      else mount();
    } else if (S.mounted) {
      if (S.reduce || doc.hidden || !S.raf) unmount();   // nothing is animating, so there is nothing to fade
      else S.bootDir = -1;                              // let it sink back into the projector, then go
    }
  }

  function onMotionPref() {
    var was = S.reduce;
    S.reduce = !!(mq && mq.matches);
    if (was === S.reduce || !S.mounted) return;
    // swap between the drifting version and the parked still one
    unmount();
    if (S.on) mount();
  }

  function init() {
    mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    S.reduce = !!(mq && mq.matches);
    if (mq) {
      if (mq.addEventListener) mq.addEventListener("change", onMotionPref);
      else if (mq.addListener) mq.addListener(onMotionPref);      // Safari before 14
    }
    var pref = readPref();
    // Never chosen: on, unless the device asked for less motion. Then it waits to be invited.
    var on = pref === "1" || (pref !== "0" && !S.reduce);
    S.on = on;
    makeButton();
    if (!on) return;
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
      paint: paint,
      mount: mount,
      unmount: unmount,
      isTextField: isTextField,
      layer: function () { return layer; },
      canvas: function () { return canvas; },
      button: function () { return btn; }
    }
  };

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init);
  else init();
})();
