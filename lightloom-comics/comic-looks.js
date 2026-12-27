// Light Loom Comics: art styles. Each one is a recipe that re-inks and re-colours a finished drawing on this
// device, pixel by pixel. Nothing is sent anywhere. "cell" sizes are in page units, so print and screen match.
const ComicLooks = (function () {
  "use strict";
  const LOOKS = {
    clean:    { l: "Studio colour", g: "Colour" },
    golden:   { l: "Golden Age", g: "Colour", sat: .85, warm: 16, fade: 26, tone: [7, .3], paper: [244, 230, 200], grain: 9 },
    pop:      { l: "Pop art", g: "Colour", sat: 1.7, con: 1.25, post: 4, tone: [13, .5] },
    pastel:   { l: "Soft pastel", g: "Colour", sat: .7, fade: 62, paper: [255, 250, 246] },
    water:    { l: "Watercolour", g: "Colour", sat: .92, fade: 34, bleed: 7, paper: [252, 247, 238], grain: 13, blot: 20 },
    candy:    { l: "Candy", g: "Colour", ramp: ["#3b1b5a", "#ff5fa2", "#ffc3dd", "#e9fff6"], keep: .45, sat: 1.2 },
    autumn:   { l: "Autumn", g: "Colour", ramp: ["#2a1510", "#8f3b1b", "#e09a3e", "#fbeecb"], keep: .4 },
    frost:    { l: "Winter frost", g: "Colour", ramp: ["#122038", "#3f6d9c", "#a9d3e8", "#fbfeff"], keep: .35 },
    noir:     { l: "Noir", g: "Black and white", ramp: ["#000000", "#26262a", "#cdcdd1", "#ffffff"], con: 1.35, hatch: [9, .42] },
    rednoir:  { l: "Red noir", g: "Black and white", ramp: ["#050506", "#2c2c31", "#cfcfd3", "#ffffff"], con: 1.3, only: [225, 22, 40] },
    tone:     { l: "Screentone", g: "Black and white", ramp: ["#101012", "#8f8f94", "#ffffff", "#ffffff"], half: [8, "#1a1a1e", "#ffffff"] },
    wash:     { l: "Ink wash", g: "Black and white", ramp: ["#17171c", "#6d6e78", "#cfd0d4", "#fbfaf6"], bleed: 6, paper: [250, 248, 241], grain: 9, blot: 18 },
    pencil:   { l: "Pencil sketch", g: "Black and white", edge: ["#3c3a40", "#f7f3e8", 1.5], hatch: [7, .5, "#77737a"], grain: 11 },
    wood:     { l: "Woodcut", g: "Black and white", half: [9, "#2a1a12", "#f0e2c4"], line: true, grain: 6 },
    news:     { l: "Newspaper", g: "Print", half: [7, "#2b2a2c", "#ddd6c6"], grain: 10 },
    sepia:    { l: "Old photograph", g: "Print", ramp: ["#24150c", "#7a5232", "#d8b98c", "#fbf1da"], grain: 8 },
    riso:     { l: "Two-ink print", g: "Print", duo: ["#ff4f6d", "#1b4fc4", "#fbf6ea", 9] },
    risogreen:{ l: "Forest print", g: "Print", duo: ["#ffb000", "#0b6b52", "#fbf6ea", 9] },
    stamp:    { l: "Rubber stamp", g: "Print", half: [6, "#b3202c", "#fbf3e6"], grain: 12 },
    blueprint:{ l: "Blueprint", g: "Drawn", edge: ["#eaf4ff", "#1c4a8f", 1.4], grid: [44, "#5b86c4"] },
    chalk:    { l: "Chalkboard", g: "Drawn", edge: ["#f3f1e6", "#24382f", 1.3], keep: .24, grain: 16 },
    crayon:   { l: "Coloured pencil", g: "Drawn", edge: ["#4a4550", "#fbf7ee", 1.2], keep: .62, sat: 1.15, grain: 22 },
    pixel:    { l: "Pixel art", g: "Drawn", mosaic: 8, sat: 1.25, post: 6 },
    neon:     { l: "Neon", g: "Mood", ramp: ["#08031c", "#5b13a6", "#ff2fa0", "#7dfbff"], con: 1.15, glow: ["#54f3ff", .55] },
    cyber:    { l: "Teal and orange", g: "Mood", ramp: ["#04161c", "#0f5a68", "#f08a3c", "#ffe9c9"], keep: .38, con: 1.15 },
    sunset:   { l: "Sunset", g: "Mood", ramp: ["#1f0c3a", "#a1305f", "#ff8f4d", "#ffe9a8"], keep: .25 },
    midnight: { l: "Midnight", g: "Mood", ramp: ["#04061a", "#1b2f6b", "#6c8fd6", "#eaf2ff"], keep: .22 },
    haunted:  { l: "Haunted", g: "Mood", ramp: ["#050a08", "#1f4537", "#84ad78", "#ecf5cf"], con: 1.2, grain: 12 },
    vapor:    { l: "Dream wave", g: "Mood", ramp: ["#2a0f57", "#c04bd1", "#ff9fce", "#b8f7ff"], keep: .3 },
    rose:     { l: "Rose tint", g: "Mood", ramp: ["#3a1020", "#b5486a", "#f3b0b5", "#fff4ee"], keep: .3 }
  };
  const warm = (r, g, b) => { const l = r * .3 + g * .59 + b * .11; return Math.min(255, r > b ? l + (r - b) * Math.max(0, 1.15 - l / 170) : l); };
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const lut = stops => { const c = stops.map(rgb), n = c.length - 1, t = new Uint8ClampedArray(768); for (let i = 0; i < 256; i++) { const k = i / 255 * n, a = Math.min(n - 1, Math.floor(k)), f = k - a; for (let j = 0; j < 3; j++) t[i * 3 + j] = c[a][j] + (c[a + 1][j] - c[a][j]) * f; } return t; };
  const noise = (x, y) => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n); };
  // smooth noise, for blots and wobbling edges
  const soft = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return (noise(a, b) * (1 - s) + noise(a + 1, b) * s) * (1 - t) + (noise(a, b + 1) * (1 - s) + noise(a + 1, b + 1) * s) * t; };

  /** Re-colours a canvas in place. scale is device pixels per page unit. ox, oy keep a pattern steady between panels. */
  function apply(canvas, key, scale) {
    const L = LOOKS[key]; if (!L || key === "clean" || !canvas.width || !canvas.height) return canvas;
    const W = canvas.width, H = canvas.height, c = canvas.getContext("2d", { willReadFrequently: true }), S = Math.max(scale || 1, .12);
    if (L.mosaic) {
      const n = Math.max(2, Math.round(L.mosaic * S)), t = document.createElement("canvas"); t.width = Math.max(1, Math.round(W / n)); t.height = Math.max(1, Math.round(H / n));
      const k = t.getContext("2d"); k.imageSmoothingQuality = "high"; k.drawImage(canvas, 0, 0, t.width, t.height); c.clearRect(0, 0, W, H); c.imageSmoothingEnabled = false; c.drawImage(t, 0, 0, W, H); c.imageSmoothingEnabled = true;
    }
    const img = c.getImageData(0, 0, W, H), d = img.data, src = L.bleed || L.edge || L.glow ? new Uint8ClampedArray(d) : d;
    const lum = L.edge || L.glow ? new Uint8Array(W * H) : null; if (lum) for (let i = 0, j = 0; j < lum.length; i += 4, j++) lum[j] = src[i + 3] < 8 ? 255 : warm(src[i], src[i + 1], src[i + 2]);
    const R = L.ramp && lut(L.ramp), half = L.half && [L.half[0] * S, rgb(L.half[1]), rgb(L.half[2])], duo = L.duo && [rgb(L.duo[0]), rgb(L.duo[1]), rgb(L.duo[2]), L.duo[3] * S], edge = L.edge && [rgb(L.edge[0]), rgb(L.edge[1]), L.edge[2]], glow = L.glow && [rgb(L.glow[0]), L.glow[1]];
    const hatch = L.hatch && [L.hatch[0] * S, L.hatch[1], rgb(L.hatch[2] || "#000000")], tone = L.tone && [L.tone[0] * S, L.tone[1]], grid = L.grid && [L.grid[0] * S, rgb(L.grid[1])];
    // Few-ink styles only see light and dark, which would sink darker skin into the outlines. Warm colours are read as lighter, so every face keeps its features.
    const oneInk = !!(L.ramp || L.half || L.duo || L.edge), reach = Math.max(1, Math.round(1.6 * S)), sat = L.sat || 1, con = L.con || 1, keep = L.keep || 0, bleed = (L.bleed || 0) * S, C45 = Math.SQRT1_2, line = Math.max(1, 1.3 * S);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      let r, g, b, q = i;
      if (bleed) { const sx = Math.round(x + (soft(x / (22 * S), y / (22 * S)) - .5) * bleed), sy = Math.round(y + (soft(y / (22 * S) + 40, x / (22 * S)) - .5) * bleed); q = (Math.max(0, Math.min(H - 1, sy)) * W + Math.max(0, Math.min(W - 1, sx))) * 4; d[i + 3] = src[q + 3]; }
      if (!d[i + 3]) continue;
      r = src[q]; g = src[q + 1]; b = src[q + 2];
      let l = r * .3 + g * .59 + b * .11; if (oneInk && r > b) l += (r - b) * Math.max(0, 1.15 - l / 170); const r0 = r, g0 = g, b0 = b;
      if (con !== 1) { const k = v => (v - 128) * con + 128; r = k(r); g = k(g); b = k(b); l = Math.max(0, Math.min(255, k(l))); }
      if (sat !== 1) { r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
      if (L.warm) { r += L.warm; b -= L.warm; }
      if (L.fade) { const f = L.fade; r = f + r * (255 - f) / 255; g = f + g * (255 - f) / 255; b = f + b * (255 - f) / 255; }
      if (L.post) { const n = 255 / (L.post - 1); r = Math.round(r / n) * n; g = Math.round(g / n) * n; b = Math.round(b / n) * n; }
      if (R) { const t = Math.max(0, Math.min(255, l | 0)) * 3; r = R[t] + (r - R[t]) * keep; g = R[t + 1] + (g - R[t + 1]) * keep; b = R[t + 2] + (b - R[t + 2]) * keep; }
      if (L.only && r0 > 80 && r0 > g0 * 1.95 && r0 > b0 * 1.6) { const k = Math.min(1.15, l / 105 + .25); r = L.only[0] * k; g = L.only[1] * k; b = L.only[2] * k; }
      // dots grow as the picture gets darker, the way print does it
      const u = (x + y) * C45, v = (x - y) * C45;
      if (half) { const n = half[0], a = L.line ? Math.abs((((y + soft(x / (30 * S), y / (30 * S)) * n * 1.6) / n) % 1) - .5) * 2 : Math.hypot((((u / n) % 1) + 1) % 1 - .5, (((v / n) % 1) + 1) % 1 - .5) * 1.42, dark = 1 - l / 255, on = L.line ? dark * 1.12 > a : dark * 1.05 > a, o = on || l < 46 ? half[1] : half[2]; r = o[0]; g = o[1]; b = o[2]; }
      if (duo) { const n = duo[3], a = Math.hypot((((u / n) % 1) + 1) % 1 - .5, (((v / n) % 1) + 1) % 1 - .5) * 1.42, e = Math.hypot((((x / n) % 1) + 1) % 1 - .5, (((y / n) % 1) + 1) % 1 - .5) * 1.42, one = (255 - (g0 + b0) / 2) / 255 > a, two = (255 - Math.min(255, r0 + 40) * .6 - l * .4) / 255 > e * .92 + .05 || l < 50, P = duo[2]; r = P[0]; g = P[1]; b = P[2]; if (one) { r *= duo[0][0] / 255; g *= duo[0][1] / 255; b *= duo[0][2] / 255; } if (two) { r *= duo[1][0] / 255; g *= duo[1][1] / 255; b *= duo[1][2] / 255; } }
      if (tone) { const n = tone[0], a = Math.hypot((((u / n) % 1) + 1) % 1 - .5, (((v / n) % 1) + 1) % 1 - .5) * 1.42; if ((1 - l / 255) * .95 > a && l > 40) { const k = 1 - tone[1] * .55; r *= k; g *= k * .97; b *= k; } }
      if (lum) {
        const j = y * W + x, X = Math.min(W - 1, x + reach), Y = Math.min(H - 1, y + reach), x0 = Math.max(0, x - reach), y0 = Math.max(0, y - reach);
        const e = Math.min(1, (Math.abs(lum[y * W + X] - lum[y * W + x0]) + Math.abs(lum[Y * W + x] - lum[y0 * W + x])) / 190);
        if (edge) { const k = Math.min(1, Math.max(e * edge[2], l < 52 ? .85 : 0)), B = edge[1]; const p = [B[0] + (r - B[0]) * keep, B[1] + (g - B[1]) * keep, B[2] + (b - B[2]) * keep]; r = p[0] + (edge[0][0] - p[0]) * k; g = p[1] + (edge[0][1] - p[1]) * k; b = p[2] + (edge[0][2] - p[2]) * k; }
        if (glow) { const k = e * glow[1]; r += (glow[0][0] - r) * k; g += (glow[0][1] - g) * k; b += (glow[0][2] - b) * k; }
      }
      if (hatch && l < 150) { const n = hatch[0], on = ((u % n) + n) % n < line || l < 92 && ((v % n) + n) % n < line; if (on) { const k = hatch[1]; r += (hatch[2][0] - r) * k; g += (hatch[2][1] - g) * k; b += (hatch[2][2] - b) * k; } }
      if (grid && (x % grid[0] < 1 || y % grid[0] < 1)) { r += (grid[1][0] - r) * .5; g += (grid[1][1] - g) * .5; b += (grid[1][2] - b) * .5; }
      if (L.blot) { const k = (soft(x / (60 * S), y / (60 * S)) + soft(x / (17 * S), y / (17 * S)) * .5 - .75) * L.blot; r += k; g += k; b += k; }
      if (L.grain) { const k = (noise(Math.floor(x / Math.max(1, S * 1.2)), Math.floor(y / Math.max(1, S * 1.2))) - .5) * L.grain * 1.6; r += k; g += k; b += k; }
      if (L.paper) { r *= L.paper[0] / 255; g *= L.paper[1] / 255; b *= L.paper[2] / 255; }
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
    c.putImageData(img, 0, 0); return canvas;
  }
  const own = k => { const L = LOOKS[k]; return !!L && k !== "clean"; };
  /** Whether a style replaces the type's own colours. */
  return { LOOKS, apply, own };
})();
