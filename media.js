/* রং (Enhance, filter, adjust), WebGL প্রিভিউ, আর audio mix */

// 3x4 matrix: প্রতি সারি [r, g, b, offset]; প্রিভিউ (WebGL) আর export (Media3) একই সংখ্যা ব্যবহার করে
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
function mul(a, b) { // আগে b, তারপর a
  const out = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    let v = c === 3 ? a[r * 4 + 3] : 0;
    for (let k = 0; k < 3; k++) v += a[r * 4 + k] * b[k * 4 + c];
    out.push(v);
  }
  return out;
}
const gain = (r, g = r, b = r, o = 0) => [r, 0, 0, o, 0, g, 0, o, 0, 0, b, o];
const contrastM = (c) => gain(c, c, c, 0.5 * (1 - c));
function saturationM(s) {
  const R = 0.2126 * (1 - s), G = 0.7152 * (1 - s), B = 0.0722 * (1 - s);
  return [R + s, G, B, 0, R, G + s, B, 0, R, G, B + s, 0];
}
const chain = (...ms) => ms.reduce((acc, m) => mul(m, acc), IDENTITY);

const FILTERS = {
  none: ['Original', IDENTITY], enhance: ['✨ Enhance', null],
  bright: ['Bright', gain(1.1, 1.1, 1.1, 0.02)], warm: ['Warm', gain(1.1, 1.02, 0.88)], cool: ['Cool', gain(0.9, 1, 1.12)],
  cinema: ['Cinema', chain(saturationM(0.85), contrastM(1.14), gain(0.97))],
  teal: ['Teal & Orange', chain(contrastM(1.08), [1.12, 0, -0.04, 0.01, 0, 1.01, 0, 0, -0.06, 0.08, 0.94, 0.02])],
  vintage: ['Vintage', chain(saturationM(0.65), gain(1.08, 1, 0.86), gain(0.9, 0.9, 0.9, 0.07))],
  fade: ['Fade', chain(contrastM(0.82), gain(1, 1, 1, 0.04), saturationM(0.9))],
  bw: ['B&W', saturationM(0)], noir: ['Noir', chain(saturationM(0), contrastM(1.35), gain(0.95))],
};
const ADJUST = { exposure: 'Exposure', brightness: 'Brightness', contrast: 'Contrast', saturation: 'Saturation', warmth: 'Warmth', tint: 'Tint', fade: 'Fade', vignette: 'Vignette' };

/** filter + enhance + adjust মিলিয়ে একটাই matrix */
function gradeMatrix(edit) {
  const a = edit.adjust, v = (k) => (a[k] || 0) / 100;
  let base = FILTERS[edit.filter]?.[1] || IDENTITY;
  if (edit.filter === 'enhance' && edit.enhance) {
    const k = edit.enhanceAmount / 100;
    base = edit.enhance.map((n, i) => IDENTITY[i] + (n - IDENTITY[i]) * k);
  }
  return chain(base, gain(1 + v('exposure') * 0.6), gain(1, 1, 1, v('brightness') * 0.25), contrastM(1 + v('contrast') * 0.5),
    saturationM(1 + v('saturation')), gain(1 + v('warmth') * 0.18, 1, 1 - v('warmth') * 0.18), gain(1 + v('tint') * 0.08, 1 - v('tint') * 0.14, 1 + v('tint') * 0.08),
    gain(1 - v('fade') * 0.22, 1 - v('fade') * 0.22, 1 - v('fade') * 0.22, v('fade') * 0.14));
}

