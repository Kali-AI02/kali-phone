"use strict";
// Kali for phones: the screens, saving on the phone, and playing. draw.js makes the pictures, video.js makes the MP4.
const STYLES = {   // look, colour, font, photos, move, caption, effect, music
  "Breaking news": ["classic", "Red", "Strong", "slide", "zoom", "none", "none", "hype"], "Game result": ["side", "Navy", "Clean", "sides", "pulse", "none", "confetti", "sports"],
  "Versus": ["side", "Black + gold", "Strong", "sides", "pulse", "pop", "none", "hype"], "Celebrity": ["lowcard", "Purple + gold", "Round", "up", "zoom", "none", "sparkle", "hype"],
  "Tribute": ["hero", "White (tribute)", "Serif", "fade", "zoom", "none", "none", "sad"], "Prayer": ["lowcard", "Cream (prayer)", "Serif", "fade", "zoom", "none", "none", "sad"] };
const EMOJI = "😳 😱 😢 💔 🙏 🕊️ ❤️ 🔥 👑 👀 🏈 🏀 ⚾ 🥊 🎤 🎉 🏆 👇".split(" ");
const MUSIC = { "Hype beat": "hype", "Sports beat": "sports", "Sad piano": "sad", "My music": "own", "No music": "none" };
const TABS = ["Photos", "Caption", "Style", "Motion", "Music"];

const $ = id => document.getElementById(id), view = $("view").getContext("2d");
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) k.includes("-") || k === "role" ? e.setAttribute(k, props[k]) : e[k] = props[k]; e.append(...kids.filter(x => x != null)); return e; };
const btn = (text, onclick, className = "") => el("button", { textContent: text, onclick, className, type: "button" });
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const pick = () => 1 + Math.floor(Math.random() * 4);

const blank = () => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), caption: "", photos: [null, null], layout: "classic", color: "Black + white", font: "Strong", style: "", gold: [],
  anim: { photo: "slide", move: "zoom", text: "none", effect: "none" }, seconds: 9.5, music: { kind: "hype", tune: pick(), start: 0, name: "", blob: null }, channel: store.get("channel") || "" });
let S = blank(), tab = "Photos", P = null, playing = null, busy = false, picking = 0, song = null, songKey = "", songJob = 0, actx = null;

function say(text, bad) { $("status").textContent = text; $("status").className = bad ? "bad" : ""; }
const ready = () => S.photos.some(Boolean) && S.caption.trim();
const hintText = () => !S.photos.some(Boolean) ? "Add a photo to start." : !S.caption.trim() ? "Now type a caption." : "Ready. Tap PLAY to watch it.";

// ---- preview and playing
let waiting = false;
function show() {                 // draw the preview once, soon
  if (waiting) return; waiting = true;
  requestAnimationFrame(() => { waiting = false; if (playing) return; P = prepare(S); still(); });
}
function still() { view.setTransform(.5, 0, 0, .5, 0, 0); drawFrame(view, P, Math.max(S.seconds * .4, 1.2), S.seconds); }
function changed(redraw = true) { if (playing) stop(); if (redraw) show(); if (!busy) say(hintText()); saveSoon(); }

function audio() {                // must be called from a tap, or phones keep it silent
  if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) { /* older phones */ } }
  if (actx.state !== "running") actx.resume().catch(() => {});
  return actx;
}

async function loadSong() {       // -> the decoded music, or null for no music
  const m = S.music, key = m.kind === "own" ? "own" + m.id : m.kind + m.tune;
  if (m.kind === "none" || (m.kind === "own" && !m.blob)) { song = null; songKey = ""; return null; }
  if (songKey === key && song) return song;
  const job = ++songJob, data = m.kind === "own" ? await m.blob.arrayBuffer() : await fetch(`music/${m.kind}${m.tune}.m4a`).then(r => { if (!r.ok) throw new Error("no tune"); return r.arrayBuffer(); });
  const buf = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(data);
  if (job === songJob) { song = buf; songKey = key; }
  return buf;
}

