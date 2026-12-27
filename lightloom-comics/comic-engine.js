// Light Loom Comics: the writing engine.
// Turns a book chapter, pasted story or idea into scenes, a comic script and pages. It is rules and
// templates: no AI and no network. fromAI only tidies a story that api/story.php has already fetched. js in comic-studio.js draws what this returns.
const ComicEngine = (function () {
  "use strict";

  // ---------- Small tools ----------
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {   // mulberry32: same seed, same story, so a saved project never changes by itself
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const words = s => (String(s).match(/\S+/g) || []);
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wordRe = (s, f) => new RegExp("(^|[^A-Za-z])" + reEsc(s) + "(?![A-Za-z])", f || "");

  // ---------- The three styles ----------
  // unit is what one drawn page is called; jp says whether sound effects are Japanese
  const STYLES = {
    comic: { label: "Comics", unit: "Page", maxPanels: 6, rtl: false, jp: false,
      blurb: "Bold colour pages with captions and big sound effects.",
      tip: "Read each page left to right, then down, like an American comic book." },
    anime: { label: "Anime", unit: "Storyboard", maxPanels: 5, rtl: false, jp: true,
      blurb: "An episode script with numbered cuts, timings and music.",
      tip: "Anime scripts count in cuts. Each cut is one camera shot, with a rough time in seconds." },
    manga: { label: "Manga", unit: "Page", maxPanels: 6, rtl: true, jp: true,
      blurb: "Black and white pages, read right to left.",
      tip: "Manga is read right to left: start at the top RIGHT panel of every page." },
    webtoon: { label: "Webtoons", unit: "Strip", maxPanels: 3, rtl: false, jp: false,
      blurb: "One long strip to scroll down on a phone.",
      tip: "Webtoons are one panel wide. Keep scrolling: the space between panels is the pause." },
    motion: { label: "Motion Comics", unit: "Page", maxPanels: 6, rtl: false, jp: false,
      blurb: "Your comic plays like a little film, with voices, music and sound.",
      tip: "Every panel here is one moving shot. Open the Motion Comic tab to watch it." },
    kids: { label: "Kids", unit: "Page", maxPanels: 4, rtl: false, jp: false,
      blurb: "Big bright panels with short, easy words.",
      tip: "Four panels or fewer on a page keeps it easy to follow for younger readers." }
  };
  // motion comics use the comic-book art; every other type has its own
  const artStyle = style => style === "motion" ? "comic" : style;
  const jp = style => !!(STYLES[style] || {}).jp;
  const LENGTHS = { short: { label: "Short", scenes: 3 }, medium: { label: "Medium", scenes: 6 }, long: { label: "Long", scenes: 8 } };

  // ---------- Places ----------
  // bg names a drawn background in js/comic-studio.js.
  const PLACES = [
    { k: "castle", int: true, w: "castle|palace|throne|tower|dungeon" },
    { k: "school", int: true, w: "school|classroom|schoolroom|gym|playground|dojo" },
    { k: "space", int: false, w: "space|space station|spaceship|planet|moon base|asteroid|galaxy" },
    { k: "cave", int: true, w: "cave|cavern|tunnel|burrow|rabbit-hole|well|hole|mine" },
    { k: "sea", int: false, w: "sea|ocean|beach|shore|ship|boat|deck|island|harbour|harbor|raft|lagoon" },
    { k: "forest", int: false, w: "forest|wood|woods|jungle|trees" },
    { k: "garden", int: false, w: "garden|orchard|park|lawn|yard|courtyard" },
    { k: "snow", int: false, w: "mountain|mountains|snow|ice|glacier|alps|peak" },
    { k: "river", int: false, w: "river|stream|creek|bridge|lake|pond|pool|bank" },
    { k: "shop", int: true, w: "shop|bakery|store|cafe|café|restaurant|market|inn|library|museum|workshop|laboratory|lab" },
    { k: "city", int: false, w: "city|town|street|streets|village|square|station|rooftop|stadium|arena" },
    { k: "home", int: true, w: "house|home|cottage|kitchen|parlour|parlor|bedroom|nursery|hall|room|study|attic|cellar|stairs|staircase|fireside|hut|cabin" },
    { k: "field", int: false, w: "field|fields|meadow|farm|hill|hillside|road|path|prairie|desert|roadside|country" }
  ];
  PLACES.forEach(p => {
    p.re = new RegExp("\\b(?:in|into|at|to|through|inside|under|on|across|toward|towards|near|by|down|up|round|around|of|from|behind|beside|over|out of|outside)\\s+((?:the|a|an|his|her|their|my|our|this|that)\\s+(?:[a-z-]+\\s+){0,2}?)?((?:" + p.w + "))\\b", "gi");
  });
  function placeOf(k) { return PLACES.find(p => p.k === k) || PLACES[PLACES.length - 1]; }
  // Which place is this text set in? Returns null when the text never says.
  function findPlace(text) {
    let best = null;
    PLACES.forEach(p => {
      p.re.lastIndex = 0;
      let m, n = 0, label = null;
      while ((m = p.re.exec(text))) {
        // "a well" and "a hole" are usually things, not settings, unless somebody goes there
        n++; if (!label && m[1]) label = (m[1].trim().split(/\s+/).slice(1).join(" ") + " " + m[2]).trim();
        if (!label) label = m[2];
      }
      if (n && (!best || n > best.n)) best = { n, key: p.k, int: p.int, label: /^(space|outer space)$/i.test(label) ? "outer space" : /^home$/i.test(label) ? "home" : "the " + label.toLowerCase() };
    });
    return best;
  }
  function findTime(text) {
    const t = text.toLowerCase();
    if (/\b(midnight|night|nights|moonlight|moonlit|starlight)\b/.test(t) && !/\bgood night\b/.test(t)) return "NIGHT";
    if (/\b(evening|sunset|dusk|twilight|supper|bedtime)\b/.test(t)) return "EVENING";
    if (/\b(morning|dawn|sunrise|breakfast)\b/.test(t)) return "MORNING";
    if (/\bafternoon\b/.test(t)) return "AFTERNOON";
    return null;
  }

  // ---------- Moods ----------
  const MOODS = {
    scared:     { re: /\b(afraid|scared|fright\w*|terrif\w*|tremb\w*|shiver\w*|horror|danger\w*|scream\w*|shriek\w*|run away|alarm\w*|worried|nervous\w*)\b/i, face: "scared", music: "low, tense strings that hold their breath", light: "cold blues and long shadows" },
    sad:        { re: /\b(sad\w*|cry|crying|wept|weep\w*|tears?|sob\w*|sigh\w*|lonely|alone|sorry|miserable|unhappy|lost|quiet)\b/i, face: "sad", music: "a slow solo piano", light: "soft greys, the colour drained down" },
    angry:      { re: /\b(angry|anger|furious\w*|rage|roared|growl\w*|shouted|savage\w*|cross|stamp\w*|cruel|wicked)\b/i, face: "angry", music: "fast drums", light: "hot reds with hard edges" },
    surprised:  { re: /\b(suddenly|surpris\w*|astonish\w*|amaz\w*|gasp\w*|startl\w*|what\?!|whoa|all at once|curious\w*|wonder\w*|strange)\b/i, face: "surprised", music: "the music stops dead for one beat", light: "a flash of white behind the character" },
    happy:      { re: /\b(happy|happily|laugh\w*|smil\w*|glad\w*|joy\w*|delight\w*|merr\w*|cheer\w*|danc\w*|grin\w*|hooray|hurrah|thank)\b/i, face: "happy", music: "bright, bouncy strings and a whistle", light: "warm yellow light" },
    determined: { re: /\b(must|will|brave\w*|courage|ready|promise\w*|together|never give up|deep breath|let's go)\b/i, face: "determined", music: "the main theme starts to build", light: "strong side light, bold colour" },
    calm:       { re: /$^/, face: "calm", music: "gentle and simple, just a guitar", light: "soft daylight" }
  };
  function moodOf(text) {
    for (const k of ["scared", "angry", "sad", "happy", "surprised", "determined"]) if (MOODS[k].re.test(text)) return k;
    return "calm";
  }

  // ---------- Sound effects ----------
  // en is for the kids' comic; ro and jp are the genuine Japanese onomatopoeia, always shown
  // with a meaning so a child who cannot read katakana still knows what the sound is.
  const SFX = {
    knock:   { re: /\bknock(s|ed|ing)?\b/i, en: "KNOCK KNOCK!", ro: "KON KON", jp: "コンコン", m: "knocking" },
    crash:   { re: /\b(crash\w*|smash\w*|shatter\w*|topples?|collapses?)\b/i, en: "CRASH!", ro: "GASHAAN", jp: "ガシャーン", m: "a big crash" },
    boom:    { re: /\b(explo\w+|boom\w*|cannon)\b/i, en: "BOOM!", ro: "DOKAAN", jp: "ドカーン", m: "an explosion" },
    splash:  { re: /\b(splash\w*|dive[sd]?|dived|plunge[sd]?)\b/i, en: "SPLASH!", ro: "ZABUUN", jp: "ザブーン", m: "a big splash" },
    slam:    { re: /\b(slam\w*|shut the door|banged)\b/i, en: "SLAM!", ro: "BATAN", jp: "バタン", m: "a door slamming" },
    door:    { re: /\b(opens?|opened) (the|a) (\w+ )?door\b|\bdoor (\w+ )?open(s|ed)\b/i, en: "CREEEAK", ro: "GACHA", jp: "ガチャ", m: "a door opening" },
    thunder: { re: /\bthunder\w*\b/i, en: "RUMBLE!", ro: "GORO GORO", jp: "ゴロゴロ", m: "thunder rolling" },
    rain:    { re: /\b(raining|rained|the rain|pouring)\b/i, en: "PITTER PATTER", ro: "ZAA ZAA", jp: "ザーザー", m: "heavy rain" },
    wind:    { re: /\b(wind|cyclone|gust|storm|breeze)\b/i, en: "WHOOOSH", ro: "HYUUU", jp: "ヒュウウ", m: "wind blowing" },
    fall:    { re: /(?<!eyes? )\b(fell|falls|tumble[sd]?|trips?|tripped)\b(?! (asleep|into a|silent|in love|sick|ill|to|due))/i, en: "THUMP!", ro: "DOSA", jp: "ドサッ", m: "a heavy thud" },
    jump:    { re: /\b(jump\w*|leap\w*|leapt|hop(s|ped)|sprang|springs)\b/i, en: "BOING!", ro: "PYON", jp: "ぴょん", m: "a jump" },
    run:     { re: /\b(ran|runs|running|race[sd]?|rush\w*|dash\w*|hurr(y|ied|ies)|chase[sd]?|charges?)\b/i, en: "ZOOM!", ro: "DA DA DA", jp: "ダダダ", m: "running feet" },
    roar:    { re: /\b(roar\w*|growl\w*|howl\w*)\b/i, en: "ROOOAR!", ro: "GAOOO", jp: "ガオーッ", m: "a roar" },
    bark:    { re: /\b(bark\w*)\b/i, en: "WOOF WOOF!", ro: "WAN WAN", jp: "ワンワン", m: "a dog barking" },
    laugh:   { re: /\b(laugh\w*|giggl\w*|chuckl\w*)\b/i, en: "HA HA HA!", ro: "AHAHA", jp: "アハハ", m: "laughing" },
    cheer:   { re: /\b(cheer\w*|applau\w*|crowd (roars|goes wild))\b/i, en: "HOORAY!", ro: "WAAA", jp: "ワーッ", m: "a crowd cheering" },
    glow:    { re: /\b(glow\w*|lights? up|shin(es|ing)|shone|flash\w*|blazes?)\b/i, en: "SHIIING!", ro: "PIKAA", jp: "ピカーッ", m: "a flash of light" },
    sparkle: { re: /\b(sparkl\w*|glitter\w*|twinkl\w*|magic\w*)\b/i, en: "SPARKLE!", ro: "KIRA KIRA", jp: "キラキラ", m: "sparkling" },
    heart:   { re: /\b(afraid|scared|frightened|terrified|trembl\w*|nervous\w*|heart (beat\w*|pound\w*|thump\w*))\b/i, en: "BA-DUM BA-DUM", ro: "DOKI DOKI", jp: "ドキドキ", m: "a heart beating fast" },
    silence: { re: /\b(silen\w*|goes quiet|stillness)\b/i, en: "...", ro: "SHIIN", jp: "シーン", m: "total silence" },
    stare:   { re: /\b(star(es|ed|ing) at|gazed?)\b/i, en: "STAAARE", ro: "JIII", jp: "じーっ", m: "staring hard" },
    whisper: { re: /\bwhisper\w*\b/i, en: "PSST...", ro: "HISO HISO", jp: "ヒソヒソ", m: "whispering" },
    eat:     { re: /\b(ate(?! no)|eats?|eating|munch\w*|chew\w*|nibbl\w*)\b/i, en: "MUNCH MUNCH", ro: "MOGU MOGU", jp: "モグモグ", m: "munching" },
    sleep:   { re: /\b(asleep|sound sleep|snor\w*|sleeping)\b/i, en: "ZZZZZ", ro: "SUU SUU", jp: "スースー", m: "soft sleeping breaths" },
    shock:   { re: /$^/, en: "OH NO!", ro: "GAAN", jp: "ガーン", m: "total shock" },
    click:   { re: /\b(click\w*|key turns|turned the key)\b/i, en: "CLICK!", ro: "KACHI", jp: "カチッ", m: "a click" },
    rumble:  { re: /\b(rumbl\w*|shak(es|ing)|trembles beneath)\b/i, en: "RUMMMBLE", ro: "GO GO GO", jp: "ゴゴゴゴ", m: "something huge is coming" },
    step:    { re: /\b(tiptoe\w*|creep\w*|crept|walk(s|ed) (up|down|along|over|on))\b/i, en: "TIP TAP", ro: "TOKO TOKO", jp: "トコトコ", m: "little footsteps" }
  };
  function sfxFor(text) { for (const k in SFX) if (SFX[k].re.test(text)) return k; return null; }
  function sfxText(b, style) {
    const s = b.key && SFX[b.key];
    if (!s) return b.text || "";
    return !jp(style) ? s.en : s.ro + " (" + s.jp + ")";
  }

  // ---------- What kind of creature is a character? ----------
  const KINDS = [
    ["cat", "cat|kitten|kitty|tiger|leopard|panther|cheshire"], ["lion", "lion|lioness"],
    ["dog", "dog|puppy|hound|wolf|wolves|cub"], ["rabbit", "rabbit|bunny|hare"], ["bear", "bear|panda|koala|monkey|ape|gorilla"],
    ["mouse", "mouse|mice|rat|mole|hamster|dormouse|hedgehog|squirrel"], ["fox", "fox|raccoon|badger"],
    ["bird", "bird|owl|duck|duckling|hen|cock|goose|eagle|crow|raven|penguin|parrot|stork|swan|swallow|dodo|chicken|sparrow|nightingale"],
    ["dragon", "dragon|crocodile|lizard|dinosaur|snake|serpent"], ["frog", "frog|toad|turtle|tortoise"],
    ["horse", "horse|donkey|ass|pony|mare|mule|unicorn|camel|cow|deer|goat|sheep|lamb"], ["pig", "pig|piglet|elephant|boar|hippo"],
    ["robot", "robot|android|tin woodman|tin man|machine|cyborg"], ["ghost", "ghost|spirit|phantom"],
    ["alien", "alien|martian|monster|slime|octopus|jellyfish"],
    ["royal", "king|queen|prince|princess|emperor|empress|duchess|duke"], ["wizard", "wizard|witch|magician|sorcerer|sorceress|fairy|elf"]
  ].map(k => [k[0], new RegExp("\\b(" + k[1] + ")\\b", "i")]);
  const KIND_NAMES = ["person", "cat", "dog", "rabbit", "bear", "mouse", "fox", "lion", "bird", "dragon", "frog", "horse", "pig", "robot", "ghost", "alien", "royal", "wizard"];
  // people in the free classics whose names or nicknames sound like animals
  const HUMANS = /^(Mowgli|Dickon|Kitty|Black Dog)$/;
  function kindOf(s) { for (const [k, re] of KINDS) if (re.test(s)) return k; return "person"; }

  // ============================================================
  // PART 1: READING PROSE
  // ============================================================

  // The book files keep the printed page's line breaks, so one paragraph arrives as many short
  // "paragraphs". A line break is a real paragraph end only when the next word WOULD have fitted
  // on the line (so the break was on purpose) and the sentence had finished.
  function rejoin(lines) {
    lines = lines.map(l => String(l).replace(/\s+/g, " ").trim()).filter(Boolean)
      .filter(l => !/^\[?illustration\b.*\]?$/i.test(l) && !/^[*\s_~-]+$/.test(l) && !/^\d+$/.test(l));
    // "Chapter V" and the title under it can turn up halfway through a part: make them a paragraph break
    lines = lines.reduce((out, l, i, all) => {
      const bare = /^chapter\s+([ivxlc]+|\d+)\.?$/i;
      if (bare.test(l) || /^chapter\s+([ivxlc]+|\d+)[.:]\s+\S/i.test(l) && l.length < 80) out.push("¶");
      else if (!(i && bare.test(all[i - 1]) && /^[A-Z]/.test(l) && l.length < 55 && !/[.!?,;:"”]$/.test(l) && /^["“‘'A-Z]/.test(all[i + 1] || ""))) out.push(l);
      return out;
    }, []);
    // chapter subtitles and title pages are printed in capitals above the story
    for (let k = 0; k < 12 && lines.length > 12; k++) { const i = lines.slice(0, 12).findIndex(l => /[A-Z]{2}/.test(l) && l === l.toUpperCase() && !/["“]/.test(l)); if (i < 0) break; lines.splice(i, 1); }
    if (!lines.length) return [];
    const lens = lines.map(l => l.length).sort((a, b) => a - b);
    const width = lens[Math.floor(lens.length * 0.95)] || 0;
    const wrapped = width < 90 && lines.length > 12;
    if (!wrapped) return lines.filter(l => l !== "¶");
    const out = [];
    let cur = "";
    lines.forEach((l, i) => {
      if (l === "¶") { if (cur) out.push(cur); cur = ""; return; }
      cur = cur ? cur + " " + l : l;
      const next = lines[i + 1];
      const fits = next && l.length + 1 + next.split(" ")[0].length <= width - 1;
      if (!next || (fits && /[.!?:]["'”’)\]_]*$|["”]$/.test(l))) { out.push(cur); cur = ""; }
    });
    return out;
  }
  // Give every spoken line the same pair of marks, whatever the book uses.
  function straighten(paras) {
    const all = paras.join("\n");
    const dbl = (all.match(/["“]/g) || []).length;
    const sgl = (all.match(/(^|[\s(—-])[‘']\w/gm) || []).length;
    const single = sgl > 4 && sgl > dbl * 3 || (dbl === 0 && sgl > 1);
    return paras.map(p => {
      p = p.replace(/\[[^\]]*\]/g, " ").replace(/_/g, "").replace(/\*+/g, " ").replace(/--+/g, "—").replace(/\s+/g, " ").trim();
      if (single) {
        p = p.replace(/(^|[\s(—])[‘'](?=[\wÀ-ÿ—])/g, "$1“").replace(/([,.!?;:—-])[’'](?![A-Za-z])/g, "$1”").replace(/([a-z])[’'](?=[;:])/g, "$1”");
      } else {
        let open = false;
        p = p.replace(/"/g, (q, i) => {
          const before = p[i - 1];
          const opening = !before || /[\s(—]/.test(before) ? true : !open;
          open = opening; return opening ? "“" : "”";
        });
      }
      return p.replace(/[‘’]/g, "'");
    }).filter(Boolean);
  }
  function headingLike(p) { return words(p).length <= 14 && !/[“”]/.test(p) && (p === p.toUpperCase() || /^(chapter|part|book|stave)\b/i.test(p)); }
  function sentences(s) {
    const safe = s.replace(/\b(Mr|Mrs|Ms|Dr|St|Prof|Capt|Jr|Sr|Mme)\./g, "$1\u0001").replace(/\b([A-Z])\.(?=\s?[A-Z])/g, "$1\u0001");
    return (safe.match(/[^.!?…]+(?:[.!?…]+["”')]*|$)(?=\s|$)|[^.!?…]+$/g) || [safe]).map(x => x.replace(/\u0001/g, ".").trim()).filter(Boolean);
  }

  const VERBS = "said|says|asked|asks|cried|replied|answered|shouted|called|whispered|exclaimed|thought|added|continued|remarked|began|sighed|sobbed|muttered|grumbled|growled|squeaked|screamed|roared|laughed|murmured|repeated|returned|inquired|enquired|observed|declared|demanded|begged|explained|interrupted|suggested|yelled|wondered|gasped|piped|snapped|groaned|breathed|sang|announced|agreed|pleaded|chuckled|giggled|panted|snorted|croaked|whimpered|barked|went on";
  const SHOUT = /cried|shouted|screamed|roared|yelled|exclaimed|called/, SOFT = /whispered|murmured|muttered|breathed|sighed/, THINK = /thought|wondered/;
  const PRON = { he: "m", she: "f", they: "p", it: "n", i: "I", we: "p", who: "x" };
  const DET = /^(the|a|an|his|her|my|our|their|another|this|that|one)$/i;
  const ADJ = /^(old|little|young|poor|good|great|big|small|first|second|third|other|eldest|youngest|white|black|grey|gray|red|wise|wicked|kind|tiny|fat|tall|brave|dear|elder|younger|two|three)$/;
  const STOP = new Set(("a an the and but or so to of in on at by as for from with into upon out up down over if then when while who whom which that this these those he she it they we you i me him her them us his its their my your our not no all any some very too quite rather again once more at last who's was were is are be been had has have did do does would could should might must may can will shall now here there where how why what still only just also both each every such than after before under off away back together aloud eagerly presently myself himself herself itself themselves").split(" "));
  const NOTNAME = new Set(("The A An And But Or So To Of In On At By As For From With If Then When While Who Which That This These Those He She It They We You I Me Him Her His Its Their My Your Our Not No Yes All Any Some Very Oh Ah O Well Now Here There Where How Why What Still Only Just Also Both Each Every Such After Before Under Once Perhaps Come Go Let Do Did Please Never Ever Even Because Though Although Since Until Till Another One Two Three Four Five Six Seven Eight Nine Ten First Next Last At-last Good Dear Poor Old Little Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December Christmas Easter God Heaven Lord English French German Latin Chapter Mr Mrs Miss Sir Madam Ma'am Hullo Hello Hurrah Nothing Everything Everybody Nobody Somebody Something Are Is Was Were Be Will Would Could Should Can May Might Must Shall Have Has Had Look See Tell Think Take Give Soon Suddenly Presently Finally Meanwhile Again Indeed Like More Most Much Many Other Others Same Too Quite Rather Out Up Down Off Over Away North South East West Don't It's I'm I'll I've That's You're What's There's He's She's We're Can't Won't Didn't Let's").split(" "));
  const TITLES = /^(Mr|Mrs|Miss|Ms|Dr|Sir|Lady|Lord|Aunt|Uncle|Captain|Capt|King|Queen|Prince|Princess|Professor|Mother|Father|Grandpa|Grandma|Old|Little|Madame|Cousin)\.?$/;

  const NOTNOUN = /^(went|came|ran|sat|stood|saw|took|got|put|gave|made|said|thought|told|felt|knew|heard|held|kept|left|let|fell|flew|spoke|threw|woke|grew|brought|four|five|six|seven|eight|nine|ten|others|whole|same|next|last|end|time|way|day|night|morning|evening|moment|minute|words|word|thing|things|question|answer|rest|lot|bit|few|voice of)$/;
  const isNoun = c => /^[a-z-]{3,}$/.test(c) && !STOP.has(c) && !NOTNOUN.test(c) && !/(ly|ing|ed)$/.test(c.replace(/^(king|duckling|gosling|bed)$/, "x"));

  // Read a character name from the start of a string: "the White Rabbit, looking", "old woman to".
  function readName(str) {
    const toks = words(str); let i = 0, det = "";
    if (toks[i] && DET.test(toks[i])) { det = toks[i].toLowerCase(); i++; }
    const adj = [];
    while (toks[i] && ADJ.test(toks[i])) { adj.push(toks[i]); i++; }
    const clean = t => t.replace(/[^A-Za-zÀ-ÿ'.-]+$/, "").replace(/'s$/, "");
    const ends = t => /[,;:!?—)”]$/.test(t) || (/\.$/.test(t) && !TITLES.test(t));
    const out = [];
    while (toks[i] && /^[A-ZÀ-Þ]/.test(toks[i])) {
      const c = clean(toks[i]);
      if (!out.length && NOTNAME.has(c) && !TITLES.test(toks[i]) ) break;
      if (/^I('|$)/.test(c)) break;
      out.push(TITLES.test(toks[i]) ? toks[i] : c.replace(/\.$/, "")); i++;
      if (ends(toks[i - 1])) break;
      if (/^of$/.test(toks[i] || "") && /^[A-Z]/.test(toks[i + 1] || "")) { out.push("of"); i++; }
    }
    if (out.length) return { name: out.join(" "), used: i, proper: true };
    if (det && toks[i]) {
      const c = clean(toks[i]).toLowerCase();
      if (isNoun(c)) {
        const c2 = toks[i + 1] && !ends(toks[i]) ? clean(toks[i + 1]).toLowerCase() : "";   // "a cheery voice", "the fairy godmother"
        const two = c2 && c2 === (toks[i + 1] || "").replace(/[^A-Za-z-]+$/, "") && isNoun(c2);
        return { name: cap((adj.join(" ") + " " + c + (two ? " " + c2 : "")).trim()), used: i + (two ? 2 : 1), proper: false };
      }
    }
    return null;
  }

  const V_AFTER = new RegExp("^[\\s,—-]*(" + VERBS + ")\\s+(.+)$", "i");
  const V_PRON = new RegExp("^[\\s,—-]*(he|she|they|it|i|we)\\s+(?:had\\s+)?(?:\\w+ly\\s+)?(" + VERBS + ")\\b(.*)$", "i");
  const V_ANY = new RegExp("\\b(" + VERBS + ")\\b", "i");

  // Look at the words straight after a quotation: "said Alice, looking up" → who, how, and a note.
  function attribAfter(n) {
    const s0 = sentences(n)[0] || n;
    let m = s0.match(V_PRON);
    if (m) return { pron: PRON[m[1].toLowerCase()], verb: m[2].toLowerCase(), rest: m[3], len: s0.length };
    m = s0.match(V_AFTER);
    if (m) {
      const p = m[2].match(/^(he|she|they|it|i|we)\b(.*)$/i);
      if (p) return { pron: PRON[p[1].toLowerCase()], verb: m[1].toLowerCase(), rest: p[2], len: s0.length };
      const nm = readName(m[2]);
      if (nm) return { name: nm, verb: m[1].toLowerCase(), rest: words(m[2]).slice(nm.used).join(" "), len: s0.length };
    }
    const nm = readName(s0);
    if (nm) {
      const after = words(s0).slice(nm.used).join(" ");
      const v = after.match(new RegExp("^(?:\\w+ly\\s+|had\\s+)?(" + VERBS + ")\\b(.*)$", "i"));
      if (v) return { name: nm, verb: v[1].toLowerCase(), rest: v[2], len: s0.length };
    }
    return null;
  }
  // The words before a quotation: "Then the Queen turned and said," / "Meg sighed."
  function attribBefore(n) {
    const ss = sentences(n), last = ss[ss.length - 1] || "";
    const lead = /[,:—]\s*$/.test(last);
    const m = last.match(V_ANY);
    const upto = lead && m ? last.slice(0, m.index) : last;
    const toks = words(upto);
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i].replace(/[^A-Za-z']/g, "");
      const nm = readName(toks.slice(i).join(" "));
      if (nm && (nm.proper || i === 0 || /^(and|then|but|so|when)$/i.test(toks[i - 1]))) return { name: nm, verb: m ? m[1].toLowerCase() : "", weak: !lead || !m, lead };
      if (/^(he|she|they|it|i|we)$/i.test(w)) return { pron: PRON[w.toLowerCase()], verb: m ? m[1].toLowerCase() : "", weak: !lead || !m, lead };
    }
    return null;
  }
  // A short acting note from what is left: "lying on the rug", "in a small voice", "sadly".
  function actingNote(rest) {
    let r = String(rest || "").replace(/^[\s,]+/, "").replace(/[\s,.;:]+$/, "");
    r = r.split(/[;:—]|, and | and then /)[0].trim();
    const n = words(r).length;
    if (!n || n > 9) return "";
    return /^(\w+ing\b|\w+ly\b|with\b|in a\b|in an\b|to (himself|herself|the|his|her|him|them)\b|very \w+ly)/i.test(r) ? r.toLowerCase().replace(/\bi\b/g, "I") : "";
  }

  // Cut a long line down to something that fits a speech bubble, always at a natural pause.
  function trimTo(text, max) {
    text = text.replace(/\s+/g, " ").trim();
    if (words(text).length <= max) return text;
    const ss = sentences(text); let out = "";
    for (const s of ss) { if (words(out + " " + s).length > max) break; out = (out + " " + s).trim(); }
    if (words(out).length >= 3) return out;
    const parts = ss[0].split(/(?<=[,;:—])\s*/); out = "";
    for (const p of parts) { if (words(out + " " + p).length > max) break; out = (out + " " + p).trim(); }
    if (words(out).length < 4) out = words(ss[0]).slice(0, max - 2).join(" ");
    out = out.replace(/[\s,;:—-]+$/, "");
    // never stop on a dangling joining word: "he ran and" reads as a mistake
    for (let i = 0; i < 4 && words(out).length > 4 && STOP.has(words(out).pop().toLowerCase()); i++) out = words(out).slice(0, -1).join(" ");
    out = out.replace(/[\s,;:—-]+$/, "");
    return /[.!?]$/.test(out) ? out : out + "...";
  }

  // "Rabbit took off the covers, and said:" is about to be followed by a bubble, so lose the "and said".
  function dropSaid(t) {
    const m = t.match(new RegExp("^(.*?)(?:,? (?:and|as|but|until|when|then|so))?( (?:he|she|it|they|I|[A-Z][\\w'-]+))?(?: \\w+ly)? (?:" + VERBS + "|saying|calling out|crying)\\b[^.!?]{0,40}[,:—.\\s]*$"));
    if (!m) return t.replace(/[,;:—\s]+$/, "").replace(/([^.!?])$/, "$1.");
    // "When he came back, he said:" leaves half a sentence, so it trails off instead of stopping
    return m[1].replace(/[,;:—\s]+$/, "") + (m[2] ? "..." : ".");
  }

  // Turn one paragraph into units: { q:true, text, who/pron, how, note } for speech, { q:false, text } for telling.
  function readParagraph(p, pi) {
    const segs = [];
    p.split(/(“[^”]*”?)/).forEach(s => {
      if (!s.trim()) return;
      if (s[0] === "“") {
        const t = s.replace(/[“”]/g, "").trim();
        const prev = segs[segs.length - 1];
        // "so-called" words in quotes inside a sentence are not somebody talking
        if (t && words(t).length <= 4 && !/[,.!?—-]$/.test(t) && prev && !prev.q && !/[,:.!?—]\s*$/.test(prev.text)) { prev.text += " '" + t + "' "; prev.open = true; return; }
        if (t) segs.push({ q: true, text: t });
      } else {
        const prev = segs[segs.length - 1];
        if (prev && !prev.q && prev.open) { prev.text += s; prev.open = false; }
        else segs.push({ q: false, text: s });
      }
    });
    const units = []; let speaker = null;
    segs.forEach((s, i) => {
      if (!s.q) {
        let t = s.text.trim();
        if (s.eat) t = t.slice(s.eat).trim();
        sentences(t).forEach(x => { x = x.replace(/^[,;:—\s]+/, ""); if (words(x).length >= 4) units.push({ q: false, text: x, pi }); });
        return;
      }
      const next = segs[i + 1], prev = segs[i - 1];
      let a = next && !next.q ? attribAfter(next.text) : null;
      const leadIn = prev && !prev.q && /[,:—]\s*$/.test(prev.text) && !prev.eat;
      if (a) next.eat = a.len;
      else if (prev && !prev.q && (!speaker || leadIn)) {
        a = attribBefore(prev.text);
        const u = units[units.length - 1];
        if (a && a.lead && u && !u.q) { u.text = dropSaid(u.text); if (words(u.text).length < 4) units.pop(); }
      }
      const last = units[units.length - 1];
      // One speech broken by "said Alice" in the middle is still one speech.
      if (last && last.q && speaker && !leadIn && (!a || (a.name && speaker.name && a.name.name === speaker.name.name)) && (/,$/.test(last.text) || words(last.text + s.text).length <= 30)) {
        const stopped = prev && !prev.q && /[.!?]\s*$/.test(prev.text);
        last.text = (stopped ? last.text.replace(/,$/, ".") : last.text) + " " + s.text; return;
      }
      const src = a || speaker;
      const u = { q: true, text: s.text, pi, src: src || null, note: a ? actingNote(a.rest) : "" };
      const v = (a && a.verb) || "";
      u.how = THINK.test(v) ? "thinks" : SHOUT.test(v) ? "shouts" : SOFT.test(v) ? "whispers" : "says";
      if (src) speaker = { name: src.name, pron: src.pron, weak: src.weak };
      units.push(u);
    });
    return units.map(u => { if (!u.q) { if (/[,:]$/.test(u.text)) u.text = dropSaid(u.text); else if (!/[.!?…"')”]$/.test(u.text)) u.text = u.text.replace(/[;—-]+$/, "") + "..."; } else u.text = u.text.replace(/,$/, ".").replace(/[—-]$/, "—"); return u; });
  }

  // ---------- Who is in this story? ----------
  // Every stretch of the book around a name, so a long book can be asked "what is Toto?" quickly.
  function near(name, book) {
    const bits = [];
    for (let i = book.indexOf(name); i >= 0 && bits.length < 300; i = book.indexOf(name, i + name.length)) bits.push(book.slice(Math.max(0, i - 50), i + 110));
    return bits.join("\n");
  }
  function findCast(units, text, book) {
    const seen = {};   // name → { n, speaks, m, f }
    const add = (n, k) => { n = n.replace(/\.$/, ""); const c = seen[n] || (seen[n] = { name: n, n: 0, speaks: 0, m: 0, f: 0 }); c[k]++; return c; };
    units.forEach(u => { if (u.q && u.src && u.src.name && !u.src.weak) add(u.src.name.name, "speaks"); });
    // Names in the telling: capitalised in the MIDDLE of a sentence, and seen doing something.
    const telling = units.filter(u => !u.q).map(u => u.text);
    const whole = telling.join(" ");
    telling.forEach(s => {
      const re = /[a-z,;'] ((?:(?:Mr|Mrs|Miss|Dr|Sir|Lady|Aunt|Uncle|Captain|King|Queen|Prince|Princess)\.? )?[A-Z](?=[A-Za-z]*[a-zà-ÿ])[A-Za-zà-ÿ'-]+(?: [A-Z](?=[A-Za-z]*[a-zà-ÿ])[A-Za-zà-ÿ'-]+){0,2})/g; let m;
      while ((m = re.exec(s))) {
        const n = m[1].replace(/'s?$/, "").replace(/'s /, " ");
        if (NOTNAME.has(n.split(" ")[0]) && !TITLES.test(n.split(" ")[0])) continue;
        if (NOTNAME.has(n)) continue;
        add(n, "n");
      }
    });
    const acts = n => new RegExp("\\b" + reEsc(n) + "\\s+(?:\\w+ly\\s+)?(?:was|had|is|has|went|came|ran|sat|stood|took|saw|made|felt|knew|thought|began|\\w+ed)\\b").test(whole);
    const placey = n => { const a = (whole.match(new RegExp("\\b(?:in|at|to|from|of|near) " + reEsc(n) + "\\b", "g")) || []).length; const b = (whole.match(new RegExp("\\b" + reEsc(n) + "\\b", "g")) || []).length; return a > b * 0.6; };
    let list = Object.values(seen).filter(c => c.speaks || (c.n >= 2 && acts(c.name) && !placey(c.name)));
    // "Rabbit" and "White Rabbit" are one character; "Mr. Darling" and "Mrs. Darling" are not.
    const alias = {};
    list.sort((a, b) => words(a.name).length - words(b.name).length).forEach(c => {
      if (c.gone || /^(Mr|Mrs|Miss)\b/.test(c.name)) return;
      const long = list.filter(d => d !== c && !d.gone && d.name.length > c.name.length && !/^(Mr|Mrs|Miss)\b/.test(d.name) && !/ of /.test(d.name) &&
        (/[ -]$/.test(d.name.slice(0, -c.name.length)) && d.name.toLowerCase().endsWith(c.name.toLowerCase()) || d.name.toLowerCase().startsWith(c.name.toLowerCase() + " ")));
      if (long.length === 1) {   // keep whichever form the book uses most: "Wendy", not "Wendy Moira Angela"
        const d = long[0], keepShort = c.speaks * 2 + c.n > d.speaks * 2 + d.n, a = keepShort ? d : c, k = keepShort ? c : d;
        alias[a.name] = k.name; k.speaks += a.speaks; k.n += a.n; a.gone = true;
      }
    });
    list = list.filter(c => !c.gone);
    Object.keys(alias).forEach(a => { while (alias[alias[a]]) alias[a] = alias[alias[a]]; });
    // He or she? Count the pronouns in sentences that mention only this character.
    telling.forEach((s, i) => {
      const here = list.filter(c => wordRe(c.name, "i").test(s) || Object.keys(alias).some(a => alias[a] === c.name && wordRe(a).test(s)));
      if (here.length !== 1) return;
      const t = " " + s + " " + (/^(He|She)\b/.test(telling[i + 1] || "") ? telling[i + 1].split(" ")[0] : "") + " ";
      here[0].m += (t.match(/\b(he|his|him|himself)\b/gi) || []).length;
      here[0].f += (t.match(/\b(she|her|hers|herself)\b/gi) || []).length;
    });
    list.forEach(c => {
      if (/\b(mr|sir|king|prince|father|uncle|man|boy|grandpa|lord|captain|husband|brother|son)\b/i.test(c.name)) c.m += 50;
      if (/\b(mrs|miss|lady|queen|princess|mother|aunt|woman|girl|grandma|madame|wife|sister|daughter)\b/i.test(c.name)) c.f += 50;
      c.sex = c.m > c.f ? "m" : c.f > c.m ? "f" : "";
      c.kind = HUMANS.test(c.name) ? "person" : kindOf(c.name);
      if (c.kind === "person" && !HUMANS.test(c.name)) {   // "a little black dog named Toto", "Toto was a dog"
        // Royalty and ghosts are never guessed this way ("the Doctor, the King and Jip" is a list), and a
        // wizard needs saying twice. A word after the name must have a capital: "Pooh Bear", not "Peter crow".
        const facts = near(c.name, text) + "\n" + near(c.name, book || ""), n = reEsc(c.name);
        for (const [k, re] of KINDS) {
          if (k === "royal" || k === "ghost") continue;
          const w = re.source.replace(/^\\b\(/, "").replace(/\)\\b$/, ""), some = "( [a-z]+){0,2} (" + w + ")\\b";
          const hits = (facts.match(new RegExp("\\b(" + w + ")\\b,? (named|called) " + n + "\\b|\\b" + n + "(,| was| is) (a|an|the|her|his)" + some + "|\\b" + n + " was [a-z ]{0,20}; s?he was an?" + some, "gi")) || []).length +
            (/^(mother|father|mrs?|miss|aunt|uncle)\b/i.test(c.name) ? 0 : (facts.match(new RegExp("\\b" + n + " (" + w.replace(/(^|\|)([a-z])/g, (m, a, b) => a + b.toUpperCase()) + ")\\b", "g")) || []).length);
          if (hits >= (k === "wizard" ? 2 : 1)) { c.kind = k; break; }
        }
      }
    });
    list.sort((a, b) => (b.speaks * 2 + b.n) - (a.speaks * 2 + a.n));
    return { list, alias };
  }

  // Decide who says each line. Anything we have to guess is marked `unsure`, and the studio asks.
  function assignSpeakers(units, cast) {
    const byName = n => { n = n.replace(/\.$/, ""); const r = cast.alias[n] || n; return cast.list.find(c => c.name === r) || null; };
    let recent = [];   // most recent first
    const touch = c => { if (c) recent = [c].concat(recent.filter(x => x !== c)).slice(0, 5); };
    let lastPi = -1, lastWho = null, prevWho = null;
    units.forEach(u => {
      if (!u.q) {
        // the first character named in a sentence is usually the one doing it
        const found = cast.list.map(c => ({ c, i: u.text.search(wordRe(c.name, "i")) })).filter(x => x.i >= 0).sort((a, b) => b.i - a.i);
        found.forEach(x => touch(x.c));
        return;
      }
      let who = null, unsure = false;
      const s = u.src;
      if (s && s.name) { who = byName(s.name.name); unsure = !!s.weak; }
      if (!who && s && s.pron === "I") who = cast.me || (cast.me = { name: "Narrator", me: true, kind: "person", speaks: 1, n: 0, sex: "" });
      else if (!who && s && (s.pron === "m" || s.pron === "f")) {
        const other = s.pron === "m" ? "f" : "m";
        who = recent.find(c => c.sex === s.pron) || recent.find(c => c.sex !== other && !c.me) || null;
        unsure = !who || who.sex !== s.pron || recent.slice(0, 3).filter(c => c.sex === s.pron).length > 1;   // two "he"s in the room
      }
      if (!who) {
        unsure = true;
        if (u.pi === lastPi) who = lastWho;
        else if (prevWho && prevWho !== lastWho) who = prevWho;                       // two people taking turns
        else who = recent.find(c => c !== lastWho) || null;
      }
      u.who = who; u.unsure = unsure || !who;
      if (who !== lastWho) { prevWho = lastWho; lastWho = who; }
      lastPi = u.pi; touch(who);
    });
  }

  const DOING = /\b(ran|run|jumped|leapt|fell|threw|caught|climbed|opened|looked|turned|stood|sat|walked|flew|grabbed|pulled|pushed|carried|swam|hid|found|picked|shook|kissed|hugged|followed|chased|crept|rushed|danced|broke|cut|held|dropped|knocked|laughed|cried|stopped|entered|came|went|took|gave|put|saw|heard|waved|pointed|bowed|nodded|smiled|lifted|crawled|dragged|swallowed|ate|drank|began|started)\b/i;
  const V_TAIL = new RegExp("\\b(" + VERBS + ")(?: \\w+){0,2}[.:,]$", "i");   // "...as Jo said sadly."
  function scoreTelling(u, cast) {
    const n = words(u.text).length; let s = 0;
    if (DOING.test(u.text)) s += 2;
    if (cast.list.slice(0, 10).some(c => wordRe(c.name, "i").test(u.text))) s += 2;
    if (moodOf(u.text) !== "calm") s += 1;
    if (sfxFor(u.text)) s += 1;
    if (findPlace(u.text)) s += 0.5;
    if (n > 30) s -= 1.5; if (n > 45) s -= 2; if (n < 6) s -= 1;
    if (/\b(would have|could have|might have|had been|in fact|that is to say|of course)\b/i.test(u.text)) s -= 1;
    if (/^(And|But|So|For|Which|Or|Nor|It|This|That)\b/.test(u.text)) s -= 0.7;
    if (/^[a-z(]/.test(u.text)) s -= 3;
    if (V_TAIL.test(u.text)) s -= 1.5;
    return s;
  }
  function scoreLine(u) {
    const n = words(u.text).length; let s = 1;
    if (n >= 3 && n <= 20) s += 1; if (n > 45) s -= 1;
    if (/[!?]/.test(u.text)) s += 0.6;
    s += u.unsure ? -0.7 : 1;
    return s;
  }

  function fromProse(opts) {
    const raw = Array.isArray(opts.text) ? opts.text : String(opts.text || "").replace(/\r/g, "").split(/\n+/);
    let paras = straighten(rejoin(raw));
    while (paras.length > 1 && headingLike(paras[0])) paras.shift();
    paras = paras.filter(p => !headingLike(p) || words(p).length > 8 && p !== p.toUpperCase());
    if (paras.length && /^[a-z]/.test(paras[0]) && paras.length > 3) {   // some book parts begin mid-sentence
      const ss = sentences(paras[0]); ss.shift(); if (ss.length) paras[0] = ss.join(" "); else paras.shift();
    }
    // "...and she said:" at the end of one paragraph belongs with the speech that opens the next
    paras = paras.reduce((out, p) => { const l = out.length - 1; if (l >= 0 && /[,:]$/.test(out[l]) && p[0] === "“") out[l] += " " + p; else out.push(p); return out; }, []);
    const once = paras.slice(0, 2).join(" ").indexOf("Once upon a time");   // skip printers' notes before the story
    if (once > 0 && once < 500) { while (paras.length > 1 && paras[0].indexOf("Once upon a time") < 0) paras.shift(); paras[0] = paras[0].slice(paras[0].indexOf("Once upon a time")); }
    const text = paras.join("\n");
    const total = words(text).length;
    if (total < 25) return { error: "That is a little too short to make scenes from. Try a paragraph or two, or use the Idea tab for a single sentence." };

    const units = []; paras.forEach((p, i) => readParagraph(p, i).forEach(u => units.push(u)));
    const cast = findCast(units, (opts.title || "") + ". " + text, String(opts.book || "").replace(/\s+/g, " "));
    assignSpeakers(units, cast);

    // Cut the chapter into scenes: roughly equal shares, nudged to where the story itself moves on.
    const want = Math.max(1, Math.min(LENGTHS[opts.length || "medium"].scenes, Math.floor(units.length / 5) || 1, Math.ceil(total / 60)));
    const MOVE = /^(The next|Next|Then|After|At last|Presently|Soon|Suddenly|Meanwhile|One (day|morning|evening|night)|When|By and by|Just then|That (night|evening|morning|day)|In the morning)\b/;
    const cuts = [0];
    for (let k = 1; k < want; k++) {
      const ideal = Math.round(units.length * k / want), span = Math.floor(units.length / want / 3);
      let best = ideal, bs = -99;
      for (let i = Math.max(cuts[k - 1] + 3, ideal - span); i <= Math.min(units.length - 3, ideal + span); i++) {
        const u = units[i], newPara = u.pi !== units[i - 1].pi;
        const sc = (newPara ? 1 : 0) + (!u.q ? 1 : 0) + (!u.q && MOVE.test(u.text) ? 2 : 0) + (findPlace(u.text) ? 0.5 : 0) - Math.abs(i - ideal) / (span + 1);
        if (sc > bs) { bs = sc; best = i; }
      }
      cuts.push(best);
    }
    let place = null, time = null;
    const used = new Set();
    const scenes = cuts.map((from, si) => {
      const part = units.slice(from, cuts[si + 1] || units.length);
      const ptext = part.filter(u => !u.q).map(u => u.text).join(" ");
      place = findPlace(ptext) || place || findPlace(text) || { key: "field", int: false, label: "the world of the story" };
      time = findTime(ptext) || time || "DAY";
      // The best stretch of consecutive moments keeps a conversation in one piece.
      const sc = part.map(u => u.q ? scoreLine(u) : scoreTelling(u, cast));
      const W = 9; let best = 0, bs = -1e9;
      for (let i = 0; i <= Math.max(0, part.length - W); i++) {
        let t = 0; for (let j = i; j < Math.min(part.length, i + W); j++) t += sc[j];
        if (t > bs) { bs = t; best = i; }
      }
      const pick = new Set();
      const win = part.map((u, i) => i).filter(i => i >= best && i < best + W);
      const lines = win.filter(i => part[i].q).slice(0, 6);
      lines.forEach(i => pick.add(i));
      win.filter(i => !part[i].q).sort((a, b) => sc[b] - sc[a]).slice(0, lines.length > 2 ? 3 : 5).forEach(i => pick.add(i));
      // open on something to look at, and end the last scene the way the book does
      const firstTell = part.findIndex((u, i) => !u.q && sc[i] > 0); if (firstTell >= 0 && ![...pick].some(i => i <= firstTell && !part[i].q)) pick.add(firstTell);
      if (si === cuts.length - 1) { for (let i = part.length - 1; i >= 0; i--) if (!part[i].q && sc[i] > -1) { pick.add(i); break; } }
      const beats = [];
      [...pick].sort((a, b) => a - b).forEach(i => {
        const u = part[i];
        if (u.q) {
          if (u.who) used.add(u.who);
          beats.push({ t: "line", who: u.who ? u.who.name : "", how: u.how, note: u.note || "", text: cap(trimTo(u.text, 20)), unsure: u.unsure || undefined });
        } else {
          const t = cap(trimTo(u.text, 26));
          const setting = !DOING.test(t) || (beats.length === 0 && (MOVE.test(t) || findTime(t)));
          beats.push({ t: setting && words(t).length <= 24 ? "caption" : "action", text: t });
        }
      });
      const tell = part.map((u, i) => ({ u, s: sc[i] })).filter(x => !x.u.q).sort((a, b) => b.s - a.s)[0];
      return { place: place.key, label: place.label, int: place.int, time, title: "", what: tell ? cap(trimTo(tell.u.text, 32)) : "The characters talk things over.", beats };
    }).filter(s => s.beats.length);

    // Everyone who speaks, plus the main people who act without speaking.
    const body = scenes.map(s => s.beats.map(b => b.text).join(" ")).join(" ");
    const people = cast.list.concat(cast.me ? [cast.me] : []).filter(c => used.has(c) || wordRe(c.name, "i").test(body)).slice(0, 12);
    scenes.forEach(s => s.beats.forEach(b => { if (b.t === "line" && b.who && !people.some(p => p.name === b.who)) { b.who = ""; b.unsure = true; } }));
    const all = units.filter(u => !u.q).map(u => u.text);
    const project = {
      title: opts.title || "My Comic", from: "prose", credit: opts.credit || "",
      cast: people.map((c, i) => {
        const look = all.find(s => new RegExp("^(?:[\\w'-]+\\W+){0,3}" + reEsc(c.name) + "\\b[^.]{0,40}\\b(?:was|had|wore|with)\\b[^.]*\\b(?:hair|eyes|dressed|coat|wearing|beard|tall|thin|cheeks|boots|cloak|apron|waistcoat|whiskers|fur)\\b", "i").test(s) && words(s).length < 45);
        return { name: c.name, kind: c.kind, role: i === 0 ? "Main character" : c.speaks > 2 ? "Main cast" : "Supporting", look: look ? "The text says: \"" + trimTo(look.replace(/[“”"]/g, "'"), 28) + "\"" : lookFor(c.name, c.kind) };
      }),
      scenes
    };
    const stars = project.cast.slice(0, 3).map(c => c.me ? "the storyteller" : c.name);
    project.logline = stars.length ? "Starring " + (stars.length > 1 ? stars.slice(0, -1).join(", ") + " and " : "") + stars[stars.length - 1] + "." : scenes[0].what;
    addSounds(project);
    return project;
  }

  function lookFor(name, kind) {
    const h = hash(name + kind);
    const bits = ["one bright scarf", "big round boots", "a jacket that is slightly too large", "a star-shaped badge", "a messy fringe", "a striped jumper", "a satchel that is always open", "mismatched socks", "a ribbon that moves with every mood", "goggles pushed up on the forehead"];
    const cols = ["red and gold", "teal and white", "purple and yellow", "navy and orange", "green and cream", "pink and grey"];
    return cap(bits[h % bits.length]) + ", in " + cols[(h >>> 5) % cols.length] + ". Easy to spot even in a tiny panel.";
  }

  // One sound per moment that earns it, and never the same one twice in a scene.
  function addSounds(p) {
    p.scenes.forEach(s => {
      const had = new Set(s.beats.filter(b => b.t === "sfx").map(b => b.key)); const out = [];
      s.beats.forEach((b, i) => {
        out.push(b);
        if (b.t !== "action" || (s.beats[i + 1] && s.beats[i + 1].t === "sfx")) return;
        const k = sfxFor(b.text);
        if (k && !had.has(k) && had.size < 3) { had.add(k); out.push({ t: "sfx", key: k, text: "" }); }
      });
      s.beats = out;
    });
    let id = 1; p.scenes.forEach(s => s.beats.forEach(b => { b.id = id++; }));
    p.nextId = id;
  }

  // ============================================================
  // PART 2: GROWING AN IDEA
  // ============================================================
  const NAMES = {
    anime: ["Hana", "Sora", "Kaito", "Yuki", "Ren", "Mei", "Haru", "Aki", "Nao", "Riku"],
    kids: ["Pip", "Milo", "Dot", "Juno", "Bo", "Tess", "Zuzu", "Finn", "Olive", "Max"]
  };
  const VALUES = {
    kindness: ["Being kind isn't a small thing. It's the thing that works.", "Then let's start by being kind and see what happens.", "Kindness got us here."],
    courage: ["You can be scared and still be brave. That's the only way brave works.", "I'm scared. And I'm going anyway.", "Being brave was easier with you here."],
    honesty: ["Then say the true thing, even if it wobbles coming out.", "The truth is, I made a mistake. I'm going to fix it.", "Telling the truth was the hard part. Everything else was easy."],
    responsibility: ["We said we'd do it. So we do it, one bit at a time.", "I started this. I'll finish it.", "We said we would, and we did."],
    sharing: ["You don't have to carry the whole thing. Give me half.", "Half each. That's how we do it from now on.", "Half the work, and twice the fun."],
    perseverance: ["That was try number one. Nobody ever stops counting at one.", "Then this is try number two.", "Imagine if we'd stopped at the first try."],
    teamwork: ["You keep saying 'I'. Try saying 'we'.", "Okay. WE can do this.", "I couldn't have done that by myself."]
  };
  const GENRES = {
    adventure: { label: "🗺️ Adventure", re: /\b(adventure|treasure|map|quest|pirate|journey|explore|island|lost|jungle|temple)\b/i, music: "big travelling music with drums",
      place: [["forest", "the Whispering Forest"], ["sea", "Compass Island"], ["snow", "Kitetail Mountain"]],
      O: ["a map that draws itself", "a compass that points at trouble", "a door in the side of a hill"],
      foe: ["a wall of thorns as tall as a house", "a bridge with half its planks missing", "a river that has changed its mind about where to go"],
      open: ["balances on a fallen log, arms out like wings", "leans over a cliff rail, squinting at the horizon"],
      plan: ["follow the oldest path", "climb high enough to see everything"], go: ["runs straight at it, coat flying", "leaps for the far side"],
      fail: ["The ground gives way, and everybody lands in a heap.", "It holds for three seconds. Then it does not."],
      trick: ["ties every scarf, rope and shoelace together into one long line", "spots the small safe way that was there all along"],
      win: ["The clouds open, and the whole valley turns gold.", "Birds burst up out of the trees like confetti."], hook: ["Far away, a second light blinks on.", "On the back of the map, a new line begins to draw itself."] },
    magic: { label: "✨ Magic & Fantasy", re: /\b(magic\w*|wizard|witch|spell|dragon|fairy|enchanted|kingdom|castle|princess|prince|unicorn|wand|potion|curse\w*)\b/i, music: "chimes and a harp, with something deep underneath",
      place: [["castle", "Lanternlight Castle"], ["forest", "the Moonpetal Woods"]],
      O: ["a wand no longer than a pencil", "a book that turns its own pages", "a tiny star sitting in a teacup"],
      foe: ["a sleeping spell drifting over the rooftops", "a storm with a face in it", "a gate that only opens for the right words"],
      open: ["sweeps the castle steps while the broom tries to escape", "practises a spell and turns a hat into a surprised pigeon"],
      plan: ["learn the hardest spell in the book", "ask the oldest tree for help"], go: ["raises both hands and shouts the spell", "steps into the glowing circle"],
      fail: ["The spell fizzles and turns everybody's hair blue.", "The magic goes sideways and freezes the fountain solid."],
      trick: ["stops shouting the spell and says it gently instead", "gives the magic away instead of holding on to it"],
      win: ["Light pours through every window at once.", "Flowers open all the way up the castle walls."], hook: ["In the quiet, the book turns one more page.", "High in the tower, something answers."] },
    scifi: { label: "🚀 Space & Robots", re: /\b(space\w*|robot|alien|planet|star ?ship|rocket|future|galaxy|astronaut|time machine|android|laser)\b/i, music: "humming synths and a steady pulse",
      place: [["space", "Space Station Twinkle"], ["city", "Neon Harbour, the city of tomorrow"]],
      O: ["a signal from a planet that isn't on any chart", "a robot the size of an apple", "a button nobody remembers building"],
      foe: ["a meteor shower heading straight for the station", "a computer that has decided it knows best", "a door that has been locked for a hundred years"],
      open: ["floats upside down, fixing a panel with a spoon", "polishes the round window until the stars look closer"],
      plan: ["reroute the power", "send a very polite message"], go: ["pulls the big lever with both hands", "shoots down the corridor in a hover-boot blur"],
      fail: ["Every light on the ship goes out.", "The console coughs, sparks and plays a birthday song."],
      trick: ["switches off the clever machine and does it by hand", "asks the computer what is wrong instead of giving it orders"],
      win: ["The engines hum back to life, warm as a cat.", "Every star outside seems to lean in and look."], hook: ["One small light on the panel starts to blink.", "The radio crackles: 'Hello? Is somebody there?'"] },
    mystery: { label: "🔎 Mystery", re: /\b(mystery|detective|clue|missing|stolen|secret|ghost|haunted|who took|vanish\w*|disappear\w*)\b/i, music: "a sneaky double bass, plucked",
      place: [["city", "Lantern Street"], ["home", "the old house on the corner"]],
      O: ["a note with only one word on it", "a trail of glittery footprints", "a key taped under a chair"],
      foe: ["a suspect with a perfect excuse", "a clue that points the wrong way", "a locked room with nobody inside"],
      open: ["studies a biscuit crumb through a huge magnifying glass", "pins a string between two photographs and frowns"],
      plan: ["follow the clues in order", "ask everybody the same question"], go: ["throws the door open and points", "tiptoes along the wall, back flat, eyes wide"],
      fail: ["It was only the cat. Again.", "Everybody has gone, and the clue is upside down."],
      trick: ["looks at the first clue again, and this time turns it over", "listens to the person nobody bothered to ask"],
      win: ["Every piece of string on the board suddenly makes one picture.", "The missing thing was never stolen. It was being kept safe."], hook: ["Under the door slides a second note.", "Across the street, a curtain moves."] },
    sports: { label: "🏆 Sports & Contests", re: /\b(race|team|match|tournament|contest|competition|championship|soccer|football|basketball|baseball|skate|swim|gymnast|dance|win the|bake[- ]?off|cooking)\b/i, music: "fast guitar and stamping feet",
      place: [["city", "the Riverside Arena"], ["school", "the school gym"]],
      O: ["a poster for the Grand Final", "a worn-out pair of lucky shoes", "an invitation with a gold edge"],
      foe: ["the champions, who have never lost", "a clock with ten seconds left", "a rival who doesn't even look worried"],
      open: ["practises the same move for the hundredth time, alone", "arrives late, one shoe on, toast in mouth"],
      plan: ["practise until it feels easy", "learn what the champions do differently"], go: ["explodes off the start line", "goes for the big move, right in front of everyone"],
      fail: ["A wobble. A slip. The whole crowd says 'Ohhh.'", "The whistle blows. They are behind."],
      trick: ["stops trying to copy the champions and does it their own way", "makes the pass instead of taking the shot"],
      win: ["The crowd is on its feet before the clock even stops.", "The scoreboard flips, and nobody can hear anything but cheering."], hook: ["The rival holds out a hand. 'Same time next year?'", "A new name has gone up on the poster."] },
    comedy: { label: "😂 Funny & Silly", re: /\b(funny|silly|joke|prank|chaos|accidentally|banana|pancake|underpants|talking (toast|sock|potato))\b/i, music: "a wobbly tuba and a kazoo",
      place: [["home", "a very ordinary kitchen"], ["shop", "the Wobbly Spoon Café"]],
      O: ["a sandwich with an opinion", "a remote control that works on people", "a goose in a tiny raincoat"],
      foe: ["a tower of plates that has started to lean", "forty very excited ducks", "a sticky mess that seems to be growing"],
      open: ["carries nine things in two hands, and it is going badly", "argues with a toaster and is losing"],
      plan: ["stay calm", "pretend this is normal"], go: ["dives across the room in slow motion", "slides through on both socks"],
      fail: ["SPLAT. A long, long silence.", "It works perfectly, for the wrong person."],
      trick: ["gives up looking serious and joins in", "turns the mess into the main event"],
      win: ["Even the grumpiest neighbour is laughing.", "It is a disaster. It is the best disaster ever."], hook: ["Something behind them goes 'honk'.", "The toaster pings, all by itself."] },
    everyday: { label: "🌸 Friends & Everyday Life", re: /\b(friend\w*|school|new (girl|boy|kid|student)|shy|family|pet|garden|neighbou?r|grandma|grandpa|lonely|moving)\b/i, music: "a soft ukulele and birdsong",
      place: [["school", "Sunny Hill School"], ["garden", "the little garden behind the shops"]],
      O: ["a letter that was posted years ago", "a small lost kitten with one white paw", "an empty chair by the window"],
      foe: ["a silence nobody knows how to break", "a misunderstanding that keeps getting bigger", "a very long line of people watching"],
      open: ["waters one small plant and tells it about the day", "walks to school, counting every blue door"],
      plan: ["just say hello", "make something by hand"], go: ["walks right up and starts to speak", "holds out the gift with both hands"],
      fail: ["The words come out completely wrong.", "Everyone looks. Nobody says anything."],
      trick: ["sits down quietly and listens first", "says sorry, simply, with no excuses"],
      win: ["Two people laugh at exactly the same moment.", "The empty chair is not empty any more."], hook: ["Outside, the first petals of spring start to fall.", "On the desk, somebody has left a tiny drawing."] }
  };

  const VB = { find: "finds", discover: "discovers", build: "builds", save: "saves", rescue: "rescues", go: "goes", travel: "travels", travelTo: "x", fight: "fights", open: "opens", win: "wins", make: "makes", learn: "learns", join: "joins", solve: "solves", search: "searches", protect: "protects", chase: "chases", fly: "flies", visit: "visits", explore: "explores", help: "helps", become: "becomes", steal: "steals", cook: "cooks", bake: "bakes", race: "races", escape: "escapes", meet: "meets", get: "gets", adopt: "adopts", invent: "invents", teach: "teaches", bring: "brings", grow: "grows", lose: "loses", wake: "wakes", turn: "turns", sail: "sails", climb: "climbs", catch: "catches", hunt: "hunts", enter: "enters", move: "moves", befriend: "befriends", train: "trains", run: "runs", swap: "swaps", create: "creates" };
  const BASE = {}; Object.keys(VB).forEach(k => { BASE[VB[k]] = k; BASE[k] = k; });
  const FOUND = /^(find|discover|get|meet|build|make|invent|open|adopt|catch)$/;
  const clauseEnd = s => s.split(/[,.;:!?—]| - | but | until | when | because | before | while | who | so that | after which /i)[0].trim();
  const nounEnd = s => clauseEnd(s).split(/ (?:that|which|and|in|at|on|with|to|inside|under|from|for|hidden|called|named|by) /i)[0].trim();

  // A description only belongs to the hero if nothing has happened yet: "Leo wants to win the contest" has no hero phrase.
  const HEROLEAD = /^\s*(?:(?:once( upon a time)?|there (?:was|lived|is)|one day|(?:the |a )?(?:stor(?:y|ies)|tales?|adventures?|comic|manga)(?: of| about)?|it'?s about|about|of|maybe|[A-Z][\w'-]+,?(?: is| was)?|,)\s*)*$/;

  // Pull the useful parts out of "A shy dragon called Ember who is afraid of fire must save the bakery".
  function readIdea(idea) {
    const s = " " + idea.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim() + " ";
    const r = { names: [] }; let m;
    if ((m = s.match(/\b(?:called|named) ([A-Z][\w'-]+)/))) r.names.push(m[1]);
    if ((m = s.match(/\b(?:friend|brother|sister|pet|dog|cat|partner|rival|with|and),? (?:called |named )?([A-Z][\w'-]+)/)) && !NOTNAME.has(m[1])) r.friend = m[1];
    const re = /(^|[\s"(])([A-Z][a-z'-]{1,})(?=[\s,.!?'"])/g;
    while ((m = re.exec(s))) {
      const n = m[2].replace(/'s$/, ""), first = m.index <= 1 || /[.!?] ?$/.test(s.slice(0, m.index + 1));
      const before = s.slice(0, m.index + 1);
      if (NOTNAME.has(n) || /\b(in|at|to|from|of|near) $/.test(before)) continue;
      if (first && !/^\s?(is|was|must|has|wants|and|the|,|can|loves|finds|goes|lives|needs|tries|dreams|discovers|who|gets|wakes|meets|builds|learns|hates)/.test(s.slice(m.index + m[0].length).replace(/^,/, " ,").trimStart())) continue;
      if (!r.names.includes(n)) r.names.push(n);
    }
    if (r.friend && r.names[0] === r.friend && r.names.length > 1) r.names.push(r.names.shift());
    if (r.friend && r.names.length === 1 && r.names[0] === r.friend) r.names = [];
    // the hero, as described
    if ((m = s.match(/\b(two|three|twin|four|five) ([a-z][\w-]*(?: [a-z][\w-]*)?s)\b/i)) && m.index < 25) { r.hk = (m[1] + " " + m[2]).toLowerCase(); r.plural = true; }
    else if ((m = s.match(/\b(an?|the|my|our) ((?:(?!of\b|but\b|and\b|adventures?\b|story\b|tale\b)[a-z][\w-]*,? ){0,4}?(?!of\b|but\b|and\b|adventures?\b|story\b|tale\b)[a-z][\w-]*)(?=,? (?:called|named|who|that|must|has|have|needs|wants|tries|is|can|loves|hates|and|with|from|in|at|on|dreams|decides|learns|lives|sets|[a-z]+s) )/i)) && HEROLEAD.test(s.slice(0, m.index))) r.hk = "a " + m[2].replace(/^a /, "");
    if (r.hk && !r.plural) r.hk = (/^a [aeiou]/i.test(r.hk) && !/^a (uni|use|one)/i.test(r.hk) ? "an " : "a ") + r.hk.slice(2);
    if ((m = s.match(/\bwho (is|can|can't|cannot|loves|hates|has|lives|never|always|wants|dreams|talks|likes|collects)\b([^,.;!?]*)/i))) {
      const t = (m[1] + m[2]).split(/ (?:must|has to|needs to|finds|discovers|wants to|tries to|decides to|but|and (?:must|finds|goes|wants)) /i)[0].trim();
      if (words(t).length <= 12) r.trait = t;
    }
    if ((m = s.match(/\b(?:afraid|scared|frightened|terrified) of ([^,.;!?]*)/i))) r.fear = m[1].split(/ (?:must|has to|have to|needs|and|but|who|finds|wants|tries|enters|decides|discovers|goes|joins) /i)[0].trim();
    if ((m = s.match(/\b(?:must|has to|have to|had to|needs? to|wants? to|tr(?:y|ies) to|decides? to|hopes? to|sets? out to|learns? to|teams? up to|works? together to|dreams? to) (?:now |also |quickly )?([^,.;!?]+)/i))) {
      const g = clauseEnd(m[1]); if (words(g).length >= 1 && words(g).length <= 14) r.goal = g;
    }
    const vre = new RegExp("\\s(\\w+) ((?:an?|the|his|her|their|some|two|three|on|to|into|back|up) [^,.;!?]+)", "gi");
    const own = s.replace(/ (?:but|until|when|because|before|while) .*$/i, " ").replace(/ that [^,.;!?]*/i, " ");   // what the hero does, not what goes wrong
    while ((m = vre.exec(own))) {
      const b = BASE[m[1].toLowerCase()]; if (!b || b === "travelTo") { vre.lastIndex = m.index + 1; continue; }
      const obj = clauseEnd(m[2]).split(/ and /i)[0].trim();
      if (FOUND.test(b) && /^(an?|the|some|two|three) /i.test(obj) && !r.thing) r.thing = nounEnd(m[2]).replace(/^(his|her|their) /i, "a ");
      else if (!r.goal && words(obj).length <= 12) {   // "travel to the moon to rescue their cat": the reason is the real goal
        const why = obj.match(/^(.+?) to (\w+ .+)$/i);
        r.goal = why && BASE[words(why[2])[0]] ? why[2] : b + " " + obj;
      }
      vre.lastIndex = m.index + m[1].length;
    }
    if ((m = s.match(/\bbut (?!must|has to|then must)([^.;!?]+)/i))) { const b = m[1].trim(); if (words(b).length >= 3 && words(b).length <= 14 && !/^(wants|tries|is|can't|finds|he|she|they)\b/i.test(b)) r.but = b.replace(/,$/, ""); }
    if ((m = s.match(/\b((?:an?|the) (?:\w+ )?(?:evil|wicked|mean|grumpy|greedy|giant|dark|angry|hungry|scary|sneaky|bad) \w+)/i)) && !(r.hk && r.hk.indexOf(words(m[1]).slice(-1)[0]) > 0)) r.foe = m[1].toLowerCase();
    r.place = findPlace(s) || findPlace(s.replace(/\b(the|a|an|his|her|their|my|our) /g, "in $1 "));
    if (!/\b(under|by|full) (the )?moon/i.test(s) && /\b(the moon|mars|jupiter|saturn|outer space)\b/i.test(s)) r.place = { key: "space", label: /the moon/i.test(s) ? "the Moon" : "outer space" };
    if ((m = r.names[0] && s.match(new RegExp("\\b(princess|prince|king|queen|wizard|witch|fairy|robot|dragon|captain|detective|professor|chef|ninja|knight) " + reEsc(r.names[0]) + "\\b", "i")))) r.rank = m[1].toLowerCase();
    return r;
  }
  const mine = g => g.replace(/\b(his|her|their)\b(?= \w)/gi, "my").replace(/\b(himself|herself|themselves)\b/gi, "myself");
  const ours = g => g.replace(/\b(his|her|their)\b(?= \w)/gi, "our").replace(/\b(himself|herself|themselves)\b/gi, "ourselves");
  const yours = g => g.replace(/\b(his|her|their)\b(?= \w)/gi, "your");
  const the = o => o.replace(/^(an?|some) /i, "the ");

  // ============================================================
  // PART 1B: READING A SCRIPT
  // A script is the writer's own work, so nothing is cut or reworded here: long speeches are only shared
  // out over more panels, and no sound effects are added.
  // ============================================================
  const MAX_BEATS = 600;
  const NUM = "(?:\\d+[A-Z]?|[ivxlc]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
  const R = {
    intext: /^(?:\d+[A-Z]?[.)]?\s+)?(INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\/E|INT|EXT|EST)(?:\.\s*|\s+)(\S.*?)(?:\s+\d+[A-Z]?\.?)?$/i,
    scene: new RegExp("^(scene|act)\\s+" + NUM + "\\s*(?:$|[:.)\\u2013\\u2014-]+\\s*(.*)$)", "i"),
    timed: /^[A-Z0-9][^a-z]*\s[-–—]\s*(DAY|NIGHT|MORNING|AFTERNOON|EVENING|DAWN|DUSK|SUNSET|SUNRISE|LATER|CONTINUOUS)$/,
    page: new RegExp("^(?:page|pages|spread|strip)\\s+" + NUM + "(?:\\s*(?:-|–|—|&|and|of)\\s*" + NUM + ")?\\s*(?:\\([^)]*\\)|\\[[^\\]]*\\])?\\s*(?:$|[:.\\u2013\\u2014-]+\\s*(.*)$)", "i"),
    panel: new RegExp("^(?:panel|frame|cut|shot)\\s+" + NUM + "\\s*(?:\\([^)]*\\)|\\[[^\\]]*\\])?\\s*(?:$|[:.\\u2013\\u2014-]+\\s*(.*)$)", "i"),
    label: /^([A-Za-zÀ-ÿ][\wÀ-ÿ.'’&#\/ -]{0,34}?)\s*((?:\([^)]{1,60}\)\s*)*)[:：]\s*(.*)$/,
    cue: /^([A-ZÀ-Þ0-9][A-ZÀ-Þ0-9 .'’&#\/-]{0,34}?)\s*((?:\([^)]{1,60}\)\s*)*)\^?$/,
    skip: /^(?:\(?(?:continued|more|cont['’]?d)\)?:?|(?:fade|cut|smash cut|match cut|jump cut|dissolve|wipe)\s*(?:in|out|to)\b[^a-z]*[:.]?|[A-Z ]+ TO:|\d+\.?|page \d+ of \d+|[=*_~-]{3,})$/i,
    notCue: /^(?:LATER|CONTINUOUS|MONTAGE|END|THE END|FLASHBACK|INTERCUT|SUPER|TITLE|MEANWHILE|SUDDENLY|CHAPTER\b.*|PART\b.*|CHARACTERS|CAST|MOMENTS LATER|THE STORY|EPILOGUE|PROLOGUE|BLACKOUT)$/,
    told: /^(?:caption|cap|narrator|narration|narrative|storyteller|voice ?over|v\.?o\.?|text box)$/i, sound: /^(?:sfx|fx|sound|sounds|sound effects?|sound fx)$/i,
    seen: /^(?:draw|drawing|art|artwork|visual|visuals|image|picture|action|description|desc|we see|stage directions?)$/i,
    where: /^(?:setting|location|place|where)$/i, when: /^(?:time|when)$/i, people: /^(?:cast|characters?|cast list|character list|dramatis personae)$/i,
    front: /^(?:title|credit|authors?|written by|by|writer|source|draft|draft date|date|contact|copyright|notes?|revision|format|email|phone|address|genre|logline|mood|in this scene|what happens|camera|music|light)$/i
  };
  const capsOnly = s => /[A-ZÀ-Þ]/.test(s) && !/[a-zà-ÿ]/.test(s.replace(/\bMc(?=[A-Z])/g, ""));
  const nameCase = s => capsOnly(s) && !/^[A-Z]{1,2}\d*$/.test(s) ? s.toLowerCase().replace(/(^|[\s.\/&-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase()) : s;
  // Splits a long speech into panel-sized pieces at sentence ends, then commas. Every word is kept.
  function pieces(text, max) {
    const parts = text.replace(/\s+/g, " ").trim().split(/(?<=[.!?…]["”'’)]*)\s+/).reduce((o, s) => { if (o.length && /(^|\s)(Mr|Mrs|Ms|Dr|St|Prof|Capt|Jr|Sr|Mme|[A-Z])\.$/.test(o[o.length - 1])) o[o.length - 1] += " " + s; else o.push(s); return o; }, []);
    const small = [];
    parts.forEach(s => {
      let w = words(s);
      while (w.length > max) {
        let cut = 0; for (let i = max; i > max / 2; i--) if (/[,;:—–]$/.test(w[i - 1])) { cut = i; break; }
        if (!cut) { cut = max; while (cut > max / 2 && STOP.has(w[cut - 1].toLowerCase())) cut--; }
        if (w.length - cut < 3) cut = w.length - 3;
        small.push(w.slice(0, cut).join(" ")); w = w.slice(cut);
      }
      if (w.length) small.push(w.join(" "));
    });
    return small.reduce((o, s) => { const l = o.length - 1; if (l >= 0 && words(o[l] + " " + s).length <= max) o[l] += " " + s; else o.push(s); return o; }, []);
  }
  // "BAKERY" on its own is a place in a heading, though in a story it might only be a word
  function placeIn(label) { const t = label.toLowerCase().replace(/^(the|a|an)\s+/, ""); const f = findPlace("in the " + t); if (f) return f; const P = PLACES.find(p => new RegExp("\\b(?:" + p.w + ")\\b", "i").test(t)); return P ? { key: P.k, int: P.int, label: t } : null; }
  function scriptLines(text) {
    const lines = String(text || "").replace(/\r\n?/g, "\n").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\u00A0/g, " ").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\[\[[\s\S]*?\]\]/g, "")
      .replace(/\f/g, "\n\f\n").split("\n").map(l => l === "\f" ? l : l.replace(/(\*{1,3}|__?)(?=\S)(.+?)(?<=\S)\1/g, "$2").replace(/\s+/g, " ").trim());
    while (lines.length && !lines[lines.length - 1]) lines.pop();
    // An empty line after every single line says nothing about what belongs together
    return lines.length > 4 && !lines.some((l, i) => l && lines[i + 1] && l !== "\f" && lines[i + 1] !== "\f") ? lines.filter(Boolean) : lines;
  }
  const sceneLine = l => R.scene.test(l) || R.timed.test(l) || /^\.[^.\s]/.test(l) || (R.intext.test(l) && (/^(?:\d+[A-Z]?[.)]?\s+)?(?:INT|EXT|EST|I\/E)/.test(l) || /^(?:int|ext)\./i.test(l)));
  // Which "Name:" labels are people? Capitals, a name that comes back, or one listed in the cast.
  function speakers(lines) {
    const n = {}, caps = {};
    lines.forEach(l => { const m = l.length < 600 && !sceneLine(l) && l.match(R.label); if (!m || words(m[1]).length > 4 || /^(https?|www)$/i.test(m[1]) || /^["“]/.test(m[3]) && /\b(said|says|asked|cried|replied)$/i.test(m[1])) return; const k = m[1].toLowerCase(); n[k] = (n[k] || 0) + 1; if (capsOnly(m[1])) caps[k] = true; });
    return k => { k = k.toLowerCase(); return caps[k] || n[k] > 1; };
  }
  const isCue = (lines, i) => { const l = lines[i], m = l && l.match(R.cue); return !!(m && capsOnly(m[1]) && lines[i + 1] && lines[i + 1] !== "\f" && !R.notCue.test(m[1]) && !R.skip.test(l) && !sceneLine(l) && !R.page.test(l) && !R.panel.test(l) && words(m[1]).length <= 4); };
  function looksLikeScript(text) {
    const lines = scriptLines(text), full = lines.filter(l => l && l !== "\f"), known = speakers(full);
    if (full.some(l => R.panel.test(l)) || full.some(l => R.intext.test(l) && sceneLine(l))) return true;
    const said = full.filter(l => { const m = l.match(R.label); return m && m[3] && !R.front.test(m[1]) && known(m[1]); }).length;
    const at = lines.map((l, i) => i).filter(i => isCue(lines, i)), who = i => lines[i].replace(/\s*\(.*$/, ""), cues = at.filter(i => i === 0 || !lines[i - 1] || at.some(j => j !== i && who(j) === who(i))).length;
    return said >= 2 && said >= full.length * 0.15 || cues >= 2 && cues >= full.length * 0.08 || full.some(l => R.scene.test(l)) && said + cues > 0;
  }
  function fromScript(opts) {
    const lines = scriptLines(opts.text), full = lines.filter(l => l && l !== "\f"), known = speakers(full);
    const cues = lines.map((l, n) => n).filter(n => isCue(lines, n)), joined = cues.filter(n => n && lines[n - 1]).length;
    const tight = lines.filter(l => !l).length < full.length * 0.12 || joined > cues.length / 2;   // Word files often have no empty lines
    const framed = full.some(l => R.panel.test(l));
    const names = new Map(), about = {}, scenes = [];
    let title = "", last0 = "", cur = null, panel = false, page = false, headed = false, i = 0;
    const scene = o => { cur = Object.assign({ label: "", int: null, time: "", title: "", beats: [] }, o); scenes.push(cur); };
    const put = b => { if (!cur) scene({}); if (panel) { b.np = true; panel = false; } if (page) { b.pg = true; page = false; } cur.beats.push(b); };
    const tell = (t, text, max) => { if (/[\wÀ-ÿ]/.test(text)) pieces(text, max).forEach(x => put({ t, text: x })); };
    const see = text => { const l = framed && cur && !panel && cur.beats[cur.beats.length - 1]; if (l && l.t === "action") l.text += " " + text; else tell("action", text, framed ? 1e4 : 26); };
    const person = raw => {
      const s = raw.replace(/\s*#\s*$/, "").replace(/\s+/g, " ").trim(), k = s.toLowerCase();
      if (!names.has(k)) { const two = s.split(/\s*(?:&|\/|\band\b)\s*/i); if (two.length > 1 && two.every(x => names.has(x.toLowerCase()))) return { who: names.get(two[0].toLowerCase()).name, note: "together with " + two.slice(1).map(x => names.get(x.toLowerCase()).name).join(" and ") }; names.set(k, { name: nameCase(s).slice(0, 40), n: 0 }); }
      const c = names.get(k); c.n++; return { who: c.name, note: "" };
    };
    const speak = (raw, paren, text) => {
      if (!/[\wÀ-ÿ!?]/.test(text)) return;
      if (R.told.test(raw)) return tell("caption", text, 24);
      const p = person(raw); let notes = (paren || "").match(/\(([^)]*)\)/g) || [];
      // a stage direction in the middle of a speech belongs to the words after it
      text.split(/(?:(?<=[.!?…"”][ ]?)|^)(\([^)]{1,60}\))/).filter(x => x !== undefined).forEach(bit => {
        if (/^\(.*\)$/.test(bit)) { notes = [bit]; return; }
        if (!/[\wÀ-ÿ!?]/.test(bit)) return;
        const note = notes.map(x => x.slice(1, -1).trim()).filter(x => !/^(cont['’]?d|continuing|continued|spiky bubble|small bubble|thought bubble)$/i.test(x)).map(x => /^v\.?\s?o\.?$/i.test(x) ? "voice over" : /^o\.?\s?[sc]\.?$/i.test(x) ? "off screen" : x);
        const all = notes.join(" "), how = /\b(think|thinks|thinking|thought|to (?:him|her|them)sel(?:f|ves))\b/i.test(all) ? "thinks" : /whisper|quiet|softly|under (?:his|her|their) breath|small bubble/i.test(all) ? "whispers" : /shout|yell|scream|loud|spiky bubble/i.test(all) || (capsOnly(bit) && words(bit).length > 1 && /!/.test(bit)) ? "shouts" : "says";
        pieces(bit, 20).forEach(x => put({ t: "line", who: p.who, text: x, how, note: [p.note].concat(note).filter(Boolean).join(", ").slice(0, 80) }));
        notes = [];
      });
      const end = cur && cur.beats[cur.beats.length - 1];   // "Goodbye. (She leaves)"
      if (notes.length && end && end.t === "line") end.note = [end.note].concat(notes.map(x => x.slice(1, -1))).filter(Boolean).join(", ").slice(0, 80);
    };
    const start = l => sceneLine(l) || R.page.test(l) || R.panel.test(l);
    const other = j => { const l = lines[j]; return !l || l === "\f" || start(l) || R.skip.test(l) || isLabel(l) || (tight && isCue(lines, j)) || /^[>@!]/.test(l); };
    const isLabel = l => { const m = l.match(R.label); return m && words(m[1]).length <= 4 && (known(m[1]) || names.has(m[1].toLowerCase()) || [R.told, R.sound, R.seen, R.where, R.when, R.people, R.front].some(r => r.test(m[1]))) ? m : null; };
    // the rest of a wrapped paragraph or speech; in files with no empty lines, only while the sentence is unfinished
    const rest = (first, label) => { let t = first; while (!other(i) && !((tight || label && first) && (!t || /[.!?…"”')—-]$/.test(t)) && t !== "")) { const l = lines[i]; t = /[a-zà-ÿ]-$/.test(t) && /^[a-zà-ÿ]/.test(l) ? t.slice(0, -1) + l : (t + " " + l).trim(); i++; } return t; };

    // A script saved from this app starts with its own title and cast list
    const v = lines.findIndex(l => l), own = v >= 0 && Object.keys(STYLES).some(k => lines[v + 1] === STYLES[k].label + " version"), looks = {};
    if (own) {
      title = lines[v]; const at = lines.indexOf("CAST", v), tips = Object.keys(STYLES).map(k => STYLES[k].tip);
      if (at > 0) { i = at + 1; while (lines[i]) { const c = lines[i++].match(/^- (.+?) \([^)]*\)\. (.*)$/); if (c) { names.set(c[1].toLowerCase(), { name: nameCase(c[1]), n: 0 }); looks[c[1].toLowerCase()] = c[2]; } } } else i = v + 2;
      lines.forEach((l, n) => { if (tips.includes(l)) lines[n] = ""; });
    }
    // Title page: everything before the first page break, when no scene has started by then
    const ff = lines.indexOf("\f"), firstHead = lines.findIndex(l => l && start(l));
    if (own) { /* done above */ }
    else if (ff > 0 && firstHead > ff && words(lines.slice(0, ff).join(" ")).length < 80) { title = lines.slice(0, ff).find(l => l && !/^(title)\s*:/i.test(l)) || ""; const t = lines.slice(0, ff).map(l => l.match(/^title\s*:\s*(.+)/i)).find(Boolean); if (t) title = t[1]; i = ff + 1; }
    else {
      while (i < lines.length && (!lines[i] || lines[i] === "\f")) i++;
      const l = (lines[i] || "").replace(/^#+\s*/, ""), next = lines[i + 1];
      if (l && !start(l) && !isLabel(l) && !R.skip.test(l) && words(l).length <= 9 && !/[.!?,;:]$/.test(l) && (!next || start(next) || /^((story|script|words) )?(written )?by\b/i.test(next))) { title = l; i++; }
      while (i < lines.length && (!lines[i] || /^((story|script|words) )?(written )?by\b.{0,60}$/i.test(lines[i]) && !/[.!?]$/.test(lines[i]))) { if (/\bby:?$/i.test(lines[i])) { i++; while (!lines[i] && i < lines.length) i++; } i++; }
    }
    while (i < lines.length) {
      let l = lines[i++], m;
      if (!l || l === "\f") continue;
      if (/^#+\s*\S/.test(l)) { l = l.replace(/^#+\s*/, ""); if (!start(l) && !isLabel(l)) { if (!title && !scenes.length) title = l; else { headed = true; scene({ title: nameCase(l) }); } continue; } }
      if (/^=(?!=)/.test(l)) continue;
      if (/^the end[.!]?$/i.test(l)) { put({ t: "caption", text: "The end." }); continue; }
      if (R.skip.test(l)) continue;
      if (/^>/.test(l)) { l = l.replace(/^>\s*/, ""); if (/<$/.test(l)) tell("caption", l.replace(/\s*<$/, ""), 24); continue; }
      if (sceneLine(l)) {
        let head = l.replace(/^\.(?=\S)/, ""), name = "";
        if ((m = head.match(R.scene))) { head = (m[2] || "").trim(); if (/^act$/i.test(m[1]) && !head) continue; }
        const q = head.match(/\s*["“]([^"”]+)["”]$/); if (q) { name = q[1]; head = head.slice(0, q.index); }
        const x = head.match(R.intext); headed = true;
        const bits = (x ? x[2] : head).split(/\s+[-–—]+\s+|\s*[–—]\s*/).filter(Boolean), last = bits[bits.length - 1] || "";
        const when = bits.length > 1 && (findTime(last) || (/^(day|later|continuous|same|same time|moments later)$/i.test(last) ? (/^day$/i.test(last) ? "DAY" : "-") : ""));
        if (when) bits.pop();
        const loc = bits.join(", ");
        if (own && l === last0) continue; last0 = l;   // the comic script repeats the heading on every page
        if (x || when || /^\./.test(l)) scene({ label: loc, int: x ? /^(int|i\/e)/i.test(x[1]) : null, time: when && when !== "-" ? when : "", title: name });
        else scene({ title: name || nameCase(loc) });
        continue;
      }
      if ((m = l.match(R.page))) { page = panel = true; if (m[1] && words(m[1]).length > 2) see(m[1]); continue; }
      if ((m = l.match(R.panel))) { panel = true; const t = rest(m[1] || ""); if (t) { const n = isLabel(t); if (n && m[1]) { lines[--i] = t; } else see(t); } continue; }
      if ((m = isLabel(l))) {
        const k = m[1];
        if (R.people.test(k)) {
          const add = s => { const c = s.replace(/^[-*•]\s*/, "").match(/^([^:(–—,-]{1,34}?)\s*(?:\(([^)]*)\)|[:,]|\s[-–—]+\s?|$)\s*(.*)$/); if (c && c[1] && words(c[1]).length <= 4) { const q = c[1].toLowerCase(); if (!names.has(q)) names.set(q, { name: nameCase(c[1]), n: 0 }); about[q] = [c[2], c[3]].filter(Boolean).join(", ").replace(/^[-–—,\s]+/, ""); return true; } };
          if (m[3]) m[3].split(/\s*[,;]\s*/).forEach(add); else { while (i < lines.length && !lines[i]) i++; while (i < lines.length && lines[i] && !start(lines[i]) && add(lines[i])) i++; }
        } else if (R.sound.test(k)) { if (/[\wÀ-ÿ]/.test(m[3])) put({ t: "sfx", text: m[3].slice(0, 60) }); }
        else if (R.told.test(k)) tell("caption", rest(m[3], true), 24);
        else if (R.seen.test(k)) see(rest(m[3], true));
        else if (R.where.test(k)) { headed = true; const o = { label: m[3].replace(/\.$/, "") }; if (cur && !cur.beats.length) Object.assign(cur, o); else scene(o); }
        else if (R.when.test(k)) { if (!cur) scene({}); cur.time = findTime(m[3]) || cur.time; }
        else if (R.front.test(k)) { if (/^title$/i.test(k)) title = m[3] || lines[i++] || ""; else if (!/^(notes?|logline)$/i.test(k)) { while (!scenes.length && lines[i] && !other(i)) i++; } }
        else speak(k, m[2], rest(m[3], true));
        continue;
      }
      const forced = /^@/.test(l); if (forced) l = l.slice(1);
      if (forced || isCue(lines, i - 1) && (tight || i < 2 || !lines[i - 2] || lines[i - 2] === "\f")) {
        const c = l.match(/^(.*?)\s*((?:\([^)]*\)\s*)*)\^?$/), parens = [c[2]];
        while (lines[i] && /^\([^)]*\)$/.test(lines[i])) parens.push(lines[i++]);
        speak(c[1], parens.join(" "), rest(""));
        continue;
      }
      if (/^the story$/i.test(l) || /^cast$/i.test(l) || /^characters$/i.test(l)) { if (!/story/i.test(l)) lines[--i] = l + ":"; continue; }
      see(rest(l.replace(/^[!~]\s*/, "")));
    }
    // No scene headings, only pages: move the background when a page says it is somewhere new
    let list = scenes.filter(s => s.beats.length);
    if (!headed && list.length === 1) {
      const all = list[0].beats, out = []; let key = "";
      all.forEach((b, n) => {
        if (!n || b.pg) { let j = n + 1; while (j < all.length && !all[j].pg) j++; const told = all.slice(n, j).filter(x => x.t !== "line").map(x => x.text).join(" "), pl = findPlace(told) || (/\b(outer space|the moon)\b/i.test(told) ? { key: "space", label: "outer space" } : null); if (!n || pl && pl.key !== key) { out.push({ label: pl ? pl.label : "", int: null, time: "", title: "", key: pl && pl.key, beats: [] }); key = pl ? pl.key : key; } }
        out[out.length - 1].beats.push(b);
      });
      list = out;
    }
    if (!list.length || !list.some(s => s.beats.some(b => b.t !== "sfx"))) return { error: "I couldn't find any scenes or speech in that. Put each speech on its own line, like this: MIA: Hello!" };
    // Very long scripts: whole scenes up to what a phone can still draw, and say so
    let beats = 0, keep = 0; for (const s of list) { if (keep && beats + s.beats.length > MAX_BEATS) break; beats += s.beats.length; keep++; }
    const whole = list.length; list = list.slice(0, keep);
    if (list[0].beats.length > MAX_BEATS) return { error: "That scene is very long. Please split the script into smaller parts, with a heading like SCENE 1 above each." };

    const said = s => s.beats.filter(b => b.t !== "line").map(b => b.text).join(" "), everything = list.map(said).join(" ");
    const cast = [...names].filter(([k, c]) => c.n && list.some(s => s.beats.some(b => b.who === c.name)) || (about[k] !== undefined || looks[k] !== undefined) && wordRe(c.name, "i").test(everything)).sort((a, b) => b[1].n - a[1].n);
    let place = null, time = "DAY";
    const done = list.map(s => {
      const text = said(s);
      if (!s.label && s.title && words(s.title).length <= 4 && placeIn(s.title)) { s.label = s.title.replace(/^(The|A|An)\b/, x => x.toLowerCase()); s.title = ""; }
      const named = s.key ? { key: s.key, label: s.label } : s.label && placeIn(s.label) || s.title && findPlace(s.title);
      const found = named || (s.label ? null : findPlace(text));
      const P = placeOf(found ? found.key : s.label ? (s.int ? "home" : "city") : place ? place.k : (findPlace(everything) || { key: "field" }).key);
      let label = capsOnly(s.label) ? s.label.toLowerCase() : s.label;
      cast.forEach(([, c]) => { label = label.replace(wordRe(c.name, "gi"), x => x.replace(/[a-z][^]*$/i, "") + c.name); });
      if (label && named && !/^(the|a|an|my|our|outer|space|home|inside|outside)\b|['’]s\b|[A-Z]/.test(label)) label = "the " + label;
      if (!label) label = found ? found.label : place ? place.label : "the world of the story";
      place = { k: P.k, label }; time = s.time || findTime(text) || time;
      const act = s.beats.find(b => b.t === "action") || s.beats.find(b => b.t === "caption");
      return { place: P.k, label, int: s.int === null ? P.int : s.int, time, title: s.title, what: act ? cap(trimTo(act.text, 32)) : "The characters talk things over.", beats: s.beats };
    });
    let id = 1; done.forEach(s => s.beats.forEach(b => { b.id = id++; delete b.pg; }));
    const people = cast.map(([k, c], n) => {
      const intro = everything.match(new RegExp("(^|[^A-Za-z])" + reEsc(c.name) + "\\s*(\\([^)]*\\))?,?\\s+(?:is\\s+)?((?:a|an|the|our)\\s[^.!?]{3,90})", "i")), called = everything.match(new RegExp("\\b(?:a|an|the)\\s([^.!?,]{2,40}?)\\s(?:called|named)\\s" + reEsc(c.name) + "\\b", "i"));
      const desc = about[k] || intro && ((intro[2] || "") + " " + intro[3]).trim() || called && called[1] || "";
      const kind = HUMANS.test(c.name) ? "person" : kindOf(c.name) !== "person" ? kindOf(c.name) : kindOf(about[k] || intro && intro[3].split(/\b(?:who|that|with|and|in|on|at|holding|carrying|wearing|riding|chasing|from)\b|,/i)[0] || called && called[1] || "");
      if (looks[k]) return { name: c.name, kind: kind === "person" && !HUMANS.test(c.name) && /says: /.test(looks[k]) ? kindOf(looks[k].split(/\b(?:who|that|with|and|in|on|at|reads)\b|,/i)[0]) : kind, role: n === 0 ? "Main character" : c.n > 2 ? "Main cast" : "Supporting", look: looks[k] };
      return { name: c.name, kind, role: n === 0 ? "Main character" : c.n > 2 ? "Main cast" : "Supporting", look: desc ? "The script says: \"" + trimTo(desc.replace(/[“”"]/g, "'"), 28) + "\"" : lookFor(c.name, kind) };
    });
    const stars = people.slice(0, 3).map(c => c.name);
    return { title: (opts.title || nameCase(title.replace(/^["“]|["”]$/g, "")) || opts.fallback || "My Comic").slice(0, 80), from: "script", framed: framed || undefined, credit: "",
      logline: stars.length ? "Starring " + (stars.length > 1 ? stars.slice(0, -1).join(", ") + " and " : "") + stars[stars.length - 1] + "." : done[0].what,
      note: keep < whole ? "This comic covers the first " + keep + " of " + whole + " scenes, which is as much as one comic can hold. To carry on, make another comic from the rest of the script." : undefined,
      cast: people, scenes: done, nextId: id };
  }

  // A story written by the AI service, checked and trimmed into the same shape the other two sources make.
  function fromAI(d, opts) {
    const str = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
    const list = v => Array.isArray(v) ? v : [];
    const cast = [];
    list(d && d.cast).slice(0, 8).forEach(c => {
      const name = str(c.name, 24), kind = KIND_NAMES.includes(c.kind) ? c.kind : "person";
      if (name && !cast.some(x => x.name === name)) cast.push({ name, kind, role: str(c.role, 60) || "Supporting", look: str(c.look, 200) || lookFor(name, kind) });
    });
    const whoIs = v => { const w = str(v, 24), low = w.toLowerCase(); const c = cast.find(x => x.name.toLowerCase() === low) || (low && cast.find(x => x.name.toLowerCase().split(" ").includes(low))); return c ? c.name : ""; };
    let id = 1;
    const scenes = list(d && d.scenes).slice(0, 10).map(s => {
      const P = placeOf(s.place), beats = [];
      list(s.beats).slice(0, 16).forEach(b => {
        const text = str(b.text, 220);
        if (b.t === "sfx") { if (SFX[b.sound]) beats.push({ id: id++, t: "sfx", key: b.sound, text: "" }); else if (text) beats.push({ id: id++, t: "sfx", text: text.slice(0, 24) }); return; }
        if (!text) return;
        const who = b.t === "line" ? whoIs(b.who) : "";
        if (b.t === "line" && who) beats.push({ id: id++, t: "line", who, text, how: ["says", "shouts", "whispers", "thinks"].includes(b.how) ? b.how : "says", note: str(b.note, 60) });
        else beats.push({ id: id++, t: b.t === "action" ? "action" : "caption", text });
      });
      return { place: P.k, label: str(s.label, 60) || P.k, int: P.int, time: ["MORNING", "DAY", "AFTERNOON", "EVENING", "NIGHT"].includes(s.time) ? s.time : "DAY", title: str(s.title, 80), what: str(s.what, 220), beats };
    }).filter(s => s.beats.length);
    if (!cast.length || !scenes.length) return { error: "The story did not arrive properly. Please try again." };
    return { title: str(d.title, 80) || "My Comic", from: "ai", credit: "", logline: str(d.logline, 300), genre: GENRES[opts && opts.genre] ? opts.genre : undefined, cast, scenes, nextId: id };
  }

  function fromIdea(opts) {
    const idea = String(opts.idea || "").trim();
    const seed = (opts.seed == null ? hash(idea) : opts.seed) >>> 0, R = rng(seed);
    const pick = a => a[Math.floor(R() * a.length)];
    if (words(idea).length < 3) return { error: "Tell me a little more! Try who it is about and what they want, like: A shy dragon who is afraid of fire must save the village bakery." };
    const d = readIdea(idea);
    const gkey = GENRES[opts.genre] ? opts.genre : (Object.keys(GENRES).find(k => GENRES[k].re.test(idea)) || "adventure");
    const g = GENRES[gkey], style = STYLES[opts.style] ? opts.style : "manga";
    const pool = NAMES[jp(style) ? "anime" : "kids"].filter(n => n !== opts.hero && n !== opts.friend && !d.names.includes(n) && n !== d.friend);
    const take = () => pool.splice(Math.floor(R() * pool.length), 1)[0];
    const H = (opts.hero || "").trim() || d.names[0] || take();
    let S = (opts.friend || "").trim() || d.friend || d.names.find(n => n !== H) || take();
    if (S === H) S = take();
    const heroKind = kindOf((d.hk || "") + " " + (d.rank || "") + " " + H), friendKind = kindOf(opts.friend || "") !== "person" ? kindOf(opts.friend) : "person";
    const O = d.thing || pick(g.O), theO = the(O), OUp = cap(theO);
    const G = (d.goal || (d.thing ? "find out what " + theO + " can really do" : { adventure: "reach the end of the trail", magic: "bring the magic home", scifi: "answer the signal", mystery: "find out the truth", sports: "win the Grand Final", comedy: "fix this before anybody notices", everyday: "make one real friend" }[gkey]))
      .replace(new RegExp(" with (?:(?:his|her|their|a|the) )?(?:best )?(?:friend |brother |sister |dog |cat |pet )?" + reEsc(S) + "$"), "").replace(/\s+/g, " ");
    // some goals only make sense once the strange thing has been found, so scene one keeps the wish vague
    const vague = !d.goal && (d.thing || gkey === "comedy");
    const plain = !d.trait && /^an? (girl|boy|kid|child|man|woman|person|teenager)$/.test(d.hk || "");
    const foe = d.foe || pick(g.foe);
    const vals = VALUES[opts.value] || VALUES[pick(Object.keys(VALUES))];
    const pl = d.place ? [d.place.key, d.place.label] : pick(g.place);
    const alt = g.place.find(p => p[0] !== pl[0]) || pl;
    const intro = d.plural ? H + " and " + S + ": " + d.hk + (d.trait ? " who " + d.trait.replace(/^is /, "are ").replace(/^has /, "have ") : "") + "."
      : plain || !(d.hk || d.trait) ? "This is " + H + "."
      : H + (d.hk ? " is " + d.hk : "") + (d.trait ? (d.hk ? " who " : " is someone who ") + d.trait : "") + (d.hk || d.trait ? "." : ".");
    const count = opts.length === "short" ? "short" : opts.length === "long" ? "long" : "medium";
    const order = { short: ["spark", "attempt", "payoff"], medium: ["open", "spark", "attempt", "heart", "turn", "payoff"], long: ["open", "spark", "plan", "attempt", "setback", "heart", "turn", "payoff"] }[count];
    const has = k => order.includes(k);

    const A = t => ({ t: "action", text: t }), C = t => ({ t: "caption", text: t }), X = k => ({ t: "sfx", key: k, text: "" });
    const L = (who, text, how, note) => ({ t: "line", who, text, how: how || "says", note: note || "" });
    const act = (t, k) => [A(t), X(sfxFor(t) || k)];
    const M = {
      open: () => ({ title: "An ordinary day", at: pl, time: "MORNING", what: "We meet " + H + " and " + S + ", and find out what " + H + " wants most.", beats: [
        C(cap(pl[1]) + ". Early."), A(H + " " + pick(g.open) + "."), C(intro),
        L(S, pick(["There you are! I've looked everywhere.", H + "! You're doing the staring thing again.", "Earth to " + H + ". Hello?"]), "shouts"),
        L(H, pick(["Sorry. I was thinking about something big.", "I had the dream again. The big one."])),
        L(S, "How big?"), L(H, vague ? "Big enough that I couldn't sleep." : "Big enough to " + mine(G) + ".", "whispers"),
        A(S + " stares. Then " + S + " starts to grin."), L(S, pick(["Then why are we standing here?", "I'll get my shoes.", "Took you long enough to say it."]))] }),
      spark: () => ({ title: "Something strange", at: pl, time: "DAY", what: H + " and " + S + " come across " + O + ", and the story really begins.", beats: [
        ...(has("open") ? [] : [C(intro)]),
        A(H + " stops so suddenly that " + S + " bumps into " + H + "'s back."), L(S, "Ow! What is it?"),
        A("There, half hidden, is " + O + "."), X("sparkle"), L(H, pick(["Is that... " + O + "?", "You can see it too, right?"]), "whispers"),
        L(S, pick(["Don't. Touch. It.", "We should tell somebody. We should definitely tell somebody."])), A(H + " reaches out anyway."), X("glow"),
        L(H, "This is it! This is how we " + ours(G) + "!", "shouts"), ...(d.but ? [L(S, "But " + yours(d.but) + "!", "says", "worried")] : [])] }),
      plan: () => ({ title: "The plan", at: alt, time: "AFTERNOON", what: H + " has a plan. " + S + " has questions about the plan.", beats: [
        A(H + " spreads a huge sheet of paper on the ground and draws arrows all over it."), L(S, "So how do we " + ours(G) + "?"),
        L(H, "Step one: " + pick(g.plan) + ". Step two: don't panic."), L(S, pick(["I've skipped to step two. It isn't working.", "What's step three?"]), "says", "holding the paper upside down"),
        L(H, pick(["We'll know it when we see it.", "Step three is a surprise. For both of us."])), A("They bump fists. The paper blows away behind them, and neither of them notices."), X("wind")] }),
      attempt: () => ({ title: "The first try", at: has("plan") ? pl : alt, time: "AFTERNOON", what: "They run into " + foe + ", and the first try goes wrong.", beats: [
        A("Something is in the way: " + foe + "."), X("rumble"), L(S, pick(["That was NOT here before.", "It's bigger than I expected."]), "whispers"),
        L(H, "Ready?"), L(S, "No!"), L(H, "Go!", "shouts"), ...act(H + " " + pick(g.go) + ".", "run"), ...act(pick(g.fail), "shock"),
        ...(has("heart") ? [L(S, pick(["...Are you okay?", "Well. We learned something."]), "whispers")] : [L(H, d.fear ? "I froze. I'm still scared of " + d.fear + "." : "Maybe I can't do this.", "whispers"), L(S, vals[0]), L(H, vals[1], "says", "standing up")])] }),
      setback: () => ({ title: "The low point", at: alt, time: "EVENING", what: "Everything has gone wrong, and " + H + " wants to give up.", beats: [
        C("Nobody says anything for a long time."), X("silence"), A(OUp + " has gone dark."), L(S, "It'll be fine. We can just..."),
        L(H, "Stop! It's not fine! None of this is fine!", "shouts"), A(S + " takes one step back."), L(H, "...I didn't mean that.", "whispers"),
        A(H + " walks away alone, getting smaller and smaller in the frame.")] }),
      heart: () => ({ title: "The quiet talk", at: pl, time: "NIGHT", what: S + " finds " + H + " and says the thing " + H + " needs to hear.", beats: [
        A(H + " sits alone, knees pulled up, under a huge sky full of stars."), L(H, d.fear ? "Who am I kidding? I'm scared of " + d.fear + "." : "What if I'm just not the right person for this?", "thinks"),
        A(S + " sits down too, without a word, and holds out half a snack."), L(H, pick(["You're still here?", "I thought you'd gone home."])),
        L(S, pick(["Obviously.", "You're my friend. Where else would I be?"])), L(S, vals[0]), A("Close on " + H + "'s eyes. Slowly, the light comes back into them."),
        L(H, vals[1], "says", "standing up")] }),
      turn: () => ({ title: "The big turn", at: has("plan") ? pl : alt, time: "MORNING", what: "They face " + foe + " again, and this time " + H + " does it differently.", beats: [
        C("Sunrise. Second try."), A("Side by side, " + H + " and " + S + " face " + foe + "."), X("rumble"), L(S, "Same plan as before?"),
        L(H, pick(["No. A better one.", "No. This time we do it OUR way."])), A(H + " " + pick(g.trick) + "."), L(S, H + "... it's working!", "shouts"),
        L(H, d.fear ? "I'm still scared of " + d.fear + ". But I'm not stopping!" : "Don't stop now!", "shouts"), A(OUp + " blazes with light."), X("glow")] }),
      payoff: () => ({ title: "What changed", at: pl, time: "EVENING", what: H + " and " + S + " did it, and both of them are a little different now.", beats: [
        ...(has("turn") ? [] : [C("One more try."), A(H + " " + pick(g.trick) + "."), X("glow")]),
        ...act(pick(g.win), gkey === "sports" || gkey === "comedy" ? "cheer" : "sparkle"), L(S, "You did it!", "shouts"), L(H, "WE did it."), L(H, vals[2], "says", "smiling"),
        C("And that is how " + H + (d.plural ? " and " + S : "") + " managed to " + G + "."), A(pick(g.hook)), L(S, "...Did you see that?", "whispers"), C(style === "kids" ? "The End. (Or is it?)" : "To be continued...")] })
    };
    const p = {
      title: opts.title || titleFor(H, S, O, G, d, R), from: "idea", credit: "", logline: cap(idea).replace(/([^.!?])$/, "$1."), genre: gkey,
      cast: [
        { name: H, kind: heroKind, role: "Main character", look: (d.hk && !d.plural ? cap(d.hk) + ". " : "") + lookFor(H, heroKind) },
        { name: S, kind: friendKind, role: "Best friend and partner", look: lookFor(S, friendKind) }],
      scenes: order.map(k => { const m = M[k](); const P = placeOf(m.at[0]); return { place: m.at[0], label: m.at[1], int: P.int, time: m.time, title: m.title, what: m.what, beats: m.beats }; })
    };
    let id = 1; p.scenes.forEach(s => s.beats.forEach(b => { b.id = id++; })); p.nextId = id;
    return p;
  }
  function titleFor(H, S, O, G, d, R) {
    const np = !d.thing && d.goal && d.goal.match(/^\w+ (?:the|an?|his|her|their|my|our|some) ([^,]+)$/i);
    const obj = (np ? np[1] : the(O).replace(/^the /i, "")).replace(/ (that|which|with|in|of|on|at|a|the|to|no|nobody|from|for|before|sitting|taped|under|by|and)\b.*$/, "").split(" ").slice(0, 4).join(" ");
    const T = obj.split(" ").map(cap).join(" ");
    const opts = [H + " and the " + T, "The " + T];
    if (d.hk && !d.plural && words(d.hk).length > 2) opts.push(H + ", " + d.hk.replace(/^an? /, "the ").split(" ").map((w, i) => i ? cap(w) : w).join(" "));
    return opts[Math.floor(R() * opts.length)];
  }

  // ============================================================
  // PART 3: FROM BEATS TO PANELS AND PAGES
  // ============================================================
  const SHOTS = {
    wide:   { motion: "WIDE SHOT, slow pan across the whole place", comic: "SPLASH: wide shot of the whole place", webtoon: "WIDE, full width: let the reader arrive slowly", kids: "Big picture: show the whole place", manga: "WIDE SHOT, establishing", anime: "WS, slow pan" },
    full:   { motion: "FULL FIGURE, camera runs alongside, speed lines", comic: "FULL FIGURE, action pose", webtoon: "TALL PANEL: long drop, figure falls through the scroll", kids: "Show everyone from head to toe", manga: "FULL SHOT, speed lines", anime: "FS, tracking" },
    two:    { motion: "TWO SHOT, camera leans to whoever is talking", comic: "TWO SHOT", webtoon: "TWO SHOT, bubbles staggered down the strip", kids: "Show both of them talking", manga: "TWO SHOT", anime: "MS, two shot" },
    medium: { motion: "MEDIUM SHOT, gentle push in", comic: "MEDIUM SHOT", webtoon: "MEDIUM SHOT", kids: "Show them from the waist up", manga: "MEDIUM SHOT", anime: "MS" },
    close:  { motion: "CLOSE-UP, slow push in on the face", comic: "CLOSE-UP", webtoon: "CLOSE-UP, edge to edge", kids: "Close up on the face", manga: "CLOSE-UP on the face", anime: "CU, slow push in" },
    over:   { motion: "OVER THE SHOULDER, slow drift", comic: "OVER THE SHOULDER", webtoon: "OVER THE SHOULDER", kids: "Look over one friend's shoulder", manga: "OVER THE SHOULDER", anime: "OTS" },
    low:    { motion: "LOW ANGLE, tilt up", comic: "WORM'S-EYE VIEW", webtoon: "LOW ANGLE, looking up the scroll", kids: "Look up from the ground", manga: "LOW ANGLE, dramatic", anime: "LOW ANGLE, tilt up" }
  };
  function buildPages(p, style) {
    const st = STYLES[style || p.style] || STYLES.manga; const pages = []; let cut = 1;
    p.scenes.forEach((s, si) => {
      const panels = []; let cur = null;
      const fresh = () => { cur = { beats: [] }; panels.push(cur); };
      const count = t => cur.beats.filter(b => b.t === t).length;
      s.beats.forEach(b => {
        const lines = cur ? cur.beats.filter(x => x.t === "line") : [];
        if (!cur || b.np) fresh();
        else if (p.framed) {   // the writer has already chosen the panels: only split one that would overflow
          if (b.t === "line" && (lines.length >= 2 || lines.length && words(lines[0].text + " " + b.text).length > ({ kids: 18, webtoon: 16 }[style] || 26)) || b.t === "caption" && count("caption") > 1 || b.t === "sfx" && count("sfx") > 1) fresh();
        }
        else if (b.t === "action" && (count("action") || lines.length)) fresh();
        else if (b.t === "caption" && (count("caption") || lines.length || count("action"))) fresh();
        else if (b.t === "line" && (lines.length >= 2 || (lines.length && lines[lines.length - 1].who === b.who) ||
          (lines.length && words(lines[0].text + " " + b.text).length > ({ kids: 18, webtoon: 16 }[style] || 26)))) fresh();
        else if (b.t === "sfx" && count("sfx")) fresh();
        cur.beats.push(b);
      });
      if (!panels.length) return;
      let prev = "";
      panels.forEach((pn, i) => {
        const txt = pn.beats.filter(b => b.t === "action" || b.t === "line").map(b => b.text).join(" "), act = pn.beats.find(b => b.t === "action"), lines = pn.beats.filter(b => b.t === "line");
        const spk = [...new Set(lines.map(l => l.who).filter(Boolean))];
        pn.who = spk.concat(p.cast.filter(c => !spk.includes(c.name) && act && wordRe(c.name, "i").test(act.text)).map(c => c.name)).slice(0, 3);
        pn.mood = moodOf(txt); if (lines.some(l => l.how === "shouts") && pn.mood === "calm") pn.mood = "surprised";
        let shot = i === 0 ? "wide" : spk.length > 1 ? "two" : act && sfxFor(act.text) ? "full" : lines.length ? (/[!]/.test(txt) || pn.mood !== "calm" ? "close" : "medium") : "medium";
        if (shot === prev) shot = { close: "over", medium: "low", two: "over", full: "low", wide: "full" }[shot] || "medium";
        if (shot === "over" && pn.who.length < 2) shot = prev === "medium" ? "close" : "medium";
        prev = pn.shot = shot; const own = ((p.book || {}).panels || {})[pn.beats[0].id] || {};      // the reader's own choices in the page editor
        if (SHOTS[own.shot]) pn.shot = shot = own.shot; if (own.mood) pn.mood = own.mood; pn.camera = SHOTS[shot][style || p.style] || SHOTS[shot].manga;
        const n = words(lines.map(l => l.text).join(" ")).length, cw = words(pn.beats.filter(b => b.t === "caption").map(b => b.text).join(" ")).length;
        pn.secs = Math.max(2, Math.round((n + cw) / 2.4 + (act ? 2 : 0) + (i === 0 ? 1 : 0)));
        pn.cut = cut++;
      });
      const nPages = Math.ceil(panels.length / st.maxPanels), per = Math.ceil(panels.length / nPages);
      for (let k = 0; k < panels.length; k += per) pages.push({ scene: si, panels: panels.slice(k, k + per) });
    });
    pages.forEach((pg, i) => { pg.n = i + 1; });
    return pages;
  }

  // The directions an artist needs, in one or two plain sentences.
  function artNote(p, scene, pn) {
    const act = pn.beats.find(b => b.t === "action");
    if (act) return act.text;
    const who = pn.who.length ? pn.who.join(" and ") : "";
    const feel = { scared: "looking frightened", sad: "looking down, quiet", angry: "furious", surprised: "eyes wide with surprise", happy: "smiling", determined: "looking sure and strong", calm: "listening" }[pn.mood];
    if (who) return who + (pn.shot === "wide" ? " in " + scene.label : "") + ", " + (pn.beats.some(b => b.t === "line") && pn.mood === "calm" ? "talking" : feel) + ".";
    return cap(scene.label) + ". Nobody in frame: let the place do the talking.";
  }
  function heading(s, i, style) {
    const place = s.label.replace(/^the /i, "");
    if (style === "kids") return "Scene " + (i + 1) + ": " + cap(s.label) + ", " + s.time.toLowerCase();
    return "SCENE " + (i + 1) + ". " + (s.int ? "INT." : "EXT.") + " " + place.toUpperCase() + " - " + s.time;
  }
  function sceneInfo(p, s) {
    const names = [...new Set(s.beats.map(b => b.t === "line" ? b.who : "").filter(Boolean).concat(p.cast.filter(c => s.beats.some(b => b.t !== "line" && b.t !== "sfx" && wordRe(c.name, "i").test(b.text))).map(c => c.name)))];
    const tally = {}; s.beats.forEach(b => { const m = moodOf(b.text || ""); if (m !== "calm") tally[m] = (tally[m] || 0) + 1; });
    const mood = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0] || "calm";
    return { names, mood, music: MOODS[mood].music, light: MOODS[mood].light };
  }
  // Television episodes have a set shape. Which part of the episode does this scene open?
  function episodeMark(i, n) {
    if (n < 3) return i === 0 ? "PART A" : "";
    if (i === 0) return "COLD OPEN (before the opening song)";
    if (i === 1) return "OPENING SONG, then PART A";
    if (i === Math.ceil((n + 1) / 2)) return "EYECATCH (the half-way title card), then PART B";
    return "";
  }

  // ---------- Plain-text versions, for downloading or pasting anywhere ----------
  const say = (b, style) => b.how === "thinks" ? "(thinking)" : b.note ? "(" + b.note + ")" : b.how === "shouts" ? "(shouting)" : b.how === "whispers" ? "(quietly)" : "";
  function headText(p, style) {
    return [p.title.toUpperCase(), STYLES[style].label + " version" + (p.credit ? "\n" + p.credit : ""), "", "THE STORY", p.logline, "", "CAST"]
      .concat(p.cast.map(c => "- " + c.name.toUpperCase() + " (" + c.role + "). " + c.look)).join("\n");
  }
  function sceneText(p, style) {
    const out = [headText(p, style)]; let cut = 1;
    const pages = buildPages(p, style);
    p.scenes.forEach((s, i) => {
      const inf = sceneInfo(p, s), mark = style === "anime" ? episodeMark(i, p.scenes.length) : "";
      out.push("\n" + (mark ? "=== " + mark + " ===\n\n" : "") + heading(s, i, style) + (s.title ? "  \"" + s.title + "\"" : ""));
      out.push("What happens: " + s.what + "\nIn this scene: " + (inf.names.join(", ") || "nobody yet") + "\nMood: " + inf.mood + ". Music: " + inf.music + ". Light: " + inf.light + ".\n");
      const beat = b => {
        if (b.t === "line") return (b.who || "?").toUpperCase() + (say(b) ? " " + say(b) : "") + "\n    " + b.text;
        if (b.t === "sfx") return (jp(style) ? "SFX: " : "SOUND: ") + sfxText(b, style);
        if (b.t === "caption") return (style === "kids" ? "STORYTELLER: " : "NARRATOR (V.O.)\n    ") + b.text;
        return b.text;
      };
      if (style === "anime") pages.filter(pg => pg.scene === i).forEach(pg => pg.panels.forEach(pn => {
        out.push("CUT " + (cut++) + "  [" + pn.camera + ", " + pn.secs + "s]\n" + pn.beats.map(beat).join("\n") + "\n");
      }));
      else out.push(s.beats.map(beat).join("\n\n"));
    });
    return out.join("\n").trim() + "\n";
  }
  function comicText(p, style) {
    const out = [headText(p, style), "\n" + STYLES[style].tip];
    buildPages(p, style).forEach(pg => {
      out.push("\n" + "=".repeat(40) + "\n" + STYLES[style].unit.toUpperCase() + " " + pg.n + "  (" + pg.panels.length + (pg.panels.length === 1 ? " panel)" : " panels)") + "\n" + heading(p.scenes[pg.scene], pg.scene, style));
      pg.panels.forEach((pn, i) => {
        out.push("\nPANEL " + (i + 1) + "  [" + pn.camera + "]\nDRAW: " + artNote(p, p.scenes[pg.scene], pn));
        pn.beats.forEach(b => {
          if (b.t === "caption") out.push("CAPTION: " + b.text);
          if (b.t === "sfx") out.push("SFX: " + sfxText(b, style) + (b.key && jp(style) ? " = " + SFX[b.key].m : ""));
          if (b.t === "line") out.push((b.who || "?").toUpperCase() + (b.how === "thinks" ? " (thought bubble)" : b.how === "shouts" ? " (spiky bubble)" : b.how === "whispers" ? " (small bubble)" : "") + ": " + b.text);
        });
      });
    });
    return out.join("\n").trim() + "\n";
  }

  return {
    STYLES, artStyle, jp, LENGTHS, GENRES, SFX, MOODS, KIND_NAMES, VALUES,
    fromProse, fromScript, looksLikeScript, fromIdea, fromAI, buildPages, artNote, heading, sceneInfo, episodeMark, sfxText, sceneText, comicText, say, wordRe, hash,
    _test: { rejoin, straighten, readParagraph, sentences, readIdea, trimTo, findPlace, kindOf, words, pieces }
  };
})();
if (typeof module !== "undefined") module.exports = ComicEngine;
