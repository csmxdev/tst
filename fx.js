/* ভিডিওর ওপর effect (zoom/shake/flash/রং), motion tracking আর rotoscoping (মানুষ আলাদা করা) */
const VIDEO_NUM = {
  zoom: [0.2, 8, 1], x: [-1, 1, 0], y: [-1, 1, 0], rotate: [-360, 360, 0], shake: [0, 0.2, 0],
  flash: [0, 1, 0], tint: [0, 1, 0], vignette: [0, 1, 0], bars: [0, 0.4, 0],
  brightness: [0, 3, 1], contrast: [0, 3, 1], saturation: [0, 3, 1], bgOpacity: [0, 1, 1],
};
const VIDEO_COLORS = ['flashColor', 'tintColor', 'bgColor'];
const VIDEO_BASE = { ...Object.fromEntries(Object.entries(VIDEO_NUM).map(([k, v]) => [k, v[2]])), flashColor: '#ffffff', tintColor: '#ff0080', bgColor: '' };

/** এই মুহূর্তের video effect; timeline mode-এ পুরো ভিডিওর সময়, auto mode-এ দলের (বা শব্দের) শুরু থেকে */
function videoFx(design, groups, ms) {
  if (!design?.video) return null;
  let local = ms, duration = (P?.duration || 0) * 1000;
  if (design.mode === 'auto') {
    const g = groups.find((g) => ms >= g.start && ms < g.end);
    if (!g) return null;
    let from = g.start, to = g.end;
    if (design.video.on === 'word') {
      g.words.forEach((w, i) => { if (ms >= w.s * 1000) { from = w.s * 1000; to = g.words[i + 1] ? g.words[i + 1].s * 1000 : g.end; } });
    }
    local = ms - from; duration = to - from;
  }
  const v = designAt({ ...VIDEO_BASE, ...design.video.base }, design.video.keyframes, local, duration);
  if (v.shake > 0) v.phase = Math.round(ms);
  return v;
}

/** shake সহ চূড়ান্ত transform; tx/ty = frame-এর ভাগ */
function videoTransform(v) {
  if (!v) return { scale: 1, tx: 0, ty: 0, rot: 0 };
  const t = ((v.phase || 0) / 1000) * Math.PI * 2;
  const nx = Math.sin(t * 11) * 0.6 + Math.sin(t * 17 + 2) * 0.4, ny = Math.sin(t * 13 + 1) * 0.6 + Math.sin(t * 19) * 0.4;
  // shake-এ কিনারা যাতে না বেরোয়
  return { scale: v.zoom * (1 + 2 * v.shake), tx: v.x + nx * v.shake, ty: v.y + ny * v.shake, rot: v.rotate + nx * v.shake * 40 };
}

/** brightness → contrast → saturation এর 4x4 (column-major) matrix */
function colorMatrix(v) {
  const { brightness: b = 1, contrast: c = 1, saturation: s = 1 } = v || {};
  const lum = [0.2126, 0.7152, 0.0722], k = b * c, off = 0.5 * (1 - c), out = new Array(16).fill(0);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) out[col * 4 + row] = k * ((1 - s) * lum[col] + (row === col ? s : 0));
  out[12] = out[13] = out[14] = off; out[15] = 1;
  return out;
}

/** export: native-কে দেওয়ার motion ও রঙের sample, ms = export শুরু থেকে */
function videoSamples(design, lines, start, end, speed, fps) {
  if (!design?.video) return null;
  const groups = design.mode === 'auto' ? designGroups(design, lines) : null;
  const step = (1000 / Math.min(fps, 60)) * speed, motion = [], colors = [];
  for (let t = start * 1000; t <= end * 1000; t += step) {
    const v = videoFx(design, groups, t + 0.5), m = videoTransform(v), ms = Math.round(t - start * 1000);
    motion.push([ms, m.scale, m.tx, m.ty, m.rot]);
    colors.push([ms, ...colorMatrix(v)]);
  }
  return { motion, colors };
}
const sliceSamples = (list, from, to) => {
  const out = list.filter((x) => x[0] >= from && x[0] < to).map(([ms, ...rest]) => [ms - from, ...rest]);
  return out.length ? out : [[0, ...list[list.length - 1].slice(1)]];
};