async function play() {
  if (playing) return stop();
  if (!S.photos.some(Boolean) && !S.caption.trim()) return say(hintText(), true);
  const ctx = audio(), me = playing = { src: null }; $("play").textContent = "STOP"; say("Getting ready...");
  let music = null; try { music = await loadSong(); } catch (e) { say("The music could not be loaded.", true); }
  if (playing !== me) return;
  P = prepare(S); const len = S.seconds, t0 = ctx.currentTime + .05, clock0 = performance.now(), running = ctx.state === "running";
  if (music) me.src = playMusic(ctx, ctx.destination, music, S.music.start, len, t0);
  const tick = () => {
    if (playing !== me) return;
    const t = running ? ctx.currentTime - t0 : (performance.now() - clock0) / 1000;
    if (t >= len) return stop();
    view.setTransform(.5, 0, 0, .5, 0, 0); drawFrame(view, P, Math.max(t, 0), len); say(`${Math.max(t, 0).toFixed(1)} / ${len} seconds`); requestAnimationFrame(tick);
  }; tick();
}
function stop() {
  if (!playing) return; const src = playing.src; playing = null; if (src) try { src.stop(); } catch (e) { /* already ended */ }
  $("play").textContent = "PLAY"; say(hintText()); show();
}

// ---- making the video
async function make() {
  if (busy) return; if (!ready()) { openTab(S.photos.some(Boolean) ? "Caption" : "Photos"); return say(hintText(), true); }
  stop(); audio(); busy = true; let cancelled = false, lock = null;
  const bar = el("progress", { max: 1, value: 0, "aria-label": "Making your Short" }), note = el("p", { className: "hint", textContent: "Keep Kali open until it is done." });
  sheet(el("h2", { textContent: "Making your Short..." }), bar, note, btn("Cancel", () => { cancelled = true; }));
  try {
    try { lock = await navigator.wakeLock.request("screen"); } catch (e) { /* not on this phone */ }
    const music = await loadSong(), plan = prepare(S), tell = v => { bar.value = v; }, cfg = await canEncode(); let blob = null;
    if (cfg) try { blob = await makeFast(cfg, plan, S.seconds, music, S.music.start, tell, () => cancelled); } catch (e) { console.warn("fast way failed", e); }
    if (!blob && !cancelled) { note.textContent = `This phone needs about ${Math.ceil(S.seconds)} seconds. Keep Kali open.`; blob = await makeSlow(plan, S.seconds, music, S.music.start, tell, () => cancelled, audio()); }
    if (cancelled || !blob) { closeSheet(); say("Stopped."); } else { await save(); done(blob); say("Your Short is made."); }
  } catch (e) { console.error(e); closeSheet(); say(e.message || "The video could not be made.", true); }
  finally { busy = false; if (lock) lock.release().catch(() => {}); }
}

function title() { return S.caption.trim().split(/\s+/).slice(0, 5).join(" ") || "New Short"; }
function done(blob) {
  const ext = blob.type.includes("webm") ? "webm" : "mp4", base = title().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "short", file = new File([blob], `${base}.${ext}`, { type: blob.type }), url = URL.createObjectURL(blob);
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] })), link = el("a", { href: url, download: file.name, textContent: canShare ? "Download the file instead" : "Save the video" });
  if (!canShare) link.className = "gold chip";
  const share = canShare && btn("Save or share", async () => { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== "AbortError") link.click(); } }, "gold big");
  if (share) share.style.width = "100%";
  sheet(el("div", { id: "done" }, el("h2", { textContent: "Your Short is ready" }), el("video", { src: url, controls: true, playsInline: true, loop: true }), share || null,
    canShare ? el("p", { className: "hint", textContent: "On iPhone, choose Save Video to put it in Photos." }) : null, link), btn("Back to editing", closeSheet));
  onSheetClose = () => setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---- pop-up sheet
