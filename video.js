"use strict";
// Turns the pictures and the music into an MP4, on the phone itself. Nothing is sent anywhere.
const FPS = 30, RATE = 48000;

function loudness(buf, start, seconds) {        // volume that brings a song to the channel's usual level
  const a = Math.floor(start * buf.sampleRate), b = Math.min(a + Math.floor(seconds * buf.sampleRate), buf.length); let sum = 0, peak = 0, n = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = a; i < b; i++) { const v = d[i]; sum += v * v; if (v > peak) peak = v; else if (-v > peak) peak = -v; n++; } }
  if (!n || !sum) return 1;
  return 10 ** (Math.min(-22 - 10 * Math.log10(sum / n), -2 - 20 * Math.log10(peak)) / 20);
}

function playMusic(ctx, out, buf, start, seconds, when = 0) {
  const src = ctx.createBufferSource(), g = ctx.createGain(), v = loudness(buf, start, seconds), end = when + seconds; src.buffer = buf;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(v, when + .05); g.gain.setValueAtTime(v, Math.max(end - 1.5, when + .06)); g.gain.linearRampToValueAtTime(0, end);
  src.connect(g).connect(out); src.start(when, start, seconds); return src;
}

// ---- MP4 file writer
const bytes = (...p) => { const n = p.reduce((s, x) => s + x.length, 0), out = new Uint8Array(n); let o = 0; for (const x of p) { out.set(x, o); o += x.length; } return out; };
const u32 = (...v) => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint32(i * 4, x >>> 0)); return b; };
const u16 = (...v) => { const b = new Uint8Array(v.length * 2), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint16(i * 2, x)); return b; };
const str = s => new TextEncoder().encode(s), box = (type, ...p) => { const b = bytes(...p); return bytes(u32(b.length + 8), str(type), b); };
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];

function writeMp4({ w, h, seconds, video, avcC, color, audio, asc, rate }) {
  const VS = FPS * 1000, ms = Math.round(seconds * 1000);
  const group = (list, n) => { const g = []; for (let i = 0; i < list.length; i += n) g.push(list.slice(i, i + n)); return g; };
  const vg = group(video, FPS), ag = group(audio, Math.round(rate / 1024)), order = [];
  for (let i = 0; i < Math.max(vg.length, ag.length); i++) { if (vg[i]) order.push([0, vg[i]]); if (ag[i]) order.push([1, ag[i]]); }
  const ftyp = box("ftyp", str("isom"), u32(512), str("isomiso2avc1mp41"));
  const offs = video.map((c, i) => Math.round(c.ts * VS / 1e6) - i * 1000), early = Math.min(...offs), shift = -early, reorder = offs.some(o => o !== 0);
  const track = (id, sound, groups, list, scale, entry, starts) => {
    const step = sound ? 1024 : 1000, runs = []; groups.forEach((g, i) => { if (!runs.length || runs[runs.length - 1][1] !== g.length) runs.push([i + 1, g.length, 1]); });
    const stbl = [box("stsd", u32(0, 1), entry), box("stts", u32(0, 1, list.length, step))];
    if (!sound) { const keys = list.flatMap((c, i) => c.key ? [i + 1] : []); stbl.push(box("stss", u32(0, keys.length, ...keys))); if (reorder) stbl.push(box("ctts", u32(0, list.length, ...offs.flatMap(o => [1, o + shift])))); }
    stbl.push(box("stsc", u32(0, runs.length, ...runs.flat())), box("stsz", u32(0, 0, list.length, ...list.map(c => c.data.length))), box("stco", u32(0, starts.length, ...starts)));
    return box("trak", box("tkhd", u32(3, 0, 0, id, 0, ms, 0, 0), u16(0, 0, sound ? 0x100 : 0, 0), u32(...MATRIX, sound ? 0 : w << 16, sound ? 0 : h << 16)),
      box("edts", box("elst", u32(0, 1, ms, !sound && reorder ? shift : 0, 0x10000))),
      box("mdia", box("mdhd", u32(0, 0, 0, scale, list.length * step), u16(0x55c4, 0)), box("hdlr", u32(0, 0), str(sound ? "soun" : "vide"), u32(0, 0, 0), str("Kali\0")),
        box("minf", sound ? box("smhd", u32(0, 0)) : box("vmhd", u32(1, 0, 0)), box("dinf", box("dref", u32(0, 1), box("url ", u32(1)))), box("stbl", ...stbl))));
  };
  const c = color && color.matrix === "bt709" ? [1, 1, 1] : [6, 6, 6];
  const avc1 = box("avc1", u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(w, h), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box("avcC", avcC), box("colr", str("nclx"), u16(...c), new Uint8Array([color && color.fullRange ? 128 : 0])));
  const d = (tagNo, ...p) => { const b = bytes(...p); return bytes(new Uint8Array([tagNo, 0x80, 0x80, 0x80, b.length]), b); };
  const esds = box("esds", u32(0), d(3, u16(2), new Uint8Array([0]), d(4, new Uint8Array([0x40, 0x15, 0, 0, 0]), u32(192000, 192000), d(5, asc)), d(6, new Uint8Array([2]))));
  const mp4a = box("mp4a", u32(0), u16(0, 1), u32(0, 0), u16(2, 16, 0, 0), u32(rate * 65536), esds);
  const moov = (vs, as) => box("moov", box("mvhd", u32(0, 0, 0, 1000, ms, 0x10000), u16(0x100, 0), u32(0, 0, ...MATRIX, 0, 0, 0, 0, 0, 0, 3)), track(1, false, vg, video, VS, avc1, vs), track(2, true, ag, audio, rate, mp4a, as));
  let at = ftyp.length + moov(vg.map(() => 0), ag.map(() => 0)).length + 8; const starts = [[], []], data = [];
  for (const [k, g] of order) { starts[k].push(at); for (const s of g) { data.push(s.data); at += s.data.length; } }
  return new Blob([ftyp, moov(...starts), u32(data.reduce((n, x) => n + x.length, 8)), str("mdat"), ...data], { type: "video/mp4" });
}

