// The little drawing behind every choice in the video studio: one place (hills, a lighthouse, a balloon), drawn
// in each style and moved by each camera. It shows what a choice means. It is never offered as a finished clip.
const Scenes = (function () {
  "use strict";
  const LOOK = {
    film:     { n: "Live film",     sky: ["#f3b06a", "#6f7f9f"], sun: "#ffe9b8", far: "#6d6f86", mid: "#4d5162", near: "#23262f", wall: "#e9dcc8", roof: "#8c3b2e", ball: "#c2543c", band: "#f0d9ae", soft: 1 },
    toon3d:   { n: "3D cartoon",    sky: ["#58b6f5", "#d5f1ff"], sun: "#fff3a6", far: "#8fd2a0", mid: "#58b877", near: "#2f9560", wall: "#fff6e6", roof: "#ff6b5b", ball: "#ff8a3c", band: "#ffd75e", round: 1 },
    anime:    { n: "Anime",         sky: ["#2f6fd6", "#a9e2ff"], sun: "#ffffff", far: "#6fa7d8", mid: "#4fa36b", near: "#24744d", wall: "#ffffff", roof: "#e2483d", ball: "#f0476b", band: "#ffffff", cloud: 1 },
    comic:    { n: "Comic book",    sky: ["#ffd22e", "#ffd22e"], sun: "#ffffff", far: "#19a7dc", mid: "#0f7fb8", near: "#0b4f86", wall: "#ffffff", roof: "#e8193c", ball: "#e8193c", band: "#ffffff", ink: "#111", w: 1.6, dots: 1 },
    clay:     { n: "Clay",          sky: ["#e9c9ae", "#f4e2cf"], sun: "#f7c65a", far: "#b7c08a", mid: "#94a868", near: "#6d8650", wall: "#f2e6d2", roof: "#c4593d", ball: "#d9794e", band: "#f0c77c", round: 1, lump: 1 },
    paper:    { n: "Cut paper",     sky: ["#f7e6d0", "#f7e6d0"], sun: "#f5a65b", far: "#e7b98c", mid: "#c97b5a", near: "#7f4a4d", wall: "#fff8ec", roof: "#3f5f73", ball: "#3f7f86", band: "#f5d08a", lift: 1 },
    felt:     { n: "Felt",          sky: ["#8fb6c4", "#8fb6c4"], sun: "#f3d27a", far: "#a9b884", mid: "#7f9b62", near: "#56764a", wall: "#f3ead9", roof: "#b5473f", ball: "#c9683f", band: "#ecc777", stitch: 1 },
    water:    { n: "Watercolour",   sky: ["#cfe4ec", "#f7efe2"], sun: "#f6cf8f", far: "#a7c3cf", mid: "#8db39b", near: "#5e8f7c", wall: "#fbf4e8", roof: "#cf7a63", ball: "#d98a6c", band: "#f1d3a2", bleed: 1 },
    pixel:    { n: "Pixel art",     sky: ["#3b3b98", "#f78fb3"], sun: "#ffe66d", far: "#574b90", mid: "#38ada9", near: "#1e6f6b", wall: "#f5f6fa", roof: "#eb4d4b", ball: "#f0932b", band: "#ffe66d", pixel: 1 },
    neon:     { n: "Neon night",    sky: ["#0a0620", "#2a0f45"], sun: "#ff5fd2", far: "#1a0b38", mid: "#120828", near: "#0a0518", wall: "#1c0d3a", roof: "#1c0d3a", ball: "#1c0d3a", band: "#38f3ff", ink: "#38f3ff", ink2: "#ff5fd2", w: 1.3, glow: 1 },
    mono:     { n: "Black &amp; white", sky: ["#8d8d8d", "#d9d9d9"], sun: "#ffffff", far: "#777777", mid: "#484848", near: "#161616", wall: "#f1f1f1", roof: "#222222", ball: "#333333", band: "#dddddd", soft: 1 },
    hologram: { n: "Hologram",      sky: ["#000208", "#000208"], sun: "none", far: "none", mid: "none", near: "rgba(64,224,255,.1)", wall: "rgba(64,224,255,.16)", roof: "rgba(64,224,255,.3)", ball: "rgba(64,224,255,.22)", band: "rgba(255,255,255,.35)", ink: "#5ee6ff", w: 1, glow: 1, scan: 1 }
  };
  let n = 0;
  /** One drawing, 160 by 90. The balloon is its own group, so a following camera can keep hold of it. */
  function draw(key) {
    const s = LOOK[key] || LOOK.film, id = "s" + (++n), ink = s.ink ? `stroke="${s.ink}" stroke-width="${s.w}" stroke-linejoin="round"` : "", ink2 = s.ink2 ? `stroke="${s.ink2}" stroke-width="${s.w}" stroke-linejoin="round"` : ink;
    const round = c => s.round ? `url(#${id}${c})` : s[c], sew = s.stitch ? `stroke="#fff" stroke-opacity=".75" stroke-width=".8" stroke-dasharray="2.6 2"` : "";
    const f = s.lift ? `filter="url(#${id}l)"` : s.bleed ? `filter="url(#${id}b)"` : s.lump ? `filter="url(#${id}c)"` : s.glow ? `filter="url(#${id}g)"` : "";
    const vol = c => `<radialGradient id="${id}${c}" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".22" stop-color="${s[c]}"/><stop offset="1" stop-color="${s[c]}" stop-opacity=".82"/></radialGradient>`;
    return `<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" ${s.pixel ? 'data-px="1"' : ""}><defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${s.sky[0]}"/><stop offset="1" stop-color="${s.sky[1]}"/></linearGradient>
      ${s.round ? vol("ball") + vol("near") : ""}${s.lift ? `<filter id="${id}l" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.8" stdDeviation="1.3" flood-color="#3a1d14" flood-opacity=".5"/></filter>` : ""}
      ${s.bleed ? `<filter id="${id}b" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="6"/><feGaussianBlur stdDeviation=".5"/></filter>` : ""}
      ${s.lump ? `<filter id="${id}c" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="4"/></filter>` : ""}
      ${s.glow ? `<filter id="${id}g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.4" result="a"/><feMerge><feMergeNode in="a"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` : ""}
      ${s.dots ? `<pattern id="${id}d" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".95" fill="#f5871f"/></pattern>` : ""}${s.scan ? `<pattern id="${id}n" width="4" height="2.4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" opacity=".5"/></pattern>` : ""}</defs>
      <g class="sc-all"><rect x="-80" y="-60" width="320" height="220" fill="url(#${id}s)"/>${s.dots ? `<rect x="-80" y="-60" width="320" height="220" fill="url(#${id}d)"/>` : ""}
      <circle cx="122" cy="24" r="11" fill="${s.sun}" ${f} ${s.ink2 ? ink2 : ""}/>${s.cloud ? `<path fill="#fff" opacity=".95" d="M-10 52q6-13 19-9 5-15 21-10 13-8 21 5 14-3 16 10l4 8H-10z"/>` : ""}
      <g ${f}><path fill="${s.far}" ${ink} ${sew} d="M-80 62Q-30 38 14 56T96 48T240 60V160H-80z"/></g>
      <g ${f}><path fill="${s.mid}" ${ink2} ${sew} d="M-80 74Q-20 54 40 67T132 60T240 70V160H-80z"/></g>
      <g ${f} ${ink}><path fill="${s.wall}" ${sew} d="M113 65l2.4-28h9.2l2.4 28z"/><path fill="${s.roof}" d="M113.5 37l6.5-8 6.5 8z"/><path fill="${s.roof}" stroke="none" d="M114.6 47h10.8l.5 6h-11.8z"/></g>
      <g ${f}><path fill="${round("near")}" ${ink} ${sew} d="M-80 88Q-10 70 50 80T240 82V170H-80z"/></g></g>
      <g class="sc-sub" ${f}><g ${ink}><path fill="none" stroke="${s.ink || "#5b4636"}" stroke-width="${s.ink ? s.w : .8}" d="M42 45l5 11M62 45l-5 11"/><circle cx="52" cy="32" r="17" fill="${round("ball")}" ${sew}/><path fill="${s.band}" fill-opacity="${s.round ? .75 : 1}" d="M45.5 16.4q-5 15.6 0 31.4 6.5 2.4 13 0 5-15.8 0-31.4-6.5-2.4-13 0z"/><rect x="46.5" y="55.5" width="11" height="8" rx="1.6" fill="${s.roof}"/></g></g>
      ${s.soft ? `<path fill="#000" opacity=".42" d="M-10 92Q4 66 22 80T40 92z"/>` : ""}${s.scan ? `<rect x="-80" y="-60" width="320" height="220" fill="url(#${id}n)"/>` : ""}</svg>`;
  }
  /** Pixel art really is drawn small and enlarged. */
  function pixels(root) {
    root.querySelectorAll('svg[data-px="1"]').forEach(v => {
      v.removeAttribute("data-px"); const i = new Image(); i.onload = () => { const c = document.createElement("canvas"); c.width = 48; c.height = 27; c.getContext("2d").drawImage(i, 0, 0, 48, 27); c.className = "sc-px"; c.setAttribute("aria-hidden", "true"); v.replaceWith(c); };
      const k = v.cloneNode(true); k.setAttribute("xmlns", "http://www.w3.org/2000/svg"); k.setAttribute("width", 480); k.setAttribute("height", 270); i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(k.outerHTML);
    });
  }
  return { LOOK, draw, pixels };
})();