let onSheetClose = null, before = null;
function sheet(...kids) { if ($("sheet").hidden) before = document.activeElement; $("sheetBody").replaceChildren(...kids); $("sheet").hidden = false; const f = $("sheetBody").querySelector("button"); if (f) f.focus({ preventScroll: true }); }
function closeSheet() { $("sheet").hidden = true; $("sheetBody").replaceChildren(); const f = onSheetClose; onSheetClose = null; if (f) f(); if (before && before.isConnected) before.focus({ preventScroll: true }); }

// ---- photos
async function readPhoto(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const im = new Image(); im.src = url; await im.decode(); const k = Math.min(1, 2200 / Math.max(im.naturalWidth, im.naturalHeight)), c = newCanvas(im.naturalWidth * k, im.naturalHeight * k);
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return c;
  } finally { URL.revokeObjectURL(url); }
}
const toBlob = (c, q = .93) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("photo")), "image/jpeg", q));
async function addPhoto(i, file) {
  const mine = S; say("Opening the photo...");
  try { const img = await readPhoto(file), blob = await toBlob(img), old = mine.photos[i]; if (S !== mine) return; S.photos[i] = { img, blob, label: old ? old.label : "", x: null, y: null, z: 1 }; changed(); if (tab === "Photos") panel(); }
  catch (e) { console.warn(e); say("That photo could not be opened. Try a JPG or PNG.", true); }
}
function thumbOf(p) { const c = newCanvas(184, 232), k = Math.max(184 / p.img.width, 232 / p.img.height), w = p.img.width * k, h = p.img.height * k; c.getContext("2d").drawImage(p.img, (184 - w) / 2, (232 - h) * .3, w, h); return c.toDataURL("image/jpeg", .8); }

function crop(i) {
  const p = S.photos[i], old = [p.x, p.y, p.z], hero = S.layout === "hero" && !i, [, , bw, bh] = prepare(S).photos.find(o => o.i === i).box;
  const room = Math.min(innerWidth, 620) - 32, k = Math.min(room / bw, innerHeight * .5 / bh), c = newCanvas(bw * k * 2, bh * k * 2), x = c.getContext("2d"), fingers = new Map(); c.id = "cropper"; c.style.width = bw * k + "px";
  const zoom = el("input", { type: "range", min: 1, max: 4, step: .01, value: p.z, "aria-label": "Zoom" }); let gap = 0;
  const fix = () => { const r = region(p, bw, bh, hero); p.x = (r[0] + r[2] / 2) / p.img.width; p.y = (r[1] + r[3] / 2) / p.img.height; x.imageSmoothingQuality = "high"; x.drawImage(p.img, ...r, 0, 0, c.width, c.height); return r; };
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) gap = spread(); };
  c.onpointermove = e => {
    const f = fingers.get(e.pointerId); if (!f) return; const r = region(p, bw, bh, hero), size = c.getBoundingClientRect(), n = fingers.size;
    p.x -= (e.clientX - f[0]) / size.width * r[2] / p.img.width / n; p.y -= (e.clientY - f[1]) / size.height * r[3] / p.img.height / n; fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (n === 2) { const g = spread(); p.z = clamp(p.z * g / gap, 1, 4); gap = g; zoom.value = p.z; } fix();
  };
  c.onpointerup = c.onpointercancel = e => fingers.delete(e.pointerId);
  zoom.oninput = () => { p.z = +zoom.value; fix(); };
  fix();
  sheet(el("h2", { textContent: `Crop photo ${i + 1}` }), el("p", { className: "hint", textContent: "Drag the photo to move it. Pinch or use the slider to zoom." }), c, zoom,
    el("div", { className: "row" }, btn("Cancel", () => { [p.x, p.y, p.z] = old; closeSheet(); }), btn("Reset", () => { p.x = p.y = null; p.z = zoom.value = 1; fix(); }), btn("Done", () => { closeSheet(); changed(); }, "gold")));
}

