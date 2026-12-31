// Firebase ID token যাচাই করে; FIREBASE_PROJECT_ID আসে workflow থেকে
// Workers AI "AI" binding wrangler.toml-এ করা আছে, তাই আলাদা CF token/account id লাগে না।
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,authorization,x-lang,x-engine,x-server', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
const json = (o, status = 200) => Response.json(o, { status, headers: CORS });

const JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const part = (s) => JSON.parse(new TextDecoder().decode(b64(s)));

async function signedIn(req, project) {
  try {
    const [h, p, sig] = (req.headers.get('authorization') || '').replace(/^Bearer /, '').split('.');
    const head = part(h), claim = part(p), now = Date.now() / 1000;
    if (!project || head.alg !== 'RS256' || claim.aud !== project || claim.iss !== `https://securetoken.google.com/${project}`) return false;
    if (!claim.sub || !(claim.exp > now) || !(claim.iat <= now + 300) || claim.firebase?.sign_in_provider !== 'google.com') return false;
    const { keys } = await (await fetch(JWKS, { cf: { cacheTtl: 3600, cacheEverything: true } })).json();
    const jwk = keys.find((k) => k.kid === head.kid);
    if (!jwk) return false;
    const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', jwk, alg, false, ['verify']);
    return (await crypto.subtle.verify(alg, key, b64(sig), new TextEncoder().encode(`${h}.${p}`))) && claim;
  } catch {
    return false;
  }
}

// দেবনাগরী -> Hinglish (উচ্চারণ হিন্দি, অক্ষর ইংরেজি)
const table = (s) => Object.fromEntries(s.split(' ').map((p) => p.split(':')));
const VOW = table('अ:a आ:aa इ:i ई:ee उ:u ऊ:oo ऋ:ri ए:e ऐ:ai ओ:o औ:au ऑ:o ऍ:e');
const SIGN = table('ा:a ि:i ी:i ु:u ू:u ृ:ri े:e ै:ai ो:o ौ:au ॉ:o ॅ:e');
const CONS = table('क:k ख:kh ग:g घ:gh ङ:n च:ch छ:chh ज:j झ:jh ञ:n ट:t ठ:th ड:d ढ:dh ण:n त:t थ:th द:d ध:dh न:n प:p फ:ph ब:b भ:bh म:m य:y र:r ल:l व:v श:sh ष:sh स:s ह:h ळ:l');
const NUKTA = table('क:q ख:kh ग:gh ज:z ड:r ढ:rh फ:f');
const FIX = table('हमनवा:humnava साँसें:saansein साँसे:saanse में:mein मैं:main हूँ:hoon हूं:hoon नहीं:nahi यह:yeh वह:woh ये:ye वो:wo');

function roman(word) {
  return word.normalize('NFD').replace(/[\u0900-\u097f]+/g, (dev) => {
    if (FIX[dev.normalize('NFC')]) return FIX[dev.normalize('NFC')];
    const units = []; // [ব্যঞ্জন, স্বর, উহ্য 'a' কিনা]
    const c = [...dev];
    for (let i = 0; i < c.length; i++) {
      const ch = c[i];
      if (CONS[ch]) {
        let k = CONS[ch];
        if (c[i + 1] === '\u093c') { k = NUKTA[ch] || k; i++; }
        units.push([k, 'a', true]);
      } else if (VOW[ch]) units.push(['', VOW[ch], false]);
      else if (SIGN[ch] && units.length) Object.assign(units[units.length - 1], { 1: SIGN[ch], 2: false });
      else if (ch === '\u094d' && units.length) Object.assign(units[units.length - 1], { 1: '', 2: false });
      else if ((ch === 'ं' || ch === 'ँ') && units.length) units[units.length - 1][1] += /^[pbm]/.test(CONS[c[i + 1]] || '') ? 'm' : 'n';
      else if (ch === 'ः') units.push(['h', '', false]);
    }
    // হিন্দিতে শেষের আর মাঝের কিছু 'a' উচ্চারণ হয় না (हमनवा -> humnava)
    const last = units.length - 1;
    if (last > 0 && units[last][2]) units[last][1] = '';
    for (let i = last - 1; i > 0; i--) {
      const [prev, u, next] = [units[i - 1], units[i], units[i + 1]];
      if (u[2] && u[1] === 'a' && prev[1] && !/[mn]$/.test(prev[1]) && next[0] && next[1]) u[1] = '';
    }
    return units.map((u) => u[0] + u[1]).join('');
  }).replace(/।/g, '.').normalize('NFC');
}

