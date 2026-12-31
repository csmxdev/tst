/* Caption engine: প্রিভিউ আর export দুটোই এই একই code দিয়ে canvas-এ আঁকে */
const FONTS = {
  CsmHind: 'Hind Siliguri', CsmBaloo: 'Baloo', CsmSerif: 'Serif', CsmAnek: 'Anek Bold', CsmAtma: 'Atma', CsmGalada: 'হাতের লেখা', CsmTiro: 'Tiro Classic',
};
const fontStr = (family, px) => `700 ${px}px ${family}, 'Noto Sans Bengali', sans-serif`;

// name, font, color, hi(ghlight), এবং look; mode: line | word | reveal
const TEMPLATES = {
  capcut: { name: 'CapCut স্টাইল', group: 'Special', font: 'CsmGalada', color: '#ffffff', hi: '#ffffff', soft: true, scale: 1.1, anim: 'fade', spaced: 0.5 },
  hormozi: { name: 'Hormozi', group: 'Viral', font: 'CsmAnek', color: '#ffffff', hi: '#ffe100', stroke: ['#000', 0.2], drop: ['#000', 0.09], anim: 'pop' },
  beast: { name: 'Beast', group: 'Viral', font: 'CsmBaloo', color: '#ffffff', hi: '#39ff5a', stroke: ['#000', 0.26], drop: ['#000', 0.12], anim: 'bounce', tilt: -0.04 },
  boxpop: { name: 'Box Pop', group: 'Viral', font: 'CsmHind', color: '#ffffff', hi: '#ffffff', wordBox: ['#7c3aed', '#ec4899'], stroke: ['#000', 0.1], anim: 'pop' },
  oneword: { name: 'One Word', group: 'Viral', font: 'CsmAnek', color: '#ffffff', hi: '#ffffff', stroke: ['#000', 0.18], mode: 'word', scale: 1.45, anim: 'pop' },
  cinema: { name: 'Cinema', group: 'Cinematic', font: 'CsmTiro', color: '#f5efe2', hi: '#f5efe2', soft: true, scale: 0.82, anim: 'fade' },
  elegant: { name: 'Elegant', group: 'Cinematic', font: 'CsmSerif', color: '#ffffffb0', hi: '#ffffff', soft: true, scale: 0.85, anim: 'slide' },
  clean: { name: 'Clean', group: 'Cinematic', font: 'CsmHind', color: '#ffffff', hi: '#ffffff', panel: 'soft', scale: 0.78, anim: 'fade' },
  lower: { name: 'Lower Bar', group: 'Cinematic', font: 'CsmHind', color: '#ffffff', hi: '#fbbf24', panel: 'bar', scale: 0.78, anim: 'slide' },
  gold: { name: 'Gold', group: 'Texture', font: 'CsmSerif', color: ['#fff6c2', '#f2c14e', '#a86b0c', '#ffe9a0', '#b97d14'], hi: ['#ffffff', '#ffe27a', '#e0a21b', '#fff7cf', '#e0a21b'], stroke: ['#3b2200', 0.13], drop: ['#000', 0.09], spark: true, anim: 'pop' },
  chrome: { name: 'Chrome', group: 'Texture', font: 'CsmAnek', color: ['#ffffff', '#b9c6d8', '#56657c', '#eef4ff', '#8796ad'], hi: ['#ffffff', '#9be7ff', '#1f7fb8', '#e8fbff', '#44a9dc'], stroke: ['#0b1220', 0.14], drop: ['#000', 0.08], anim: 'slide' },
  fire: { name: 'Fire', group: 'Texture', font: 'CsmBaloo', color: ['#fff7ae', '#ffb300', '#ff5a00', '#d40000'], hi: ['#ffffff', '#fff176', '#ffab00', '#ff3d00'], stroke: ['#2a0500', 0.15], glow: '#ff6a00', anim: 'bounce' },
  sunset: { name: 'Sunset', group: 'Texture', font: 'CsmHind', color: ['#ffd86f', '#fc6262', '#c850c0'], hi: ['#ffffff', '#ffe29f'], stroke: ['#2b0a3d', 0.16], drop: ['#000', 0.07], anim: 'pop' },
  ocean: { name: 'Ocean', group: 'Texture', font: 'CsmAnek', color: ['#e0fbff', '#43e0f8', '#1d6fe0'], hi: ['#ffffff', '#7dffcb'], stroke: ['#021a3a', 0.16], drop: ['#000', 0.07], anim: 'slide' },
  candy: { name: 'Candy', group: 'Texture', font: 'CsmAtma', color: ['#ffffff', '#ffc2e2', '#ff5fa2'], hi: ['#ffffff', '#b8fff1', '#2dd4bf'], stroke: ['#6b0f3f', 0.2], drop: ['#ffffff', 0.05], spark: true, anim: 'bounce' },
  holo: { name: 'Hologram', group: 'Texture', font: 'CsmAnek', color: ['#a5f3fc', '#c4b5fd', '#f9a8d4', '#fde68a', '#a7f3d0'], hi: ['#ffffff', '#ffffff'], stroke: ['#1e1b4b', 0.12], glow: '#a78bfa', anim: 'fade' },
  glass: { name: 'Glass', group: 'Glass & Neon', font: 'CsmHind', color: '#ffffff', hi: '#7df9ff', panel: 'glass', scale: 0.86, anim: 'slide' },
  neon: { name: 'Neon', group: 'Glass & Neon', font: 'CsmBaloo', color: '#ffffff', hi: '#ffffff', glow: '#ff2bd6', hiGlow: '#22e7ff', anim: 'fade' },
  cyber: { name: 'Cyber', group: 'Glass & Neon', font: 'CsmAnek', color: '#ffffff', hi: '#f8ff00', glitch: true, stroke: ['#07070d', 0.1], anim: 'typewriter' },
  comic: { name: 'Comic 3D', group: 'Special', font: 'CsmBaloo', color: '#ffffff', hi: '#ffdd00', extrude: '#e11d48', stroke: ['#111', 0.14], anim: 'bounce', tilt: -0.05 },
  paper: { name: 'Paper', group: 'Special', font: 'CsmAtma', color: '#1c1917', hi: '#dc2626', panel: 'paper', scale: 0.88, anim: 'pop' },
  brush: { name: 'Marker', group: 'Special', font: 'CsmHind', color: '#ffffff', hi: '#111111', brush: '#facc15', stroke: ['#000', 0.12], anim: 'pop' },
  script: { name: 'Script', group: 'Special', font: 'CsmGalada', color: '#ffffff', hi: '#ffb4c8', drop: ['#000', 0.07], soft: true, scale: 1.1, anim: 'karaoke' },
};
const ANIMS = { auto: 'Template অনুযায়ী', pop: 'Pop', bounce: 'Bounce', slide: 'Slide', fade: 'Fade', karaoke: 'Karaoke fill', typewriter: 'Typewriter', none: 'বন্ধ' };

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const easeOut = (p) => 1 - (1 - p) ** 3;
const backOut = (p) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;
const bounceOut = (p) => {
  const n1 = 7.5625, d1 = 2.75;
  if (p < 1 / d1) return n1 * p * p;
  if (p < 2 / d1) return n1 * (p -= 1.5 / d1) * p + 0.75;
  if (p < 2.5 / d1) return n1 * (p -= 2.25 / d1) * p + 0.9375;
  return n1 * (p -= 2.625 / d1) * p + 0.984375;
};
const graphemes = (s) => (Intl.Segmenter ? [...new Intl.Segmenter('bn').segment(s)].map((g) => g.segment) : [...s]);