// ---- the 5 tabs
function openTab(name) { tab = name; [...$("tabs").children].forEach(b => b.setAttribute("aria-selected", b.textContent === name)); panel(); $("panel").scrollTop = 0; }
const choose = (options, value, onchange, label) => { const s = el("select", { "aria-label": label }, ...Object.entries(options).map(([t, v]) => el("option", { textContent: t, value: v }))); s.value = value; s.onchange = () => onchange(s.value); return s; };
const field = (label, input, cls = "") => el("label", { className: cls }, label, input);
const same = o => Object.fromEntries(Object.keys(o).map(k => [k, k]));

const PAGES = {
  Photos: () => S.photos.map((p, i) => {
    const ask = () => { picking = i; $("pickPhoto").value = ""; $("pickPhoto").click(); }, t = btn(p ? "" : "+", ask, "thumb"); t.setAttribute("aria-label", `Choose photo ${i + 1}`); if (p) t.style.backgroundImage = `url(${thumbOf(p)})`;
    const label = el("input", { type: "text", value: p ? p.label : "", placeholder: "Name on photo", maxLength: 40, disabled: !p, "aria-label": `Name on photo ${i + 1}` }); label.oninput = () => { p.label = label.value; changed(); };
    return el("div", { className: "photo" }, t, el("div", {}, el("h2", { textContent: `Photo ${i + 1}` }),
      el("div", { className: "row" }, btn(p ? "Change" : "Choose photo", ask, p ? "" : "gold"), p && btn("Crop", () => crop(i)), p && btn("Remove", () => { S.photos[i] = null; changed(); panel(); })), label));
  }),
  Caption: () => {
    const box = el("textarea", { rows: 4, value: S.caption, placeholder: "Say what happened, then ask a question.", "aria-label": "Caption" }), count = el("p", { className: "hint" });
    const words = () => { const n = S.caption.trim().split(/\s+/).filter(Boolean).length; count.textContent = `${n} words. Best is 28 or less.`; count.className = n > 28 ? "hint bad" : "hint"; };
    box.oninput = () => { S.caption = box.value; words(); changed(); golds(); }; words();
    const chosen = el("div", { className: "chips gold-words" }), tap = w => { S.gold = S.gold.includes(w) ? S.gold.filter(x => x !== w) : [...S.gold, w]; changed(); golds(); };
    const golds = () => chosen.replaceChildren(...[...new Map(S.caption.split(/\s+/).filter(w => bare(w)).map(w => [bare(w), trimWord(w)]).reverse()).entries()].reverse().map(([w, t]) => { const b = btn(t, () => tap(w), "chip"); b.setAttribute("aria-pressed", S.gold.includes(w)); return b; }));
    const auto = btn("Auto", () => { S.gold = pickGold(S.caption, S.photos.map(p => p ? p.label : "")); changed(); golds(); if (!S.gold.length) say("No names or scores found. Tap the words you want."); }, "gold");
    golds();
    const add = e => { const a = box.selectionStart, b = box.selectionEnd, pre = a && !/\s$/.test(box.value.slice(0, a)) ? " " : ""; box.setRangeText(pre + e + " ", a, b, "end"); box.oninput(); };
    return [box, count, el("div", { className: "emoji" }, ...EMOJI.map(e => { const b = btn(e, () => add(e)); b.onpointerdown = ev => ev.preventDefault(); return b; })),
      el("h2", { className: "space", textContent: "Gold words" }), el("p", { className: "hint", textContent: "Tap Auto, or tap the words you want in gold." }), el("div", { className: "row" }, auto, btn("Clear", () => { S.gold = []; changed(); golds(); })), chosen];
  },
  Style: () => {
    const channel = el("input", { type: "text", value: S.channel, placeholder: "Shown at the bottom", maxLength: 40 }); channel.oninput = () => { S.channel = channel.value; store.set("channel", S.channel); changed(); };
    const secs = el("input", { type: "number", min: 3, max: 60, step: .5, value: S.seconds, inputMode: "decimal" }); secs.onchange = () => { S.seconds = clamp(Math.round((parseFloat(secs.value) || 9.5) * 2) / 2, 3, 60); secs.value = S.seconds; fitStart(); changed(); };
    const own = (k, redo) => v => { S[k] = v; S.style = ""; changed(); if (redo) panel(); };
    return [el("div", { className: "styles" }, ...Object.keys(STYLES).map(name => { const b = el("button", { type: "button", onclick: () => useStyle(name), className: S.style === name ? "on" : "", "aria-pressed": S.style === name }, stylePicture(name), name); return b; })),
      el("div", { className: "fields" }, field("Look", choose(LAYOUTS, S.layout, own("layout", true), "Look"), "wide"), field("Colour", choose(same(COLORS), S.color, own("color", true), "Colour")), field("Font", choose(same(FONTS), S.font, own("font", true), "Font")), field("Channel name", channel), field("Seconds", secs))];
  },
  Motion: () => Object.entries(ANIMS).flatMap(([k, [name, hint, options]]) => [el("h2", { textContent: name }), el("p", { className: "hint", textContent: hint }), chips(options, S.anim[k], v => { S.anim[k] = v; S.style = ""; changed(); panel(); })]),
  Music: () => {
    const m = S.music, kids = [chips(MUSIC, m.kind, v => { if (v === "own" && (m.kind === "own" || !m.blob)) return askSong(); m.kind = v; m.start = 0; changed(false); panel(); })];
    if (m.kind === "none") return [...kids, el("p", { className: "hint", textContent: "Your Short will be silent." })];
    const wave = el("canvas", { id: "wave", width: 1100, height: 168, "aria-label": "The song. Tap where you want it to start." }), at = el("b"), info = el("p", { className: "hint", textContent: m.kind === "own" ? m.name : "Kali's own tune, free to use." });
    const draw = () => { at.textContent = clock(m.start); drawWave(wave); }, move = v => { m.start = v; fitStart(); draw(); changed(false); };
    const touch = e => { if (!song || e.buttons === 0) return; const r = wave.getBoundingClientRect(); move((e.clientX - r.left) / r.width * song.duration); };
    wave.onpointerdown = e => { wave.setPointerCapture(e.pointerId); touch(e); }; wave.onpointermove = touch;
    song = songKey ? song : null; loadSong().then(() => { fitStart(); if (wave.isConnected) draw(); }).catch(e => { console.warn(e); info.textContent = "That music could not be opened. Try an MP3 or M4A file."; info.className = "hint bad"; });
    kids.push(info, el("p", { className: "hint", textContent: "Tap the song where you want it to start. The gold part is what people will hear." }), wave, el("p", {}, "Starts at ", at),
      el("div", { className: "row" }, btn("Start", () => move(0)), btn("Middle", () => song && move((song.duration - S.seconds) / 2)), btn("- 1 sec", () => move(m.start - 1)), btn("+ 1 sec", () => move(m.start + 1))),
      el("div", { className: "row" }, m.kind === "own" ? btn("Choose another song", askSong) : btn("Another tune", () => { m.tune = m.tune % 4 + 1; m.start = 0; changed(false); panel(); })));
    return kids;
  } };