const ADMIN = 'csm.mohasin@gmail.com', FREE = 20; // ১ credit = ৩০ সেকেন্ড অডিও
const db = (env, path, init) => fetch(`${env.DB_URL.replace(/\/$/, '')}/${path}.json?auth=${env.DB_SECRET}`, init);
// ETag দিয়ে লেখা, যাতে একসাথে অনেক request-এও credit ভুল না হয়
async function change(env, uid, fn) {
  for (let i = 0; i < 5; i++) {
    const r = await db(env, `users/${uid}`, { headers: { 'X-Firebase-ETag': 'true' } });
    if (!r.ok) throw new Error('database সমস্যা');
    const next = fn(await r.json());
    const w = await db(env, `users/${uid}`, { method: 'PUT', headers: { 'if-match': r.headers.get('etag') }, body: JSON.stringify(next) });
    if (w.ok) return next;
  }
  throw new Error('আবার চেষ্টা করুন');
}
const PROMPTS = { bn: 'নিচে শুদ্ধ বাংলা বানানে কথাগুলো লেখা হলো। যেমন: আপনি কেমন আছেন? আজকের ভিডিওতে আমরা দেখব।', en: 'Clear English with correct spelling and punctuation.' };
const FIXER = 'You proofread speech-to-text captions. Preserve the spoken language and its natural style. Fix spelling mistakes and obvious speech-recognition errors using context; correct punctuation and capitalization. Keep names and numbers faithful to the audio and do not guess uncertain spellings. Never translate, paraphrase, add, remove, merge or split words. Preserve one output item for every input item in the same order and timing. Put punctuation on the relevant word. Input is a JSON array of word strings. Reply with only a JSON array of exactly the same length.';
async function polish(env, words, lang, log) {
  try {
    const language = lang === 'bn' ? 'Write in standard Bengali script.' : lang === 'hinglish' ? 'Correct Hindi speech in Devanagari; it will be transliterated to Hinglish after proofreading.' : 'Write in the spoken language.';
    const r = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', { messages: [{ role: 'system', content: `${FIXER} ${language}` }, { role: 'user', content: JSON.stringify(words.map((x) => x.w)) }], max_tokens: 2048, temperature: 0 });
    const out = Array.isArray(r.response) ? r.response : JSON.parse(r.response.match(/\[[\s\S]*\]/)[0]);
    if (!Array.isArray(out) || out.length !== words.length || out.some((word) => typeof word !== 'string')) {
      log.push('Caption polish বাদ: word-count/response format মেলেনি');
      return;
    }
    words.forEach((x, i) => { if (out[i].trim()) x.w = out[i].trim(); });
    log.push(`Caption polish সম্পন্ন · ${words.length}টি শব্দ, timing অপরিবর্তিত`);
  } catch (error) { log.push(`Caption polish ব্যর্থ, মূল transcript রাখা হয়েছে: ${error.message}`); }
}

const GB = 1024 ** 3;
const sha1 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
async function signed(env, public_id) {
  const timestamp = Math.floor(Date.now() / 1000);
  return { public_id, timestamp, api_key: env.CL_KEY, signature: await sha1(`public_id=${public_id}&timestamp=${timestamp}${env.CL_SECRET}`) };
}
const ids = (uid, job) => ({ video: `csm/${uid}/${job}`, raw: `csm/${uid}/${job}.json` });
async function destroy(env, uid, job) {
  for (const [type, id] of Object.entries(ids(uid, job)))
    await fetch(`https://api.cloudinary.com/v1_1/${env.CL_CLOUD}/${type}/destroy`, { method: 'POST', body: new URLSearchParams(await signed(env, id)) });
}
async function backup(env, uid, b) {
  const items = (await (await db(env, `backups/${uid}`)).json()) || {};
  const used = Object.entries(items).reduce((n, [k, v]) => n + (k === b.job ? 0 : v.bytes), 0);
  if (b.op === 'list') return json({ items, used: Object.values(items).reduce((n, v) => n + v.bytes, 0) });
  if (!/^[a-f0-9]{32}$/.test(b.job || '')) return json({ error: 'ভুল project' }, 400);
  const full = () => json({ error: '১GB জায়গা শেষ, পুরনো backup মুছুন' }, 400);
  if (b.op === 'sign') {
    if (used + b.bytes > GB) return full();
    const id = ids(uid, b.job);
    return json({ cloud: env.CL_CLOUD, video: await signed(env, id.video), raw: await signed(env, id.raw) });
  }
  if (b.op === 'delete') { await destroy(env, uid, b.job); await db(env, `backups/${uid}/${b.job}`, { method: 'DELETE' }); return json({ ok: true }); }
  if (b.op !== 'commit') return json({ error: 'not found' }, 404);
  // আসল সাইজ Cloudinary থেকেই নেওয়া, app-এর কথায় ভরসা নয়
  const [v, r] = await Promise.all(Object.entries(ids(uid, b.job)).map(async ([type, id]) =>
    (await fetch(`https://api.cloudinary.com/v1_1/${env.CL_CLOUD}/resources/${type}/upload/${id}`, { headers: { authorization: `Basic ${btoa(`${env.CL_KEY}:${env.CL_SECRET}`)}` } })).json()));
  if (!v.bytes || !r.bytes) return json({ error: 'Upload পাওয়া যায়নি' }, 400);
  if (used + v.bytes + r.bytes > GB) { await destroy(env, uid, b.job); return full(); }
  await db(env, `backups/${uid}/${b.job}`, { method: 'PUT', body: JSON.stringify({ name: String(b.name || '').slice(0, 80), thumb: b.thumb || '', duration: b.duration || 0, at: Date.now(), bytes: v.bytes + r.bytes, video: v.secure_url, data: r.secure_url }) });
  return json({ ok: true });
}