// নিজের মতো caption entry animation বানানোর engine: direction + motion মিলিয়ে offset/scale/rotate/alpha বের করে
const ENTRY_DURATION = { fade: 0.35, slide: 0.3, fall: 0.6, fly: 0.18, spin: 0.4, pop: 0.25 };
function entryStep(dir, motion, p) {
  const e = motion === 'fall' ? bounceOut(p) : motion === 'pop' ? backOut(p) : easeOut(p);
  let dx = 0, dy = 0, scale = 1, rot = 0;
  const alpha = motion === 'fly' || motion === 'spin' || motion === 'pop' ? 1 : clamp01(p * 1.8);
  if (dir === 'up') dy = -(1 - e);
  else if (dir === 'down') dy = 1 - e;
  else if (dir === 'left') dx = -(1 - e);
  else if (dir === 'right') dx = 1 - e;
  else if (dir === 'zoom') scale = 0.35 + 0.65 * e;
  if (motion === 'pop' && dir !== 'zoom') scale = 0.6 + 0.4 * e;
  if (motion === 'spin') rot = (dir === 'left' ? -1 : 1) * Math.PI * 0.6 * (1 - e);
  return { dx, dy, scale, rot, alpha };
}

function look(style) {
  const t = TEMPLATES[style.template] || TEMPLATES.hormozi;
  return {
    ...t,
    font: style.font && style.font !== 'auto' ? style.font : t.font,
    color: style.color || t.color,
    hi: style.highlight || t.hi,
    anim: style.anim && style.anim !== 'auto' ? style.anim : t.anim,
    stroke: style.stroke == null ? t.stroke : style.stroke > 0 ? [style.strokeColor || '#000000', style.stroke] : null,
    shadow: style.shadow, shadowColor: style.shadowColor || '#000000',
    soft: style.shadow == null && t.soft,
    letter: style.letter || 0, word: style.word ?? 0.3, lineGap: style.lineGap || 1.45,
    panel: !style.panel || style.panel === 'auto' ? t.panel : style.panel === 'none' ? null : style.panel,
    mode: !style.mode || style.mode === 'auto' ? t.mode : style.mode,
    glow: style.glow === undefined ? t.glow : style.glow === '' ? null : style.glow,
    wordBox: style.wordBox === undefined ? t.wordBox : style.wordBox === '' ? null : style.wordBox,
    entryDir: style.entryDir || 'none', entryMotion: style.entryMotion || '', entryStagger: style.entryStagger || 'line', entrySpeed: style.entrySpeed || 1,
  };
}
const captionPx = (style, L, w, h) => (Math.min(w, h) * style.size * (L.scale || 1)) / 100;

