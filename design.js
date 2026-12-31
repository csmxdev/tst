/* JSON Design engine (After Effects ধাঁচে): layer, প্রতিটা property-র আলাদা keyframe, per-letter animator, shape, particle।
   প্রিভিউ ও export একই code। সময় সব millisecond-এ।
   mode "timeline": items[] নিজের সময়ে। mode "auto": caption-এর শব্দ slots[]-এ বসে, decor[] প্রতি দলের সাথে চলে। */
const bezier = ([x1, y1, x2, y2]) => (p) => {
  const at = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; at(mid, x1, x2) < p ? (lo = mid) : (hi = mid); }
  return at((lo + hi) / 2, y1, y2);
};
const DESIGN_EASE = {
  linear: (p) => p, in: (p) => p ** 3, out: (p) => 1 - (1 - p) ** 3,
  inout: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  back: (p) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2,
  elastic: (p) => (p <= 0 || p >= 1 ? p : 2 ** (-10 * p) * Math.sin((p * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
  spring: (p) => (p >= 1 ? 1 : 1 - Math.exp(-6 * p) * Math.cos(12 * p)),
  bounce: (p) => bounceOut(p), step: (p) => (p < 1 ? 0 : 1),
};

// সংখ্যা property: [min, max, default]
const DESIGN_NUM = {
  x: [-2, 3, 0.5], y: [-2, 3, 0.75], size: [0.5, 80, 8], scale: [0, 20, 1], scaleX: [-20, 20, 1], scaleY: [-20, 20, 1],
  rotate: [-36000, 36000, 0], skewX: [-80, 80, 0], skewY: [-80, 80, 0], flipX: [-36000, 36000, 0], flipY: [-36000, 36000, 0],
  opacity: [0, 1, 1], stroke: [0, 1, 0.15], shadow: [0, 3, 0], shadowX: [-3, 3, 0], shadowY: [-3, 3, 0], glow: [0, 3, 0],
  blur: [0, 3, 0], letterSpacing: [-0.5, 3, 0], lineHeight: [0.5, 4, 1.35], reveal: [0, 1, 1], typing: [0, 1, 1],
  gradientAngle: [-360, 360, 90], bgPad: [0, 3, 0.3], bgRadius: [0, 3, 0.22],
  width: [0, 3, 0.5], height: [0, 3, 0.1], radius: [0, 1, 0], trim: [0, 1, 1],
  curve: [-360, 360, 0], rgbSplit: [0, 1, 0], scramble: [0, 1, 0], trimStart: [0, 1, 0],
  count: [1, 300, 40], spread: [0, 3, 0.4], speed: [0, 10, 1], gravity: [-10, 10, 0.5], seed: [0, 99999, 1],
};
const DESIGN_COLORS = ['color', 'strokeColor', 'shadowColor', 'glowColor', 'bg'];
const DESIGN_ENUM = {
  align: ['center', 'left', 'right'], revealDir: ['right', 'left', 'up', 'down'], points: null,
  blend: ['source-over', 'multiply', 'screen', 'overlay', 'lighter', 'difference', 'exclusion', 'soft-light', 'hard-light', 'color-dodge', 'xor'],
};
const DESIGN_TYPES = ['text', 'rect', 'ellipse', 'star', 'line', 'particles', 'path', 'null'];
const DESIGN_BASE = {
  ...Object.fromEntries(Object.entries(DESIGN_NUM).map(([k, v]) => [k, v[2]])),
  type: 'text', font: 'CsmAnek', color: '#ffffff', strokeColor: '#000000', shadowColor: '#000000', glowColor: '#ffffff', bg: '', align: 'center', revealDir: 'right', blend: 'source-over', points: 5,
};
// animator-এর একেক অক্ষর/শব্দের property: x,y (em offset), বাকিগুলো মূল মানের ওপর
const UNIT_BASE = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, blur: 0, color: '' };

const isColor = (c) => typeof c === 'string' && (c === '' || /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c));
const rgba = (c) => {
  let h = c.slice(1);
  if (h.length < 6) h = [...h].map((x) => x + x).join('');
  return [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) : 255));
};
const mixColor = (a, b, p) => {
  if (Array.isArray(a) || Array.isArray(b)) {
    const A = [].concat(a), B = [].concat(b), n = Math.max(A.length, B.length);
    return Array.from({ length: n }, (_, i) => mixColor(A[Math.min(i, A.length - 1)], B[Math.min(i, B.length - 1)], p));
  }
  if (!a || !b) return p < 1 ? a : b;
  const A = rgba(a), B = rgba(b);
  return '#' + A.map((v, i) => Math.round(Math.min(255, Math.max(0, v + (B[i] - v) * p))).toString(16).padStart(2, '0')).join('');
};