async function fontsApi(env, uid, admin, req) {
  const personalPath = `fonts/users/${uid}`;
  if (req.method === 'GET') {
    const [publicResponse, personalResponse] = await Promise.all([
      db(env, 'fonts/public'), db(env, personalPath),
    ]);
    if (!publicResponse.ok || !personalResponse.ok) throw new Error('Font library লোড করা যায়নি');
    const publicFonts = (await publicResponse.json()) || {};
    const personalFonts = (await personalResponse.json()) || {};
    return json({
      fonts: [
        ...Object.entries(publicFonts).map(([id, font]) => ({ id, ...font, shared: true })),
        ...Object.entries(personalFonts).map(([id, font]) => ({ id, ...font, shared: false })),
      ],
      canShare: admin,
    });
  }
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const body = await req.json();
  if (!env.CL_CLOUD || !env.CL_KEY || !env.CL_SECRET) throw new Error('Cloudinary font storage configured নেই');
  if (body.op === 'sign') {
    const id = String(body.id || '');
    const name = String(body.name || '').trim().slice(0, 60);
    const bytes = Number(body.bytes);
    if (!/^[a-f0-9]{32}$/.test(id) || !/\.(ttf|otf)$/i.test(name) || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > 10 * 1024 * 1024)
      return json({ error: 'Font file ভুল অথবা ১০MB-এর বেশি' }, 400);
    const shared = admin && body.shared === true;
    const owner = shared ? 'public' : uid;
    const public_id = `csm-fonts/${owner}/${id}`;
    return json({ id, name, shared, cloud: env.CL_CLOUD, owner, upload: await signed(env, public_id) });
  }

  const id = String(body.id || '');
  if (!/^[a-f0-9]{32}$/.test(id)) return json({ error: 'Font ID ভুল' }, 400);
  if (body.op === 'commit') {
    const shared = admin && body.shared === true;
    const owner = shared ? 'public' : uid;
    const public_id = `csm-fonts/${owner}/${id}`;
    const response = await fetch(`https://api.cloudinary.com/v1_1/${env.CL_CLOUD}/resources/raw/upload/${public_id}`, {
      headers: { authorization: `Basic ${btoa(`${env.CL_KEY}:${env.CL_SECRET}`)}` },
    });
    const asset = await response.json();
    if (!response.ok || !asset.bytes || asset.bytes > 10 * 1024 * 1024 || !asset.secure_url)
      return json({ error: 'Cloudinary-তে font upload পাওয়া যায়নি' }, 400);
    const name = String(body.name || asset.original_filename || '').trim().slice(0, 60);
    if (!/\.(ttf|otf)$/i.test(name)) return json({ error: 'শুধু .ttf / .otf font গ্রহণ করা হয়' }, 400);
    const font = {
      name, family: `CsmUploaded${id}`, url: asset.secure_url, bytes: asset.bytes,
      shared, owner: uid, at: Date.now(),
    };
    const saved = await db(env, `fonts/${owner === 'public' ? 'public' : `users/${uid}`}/${id}`, {
      method: 'PUT', body: JSON.stringify(font),
    });
    if (!saved.ok) throw new Error('Font library-তে font save করা যায়নি');
    return json({ ok: true, font: { id, ...font } });
  }
  if (body.op === 'delete') {
    const [publicResponse, personalResponse] = await Promise.all([
      db(env, `fonts/public/${id}`), db(env, `${personalPath}/${id}`),
    ]);
    if (!publicResponse.ok || !personalResponse.ok) throw new Error('Font access যাচাই করা যায়নি');
    const publicFont = await publicResponse.json();
    const personalFont = await personalResponse.json();
    const font = publicFont && admin ? publicFont : personalFont;
    if (!font) return json({ error: 'Font পাওয়া যায়নি বা অনুমতি নেই' }, 404);
    const owner = publicFont && admin ? 'public' : uid;
    const public_id = `csm-fonts/${owner}/${id}`;
    const removed = await fetch(`https://api.cloudinary.com/v1_1/${env.CL_CLOUD}/raw/destroy`, {
      method: 'POST', body: new URLSearchParams(await signed(env, public_id)),
    });
    const result = await removed.json();
    if (!removed.ok || (result.result !== 'ok' && result.result !== 'not found')) throw new Error('Cloudinary font delete ব্যর্থ');
    const deleted = await db(env, `fonts/${owner === 'public' ? 'public' : `users/${uid}`}/${id}`, { method: 'DELETE' });
    if (!deleted.ok) throw new Error('Font library থেকে font delete করা যায়নি');
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

const TEMPLATE_CATEGORIES = new Set(['music', 'long-music', 'short', 'status']);
const TEMPLATE_STYLES = new Set(['capcut', 'hormozi', 'beast', 'boxpop', 'oneword', 'cinema', 'elegant', 'clean', 'lower', 'gold', 'chrome', 'fire', 'sunset', 'ocean', 'candy', 'holo', 'glass', 'neon', 'cyber', 'comic', 'paper', 'brush', 'script']);
const TEMPLATE_FONTS = new Set(['auto', 'CsmHind', 'CsmBaloo', 'CsmSerif', 'CsmAnek', 'CsmAtma', 'CsmGalada', 'CsmTiro']);
const TEMPLATE_RATIOS = new Set(['original', '9:16', '1:1', '4:5', '16:9']);
const TEMPLATE_ANIMS = new Set(['auto', 'pop', 'bounce', 'slide', 'fade', 'karaoke', 'typewriter', 'none']);
const TEMPLATE_TRANSITIONS = new Set(['none', 'black', 'white', 'zoom']);
const templateId = (id) => /^[a-f0-9]{32}$/.test(id || '');
const templateColor = (value) => typeof value === 'string' && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value);
function boundedNumber(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}
function cleanTemplateText(value, max) {
  return String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}
function templateRecord(body) {
  const value = body.template;
  if (!value || !TEMPLATE_CATEGORIES.has(value.category)) return null;
  const style = value.style || {}, edit = value.edit || {};
  if (!TEMPLATE_STYLES.has(style.template) || !TEMPLATE_FONTS.has(style.font) && !/^CsmUploaded[a-f0-9]{32}$/.test(style.font || '') || !TEMPLATE_ANIMS.has(style.anim))
    return null;
  const color = (key) => style[key] === '' || style[key] == null ? '' : templateColor(style[key]) ? style[key] : null;
  const colors = Object.fromEntries(['color', 'highlight', 'strokeColor', 'shadowColor'].map((key) => [key, color(key)]));
  if (Object.values(colors).some((item) => item === null)) return null;
  const result = {
    name: cleanTemplateText(value.name, 32),
    description: cleanTemplateText(value.description, 100),
    category: value.category,
    style: {
      template: style.template, font: style.font, anim: style.anim,
      color: colors.color, highlight: colors.highlight,
      size: boundedNumber(style.size, 4, 16, 8), x: boundedNumber(style.x, 0.05, 0.95, 0.5),
      y: boundedNumber(style.y, 0.05, 0.95, 0.76), per: Math.round(boundedNumber(style.per, 1, 8, 3)),
      letter: boundedNumber(style.letter, 0, 0.8, 0), word: boundedNumber(style.word, 0, 1.2, 0.3),
      lineGap: boundedNumber(style.lineGap, 0.9, 2.5, 1.45),
      stroke: style.stroke == null ? null : boundedNumber(style.stroke, 0, 0.4, 0),
      strokeColor: colors.strokeColor, shadow: style.shadow == null ? null : boundedNumber(style.shadow, 0, 0.8, 0),
      shadowColor: colors.shadowColor,
    },
    edit: {
      ratio: TEMPLATE_RATIOS.has(edit.ratio) ? edit.ratio : 'original',
      intro: TEMPLATE_TRANSITIONS.has(edit.intro) ? edit.intro : 'none',
      outro: TEMPLATE_TRANSITIONS.has(edit.outro) && edit.outro !== 'zoom' ? edit.outro : 'none',
    },
  };
  if (!result.name) return null;
  return result;
}
async function readObject(env, path) {
  const response = await db(env, path);
  if (!response.ok) throw new Error('Template library পড়া যায়নি');
  return (await response.json()) || {};
}
async function readValue(env, path) {
  const response = await db(env, path);
  if (!response.ok) throw new Error('Template library পড়া যায়নি');
  return response.json();
}
async function templateRateLimit(binding, uid, message) {
  if (!binding?.limit) throw new Error('Community template rate limit configured নেই');
  if (!(await binding.limit({ key: uid })).success) return json({ error: message }, 429);
  return null;
}
async function templatesApi(env, uid, req) {
  if (req.method === 'GET') {
    const [mine, community] = await Promise.all([
      readObject(env, `templates/users/${uid}`), readObject(env, 'templates/public'),
    ]);
    return json({
      mine: Object.entries(mine).map(([id, value]) => ({ id, ...value })),
      community: Object.entries(community).map(([id, value]) => {
        const template = { ...value };
        delete template.owner;
        return { id, ...template };
      })
        .filter((item) => !item.hidden)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 100),
    });
  }
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const rawBody = await req.text();
  if (rawBody.length > 20000) return json({ error: 'Template request খুব বড়' }, 413);
  const body = JSON.parse(rawBody);
  const id = String(body.id || '');
  if (body.op === 'report') {
    if (!templateId(id)) return json({ error: 'Template ID ভুল' }, 400);
    const limited = await templateRateLimit(env.TEMPLATE_REPORT_LIMIT, uid, 'অনেকগুলো report হয়েছে; পরে চেষ্টা করুন');
    if (limited) return limited;
    const [community, reports] = await Promise.all([
      readValue(env, `templates/public/${id}`), readObject(env, `templates/reports/${id}`),
    ]);
    if (!community || community.owner === uid) return json({ error: 'Report করার মতো public template নেই' }, 404);
    if (reports[uid]) return json({ error: 'এই template আগেই report করেছেন' }, 409);
    const saved = await db(env, `templates/reports/${id}/${uid}`, { method: 'PUT', body: JSON.stringify(Date.now()) });
    if (!saved.ok) throw new Error('Report save করা যায়নি');
    const updatedReports = await readObject(env, `templates/reports/${id}`);
    const count = Object.keys(updatedReports).length;
    if (count >= 5) {
      const results = await Promise.all([
        db(env, `templates/public/${id}`, { method: 'DELETE' }),
        db(env, `templates/users/${community.owner}/${id}`, { method: 'PATCH', body: JSON.stringify({ hidden: true, reports: count }) }),
      ]);
      if (results.some((response) => !response.ok)) throw new Error('Reported template hide করা যায়নি');
    }
    return json({ ok: true, hidden: count >= 5 });
  }
  if (!['save', 'delete'].includes(body.op) || !templateId(id)) return json({ error: 'Template request ভুল' }, 400);
  const userPath = `templates/users/${uid}`;
  const mine = await readObject(env, userPath);
  const community = await readObject(env, 'templates/public');
  const existing = mine[id];
  if (community[id] && community[id].owner !== uid) return json({ error: 'এই template ID অন্য user-এর' }, 409);
  if (body.op === 'delete') {
    if (!existing) return json({ error: 'Template পাওয়া যায়নি' }, 404);
    const [publicResponse, personalResponse] = await Promise.all([
      db(env, `templates/public/${id}`, { method: 'DELETE' }),
      db(env, `${userPath}/${id}`, { method: 'DELETE' }),
    ]);
    if (!publicResponse.ok || !personalResponse.ok) throw new Error('Template delete করা যায়নি');
    return json({ ok: true });
  }
  if (!existing && Object.keys(mine).length >= 24) return json({ error: 'নিজের template-এর সর্বোচ্চ limit ২৪টি' }, 429);
  const record = templateRecord(body);
  if (!record) return json({ error: 'Template settings ভুল' }, 400);
  const publish = body.publish === true;
  const font = record.style.font.match(/^CsmUploaded([a-f0-9]{32})$/);
  if (font) {
    const fontId = font[1];
    const [shared, personal] = await Promise.all([
      readValue(env, `fonts/public/${fontId}`), readValue(env, `fonts/users/${uid}/${fontId}`),
    ]);
    if (!shared && !personal) return json({ error: 'এই template-এর custom font আর পাওয়া যাচ্ছে না' }, 400);
    if (publish && !shared) return json({ error: 'Public template-এ নিজের private font ব্যবহার করা যাবে না' }, 400);
  }
  let limited;
  if (publish) {
    limited = await templateRateLimit(env.TEMPLATE_PUBLISH_LIMIT, uid, 'প্রতি মিনিটে ৩টির বেশি template publish করা যাবে না');
    if (limited) return limited;
  }
  if (publish && !community[id] && Object.keys(community).length >= 500) return json({ error: 'Community template gallery এখন পূর্ণ' }, 429);
  const now = Date.now();
  const saved = {
    ...record, owner: uid, createdAt: existing?.createdAt || now, updatedAt: now,
    published: publish, hidden: false,
  };
  if (publish && existing?.hidden) {
    const cleared = await db(env, `templates/reports/${id}`, { method: 'DELETE' });
    if (!cleared.ok) throw new Error('পুরোনো report reset করা যায়নি');
  }
  const response = await db(env, `${userPath}/${id}`, { method: 'PUT', body: JSON.stringify(saved) });
  if (!response.ok) throw new Error('Template cloud-এ save করা যায়নি');
  const publicResponse = publish
    ? await db(env, `templates/public/${id}`, { method: 'PUT', body: JSON.stringify(saved) })
    : await db(env, `templates/public/${id}`, { method: 'DELETE' });
  if (!publicResponse.ok) throw new Error('Community template update করা যায়নি');
  return json({ ok: true, template: { id, ...saved } });
}