function paint(ctx, fill, px) {
  if (!Array.isArray(fill)) return fill;
  const g = ctx.createLinearGradient(0, -px * 0.6, 0, px * 0.6);
  fill.forEach((c, i) => g.addColorStop(i / (fill.length - 1), c));
  return g;
}
const solid = (c) => (Array.isArray(c) ? c[1] : c);

// ইংরেজি শব্দের প্রথম অক্ষর বড় হাতের (প্রিভিউ ও export দুটোতেই)
const capFirst = (s) => s.replace(/^([^\p{L}\p{N}]*)([a-z])/u, (_, a, b) => a + b.toUpperCase());

/** শব্দগুলোকে সারিতে ভাগ করে (ctx.font আগে সেট থাকতে হবে); "|" দিলে নতুন সারি */
function layout(ctx, words, px, max, L) {
  const parts = [[]];
  for (const word of words) word.w === '|' ? parts.push([]) : parts[parts.length - 1].push(word);
  const rows = [];
  for (const part of parts.filter((p) => p.length)) {
    // বাড়তি ফাঁক শুধু ইংরেজি সারিতে
    const spaced = L.spaced && !part.some((w) => /[\u0980-\u09ff]/.test(w.w));
    const ls = px * (L.letter + (spaced ? L.spaced : 0)), gap = px * L.word + ls * 2;
    ctx.letterSpacing = `${ls}px`;
    let row = null;
    for (const word of part) {
      const width = ctx.measureText(capFirst(word.w)).width;
      if (!row || row.width + gap + width > max) rows.push((row = { items: [], width: 0, gap, ls }));
      row.width += (row.items.length ? gap : 0) + width;
      row.items.push({ word, width });
    }
  }
  ctx.letterSpacing = '0px';
  if (!rows.length) rows.push({ items: [], width: 0, gap: 0, ls: 0 });
  return { rows };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}