/** JSON যাচাই করে পরিষ্কার copy দেয়; ভুল হলে কোথায় ভুল সেটা সহ error */
function parseDesign(text) {
  let raw;
  try { raw = JSON.parse(String(text).trim().replace(/^```(json)?|```$/g, '')); } catch (e) { throw new Error(`JSON ভুল: ${e.message}`); }
  const fail = (where, why) => { throw new Error(`${where}: ${why}`); };
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const num = (v, where, min, max) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) fail(where, 'সংখ্যা হতে হবে');
    return Math.min(Math.max(v, min), max);
  };
  const props = (o, where, unit) => {
    if (!isObj(o)) fail(where, '{ } object হতে হবে');
    const out = {};
    for (const [k, v] of Object.entries(o)) {
      const at = `${where}.${k}`;
      if (unit && (k === 'x' || k === 'y')) out[k] = num(v, at, -50, 50);
      else if (DESIGN_NUM[k]) out[k] = num(v, at, DESIGN_NUM[k][0], DESIGN_NUM[k][1]);
      else if (DESIGN_COLORS.includes(k)) {
        const list = [].concat(v);
        if (!list.length || list.length > 8 || !list.every(isColor)) fail(at, '#rrggbb রং বা রঙের array দিন');
        out[k] = Array.isArray(v) && (k === 'color' || k === 'bg') ? v : list[0];
      } else if (k === 'points') out[k] = Math.round(num(v, at, 3, 24));
      else if (k === 'font') out[k] = String(v);
      else if (DESIGN_ENUM[k]) { if (!DESIGN_ENUM[k].includes(v)) fail(at, DESIGN_ENUM[k].join(' / ')); out[k] = v; }
    }
    return out;
  };
  const keys = (list, where, unit) => {
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.length > 500) fail(where, '[ ] array হতে হবে');
    return list.map((k, i) => {
      const w = `${where}[${i}]`;
      if (!isObj(k) || !Number.isFinite(k.at)) fail(`${w}.at`, 'millisecond দিন (ঋণাত্মক = শেষ থেকে)');
      const ease = k.ease || 'linear';
      if (Array.isArray(ease) ? ease.length !== 4 || !ease.every(Number.isFinite) : !DESIGN_EASE[ease]) fail(`${w}.ease`, `${Object.keys(DESIGN_EASE).join(' / ')} বা [x1,y1,x2,y2]`);
      return { at: k.at, ease, ...props(k, w, unit) };
    });
  };
  const layer = (it, where) => {
    if (!isObj(it)) fail(where, '{ } object হতে হবে');
    const type = it.type || 'text';
    if (!DESIGN_TYPES.includes(type)) fail(`${where}.type`, DESIGN_TYPES.join(' / '));
    const clean = { ...props(it, where), type, keyframes: keys(it.keyframes, `${where}.keyframes`) };
    if (it.animators !== undefined) {
      if (!Array.isArray(it.animators) || it.animators.length > 6) fail(`${where}.animators`, 'সর্বোচ্চ ৬টার array');
      clean.animators = it.animators.map((a, i) => {
        const w = `${where}.animators[${i}]`;
        if (!isObj(a)) fail(w, '{ } object হতে হবে');
        return {
          by: ['char', 'word', 'line'].includes(a.by) ? a.by : 'char', order: ['start', 'end', 'center', 'random'].includes(a.order) ? a.order : 'start',
          delay: num(a.delay ?? 40, `${w}.delay`, 0, 10000), loop: num(a.loop ?? 0, `${w}.loop`, 0, 600000), keyframes: keys(a.keyframes, `${w}.keyframes`, true),
        };
      });
    }
    if (it.wiggle !== undefined) {
      if (!isObj(it.wiggle)) fail(`${where}.wiggle`, '{ } object হতে হবে');
      clean.wiggle = Object.fromEntries(Object.entries(it.wiggle).filter(([k]) => DESIGN_NUM[k]).map(([k, v]) => [k, { amp: num(v?.amp, `${where}.wiggle.${k}.amp`, -360, 360), freq: num(v?.freq ?? 2, `${where}.wiggle.${k}.freq`, 0, 30) }]));
    }
    for (const k of ['id', 'parent']) if (it[k] !== undefined) clean[k] = String(it[k]).slice(0, 40);
    if (type === 'path') {
      if (typeof it.d !== 'string' || it.d.length > 4000 || !/^[\sMmLlHhVvCcSsQqTtAaZz0-9eE.,+-]+$/.test(it.d)) fail(`${where}.d`, 'SVG path (0-1000 ঘরে) দিন');
      clean.d = it.d;
    }
    if (it.track !== undefined) clean.track = String(it.track).slice(0, 40);
    if (it.behind) clean.behind = true;
    if (it.echo !== undefined) {
      if (!isObj(it.echo)) fail(`${where}.echo`, '{ } object হতে হবে');
      clean.echo = { count: Math.round(num(it.echo.count ?? 4, `${where}.echo.count`, 1, 12)), delay: num(it.echo.delay ?? 60, `${where}.echo.delay`, 1, 2000), decay: num(it.echo.decay ?? 0.6, `${where}.echo.decay`, 0, 1) };
    }
    if (it.mask !== undefined) {
      if (!isObj(it.mask)) fail(`${where}.mask`, '{ } object হতে হবে');
      clean.mask = { shape: it.mask.shape === 'ellipse' ? 'ellipse' : 'rect', invert: !!it.mask.invert, ...props(it.mask, `${where}.mask`), keyframes: keys(it.mask.keyframes, `${where}.mask.keyframes`) };
    }
    if (it.loop !== undefined) clean.loop = num(it.loop, `${where}.loop`, 0, 600000);
    if (it.yoyo) clean.yoyo = true;
    return clean;
  };
  if (!isObj(raw)) fail('root', '{ } object হতে হবে');
  if (raw.video?.base) raw = { ...raw, video: { ...raw.video.base, on: raw.video.on, keyframes: raw.video.keyframes } };
  const mode = raw.mode || (raw.slots ? 'auto' : 'timeline');
  if (mode !== 'auto' && mode !== 'timeline') fail('mode', '"timeline" বা "auto"');
  const out = { version: 2, name: String(raw.name || 'My Design').slice(0, 40), mode, defaults: props(raw.defaults || {}, 'defaults') };
  if (raw.motionBlur) out.motionBlur = num(raw.motionBlur, 'motionBlur', 0, 1);
  if (raw.camera !== undefined) {
    if (!isObj(raw.camera)) fail('camera', '{ } object হতে হবে');
    out.camera = { ...props(raw.camera, 'camera'), keyframes: keys(raw.camera.keyframes, 'camera.keyframes') };
  }
  if (raw.video !== undefined) {
    if (!isObj(raw.video)) fail('video', '{ } object হতে হবে');
    const fx = (o, where) => {
      if (!isObj(o)) fail(where, '{ } object হতে হবে');
      const r = {};
      for (const [k, v] of Object.entries(o)) {
        if (VIDEO_NUM[k]) r[k] = num(v, `${where}.${k}`, VIDEO_NUM[k][0], VIDEO_NUM[k][1]);
        else if (VIDEO_COLORS.includes(k)) { if (![].concat(v).every(isColor)) fail(`${where}.${k}`, '#rrggbb রং দিন'); r[k] = k === 'bgColor' ? v : [].concat(v)[0]; }
      }
      return r;
    };
    const list = raw.video.keyframes || [];
    if (!Array.isArray(list) || list.length > 1000) fail('video.keyframes', '[ ] array হতে হবে');
    out.video = {
      on: raw.video.on === 'word' ? 'word' : 'group', base: fx(raw.video, 'video'),
      keyframes: list.map((k, i) => {
        if (!Number.isFinite(k?.at)) fail(`video.keyframes[${i}].at`, 'millisecond দিন');
        const ease = k.ease || 'linear';
        if (Array.isArray(ease) ? ease.length !== 4 : !DESIGN_EASE[ease]) fail(`video.keyframes[${i}].ease`, 'ভুল ease');
        return { at: k.at, ease, ...fx(k, `video.keyframes[${i}]`) };
      }),
    };
  }
  const list = mode === 'auto' ? raw.slots : raw.items, label = mode === 'auto' ? 'slots' : 'items';
  if (!Array.isArray(list) || !list.length) fail(label, 'অন্তত একটা entry দিন');
  if (list.length > (mode === 'auto' ? 20 : 3000)) fail(label, 'অনেক বেশি entry');
  out[label] = list.map((it, i) => {
    const where = `${label}[${i}]`, clean = layer(it, where);
    if (mode === 'timeline') {
      if (clean.type === 'text' && typeof it.text !== 'string') fail(`${where}.text`, 'text দিন');
      if (!(it.start >= 0) || !(it.end > it.start)) fail(where, 'start ও end (ms) দিন, end > start');
      Object.assign(clean, { text: String(it.text ?? '').slice(0, 500), start: Math.round(it.start), end: Math.round(it.end) });
    } else clean.show = it.show === 'group' ? 'group' : 'word';
    return clean;
  });
  if (mode === 'auto') {
    out.active = props(raw.active || {}, 'active');
    out.activeKeyframes = keys(raw.active?.keyframes, 'active.keyframes');
    out.activeOnly = !!raw.activeOnly;
    if (raw.decor !== undefined && (!Array.isArray(raw.decor) || raw.decor.length > 20)) fail('decor', 'সর্বোচ্চ ২০টার array');
    out.decor = (raw.decor || []).map((it, i) => ({ ...layer(it, `decor[${i}]`), text: String(it.text ?? '') }));
  } else if (raw.decor) fail('decor', 'শুধু auto mode-এ');
  return out;
}