// Gemini: আলাদা speech model দিয়ে শব্দ ও সময়, তারপর অডিও শুনে বানান ঠিক করা
// একাধিক API key (নতুন লাইনে আলাদা) রাখা যায়; একটা key fail (rate limit/quota) করলে পরেরটা try হয়
async function gemini(env, model, input, generation_config, server) {
  const keys = (env.GEMINI_KEYS || env.GEMINI_KEY || '').split('\n').map((s) => s.trim()).filter(Boolean);
  if (!keys.length) throw new Error('GEMINI_KEYS server-এ নেই');
  if (server != null && (!Number.isInteger(server) || server < 1 || server > keys.length)) throw new Error(`Gemini Server ${server} configured নেই`);
  let lastErr;
  const selected = server == null ? keys : [keys[server - 1]];
  for (const key of selected) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST', signal: AbortSignal.timeout(25000), headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({ model: `models/${model}`, input, generation_config, store: false }),
      });
      if (!r.ok) {
        const msg = `Gemini ${r.status}: ${(await r.text()).slice(0, 200)}`;
        if (r.status === 429 || r.status === 403 || r.status >= 500) { lastErr = new Error(msg); continue; } // এই key-তে সমস্যা, পরের key try করা হবে
        throw new Error(msg); // অন্য ধরনের error হলে সাথে সাথে থামা (key বদলে লাভ নেই)
      }
      const content = ((await r.json()).steps || []).filter((s) => s.type === 'model_output').flatMap((s) => s.content || []);
      return { text: content.map((c) => c.text || '').join(''), words: content.flatMap((c) => c.annotations || []).filter((a) => a.type === 'word_info') };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}