function drawPanel(ctx, kind, w, h, px) {
  const x = -w / 2, y = -h / 2;
  ctx.save();
  if (kind === 'glass') {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(0.5, 'rgba(40,44,70,.46)'); g.addColorStop(1, 'rgba(255,255,255,.18)');
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = px * 0.5; ctx.shadowOffsetY = px * 0.15;
    roundRect(ctx, x, y, w, h, px * 0.5); ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.lineWidth = Math.max(1, px * 0.035); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.stroke();
  } else if (kind === 'soft') {
    roundRect(ctx, x, y, w, h, px * 0.28); ctx.fillStyle = 'rgba(8,8,12,.62)'; ctx.fill();
  } else if (kind === 'bar') {
    roundRect(ctx, x, y, w, h, px * 0.12); ctx.fillStyle = 'rgba(10,10,16,.82)'; ctx.fill();
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(x, y, px * 0.16, h);
  } else if (kind === 'paper') {
    ctx.rotate(-0.025);
    ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = px * 0.3; ctx.shadowOffsetY = px * 0.12;
    ctx.beginPath(); ctx.moveTo(x, y);
    const teeth = 24;
    for (let i = 0; i <= teeth; i++) ctx.lineTo(x + (w * i) / teeth, y + (i % 2 ? px * 0.07 : 0));
    for (let i = teeth; i >= 0; i--) ctx.lineTo(x + (w * i) / teeth, y + h - (i % 2 ? px * 0.07 : 0));
    ctx.closePath(); ctx.fillStyle = '#fbf4e2'; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.fillStyle = 'rgba(253,224,71,.75)'; ctx.fillRect(-px * 0.8, y - px * 0.18, px * 1.6, px * 0.36);
  }
  ctx.restore();
}

/** একটা শব্দ (0,0 = বাম-মাঝ) look অনুযায়ী আঁকে */
function drawWord(ctx, L, text, width, px, active) {
  const fill = paint(ctx, active ? L.hi : L.color, px);
  const text_ = (dx = 0, dy = 0) => ctx.fillText(text, dx, dy);
  if (active && L.wordBox) {
    const g = ctx.createLinearGradient(0, 0, width, 0);
    g.addColorStop(0, L.wordBox[0]); g.addColorStop(1, L.wordBox[1]);
    roundRect(ctx, -px * 0.14, -px * 0.68, width + px * 0.28, px * 1.36, px * 0.24); ctx.fillStyle = g; ctx.fill();
  }
  if (active && L.brush) {
    ctx.save(); ctx.fillStyle = L.brush; ctx.beginPath();
    ctx.moveTo(-px * 0.16, -px * 0.45); ctx.lineTo(width + px * 0.2, -px * 0.62);
    ctx.lineTo(width + px * 0.12, px * 0.56); ctx.lineTo(-px * 0.2, px * 0.66);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  if (L.extrude) {
    ctx.fillStyle = L.extrude; ctx.strokeStyle = '#111'; ctx.lineWidth = px * 0.14;
    const d = Math.round(px * 0.13);
    ctx.strokeText(text, d, d);
    for (let i = d; i > 0; i -= 2) text_(i, i);
  }
  if (L.drop) { ctx.fillStyle = L.drop[0]; ctx.globalAlpha *= 0.65; text_(px * L.drop[1], px * L.drop[1]); ctx.globalAlpha /= 0.65; }
  const marked = active && L.brush;
  if (L.shadow > 0) {
    ctx.save(); ctx.shadowColor = L.shadowColor; ctx.shadowBlur = px * L.shadow; ctx.shadowOffsetX = ctx.shadowOffsetY = px * L.shadow * 0.2;
    ctx.fillStyle = L.shadowColor; text_(); ctx.restore();
  }
  if (L.stroke && !marked) { ctx.strokeStyle = L.stroke[0]; ctx.lineWidth = px * L.stroke[1]; ctx.strokeText(text, 0, 0); }
  if (L.glitch) {
    ctx.fillStyle = '#00f0ff'; text_(-px * 0.055, 0);
    ctx.fillStyle = '#ff0a6c'; text_(px * 0.055, px * 0.02);
  }
  ctx.save();
  const glow = active ? L.hiGlow || L.glow : L.glow;
  if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = px * 0.45; ctx.fillStyle = glow; text_(); text_(); }
  else if (L.soft) { ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = px * 0.22; ctx.shadowOffsetY = px * 0.04; }
  ctx.fillStyle = fill; text_();
  ctx.restore();
  if (L.spark && active) {
    for (const [fx, fy, r] of [[0.08, -0.5, 0.2], [0.93, -0.3, 0.14], [0.6, 0.5, 0.1]]) star(ctx, width * fx, px * fy, px * r, '#fff');
  }
}
function star(ctx, x, y, r, color) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = r;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, d = i % 2 ? r * 0.2 : r; ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