function audioConfig(desc) {                    // the 2 to 5 bytes that describe the AAC sound
  let b = desc ? new Uint8Array(ArrayBuffer.isView(desc) ? desc.buffer.slice(desc.byteOffset, desc.byteOffset + desc.byteLength) : desc) : new Uint8Array([0x11, 0x90]);
  if (b[0] === 3 && b.length > 10) { let i = b.indexOf(5, 15) + 1; while (b[i] & 0x80) i++; b = b.slice(i + 1, i + 1 + b[i]); }
  return b;
}

async function canEncode() {
  if (!window.VideoEncoder || !window.AudioEncoder || !window.AudioData) return null;
  const a = { codec: "mp4a.40.2", sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 };
  try {
    if (!(await AudioEncoder.isConfigSupported(a)).supported) return null;
    for (const codec of ["avc1.640028", "avc1.4d0028", "avc1.42e028", "avc1.42002a"]) {
      const v = { codec, width: W, height: H, bitrate: 10_000_000, framerate: FPS, avc: { format: "avc" } };
      if ((await VideoEncoder.isConfigSupported(v)).supported) return { v, a };
    }
  } catch (e) { console.warn(e); }
  return null;
}

async function makeFast(cfg, P, seconds, music, start, progress, stopped) {
  const canvas = newCanvas(W, H), c = canvas.getContext("2d", { alpha: false }), video = [], audio = []; let avcC, color, asc, err;
  const grab = ch => { const b = new Uint8Array(ch.byteLength); ch.copyTo(b); return b; }, fail = e => { err = e; };
  const ve = new VideoEncoder({ error: fail, output: (ch, m) => { const d = m && m.decoderConfig; if (d && d.description) { avcC = new Uint8Array(ArrayBuffer.isView(d.description) ? d.description.buffer.slice(d.description.byteOffset, d.description.byteOffset + d.description.byteLength) : d.description); color = d.colorSpace; } video.push({ data: grab(ch), key: ch.type === "key", ts: ch.timestamp }); } });
  const ae = new AudioEncoder({ error: fail, output: (ch, m) => { const d = m && m.decoderConfig; if (d && !asc) asc = audioConfig(d.description); audio.push({ data: grab(ch) }); } });
  try {
    ve.configure(cfg.v); ae.configure(cfg.a);
    const off = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE); if (music) playMusic(off, off.destination, music, start, seconds);
    const pcm = await off.startRendering(), L = pcm.getChannelData(0), R = pcm.getChannelData(1), n = 4800;
    for (let i = 0; i < pcm.length; i += n) {
      const len = Math.min(n, pcm.length - i), d = new Float32Array(len * 2); d.set(L.subarray(i, i + len), 0); d.set(R.subarray(i, i + len), len);
      const a = new AudioData({ format: "f32-planar", sampleRate: RATE, numberOfFrames: len, numberOfChannels: 2, timestamp: Math.round(i / RATE * 1e6), data: d }); ae.encode(a); a.close();
    }
    const total = Math.round(seconds * FPS);
    for (let i = 0; i < total; i++) {
      if (err) throw err; if (stopped()) return null;
      drawFrame(c, P, i / FPS, seconds);
      const f = new VideoFrame(canvas, { timestamp: Math.round(i / FPS * 1e6), duration: Math.round(1e6 / FPS) }); ve.encode(f, { keyFrame: i % 60 === 0 }); f.close();
      while (ve.encodeQueueSize > 4 && !err) await new Promise(r => setTimeout(r, 4));
      if (i % 4 === 0) { progress(i / total); await new Promise(r => setTimeout(r)); }
    }
    await ve.flush(); await ae.flush(); if (err) throw err;
    if (video.length !== total || !avcC || !audio.length) throw new Error("The video came out incomplete.");
    return writeMp4({ w: W, h: H, seconds, video, avcC, color, audio, asc: asc || audioConfig(), rate: RATE });
  } finally { for (const e of [ve, ae]) if (e.state !== "closed") e.close(); }
}

// For older phones: record the Short while it plays (takes as long as the Short).
async function makeSlow(P, seconds, music, start, progress, stopped, actx) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error("This browser cannot make videos. Please update your phone, or use Chrome or Safari.");
  const canvas = newCanvas(W, H), c = canvas.getContext("2d", { alpha: false }); drawFrame(c, P, 0, seconds);
  const out = actx.createMediaStreamDestination(), stream = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...out.stream.getAudioTracks()]);
  const type = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(t => MediaRecorder.isTypeSupported(t)), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192000 }), parts = [];
  rec.ondataavailable = e => e.data.size && parts.push(e.data); const done = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = e => no(e.error || new Error("Recording stopped.")); });
  await actx.resume(); rec.start(500); const t0 = actx.currentTime; let src; if (music) src = playMusic(actx, out, music, start, seconds, t0);
  await new Promise(ok => { const tick = () => { const t = actx.currentTime - t0; if (t >= seconds || stopped()) return ok(); drawFrame(c, P, t, seconds); progress(t / seconds); requestAnimationFrame(tick); }; tick(); });
  if (src) try { src.stop(); } catch (e) { /* already ended */ }
  rec.stop(); await done; stream.getTracks().forEach(t => t.stop()); return stopped() ? null : new Blob(parts, { type: type.split(";")[0] });
}