const CODES = { bn: ['bn-BD'], en: ['en-US'], hinglish: ['hi-IN'] };
const EDITOR = 'You are a careful caption proofreader. Listen to the audio and correct spelling, obvious recognition mistakes, punctuation and capitalization. Use natural standard Bangla Academy spelling for Bangla. Preserve the spoken language, names, numbers and meaning; never translate, paraphrase or invent speech. Keep exactly the same number of items in the same order, one word per item, adding punctuation to the appropriate word. Reply with only a JSON array of strings.';
async function hear(env, audio, lang, log, server) {
  const clip = { type: 'audio', data: audio, mime_type: 'audio/m4a' };
  log.push(`Gemini Server ${server}: transcription শুরু`);
  const t = await gemini(env, 'gemini-transcribe-1', [clip], { transcription_config: { language_codes: CODES[lang] || [], mode: { type: 'verbatim', timestamp_granularities: ['word'] } } }, server);
  const words = t.words.map((w) => ({ w: w.text.trim(), s: parseFloat(w.start_offset) || 0, e: parseFloat(w.end_offset) || 0 })).filter((w) => w.w);
  if (!words.length) return words;
  try {
    log.push(`Gemini Server ${server}: বানান ঠিক করা শুরু`);
    const fix = await gemini(env, 'gemini-3.8-flash', [{ type: 'text', text: `${EDITOR}\nDraft: ${JSON.stringify(words.map((w) => w.w))}` }, clip], undefined, server);
    const out = JSON.parse(fix.text.match(/\[[\s\S]*\]/)[0]);
    if (out.length === words.length) words.forEach((x, i) => { if (typeof out[i] === 'string' && out[i].trim()) x.w = out[i].trim(); });
  } catch (e) { log.push(`Gemini বানান ধাপ ব্যর্থ: ${e.message}`); }
  return words;
}