/** প্রতিটা property আলাদা track: যেসব keyframe-এ সেটা আছে তাদের মাঝে interpolation */
function designAt(base, keyframes, ms, duration) {
  const state = { ...base };
  if (!keyframes.length) return state;
  const list = keyframes.map((k) => ({ ...k, at: k.at < 0 ? duration + k.at : k.at })).sort((a, b) => a.at - b.at);
  const seen = new Set();
  for (const kf of list) for (const prop in kf) {
    if (prop === 'at' || prop === 'ease' || seen.has(prop)) continue;
    seen.add(prop);
    let prevAt = 0, prev = base[prop];
    for (const k of list) {
      if (!(prop in k)) continue;
      if (ms >= k.at) { prevAt = k.at; prev = k[prop]; continue; }
      const ease = Array.isArray(k.ease) ? bezier(k.ease) : DESIGN_EASE[k.ease];
      const p = ease((ms - prevAt) / (k.at - prevAt || 1));
      if (typeof k[prop] === 'number' && typeof prev === 'number') prev += (k[prop] - prev) * p;
      else if (DESIGN_COLORS.includes(prop)) prev = mixColor(prev, k[prop], p);
      break;
    }
    state[prop] = prev;
  }
  return state;
}

const loopTime = (ms, loop, yoyo) => (!loop ? ms : yoyo && Math.floor(ms / loop) % 2 ? loop - (ms % loop) : ms % loop);
const random = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/** text → লাইন → অক্ষর/শব্দ unit */
function designUnits(text, by) {
  return text.split('\n').map((line) => (by === 'line' ? [line] : by === 'word' ? line.split(/(\s+)/).filter(Boolean) : graphemes(line)));
}

/** একটা layer-এর local সময়ে পূর্ণ অবস্থা */
function resolveLayer(base, layer, ms, duration) {
  const { keyframes, animators, wiggle, loop, yoyo, start, end, show, echo, mask, ...own } = layer;
  const state = designAt({ ...base, ...own }, keyframes, loopTime(ms, loop, yoyo), loop || duration);
  for (const [k, w] of Object.entries(wiggle || {})) {
    const t = (ms / 1000) * w.freq * Math.PI * 2;
    state[k] += w.amp * (Math.sin(t) * 0.7 + Math.sin(t * 2.3 + k.length) * 0.3);
  }
  if (mask) {
    const { keyframes: k, shape, invert, ...m } = mask;
    state.mask = { shape, invert, ...designAt({ x: 0.5, y: 0.5, width: 1, height: 1, ...m }, k, ms, duration) };
  }
  if (state.scramble > 0) state.text = graphemes(state.text || '').map((c, i) => (c.trim() && random(i + Math.floor(ms / 50) * 31) < state.scramble ? 'কখগঘচছজটডতদনপবমরলশসহ'[Math.floor(random(i * 5 + Math.floor(ms / 50)) * 20)] : c)).join('');
  if (state.type === 'particles') state.ms = Math.round(ms);
  if (state.type === 'text' && animators?.length) state.anim = animators.map((a) => {
    const rows = designUnits(state.text || '', a.by), total = rows.flat().filter((u) => u.trim()).length;
    let i = -1;
    return { by: a.by, units: rows.flat().map((u) => {
      if (!u.trim()) return null;
      i++;
      const order = a.order === 'end' ? total - 1 - i : a.order === 'center' ? Math.abs(i - (total - 1) / 2) : a.order === 'random' ? Math.floor(random(i + 1) * total) : i;
      const local = ms - order * a.delay;
      return designAt(UNIT_BASE, a.keyframes, a.loop && local > 0 ? local % a.loop : local, a.loop || duration - order * a.delay);
    }) };
  });
  return state;
}

/** caption lines → slot সংখ্যা অনুযায়ী দল */
function designGroups(design, lines) {
  const n = design.slots.length, groups = [];
  for (const line of lines) {
    const words = line.filter((w) => w.w !== '|');
    for (let i = 0; i < words.length; i += n) {
      const part = words.slice(i, i + n);
      groups.push({ words: part, start: part[0].s * 1000, end: part[part.length - 1].e * 1000 });
    }
  }
  return groups;
}

/** একটা layer + তার echo (পেছনের ছায়া কপি) */
function pushLayer(out, base, layer, ms, duration) {
  const e = layer.echo;
  if (e) for (let i = e.count; i > 0; i--) {
    if (ms - i * e.delay < 0) continue;
    const ghost = resolveLayer(base, layer, ms - i * e.delay, duration);
    ghost.opacity *= e.decay ** i; delete ghost.id;
    out.push(ghost);
  }
  out.push(resolveLayer(base, layer, ms, duration));
}

/** parent আর camera জুড়ে দেওয়া */
function linkLayers(states, camera, ms) {
  for (const s of states) {
    const points = s.track && P?.tracks?.[s.track];
    if (points?.length) { const at = trackAt(points, ms); s.x += at.x; s.y += at.y; }
    if (s.behind) s.time = Math.round(ms); // মানুষ নড়ে, তাই প্রতি frame আলাদা
  }
  const byId = new Map(states.filter((s) => s.id).map((s) => [s.id, s]));
  for (const s of states) {
    const chain = [];
    for (let p = byId.get(s.parent); p && p !== s && chain.length < 8 && !chain.includes(p); p = byId.get(p.parent)) chain.push(p);
    if (chain.length) s.chain = chain.reverse().map(({ x, y, rotate, scale, scaleX, scaleY, opacity }) => ({ x, y, rotate, scale, scaleX, scaleY, opacity }));
    if (camera) s.cam = camera;
  }
  return states.filter((s) => s.type !== 'null');
}
const cameraAt = (design, ms, duration) => {
  if (!design.camera) return null;
  const { keyframes, ...own } = design.camera;
  const { x, y, scale, rotate } = designAt({ x: 0.5, y: 0.5, scale: 1, rotate: 0, ...own }, keyframes, ms, duration);
  return { x, y, scale, rotate };
};