/**
 * line = [{w,s,e}], t = ভিডিওর সময় (সেকেন্ড), (cx,cy) = caption-এর কেন্দ্র, w/h = পুরো frame
 * ফেরত: আঁকা অংশের box (drag করার জন্য)
 */
function drawCaption(ctx, style, line, t, cx, cy, w, h) {
  const L = look(style), px = captionPx(style, L, w, h);
  let at = 0;
  line.forEach((word, i) => { if (t >= word.s) at = i; });
  const word = line[at];
  const next = line[at + 1]?.s ?? line[line.length - 1].e;
  const sinceWord = Math.max(0, t - word.s), sinceLine = Math.max(0, t - line[0].s);
  const progress = clamp01(sinceWord / Math.max(0.08, Math.min(word.e, next) - word.s));
  const customEntry = !!L.entryMotion;
  const wordStagger = customEntry && L.entryStagger === 'word';
  const mode = wordStagger ? 'reveal' : L.mode || 'line';
  const entryDur = ENTRY_DURATION[L.entryMotion] / (L.entrySpeed || 1);

  ctx.save();
  ctx.font = fontStr(L.font, px);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  const full = mode === 'word' ? [word] : line;
  const { rows } = layout(ctx, full, px, w * 0.86, L);
  const lh = px * L.lineGap, boxW = Math.max(...rows.map((r) => r.width)) + px * 0.9, boxH = lh * rows.length + px * 0.35;

  ctx.translate(cx, cy);
  if (L.tilt) ctx.rotate(L.tilt);
  if (customEntry && !wordStagger) {
    const p = clamp01(sinceLine / entryDur);
    const en = entryStep(L.entryDir, L.entryMotion, p);
    ctx.translate(en.dx * w * 0.5, en.dy * h * 0.35); ctx.rotate(en.rot); ctx.scale(en.scale, en.scale); ctx.globalAlpha = en.alpha;
  } else if (!customEntry) {
    if (L.anim === 'slide') { const p = easeOut(clamp01(sinceLine / 0.24)); ctx.translate(0, (1 - p) * px * 0.9); ctx.globalAlpha = p; }
    if (L.anim === 'fade') ctx.globalAlpha = clamp01(sinceLine / 0.28);
  }
  if (L.panel) drawPanel(ctx, L.panel, boxW, boxH, px);

  let y = -(lh * (rows.length - 1)) / 2;
  for (const row of rows) {
    let x = -row.width / 2;
    ctx.letterSpacing = `${row.ls}px`;
    for (const item of row.items) {
      const i = line.indexOf(item.word), isAt = i === at;
      let text = capFirst(item.word.w), show = true;
      if (!customEntry && L.anim === 'typewriter') {
        if (i > at) show = false;
        else if (isAt) { const g = graphemes(text); text = g.slice(0, Math.max(1, Math.ceil(g.length * clamp01(progress * 1.6)))).join(''); }
      }
      if (mode === 'reveal' && i > at) show = false;
      if (show) {
        ctx.save();
        ctx.translate(x + item.width / 2, y);
        if (wordStagger) {
          const p = clamp01((t - item.word.s) / entryDur);
          const en = entryStep(L.entryDir, L.entryMotion, p);
          ctx.translate(en.dx * px * 4, en.dy * px * 4); ctx.rotate(en.rot); ctx.scale(en.scale, en.scale); ctx.globalAlpha *= en.alpha;
        }
        if (!customEntry && isAt && L.anim === 'pop') { const s = 0.72 + 0.4 * backOut(clamp01(sinceWord / 0.2)); ctx.scale(s, s); }
        if (!customEntry && isAt && L.anim === 'bounce') { ctx.translate(0, -Math.sin(clamp01(sinceWord / 0.26) * Math.PI) * px * 0.38); ctx.scale(1.08, 1.08); }
        ctx.translate(-item.width / 2, 0);
        if (!customEntry && L.anim === 'karaoke') {
          drawWord(ctx, L, text, item.width, px, i < at);
          if (isAt) {
            ctx.beginPath(); ctx.rect(-px * 0.3, -px, (item.width + px * 0.6) * progress, px * 2); ctx.clip();
            drawWord(ctx, L, text, item.width, px, true);
          }
        } else drawWord(ctx, L, text, item.width, px, isAt);
        ctx.restore();
      }
      x += item.width + row.gap;
    }
    y += lh;
  }
  ctx.restore();
  return { x: cx - boxW / 2, y: cy - boxH / 2, w: boxW, h: boxH };
}