const DESIGNER = 'You are an expert motion designer. Turn the request (often Bangla or Banglish) into one caption/animation design JSON that follows the GUIDE exactly, using only listed properties. Reply with JSON only, no markdown, no comments. Rules: prefer mode "auto" for styling captions (never list the spoken words yourself); use "timeline" only for titles, intros or specific text at specific times. Keep it compact (under 120 lines). Keep text readable and inside the frame (x 0.5, y between 0.15 and 0.85). Use rich motion: keyframes with easing, animators, gradients, shapes when they fit the request. If CURRENT is given, change only what was asked and return the full design.';
async function design(env, uid, admin, req) {
  if (env.DESIGN_LIMIT && !(await env.DESIGN_LIMIT.limit({ key: uid })).success) return json({ error: 'অনেক দ্রুত request, ১ মিনিট পরে দিন' }, 429);
  const b = await req.json().catch(() => ({}));
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const prompt = str(b.prompt, 2000).trim();
  if (!prompt) return json({ error: 'কী design চান লিখুন' }, 400);
  if (!admin) {
    let ok = false;
    await change(env, uid, (x) => { ok = x.credits > 0; return ok ? { ...x, credits: x.credits - 1 } : x; });
    if (!ok) return json({ error: 'Credit শেষ। Admin-এর সাথে যোগাযোগ করুন' }, 429);
  }
  const content = [
    `GUIDE:\n${str(b.guide, 8000)}`,
    `VIDEO: ${Number(b.duration) || 0} ms; caption words [text,startMs,endMs]: ${str(JSON.stringify(b.words || []), 6000)}`,
    Array.isArray(b.tracks) && b.tracks.length ? `TRACKED POINTS available for "track": ${str(b.tracks.join(', '), 200)}` : '',
    b.current ? `CURRENT:\n${str(b.current, 12000)}` : '',
    b.error ? `Your previous answer was rejected: ${str(b.error, 300)}. Fix it.` : '',
    `REQUEST: ${prompt}`,
  ].filter(Boolean).join('\n\n');
  try {
    const r = await env.AI.run(env.DESIGN_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast', { messages: [{ role: 'system', content: DESIGNER }, { role: 'user', content }], max_tokens: 4096, temperature: 0.4 });
    const out = typeof r.response === 'object' && r.response ? JSON.stringify(r.response) : String(r.response ?? r.choices?.[0]?.message?.content ?? '');
    const found = out.match(/\{[\s\S]*\}/)?.[0];
    if (!found) throw new Error('AI কোনো JSON দেয়নি, আবার চেষ্টা করুন');
    return json({ json: found });
  } catch (e) {
    if (!admin) await change(env, uid, (x) => ({ ...x, credits: x.credits + 1 }));
    throw e;
  }
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const user = await signedIn(req, env.FIREBASE_PROJECT_ID);
    if (!user) return json({ error: 'আবার sign in করুন' }, 401);
    const u = new URL(req.url);
    try {
      const uid = user.sub, admin = user.email === ADMIN && user.email_verified === true;
      if (u.pathname === '/api/admin' && req.method === 'POST') {
        if (!admin) return json({ error: 'অনুমতি নেই' }, 403);
        const b = await req.json();
        if (b.op === 'mark-read' && /^[\w-]+$/.test(b.uid || '')) {
          await change(env, b.uid, (x) => ({ ...x, newUser: false }));
        } else if (b.op !== 'notifications' && /^[\w-]+$/.test(b.uid || '')) {
          await change(env, b.uid, (x) => ({ ...x, credits: Math.max(0, (x?.credits || 0) + (Math.trunc(b.add) || 0)), disabled: b.disabled ?? x?.disabled ?? false }));
        }
        const users = (await (await db(env, 'users')).json()) || {};
        const notifications = Object.entries(users).filter(([, u]) => u.newUser).map(([id, u]) => ({ id, email: u.email, at: u.createdAt || 0 }));
        return json({ users, notifications });
      }
      const me = await change(env, uid, (x) => {
        return x || { email: user.email, credits: FREE, disabled: false, newUser: user.email !== ADMIN, createdAt: Date.now() };
      });
      if (me.disabled && !admin) return json({ error: 'আপনার account বন্ধ আছে' }, 403);
      if (u.pathname === '/api/account' && req.method === 'GET') return json({ email: me.email, credits: me.credits, disabled: !!me.disabled, admin });
      if (u.pathname === '/api/fonts') return await fontsApi(env, uid, admin, req);
      if (u.pathname === '/api/design' && req.method === 'POST') return await design(env, uid, admin, req);
      if (u.pathname === '/api/templates') return await templatesApi(env, uid, req);
      if (u.pathname === '/api/backup' && req.method === 'POST') return await backup(env, uid, await req.json());
      if (u.pathname === '/api/unlock' && req.method === 'POST') {
        // বারবার আন্দাজ ঠেকাতে: প্রতি account মিনিটে ৫ বার
        if (!(await env.PIN_LIMIT.limit({ key: uid })).success) return json({ error: 'অনেকবার চেষ্টা, ১ মিনিট পরে দিন' }, 429);
        const { pin } = await req.json();
        return env.WM_PIN && pin === env.WM_PIN ? json({ ok: true }) : json({ error: 'PIN ভুল' }, 403);
      }
      if (u.pathname !== '/api/transcribe' || req.method !== 'POST') return json({ error: 'not found' }, 404);

      const lang = req.headers.get('x-lang') || 'auto';
      const engine = req.headers.get('x-engine') || 'auto';
      const serverHeader = req.headers.get('x-server');
      const server = serverHeader == null ? null : Number(serverHeader);
      if (!['auto', 'gemini', 'worker'].includes(engine)) return json({ error: 'Caption engine ভুল' }, 400);
      if (serverHeader != null && (!/^[1-9]\d*$/.test(serverHeader) || !Number.isSafeInteger(server))) return json({ error: 'Server নম্বর ভুল' }, 400);
      if (engine === 'gemini') {
        const keyCount = (env.GEMINI_KEYS || env.GEMINI_KEY || '').split('\n').map((s) => s.trim()).filter(Boolean).length;
        if (server == null || server > keyCount) return json({ error: `Gemini Server ${server || ''} configured নেই` }, 400);
      }
      if (engine === 'worker' && server == null) return json({ error: 'Worker server বাছাই করা হয়নি' }, 400);
      const buf = await req.arrayBuffer();
      if (!buf.byteLength) return json({ error: 'অডিও খালি' }, 400);
      if (buf.byteLength > 20 * 1024 * 1024) return json({ error: 'এই অংশটা বড়, আবার চেষ্টা করুন' }, 400);

      if (!admin) {
        let ok = false;
        await change(env, uid, (x) => { ok = x.credits > 0; return ok ? { ...x, credits: x.credits - 1 } : x; });
        if (!ok) return json({ error: 'Credit শেষ। Admin-এর সাথে যোগাযোগ করুন' }, 429);
      }
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      // vad_filter গানের কথা বাদ দিয়ে দেয়, তাই বন্ধ
      const body = { audio: btoa(bin), vad_filter: false, condition_on_previous_text: false };
      if (lang === 'bn' || lang === 'en') body.language = lang;

      if (lang === 'hinglish') body.language = 'hi';

      const log = [];
      if (engine !== 'worker') {
        try {
          if (!env.GEMINI_KEYS && !env.GEMINI_KEY) throw new Error('GEMINI_KEYS server-এ নেই');
          const found = await hear(env, body.audio, lang, log, server);
          if (!found.length) throw new Error('Gemini কোনো শব্দ দেয়নি');
          if (lang === 'hinglish') for (const x of found) x.w = roman(x.w);
          log.push(`Gemini Server ${server || 1}: ${found.length}টি শব্দ তৈরি`);
          return json({ words: found, engine: 'Gemini', server: server || 1, log });
        } catch (e) {
          log.push(`Gemini Server ${server || 1} ব্যর্থ: ${e.message}`);
          if (engine === 'gemini') return json({ error: e.message, log }, 502);
        }
      }
      log.push(`Worker AI transcription শুরু${server ? ` · Server ${server}` : ''}`);
      const limit = (promise, seconds) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Worker AI ${seconds}s-এ উত্তর দেয়নি`)), seconds * 1000);
        Promise.resolve(promise).then(
          (value) => { clearTimeout(timer); resolve(value); },
          (error) => { clearTimeout(timer); reject(error); },
        );
      });

      const r = await limit(env.AI.run('@cf/openai/whisper-large-v3-turbo', body), 40);

      const words = [];
      for (const s of r.segments || []) {
        const ws = s.words;
        if (ws && ws.length) {
          for (const w of ws) {
            const t = String(w.word || '').trim();
            if (t) words.push({ w: t, s: +Number(w.start).toFixed(2), e: +Number(w.end).toFixed(2) });
          }
        } else {
          const t = String(s.text || '').trim().split(/\s+/).filter(Boolean);
          const step = (s.end - s.start) / (t.length || 1);
          t.forEach((w, i) => words.push({ w, s: +(s.start + i * step).toFixed(2), e: +(s.start + (i + 1) * step).toFixed(2) }));
        }
      }
      if (words.length) await limit(polish(env, words, lang, log), 15).catch((e) => log.push(`Caption polish timeout: ${e.message}`));
      if (lang === 'hinglish') for (const x of words) x.w = roman(x.w);
      log.push(`Worker AI সম্পন্ন · ${words.length}টি শব্দ`);
      return json({ words, engine: 'Worker AI', server, log });
    } catch (e) {
      return json({ error: e.message || 'AI ব্যর্থ হয়েছে' }, 500);
    }
  },
};