const chips = (options, value, onpick) => el("div", { className: "chips" }, ...Object.entries(options).map(([t, v]) => { const b = btn(t, () => onpick(v), "chip"); b.setAttribute("aria-pressed", v === value); return b; }));
function panel() { $("panel").replaceChildren(...PAGES[tab]()); }

function useStyle(name) {         // the user's own song stays
  const [layout, color, font, photo, move, text, effect, mood] = STYLES[name]; Object.assign(S, { layout, color, font, style: name, anim: { photo, move, text, effect } });
  if (S.music.kind !== "own" && S.music.kind !== "none" && S.music.kind !== mood) Object.assign(S.music, { kind: mood, tune: pick(), start: 0 });
  changed(); panel();
}
const pictures = {};
function stylePicture(name) {     // a small example of the style, drawn by the real drawing code
  const c = newCanvas(180, 320), x = c.getContext("2d");
  if (!pictures[name]) {
    const person = (bg, fg) => { const p = newCanvas(600, 800), d = p.getContext("2d"); d.fillStyle = bg; d.fillRect(0, 0, 600, 800); d.fillStyle = fg; d.beginPath(); d.arc(300, 300, 105, 0, 7); d.fill(); roundPath(d, 110, 440, 380, 460, 150); d.fill(); return { img: p, label: "", x: null, y: null, z: 1 }; };
    const [layout, color, font, photo, move, text, effect] = STYLES[name], big = newCanvas(W, H), b = big.getContext("2d"), s = { caption: "Say what happened here. Who wins this one?", photos: [person("#6f7788", "#c9d0de"), person("#8b8175", "#ded5ca")], layout, color, font, channel: "", anim: { photo, move, text, effect } };
    drawFrame(b, prepare(s), 4, 9.5); const mid = newCanvas(360, 640), g = mid.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(big, 0, 0, 360, 640); pictures[name] = mid;
  }
  x.imageSmoothingQuality = "high"; x.drawImage(pictures[name], 0, 0, 180, 320); return c;
}