/** flash/রং/ভিনিয়েট/bar/background — design layer হিসেবে আঁকা হয় */
function drawFx(ctx, s, w, h) {
  const v = s.v;
  ctx.save();
  if (s.part === 'back') {
    if (v.bgColor && s.matte) {
      // background বদল: রং ভরে মানুষের জায়গাটা কেটে ফেলা
      const x = layerCanvas('bg', w, h);
      x.globalAlpha = v.bgOpacity; x.fillStyle = designPaint(x, v.bgColor, w * 2, h * 2, 90);
      x.translate(w / 2, h / 2); x.fillRect(-w / 2, -h / 2, w, h); x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out'; x.drawImage(matte.canvas, 0, 0, w, h);
      ctx.drawImage(x.canvas, 0, 0);
    }
    if (v.tint > 0) { ctx.globalAlpha = v.tint; ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = v.tintColor; ctx.fillRect(0, 0, w, h); }
  } else {
    if (v.vignette > 0) {
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${v.vignette})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    if (v.bars > 0) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h * v.bars); ctx.fillRect(0, h * (1 - v.bars), w, h * v.bars); }
    if (v.flash > 0) { ctx.globalAlpha = v.flash; ctx.fillStyle = v.flashColor; ctx.fillRect(0, 0, w, h); }
  }
  ctx.restore();
}

/* ---------- ভিডিও frame ---------- */
/** output frame-এর মতো center-crop করে আঁকা */
function drawCover(ctx, source, w, h) {
  const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height;
  const k = Math.max(w / sw, h / sh);
  ctx.drawImage(source, (w - sw * k) / 2, (h - sh * k) / 2, sw * k, sh * k);
}

/** project-এর ঠিক এই সময়ের frame আসা পর্যন্ত অপেক্ষা */
async function grabFrame(t) {
  vid.pause();
  seekProjectTime(Math.min(t, P.duration - 0.001), false);
  for (let i = 0; i < 300; i++) {
    await new Promise((ok) => setTimeout(ok, 16));
    if (!vid.seeking && vid.readyState >= 2 && !P.pendingClipSeek && Math.abs(projectTime() - t) < 0.2) return;
  }
  throw new Error('ভিডিও frame পড়া যায়নি');
}

/* ---------- rotoscoping: MediaPipe selfie segmentation, ফোনেই চলে ---------- */
const matte = { segmenter: null, loading: null, canvas: null, at: -1 };
const needsMatte = (d) => !!d && ([...(d.items || d.slots || []), ...(d.decor || [])].some((l) => l.behind)
  || !!d.video && [d.video.base, ...d.video.keyframes].some((k) => k.bgColor));
function loadMatte() {
  matte.loading ||= (async () => {
    const vision = await import('./vendor/vision_bundle.js');
    const files = await vision.FilesetResolver.forVisionTasks('./vendor/wasm');
    matte.segmenter = await vision.ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: './vendor/selfie_segmenter.tflite' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false,
    });
  })().catch((e) => { matte.loading = null; throw new Error(`Rotoscope model লোড হয়নি: ${e.message}`); });
  return matte.loading;
}
/** বর্তমান frame থেকে মানুষের mask (output frame-এর মাপে, video transform সহ) */
function updateMatte(w, h, move) {
  const scale = 384 / Math.max(w, h), sw = Math.round(w * scale), sh = Math.round(h * scale);
  const frame = layerCanvas('frame', sw, sh);
  frame.translate(sw / 2 + move.tx * sw, sh / 2 + move.ty * sh); frame.rotate((move.rot * Math.PI) / 180); frame.scale(move.scale, move.scale); frame.translate(-sw / 2, -sh / 2);
  drawCover(frame, vid, sw, sh);
  matte.segmenter.segment(frame.canvas, (result) => {
    const mask = result.confidenceMasks[result.confidenceMasks.length - 1], data = mask.getAsFloat32Array();
    const out = layerCanvas('mask', mask.width, mask.height), img = out.createImageData(mask.width, mask.height);
    for (let i = 0; i < data.length; i++) img.data[i * 4 + 3] = Math.min(255, Math.max(0, (data[i] - 0.35) * 3.3 * 255));
    out.putImageData(img, 0, 0);
    matte.canvas = out.canvas;
  });
}