/** ঠিক এই millisecond-এ কী কী আঁকতে হবে (array-র ক্রমই layer-এর ক্রম) */
function designStates(design, groups, ms) {
  const base = { ...DESIGN_BASE, ...design.defaults };
  // parent থাকলে x,y = parent-এর কেন্দ্র থেকে দূরত্ব, তাই default 0
  const baseFor = (layer) => (layer.parent || layer.track ? { ...base, x: 0, y: 0 } : base);
  const fx = videoFx(design, groups, ms);
  const withFx = (list) => (fx ? [{ type: 'fx', part: 'back', v: fx, matte: !!fx.bgColor, time: fx.bgColor ? Math.round(ms) : 0 }, ...list, { type: 'fx', part: 'front', v: fx }] : list);
  if (design.mode === 'timeline') {
    const out = [];
    for (const it of design.items) if (ms >= it.start && ms < it.end) pushLayer(out, baseFor(it), it, ms - it.start, it.end - it.start);
    return withFx(linkLayers(out, cameraAt(design, ms, Math.max(...design.items.map((i) => i.end))), ms));
  }
  const all = [];
  for (const g of groups) {
    if (ms < g.start || ms >= g.end) continue;
    const out = [];
    let at = 0;
    g.words.forEach((w, i) => { if (ms >= w.s * 1000) at = i; });
    const line = capFirst(g.words.map((w) => w.w).join(' '));
    // decor: text-এ {line} বা {word} লিখলে caption বসবে
    for (const d of design.decor || []) pushLayer(out, baseFor(d), { ...d, text: (d.text || '').replace('{line}', line).replace('{word}', g.words[at].w) }, ms - g.start, g.end - g.start);
    g.words.forEach((w, i) => {
      const slot = design.slots[i];
      const appear = slot.show === 'group' ? g.start : w.s * 1000;
      if (ms < appear || (design.activeOnly && i !== at)) return;
      pushLayer(out, baseFor(slot), { ...slot, text: capFirst(w.w) }, ms - appear, g.end - appear);
      if (i === at) {
        const state = out[out.length - 1];
        const active = designAt({ ...design.active }, design.activeKeyframes || [], ms - w.s * 1000, g.end - w.s * 1000);
        for (const [k, v] of Object.entries(active)) state[k] = k === 'scale' || k === 'opacity' ? state[k] * v : v;
      }
    });
    all.push(...linkLayers(out, cameraAt(design, ms - g.start, g.end - g.start), ms));
  }
  return withFx(all);
}

/** motion blur: shutter সময়ের ভেতরে কয়েকটা মুহূর্ত; কিছু না নড়লে একটাই */
function designSamples(design, groups, ms, frameMs) {
  const now = designStates(design, groups, ms);
  if (!design.motionBlur) return [now];
  const list = Array.from({ length: 5 }, (_, i) => designStates(design, groups, ms - ((5 - i) / 5) * frameMs * design.motionBlur)).concat([now]);
  const key = JSON.stringify(now);
  return list.every((x) => JSON.stringify(x) === key) ? [now] : list;
}

const scratch = {};
const layerCanvas = (name, w, h) => {
  const c = (scratch[name] ||= document.createElement('canvas'));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h);
  return x;
};
function drawSamples(ctx, samples, w, h) {
  if (samples.length === 1) { for (const s of samples[0]) drawDesignState(ctx, s, w, h); return; }
  const sum = layerCanvas('sum', w, h);
  for (const states of samples) {
    const one = layerCanvas('one', w, h);
    for (const s of states) drawDesignState(one, s, w, h);
    sum.globalCompositeOperation = 'lighter'; sum.globalAlpha = 1 / samples.length; sum.drawImage(one.canvas, 0, 0);
  }
  ctx.drawImage(sum.canvas, 0, 0);
}

function designPaint(ctx, fill, w, h, angle) {
  if (!Array.isArray(fill)) return fill;
  if (fill.length < 2) return fill[0];
  const a = (angle * Math.PI) / 180, dx = (Math.cos(a) * w) / 2, dy = (Math.sin(a) * h) / 2;
  const g = ctx.createLinearGradient(-dx, -dy, dx, dy);
  fill.forEach((c, i) => g.addColorStop(i / (fill.length - 1), c));
  return g;
}

/** fill + stroke + shadow + glow, text ও shape দুটোতেই */
function designInk(ctx, s, px, bw, bh, fillIt, strokeIt) {
  if (s.glow > 0) { ctx.save(); ctx.shadowColor = s.glowColor; ctx.shadowBlur = px * s.glow; ctx.fillStyle = s.glowColor; fillIt(); fillIt(); ctx.restore(); }
  if (s.shadow > 0 || s.shadowX || s.shadowY) {
    ctx.save(); ctx.shadowColor = s.shadowColor; ctx.shadowBlur = px * s.shadow; ctx.shadowOffsetX = px * s.shadowX; ctx.shadowOffsetY = px * s.shadowY;
    ctx.fillStyle = s.shadowColor; fillIt(); ctx.restore();
  }
  if (s.stroke > 0 && s.strokeColor) { ctx.strokeStyle = s.strokeColor; ctx.lineWidth = px * s.stroke; strokeIt(); }
  if (s.color && s.color !== '') { ctx.fillStyle = designPaint(ctx, s.color, bw, bh, s.gradientAngle); fillIt(); }
}

