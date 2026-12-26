"use strict";
// Draws every picture of a Short. Same looks and motion as the PC app (tools/make_short.py).
const W = 1080, H = 1920, MARGIN = 90, TOP = 140, BOTTOM = H - 230, GAP = 22;
const LAYOUTS = { "Caption on top, 2 photos side by side": "side", "Caption on top, 2 photos stacked": "classic", "2 photos on top, caption below": "lowcard", "1 big photo, caption below": "hero", "Photo, caption, photo": "sandwich" };
const COLORS = {   // card, text, line
  "Black + white": ["#000000", "#ffffff", "#ffffff"], "Black + gold": ["#0c0c0c", "#ffffff", "#ffcd00"], "White (tribute)": ["#f5f5f5", "#0f0f0f", "#787878"], "Cream (prayer)": ["#faf3eb", "#3c1e19", "#c4783c"],
  "Red": ["#a71930", "#ffffff", "#ffffff"], "Purple + gold": ["#552582", "#ffffff", "#fdb927"], "Green": ["#004c54", "#ffffff", "#a5acaf"], "Navy": ["#0c2350", "#ffffff", "#78b4ff"] };
const FONTS = { "Strong": '900 {}px "Arial Black", Roboto, system-ui, sans-serif', "Clean": "700 {}px Verdana, Roboto, system-ui, sans-serif", "Serif": '700 {}px Georgia, "Noto Serif", serif',
  "Round": '700 {}px "Trebuchet MS", "Avenir Next", Roboto, sans-serif', "Narrow": '700 {}px "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif-condensed, sans-serif' };
const LABEL_FONT = "700 {}px Arial, Roboto, system-ui, sans-serif";
const ANIMS = {
  photo: ["Photos", "How the photos arrive", { "Slide in": "slide", "Both sides": "sides", "Rise up": "up", "Pop": "pop", "Fade in": "fade", "None": "none" }],
  move: ["Move", "How the photos move after that", { "Slow zoom": "zoom", "Side to side": "pan", "Beat": "pulse", "Still": "still" }],
  text: ["Caption", "How the caption arrives", { "None": "none", "Word by word": "words", "Fade in": "fade", "Rise up": "up", "Pop": "pop" }],
  effect: ["Effect", "Something on top", { "None": "none", "Snow": "snow", "Confetti": "confetti", "Gold stars": "sparkle" }] };

const newCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const ease = x => 1 - (1 - clamp(x, 0, 1)) ** 3;
const back = x => { x = clamp(x, 0, 1) - 1; return 1 + 2.7 * x ** 3 + 1.7 * x ** 2; };
const measure = newCanvas(1, 1).getContext("2d");