/* ---------- motion tracking: template matching ---------- */
const gray = (data) => {
  const out = new Float32Array(data.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  return out;
};
function cutPatch(img, w, cx, cy, r) {
  const size = r * 2 + 1, out = new Float32Array(size * size);
  let mean = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) mean += out[y * size + x] = img[(cy - r + y) * w + cx - r + x];
  mean /= out.length;
  for (let i = 0; i < out.length; i++) out[i] -= mean;
  return out;
}
/** আগের patch-এর সবচেয়ে কাছের জায়গা; error = গড় পার্থক্য (0-255) */
function matchPatch(img, w, h, patch, cx, cy, r, search) {
  let best = { error: Infinity, x: cx, y: cy };
  for (let y = Math.max(r, cy - search); y <= Math.min(h - r - 1, cy + search); y++) {
    for (let x = Math.max(r, cx - search); x <= Math.min(w - r - 1, cx + search); x++) {
      const found = cutPatch(img, w, x, y, r);
      let sum = 0;
      for (let i = 0; i < patch.length; i += 2) sum += Math.abs(found[i] - patch[i]);
      const error = sum / Math.ceil(patch.length / 2) + Math.hypot(x - cx, y - cy) * 0.05;
      if (error < best.error) best = { error, x, y, found };
    }
  }
  return best;
}

/** (x,y: 0-1) জায়গাটা seconds ধরে অনুসরণ; ফেরত [[ms,x,y]] */
async function trackPoint(x, y, from, seconds, aspect, onProgress) {
  const w = aspect >= 1 ? 320 : Math.round(320 * aspect), h = aspect >= 1 ? Math.round(320 / aspect) : 320, r = 11;
  const canvas = el('canvas', { width: w, height: h }), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const read = async (t) => { await grabFrame(t); drawCover(ctx, vid, w, h); return gray(ctx.getImageData(0, 0, w, h).data); };
  let cx = Math.round(clamp(x * w, r, w - r - 1)), cy = Math.round(clamp(y * h, r, h - r - 1));
  let patch = cutPatch(await read(from), w, cx, cy, r);
  const first = patch, points = [[Math.round(from * 1000), cx / w, cy / h]], end = Math.min(from + seconds, P.duration - 0.05), step = 1 / 15;
  for (let t = from + step; t <= end; t += step) {
    const found = matchPatch(await read(t), w, h, patch, cx, cy, r, 20);
    if (found.error > 40) break; // হারিয়ে গেছে
    cx = found.x; cy = found.y;
    // চেহারা একটু বদলালে মানিয়ে নেওয়া, প্রথম patch-ও ধরে রাখা যাতে drift না হয়
    patch = first.map((v, i) => v * 0.5 + found.found[i] * 0.5);
    points.push([Math.round(t * 1000), cx / w, cy / h]);
    onProgress?.((t - from) / (end - from));
  }
  return points;
}

/** track-এর যেকোনো ms-এ অবস্থান */
function trackAt(points, ms) {
  let i = points.findIndex((p) => p[0] > ms);
  if (i === 0) return { x: points[0][1], y: points[0][2] };
  if (i < 0) { const p = points[points.length - 1]; return { x: p[1], y: p[2] }; }
  const [a, b] = [points[i - 1], points[i]], k = (ms - a[0]) / (b[0] - a[0]);
  return { x: a[1] + (b[1] - a[1]) * k, y: a[2] + (b[2] - a[2]) * k };
}