function drawDesignText(ctx, s, px, w) {
  const rows = s.text.split('\n'), lh = px * s.lineHeight;
  ctx.font = fontStr(s.font, px); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  ctx.letterSpacing = `${px * s.letterSpacing}px`;
  const widths = rows.map((r) => ctx.measureText(r).width), bw = Math.max(1, ...widths), bh = lh * rows.length;
  const left = (rw) => (s.align === 'left' ? 0 : s.align === 'right' ? -rw : -rw / 2);
  if (s.bg && s.bg.length) {
    const pad = px * s.bgPad;
    roundRect(ctx, left(bw) - pad, -bh / 2 - pad * 0.3, bw + pad * 2, bh + pad * 0.6, px * s.bgRadius);
    ctx.fillStyle = designPaint(ctx, s.bg, bw, bh, s.gradientAngle); ctx.fill();
  }
  let shown = Math.round(graphemes(rows.join('')).length * s.typing);
  const anim = s.anim?.[0] && s.anim;
  // animator-গুলোর মধ্যে সবচেয়ে ছোট unit ধরে ভাগ (char < word < line)
  const by = s.curve ? 'char' : anim ? ['char', 'word', 'line'].find((k) => anim.some((a) => a.by === k)) : 'line';
  const counters = {};
  rows.forEach((row, r) => {
    const y = (r - (rows.length - 1) / 2) * lh, parts = designUnits(row, by)[0] || [];
    let before = '';
    const offsets = {};
    for (const part of parts) {
      const x = left(widths[r]) + ctx.measureText(before).width;
      before += part;
      let text = part;
      if (s.typing < 1) { const g = graphemes(part); text = g.slice(0, Math.max(0, shown)).join(''); shown -= g.length; }
      // প্রতিটা animator-এ এই অংশটা কত নম্বর unit
      const u = { ...UNIT_BASE };
      for (const [n, a] of (anim || []).entries()) {
        let index;
        if (a.by === by) index = counters[n] = (counters[n] ?? -1) + 1;
        else {
          const units = designUnits(s.text, a.by);
          let skip = units.slice(0, r).flat().length, seen = '';
          for (const unit of units[r] || []) { seen += unit; if (seen.length >= before.length) break; skip++; }
          index = skip;
        }
        const v = a.units[index];
        if (!v) continue;
        u.x += v.x; u.y += v.y; u.scale *= v.scale; u.rotate += v.rotate; u.opacity *= v.opacity; u.blur += v.blur; if (v.color) u.color = v.color;
      }
      if (!text.trim() || u.opacity <= 0 || u.scale <= 0) continue;
      const uw = ctx.measureText(part).width;
      ctx.save();
      let cx = x + uw / 2, cy = y;
      if (s.curve) {
        // বৃত্তচাপে অক্ষর সাজানো: curve = মোট কত ডিগ্রি বাঁকবে
        const total = (s.curve * Math.PI) / 180, radius = widths[r] / total, mid = left(widths[r]) + widths[r] / 2, a = (cx - mid) / radius;
        cx = mid + Math.sin(a) * radius; cy = y + (1 - Math.cos(a)) * radius;
        ctx.translate(cx, cy); ctx.rotate(a); ctx.translate(-cx, -cy);
      }
      ctx.translate(cx + u.x * px, cy + u.y * px); ctx.rotate((u.rotate * Math.PI) / 180); ctx.scale(u.scale, u.scale);
      ctx.globalAlpha *= Math.min(1, u.opacity);
      if (u.blur > 0) ctx.filter = `blur(${px * (s.blur + u.blur)}px)`;
      designInk(ctx, u.color ? { ...s, color: u.color } : s, px, by === 'line' ? bw : uw, lh, () => ctx.fillText(text, -uw / 2, 0), () => ctx.strokeText(text, -uw / 2, 0));
      ctx.restore();
    }
  });
  ctx.letterSpacing = '0px';
}

const pathLengths = new Map();
function drawDesignPath(ctx, s, px, sw, sh) {
  let length = pathLengths.get(s.d);
  if (length == null) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    node.setAttribute('d', s.d); length = node.getTotalLength(); pathLengths.set(s.d, length);
  }
  const path = new Path2D();
  path.addPath(new Path2D(s.d), new DOMMatrix().translate(-sw / 2, -sh / 2).scale(sw / 1000, sh / 1000));
  const full = s.trim >= 1 && s.trimStart <= 0;
  if (full && s.color) { ctx.fillStyle = designPaint(ctx, s.color, sw, sh, s.gradientAngle); ctx.fill(path); }
  if (s.stroke > 0 && s.trim > s.trimStart) {
    // dash দিয়ে trim path; scale অনুযায়ী দৈর্ঘ্য আনুমানিক গড়
    const k = (sw + sh) / 2000;
    if (!full) { ctx.setLineDash([(s.trim - s.trimStart) * length * k, length * k * 3]); ctx.lineDashOffset = -s.trimStart * length * k; }
    ctx.strokeStyle = s.strokeColor; ctx.lineWidth = px * s.stroke; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(path);
    ctx.setLineDash([]);
  }
}

function designShape(ctx, s, sw, sh) {
  ctx.beginPath();
  if (s.type === 'rect') ctx.roundRect(-sw / 2, -sh / 2, sw, sh, (Math.min(sw, sh) / 2) * s.radius);
  else if (s.type === 'ellipse') ctx.ellipse(0, 0, sw / 2, sh / 2, 0, 0, Math.PI * 2 * s.trim);
  else if (s.type === 'line') { ctx.moveTo(-sw / 2, 0); ctx.lineTo(-sw / 2 + sw * s.trim, 0); }
  else for (let i = 0; i < s.points * 2; i++) {
    const a = (i * Math.PI) / s.points - Math.PI / 2, k = i % 2 ? 0.45 : 1;
    ctx.lineTo((Math.cos(a) * sw * k) / 2, (Math.sin(a) * sh * k) / 2);
  }
  if (s.type !== 'line' && !(s.type === 'ellipse' && s.trim < 1)) ctx.closePath();
}

function drawDesignState(ctx, s, w, h) {
  if (s.type === 'fx') return drawFx(ctx, s, w, h);
  if (s.behind && matte.canvas) {
    const x = layerCanvas('behind', w, h);
    drawDesignState(x, { ...s, behind: false }, w, h);
    x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none'; x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out';
    x.drawImage(matte.canvas, 0, 0, w, h);
    ctx.drawImage(x.canvas, 0, 0);
    return;
  }
  if (s.opacity <= 0 || s.scale <= 0) return;
  if (s.type === 'text' && !s.text) return;
  const unit = Math.min(w, h), px = (unit * s.size) / 100;
  ctx.save();
  let alpha = s.opacity;
  if (s.cam) {
    ctx.translate(w / 2, h / 2); ctx.scale(s.cam.scale, s.cam.scale); ctx.rotate((s.cam.rotate * Math.PI) / 180); ctx.translate(-s.cam.x * w, -s.cam.y * h);
  }
  for (const p of s.chain || []) {
    ctx.translate(p.x * w, p.y * h); ctx.rotate((p.rotate * Math.PI) / 180); ctx.scale(p.scale * p.scaleX, p.scale * p.scaleY);
    alpha *= p.opacity;
  }
  const m = s.mask;
  if (m) {
    ctx.beginPath();
    if (m.invert) ctx.rect(-w * 4, -h * 4, w * 9, h * 9);
    if (m.shape === 'ellipse') ctx.ellipse(m.x * w, m.y * h, Math.abs(m.width * w) / 2, Math.abs(m.height * h) / 2, 0, 0, Math.PI * 2);
    else ctx.rect((m.x - m.width / 2) * w, (m.y - m.height / 2) * h, m.width * w, m.height * h);
    ctx.clip(m.invert ? 'evenodd' : 'nonzero');
  }
  ctx.translate(s.x * w, s.y * h); ctx.rotate((s.rotate * Math.PI) / 180);
  ctx.transform(1, Math.tan((s.skewY * Math.PI) / 180), Math.tan((s.skewX * Math.PI) / 180), 1, 0, 0);
  // flip = 3D ঘোরার ভাব
  ctx.scale(s.scale * s.scaleX * Math.cos((s.flipY * Math.PI) / 180), s.scale * s.scaleY * Math.cos((s.flipX * Math.PI) / 180));
  ctx.globalAlpha = alpha; ctx.globalCompositeOperation = s.blend;
  if (s.blur > 0) ctx.filter = `blur(${px * s.blur}px)`;
  const sw = s.width * w, sh = s.height * h;
  if (s.reveal < 1) {
    // wipe: নিজের box-এর অনুপাতে কেটে দেখানো
    let rw = sw, rh = sh;
    if (s.type === 'text') { ctx.font = fontStr(s.font, px); rw = Math.max(...s.text.split('\n').map((r) => ctx.measureText(r).width)) + px; rh = px * s.lineHeight * s.text.split('\n').length + px; }
    const x = s.type !== 'text' || s.align === 'center' ? -rw / 2 : s.align === 'left' ? 0 : -rw;
    ctx.beginPath();
    if (s.revealDir === 'right') ctx.rect(x, -rh, rw * s.reveal, rh * 2);
    else if (s.revealDir === 'left') ctx.rect(x + rw * (1 - s.reveal), -rh, rw * s.reveal, rh * 2);
    else if (s.revealDir === 'down') ctx.rect(x - px, -rh / 2, rw + px * 2, rh * s.reveal);
    else ctx.rect(x - px, rh / 2 - rh * s.reveal, rw + px * 2, rh * s.reveal);
    ctx.clip();
  }
  if (s.type === 'text') {
    if (s.rgbSplit > 0) for (const [color, dir] of [['#ff0050', -1], ['#00f0ff', 1]]) {
      ctx.save(); ctx.translate(dir * px * s.rgbSplit * 0.3, 0); ctx.globalAlpha *= 0.75;
      drawDesignText(ctx, { ...s, color, stroke: 0, bg: '', glow: 0, shadow: 0, shadowX: 0, shadowY: 0 }, px, w);
      ctx.restore();
    }
    drawDesignText(ctx, s, px, w);
  } else if (s.type === 'path') drawDesignPath(ctx, s, px, sw, sh);
  else if (s.type === 'particles') {
    const colors = [].concat(s.color), age = (s.ms / 1000) * s.speed;
    for (let i = 0; i < Math.round(s.count); i++) {
      const life = (age + random(i + s.seed)) % 1, a = random(i * 3 + s.seed) * Math.PI * 2, d = life * s.spread * unit * (0.3 + random(i * 7 + s.seed));
      ctx.globalAlpha = alpha * (1 - life);
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d + life * life * s.gravity * unit * 0.3, (px / 4) * (0.5 + random(i * 11 + s.seed)), 0, Math.PI * 2); ctx.fill();
    }
  } else {
    const line = s.type === 'line';
    designShape(ctx, s, sw, sh);
    designInk(ctx, line ? { ...s, color: '', stroke: s.stroke || 0.15, strokeColor: [].concat(s.color)[0] } : s, px, sw, sh, () => !line && ctx.fill(), () => ctx.stroke());
  }
  ctx.restore();
}