// ---- music
const clock = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
function fitStart() { const end = song ? Math.max(song.duration - S.seconds, 0) : Infinity; S.music.start = clamp(Math.round(S.music.start * 10) / 10, 0, end); }
function askSong() { $("pickMusic").value = ""; $("pickMusic").click(); }
async function addSong(file) {
  if (file.size > 80e6) return say("That song is too big. Use one under 80 MB.", true);
  const old = S.music; S.music = { kind: "own", id: Date.now(), tune: old.tune, start: 0, name: file.name, blob: file }; if (playing) stop(); say("Opening the song...");
  try { await loadSong(); changed(false); } catch (e) { S.music = old; say("That music could not be opened. Try an MP3 or M4A file.", true); }
  if (tab === "Music") panel();
}
let bars = null, barsOf = null;
function drawWave(c) {
  const x = c.getContext("2d"), n = 183, w = c.width, h = c.height; x.clearRect(0, 0, w, h); if (!song) return;
  if (barsOf !== song) { const d = song.getChannelData(0), step = Math.floor(d.length / n), hop = Math.max(1, Math.floor(step / 400)); bars = Array.from({ length: n }, (_, i) => { let m = 0; for (let k = i * step; k < (i + 1) * step; k += hop) m = Math.max(m, Math.abs(d[k])); return m; }); const top = Math.max(...bars, .01); bars = bars.map(v => v / top); barsOf = song; }
  const a = S.music.start / song.duration * w, b = Math.min((S.music.start + S.seconds) / song.duration, 1) * w; x.fillStyle = "rgba(255,201,51,.2)"; x.fillRect(a, 0, b - a, h);
  bars.forEach((v, i) => { const px = i * w / n; x.fillStyle = px >= a - 2 && px < b ? "#ffc933" : "#646a78"; x.fillRect(px + 1, h / 2 - v * h * .44 - 1, 3.4, v * h * .88 + 2); });
}