/** কয়েকটা frame দেখে auto enhance: কালো/সাদা টানা, রঙের ঝোঁক ঠিক করা, হালকা saturation */
async function analyzeEnhance(urls) {
  const lum = [], sum = [0, 0, 0];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  for (const url of urls.filter(Boolean)) {
    const img = new Image(); img.src = url; await img.decode();
    ctx.drawImage(img, 0, 0, 64, 64);
    const d = ctx.getImageData(0, 0, 64, 64).data;
    for (let i = 0; i < d.length; i += 4) {
      lum.push((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255);
      for (let j = 0; j < 3; j++) sum[j] += d[i + j] / 255;
    }
  }
  if (!lum.length) throw new Error('ভিডিওর frame পড়া যায়নি');
  lum.sort((x, y) => x - y);
  const lo = Math.min(lum[Math.floor(lum.length * 0.01)], 0.12), hi = Math.max(lum[Math.floor(lum.length * 0.99)], 0.75);
  const stretch = Math.min(1.35, 1 / (hi - lo));
  const mean = sum.map((s) => s / lum.length), grey = (mean[0] + mean[1] + mean[2]) / 3;
  const wb = mean.map((m) => Math.min(1.07, Math.max(0.93, 1 + (grey / (m || 1) - 1) * 0.4)));
  const mid = (lum[Math.floor(lum.length / 2)] - lo) * stretch; // অন্ধকার ভিডিও হলে একটু তুলে দেয়
  const lift = Math.min(0.07, Math.max(0, 0.45 - mid) * 0.3);
  return chain(gain(wb[0], wb[1], wb[2]), gain(stretch, stretch, stretch, -lo * stretch + lift), contrastM(1.06), saturationM(1.18));
}

/** ভিডিওর ওপর matrix বসিয়ে দেখানোর ছোট WebGL renderer */
function createGrader(canvas) {
  const gl = canvas.getContext('webgl');
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x+1.,1.-p.y)*.5;gl_Position=vec4(p,0,1);}'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 v;uniform sampler2D t;uniform mat4 m;uniform vec2 c;void main(){vec3 s=texture2D(t,(v-.5)*c+.5).rgb;gl_FragColor=vec4((m*vec4(s,1.)).rgb,1.);}'));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return (video, m) => {
    if (!video.videoWidth || video.readyState < 2) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
    const frame = canvas.width / canvas.height, src = video.videoWidth / video.videoHeight; // object-fit: cover
    gl.uniform2f(gl.getUniformLocation(prog, 'c'), Math.min(1, frame / src), Math.min(1, src / frame));
    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'm'), false, columnMajor(m));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}
const columnMajor = (m) => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, m[3], m[7], m[11], 1];

/* ---------- audio ---------- */
const AUDIO_RATE = 44100;
const decodeAudio = (buf) => new OfflineAudioContext(2, 1, AUDIO_RATE).decodeAudioData(buf);

/** original (speed আগেই বসানো), music আর voiceover মিশিয়ে output সময়ের একটা AudioBuffer */
async function mixAudio({ length, original, music, voices }) {
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.round(length * AUDIO_RATE)), AUDIO_RATE);
  const play = (buffer, at, volume, loop) => {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffer; src.loop = !!loop; g.gain.value = volume;
    src.connect(g).connect(ctx.destination);
    src.start(Math.max(0, at), Math.max(0, -at));
    return g.gain;
  };
  if (original?.buffer) play(original.buffer, 0, original.volume);
  for (const segment of original?.segments || []) play(segment.buffer, segment.at, segment.volume);
  for (const v of voices) if (v.at < length) play(v.buffer, v.at, v.volume);
  if (music) {
    const g = play(music.buffer, 0, music.volume, true);
    const fade = Math.min(1.5, length / 4);
    const level = (t) => {
      const talking = music.duck && music.talk.some(([a, b]) => t >= a - 0.15 && t <= b + 0.15);
      return music.volume * (talking ? 0.3 : 1) * Math.min(1, (length - t) / fade);
    };
    for (let t = 0; t < length; t += 0.1) g.setTargetAtTime(level(t), t, 0.08);
  }
  return ctx.startRendering();
}

/** 16-bit stereo WAV; বড় হতে পারে বলে টুকরো টুকরো করে দেয় */
function* wavChunks(buffer, size = 1 << 19) {
  const n = buffer.length, l = buffer.getChannelData(0), r = buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0);
  const head = new DataView(new ArrayBuffer(44));
  const text = (o, s) => [...s].forEach((c, i) => head.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF'); head.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); head.setUint32(16, 16, true);
  head.setUint16(20, 1, true); head.setUint16(22, 2, true); head.setUint32(24, buffer.sampleRate, true);
  head.setUint32(28, buffer.sampleRate * 4, true); head.setUint16(32, 4, true); head.setUint16(34, 16, true);
  text(36, 'data'); head.setUint32(40, n * 4, true);
  yield new Blob([head.buffer]);
  const frames = size / 4;
  for (let i = 0; i < n; i += frames) {
    const out = new Int16Array(Math.min(frames, n - i) * 2);
    for (let j = 0; j < out.length / 2; j++) {
      out[j * 2] = Math.max(-1, Math.min(1, l[i + j])) * 32767;
      out[j * 2 + 1] = Math.max(-1, Math.min(1, r[i + j])) * 32767;
    }
    yield new Blob([out.buffer]);
  }
}