function drawDesign(ctx, design, lines, t, w, h) {
  const groups = design.mode === 'auto' ? designGroups(design, lines) : null;
  drawSamples(ctx, designSamples(design, groups, t * 1000 + 0.5, 1000 / 30), w, h);
}

/** export: বাছাই করা fps-এর প্রতিটা frame হিসাব করে, পরপর একই ছবি জোড়া লাগায়। s/e = export শুরু থেকে আসল ভিডিওর ms */
function designFrames(design, lines, start, end, speed, fps = 30) {
  const groups = design.mode === 'auto' ? designGroups(design, lines) : null;
  const a = start * 1000, b = end * 1000, step = (1000 / Math.min(fps, 60)) * speed, points = new Set([a, b]);
  const add = (t) => { if (t > a && t < b) points.add(Math.round(t)); };
  const whole = design.video && !groups ? [{ start: a, end: b }] : [];
  for (const span of [...(groups || design.items), ...whole]) {
    add(span.start); add(span.end);
    for (let t = a + Math.ceil((span.start - a) / step) * step; t < span.end; t += step) add(t);
    for (const w of span.words || []) add(w.s * 1000);
  }
  const times = [...points].sort((x, y) => x - y), out = [];
  let lastKey = '';
  for (let i = 0; i + 1 < times.length; i++) {
    const samples = designSamples(design, groups, times[i] + 0.5, step);
    const key = samples.some((x) => x.length) ? JSON.stringify(samples) : '';
    const s = Math.round(times[i] - a), e = Math.round(times[i + 1] - a);
    if (key && key === lastKey && out[out.length - 1]?.e === s) out[out.length - 1].e = e;
    else if (key && e > s) out.push({ s, e, samples });
    lastKey = key;
  }
  return out;
}

/** এখনকার caption (template + position) → প্রতিটি শব্দের ms ও x,y সহ timeline JSON */
function captionsToDesign(style, lines, w, h) {
  const L = look(style), px = captionPx(style, L, w, h), ctx = document.createElement('canvas').getContext('2d');
  ctx.font = fontStr(L.font, px);
  const items = [], round = (v) => Math.round(v * 1000) / 1000, lh = px * L.lineGap;
  for (const line of lines) {
    const end = Math.round(line[line.length - 1].e * 1000);
    const { rows } = layout(ctx, L.mode === 'word' ? line.slice(0, 1) : line, px, w * 0.86, L);
    const place = [];
    if (L.mode !== 'word') rows.forEach((row, r) => {
      let x = style.x * w - row.width / 2;
      for (const item of row.items) {
        place[line.indexOf(item.word)] = [x + item.width / 2, style.y * h + (r - (rows.length - 1) / 2) * lh];
        x += item.width + row.gap;
      }
    });
    line.forEach((word, i) => {
      if (word.w === '|') return;
      const from = Math.round(word.s * 1000), next = i + 1 < line.length ? Math.round(line[i + 1].s * 1000) : end;
      const [x, y] = place[i] || [style.x * w, style.y * h];
      const base = { text: capFirst(word.w), x: round(x / w), y: round(y / h) };
      const first = Math.round(line[0].s * 1000);
      const put = (s, e, color) => { if (e > s) items.push({ ...base, start: s, end: e, color }); };
      const normal = solid(L.color).slice(0, 7), hi = solid(L.hi).slice(0, 7);
      if (L.mode === 'word') return put(from, next, hi);
      put(first, from, normal); put(from, next, hi); put(next, end, normal);
    });
  }
  return {
    version: 1, name: 'My Captions', mode: 'timeline',
    defaults: { size: round(style.size * (L.scale || 1)), font: L.font, stroke: L.stroke ? L.stroke[1] : 0, strokeColor: L.stroke ? L.stroke[0] : '#000000' },
    items: items.sort((a, b) => a.start - b.start),
  };
}