/** export-এর জন্য caption strip-এর উচ্চতা: সবচেয়ে বেশি সারির লাইন ধরে */
function bandHeight(ctx, style, lines, w, h) {
  const L = look(style), px = captionPx(style, L, w, h);
  ctx.font = fontStr(L.font, px);
  const rows = Math.max(1, ...lines.map((l) => (L.mode === 'word' ? 1 : layout(ctx, l, px, w * 0.86, L).rows.length)));
  return Math.ceil((px * L.lineGap * rows + px * 3.2) / 2) * 2;
}

/** কোন কোন মুহূর্তে নতুন ছবি লাগবে: animation চলার সময় ঘন, বাকি সময় একটাই। fps আসল ভিডিওর সময়ে */
function captionFrames(style, lines, start, end, speed) {
  const L = look(style), out = [];
  const customEntry = !!L.entryMotion, entryDur = customEntry ? ENTRY_DURATION[L.entryMotion] / (L.entrySpeed || 1) : 0;
  for (const line of lines) {
    const lineEnd = line[line.length - 1].e;
    line.forEach((word, i) => {
      const from = word.s, to = i + 1 < line.length ? line[i + 1].s : lineEnd;
      const continuous = !customEntry && (L.anim === 'karaoke' || L.anim === 'typewriter');
      const moving = customEntry ? (L.entryStagger === 'word' ? entryDur : (i ? 0 : entryDur))
        : continuous ? to - from : L.anim === 'none' ? 0 : L.anim === 'slide' || L.anim === 'fade' ? (i ? 0 : 0.3) : 0.28;
      const step = speed / (continuous ? 18 : 30);
      const times = [from];
      for (let t = from + step; t < Math.min(from + moving, to) - 0.001; t += step) times.push(t);
      if (!continuous && moving && from + moving < to) times.push(from + moving);
      times.forEach((t, k) => {
        const s = Math.max(t, start), e = Math.min(times[k + 1] ?? to, end);
        if (e - s > 0.001) out.push({ line, t: Math.min(t + (continuous ? step / 2 : 0), to - 0.001), s: Math.round((s - start) * 1000), e: Math.round((e - start) * 1000) });
      });
    });
  }
  return out;
}
