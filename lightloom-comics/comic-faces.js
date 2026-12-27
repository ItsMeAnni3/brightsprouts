// Light Loom Comics: the kinds of face a character can have. Everything is drawn in the same 100 x 130 box as the
// rest of the figure in comic-studio.js. Each kind knows all seven moods, plus "blink" and "talk" for motion comics.
const ComicFaces = (function () {
  "use strict";
  const K = "#2d2a4a", WET = "#7fc4ff";
  const KINDS = {
    classic: { label: "Classic", blurb: "Simple and friendly" }, toon: { label: "Toon", blurb: "Big eyes, big nose, big grin" }, anime: { label: "Anime", blurb: "Shiny coloured eyes" },
    chibi: { label: "Chibi", blurb: "Tiny, round and cute" }, hero: { label: "Hero", blurb: "Strong brows and jaw" } };
  const SHAPES = { round: "Round", oval: "Oval", heart: "Heart", square: "Square", long: "Long" };
  const MATCH = { comic: "toon", anime: "anime", manga: "anime", webtoon: "anime", motion: "toon", kids: "chibi" };   // what suits each type of comic
  const START = { ...MATCH, comic: "hero", motion: "hero" };   // what a new comic starts with; MATCH stays for comics already saved
  const IRIS = [["#2456b8", "#6fb7ff"], ["#1f7a4d", "#7fe0a2"], ["#7a3fb0", "#d3a0ff"], ["#a3521c", "#ffb45e"], ["#b02a55", "#ff91b0"], ["#0f7d86", "#74e4e2"], ["#5a3a24", "#c48a5a"]];

  const HUMAN = ["person", "royal", "wizard"];
  /** People drawn with hero or anime faces get a grown-up build; the others keep the small cartoon body. */
  const tall = (c, look, style) => (look === "hero" || look === "anime") && HUMAN.includes(c.kind || "person") && style !== "kids";
  /** Which kind of face this character has: their own, or the comic's. Comics from before faces could be chosen stay classic. */
  function of(p, c) { const start = START[p.style] === "hero" && !HUMAN.includes(c.kind || "person") ? "toon" : START[p.style];   // heroic brows look odd on a rabbit
    const f = c.face || (p.faces === "auto" ? MATCH[p.style] : p.faces === "match" ? start : p.faces); return KINDS[f] ? f : "classic"; }

  const line = (d, w, col) => `<path d="${d}" stroke="${col || K}" stroke-width="${w || 2.4}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const oval = (x, y, rx, ry, fill, more) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more || ""}/>`;
  const ink = w => `stroke="${K}" stroke-width="${w}" stroke-linejoin="round"`;
  const drop = (x, y, s) => `<path d="M${x} ${y} q${5 * s} ${8 * s} 0 ${10 * s} q${-5 * s} ${-2 * s} 0 ${-10 * s}z" fill="${WET}" stroke="${K}" stroke-width=".8"/>`;
  const blush = (y, x, o) => oval(50 - x, y, 5, 2.6, "#ff7f9c", `opacity="${o}"`) + oval(50 + x, y, 5, 2.6, "#ff7f9c", `opacity="${o}"`);
  const both = f => f(-1) + f(1);     // the same thing on the left and on the right
  // an open mouth with teeth and a tongue
  const shout = (y, w, h, teeth) => `<path d="M${50 - w} ${y} Q50 ${y + 2} ${50 + w} ${y} Q${50 + w} ${y + h} 50 ${y + h} Q${50 - w} ${y + h} ${50 - w} ${y}Z" fill="#8f2438" ${ink(1.8)}/>` + (teeth ? `<path d="M${50 - w + 1.6} ${y + 1} Q50 ${y + 3} ${50 + w - 1.6} ${y + 1} L${50 + w - 2.6} ${y + 3.6} Q50 ${y + 5.4} ${50 - w + 2.6} ${y + 3.6}Z" fill="#fff"/>` : "") + oval(50, y + h - 2.2, w * 0.5, 1.7, "#ff8fa0");

  const FACE = {
    toon(m, y, act, o) {
      const big = m === "surprised" || m === "scared", ry = big ? 14 : 12, rx = big ? 10 : 9.4, ey = y - 1, tiny = m === "scared";
      let s = act === "blink" ? both(d => oval(50 + d * 9.6, ey, rx, ry, o.skin, ink(2)) + line(`M${50 + d * 9.6 - 7} ${ey + 3} q7 5 14 0`, 2.4))
        : both(d => { const x = 50 + d * 9.6, px = x - d * 2.4, py = ey + (m === "sad" ? 4 : 1.5), r = tiny ? 2 : big ? 3.2 : 4.6;
          // a covering lid in the skin colour gives angry, sad and sure eyes
          const lid = { angry: [-d * 5, 1], determined: [-d * 3, -3], sad: [d * 4, -4] }[m];
          return oval(x, ey, rx, ry, "#fff", ink(2)) + oval(px, py, r, r * 1.35, K) + (tiny ? "" : `<circle cx="${px + 1.5}" cy="${py - 2.2}" r="1.5" fill="#fff"/>`)
            + (lid ? `<path d="M${x - rx - 0.6} ${ey - 1 + lid[1] - lid[0] * 0.7} L${x + rx + 0.6} ${ey - 1 + lid[1] + lid[0] * 0.7} L${x + rx + 0.6} ${ey - 5} Q${x + rx - 1} ${ey - ry - 1} ${x} ${ey - ry - 1} Q${x - rx + 1} ${ey - ry - 1} ${x - rx - 0.6} ${ey - 5}Z" fill="${o.skin}" ${ink(2)}/>` : ""); });
      const by = ey - ry - (big ? 6 : 3), tilt = { angry: 5, determined: 3, sad: -4, scared: -4 }[m] || 0;
      s += both(d => line(`M${50 + d * 5} ${by + tilt} Q${50 + d * 11} ${by - 3 + tilt * 0.4} ${50 + d * 18} ${by + 1 - tilt * 0.6}`, 3.6, o.brow));
      const my = o.snout ? y + 18 : y + 20;
      if (!o.snout) s += oval(50, y + 12.5, 7, 5, o.nose, ink(2)) + oval(48, y + 11, 2, 1.2, "#fff", 'opacity=".6"');
      if (act === "talk") return s + shout(my - 1, 9, 9, true);
      return s + ({ happy: () => shout(my - 2, 14, 10, true) + line(`M${35} ${my - 4} q-1 2 0.5 3`.replace(".5", ".5"), 2) + line(`M65 ${my - 4} q1 2 -0.5 3`, 2), sad: () => line(`M40 ${my + 5} Q50 ${my - 3} 60 ${my + 5}`, 2.6) + drop(70, y + 9, 0.9), angry: () => `<path d="M39 ${my} h22 v6 h-22z" fill="#fff" ${ink(2)}/>` + line(`M39 ${my + 3} h22 M44.5 ${my} v6 M50 ${my} v6 M55.5 ${my} v6`, 1.2),
        surprised: () => oval(50, my + 3.5, 5, 6.5, "#8f2438", ink(2)) + oval(50, my + 7, 3, 2, "#ff8fa0"), scared: () => `<path d="M38 ${my + 2} q3 -4 6 0 t6 0 t6 0 t6 0 v4 q-3 4 -6 0 t-6 0 t-6 0 t-6 0z" fill="#fff" ${ink(1.8)}/>` + drop(76, y - 22, 1), determined: () => line(`M41 ${my + 1} Q53 ${my + 6} 61 ${my - 3}`, 2.8) }[m] || (() => line(`M38 ${my - 1} Q50 ${my + 8} 62 ${my - 1}`, 2.6) + line(`M36.5 ${my - 2.5} l3 2 M63.5 ${my - 2.5} l-3 2`, 2)))();
    },
    anime(m, y, act, o) {
      const ey = y + 3, X = 13, [dark, light] = o.iris, my = o.snout ? y + 18 : y + 20.5, closed = act === "blink" || m === "happy" && act !== "talk";
      const wide = m === "surprised" || m === "scared", low = m === "angry" || m === "determined", top = low ? 6 : m === "sad" ? 7.5 : wide ? 11 : 9.5;
      let s = closed ? both(d => m === "happy" ? line(`M${50 + d * X - 7} ${ey + 3} q7 -10 14 0`, 3) : line(`M${50 + d * X - 7} ${ey + 2} q7 5 14 0`, 3) + line(`M${50 + d * (X + 6)} ${ey + 3} l${d * 3} 1.5`, 1.8))
        : both(d => { const x = 50 + d * X, a = low ? 3.5 : m === "sad" ? -2.5 : 0, inn = x - d * 7.4, out = x + d * 7.8, ti = ey - top + a, to = ey - top - a * 0.4 + 2, r = m === "scared" ? 2.6 : m === "surprised" ? 4 : 5.8, ry = m === "scared" ? 3.4 : m === "surprised" ? 5.4 : low ? 7 : 8;
          const cy = ey + (wide ? 0 : low ? 1.6 : 0.6);
          return `<path d="M${inn} ${ti + 3} Q${x} ${Math.min(ti, to) - 2} ${out} ${to + 2} Q${out + d * 0.4} ${ey + 5} ${x + d * 3} ${ey + 9} Q${x} ${ey + 10} ${x - d * 4.5} ${ey + 8.5} Q${inn - d * 0.6} ${ey + 2} ${inn} ${ti + 3}Z" fill="#fff"/>`
            + oval(x - d * 0.4, cy, r, ry, dark) + (wide ? "" : oval(x - d * 0.4, cy + ry * 0.42, r * 0.74, ry * 0.5, light) + oval(x - d * 0.4, cy - 0.4, r * 0.42, ry * 0.44, "#1a1730"))
            + `<ellipse cx="${x - 2}" cy="${cy - ry * 0.45}" rx="${r * 0.34}" ry="${ry * 0.3}" fill="#fff"/><circle cx="${x + 2.2}" cy="${cy + ry * 0.45}" r="${r * 0.18}" fill="#fff"/>` + (m === "sad" ? oval(x, ey + 7.4, 4.5, 1.3, "#dff2ff") : "")
            + line(`M${inn} ${ti + 3} Q${x} ${Math.min(ti, to) - 2.4} ${out} ${to + 2} l${d * 2.6} -1.6`, 3.3) + line(`M${out} ${to + 2} l${d * 2.4} 1.8`, 2) + line(`M${x - d * 2.5} ${ey + 9.6} q${d * 3} .8 ${d * 6.5} -2`, 1.3); });
      const by = ey - 14 - (wide ? 3 : 0), t = { angry: 4.5, determined: 3, sad: -3.5, scared: -3 }[m] || 0;
      s += both(d => line(`M${50 + d * 6.5} ${by + t} Q${50 + d * 13} ${by - 2} ${50 + d * 20} ${by + 2 - t * 0.4}`, 1.9, o.brow));
      if (!o.snout) s += line(`M50.5 ${y + 12.5} l-1.5 2 l1.8 .3`, 1.3);
      if (m === "scared") s += `<path d="M31 24 v8 M36 22 v9 M64 22 v9 M69 24 v8" stroke="#6b7fc4" stroke-width="1.5" opacity=".7"/>` + drop(76, y - 14, 0.9);
      if (m === "angry") s += line("M70 20 q3 3 0 6 M78 20 q-3 3 0 6 M71 18 q3 -3 6 0 M71 28 q3 3 6 0", 1.8, "#e2324f");
      if (["happy", "sad", "surprised", "calm"].includes(m)) s += blush(ey + 11, 20, m === "calm" ? 0.35 : 0.6);
      if (act === "talk") return s + shout(my - 2, m === "happy" ? 6.5 : 5, 6.5, false);
      return s + ({ happy: () => shout(my - 3, 7.5, 8, false), sad: () => line(`M45.5 ${my + 1.5} q4.5 -4 9 0`, 1.9) + drop(50 + X + 4, ey + 10, 0.9), angry: () => `<path d="M43.5 ${my + 2.5} Q50 ${my - 5} 56.5 ${my + 2.5} Q50 ${my + 0.8} 43.5 ${my + 2.5}Z" fill="#8f2438" ${ink(1.7)}/>`, surprised: () => oval(50, my, 3, 4, "#8f2438", ink(1.6)),
        scared: () => line(`M43 ${my} q1.75 -3 3.5 0 t3.5 0 t3.5 0 t3.5 0`, 1.8), determined: () => line(`M45 ${my} Q51 ${my + 1.5} 56 ${my - 2}`, 2) }[m] || (() => line(`M45.5 ${my - 1} q4.5 3.5 9 0`, 1.9)))();
    },
    chibi(m, y, act, o) {
      const ey = y + 6, X = 16, my = o.snout ? y + 18 : y + 14.5, [dark, light] = o.iris, wide = m === "surprised" || m === "scared", low = m === "angry" || m === "determined";
      let s = act === "blink" || m === "happy" && act !== "talk" ? both(d => m === "happy" ? line(`M${50 + d * X - 6} ${ey + 2} q6 -9 12 0`, 3) : line(`M${50 + d * X - 6} ${ey + 1} q6 4 12 0`, 3))
        : both(d => { const x = 50 + d * X; return m === "scared" ? line(`M${x + d * 5} ${ey - 5} L${x - d * 5} ${ey} L${x + d * 5} ${ey + 5}`, 3)
          : oval(x, ey, 7.4, wide ? 10 : 9, K) + oval(x, ey + 4, 5.2, 4, dark) + oval(x, ey + 5.4, 3.6, 2.3, light) + `<circle cx="${x - 2.4}" cy="${ey - 3.6}" r="${wide ? 3.6 : 2.9}" fill="#fff"/><circle cx="${x + 2.6}" cy="${ey + 1}" r="1.3" fill="#fff"/>` + (m === "sad" ? oval(x, ey + 7.5, 5, 1.8, WET) : "")
            + (low ? `<path d="M${x - d * 9} ${ey - 3} L${x + d * 9} ${ey - 9} V${ey - 13} H${x - d * 9}Z" fill="${o.skin}"/>` + line(`M${x - d * 8} ${ey - 3.5} L${x + d * 7} ${ey - 8.5}`, 3) : ""); });
      if (!low) { const t = m === "sad" || m === "scared" ? -2.5 : 0; s += both(d => line(`M${50 + d * (X - 4)} ${ey - 14 + t} q${d * 4} ${-1.5 - t * 0.6} ${d * 8} ${-t}`, 2.2, o.brow)); }
      s += blush(ey + 10, 22, 0.75);
      if (act === "talk") return s + shout(my, 5, 7, false);
      const cat = line(`M43.5 ${my} q3.2 4.5 6.5 .4 q3.3 4.1 6.5 -.4`, 2.1);
      return s + ({ happy: () => shout(my - 1, 7, 8, false), sad: () => line(`M45.5 ${my + 3} q4.5 -4.5 9 0`, 2.1) + drop(50 + X + 5, ey + 9, 1), angry: () => line(`M44.5 ${my + 3} q5.5 -5.5 11 0`, 2.4), surprised: () => oval(50, my + 2, 3, 3.8, "#8f2438", ink(1.6)), scared: () => oval(50, my + 2.5, 6, 4, "#8f2438", ink(1.8)) + drop(77, y - 14, 1), determined: () => line(`M45 ${my + 1.5} q5 2.5 10 -1`, 2.2) }[m] || (() => cat))();
    },
    hero(m, y, act, o) {
      const ey = y + 1, X = 12.5, my = o.snout ? y + 18 : y + 20, wide = m === "surprised" || m === "scared", h = wide ? 5.6 : m === "angry" || m === "determined" ? 2.9 : m === "sad" ? 3.4 : 4;
      let s = act === "blink" ? both(d => line(`M${50 + d * X - 6} ${ey + 1} q6 3 12 0`, 2.4))
        : both(d => { const x = 50 + d * X, a = m === "angry" || m === "determined" ? 1.4 : m === "sad" ? -1.2 : 0;
          return `<path d="M${x - d * 6.8} ${ey + a} Q${x} ${ey - h * 1.7 + a} ${x + d * 6.8} ${ey - a} Q${x} ${ey + h * 1.3} ${x - d * 6.8} ${ey + a}Z" fill="#fff" ${ink(1.2)}/>` + `<circle cx="${x - d * 0.6}" cy="${ey - 0.2 + a * 0.3}" r="${wide ? 2 : Math.min(3.2, h * 0.95)}" fill="${o.iris[0]}"/><circle cx="${x - d * 0.6}" cy="${ey - 0.2 + a * 0.3}" r="1.4" fill="${K}"/><circle cx="${x + 0.6}" cy="${ey - 1.2}" r=".8" fill="#fff"/>` + line(`M${x - d * 6.8} ${ey + a} Q${x} ${ey - h * 1.7 + a} ${x + d * 7.2} ${ey - a}`, 2.4); });
      const by = ey - (wide ? 12.5 : 8.5), t = { angry: 4.5, determined: 2.8, sad: -3.5, scared: -4 }[m] || 0;
      s += both(d => `<path d="M${50 + d * 4.5} ${by + 1.6 + t} Q${50 + d * 12} ${by - 3.2} ${50 + d * 21} ${by + 1.4 - t * 0.4} Q${50 + d * 12} ${by + 1.2} ${50 + d * 5} ${by + 4.6 + t}Z" fill="${o.brow}" stroke="${o.brow}" stroke-width="1" stroke-linejoin="round"/>`);
      if (m === "angry") s += line(`M48.5 ${by + 1} v4 M51.5 ${by + 1} v4`, 1.2);
      if (!o.snout) s += line(`M51.5 ${y + 3} L54.5 ${y + 11.5} Q52 ${y + 14} 47 ${y + 12.6}`, 1.8) + `<path d="M46 ${y + 13} Q50 ${y + 15.5} 54 ${y + 12.6} L52 ${y + 15.5} H48Z" fill="${K}" opacity=".18"/>`;
      if (o.human) s += `<path d="M79 46 L77 60 Q72 68 62 72 Q70 62 72 50Z" fill="${K}" opacity=".13"/>`;      // a shadow down one side of the face
      if (act === "talk") return s + shout(my - 2, 7.5, 6.5, true);
      return s + ({ happy: () => shout(my - 2.5, 10, 7, true), sad: () => line(`M42 ${my + 2.5} Q50 ${my - 3} 58 ${my + 2.5}`, 2.2) + drop(50 + X + 4, ey + 5, 0.9), angry: () => `<path d="M41 ${my - 1.5} Q50 ${my - 4} 59 ${my - 1.5} L57.5 ${my + 3.5} Q50 ${my + 1.5} 42.5 ${my + 3.5}Z" fill="#fff" ${ink(1.9)}/>` + line(`M42 ${my + 1} Q50 ${my - 1.2} 58 ${my + 1}`, 1.1), surprised: () => oval(50, my + 1, 4, 5, "#8f2438", ink(1.8)), scared: () => `<path d="M42 ${my + 3} Q50 ${my - 5} 58 ${my + 3}Z" fill="#fff" ${ink(1.8)}/>` + drop(77, y - 12, 0.9),
        determined: () => line(`M42 ${my} L56 ${my - 0.5} L59 ${my - 2.5}`, 2.4) + line(`M47 ${my + 4} h6`, 1.3) }[m] || (() => line(`M42 ${my - 0.5} Q50 ${my + 3} 59 ${my - 1.5}`, 2.2) + line(`M47 ${my + 4.2} h6`, 1.3)))();
    }
  };

  // ---------- Heads: the top half is always the same, so every hairstyle and hat still fits ----------
  const JAW = { round: "A30 29 0 0 1 20 42", oval: "C80 60 68 74.5 50 74.5 C32 74.5 20 60 20 42", heart: "C80 57 66 66 53 74.5 Q50 76 47 74.5 C34 66 20 57 20 42", square: "L78.5 57 Q77 66 65 72 Q50 76 35 72 Q23 66 21.5 57Z", long: "C80 62 70 79 50 79 C30 79 20 62 20 42" };
  const SET = { toon: ["round", "oval", "long", "square"], anime: ["heart", "heart", "oval"], chibi: ["round"], hero: ["square", "oval", "square", "long"] };
  const shapeOf = (kind, c, h) => SHAPES[c.shape] ? c.shape : (SET[kind] || ["round"])[(h >>> 17) % (SET[kind] || [0]).length];
  function head(kind, c, h, skin) { return `<path d="M20 42 A30 29 0 0 1 80 42 ${JAW[shapeOf(kind, c, h)]}Z" fill="${skin}" ${ink(2)}/>`; }
  const ears = (kind, skin) => kind === "toon" ? both(d => `<circle cx="${50 + d * 31}" cy="48" r="7.5" fill="${skin}" ${ink(2)}/>` + line(`M${50 + d * 31 + d * 2} 45 q${d * 2.5} 3 ${-d} 5`, 1.4)) : kind === "hero" ? both(d => `<path d="M${50 + d * 28} 42 q${d * 9} -3 ${d * 6} 6 q${-d * 1} 8 ${-d * 7} 8z" fill="${skin}" ${ink(2)}/>`) : "";

  // Pointed, layered hair for anime and chibi characters. v is the same number the other hairstyles use.
  function hair(v, col) {
    const p = d => `<path d="${d}" fill="${col}" ${ink(2)}/>`, fringe = p("M18 50 Q13 7 50 5 Q87 7 82 50 Q80 41 75 32 L72 42 L65 27 L60 38 L52 24 L45 38 L37 27 L30 42 L25 32 Q20 41 18 50Z");
    const back = [p("M16 38 Q6 78 12 106 L20 98 L26 106 L31 70 H69 L74 106 L80 98 L88 106 Q94 78 84 38Z"), p("M21 24 Q-6 26 -6 62 Q-4 84 6 94 L8 82 L15 88 Q12 66 24 46Z") + p("M79 24 Q106 26 106 62 Q104 84 94 94 L92 82 L85 88 Q88 66 76 46Z"), "", p("M70 12 Q106 14 100 60 Q99 80 88 92 L88 80 L80 86 Q88 60 74 40Z"), p("M15 38 Q10 66 17 76 L25 70 L30 77 H70 L75 70 L83 76 Q90 66 85 38Z")][v];
    const front = v === 2 ? p("M19 50 L11 39 L17 34 L6 23 L19 21 L13 6 L30 11 L34 -5 L46 6 L58 -7 L62 8 L79 1 L77 15 L93 15 L83 29 L90 38 L81 50 L76 33 L70 42 L64 28 L56 40 L50 25 L42 40 L36 28 L29 42 L24 33Z")
      : v === 4 ? p("M18 48 Q12 5 50 5 Q89 6 82 52 Q81 38 72 26 Q62 38 35 38 Q46 33 50 24 Q36 35 24 36 Q20 41 18 48Z") : fringe;
    return { back, front: front + `<path d="M29 19 Q48 9 70 18 L68 22 Q49 14 31 23Z" fill="#fff" opacity=".38"/>` };
  }
  const shade = hex => "#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.86).toString(16).padStart(2, "0")).join("");
  /** The eyes, nose and mouth. y is the height of the eyes; snout is true for animals, which have their own nose. */
  function draw(kind, mood, y, act, o) { return FACE[kind](mood, y, act, { skin: o.skin, human: o.human, snout: o.snout, iris: IRIS[(o.h >>> 14) % IRIS.length], nose: o.human ? shade(o.skin) : o.skin, brow: kind !== "toon" && o.human && o.hair ? shade(shade(o.hair)) : K }); }
  /** The grown-up body, 100 x 130 like the rest. The head is drawn separately, at two thirds of its usual size. */
  function body(h, wear, skin) {
    const s = `stroke="${K}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"`, p = (d, f) => `<path d="${d}" fill="${f}" ${s}/>`, v = (h >>> 20) % 4;
    const legs = ["#2b2e45", "#3a3346", "#26364a", "#443a36"][(h >>> 22) % 4], under = ["#f1eee8", "#22222f", "#c9cede", "#f1eee8"][(h >>> 24) % 4], dark = shade(wear), hem = v === 2 ? 102 : 88;
    const arms = both(d => { const x = a => 50 + d * a; return p(`M${x(16)} 55 Q${x(23)} 57 ${x(25)} 70 L${x(27)} 88 Q${x(24)} 91 ${x(20.5)} 89 L${x(15)} 68Z`, wear) + `<path d="M${x(26.6)} 89 q${d * 1.4} 5 ${-d * 1.6} 7.5 q${-d * 3.6} .8 ${-d * 4} -3 l${d * 0.4} -4.5z" fill="${skin}" ${s}/>`; });
    const shoes = both(d => p(`M${50 + d * 3.5} 123 h${d * 8} q${d * 5} .6 ${d * 5} 4.5 h${-d * 13}z`, "#1c1b29"));
    let t = p("M38 84 L37 124 H47.5 L50 96 L52.5 124 H63 L62 84Z", legs) + shoes + `<path d="M45 40 h10 v13 q-5 5 -10 0z" fill="${skin}" ${s}/><path d="M45 47 q5 4 10 0 v3 q-5 4 -10 0z" fill="${K}" opacity=".22"/>` + arms;
    const shell = p(`M44 50.5 L33.5 55 Q31.5 57 32.5 62 L36 78 L${v === 2 ? 32 : 35} ${hem} Q50 ${hem + 3} ${v === 2 ? 68 : 65} ${hem} L64 78 L67.5 62 Q68.5 57 66.5 55 L56 50.5 Q50 57 44 50.5Z`, wear);
    t += shell;
    if (v === 0) t += p("M45 51 L50 58 L55 51 L54.5 89.5 H45.5Z", under) + p("M44 50 L40 55 L47 70 L50 59Z", dark) + p("M56 50 L60 55 L53 70 L50 59Z", dark);                   // open jacket
    if (v === 1) t += p("M42 50 Q40 57 50 62 Q60 57 58 50 Q50 58 42 50Z", dark) + line("M47 61 v8 M53 61 v8", 1.2, "#fff") + line("M41 76 h18 l3 9 M41 76 l-3 9", 1.3);                       // hoodie
    if (v === 2) t += p("M44 50 L38 54 L45 66 L50 58Z", dark) + p("M56 50 L62 54 L55 66 L50 58Z", dark) + line("M50 58 V103", 1.4) + p("M35.5 77 H64.5 V82 H35.5Z", "#2a2230") + `<rect x="47.5" y="76" width="5" height="7" rx="1" fill="#d8b25a"/>`;   // long coat
    if (v === 3) t += p("M43.5 50.5 Q50 59 56.5 50.5 L58 53 Q50 63 42 53Z", dark) + line("M36 64 L64 64 M36.5 68 L63.5 68", 2.2, under);                                                 // striped jumper
    // one light, from the upper left: the far side of everything falls into shadow
    return t + `<path d="M56 52 L66.5 55 Q68.5 57 67.5 62 L64 78 L${v === 2 ? 68 : 65} ${hem} Q60 ${hem + 2} 56 ${hem + 2} Q61 70 56 52Z M66 55 Q73 57 75 70 L77 88 Q75 90 73 90 L69 70Z M57 ${hem + 2} L58 124 H63 L62.5 ${hem + 1}Z" fill="#14122c" opacity=".24"/>`;
  }
  return { KINDS, SHAPES, MATCH, START, of, tall, body, head, ears, hair, draw };
})();