const DESIGN_SAMPLES = {
  auto: {
    name: 'Auto Stack', mode: 'auto',
    defaults: { font: 'CsmAnek', size: 9, stroke: 0.18 },
    active: { color: '#ffe100', keyframes: [{ at: 0, scale: 1.4 }, { at: 200, scale: 1.1, ease: 'out' }] },
    slots: [0.62, 0.7, 0.78].map((y) => ({ x: 0.5, y, show: 'word', keyframes: [{ at: 0, scale: 0.4, opacity: 0 }, { at: 220, scale: 1, opacity: 1, ease: 'back' }, { at: -150, opacity: 1 }, { at: -1, opacity: 0 }] })),
  },
  timeline: {
    name: 'Motion Demo', mode: 'timeline',
    items: [
      { type: 'rect', start: 0, end: 4000, x: 0.5, y: 0.5, width: 0.9, height: 0.14, radius: 0.5, color: ['#7c3aed', '#ec4899'], stroke: 0, gradientAngle: 0, keyframes: [{ at: 0, scaleX: 0 }, { at: 600, scaleX: 1, ease: [0.16, 1, 0.3, 1] }, { at: -400, scaleX: 1 }, { at: -1, scaleX: 0, ease: 'in' }] },
      { text: 'আসসালামু আলাইকুম', start: 300, end: 4000, y: 0.5, size: 7, animators: [{ by: 'char', delay: 50, keyframes: [{ at: 0, y: 1.2, opacity: 0, rotate: 40 }, { at: 450, y: 0, opacity: 1, rotate: 0, ease: 'back' }] }] },
      { type: 'particles', start: 900, end: 4000, x: 0.5, y: 0.5, count: 60, size: 6, color: ['#ffe100', '#39ff5a', '#ffffff'] },
    ],
  },
};
const DESIGN_HELP = `CSM Caption design JSON। শুধু valid JSON।
{"name":"..","mode":"auto"|"timeline","defaults":{props},
 "motionBlur":0-1, "camera":{"x":0.5,"y":0.5,"scale":1,"rotate":0,"keyframes":[]}
 timeline: "items":[layer + "start":ms,"end":ms]
 "video":{ভিডিওর ওপর effect: zoom,x,y(-1..1),rotate,shake(0-0.2),flash,flashColor,tint,tintColor,vignette,bars,brightness,contrast,saturation(1=আসল),bgColor(মানুষ বাদে background রং/gradient),bgOpacity,"on":"group"|"word"(auto mode),"keyframes":[{"at":ms,"ease":..,props}]} timeline-এ at = ভিডিওর সময়
 layer extra: "behind":true (মানুষের পেছনে text, rotoscope), "track":"t1" (tracked point অনুসরণ, x,y = সেখান থেকে দূরত্ব)
 auto (caption-এর শব্দ নিজে বসে): "slots":[layer + "show":"word"|"group"], "active":{props,"keyframes":[]}, "activeOnly":false, "decor":[layer] (text-এ {line} বা {word})
}
layer: {"type":"${DESIGN_TYPES.join('|')}","text":"..",props,"keyframes":[],"animators":[],"wiggle":{"rotate":{"amp":3,"freq":2}},"loop":ms,"yoyo":true,"id":"a","parent":"id","echo":{"count":4,"delay":60,"decay":0.6},"mask":{"shape":"rect|ellipse","x":0.5,"y":0.5,"width":1,"height":1,"invert":false,"keyframes":[]}}
parent থাকলে child-এর x,y = parent থেকে দূরত্ব। type "null" = অদৃশ্য controller।
keyframes: {"at":ms (layer শুরুর পর থেকে; ঋণাত্মক = শেষ থেকে),"ease":"${Object.keys(DESIGN_EASE).join('|')}"|[x1,y1,x2,y2],props} প্রতিটা prop আলাদা ভাবে animate হয়
animators (প্রতি অক্ষর/শব্দে আলাদা): {"by":"char|word|line","delay":ms,"order":"start|end|center|random","loop":ms,"keyframes":[{"at":0,"x":em,"y":em,"scale":1,"rotate":deg,"opacity":0,"blur":0,"color":"#.."}]}
props: x,y (0-1 কেন্দ্র; 0,0 উপর-বাম), size (% 1-60), scale, scaleX, scaleY, rotate, skewX, skewY, flipX, flipY (ডিগ্রি), opacity, color (#hex বা gradient array; keyframe-এ রং বদলায়), gradientAngle, stroke (0-1), strokeColor, bg, bgPad, bgRadius, shadow, shadowX, shadowY, shadowColor, glow, glowColor, blur, letterSpacing, lineHeight, typing (0-1), reveal (0-1), revealDir (left|right|up|down), blend, align, font (${Object.keys(FONTS).join(',')})
shape: width,height (frame-এর ভাগ 0-1), radius 0-1, trim 0-1, points (star)
text extra: curve (বাঁকা লেখা, ডিগ্রি), rgbSplit (0-1 glitch), scramble (0-1 এলোমেলো অক্ষর)
path: "d":"SVG path 0-1000 ঘরে", width, height, stroke, strokeColor, color (fill), trimStart, trim (আঁকার animation)
particles: count, spread, speed, gravity, seed, size, color array`;