function roundPath(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

// Gold words: the same rules as tools/make_short.py, change both
const NOT_NAMES = new Set("christmas eve thanksgiving easter new year monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december i i'm the a an he she it we you they his her its our your their this that these those is are was were did do does has have had can could will would should who what why when where how which and but or if in on at to for of with from after before now not no yes so send sending rest rip please let say".split(" ")), MOST_GOLD = 6;
const trimWord = w => w.replace(/^[^\p{L}\p{N}_]+|[^\p{L}\p{N}_]+$/gu, ""), bare = w => trimWord(w).toLowerCase();
const goldColor = hex => { const v = parseInt(hex.slice(1), 16); return (v >> 16) + (v >> 8 & 255) + (v & 255) > 380 ? "#b05400" : "#ffcd00"; };
function pickGold(caption, labels = []) {      // names on the photos, scores, WORDS IN CAPITALS, then other names
  const words = caption.split(/\s+/).filter(Boolean), plain = words.map(trimWord), known = new Set(labels.flatMap(t => t.split(/\s+/)).map(bare).filter(w => w.length > 2)), groups = [], out = [];
  const loud = plain.map(p => p.length > 2 && /\p{Lu}/u.test(p) && p === p.toUpperCase()), name = plain.map((p, i) => /^\p{Lu}/u.test(p) && !NOT_NAMES.has(p.toLowerCase()) && !loud[i]);
  for (let i = 0; i < words.length;) {
    let j = i; while (j < words.length && name[j] && (j === i || (plain[j - 1] && /[\p{L}\p{N}_.'\u2019]$/u.test(words[j - 1])))) j++;
    const before = words[i - 1], first = i === 0 || !plain[i - 1] || (/[.!?]["\u201d]?$/.test(before) && !/^([\p{L}\p{N}_]\.)+$|^(Jr|Sr|Dr|Mr|Mrs|St)\.$/u.test(before));
    if (j - i > 1 || (j - i === 1 && !first && plain[i].length > 3)) groups.push(plain.slice(i, j));
    i = Math.max(j, i + 1);
  }
  for (const g of [...plain.filter(p => known.has(p.toLowerCase())).map(p => [p]), ...plain.filter(p => /\p{Nd}/u.test(p)).map(p => [p]), ...plain.filter((p, i) => loud[i]).map(p => [p]), ...groups]) {
    const fresh = [...new Set(g.map(p => p.toLowerCase()))].filter(w => !out.includes(w)); if (out.length + fresh.length <= MOST_GOLD) out.push(...fresh);
  }
  return out;
}

function fitCard(caption, font, maxH) {
  const pad = 30, room = W - 2 * MARGIN - 2 * pad; let size, lines, lineH, best;
  for (size = 66; size > 33; size -= 2) {
    measure.font = font.replace("{}", size); lines = []; let line = "";
    for (const word of caption.split(/\s+/).filter(Boolean)) {
      const next = line ? line + " " + word : word;
      if (line && measure.measureText(next).width > room) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    lineH = Math.floor(size * 1.22);
    if (lines.length * lineH + 2 * pad > maxH || lines.some(l => measure.measureText(l).width > room)) continue;
    best = best || [size, lines, lineH];                      // the biggest that fits...
    if (lines.length < 2 || lines[lines.length - 1].includes(" ")) { best = [size, lines, lineH]; break; }   // ...or a bit smaller, so no word is alone on the last line
    if (best[0] - size >= 10) break;
  }
  if (best) [size, lines, lineH] = best;
  return { font: font.replace("{}", Math.max(size, 34)), size: Math.max(size, 34), lines, lineH, pad, h: lines.length * lineH + 2 * pad };
}

function plan(layout, capH) {      // -> caption y, photo boxes
  const bw = W - 2 * MARGIN, space = BOTTOM - TOP - capH;
  if (layout === "sandwich") { const ph = (space - 2 * GAP) / 2; return [TOP + ph + GAP, [[MARGIN, TOP, bw, ph], [MARGIN, TOP + ph + capH + 2 * GAP, bw, ph]]]; }
  if (layout === "side" || layout === "lowcard") {
    const ph = Math.min(space - GAP, 1000), pw = (bw - GAP) / 2, py = layout === "side" ? TOP + capH + GAP : TOP;
    return [layout === "side" ? TOP : TOP + ph + GAP, [[MARGIN, py, pw, ph], [MARGIN + pw + GAP, py, pw, ph]]];
  }
  if (layout === "hero") { const cy = BOTTOM - 70 - capH; return [cy, [[0, 0, W, H], [W - MARGIN - 320, cy - 290, 320, 320]]]; }
  const ph = (space - 2 * GAP) / 2;
  return [TOP, [[MARGIN, TOP + capH + GAP, bw, ph], [MARGIN, TOP + capH + 2 * GAP + ph, bw, ph]]];
}

// The part of a photo that shows: p.x, p.y = its middle (0-1), p.z = zoom. Until the user crops, the face area is guessed.
function region(p, w, h, hero) {
  const iw = p.img.width, ih = p.img.height, k = Math.min(iw / w, ih / h) / (p.z || 1), cw = w * k, ch = h * k;
  const mx = p.x ?? .5, my = p.y ?? (.35 + (hero ? .17 * ch / ih : 0));
  return [clamp(mx * iw - cw / 2, 0, iw - cw), clamp(my * ih - ch / 2, 0, ih - ch), cw, ch];
}

const BITS = (() => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, colors = ["#ffcd00", "#e63946", "#45a0ff", "#3cc878", "#ffffff", "#c85adc"];
  return Array.from({ length: 90 }, () => [rnd() * W, rnd() * H, .5 + rnd() * .5, rnd() * 6.28, colors[Math.floor(rnd() * 6)]]);
})();

function drawEffect(c, name, t) {
  const n = { snow: 90, confetti: 80, sparkle: 45 }[name] || 0;
  for (const [x0, y0, z, a, color] of BITS.slice(0, n)) {
    if (name === "sparkle") {
      const r = 26 * z * Math.max(Math.sin(t * 2.5 * z + a), 0), q = r * .16; if (r <= 2) continue;
      c.fillStyle = "#ffe178"; c.beginPath();
      [[0, -r], [q, -q], [r, 0], [q, q], [0, r], [-q, q], [-r, 0], [-q, -q]].forEach(([dx, dy]) => c.lineTo(x0 + dx, y0 + dy)); c.fill(); continue;
    }
    const y = (y0 + t * z * (name === "snow" ? 170 : 420)) % (H + 60) - 30, x = x0 + Math.sin(t * 1.5 + a) * 30;
    if (name === "snow") { c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, 8 * z, 0, 7); c.fill(); }
    else { c.save(); c.translate(x, y); c.rotate(a + t * 3); const h = 8 * z * Math.abs(Math.cos(t * 4 + a)) + 1; c.fillStyle = color; c.fillRect(-13 * z, -h, 26 * z, 2 * h); c.restore(); }
  }
}

// Work out everything that stays the same during the Short.
function prepare(s) {
  const hero = s.layout === "hero", colors = COLORS[s.color], card = fitCard(s.caption, FONTS[s.font], H * (hero ? .34 : .40)), [cy, boxes] = plan(s.layout, card.h);
  const photos = s.photos.map((p, i) => p && { p, i, box: boxes[i], src: region(p, boxes[i][2], boxes[i][3], hero && i === 0), circle: hero && i === 1 }).filter(Boolean);
  let bg = newCanvas(W / 4, H / 4), b = bg.getContext("2d"); const first = s.photos[0] || s.photos[1];
  if (first && !hero) {              // blurred photo behind everything: shrink it a lot, then enlarge it softly
    let im = first.img, r = region({ img: im }, W, H);
    for (const w of [135, 27, 13]) { const n = newCanvas(w, w * 16 / 9), x = n.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(im, ...r, 0, 0, n.width, n.height); im = n; r = [0, 0, n.width, n.height]; }
    for (const w of [27, 68, 270]) { const n = newCanvas(w, w * 16 / 9), x = n.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, n.width, n.height); im = n; }
    b.drawImage(im, 0, 0, bg.width, bg.height); b.fillStyle = "rgba(0,0,0,.35)"; b.fillRect(0, 0, bg.width, bg.height);
  } else { b.fillStyle = "#15171c"; b.fillRect(0, 0, bg.width, bg.height); }
  const words = [], gold = new Set(s.gold || []); measure.font = card.font;
  card.lines.forEach((line, i) => {
    let x = (W - measure.measureText(line).width) / 2; const y = cy + card.pad + i * card.lineH + card.lineH * .52;
    for (const w of line.split(" ")) { words.push([w, x, y, gold.has(bare(w)) ? goldColor(colors[0]) : colors[1]]); x += measure.measureText(w + " ").width; }
  });
  const shade = first && hero ? b.createLinearGradient(0, H * .353, 0, H) : null;
  if (shade) { shade.addColorStop(0, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(0,0,0,.71)"); }
  return { s, hero, colors, card, cy, photos, bg, words, shade, labels: s.photos.map(p => p && p.label ? tag(p.label, colors[2]) : null) };
}

function tag(text, accent) {
  const f = LABEL_FONT.replace("{}", 36); measure.font = f; const c = newCanvas(Math.min(measure.measureText(text).width + 28, 700), 54), x = c.getContext("2d");
  x.fillStyle = accent; x.fillRect(0, 0, c.width, 54); const v = parseInt(accent.slice(1), 16);
  x.fillStyle = (v >> 16) + (v >> 8 & 255) + (v & 255) > 380 ? "#000" : "#fff"; x.font = f; x.textBaseline = "middle"; x.fillText(text, 14, 28); return c;
}

function drawFrame(c, P, t, dur) {
  const { s, hero, colors, card, cy } = P, an = s.anim, late = [];
  c.imageSmoothingQuality = "high"; c.drawImage(P.bg, 0, 0, W, H);
  for (const { p, i, box, src, circle } of P.photos) {
    let [x, y, w, h] = box, [sx, sy, sw, sh] = src, q = i ? 1 - t / dur : t / dur, k = 1 / (1 + .1 * q), side = .5, alpha = 1, scale = 1;
    if (an.move === "pan") { k = .89; side = q; } else if (an.move === "pulse") k = 1 / (1.02 + .06 * (1 - (t * 2) % 1) ** 3); else if (an.move === "still") k = 1;
    sx += (sw - sw * k) * side; sy += (sh - sh * k) / 2; sw *= k; sh *= k;
    const now = (t - .25 * i) / .55, how = an.photo;
    if ((how === "slide" || how === "sides") && i) x += (1 - ease(now)) * (W - x);
    else if (hero && !i) { /* the big photo stays put */ }
    else if (how === "sides") x -= (1 - ease(now)) * (x + w);
    else if (how === "up") y += (1 - ease(now)) * (H - y);
    else if (how === "fade") alpha = ease(now);
    else if (how === "pop") scale = Math.max(back(now), .02);
    const paint = () => {
      c.save(); c.globalAlpha = alpha; c.translate(x + w / 2, y + h / 2); c.scale(scale, scale); c.translate(-w / 2, -h / 2);
      if (circle) { c.fillStyle = colors[2]; c.beginPath(); c.arc(w / 2, h / 2, w / 2 + 8, 0, 7); c.fill(); c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, 7); }
      else roundPath(c, 0, 0, w, h, hero ? 0 : 18);
      c.save(); c.clip(); c.drawImage(p.img, sx, sy, sw, sh, 0, 0, w, h); if (P.labels[i] && !hero) c.drawImage(P.labels[i], 18, 18); c.restore();
      if (circle && P.labels[i]) c.drawImage(P.labels[i], (w - P.labels[i].width) / 2, -40);
      c.restore();
    };
    circle ? late.push(paint) : paint();
  }
  if (P.shade) { c.fillStyle = P.shade; c.fillRect(0, 0, W, H); }
  drawEffect(c, an.effect, t);
  if (hero && P.labels[0]) c.drawImage(P.labels[0], MARGIN, cy - 74);
  if (card.lines.length) {
    const now = t / .6, each = Math.min(dur * .25, 3) / P.words.length; c.save();
    if (an.text === "fade") c.globalAlpha = ease(now);
    else if (an.text === "up") c.translate(0, (1 - ease(now)) * (H - cy));
    else if (an.text === "pop") { const z = Math.max(back(now), .02), my = cy + card.h / 2; c.translate(W / 2, my); c.scale(z, z); c.translate(-W / 2, -my); }
    const a = c.globalAlpha; c.globalAlpha = a * .933; roundPath(c, MARGIN, cy, W - 2 * MARGIN, card.h, 22); c.fillStyle = colors[0]; c.fill(); c.globalAlpha = a;
    c.lineWidth = 6; c.strokeStyle = colors[2]; roundPath(c, MARGIN + 3, cy + 3, W - 2 * MARGIN - 6, card.h - 6, 20); c.stroke();
    c.font = card.font; c.textBaseline = "middle";
    P.words.forEach(([word, x, y, color], i) => { c.fillStyle = color; if (an.text === "words") c.globalAlpha = clamp((t - i * each) / .15, 0, 1); if (c.globalAlpha) c.fillText(word, x, y); });
    c.restore();
  }
  if (s.channel) { c.font = LABEL_FONT.replace("{}", 34); c.textBaseline = "top"; c.lineJoin = "round"; c.lineWidth = 6; c.strokeStyle = "#000"; c.strokeText(s.channel, MARGIN, H - 215); c.fillStyle = "#fff"; c.fillText(s.channel, MARGIN, H - 215); }
  late.forEach(f => f());
}