// ---- saving on the phone
const db = () => new Promise((ok, no) => { const r = indexedDB.open("kali", 1); r.onupgradeneeded = () => r.result.createObjectStore("shorts", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function table(mode, work) { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction("shorts", mode), r = work(t.objectStore("shorts")); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } }
let timer = 0;
function saveSoon() { clearTimeout(timer); timer = setTimeout(() => save(), 700); }
async function save() {
  clearTimeout(timer); timer = 0; if (!S.photos.some(Boolean) && !S.caption.trim()) return;
  const c = newCanvas(135, 240), x = c.getContext("2d"); x.scale(.125, .125); drawFrame(x, prepare(S), Math.max(S.seconds * .4, 1.2), S.seconds);
  const { photos, ...rest } = S, row = { ...rest, title: title(), updated: Date.now(), thumb: c.toDataURL("image/jpeg", .8), photos: photos.map(p => p && { blob: p.blob, label: p.label, x: p.x, y: p.y, z: p.z }) };
  try { await table("readwrite", t => t.put(row)); store.set("last", S.id); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
  catch (e) { console.warn(e); say("Kali could not save on this phone. Is it full?", true); }
}
async function open(id) {
  const row = await table("readonly", t => t.get(id)); if (!row) return false; stop();
  const photos = await Promise.all(row.photos.map(async p => p && { ...p, img: await readPhoto(p.blob) })), { title: _t, updated: _u, thumb: _h, ...rest } = row;
  S = { ...blank(), ...rest, photos }; song = null; songKey = ""; store.set("last", id); openTab("Photos"); show(); say(hintText()); return true;
}
async function fresh() { stop(); if (timer) await save(); S = blank(); song = null; songKey = ""; openTab("Photos"); show(); say(hintText()); }
async function list() {
  stop(); if (timer) await save(); let rows = []; try { rows = (await table("readonly", t => t.getAll())).sort((a, b) => b.updated - a.updated); } catch (e) { console.warn(e); }
  const items = rows.map(r => {
    const del = btn("Delete", () => { if (del.textContent === "Delete") { del.textContent = "Sure?"; del.className = "bad"; return; } table("readwrite", t => t.delete(r.id)).then(() => { if (S.id === r.id) { clearTimeout(timer); timer = 0; S = blank(); song = null; songKey = ""; openTab("Photos"); show(); say(hintText()); } list(); }); });
    return el("div", { className: "item" }, el("img", { src: r.thumb, alt: "" }), el("div", {}, el("b", { textContent: r.title }), new Date(r.updated).toLocaleDateString()), del, btn("Edit", () => { closeSheet(); open(r.id).catch(e => { console.warn(e); say("That Short could not be opened.", true); }); }, "gold"));
  });
  sheet(el("h2", { textContent: "My Shorts" }), el("p", { className: "hint", textContent: rows.length ? "These are saved only on this phone." : "Nothing here yet. Kali saves your work by itself." }), ...items, el("div", { className: "row", style: "margin-top:16px" }, btn("Close", closeSheet)));
}

// ---- start
$("tabs").append(...TABS.map(t => { const b = btn(t, () => openTab(t)); b.setAttribute("role", "tab"); return b; }));
$("play").onclick = play; $("make").onclick = make; $("new").onclick = fresh; $("mine").onclick = list;
$("pickPhoto").onchange = e => e.target.files[0] && addPhoto(picking, e.target.files[0]);
$("pickMusic").onchange = e => e.target.files[0] && addSong(e.target.files[0]);
$("sheet").onclick = e => { if (e.target === $("sheet") && !busy && !$("cropper")) closeSheet(); };
addEventListener("keydown", e => { if (e.key === "Escape" && !$("sheet").hidden && !busy) $("cropper") ? $("sheetBody").querySelector(".row button").click() : closeSheet(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { stop(); if (timer) save(); } });
const touchPhone = matchMedia("(pointer: coarse)").matches, fits = () => { const v = window.visualViewport; if (!v) return; const typing = document.body.classList.contains("typing"); document.body.style.setProperty("--app", typing ? v.height + "px" : "100dvh"); document.body.style.top = typing ? v.offsetTop + "px" : "0"; };
document.addEventListener("focusin", e => { document.body.classList.toggle("typing", touchPhone && e.target.matches("textarea, input[type=text], input[type=number]")); fits(); });
document.addEventListener("focusout", () => { document.body.classList.remove("typing"); fits(); });
if (window.visualViewport) { visualViewport.addEventListener("resize", fits); visualViewport.addEventListener("scroll", fits); }
openTab("Photos"); show(); say(hintText());
const last = store.get("last"); if (last) open(last).catch(e => console.warn(e));
if ("serviceWorker" in navigator && (location.hostname !== "localhost" || location.search.includes("sw"))) navigator.serviceWorker.register("sw.js").catch(e => console.warn(e));