/* ---------- JSON panel (app.js-এর helper ব্যবহার করে) ---------- */
let designText = '';
const DESIGN_STORE = 'designTemplates';
const savedDesigns = () => { try { return JSON.parse(store.get(DESIGN_STORE) || '[]'); } catch { return []; } };
const pretty = (d) => JSON.stringify(d, null, 1);
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copy হয়েছে ✅'); } catch { toast('Box থেকে চেপে ধরে copy করুন'); }
}
async function saveDesignFile(design) {
  const name = `${design.name.replace(/[^\p{L}\p{M}\p{N} _-]/gu, '') || 'design'}_${Date.now()}.json`, text = pretty(design);
  if (Media) {
    try { await Media.saveText({ name, text }); return toast('Download/CSMCaption-এ save হয়েছে ✅'); } catch { return copyText(text); }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let designPrompt = '', designBusy = false;
/** message → Worker AI → JSON → যাচাই → apply */
async function askDesign(message, onDone) {
  if (designBusy) return;
  if (!message.trim()) return toast('কী ধরনের design চান লিখুন');
  designBusy = true; openPanel('json');
  const project = P;
  try {
    let current = P.design ? JSON.stringify(P.design) : '';
    if (current.length > 12000) current = '';
    let error = '', design = null;
    // ভুল JSON এলে error জানিয়ে আরেকবার
    for (let i = 0; i < 2 && !design; i++) {
      const r = await apiFetch('/api/design', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(120000), body: JSON.stringify({
        prompt: message.slice(0, 2000), current, error, guide: DESIGN_HELP, duration: Math.round(P.duration * 1000), tracks: Object.keys(P.tracks || {}),
        words: P.lines.flat().slice(0, 150).map((w) => [w.w, Math.round(w.s * 1000), Math.round(w.e * 1000)]),
      }) });
      try { design = parseDesign(r.json); } catch (e) { error = e.message; designText = r.json; }
    }
    if (P !== project) return;
    if (!design) throw new Error(error);
    P.design = design; designText = pretty(design);
    onDone();
  } catch (e) { toast('❌ ' + e.message); }
  finally { designBusy = false; if (panel === 'json') openPanel('json'); }
}

let trackPick = 0;
/** motion tracking: সময় বেছে, ভিডিওতে tap করে জিনিসটা দেখানো */
function trackControls() {
  const names = Object.keys(P.tracks || {});
  const seconds = el('input', { type: 'number', min: 1, max: 60, value: 5 });
  seconds.style.cssText = 'width:4em';
  return [
    el('div', { className: 'row' }, el('span', { textContent: '🎯 Track' }), seconds, el('span', { textContent: 'সেকেন্ড' }),
      el('button', { className: 'mini', textContent: 'জিনিস বাছুন', onclick: () => { trackPick = clamp(+seconds.value || 5, 1, 60); vid.pause(); toast('ভিডিওতে যে জিনিস follow করবে সেখানে tap করুন'); } })),
    ...names.map((n) => el('div', { className: 'row' }, el('span', { className: 'wide', textContent: `${n} · ${((P.tracks[n].at(-1)[0] - P.tracks[n][0][0]) / 1000).toFixed(1)}s` }),
      el('button', { className: 'mini', textContent: 'মুছুন', onclick: () => { const { [n]: gone, ...rest } = P.tracks; P.tracks = rest; openPanel('json'); } }))),
  ];
}
async function startTracking(x, y) {
  const seconds = trackPick, from = projectTime();
  trackPick = 0;
  await job(async (me, check) => {
    progress('Tracking হচ্ছে', 0);
    const points = await trackPoint(x, y, from, seconds, view.width / view.height, (p) => { check({}); progress('Tracking হচ্ছে', p * 100); });
    let i = 1;
    while (P.tracks?.[`t${i}`]) i++;
    P.tracks = { ...P.tracks, [`t${i}`]: points };
    seekProjectTime(from, false);
    toast(`t${i} তৈরি। JSON-এ "track":"t${i}" দিন বা AI-কে বলুন`);
  });
  if (panel === 'json') openPanel('json');
}

function designPanel() {
  const ask = el('textarea', { rows: 3, placeholder: 'যেমন: প্রতিটা অক্ষর উপর থেকে ঘুরে পড়বে, active শব্দ হলুদ glow, পেছনে gradient box', value: designPrompt, oninput: () => (designPrompt = ask.value) });
  ask.style.cssText = 'width:100%;user-select:text';
  const send = el('button', { className: 'primary', disabled: designBusy, textContent: designBusy ? 'AI বানাচ্ছে…' : '✨ AI দিয়ে বানান / বদলান', onclick: () => askDesign(designPrompt, () => toast('Design তৈরি ✅ Play করে দেখুন')) });
  const box = el('textarea', { rows: 12, spellcheck: false, placeholder: 'এখানে design JSON লিখুন বা paste করুন…', value: designText || (P.design ? pretty(P.design) : ''), oninput: () => (designText = box.value) });
  box.style.cssText = 'width:100%;font:12px monospace;white-space:pre;user-select:text';
  const msg = el('p', { className: 'err' });
  const fill = (d) => { designText = box.value = pretty(d); msg.textContent = ''; };
  const read = () => { try { msg.textContent = ''; return parseDesign(box.value); } catch (e) { msg.textContent = e.message; return null; } };
  const use = (d) => {
    P.design = d; fill(d);
    if (d.mode === 'auto' && !P.lines.length) toast('Template চালু। এবার AI Caption দিন');
    else toast('Design apply হয়েছে ✅');
  };
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files[0]; if (!f) return;
    designText = box.value = await f.text();
    const d = read(); if (d) use(d);
    file.value = '';
  } });
  const at = el('input', { type: 'number', min: 0, step: 1, value: Math.round(projectTime() * 1000) });
  at.style.cssText = 'width:7em';
  const go = (ms) => { at.value = Math.max(0, Math.round(ms)); vid.pause(); seekProjectTime(Math.min(at.value / 1000, P.duration - 0.001), false); };
  at.onchange = () => go(+at.value);
  const clock_ = el('div', { className: 'row' }, ...[['−100', -100], ['−1f', -1000 / 30]].map(([t, d]) => el('button', { className: 'mini', textContent: t, onclick: () => go(projectTime() * 1000 + d) })),
    at, el('span', { textContent: 'ms' }), ...[['+1f', 1000 / 30], ['+100', 100]].map(([t, d]) => el('button', { className: 'mini', textContent: t, onclick: () => go(projectTime() * 1000 + d) })),
    el('button', { className: 'mini', textContent: 'Copy', onclick: () => copyText(at.value) }));
  return [
    ask, send, ...trackControls(), dim('চালু design থাকলে AI সেটাই বদলাবে। যেমন: "আরও ধীরে", "রং নীল করো"।'),
    dim(P.design ? `✅ চালু আছে: ${P.design.name} (${P.design.mode})` : 'JSON দিয়ে ms অনুযায়ী text, position, animation ঠিক করুন।'),
    box, msg,
    ghost('▶ Apply', () => { const d = read(); if (d) { use(d); openPanel('json'); } }),
    ghost('এখনকার caption → JSON', () => {
      if (!P.lines.length) return toast('আগে caption বানান');
      const w = 720, h = stageW ? Math.round((720 * stageH) / stageW) : 1280;
      fill(captionsToDesign(style, P.lines, w, h));
    }),
    ghost('Sample: auto template', () => fill(DESIGN_SAMPLES.auto)),
    ghost('Sample: timeline', () => fill(DESIGN_SAMPLES.timeline)),
    ghost('Import (.json file)', () => file.click()), file,
    ghost('Export (.json file)', () => { const d = read(); if (d) saveDesignFile(d); }),
    ghost('Copy JSON', () => copyText(box.value)),
    ghost('AI-কে দেওয়ার guide copy', () => copyText(DESIGN_HELP)),
    clock_,
    ghost('★ Template হিসেবে save', () => {
      const d = read(); if (!d) return;
      store.set(DESIGN_STORE, JSON.stringify([d, ...savedDesigns().filter((x) => x.name !== d.name)]));
      openPanel('json'); toast(`"${d.name}" save হয়েছে`);
    }),
    ...savedDesigns().map((d, i) => el('div', { className: 'row' }, el('span', { className: 'wide', textContent: d.name }),
      el('button', { className: 'mini', textContent: 'ব্যবহার', onclick: () => { use(d); openPanel('json'); } }),
      el('button', { className: 'mini', textContent: 'মুছুন', onclick: () => { const all = savedDesigns(); all.splice(i, 1); store.set(DESIGN_STORE, JSON.stringify(all)); openPanel('json'); } }))),
    ...(P.design ? [ghost('✕ Design বন্ধ (আগের caption style)', () => { P.design = null; designText = ''; openPanel('json'); })] : []),
    dim('x,y: 0–1 (0.5 = মাঝখান)। start/end: video-র millisecond। keyframe-এর "at": item শুরুর পর থেকে।'),
  ];
}
