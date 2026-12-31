const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const store = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const newId = () => crypto.randomUUID().replace(/-/g, '');
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const Cap = window.Capacitor;
const Media = Cap?.Plugins?.CsmMedia;
let PPS = 60; // timeline: প্রতি সেকেন্ডে কত px

const ICONS = {
  back: 'M15 5l-7 7 7 7', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19 12l2-1-2-4-2 1-2-1-.5-2h-5L9 7 7 8 5 7l-2 4 2 1v1l-2 1 2 4 2-1 2 1 .5 2h5l.5-2 2-1 2 1 2-4-2-1z',
  title: 'M4 5h16v14H4zM8 9h8M12 9v7', sticker: 'M12 3a9 9 0 109 9l-9-9zM12 3v6a3 3 0 003 3h6', music: 'M9 18V5l11-2v13M9 18a3 3 0 11-3-3 3 3 0 013 3zM20 16a3 3 0 11-3-3 3 3 0 013 3z',
  mic: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v4', adjust: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4', trans: 'M4 5h7v14H4zM20 5l-7 7 7 7z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', close: 'M6 6l12 12M18 6L6 18',
  sound: 'M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6', mute: 'M4 9v6h4l5 4V5L8 9zM16 9l6 6M22 9l-6 6',
  ai: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 16v5M16.5 18.5h5', text: 'M5 6h14M12 6v13M9 19h6', style: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  font: 'M4 19L10 5l6 14M6 15h8M18 11v8M15 15h6', trim: 'M6 6a2 2 0 100 .1M6 18a2 2 0 100 .1M8 8l12 9M8 16L20 7', speed: 'M4 18a9 9 0 1116 0M12 15l4-5',
  crop: 'M7 2v15h15M2 7h15v15', filter: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18M12 8h8M12 13h9', logo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
};
const icon = (n) => `<svg class="i" viewBox="0 0 24 24"><path d="${ICONS[n]}"/></svg>`;

const DEFAULT_STYLE = { template: 'hormozi', font: 'auto', color: '', highlight: '', anim: 'auto', size: 8, x: 0.5, y: 0.76, per: 3, letter: 0, word: 0.3, lineGap: 1.45, stroke: null, strokeColor: '', shadow: null, shadowColor: '' };
const newEdit = (end) => ({ start: 0, end, speed: 1, volume: 1, ratio: 'original', filter: 'none', enhance: null, enhanceAmount: 80, adjust: {}, intro: 'none', outro: 'none' });
let P = null; // চলমান project
let style = { ...DEFAULT_STYLE };
try { Object.assign(style, JSON.parse(store.get('style2') || '{}')); } catch {}
if (style.font === 'CsmCustom') style.font = 'auto';

/* ---------- navigation ---------- */
const SCREENS = ['lock', 'home', 'settings', 'picker', 'editor', 'done'];
let screen = 'lock';
function show(name, push = true) {
  if (push && name !== screen) history.pushState({ name }, '');
  screen = name;
  SCREENS.forEach((s) => ($(s).hidden = s !== name));
  if (name !== 'editor') { $('vid').pause(); $('music').pause(); P?.voices.forEach((v) => v.audio.pause()); if (typeof stopRecording === 'function') stopRecording(); }
  if (name === 'editor') fit();
}
window.onpopstate = (e) => {
  if (screen === 'lock') return;
  if (!$('saveTemplateDialog').hidden) { $('saveTemplateDialog').hidden = true; history.pushState({ name: screen }, ''); return; }
  if (!$('templateSetup').hidden) { $('templateSetup').hidden = true; history.pushState({ name: screen }, ''); return; }
  if (!$('exportSetup').hidden) { $('exportSetup').hidden = true; history.pushState({ name: screen }, ''); return; }
  if (!$('captionSetup').hidden) { closeCaptionSetup(); history.pushState({ name: screen }, ''); return; }
  if (screen === 'editor' && !$('panel').hidden) { closePanel(); history.pushState({ name: screen }, ''); return; }
  show(e.state?.name && e.state.name !== 'lock' ? e.state.name : 'home', false);
};
document.querySelectorAll('[data-back]').forEach((b) => { b.innerHTML = icon('back'); b.onclick = () => history.back(); });
document.querySelectorAll('.eye').forEach((b) => { b.innerHTML = icon('eye'); b.onclick = () => ($(b.dataset.for).type = $(b.dataset.for).type === 'password' ? 'text' : 'password'); });
$('openSettings').innerHTML = icon('gear');
$('closePanel').innerHTML = icon('close');
$('undo').onclick = () => travel(() => undo, () => redos);
$('redo').onclick = () => travel(() => redos, () => undo);
$('watermarkRemove').onclick = () => askPin();
let toastTimer;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => ($('toast').hidden = true), 3500); }

/* ---------- Google sign in (Firebase) ---------- */
const GoogleAuth = window.Capacitor?.registerPlugin?.('GoogleAuth') || window.Capacitor?.Plugins?.GoogleAuth;
const apiUrls = () => (window.API_URLS || window.API_URL || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
function apiBase() {
  const base = apiUrls()[0];
  if (!base) throw new Error('Server ঠিকানা পাওয়া যায়নি। App setup আবার চালান।');
  return base;
}
async function apiFetch(path, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set('authorization', `Bearer ${await token()}`);
  const response = await fetch(`${apiBase()}${path}`, { ...init, headers });
  const data = await response.json().catch(() => ({ error: `Server থেকে উত্তর পড়া যায়নি (${response.status})` }));
  if (!response.ok || data.error) throw new Error(data.error || `Server error ${response.status}`);
  return data;
}
let session = null;
try { session = JSON.parse(store.get('session') || 'null'); } catch {}
function setSession(s) { session = s; store.set('session', s ? JSON.stringify(s) : ''); $('account').textContent = s?.email || ''; }
let fontLibrary = [];
async function loadFontLibrary() {
  const { fonts } = await apiFetch('/api/fonts');
  fontLibrary = fonts.sort((a, b) => Number(b.shared) - Number(a.shared) || a.name.localeCompare(b.name));
  for (const font of fontLibrary) {
    if (document.fonts.check(`16px "${font.family}"`)) continue;
    const response = await fetch(font.url);
    if (!response.ok) throw new Error(`${font.name} font download হয়নি`);
    const face = new FontFace(font.family, await response.arrayBuffer());
    document.fonts.add(await face.load());
  }
  renderSettingsFonts();
}
function renderSettingsFonts() {
  const target = $('settingsFonts');
  target.replaceChildren(...fontLibrary.map((font) => {
    const children = [
      el('span', { className: 'font-sample', textContent: 'বাংলা Aa', style: `font-family:"${font.family}"` }),
      el('span', { className: 'font-entry-name' }, el('b', { textContent: font.name }), el('small', { textContent: font.shared ? 'Admin library' : 'My library' })),
    ];
    if (!font.shared || session?.email === 'csm.mohasin@gmail.com') children.push(el('button', {
      className: 'mini', textContent: '×', title: 'Remove font', onclick: async () => {
        try { await apiFetch('/api/fonts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: 'delete', id: font.id }) }); await loadFontLibrary(); }
        catch (error) { toast(`❌ ${error.message}`); }
      },
    }));
    return el('div', { className: 'font-list-item' }, ...children);
  }));
  if (session?.email === 'csm.mohasin@gmail.com') {
    target.prepend(el('button', { className: 'ghost', textContent: '+ Upload shared admin font', onclick: () => { $('fontInput').dataset.shared = 'true'; $('fontInput').click(); } }));
  }
}
async function refreshProfile() {
  const account = await apiFetch('/api/account');
  $('homeCredits').textContent = account.admin ? 'Admin · Unlimited' : `${account.credits} credits`;
  await loadFontLibrary();
}

async function firebase(url, type, body) {
  const r = await fetch(`${url}?key=${window.FIREBASE_KEY}`, { method: 'POST', headers: { 'content-type': type }, body });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error?.message || `Error ${r.status}`), { status: r.status });
  return data;
}
async function token() {
  if (!session) throw new Error('আগে sign in করুন');
  if (Date.now() < session.exp) return session.token;
  try {
    const d = await firebase('https://securetoken.googleapis.com/v1/token', 'application/x-www-form-urlencoded',
      new URLSearchParams({ grant_type: 'refresh_token', refresh_token: session.refresh }).toString());
    setSession({ ...session, token: d.id_token, refresh: d.refresh_token, exp: Date.now() + (d.expires_in - 60) * 1000 });
  } catch (e) {
    if (e.status === 400) { signOut(); throw new Error('আবার sign in করুন'); }
    throw e;
  }
  return session.token;
}
async function transcribeChunk(blob, lang, choice) {
  const urls = apiUrls();
  if (!urls.length) throw new Error('Server ঠিকানা পাওয়া যায়নি');
  const base = choice.engine === 'worker' ? urls[choice.server - 1] : urls[(choice.server - 1) % urls.length];
  if (!base) throw new Error(`${choice.engine === 'worker' ? 'Worker' : 'Gemini'} Server ${choice.server} পাওয়া যায়নি`);
  dlog(`${choice.engine === 'gemini' ? `Gemini Server ${choice.server}` : `Worker Server ${choice.server}`} এ পাঠানো হচ্ছে`);
  let r;
  try {
    r = await fetch(`${base}/api/transcribe`, {
      method: 'POST', signal: AbortSignal.timeout(130000),
      headers: {
        authorization: `Bearer ${await token()}`, 'x-lang': lang, 'x-engine': choice.engine,
        'x-server': String(choice.server), 'content-type': 'application/octet-stream',
      },
      body: blob,
    });
  } catch (e) {
    const message = e.name === 'TimeoutError' ? '১৩০ সেকেন্ডে server থেকে উত্তর আসেনি' : 'Server-এ পৌঁছানো যায়নি: ' + e.message;
    dlog(`${choice.engine} Server ${choice.server} ব্যর্থ: ${message}`);
    throw new Error(message);
  }
  const data = await r.json().catch(() => ({ error: `Error ${r.status}` }));
  dlog(`${choice.engine} Server ${choice.server}: HTTP ${r.status}, engine ${data.engine || '-'}, শব্দ ${data.words?.length ?? 0}`);
  (data.log || []).forEach(dlog);
  if (data.error) {
    dlog(`Server ${choice.server} error: ${data.error}`);
    throw new Error(data.error);
  }
  return data;
}

/* ---------- lock ও settings ---------- */
function signOut() { setSession(null); show('lock'); }
$('unlock').onclick = async () => {
  $('unlock').disabled = true; $('lockMsg').textContent = '';
  try {
    const { idToken } = await GoogleAuth.signIn({ clientId: window.GOOGLE_CLIENT_ID });
    const d = await firebase('https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp', 'application/json',
      JSON.stringify({ postBody: `id_token=${idToken}&providerId=google.com`, requestUri: 'http://localhost', returnSecureToken: true }));
    setSession({ email: d.email, token: d.idToken, refresh: d.refreshToken, exp: Date.now() + (d.expiresIn - 60) * 1000 });
    show('home');
    await refreshProfile();
  } catch (e) {
    if (session) toast(`❌ ${e.message}`);
    else $('lockMsg').textContent = e.message === 'Failed to fetch' ? 'ইন্টারনেট দেখুন' : e.message;
  }
  $('unlock').disabled = false;
};
$('openSettings').onclick = () => show('settings');
$('logout').onclick = signOut;

/* ---------- নিজস্ব picker ---------- */
let pickType = 'video', offset = 0, onPick = null, pickRun = 0, pickerItems = [];
function openPicker(type, done) {
  pickType = type; onPick = done; offset = 0; pickRun++;
  $('pickTitle').textContent = type === 'video' ? 'ভিডিও বাছুন' : 'ছবি বাছুন';
  pickerItems = [];
  $('grid').replaceChildren();
  $('pickerTools').hidden = type !== 'video';
  $('mediaSearch').value = '';
  $('mediaSort').value = 'recent';
  show('picker'); loadMore();
}
function renderPicker() {
  const query = $('mediaSearch').value.trim().toLocaleLowerCase();
  const sort = $('mediaSort').value;
  const items = pickerItems.filter((it) => !query || (it.name || '').toLocaleLowerCase().includes(query));
  items.sort((a, b) => sort === 'oldest' ? (a.dateAdded || 0) - (b.dateAdded || 0)
    : sort === 'largest' ? (b.size || 0) - (a.size || 0)
      : sort === 'smallest' ? (a.size || 0) - (b.size || 0)
        : (b.dateAdded || 0) - (a.dateAdded || 0));
  $('grid').replaceChildren(...items.map((it) => {
    const b = el('button', { className: 'item', 'aria-label': it.name || 'Media file' },
      el('img', { src: it.thumb || 'icon.png', alt: '', onerror: (e) => { e.target.onerror = null; e.target.src = 'icon.png'; } }));
    if (pickType === 'video') b.append(el('span', { textContent: clock(it.duration) }));
    b.append(el('small', { textContent: it.name || '' }));
    b.onclick = () => onPick(it);
    return b;
  }));
  $('pickMsg').textContent = items.length ? '' : query ? 'এই নামে কোনো media নেই' : offset ? '' : 'কিছু পাওয়া যায়নি';
}
for (const id of ['mediaSearch', 'mediaSort']) $(id).addEventListener(id === 'mediaSearch' ? 'input' : 'change', renderPicker);
async function loadMore() {
  const run = pickRun;
  $('pickMsg').textContent = 'লোড হচ্ছে…'; $('more').hidden = true;
  try {
    if (!Media) throw new Error('এটা শুধু APK-তে কাজ করে');
    const { items, more } = await Media.list({ type: pickType, offset, limit: 30 });
    if (run !== pickRun) return;
    offset += items.length;
    pickerItems.push(...items);
    $('more').hidden = !more;
    renderPicker();
  } catch (e) {
    $('pickMsg').textContent = e.message === 'permission' ? 'ফোনের Settings > Apps > CSM Caption > Permissions থেকে Photos and videos অনুমতি দিন' : e.message;
  }
}
$('more').onclick = loadMore;
$('newProject').onclick = () => openPicker('video', startProject);

let pendingMedia = null, activeTemplateCategory = '', savedTemplates = { mine: [], community: [] };
async function startProject(it) {
  if (it.size > 100e6) return toast('ফাইল ১০০MB-এর বেশি');
  if (it.duration > 900) return toast('ভিডিও ১৫ মিনিটের বেশি');
  pendingMedia = it;
  $('templateSetup').hidden = false;
  $('templateMessage').textContent = '';
  $('templateTitle').textContent = 'কোন style-এ বানাবেন?';
  $('templateHint').textContent = 'Category বেছে নিন—caption, font ও video settings একসঙ্গে apply হবে।';
  showTemplateCategories();
}

function showTemplateCategories() {
  $('templateTitle').textContent = 'কোন style-এ বানাবেন?';
  $('templateHint').textContent = 'Category বেছে নিন—caption, font ও video settings একসঙ্গে apply হবে।';
  $('templateMessage').textContent = '';
  $('templateCategories').hidden = false;
  $('templateGallery').hidden = true;
  $('templateBack').hidden = true;
  $('templateCategories').replaceChildren(...TEMPLATE_CATEGORIES.map((category) => el('button', {
    className: 'template-category', type: 'button', onclick: () => openTemplateCategory(category),
  }, el('span', { className: 'template-category-icon', textContent: category.id === 'community' ? '✦' : category.title.slice(0, 1) }),
  el('span', { className: 'template-category-copy' }, el('b', { textContent: category.title }), el('small', { textContent: category.detail })),
  el('span', { className: 'template-category-arrow', textContent: '›' }))));
}
function templateApi(body) {
  return apiFetch('/api/templates', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}
async function deleteTemplate(id) {
  if (!confirm('এই Custom Template মুছবেন?')) return;
  try {
    await templateApi({ op: 'delete', id });
    await openTemplateCategory(TEMPLATE_CATEGORIES.find((item) => item.id === activeTemplateCategory));
  } catch (error) { toast(`❌ ${error.message}`); }
}
async function setTemplatePublished(template, publish) {
  const action = publish ? 'আবার public' : 'private';
  if (!confirm(`Template-টি ${action} করবেন?`)) return;
  try {
    await templateApi({ op: 'save', id: template.id, template, publish });
    await openTemplateCategory(TEMPLATE_CATEGORIES.find((item) => item.id === activeTemplateCategory));
  } catch (error) { toast(`❌ ${error.message}`); }
}
async function reportTemplate(id) {
  if (!confirm('এই public template report করবেন?')) return;
  try {
    const result = await templateApi({ op: 'report', id });
    toast(result.hidden ? 'Report review-এর জন্য template লুকানো হয়েছে' : 'Report পাঠানো হয়েছে');
    await openTemplateCategory(TEMPLATE_CATEGORIES.find((item) => item.id === activeTemplateCategory));
  } catch (error) { toast(`❌ ${error.message}`); }
}
function openSaveTemplate() {
  $('saveTemplateError').textContent = '';
  $('customTemplateName').value = `${P.templateName || TEMPLATES[style.template]?.name || 'My'} Style`.slice(0, 32);
  $('customTemplatePublish').checked = false;
  $('customTemplateCategory').value = P.edit.ratio === 'original' ? 'long-music' : 'short';
  $('saveTemplateDialog').hidden = false;
  $('customTemplateName').focus();
}
$('saveTemplateClose').onclick = () => { $('saveTemplateDialog').hidden = true; };
$('saveTemplateDialog').addEventListener('click', (event) => {
  if (event.target === $('saveTemplateDialog')) $('saveTemplateDialog').hidden = true;
});
$('saveTemplateForm').onsubmit = async (event) => {
  event.preventDefault();
  const name = $('customTemplateName').value.trim();
  if (!name || !P) return;
  const styleKeys = ['template', 'font', 'color', 'highlight', 'anim', 'size', 'x', 'y', 'per', 'letter', 'word', 'lineGap', 'stroke', 'strokeColor', 'shadow', 'shadowColor',
    'panel', 'mode', 'glow', 'wordBox', 'entryDir', 'entryMotion', 'entryStagger', 'entrySpeed'];
  const template = {
    name, description: 'Custom video caption style', category: $('customTemplateCategory').value,
    style: Object.fromEntries(styleKeys.map((key) => [key, style[key]])),
    edit: { ratio: P.edit.ratio, intro: P.edit.intro, outro: P.edit.outro },
  };
  const publish = $('customTemplatePublish').checked;
  const submit = $('saveTemplateForm').querySelector('[type=submit]');
  submit.disabled = true;
  $('saveTemplateError').textContent = 'Cloud-এ save হচ্ছে…';
  try {
    const result = await templateApi({ op: 'save', id: newId(), template, publish });
    savedTemplates.mine.unshift(result.template);
    if (publish) savedTemplates.community.unshift(result.template);
    $('saveTemplateDialog').hidden = true;
    toast(publish ? 'Template save ও publish হয়েছে' : 'নিজের cloud template save হয়েছে');
  } catch (error) {
    $('saveTemplateError').textContent = error.message;
  } finally { submit.disabled = false; }
};

function closeTemplateChooser(clear = true) {
  $('templateSetup').hidden = true;
  if (clear) pendingMedia = null;
}

async function openTemplateCategory(category) {
  activeTemplateCategory = category.id;
  $('templateCategories').hidden = true;
  $('templateGallery').hidden = false;
  $('templateBack').hidden = false;
  $('templateTitle').textContent = category.title;
  $('templateHint').textContent = category.detail;
  $('templateMessage').textContent = '';
  let templates = STARTER_TEMPLATES.filter((template) => template.category === category.id);
  if (category.id === 'community') {
    $('templateMessage').textContent = 'Cloud library লোড হচ্ছে…';
    try {
      savedTemplates = await apiFetch('/api/templates');
      const mineIds = new Set((savedTemplates.mine || []).map((template) => template.id));
      templates = [
        ...(savedTemplates.mine || []).map((template) => ({ ...template, custom: true, ownerType: 'mine' })),
        ...(savedTemplates.community || []).filter((template) => !mineIds.has(template.id)).map((template) => ({ ...template, custom: true, ownerType: 'community' })),
      ];
      $('templateMessage').textContent = '';
    } catch (error) {
      templates = [];
      $('templateMessage').textContent = `Cloud template লোড হয়নি: ${error.message}`;
    }
  }
  const cards = templates.map((template) => {
    const categoryName = TEMPLATE_CATEGORIES.find((item) => item.id === template.category)?.title || 'Community';
    const use = el('button', { type: 'button', className: 'template-use primary small', textContent: 'এই template নিন', onclick: () => launchTemplate(template) });
    const content = el('div', { className: 'template-card-copy' },
      el('small', { textContent: categoryName }),
      el('b', { textContent: template.name }),
      el('span', { textContent: template.description || 'Caption ও video style একসঙ্গে apply হবে' }));
    const preview = el('div', { className: 'template-option-look' }, el('span', { textContent: 'Aa' }), el('i'));
    const previewColor = template.style?.highlight;
    if (typeof previewColor === 'string' && /^#[\da-f]{3,8}$/i.test(previewColor)) preview.querySelector('i').style.background = `linear-gradient(90deg,${previewColor},#ffffff)`;
    const card = el('article', { className: 'template-option' }, preview, content, use);
    if (template.custom && template.ownerType === 'mine') {
      if (template.published) card.append(el('button', {
        type: 'button', className: 'mini template-publish-toggle',
        textContent: template.hidden ? 'আবার Publish' : 'Private করুন',
        onclick: () => setTemplatePublished(template, !!template.hidden),
      }));
      card.append(el('button', { type: 'button', className: 'mini template-delete', textContent: 'মুছুন', onclick: () => deleteTemplate(template.id) }));
      if (template.hidden) card.classList.add('template-hidden');
    } else if (template.custom && template.ownerType === 'community') {
      card.append(el('button', { type: 'button', className: 'mini template-report', textContent: 'Report', onclick: () => reportTemplate(template.id) }));
    }
    return card;
  });
  if (category.id === 'community') {
    cards.unshift(el('article', { className: 'template-create-card' },
      el('b', { textContent: 'নিজের style বানান' }),
      el('span', { textContent: 'Editor-এ font, caption ও ratio customize করে নিজের cloud template save করুন।' }),
      el('button', { type: 'button', className: 'ghost small', textContent: 'Custom template তৈরি', onclick: () => launchTemplate(null, false) })));
  }
  $('templateGallery').replaceChildren(...cards);
  if (!cards.length) $('templateGallery').append(el('p', { className: 'dim', textContent: 'এই category-তে template নেই।' }));
}

async function launchTemplate(template, autoCaption = true) {
  const item = pendingMedia;
  if (!item) return;
  closeTemplateChooser();
  $('pickMsg').textContent = 'খোলা হচ্ছে…';
  try {
    const { path } = await Media.open({ uri: item.uri, slot: 'video' });
    if (template) Object.assign(style, DEFAULT_STYLE, template.style);
    const clip = { id: newId(), uri: item.uri, path, src: Cap.convertFileSrc(path), name: item.name, thumb: item.thumb, sourceDuration: item.duration, in: 0, out: item.duration };
    P = {
      uri: item.uri, name: item.name, job: newId(), path, src: clip.src, thumb: item.thumb,
      duration: item.duration, lines: [], edit: { ...newEdit(item.duration), ...(template?.edit || {}) },
      hasAudio: true, fontId: null, sel: -1, layers: [], wm: Math.floor(Math.random() * 4), pick: -1,
      music: null, voices: [], templateId: template?.id || '', templateName: template?.name || '',
      templateAutoCaption: !!template && autoCaption, clips: [clip], activeClipIndex: 0, selectedClipId: clip.id, loadedClipId: clip.id,
    };
    $('editorProjectName').textContent = item.name || 'New project';
    vid.src = P.src;
    $('film').replaceChildren(); $('music').removeAttribute('src');
    $('ratioLabel').textContent = P.edit.ratio === 'original' ? 'Original' : P.edit.ratio;
    history.replaceState({ name: 'editor' }, ''); show('editor', false);
    drawTimeline(); applyLook();
  } catch (e) { pendingMedia = item; toast('❌ ' + e.message); }
}

/* ---------- player ---------- */
const vid = $('vid');
function clipLayout() {
  let position = 0;
  return (P?.clips || []).map((clip, index) => {
    const duration = Math.max(0, clip.out - clip.in), start = position;
    position += duration;
    return { clip, index, start, end: position, duration };
  });
}
function projectDuration() { return clipLayout().reduce((total, entry) => total + entry.duration, 0); }
function projectTime() {
  if (P?.pendingClipSeek) return P.pendingClipSeek.time;
  const entry = clipLayout().find((item) => item.index === P?.activeClipIndex);
  return entry ? entry.start + vid.currentTime - entry.clip.in : vid.currentTime;
}
function seekProjectTime(time, resume = !vid.paused) {
  if (!P?.clips?.length) { vid.currentTime = time; return; }
  const entries = clipLayout();
  const target = clamp(time, 0, entries.at(-1)?.end || 0);
  const entry = entries.find((item) => target < item.end - 0.001) || entries.at(-1);
  if (!entry) return;
  const clip = entry.clip, sourceTime = clamp(clip.in + target - entry.start, clip.in, clip.out - 0.01);
  if (P.loadedClipId === clip.id) { P.activeClipIndex = entry.index; vid.currentTime = sourceTime; return; }
  vid.pause();
  P.activeClipIndex = entry.index;
  P.path = clip.path; P.src = clip.src;
  P.pendingClipSeek = { time: target, resume };
  vid.src = clip.src;
  vid.load();
}
function snapProjectTime(time, anchor = projectTime()) {
  const points = [...clipLayout().flatMap((entry) => [entry.start, entry.end]), anchor];
  const closest = points.reduce((best, point) => Math.abs(point - time) < Math.abs(best - time) ? point : best, time);
  return Math.abs(closest - time) <= 0.18 ? closest : time;
}
function captureClipOwnership() {
  const entries = clipLayout();
  for (const word of P.lines.flat()) {
    if (word.clipId && word.sourceS != null) continue;
    const entry = entries.find((item) => word.s >= item.start && word.s < item.end);
    if (!entry) continue;
    word.clipId = entry.clip.id;
    word.sourceS = entry.clip.in + word.s - entry.start;
    word.sourceE = entry.clip.in + word.e - entry.start;
  }
  for (const layer of P.layers) {
    if (layer.clipId && layer.clipSourceStart != null) continue;
    const entry = entries.find((item) => layer.start >= item.start && layer.start < item.end);
    if (!entry) continue;
    layer.clipId = entry.clip.id;
    layer.clipSourceStart = entry.clip.in + layer.start - entry.start;
    layer.clipSourceEnd = entry.clip.in + Math.min(layer.end, entry.end) - entry.start;
  }
}
function refreshWordOwnership(line) {
  for (const word of line) {
    delete word.clipId;
    delete word.sourceS;
    delete word.sourceE;
    const entry = clipLayout().find((item) => word.s >= item.start && word.s < item.end);
    if (!entry) continue;
    word.clipId = entry.clip.id;
    word.sourceS = entry.clip.in + word.s - entry.start;
    word.sourceE = entry.clip.in + word.e - entry.start;
  }
}
function refreshLayerOwnership(layer) {
  delete layer.clipId;
  delete layer.clipSourceStart;
  delete layer.clipSourceEnd;
  delete layer.timelineHidden;
  const entry = clipLayout().find((item) => layer.start >= item.start && layer.start < item.end);
  if (!entry) return;
  layer.clipId = entry.clip.id;
  layer.clipSourceStart = entry.clip.in + layer.start - entry.start;
  layer.clipSourceEnd = entry.clip.in + Math.min(layer.end, entry.end) - entry.start;
}
function splitVideoClip(clip, time) {
  vid.pause();
  captureClipOwnership();
  const entry = clipLayout().find((item) => item.clip.id === clip.id);
  if (!entry || time <= entry.start + 0.25 || time >= entry.end - 0.25) return false;
  const sourceSplit = clip.in + time - entry.start;
  const right = { ...clip, id: newId(), in: sourceSplit };
  for (const word of P.lines.flat()) {
    if (word.clipId !== clip.id) continue;
    if (word.sourceS >= sourceSplit) word.clipId = right.id;
    else if (word.sourceE > sourceSplit) { word.sourceE = sourceSplit; word.e = time; }
  }
  for (const layer of [...P.layers]) {
    if (layer.clipId !== clip.id) continue;
    if (layer.clipSourceStart >= sourceSplit) layer.clipId = right.id;
    else if (layer.clipSourceEnd > sourceSplit) {
      P.layers.push({ ...layer, clipId: right.id, clipSourceStart: sourceSplit, start: time });
      layer.clipSourceEnd = sourceSplit;
      layer.end = time;
    }
  }
  clip.out = sourceSplit;
  P.clips.splice(entry.index + 1, 0, right);
  P.selectedClipId = right.id;
  syncClipTimeline();
  drawTimeline();
  return true;
}
function deleteSelectedVideoClip() {
  vid.pause();
  if (P.clips.length < 2) return toast('Project-এ অন্তত একটি video clip রাখতে হবে');
  captureClipOwnership();
  const index = P.clips.findIndex((clip) => clip.id === P.selectedClipId);
  if (index < 0) return toast('Delete করার জন্য video clip select করুন');
  const removedEntry = clipLayout().find((item) => item.clip.id === P.selectedClipId);
  const oldEdit = { start: P.edit.start, end: P.edit.end };
  const activeClipId = P.clips[P.activeClipIndex]?.id;
  const [removed] = P.clips.splice(index, 1);
  P.edit.start = oldEdit.start >= removedEntry.end - 0.001
    ? oldEdit.start - removedEntry.duration
    : oldEdit.start > removedEntry.start ? removedEntry.start : oldEdit.start;
  P.edit.end = oldEdit.end >= removedEntry.end - 0.001
    ? oldEdit.end - removedEntry.duration
    : oldEdit.end > removedEntry.start ? removedEntry.start : oldEdit.end;
  if (P.edit.end - P.edit.start < 0.5) { P.edit.start = 0; P.edit.end = P.duration; }
  P.lines = P.lines.map((line) => line.filter((word) => word.clipId !== removed.id)).filter((line) => line.length);
  P.layers = P.layers.filter((layer) => layer.clipId !== removed.id);
  P.activeClipIndex = Math.min(index, P.clips.length - 1);
  P.selectedClipId = P.clips[P.activeClipIndex].id;
  syncClipTimeline();
  const activeIndex = P.clips.findIndex((clip) => clip.id === activeClipId);
  if (activeIndex >= 0) P.activeClipIndex = activeIndex;
  drawTimeline();
  seekProjectTime(Math.min(removedEntry.start, P.duration - 0.01), false);
}
async function insertVideoClip(item) {
  vid.pause();
  if (!P || item.size > 100e6) return toast('ফাইল ১০০MB-এর বেশি');
  if (item.duration <= 0 || projectDuration() + item.duration > 900) return toast('Project সর্বোচ্চ ১৫ মিনিট হতে পারবে');
  try {
    captureClipOwnership();
    const { path } = await Media.open({ uri: item.uri, slot: 'video' });
    const time = projectTime(), beforeDuration = P.duration, oldEdit = { start: P.edit.start, end: P.edit.end };
    const fullEdit = oldEdit.start <= 0.001 && oldEdit.end >= beforeDuration - 0.001;
    let insertAt = P.clips.length;
    const current = clipLayout().find((entry) => time >= entry.start && time < entry.end);
    if (current) {
      if (time > current.start + 0.25 && time < current.end - 0.25) {
        splitVideoClip(current.clip, time);
        insertAt = current.index + 1;
      } else insertAt = time <= current.start + 0.25 ? current.index : current.index + 1;
    }
    const clip = { id: newId(), uri: item.uri, path, src: Cap.convertFileSrc(path), name: item.name, thumb: item.thumb, sourceDuration: item.duration, in: 0, out: item.duration };
    const mediaInfo = await Media.frames({ path, count: 18 });
    clip.frames = mediaInfo.frames;
    clip.hasAudio = mediaInfo.hasAudio;
    P.clips.splice(insertAt, 0, clip);
    if (projectDuration() > 900) { P.clips.splice(insertAt, 1); syncClipTimeline(); return toast('Project সর্বোচ্চ ১৫ মিনিট হতে পারবে'); }
    if (!fullEdit && time <= oldEdit.start) { P.edit.start += item.duration; P.edit.end += item.duration; }
    else if (!fullEdit && time < oldEdit.end) P.edit.end += item.duration;
    P.selectedClipId = clip.id;
    P.activeClipIndex = insertAt;
    syncClipTimeline();
    P.hasAudio = P.clips.some((item) => item.hasAudio !== false);
    drawTimeline();
    seekProjectTime(Math.min(time, beforeDuration), false);
    toast('নতুন clip playhead-এ insert হয়েছে');
  } catch (error) { toast(`❌ Video clip যোগ হয়নি: ${error.message}`); }
}
function syncClipTimeline() {
  const wasAtDuration = P.edit.end >= P.duration - 0.01;
  P.duration = projectDuration();
  P.edit.start = clamp(P.edit.start, 0, Math.max(0, P.duration - 0.5));
  P.edit.end = wasAtDuration ? P.duration : clamp(P.edit.end, P.edit.start + 0.5, P.duration);
  const entries = clipLayout();
  for (const layer of P.layers) {
    if (!layer.clipId || layer.clipSourceStart == null) continue;
    const entry = entries.find((item) => item.clip.id === layer.clipId);
    if (!entry) continue;
    layer.timelineHidden = layer.clipSourceEnd <= entry.clip.in || layer.clipSourceStart >= entry.clip.out;
    layer.start = clamp(entry.start + layer.clipSourceStart - entry.clip.in, entry.start, entry.end);
    layer.end = layer.timelineHidden
      ? layer.start
      : clamp(entry.start + layer.clipSourceEnd - entry.clip.in, layer.start, entry.end);
  }
  for (const word of P.lines.flat()) {
    if (!word.clipId || word.sourceS == null) continue;
    const entry = entries.find((item) => item.clip.id === word.clipId);
    if (!entry) continue;
    word.s = entry.start + word.sourceS - entry.clip.in;
    word.e = Math.min(entry.end, entry.start + word.sourceE - entry.clip.in);
  }
  P.lines = P.lines.map((line) => line.filter((word) => {
    if (!word.clipId || word.sourceS == null) return true;
    const clip = P.clips.find((item) => item.id === word.clipId);
    return clip && word.sourceS >= clip.in && word.sourceS < clip.out;
  })).filter((line) => line.length);
}
function ratio() {
  const r = P?.edit.ratio;
  return r && r !== 'original' ? r.split(':').reduce((a, b) => a / b) : vid.videoWidth / vid.videoHeight || 9 / 16;
}
let stageW = 0, stageH = 0, drawn = 0;
function fit() {
  const box = $('viewport').getBoundingClientRect(), r = ratio();
  if (!box.width) return requestAnimationFrame(() => screen === 'editor' && fit());
  const w = Math.min(box.width, box.height * r);
  $('stage').style.width = w + 'px'; $('stage').style.height = w / r + 'px';
  stageW = w; stageH = w / r;
}
window.onresize = () => screen === 'editor' && fit();
vid.onloadedmetadata = async () => {
  if (!P) return;
  const clip = P.clips?.[P.activeClipIndex];
  if (clip) {
    P.loadedClipId = clip.id;
    clip.sourceDuration = vid.duration;
    clip.out = Math.min(clip.out, vid.duration);
    syncClipTimeline();
    if (!P.restored) P.edit.end = P.duration;
    if (P.pendingClipSeek) {
      const { time, resume } = P.pendingClipSeek;
      P.pendingClipSeek = null;
      const entry = clipLayout()[P.activeClipIndex];
      vid.currentTime = clip.in + time - entry.start;
      if (resume) vid.play().catch(() => {});
    }
  } else {
    P.duration = vid.duration; if (!P.restored) P.edit.end = vid.duration;
  }
  fit(); drawTimeline();
  const job = P.job, active = P.clips?.[P.activeClipIndex], count = clamp(Math.ceil((active?.out - active?.in || P.duration) / 2), 6, 30);
  try {
    const { frames, hasAudio } = await Media.frames({ path: P.path, count });
    if (P.job !== job) return;
    P.hasAudio = hasAudio || P.clips.some((item) => item.hasAudio);
    if (active) { active.frames = frames; active.hasAudio = hasAudio; }
    if (!P.thumb) P.thumb = frames[0];
    if (P.job === job) drawTimeline();
  } catch {}
  if (P?.job === job && P.templateAutoCaption) {
    P.templateAutoCaption = false;
    if (P.hasAudio) openCaptionSetup();
    else toast('Template apply হয়েছে, তবে ভিডিওতে audio নেই—caption তৈরি করা যাবে না।');
  }
};
const toggle = () => {
  if (!vid.paused) return vid.pause();
  const time = projectTime();
  if (time >= P.edit.end - 0.1 || time < P.edit.start) seekProjectTime(P.edit.start, false);
  vid.play();
};
$('play').onclick = toggle;
$('play').innerHTML = icon('play');
$('mute').innerHTML = icon('sound');
$('mute').onclick = () => { vid.muted = !vid.muted; $('music').muted = vid.muted; $('mute').innerHTML = icon(vid.muted ? 'mute' : 'sound'); };
vid.onplay = () => ($('play').innerHTML = icon('pause'));
vid.onpause = () => ($('play').innerHTML = icon('play'));
vid.onended = () => {
  if (!P || !P.clips?.length) return;
  const active = clipLayout()[P.activeClipIndex];
  if (active && active.index + 1 < P.clips.length && active.end < P.edit.end - 0.02) seekProjectTime(active.end, true);
  else stopRecording();
};

/* ---------- timeline ---------- */
let autoScroll = -1;
const span = (l) => [l[0].s, l[l.length - 1].e];
const waveformCache = new WeakMap();
function waveformPeaks(buffer) {
  if (waveformCache.has(buffer)) return waveformCache.get(buffer);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const peaks = new Float32Array(Math.max(1, Math.ceil(buffer.duration * 10)));
  for (let bin = 0; bin < peaks.length; bin++) {
    const from = Math.floor(bin * buffer.length / peaks.length), to = Math.max(from + 1, Math.floor((bin + 1) * buffer.length / peaks.length));
    for (const channel of channels) for (let i = from; i < to; i++) peaks[bin] = Math.max(peaks[bin], Math.abs(channel[i]));
  }
  waveformCache.set(buffer, peaks);
  return peaks;
}
$('scroll').onscroll = () => {
  if (!P || !vid.paused || Math.abs($('scroll').scrollLeft - autoScroll) < 2) return;
  seekProjectTime(clamp($('scroll').scrollLeft / PPS, 0, P.duration), false);
};
$('scroll').ontouchstart = () => vid.pause();

function drawTimeline() {
  if (!P) return;
  $('track').style.width = P.duration * PPS + 70 + 'px';
  $('film').replaceChildren();
  for (const entry of clipLayout()) {
    const clip = entry.clip;
    const segment = el('div', { className: `video-segment${clip.id === P.selectedClipId ? ' selected' : ''}`, role: 'button', tabindex: 0 });
    segment.setAttribute('aria-label', `Video clip ${clip.name || entry.index + 1}, ${clock(entry.duration)}`);
    segment.style.left = `${entry.start * PPS}px`;
    segment.style.width = `${entry.duration * PPS}px`;
    const allFrames = clip.frames || (clip.thumb ? [clip.thumb] : []);
    const sourceDuration = clip.sourceDuration || clip.out;
    const from = Math.floor(clamp(clip.in / sourceDuration, 0, 1) * allFrames.length);
    const to = Math.max(from + 1, Math.ceil(clamp(clip.out / sourceDuration, 0, 1) * allFrames.length));
    const frames = allFrames.slice(from, to);
    for (const frame of frames) {
      const image = el('i');
      image.style.backgroundImage = `url("${frame}")`;
      segment.append(image);
    }
    const name = el('span', { className: 'video-segment-name', textContent: clip.name || `Clip ${entry.index + 1}` });
    segment.append(name);
    const startGrip = el('button', { type: 'button', className: 'video-trim-grip start', title: 'Clip শুরু trim' });
    const endGrip = el('button', { type: 'button', className: 'video-trim-grip end', title: 'Clip শেষ trim' });
    startGrip.setAttribute('aria-label', 'Trim clip start');
    endGrip.setAttribute('aria-label', 'Trim clip end');
    segment.append(startGrip, endGrip);
    let pointerX = 0, initialIn = 0, initialOut = 0, drag = '', moved = false;
    segment.onpointerdown = (event) => {
      event.preventDefault(); event.stopPropagation(); vid.pause();
      drag = event.target === startGrip ? 'start' : event.target === endGrip ? 'end' : 'move';
      if (drag !== 'move') captureClipOwnership();
      pointerX = event.clientX; initialIn = clip.in; initialOut = clip.out; moved = false;
      segment.setPointerCapture(event.pointerId);
    };
    segment.onpointermove = (event) => {
      if (!segment.hasPointerCapture(event.pointerId)) return;
      const deltaPx = event.clientX - pointerX;
      if (Math.abs(deltaPx) > 3) moved = true;
      if (!moved || drag === 'move') {
        if (moved) segment.style.transform = `translateX(${deltaPx}px)`;
        return;
      }
      const seconds = deltaPx / PPS;
      if (drag === 'start') clip.in = clamp(initialIn + seconds, 0, clip.out - 0.5);
      else clip.out = clamp(initialOut + seconds, clip.in + 0.5, clip.sourceDuration);
      const updated = clipLayout().find((item) => item.clip.id === clip.id);
      segment.style.left = `${updated.start * PPS}px`;
      segment.style.width = `${updated.duration * PPS}px`;
    };
    segment.onpointerup = segment.onpointercancel = (event) => {
      if (segment.hasPointerCapture(event.pointerId)) segment.releasePointerCapture(event.pointerId);
      segment.style.transform = '';
      let activeRestore = null;
      if (drag === 'move' && moved) {
        captureClipOwnership();
        const playhead = projectTime();
        const activeClip = P.clips[P.activeClipIndex];
        if (activeClip) activeRestore = { id: activeClip.id, sourceTime: vid.currentTime };
        const scrollRect = $('scroll').getBoundingClientRect();
        const target = clamp(($('scroll').scrollLeft + event.clientX - scrollRect.left - 70) / PPS, 0, P.duration);
        const old = clipLayout().find((item) => item.clip.id === clip.id);
        P.clips.splice(old.index, 1);
        const shifted = snapProjectTime(target > old.end ? target - old.duration : target, playhead);
        const next = clipLayout();
        const insertAt = next.findIndex((item) => shifted < (item.start + item.end) / 2);
        P.clips.splice(insertAt < 0 ? P.clips.length : insertAt, 0, clip);
        P.selectedClipId = clip.id;
      } else if (moved) P.selectedClipId = clip.id;
      else {
        P.selectedClipId = clip.id; P.sel = P.pick = -1;
        const now = clipLayout().find((item) => item.clip.id === clip.id);
        seekProjectTime(now.start + 0.01, false);
      }
      syncClipTimeline();
      if (moved && drag !== 'move') {
        P.selectedClipId = clip.id;
        const trimmed = clipLayout().find((item) => item.clip.id === clip.id);
        seekProjectTime(trimmed.start + 0.01, false);
      }
      if (activeRestore) {
        const index = P.clips.findIndex((item) => item.id === activeRestore.id);
        if (index >= 0) {
          P.activeClipIndex = index;
          const entry = clipLayout()[index];
          seekProjectTime(entry.start + activeRestore.sourceTime - entry.clip.in, false);
        }
      }
      drawTimeline();
    };
    segment.onkeydown = (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        P.selectedClipId = clip.id; P.sel = P.pick = -1;
        seekProjectTime(entry.start + 0.01, false);
        drawTimeline();
      }
    };
    $('film').append(segment);
  }
  $('videoClipCount').textContent = `${P.clips.length} clip${P.clips.length === 1 ? '' : 's'}`;
  $('caps').replaceChildren(...P.lines.map(block));
  const tracks = P.layers.map((layer, i) => ({
    label: `${layer.type === 'image' ? 'Image' : layer.type === 'emoji' || layer.type === 'badge' ? 'Sticker' : 'Text'} ${i + 1}`,
    name: layer.type === 'image' ? 'Image overlay' : layer.text || 'Sticker',
    start: layer.start, end: layer.end, selected: P.pick === i, layerIndex: i, layer, hidden: layer.timelineHidden,
    open: () => { P.pick = i; P.sel = -1; seekProjectTime(layer.start + 0.01, false); drawTimeline(); openPanel(layer.type === 'text' ? 'title' : 'sticker'); },
  })).filter((track) => !track.hidden);
  if (P.music) tracks.push({ label: 'Music', name: P.music.name || 'Audio track', start: P.edit.start, end: P.edit.end, audio: true, buffer: P.music.buffer, open: () => openPanel('music') });
  P.voices.forEach((voice, i) => tracks.push({
    label: `Voice ${i + 1}`, name: `Voiceover · ${voice.buffer.duration.toFixed(1)}s`, start: voice.t,
    end: Math.min(P.duration, voice.t + voice.buffer.duration), audio: true, buffer: voice.buffer, open: () => openPanel('voice'),
  }));
  $('layers').replaceChildren(...tracks.map((track) => {
    const item = el('div', { className: 'layer-track' + (track.selected ? ' selected' : '') + (track.audio ? ' audio-track' : '') });
    item.append(el('span', { className: 'layer-name', textContent: track.label }));
    const bar = el('div', { className: 'layer-bar', role: 'button', tabindex: 0, title: track.name, 'aria-label': `${track.label}: ${track.name}` });
    if (track.buffer) {
      const peaks = waveformPeaks(track.buffer), wave = el('canvas', { className: 'layer-waveform', width: peaks.length, height: 24, 'aria-hidden': 'true' });
      const context = wave.getContext('2d');
      context.fillStyle = 'rgba(255,255,255,.72)';
      peaks.forEach((peak, i) => { const height = Math.max(2, peak * 22); context.fillRect(i, (24 - height) / 2, 1, height); });
      bar.append(wave);
    }
    bar.append(el('span', { className: 'layer-bar-label', textContent: track.name }));
    bar.style.left = `${track.start * PPS}px`;
    bar.style.width = `${Math.max(28, (track.end - track.start) * PPS)}px`;
    if (track.layer) {
      const layer = track.layer;
      const startGrip = el('i', { className: 'layer-grip start', 'aria-hidden': 'true' });
      const endGrip = el('i', { className: 'layer-grip end', 'aria-hidden': 'true' });
      bar.append(startGrip, endGrip);
      let pointerStart = 0, initialStart = 0, initialEnd = 0, mode = '', moved = false;
      const place = () => {
        bar.style.left = `${layer.start * PPS}px`;
        bar.style.width = `${Math.max(28, (layer.end - layer.start) * PPS)}px`;
      };
      bar.onpointerdown = (event) => {
        event.preventDefault(); event.stopPropagation();
        mode = event.target === startGrip ? 'start' : event.target === endGrip ? 'end' : 'move';
        pointerStart = event.clientX; initialStart = layer.start; initialEnd = layer.end; moved = false;
        bar.setPointerCapture(event.pointerId);
      };
      bar.onpointermove = (event) => {
        if (!bar.hasPointerCapture(event.pointerId)) return;
        const delta = (event.clientX - pointerStart) / PPS;
        if (Math.abs(event.clientX - pointerStart) > 2) moved = true;
        if (!moved) return;
        if (mode === 'move') {
          const shift = clamp(delta, -initialStart, P.duration - initialEnd);
          layer.start = initialStart + shift; layer.end = initialEnd + shift;
        } else if (mode === 'start') layer.start = clamp(initialStart + delta, 0, layer.end - 0.2);
        else layer.end = clamp(initialEnd + delta, layer.start + 0.2, P.duration);
        place();
      };
      bar.onpointerup = bar.onpointercancel = (event) => {
        if (bar.hasPointerCapture(event.pointerId)) bar.releasePointerCapture(event.pointerId);
        if (moved) {
          P.pick = track.layerIndex;
          refreshLayerOwnership(layer);
          syncClipTimeline();
          seekProjectTime(clamp(mode === 'end' ? layer.end - 0.01 : layer.start + 0.01, P.edit.start, P.edit.end - 0.05), false);
          drawTimeline();
          openPanel(layer.type === 'text' ? 'title' : 'sticker');
        } else track.open();
      };
      bar.onkeydown = (event) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const amount = (event.shiftKey ? 1 : 0.1) * (event.key === 'ArrowRight' ? 1 : -1);
        layer.start = clamp(layer.start + amount, 0, layer.end - 0.2);
        layer.end = clamp(layer.end + amount, layer.start + 0.2, P.duration);
        place(); drawTimeline();
      };
    } else bar.onclick = track.open;
    item.append(bar);
    return item;
  }));
}
$('addVideoClip').onclick = () => { vid.pause(); openPicker('video', insertVideoClip); };
$('deleteVideoClip').onclick = deleteSelectedVideoClip;
$('timelineZoom').oninput = (event) => {
  const anchor = projectTime();
  PPS = Number(event.target.value);
  drawTimeline();
  $('scroll').scrollLeft = anchor * PPS;
};
let pinchZoom = null;
$('scroll').addEventListener('touchstart', (event) => {
  if (event.touches.length !== 2) return;
  const distance = Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY);
  pinchZoom = { distance, pps: PPS, anchor: projectTime() };
}, { passive: true });
$('scroll').addEventListener('touchmove', (event) => {
  if (!pinchZoom || event.touches.length !== 2) return;
  const distance = Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY);
  PPS = clamp(pinchZoom.pps * distance / pinchZoom.distance, 30, 140);
  $('timelineZoom').value = String(Math.round(PPS / 5) * 5);
  drawTimeline();
  $('scroll').scrollLeft = pinchZoom.anchor * PPS;
}, { passive: true });
for (const event of ['touchend', 'touchcancel']) $('scroll').addEventListener(event, () => { pinchZoom = null; }, { passive: true });
function block(line, i) {
  const [s, e] = span(line);
  const n = el('div', { className: 'block' + (i === P.sel ? ' sel' : ''), textContent: line.map((w) => w.w).join(' ') });
  const place = () => { const [a, b] = span(P.lines[i]); n.style.left = a * PPS + 'px'; n.style.width = Math.max((b - a) * PPS - 2, 14) + 'px'; };
  place();
  if (i !== P.sel) { n.onclick = () => { P.sel = i; P.pick = -1; seekProjectTime(s + 0.01, false); drawTimeline(); }; return n; }
  n.append(el('div', { className: 'h l' }), el('div', { className: 'h r' }));
  n.onpointerdown = (down) => {
    const mode = down.target.classList.contains('l') ? 'l' : down.target.classList.contains('r') ? 'r' : 'move';
    const base = P.lines[i].map((w) => ({ ...w })), [from, to] = span(base);
    const min = i ? span(P.lines[i - 1])[1] : 0, max = i + 1 < P.lines.length ? span(P.lines[i + 1])[0] : P.duration;
    n.setPointerCapture(down.pointerId);
    n.onpointermove = (m) => {
      const d = (m.clientX - down.clientX) / PPS;
      let a = from, b = to;
      if (mode === 'move') { a = clamp(from + d, min, Math.max(min, max - (to - from))); b = a + (to - from); }
      else if (mode === 'l') a = clamp(from + d, min, to - 0.2);
      else b = clamp(to + d, from + 0.2, max);
      const k = (b - a) / (to - from || 1);
      P.lines[i] = base.map((w) => ({ ...w, s: a + (w.s - from) * k, e: a + (w.e - from) * k }));
      place();
    };
    n.onpointerup = n.onpointercancel = () => {
      n.onpointermove = null;
      refreshWordOwnership(P.lines[i]);
      drawTimeline();
      if (panel === 'text') openPanel('text');
    };
  };
  return n;
}

/* ---------- প্রিভিউ: রং (WebGL), caption ও layer (canvas) ---------- */
const view = $('capcv'), vctx = view.getContext('2d');
const grader = createGrader($('gl'));
let boxes = []; // এই frame-এ আঁকা জিনিসের জায়গা (drag-এর জন্য)

function applyLook() {
  vid.playbackRate = vid.defaultPlaybackRate = P.edit.speed;
  vid.preservesPitch = true;
  vid.volume = Math.min(P.edit.volume, 1);
  store.set('style2', JSON.stringify(style));
}

const STICKERS = ['🔥', '😂', '😍', '👍', '🎉', '💯', '⭐', '❤️', '😮', '👇', '👉', '✅'];
const BADGES = { subscribe: ['SUBSCRIBE', '#ef4444'], follow: ['+ FOLLOW', '#7c3aed'], new: ['NEW', '#16a34a'], wow: ['WOW!', '#f59e0b'] };

/** text / emoji / badge / ছবি — প্রিভিউ ও export একই */
function drawLayer(ctx, l, w, h) {
  const px = (Math.min(w, h) * l.size) / 100, cx = l.x * w, cy = l.y * h;
  ctx.save(); ctx.translate(cx, cy);
  ctx.globalAlpha = (l.opacity ?? 100) / 100;
  let bw, bh;
  if (l.type === 'image') {
    bw = (w * l.size) / 100; bh = (bw * l.img.naturalHeight) / l.img.naturalWidth;
    ctx.drawImage(l.img, -bw / 2, -bh / 2, bw, bh);
  } else {
    const badge = l.type === 'badge' && BADGES[l.text];
    const label = badge ? badge[0] : l.text || ' ';
    const lines = l.type === 'text' ? String(label).split('\n') : [label];
    ctx.font = fontStr(badge ? 'CsmAnek' : l.font || 'CsmHind', px);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (l.type === 'text' && l.letterSpacing) ctx.letterSpacing = `${px * l.letterSpacing}px`;
    const lineGapPx = px * (l.lineGap || 1.3);
    bw = Math.max(...lines.map((ln) => ctx.measureText(ln).width)) + px * 0.8;
    bh = lines.length > 1 ? lineGapPx * (lines.length - 1) + px * 1.5 : px * 1.5;
    if (badge || l.bg) {
      ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = px * 0.3; ctx.shadowOffsetY = px * 0.1;
      ctx.beginPath(); ctx.roundRect(-bw / 2, -bh / 2, bw, bh, badge ? bh / 2 : px * 0.25);
      ctx.fillStyle = badge ? badge[1] : l.bg; ctx.fill(); ctx.shadowColor = 'transparent';
    }
    const align = (l.type === 'text' && l.align) || 'center';
    if (align !== 'center') ctx.textAlign = align;
    const ax = align === 'left' ? -bw / 2 + px * 0.4 : align === 'right' ? bw / 2 - px * 0.4 : 0;
    lines.forEach((ln, i) => {
      const ly = (i - (lines.length - 1) / 2) * lineGapPx;
      if (l.type === 'text') { ctx.strokeStyle = l.color === '#000000' ? '#fff' : '#000'; ctx.lineWidth = px * 0.14; ctx.strokeText(ln, ax, ly); }
      ctx.fillStyle = badge ? '#fff' : l.color || '#fff';
      ctx.fillText(ln, ax, ly);
    });
    ctx.letterSpacing = '0px';
  }
  ctx.restore();
  return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
}
function drawVignette(ctx, w, h) {
  const k = (P.edit.adjust.vignette || 0) / 100;
  if (k <= 0) return;
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) / 2);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${k * 0.85})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

const INTRO_SEC = 0.6, OUTRO_SEC = 0.6;
/** transition-এর অবস্থা: t ভিডিওর সময়ে */
function transition(t) {
  const { start, end, speed, intro, outro } = P.edit;
  const a = clamp((t - start) / (INTRO_SEC * speed), 0, 1), b = clamp((end - t) / (OUTRO_SEC * speed), 0, 1);
  let color = null, alpha = 0, zoom = 1;
  if (intro === 'black' && a < 1) { color = '#000'; alpha = 1 - a; }
  if (intro === 'white' && a < 1) { color = '#fff'; alpha = 1 - a; }
  if (intro === 'zoom') zoom = 1 + 0.35 * (1 - a) ** 3;
  if (outro !== 'none' && b < 1) { color = outro === 'white' ? '#fff' : '#000'; alpha = 1 - b; }
  return { color, alpha, zoom };
}

let syncing = false;
function syncAudio(t) {
  const music = $('music'), playing = !vid.paused;
  const out = (t - P.edit.start) / P.edit.speed;
  if (P.music && playing && music.duration) {
    const want = Math.max(0, out) % music.duration;
    if (music.paused || Math.abs(music.currentTime - want) > 0.35) { music.currentTime = want; music.play().catch(() => {}); }
    const talking = P.music.duck && P.lines.some((l) => t >= l[0].s && t <= l[l.length - 1].e);
    music.volume = Math.min(1, P.music.volume * (talking ? 0.3 : 1));
  } else if (!music.paused) music.pause();
  for (const voice of P.voices) {
    const pos = (t - voice.t) / P.edit.speed;
    const on = playing && !recorder && pos >= 0 && pos < voice.buffer.duration;
    if (on && voice.audio.paused) { voice.audio.currentTime = pos; voice.audio.volume = Math.min(1, voice.volume); voice.audio.play().catch(() => {}); }
    if (!on && !voice.audio.paused) voice.audio.pause();
  }
}

function frame() {
  requestAnimationFrame(frame);
  if (!P || screen !== 'editor' || task) return; // export চলার সময় প্রিভিউ থামে
  const t = projectTime(), now = performance.now();
  if (!vid.paused && now - drawn < 32) return; // চলার সময় ৩০fps যথেষ্ট
  drawn = now;
  if (!vid.paused) {
    if (t >= P.edit.end - 0.02) { vid.pause(); stopRecording(); }
    else {
      const active = clipLayout()[P.activeClipIndex];
      if (active && vid.currentTime >= active.clip.out - 0.03) {
        if (active.index + 1 < P.clips.length) seekProjectTime(active.end, true);
        else { vid.pause(); stopRecording(); }
      }
    }
    autoScroll = t * PPS; $('scroll').scrollLeft = autoScroll;
  }
  $('time').textContent = `${clock(t)} / ${clock(P.duration)}`;
  syncAudio(t);

  const rect = { width: stageW, height: stageH };
  if (!rect.width) return;
  const w = 720, h = Math.round((720 * rect.height) / rect.width);
  if (view.width !== w || view.height !== h) { view.width = $('gl').width = w; view.height = $('gl').height = h; }

  const m = gradeMatrix(P.edit), graded = grader && m.some((n, i) => Math.abs(n - IDENTITY[i]) > 0.001);
  $('gl').hidden = !graded;
  if (graded) grader(vid, m);
  const tr = transition(t);
  const groups = P.design?.mode === 'auto' ? designGroups(P.design, P.lines) : null;
  const fx = P.design ? videoFx(P.design, groups, t * 1000 + 0.5) : null, move = videoTransform(fx);
  vid.style.transform = $('gl').style.transform = `scale(${tr.zoom}) translate(${move.tx * 100}%, ${move.ty * 100}%) rotate(${move.rot}deg) scale(${move.scale})`;
  vid.style.filter = $('gl').style.filter = fx ? `brightness(${fx.brightness}) contrast(${fx.contrast}) saturate(${fx.saturation})` : '';
  if (needsMatte(P.design)) {
    if (matte.segmenter && vid.readyState >= 2) updateMatte(w, h, move);
    else if (!matte.loading) loadMatte().catch((e) => toast(`❌ ${e.message}`));
  } else matte.canvas = null;

  vctx.clearRect(0, 0, w, h);
  boxes = [];
  drawVignette(vctx, w, h);
  P.layers.forEach((l, i) => { if (!l.timelineHidden && t >= l.start && t <= l.end) boxes.push({ ...drawLayer(vctx, l, w, h), target: i }); });
  const line = P.lines.find((l) => t >= l[0].s && t <= l[l.length - 1].e);
  if (P.design) drawDesign(vctx, P.design, P.lines, t, w, h);
  else if (line) boxes.push({ ...drawCaption(vctx, style, line, t, style.x * w, style.y * h, w, h), target: 'cap' });
  if (!unlocked()) boxes.push({ ...drawMark(vctx, w, h, P.wm), target: 'wm' });
  if (tr.color) { vctx.globalAlpha = tr.alpha; vctx.fillStyle = tr.color; vctx.fillRect(0, 0, w, h); vctx.globalAlpha = 1; }
}

/* টেনে সরানো, দুই আঙুলে zoom করে সাইজ, চেপে ধরলে সেটিং; খালি জায়গায় tap করলে play/pause */
const touches = new Map();
let grab = null; // { obj, target, dx, dy, dist, size, timer, at }
const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
view.onpointerdown = (down) => {
  down.preventDefault();
  const r = $('stage').getBoundingClientRect();
  if (trackPick) return startTracking((down.clientX - r.left) / r.width, (down.clientY - r.top) / r.height);
  touches.set(down.pointerId, { x: down.clientX, y: down.clientY });
  view.setPointerCapture(down.pointerId);
  if (grab) {
    if (touches.size === 2) { clearTimeout(grab.timer); grab.dist = spread(); grab.size = grab.obj.size; }
    return;
  }
  const x = ((down.clientX - r.left) / r.width) * view.width, y = ((down.clientY - r.top) / r.height) * view.height;
  const hit = [...boxes].reverse().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (!hit) { touches.delete(down.pointerId); return toggle(); }
  if (hit.target === 'wm') { touches.delete(down.pointerId); return askPin(); }
  const obj = hit.target === 'cap' ? style : P.layers[hit.target];
  if (hit.target !== 'cap') P.pick = hit.target;
  grab = { obj, target: hit.target, r, dx: obj.x - x / view.width, dy: obj.y - y / view.height, at: { x: down.clientX, y: down.clientY } };
  grab.timer = setTimeout(() => {
    navigator.vibrate?.(30); vid.pause();
    openPanel(hit.target === 'cap' ? 'style' : obj.type === 'text' ? 'title' : 'sticker');
  }, 550);
};
view.onpointermove = (m) => {
  if (!grab || !touches.has(m.pointerId)) return;
  touches.set(m.pointerId, { x: m.clientX, y: m.clientY });
  const { obj, r } = grab;
  if (touches.size >= 2) {
    const max = grab.target === 'cap' ? 16 : obj.type === 'image' ? 90 : 30;
    if (grab.dist) obj.size = clamp((grab.size * spread()) / grab.dist, 4, max);
    return;
  }
  if (grab.dist || Math.hypot(m.clientX - grab.at.x, m.clientY - grab.at.y) < 6) return; // zoom-এর পর বা সামান্য কাঁপলে সরবে না
  clearTimeout(grab.timer);
  obj.x = clamp((m.clientX - r.left) / r.width + grab.dx, 0.05, 0.95);
  obj.y = clamp((m.clientY - r.top) / r.height + grab.dy, 0.05, 0.95);
};
view.onpointerup = view.onpointercancel = (e) => {
  touches.delete(e.pointerId);
  if (!grab || touches.size) return;
  clearTimeout(grab.timer); grab = null; applyLook();
  if (panel === 'style' || panel === 'title' || panel === 'sticker') openPanel(panel);
};

function regroup() {
  const words = P.lines.flat(), lines = [];
  let cur = [];
  for (const w of words) {
    if (cur.length && (cur.length >= style.per || w.s - cur[cur.length - 1].e > 0.7)) { lines.push(cur); cur = []; }
    cur.push(w);
  }
  if (cur.length) lines.push(cur);
  P.lines = lines; P.sel = -1; drawTimeline();
}
function retext(i, text) {
  const old = P.lines[i], t = text.trim().split(/\s+/).filter(Boolean), [a, b] = span(old), step = (b - a) / (t.length || 1);
  if (!t.length) P.lines.splice(i, 1);
  else P.lines[i] = t.map((w, j) => (t.length === old.length ? { ...old[j], w } : { w, s: a + j * step, e: a + (j + 1) * step }));
  if (P.lines[i]) refreshWordOwnership(P.lines[i]);
  P.sel = -1; drawTimeline();
}
function addLine() {
  const t = projectTime();
  const entry = clipLayout().find((item) => t >= item.start && t < item.end);
  let i = P.lines.findIndex((l) => l[0].s > t);
  if (i < 0) i = P.lines.length;
  const end = Math.min(t + 2, entry?.end ?? P.duration, P.lines[i]?.[0].s ?? P.duration);
  if (end - t < 0.3 || (i && span(P.lines[i - 1])[1] > t)) return toast('ফাঁকা জায়গায় playhead রাখুন');
  const word = { w: 'নতুন', s: t, e: end };
  if (entry) Object.assign(word, {
    clipId: entry.clip.id,
    sourceS: entry.clip.in + t - entry.start,
    sourceE: entry.clip.in + end - entry.start,
  });
  P.lines.splice(i, 0, [word]);
  P.sel = i; drawTimeline(); openPanel('text');
}
function splitAtPlayhead() {
  const time = projectTime();
  if (P.sel >= 0 && P.lines[P.sel]) {
    const line = P.lines[P.sel];
    const split = line.findIndex((word, index) => index > 0 && word.s >= time);
    if (split < 1 || split >= line.length) return toast('Caption-এর দুই শব্দের মাঝখানে playhead রেখে split করুন');
    P.lines.splice(P.sel, 1, line.slice(0, split), line.slice(split));
    P.sel++;
    drawTimeline(); openPanel('text');
    return;
  }
  const layer = P.layers[P.pick];
  if (layer && time > layer.start + 0.2 && time < layer.end - 0.2) {
    const second = { ...layer, start: time };
    if (layer.clipId) {
      const entry = clipLayout().find((item) => item.clip.id === layer.clipId);
      if (entry) {
        second.clipSourceStart = entry.clip.in + time - entry.start;
        layer.clipSourceEnd = second.clipSourceStart;
      }
    }
    layer.end = time;
    P.layers.splice(P.pick + 1, 0, second);
    P.pick++;
    drawTimeline(); openPanel(layer.type === 'text' ? 'title' : 'sticker');
    return;
  }
  const clip = P.clips.find((item) => item.id === P.selectedClipId)
    || clipLayout().find((entry) => time >= entry.start && time < entry.end)?.clip;
  if (clip && splitVideoClip(clip, time)) {
    seekProjectTime(time, false);
    return;
  }
  toast('Playhead-এ split করার মতো video clip, caption বা text/sticker select করুন');
}
$('splitItem').onclick = splitAtPlayhead;

const chips = (options, current, pick) => el('div', { className: 'chips' }, ...Object.entries(options).map(([v, label]) =>
  el('button', { textContent: label, className: String(v) === String(current) ? 'on' : '', onclick: () => { pick(v); applyLook(); openPanel(panel); } })));
const slider = (label, value, min, max, step, onInput) => el('label', { className: 'row' }, el('span', { textContent: label }),
  el('input', { type: 'range', min, max, step, value, oninput: (e) => { onInput(+e.target.value); applyLook(); } }));

const TOOLS = {
  ai: ['AI Caption', 'ai'], text: ['লেখা', 'text'], style: ['Template', 'style'], anim: ['Animation', 'play'], font: ['Font', 'font'],
  title: ['Text', 'title'], sticker: ['Sticker', 'sticker'], music: ['Music', 'music'], voice: ['Voice', 'mic'],
  filter: ['Filter', 'filter'], adjust: ['Adjust', 'adjust'], trans: ['Transition', 'trans'],
  json: ['JSON Design', 'text'], trim: ['Trim', 'trim'], speed: ['Speed/Sound', 'speed'], crop: ['Ratio', 'crop'],
};
const dim = (textContent) => el('p', { className: 'dim', textContent });
const ghost = (textContent, onclick) => el('button', { className: 'ghost', textContent, onclick });
const redo = () => openPanel(panel);

/** template-এর আসল চেহারার ছোট ছবি */
function templateCard(key) {
  const t = TEMPLATES[key], c = el('canvas', { width: 300, height: 130 }), ctx = c.getContext('2d');
  const draw = () => {
    ctx.clearRect(0, 0, 300, 130);
    drawCaption(ctx, { ...DEFAULT_STYLE, template: key, anim: 'none', size: 12 / (t.scale || 1) }, [{ w: 'দারুণ', s: 0, e: 1 }, { w: 'ভিডিও', s: 1, e: 2 }], 1.5, 150, 65, 360, 360);
  };
  draw();
  document.fonts.load(fontStr(t.font, 40), 'দারুণ ভিডিও').then(draw);
  return el('button', { className: 'tpl' + (style.template === key ? ' on' : ''), onclick: () => { Object.assign(style, { template: key, font: 'auto', color: '', highlight: '', anim: 'auto', stroke: null, strokeColor: '', shadow: null, shadowColor: '' }); applyLook(); redo(); } },
    c, el('small', { textContent: t.name }));
}
const colorRow = (label, value, set) => el('div', { className: 'row' }, el('span', { textContent: label }), el('div', { className: 'swatches' },
  ...['', '#ffffff', '#000000', '#ffe000', '#22d3ee', '#4ade80', '#f472b6', '#fb923c', '#ef4444'].map((c) => {
    const b = el('button', { className: value === c ? 'on' : '', textContent: c ? '' : 'A', onclick: () => { set(c); applyLook(); redo(); } });
    b.style.background = c || 'var(--grad)'; return b;
  })));

function addLayer(layer) {
  const t = projectTime();
  const start = t < P.edit.end - 0.5 ? t : P.edit.start;
  const entry = clipLayout().find((item) => t >= item.start && t < item.end) || clipLayout().at(-1);
  const end = entry ? Math.min(P.edit.end, entry.end) : P.edit.end;
  const attached = entry ? {
    clipId: entry.clip.id,
    clipOffsetStart: Math.max(0, start - entry.start),
    clipOffsetEnd: Math.max(0.2, end - entry.start),
  } : {};
  P.layers.push({ x: 0.5, y: 0.3, start, end, ...attached, ...layer });
  P.pick = P.layers.length - 1;
  drawTimeline();
}
let styleClipboard = null;
let multiSelectMode = false;
let multiSelected = new Set();
let lastLayerTypesKey = '';
/** image layer-এর img (DOM Image) বাদ দিয়ে বাকিটা deep-copy করে, শেষে img reference আবার জুড়ে দেয় */
function cloneLayer(layer) {
  const { img, ...rest } = layer;
  const copy = structuredClone(rest);
  if (img) copy.img = img;
  return copy;
}
function layerControls(types) {
  const typesKey = types.join(',');
  if (typesKey !== lastLayerTypesKey) { multiSelectMode = false; multiSelected.clear(); lastLayerTypesKey = typesKey; }
  const list = P.layers.map((l, i) => [l, i]).filter(([l]) => types.includes(l.type));
  if (!list.length) return [];
  if (!types.includes(P.layers[P.pick]?.type)) P.pick = list[list.length - 1][1];
  const l = P.layers[P.pick], name = (x) => (x.type === 'image' ? 'ছবি' : x.type === 'badge' ? BADGES[x.text][0] : (x.text || '').split('\n')[0].slice(0, 12) || '…');
  const moveLayer = (to) => { const from = P.pick; if (to < 0 || to >= P.layers.length || to === from) return; const [item] = P.layers.splice(from, 1); P.layers.splice(to, 0, item); P.pick = to; drawTimeline(); redo(); };
  return [
    ghost(multiSelectMode ? '✓ একাধিক নির্বাচন বন্ধ করুন' : '☐ একাধিক নির্বাচন করুন', () => { multiSelectMode = !multiSelectMode; multiSelected.clear(); redo(); }),
    el('div', { className: 'chips' }, ...list.map(([x, i]) => el('button', {
      textContent: name(x) + (multiSelectMode && multiSelected.has(i) ? ' ✓' : ''),
      className: (multiSelectMode ? multiSelected.has(i) : i === P.pick) ? 'on' : '',
      onclick: () => {
        if (multiSelectMode) { multiSelected.has(i) ? multiSelected.delete(i) : multiSelected.add(i); redo(); return; }
        P.pick = i; seekProjectTime(x.start + 0.01, false); drawTimeline(); redo();
      },
    }))),
    ...(multiSelectMode ? [
      dim(multiSelected.size ? `${multiSelected.size} টি নির্বাচিত` : 'যেগুলো নিয়ে কাজ করবে সেগুলোতে ট্যাপ করুন'),
      el('div', { className: 'btnrow' },
        ghost('⧉ ডুপ্লিকেট', () => {
          [...multiSelected].forEach((i) => { const copy = cloneLayer(P.layers[i]); copy.x = Math.min(0.95, copy.x + 0.04); copy.y = Math.min(0.95, copy.y + 0.04); P.layers.push(copy); });
          multiSelected.clear(); multiSelectMode = false; drawTimeline(); redo();
        }),
        ghost('✕ মুছে ফেলুন', () => {
          P.layers = P.layers.filter((_, i) => !multiSelected.has(i));
          multiSelected.clear(); multiSelectMode = false; P.pick = -1; drawTimeline(); redo();
        })),
    ] : [
    ...(l.type === 'text' ? [
      el('div', { className: 'line' }, el('textarea', { rows: 2, value: l.text, oninput: (e) => (l.text = e.target.value), onchange: redo })),
      el('div', { className: 'chips' }, ...Object.entries({ ...FONTS, ...Object.fromEntries(fontLibrary.map((font) => [font.family, font.name])) }).map(([k, v]) => el('button', { textContent: v, className: l.font === k ? 'on' : '', onclick: () => { l.font = k; redo(); } }))),
      colorRow('রং', l.color, (c) => (l.color = c)), colorRow('পটভূমি', l.bg, (c) => (l.bg = c)),
      el('div', { className: 'chips' }, ...[['left', '⯇ বামে'], ['center', '◆ মাঝে'], ['right', '⯈ ডানে']].map(([v, label]) => el('button', { textContent: label, className: (l.align || 'center') === v ? 'on' : '', onclick: () => { l.align = v; redo(); } }))),
      slider('অক্ষরের gap', l.letterSpacing || 0, 0, 0.5, 0.02, (v) => (l.letterSpacing = v)),
      slider('লাইনের gap', l.lineGap || 1.3, 0.9, 2.5, 0.05, (v) => (l.lineGap = v)),
    ] : []),
    slider('সাইজ', l.size, 4, l.type === 'image' ? 90 : 30, 0.5, (v) => (l.size = v)),
    slider('স্বচ্ছতা (Opacity)', l.opacity ?? 100, 10, 100, 5, (v) => (l.opacity = v)),
    slider('শুরু', l.start, 0, P.duration, 0.1, (v) => { l.start = Math.min(v, l.end - 0.2); refreshLayerOwnership(l); syncClipTimeline(); seekProjectTime(l.start + 0.01, false); drawTimeline(); }),
    slider('শেষ', l.end, 0, P.duration, 0.1, (v) => { l.end = Math.max(v, l.start + 0.2); refreshLayerOwnership(l); syncClipTimeline(); seekProjectTime(l.end - 0.01, false); drawTimeline(); }),
    dim('Layer-এর ক্রম (উপরেরটা ভিডিওতে সবার সামনে দেখাবে)'),
    el('div', { className: 'btnrow' },
      ghost('⤒ সবার সামনে', () => moveLayer(P.layers.length - 1)),
      ghost('⤓ সবার পেছনে', () => moveLayer(0)),
      ghost('▲ এক ধাপ সামনে', () => moveLayer(P.pick + 1)),
      ghost('▼ এক ধাপ পেছনে', () => moveLayer(P.pick - 1))),
    el('div', { className: 'btnrow' },
      ghost('⧉ ডুপ্লিকেট করুন', () => {
        const copy = cloneLayer(l); copy.x = Math.min(0.95, l.x + 0.05); copy.y = Math.min(0.95, l.y + 0.05);
        P.layers.push(copy); P.pick = P.layers.length - 1; drawTimeline(); redo();
      }),
      ghost('🎨 Style কপি করুন', () => { styleClipboard = { color: l.color, bg: l.bg, font: l.font, size: l.size, opacity: l.opacity, align: l.align, letterSpacing: l.letterSpacing, lineGap: l.lineGap }; toast('Style কপি হয়েছে'); })),
    ...(styleClipboard ? [ghost('📋 এখানে Style পেস্ট করুন', () => { Object.assign(l, styleClipboard); redo(); })] : []),
    ghost('এটা সরান', () => { P.layers.splice(P.pick, 1); P.pick = -1; drawTimeline(); redo(); }),
    ]),
  ];
}

async function enhanceNow() {
  if (!P.edit.enhance) {
    try {
      const me = P, { frames } = await Media.frames({ path: me.path, count: 8 });
      me.edit.enhance = await analyzeEnhance(frames);
    } catch (e) { return toast('❌ ' + e.message); }
  }
  P.edit.filter = 'enhance'; if (panel) redo();
}

const PANELS = {
  json: () => designPanel(),
  text: () => [
    ghost('+ এই সময়ে caption যোগ', addLine),
    slider('লাইনে শব্দ', style.per, 1, 8, 1, (v) => { style.per = v; regroup(); }),
    ...P.lines.map((l, i) => el('div', { className: 'line' }, el('small', { textContent: clock(l[0].s) }),
      el('input', { type: 'text', value: l.map((w) => w.w).join(' '), onfocus: () => seekProjectTime(l[0].s + 0.01, false), onchange: (e) => { retext(i, e.target.value); openPanel('text'); } }))),
  ],
  style: () => [
    ...(P.design ? [dim('JSON design চালু আছে, তাই এই style দেখা যাবে না।'), ghost('JSON design বন্ধ করুন', () => { P.design = null; designText = ''; redo(); })] : []),
    ghost('এই style-টি Custom Template হিসেবে save করুন', openSaveTemplate),
    ...[...new Set(Object.values(TEMPLATES).map((t) => t.group))].flatMap((g) => [dim(g),
      el('div', { className: 'chips' }, ...Object.keys(TEMPLATES).filter((k) => TEMPLATES[k].group === g).map(templateCard))]),
    slider('সাইজ', style.size, 4, 16, 0.5, (v) => (style.size = v)),
    slider('অক্ষরের gap', style.letter, 0, 0.8, 0.02, (v) => (style.letter = v)),
    slider('শব্দের gap', style.word, 0, 1.2, 0.05, (v) => (style.word = v)),
    slider('লাইনের gap', style.lineGap, 0.9, 2.5, 0.05, (v) => (style.lineGap = v)),
    slider('Border', style.stroke ?? TEMPLATES[style.template]?.stroke?.[1] ?? 0, 0, 0.4, 0.01, (v) => (style.stroke = v)),
    colorRow('Border রং', style.strokeColor, (c) => { style.strokeColor = c; style.stroke ??= 0.12; }),
    slider('Shadow', style.shadow ?? 0, 0, 0.8, 0.02, (v) => (style.shadow = v)),
    colorRow('Shadow রং', style.shadowColor, (c) => { style.shadowColor = c; style.shadow ??= 0.25; }),
    dim('দুই সারি করতে Text-এ মাঝে | দিন। দুই আঙুলে zoom করে সাইজ বদলান, চেপে ধরলে এই সেটিং খুলবে।'),
    colorRow('রং', style.color, (c) => (style.color = c)), colorRow('Highlight', style.highlight, (c) => (style.highlight = c)),
    dim('Caption আঙুল দিয়ে টেনে যেখানে খুশি রাখুন। A = template-এর নিজের রং।'),
    dim('নিজের মতো Design — এগুলো মিলিয়ে একদম নতুন Template বানানো যায়'),
    dim('ব্যাকগ্রাউন্ড'),
    chips({ auto: 'Template অনুযায়ী', none: 'নেই', soft: 'Soft box', bar: 'Bottom bar', glass: 'Glass', paper: 'Paper' }, style.panel || 'auto', (v) => (style.panel = v === 'auto' ? undefined : v)),
    dim('Caption কীভাবে দেখাবে'),
    chips({ auto: 'Template অনুযায়ী', line: 'পুরো লাইন', word: 'শুধু active শব্দ', reveal: 'একটা একটা করে' }, style.mode || 'auto', (v) => (style.mode = v === 'auto' ? undefined : v)),
    dim('Glow (জ্বলজ্বলে আলো)'),
    chips({ auto: 'Template অনুযায়ী', off: 'বন্ধ', on: 'নিজের রং' }, style.glow === undefined ? 'auto' : style.glow === '' ? 'off' : 'on', (v) => (style.glow = v === 'auto' ? undefined : v === 'off' ? '' : (style.glow || '#22e7ff'))),
    ...(style.glow ? [colorRow('Glow রং', style.glow, (c) => (style.glow = c || '#22e7ff'))] : []),
    dim('Active শব্দে রঙিন Box'),
    chips({ auto: 'Template অনুযায়ী', off: 'বন্ধ', on: 'নিজের রং' }, style.wordBox === undefined ? 'auto' : style.wordBox === '' ? 'off' : 'on', (v) => (style.wordBox = v === 'auto' ? undefined : v === 'off' ? '' : (Array.isArray(style.wordBox) ? style.wordBox : ['#7c3aed', '#ec4899']))),
    ...(Array.isArray(style.wordBox) ? [
      colorRow('Box রং ১', style.wordBox[0], (c) => (style.wordBox = [c, style.wordBox[1]])),
      colorRow('Box রং ২', style.wordBox[1], (c) => (style.wordBox = [style.wordBox[0], c])),
    ] : []),
  ],
  anim: () => [
    dim('সাধারণ Animation (quick)'),
    chips(ANIMS, style.anim, (v) => (style.anim = v)),
    dim('Play চাপলে animation দেখা যাবে।'),
    dim('নিজের মতো Entry Animation — চালু করলে উপরের Animation আর কাজ করবে না'),
    chips({ off: 'বন্ধ (উপরের Animation চলবে)', on: 'চালু করুন' }, style.entryMotion ? 'on' : 'off', (v) => { style.entryMotion = v === 'on' ? (style.entryMotion || 'slide') : ''; }),
    ...(style.entryMotion ? [
      dim('কোথা থেকে আসবে (Direction)'),
      chips({ none: 'কোনো দিক না (শুধু Fade)', up: 'উপর থেকে', down: 'নিচ থেকে', left: 'বাম থেকে', right: 'ডান থেকে', zoom: 'Zoom in' }, style.entryDir || 'none', (v) => (style.entryDir = v)),
      dim('কীভাবে নড়বে (Motion)'),
      chips({ fade: 'Fade (soft)', slide: 'Slide (smooth)', fall: 'Fall (bounce)', fly: 'Fly (fast)', spin: 'Spin', pop: 'Pop' }, style.entryMotion, (v) => (style.entryMotion = v)),
      dim('কীভাবে আসবে'),
      chips({ line: 'পুরো লাইন একসাথে', word: 'একটা একটা শব্দ করে' }, style.entryStagger || 'line', (v) => (style.entryStagger = v)),
      slider('গতি (Speed)', style.entrySpeed || 1, 0.5, 2, 0.1, (v) => (style.entrySpeed = v)),
    ] : []),
  ],
  font: () => [
    chips({ auto: 'Template-এর font', ...FONTS, ...Object.fromEntries(fontLibrary.map((font) => [font.family, `${font.shared ? '★ ' : ''}${font.name}`])) }, style.font, (v) => (style.font = v)),
    ghost('+ Font upload করুন (.ttf / .otf)', () => { $('fontInput').dataset.shared = ''; $('fontInput').click(); }),
    dim('Admin font সবসময় library-র শুরুতে দেখানো হয়।'),
  ],
  title: () => [
    ghost('+ নতুন লেখা', () => { addLayer({ type: 'text', text: 'আপনার লেখা', size: 9, color: '#ffffff', bg: '', font: 'CsmHind' }); redo(); }),
    ...layerControls(['text']),
  ],
  sticker: () => [
    el('div', { className: 'chips' }, ...STICKERS.map((s) => el('button', { className: 'emoji', textContent: s, onclick: () => { addLayer({ type: 'emoji', text: s, size: 16, y: 0.18 }); redo(); } }))),
    el('div', { className: 'chips' }, ...Object.entries(BADGES).map(([k, [label]]) => el('button', { textContent: label, onclick: () => { addLayer({ type: 'badge', text: k, size: 7, y: 0.45 }); redo(); } }))),
    ghost('+ ছবি / logo', () => openPicker('image', pickImage)),
    ...layerControls(['emoji', 'badge', 'image']),
  ],
  music: () => [
    ghost(P.music ? `গান বদলান (${P.music.name})` : '+ গান বাছুন', () => $('musicInput').click()),
    ...(P.music ? [
      slider('গানের আওয়াজ', P.music.volume, 0, 1, 0.05, (v) => (P.music.volume = v)),
      el('label', { className: 'row' }, el('input', { type: 'checkbox', checked: P.music.duck, onchange: (e) => (P.music.duck = e.target.checked) }), el('span', { className: 'wide', textContent: 'কথা বলার সময় গান আস্তে হবে' })),
      ghost('গান সরান', () => { P.music = null; $('music').removeAttribute('src'); drawTimeline(); redo(); }),
    ] : []),
    slider('আসল আওয়াজ', P.edit.volume, 0, 2, 0.1, (v) => (P.edit.volume = v)),
  ],
  voice: () => [
    ghost(recorder ? '■ রেকর্ড বন্ধ করুন' : '● এই জায়গা থেকে রেকর্ড করুন', () => (recorder ? stopRecording() : startRecording())),
    ...P.voices.map((v, i) => el('div', { className: 'row' }, el('span', { textContent: `${clock(v.t)} (${v.buffer.duration.toFixed(1)}s)` }),
      el('input', { type: 'range', min: 0, max: 2, step: 0.1, value: v.volume, oninput: (e) => (v.volume = +e.target.value) }),
      el('button', { className: 'mini', textContent: '✕', onclick: () => { v.audio.pause(); P.voices.splice(i, 1); drawTimeline(); redo(); } }))),
    dim('রেকর্ডের সময় ভিডিওর আওয়াজ বন্ধ থাকবে।'),
  ],
  filter: () => [
    chips(Object.fromEntries(Object.entries(FILTERS).map(([k, v]) => [k, v[0]])), P.edit.filter, (v) => (v === 'enhance' ? enhanceNow() : (P.edit.filter = v))),
    ...(P.edit.filter === 'enhance' ? [slider('মাত্রা', P.edit.enhanceAmount, 0, 130, 5, (v) => (P.edit.enhanceAmount = v))] : []),
  ],
  adjust: () => [
    ...Object.entries(ADJUST).map(([k, label]) => slider(label, P.edit.adjust[k] || 0, k === 'vignette' || k === 'fade' ? 0 : -50, k === 'vignette' ? 100 : 50, 1, (v) => (P.edit.adjust[k] = v))),
    ghost('Reset', () => { P.edit.adjust = {}; redo(); }),
  ],
  trans: () => [
    dim('এই project-এর একমাত্র video clip-এ transition পুরো clip-জুড়ে প্রযোজ্য।'),
    dim('শুরুতে'), chips({ none: 'নেই', black: 'Fade (কালো)', white: 'Flash (সাদা)', zoom: 'Zoom in' }, P.edit.intro, (v) => { P.edit.intro = v; seekProjectTime(P.edit.start); vid.play(); }),
    dim('শেষে'), chips({ none: 'নেই', black: 'Fade (কালো)', white: 'Fade (সাদা)' }, P.edit.outro, (v) => { P.edit.outro = v; seekProjectTime(Math.max(P.edit.start, P.edit.end - 1.2)); vid.play(); }),
  ],
  trim: () => [
    dim(`রাখা হবে: ${clock(P.edit.start)} – ${clock(P.edit.end)}`),
    slider('শুরু', P.edit.start, 0, P.duration, 0.1, (v) => { P.edit.start = Math.min(v, P.edit.end - 1); seekProjectTime(P.edit.start, false); drawTimeline(); }),
    slider('শেষ', P.edit.end, 0, P.duration, 0.1, (v) => { P.edit.end = Math.max(v, P.edit.start + 1); seekProjectTime(P.edit.end - 0.01, false); drawTimeline(); }),
  ],
  speed: () => [
    chips({ 0.5: '0.5x', 0.75: '0.75x', 1: '1x', 1.25: '1.25x', 1.5: '1.5x', 2: '2x' }, P.edit.speed, (v) => (P.edit.speed = +v)),
    slider('আওয়াজ', P.edit.volume, 0, 2, 0.1, (v) => (P.edit.volume = v)),
  ],
  crop: () => [chips({ original: 'Original', '9:16': '9:16 Reels', '1:1': '1:1', '4:5': '4:5', '16:9': '16:9' }, P.edit.ratio, (v) => { P.edit.ratio = v; $('ratioLabel').textContent = v === 'original' ? 'Original' : v; fit(); })],
};
let panel = '';
function openPanel(name) {
  const keep = panel === name ? $('panelBody').scrollTop : 0;
  panel = name; $('panel').hidden = false;
  $('panelTitle').textContent = TOOLS[name][0];
  $('panelBody').replaceChildren(...PANELS[name]());
  $('panelBody').scrollTop = keep;
  [...$('tools').children].forEach((b) => b.classList.toggle('on', b.dataset.tool === name));
}
function closePanel() { panel = ''; $('panel').hidden = true; [...$('tools').children].forEach((b) => b.classList.remove('on')); }
$('closePanel').onclick = closePanel;
for (const [key, [label, ic]] of Object.entries(TOOLS)) {
  const b = el('button', { onclick: () => (key === 'ai' ? autoCaption() : openPanel(key)) });
  b.dataset.tool = key; b.innerHTML = icon(ic) + label; $('tools').append(b);
}

/* ---------- progress UI ও job wrapper ---------- */
let task = null; // { cancelled, nativeId? }
function progress(text, pct) {
  $('progress').hidden = false;
  $('ringbox').classList.toggle('spin', pct == null);
  $('ringbox').style.setProperty('--p', pct ?? 0);
  $('pct').textContent = pct == null ? '' : Math.round(pct) + '%';
  $('stage_text').textContent = text;
}
$('cancel').onclick = () => {
  if (task) {
    task.cancelled = true;
    if (task.nativeId && Media) Media.cancel({ id: task.nativeId }).catch(() => {});
  }
  task = null; $('progress').hidden = true;
};
async function job(fn) {
  if (task) return;
  const me = (task = { cancelled: false });
  vid.pause(); closePanel(); $('ringThumb').src = P.thumb;
  const check = (v) => { if (me.cancelled) throw new Error('cancel'); return v; };
  try { await fn(me, check); } catch (e) { if (!me.cancelled) toast('❌ ' + e.message); }
  if (task === me) { task = null; $('progress').hidden = true; }
}

/* ---------- AI Caption setup and transcription ---------- */
const CHUNK = 30;
const captionLanguages = [
  ['bn', 'বাংলা', 'Bangla'],
  ['en', 'English', 'English'],
  ['hinglish', 'Hinglish', 'হিন্দি কথা, English অক্ষর'],
  ['auto', 'Auto detect', 'ভাষা নিজে থেকে শনাক্ত করবে'],
];
let captionChoice = { lang: 'bn', engine: '', server: 0 };
let captionStep = 0;
const captionSteps = [
  { title: 'কোন ভাষায় caption চান?', hint: 'ভিডিওতে যে ভাষায় কথা বলা হয়েছে সেটি বেছে নিন।', choices: () => captionLanguages.map(([id, title, hint]) => ({ id, title, hint })) },
  { title: 'Caption engine বাছুন', hint: 'আপনার কাজের জন্য কোন service ব্যবহার হবে সেটি নির্বাচন করুন।', choices: () => [
    { id: 'gemini', title: 'Gemini', hint: `${geminiServerCount()}টি server${geminiServerCount() === 1 ? '' : ' আছে'} · উন্নত transcription`, disabled: !geminiServerCount() },
    { id: 'worker', title: 'Worker AI', hint: `${apiUrls().length}টি server${apiUrls().length === 1 ? '' : ' আছে'} · দ্রুত ও সহজ`, disabled: !apiUrls().length },
  ] },
  { title: 'একটি server বাছুন', hint: 'এই caption run-এ নির্বাচিত server-ই ব্যবহার হবে।', choices: () => {
    const count = captionChoice.engine === 'gemini' ? geminiServerCount() : apiUrls().length;
    return Array.from({ length: count }, (_, i) => ({
      id: String(i + 1), title: `Server ${i + 1}`,
      hint: captionChoice.engine === 'gemini' ? `Gemini API key ${i + 1}` : `Worker account ${i + 1}`,
    }));
  } },
];
function geminiServerCount() {
  const count = Number(window.GEMINI_SERVER_COUNT);
  return Number.isInteger(count) && count > 0 ? count : 0;
}
function renderCaptionStep() {
  const step = captionSteps[captionStep], options = step.choices();
  $('captionStepCount').textContent = `ধাপ ${captionStep + 1} / ${captionSteps.length}`;
  $('captionStepProgress').style.width = `${((captionStep + 1) / captionSteps.length) * 100}%`;
  $('captionStepTitle').textContent = step.title;
  $('captionStepHint').textContent = step.hint;
  $('captionSetupError').textContent = options.length ? '' : 'এই engine-এর কোনো server configured নেই।';
  $('captionChoices').replaceChildren(...options.map((option) => {
    const selected = captionStep === 0 ? captionChoice.lang === option.id
      : captionStep === 1 ? captionChoice.engine === option.id : String(captionChoice.server) === option.id;
    const button = el('button', { type: 'button', className: 'wizard-choice' + (selected ? ' selected' : ''), disabled: !!option.disabled, 'aria-pressed': String(selected) },
      el('span', { className: 'choice-mark', textContent: selected ? '✓' : '' }),
      el('span', { className: 'choice-copy' }, el('b', { textContent: option.title }), el('small', { textContent: option.hint })));
    button.onclick = () => {
      if (captionStep === 0) captionChoice.lang = option.id;
      else if (captionStep === 1) { captionChoice.engine = option.id; captionChoice.server = 0; }
      else captionChoice.server = Number(option.id);
      renderCaptionStep();
    };
    return button;
  }));
  $('captionBack').hidden = captionStep === 0;
  $('captionNext').textContent = captionStep === captionSteps.length - 1 ? 'Caption তৈরি করুন' : 'পরের ধাপ';
  $('captionNext').disabled = options.length === 0 || (captionStep === 0 && !captionChoice.lang)
    || (captionStep === 1 && !captionChoice.engine) || (captionStep === 2 && !captionChoice.server);
}
function openCaptionSetup() {
  captionChoice = { lang: captionChoice.lang || 'bn', engine: '', server: 0 };
  captionStep = 0;
  renderCaptionStep();
  $('captionSetup').hidden = false;
}
function closeCaptionSetup() { $('captionSetup').hidden = true; }
$('exportSetup').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') $('exportSetup').hidden = true;
});
$('templateClose').onclick = () => closeTemplateChooser();
$('templateBack').onclick = showTemplateCategories;
$('captionSetup').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeCaptionSetup();
});
$('captionClose').onclick = closeCaptionSetup;
$('captionBack').onclick = () => { if (captionStep > 0) { captionStep--; renderCaptionStep(); } };
$('captionNext').onclick = () => {
  if (captionStep < captionSteps.length - 1) {
    if (captionStep === 1) captionChoice.server = 0;
    captionStep++;
    renderCaptionStep();
    return;
  }
  const choice = { ...captionChoice };
  closeCaptionSetup();
  if (P.lines.length && !confirm('আগের caption মুছে নতুন বানাবে?')) return;
  runCaption(choice);
};
$('captionSetup').addEventListener('click', (e) => { if (e.target === $('captionSetup')) closeCaptionSetup(); });
function autoCaption() {
  if (!P.hasAudio) return toast('এই ভিডিওতে কোনো অডিও ট্র্যাক নেই');
  openCaptionSetup();
}
function runCaption(choice) {
  if (task) return toast('আগের কাজ শেষ হলে আবার চেষ্টা করুন');
  if (typeof beginCaptionRun === 'function') beginCaptionRun(`${choice.engine === 'gemini' ? 'Gemini' : 'Worker AI'} Server ${choice.server} · ${captionLanguages.find(([id]) => id === choice.lang)?.[1] || choice.lang}`);
  job(async (me, check) => {
    try {
      await generateCaptionRun(me, check, choice);
    } catch (e) {
      dlog(`Caption run ব্যর্থ: ${e.message}`);
      throw e;
    } finally {
      if (typeof endCaptionRun === 'function') endCaptionRun();
    }
  });
}
async function generateCaptionRun(me, check, choice) {
  dlog(`Caption run শুরু · ${choice.engine} Server ${choice.server} · ভাষা ${choice.lang}`);
  progress('প্রস্তুত হচ্ছে', null);
  const { path: dir } = check(await Media.ensureDir({ name: `audio-${P.job}` }));
  const lang = choice.lang, words = [], entries = clipLayout();
  const totalChunks = entries.filter((entry) => entry.clip.hasAudio !== false)
    .reduce((sum, entry) => sum + Math.max(1, Math.ceil(entry.duration / CHUNK)), 0);
  if (!totalChunks) throw new Error('কোনো video clip-এ audio track নেই');
  let chunkIndex = 0;
  for (const entry of entries) {
    if (entry.clip.hasAudio === false) {
      dlog(`Clip ${entry.index + 1} বাদ · audio track নেই`);
      continue;
    }
    const count = Math.max(1, Math.ceil(entry.duration / CHUNK));
    for (let i = 0; i < count; i++) {
      check();
      progress(`Caption তৈরি হচ্ছে (${chunkIndex + 1}/${totalChunks})`, (chunkIndex / totalChunks) * 100);
      const offset = i * CHUNK, chunkEnd = Math.min(entry.duration, offset + CHUNK);
      me.nativeId = newId();
      dlog(`Clip ${entry.index + 1}, অংশ ${i + 1}/${count}: audio extract শুরু`);
      const { path } = check(await Media.extractAudio({
        id: me.nativeId, src: entry.clip.path, dir, name: `a${chunkIndex}.m4a`,
        startMs: Math.round((entry.clip.in + offset) * 1000),
        endMs: Math.round((entry.clip.in + chunkEnd) * 1000),
      }));
      me.nativeId = null;
      const blob = check(await (await fetch(Cap.convertFileSrc(path))).blob());
      dlog(`অডিও ${Math.round(blob.size / 1024)} KB, server-এ পাঠানো হচ্ছে`);
      progress(`AI শুনছে (${chunkIndex + 1}/${totalChunks})`, ((chunkIndex + 0.5) / totalChunks) * 100);
      const result = check(await transcribeChunk(blob, lang, choice));
      for (const word of result.words || []) {
        const sourceS = entry.clip.in + offset + word.s, sourceE = entry.clip.in + offset + word.e;
        words.push({
          w: word.w, clipId: entry.clip.id, sourceS: +sourceS.toFixed(2), sourceE: +sourceE.toFixed(2),
          s: +(entry.start + offset + word.s).toFixed(2), e: +(entry.start + offset + word.e).toFixed(2),
        });
      }
      dlog(`Clip ${entry.index + 1}, অংশ ${i + 1}/${count} সম্পন্ন · ${result.words?.length ?? 0}টি শব্দ`);
      chunkIndex++;
    }
  }
  if (!words.length) throw new Error('কোনো কথা পাওয়া যায়নি');
  P.lines = [words];
  dlog(`Caption run সম্পন্ন · মোট ${words.length}টি শব্দ`);
  regroup(); openPanel('text');
}

/* ---------- font, ছবি, গান, voiceover ---------- */
$('fontInput').onchange = async () => {
  const file = $('fontInput').files[0];
  $('fontInput').value = '';
  if (!file) return;
  if (!/\.(ttf|otf)$/i.test(file.name) || file.size > 10e6) return toast('১০MB-এর ছোট .ttf বা .otf দিন');
  const shared = $('fontInput').dataset.shared === 'true';
  $('fontInput').dataset.shared = '';
  const id = newId(), family = `CsmUploaded${id}`;
  try {
    const face = new FontFace(family, await file.arrayBuffer());
    await face.load();
    document.fonts.add(face);
    if (P) {
      Object.assign(P, { fontId: id, fontBlob: file, fontName: file.name.replace(/\.\w+$/, '') });
      style.font = family; applyLook(); openPanel('font');
    }
  } catch { return toast('Font ফাইলটা পড়া যায়নি'); }
  try {
    const signed = await apiFetch('/api/fonts', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ op: 'sign', id, name: file.name, bytes: file.size, shared }),
    });
    const form = new FormData();
    Object.entries(signed.upload).forEach(([key, value]) => form.append(key, value));
    form.append('file', file);
    await new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open('POST', `https://api.cloudinary.com/v1_1/${signed.cloud}/raw/upload`);
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) toast(`Font upload হচ্ছে · ${Math.round(event.loaded / event.total * 100)}%`);
      };
      request.onerror = () => reject(new Error('Cloudinary-তে পৌঁছানো যায়নি'));
      request.onload = () => {
        if (request.status < 200 || request.status >= 300) return reject(new Error(`Cloudinary upload error ${request.status}`));
        resolve();
      };
      request.send(form);
    });
    const { font } = await apiFetch('/api/fonts', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ op: 'commit', id, name: file.name, shared }),
    });
    if (font.family !== family) throw new Error('Font family server-এ মেলেনি');
    await loadFontLibrary();
    toast(shared ? 'Admin font সব user-এর library-তে যোগ হয়েছে ✅' : 'Font আপনার library-তে স্থায়ীভাবে save হয়েছে ✅');
  } catch (error) {
    toast(`❌ Font local preview চলছে, কিন্তু cloud save হয়নি: ${error.message}`);
  }
};
async function pickImage(it) {
  try {
    const { path } = await Media.open({ uri: it.uri, slot: 'logo' });
    const src = new Image();
    src.src = Cap.convertFileSrc(path);
    await src.decode();
    const k = Math.min(1, 720 / Math.max(src.width, src.height));
    const c = el('canvas', { width: src.width * k, height: src.height * k });
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    const img = new Image();
    img.src = c.toDataURL();
    await img.decode();
    addLayer({ type: 'image', img, size: 24, x: 0.82, y: 0.12, start: P.edit.start });
    history.back(); setTimeout(() => openPanel('sticker'), 80);
  } catch (e) { toast('❌ ' + e.message); }
}
$('musicInput').onchange = async () => {
  const file = $('musicInput').files[0];
  $('musicInput').value = '';
  if (!file) return;
  if (file.size > 12e6) return toast('১২MB-এর ছোট গান দিন');
  try {
    const buffer = await decodeAudio(await file.arrayBuffer());
    P.music = { blob: file, buffer, name: file.name.slice(0, 24), volume: 0.35, duck: true };
    $('music').src = URL.createObjectURL(file);
    drawTimeline();
    openPanel('music');
  } catch { toast('গানটা পড়া যায়নি'); }
};

let recorder = null, recording = false;
async function startRecording() {
  if (recording) return;
  recording = true;
  const project = P;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    if (project !== P || screen !== 'editor') { stream.getTracks().forEach((x) => x.stop()); recording = false; return; }
    if (projectTime() >= P.edit.end - 0.3) seekProjectTime(P.edit.start, false);
    const t = Math.max(projectTime(), P.edit.start), chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((x) => x.stop());
      recorder = null; recording = false; vid.muted = false; vid.pause();
      try {
        const blob = new Blob(chunks, { type: chunks[0]?.type });
        const buffer = await decodeAudio(await blob.arrayBuffer());
        project.voices.push({ blob, t, buffer, volume: 1, audio: new Audio(URL.createObjectURL(blob)) });
      } catch { toast('রেকর্ডটা পড়া যায়নি'); }
      if (project === P) { drawTimeline(); if (panel === 'voice') openPanel('voice'); }
    };
    vid.muted = true; recorder.start(); vid.play(); openPanel('voice');
  } catch { recording = false; toast('মাইকের অনুমতি দিন'); }
}
function stopRecording() { if (recorder?.state === 'recording') recorder.stop(); }

/* ---------- export: canvas-এ আঁকা overlay + Media3 ---------- */
const RATIOS = { '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9 };
function targetSize(iw, ih, ratioKey, res) {
  let w = iw || 720, h = ih || 1280;
  if (RATIOS[ratioKey]) { const r = RATIOS[ratioKey]; w = Math.min(iw, ih * r); h = Math.min(ih, iw / r); }
  const k = res / Math.min(w, h);
  return [Math.max(2, Math.round((w * k) / 2) * 2), Math.max(2, Math.round((h * k) / 2) * 2)];
}
const base64Of = (blob) => new Promise((ok, fail) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] || '');
  r.onerror = fail;
  r.readAsDataURL(blob);
});
async function savePng(canvas, dir, name) {
  // toDataURL সাথে সাথে হয়; toBlob idle সময়ের অপেক্ষায় অনেক দেরি করতে পারে
  return (await Media.writeBytes({ dir, name, base64: canvas.toDataURL('image/png').split(',')[1] })).path;
}

/** text/sticker/vignette-এর পুরো-frame ছবি: যেখানে কিছু বদলায় শুধু সেখানেই নতুন */
async function layerCues(dir, width, height, start, end, check) {
  const canvas = el('canvas', { width, height }), ctx = canvas.getContext('2d');
  const points = [...new Set([start, end, ...P.layers.flatMap((l) => [l.start, l.end]).filter((t) => t > start && t < end)])].sort((a, b) => a - b);
  const cues = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const mid = (points[i] + points[i + 1]) / 2;
    ctx.clearRect(0, 0, width, height);
    drawVignette(ctx, width, height);
    const on = P.layers.filter((l) => !l.timelineHidden && mid >= l.start && mid <= l.end);
    for (const l of on) drawLayer(ctx, l, width, height);
    if (!on.length && !(P.edit.adjust.vignette > 0)) continue;
    cues.push({ s: Math.round((points[i] - start) * 1000), e: Math.round((points[i + 1] - start) * 1000), path: check(await savePng(canvas, dir, `l${i}.png`)) });
  }
  ctx.clearRect(0, 0, width, height);
  return { cues, blank: check(await savePng(canvas, dir, 'blank.png')) };
}

/** ওয়াটারমার্ক সবার ওপরে, পুরো ভিডিও জুড়ে */
async function markCues(dir, width, height, start, end, check) {
  await markLogo.decode().catch(() => {});
  const canvas = el('canvas', { width, height }), ctx = canvas.getContext('2d');
  const blank = check(await savePng(canvas, dir, 'markblank.png'));
  drawMark(ctx, width, height, P.wm);
  const path = check(await savePng(canvas, dir, 'mark.png'));
  return { cues: [{ s: 0, e: Math.round((end - start) * 1000) + 5000, path }], blank };
}

/** caption strip-এর ছবিগুলো (animation সহ) */
async function captionCues(dir, width, height, start, end, check) {
  if (P.design) return designCues(dir, width, height, start, end, check);
  const probe = el('canvas').getContext('2d');
  const band = bandHeight(probe, style, P.lines, width, height);
  const canvas = el('canvas', { width, height: band }), ctx = canvas.getContext('2d');
  const blank = check(await savePng(canvas, dir, 'capblank.png'));
  const frames = captionFrames(style, P.lines, start, end, P.edit.speed), cues = [];
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (i % 10 === 0) progress('Caption আঁকা হচ্ছে', (i / frames.length) * 100);
    ctx.clearRect(0, 0, width, band);
    drawCaption(ctx, style, f.line, f.t, width / 2, band / 2, width, height);
    cues.push({ s: f.s, e: f.e, path: check(await savePng(canvas, dir, `c${i}.png`)) });
  }
  // strip-এর কেন্দ্র frame-এর কোথায় বসবে (-1..1, ওপর = +1)
  return { cues, blank, x: style.x * 2 - 1, y: 1 - style.y * 2 };
}
/** JSON design: পুরো frame-এর ছবি, তাই যেকোনো জায়গায় text বসতে পারে */
async function designCues(dir, width, height, start, end, check) {
  const canvas = el('canvas', { width, height }), ctx = canvas.getContext('2d');
  const blank = check(await savePng(canvas, dir, 'capblank.png'));
  const frames = designFrames(P.design, P.lines, start, end, P.edit.speed, +$('fps').value), cues = [];
  const roto = needsMatte(P.design), groups = P.design.mode === 'auto' ? designGroups(P.design, P.lines) : null, playhead = projectTime();
  if (roto) await loadMatte();
  matte.canvas = null;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (i % 10 === 0) progress('Design আঁকা হচ্ছে', (i / frames.length) * 100);
    ctx.clearRect(0, 0, width, height);
    if (roto) {
      const at = start + (f.s + 0.5) / 1000;
      await grabFrame(at);
      updateMatte(width, height, videoTransform(videoFx(P.design, groups, at * 1000)));
    }
    drawSamples(ctx, f.samples, width, height);
    cues.push({ s: f.s, e: f.e, path: check(await savePng(canvas, dir, `c${i}.png`)) });
  }
  if (roto) seekProjectTime(playhead, false);
  return { cues, blank, x: 0, y: 0 };
}
function trackForClip(track, clipStart, clipEnd, editStart) {
  if (!track) return null;
  const shift = (clipStart - editStart) * 1000, limit = (clipEnd - clipStart) * 1000;
  return {
    ...track,
    cues: track.cues.flatMap((cue) => {
      const s = Math.max(shift, cue.s), e = Math.min(shift + limit, cue.e);
      return e > s ? [{ ...cue, s: Math.round(s - shift), e: Math.round(e - shift) }] : [];
    }),
  };
}

/** music/voiceover থাকলে পুরো audio এখানেই মিশিয়ে WAV বানায় */
async function buildAudio(me, dir, start, end, check) {
  const { speed, volume } = P.edit;
  const length = (end - start) / speed;
  const voices = P.voices.map((v) => ({ buffer: v.buffer, at: (v.t - start) / speed, volume: v.volume }))
    .filter((v) => v.at + v.buffer.duration > 0 && v.at < length);
  if (!P.music && !voices.length) return '';
  progress('Audio মেশানো হচ্ছে', null);
  const original = { segments: [] };
  if (volume > 0) {
    for (const entry of clipLayout()) {
      if (entry.clip.hasAudio === false) continue;
      const from = Math.max(start, entry.start), to = Math.min(end, entry.end);
      if (to <= from) continue;
      me.nativeId = newId();
      const sourceStart = entry.clip.in + from - entry.start, sourceEnd = entry.clip.in + to - entry.start;
      const { path } = check(await Media.extractAudio({
        id: me.nativeId, src: entry.clip.path, dir, name: `orig-${entry.index}.m4a`, hq: true, speed,
        startMs: Math.round(sourceStart * 1000), endMs: Math.round(sourceEnd * 1000),
      }));
      me.nativeId = null;
      original.segments.push({
        buffer: check(await decodeAudio(await (await fetch(Cap.convertFileSrc(path))).arrayBuffer())),
        at: (from - start) / speed, volume,
      });
    }
  }
  if (!original.segments.length) original.segments = null;
  const talk = [...P.lines.map((l) => [(l[0].s - start) / speed, (l[l.length - 1].e - start) / speed]), ...voices.map((v) => [v.at, v.at + v.buffer.duration])];
  const mixed = check(await mixAudio({ length, original: original.segments ? original : null, voices, music: P.music && { ...P.music, talk } }));
  let out = '', append = false;
  for (const chunk of wavChunks(mixed)) {
    out = check(await Media.writeBytes({ dir, name: 'mix.wav', base64: await base64Of(chunk), append })).path;
    append = true;
  }
  return out;
}

$('export').onclick = () => { $('exportSetup').hidden = false; };
$('exportClose').onclick = () => { $('exportSetup').hidden = true; };
$('exportSetup').addEventListener('click', (e) => { if (e.target === $('exportSetup')) $('exportSetup').hidden = true; });
$('exportStart').onclick = () => {
  $('exportSetup').hidden = true;
  job(async (me, check) => {
  stopRecording(); $('music').pause();
  progress('প্রস্তুত হচ্ছে', null);
  const [width, height] = targetSize(vid.videoWidth, vid.videoHeight, P.edit.ratio, +$('res').value);
  const dir = `render-${P.job}`;
  check(await Media.ensureDir({ name: dir }));
  const sample = P.lines.flat().map((w) => w.w).join(' ') + P.layers.map((l) => l.text || '').join(' ') || 'ক';
  const designFonts = P.design ? [...(P.design.items || P.design.slots), ...(P.design.decor || []), P.design.defaults, DESIGN_BASE].map((d) => d.font).filter(Boolean) : [];
  const designSample = (P.design?.items || []).map((d) => d.text).join(' ');
  await Promise.all([...designFonts.map((f) => document.fonts.load(fontStr(f, 40), designSample + sample))]);
  await Promise.all([look(style).font, 'CsmAnek', ...P.layers.map((l) => l.font || 'CsmHind')].map((f) => document.fonts.load(fontStr(f, 40), sample)));

  let { start, end } = P.edit;
  if (end - start < 0.5) { start = 0; end = P.duration; }
  const audio = await buildAudio(me, check((await Media.ensureDir({ name: `mix-${P.job}` })).path), start, end, check);
  const layers = await layerCues(dir, width, height, start, end, check);
  const captions = await captionCues(dir, width, height, start, end, check);
  const effects = videoSamples(P.design, P.lines, start, end, P.edit.speed, +$('fps').value);
  const mark = unlocked() ? null : await markCues(dir, width, height, start, end, check);
  const renderClips = clipLayout().flatMap((entry, index, entries) => {
    const from = Math.max(start, entry.start), to = Math.min(end, entry.end);
    if (to <= from) return [];
    return [{
      src: entry.clip.path,
      startMs: Math.round((entry.clip.in + from - entry.start) * 1000),
      endMs: Math.round((entry.clip.in + to - entry.start) * 1000),
      layers: trackForClip(layers, from, to, start),
      captions: trackForClip(captions, from, to, start),
      mark: trackForClip(mark, from, to, start),
      ...(effects && {
        motion: sliceSamples(effects.motion, Math.round((from - start) * 1000), Math.round((to - start) * 1000)),
        colors: sliceSamples(effects.colors, Math.round((from - start) * 1000), Math.round((to - start) * 1000)),
      }),
      intro: from <= start + 0.001 ? P.edit.intro : 'none',
      outro: to >= end - 0.001 ? P.edit.outro : 'none',
    }];
  });
  if (!renderClips.length) throw new Error('Export করার মতো video clip নেই');
  const { path: dst } = check(await Media.ensurePath({ dir, name: 'out.mp4' }));

  progress('Render হচ্ছে', 0);
  me.nativeId = newId();
  check(await Media.render({
    id: me.nativeId, src: P.path, clips: renderClips, dst, width, height, fps: +$('fps').value,
    startMs: Math.round(start * 1000), endMs: Math.round(end * 1000),
    speed: P.edit.speed, volume: P.edit.volume, matrix: columnMajor(gradeMatrix(P.edit)),
    intro: P.edit.intro, outro: P.edit.outro, introMs: INTRO_SEC * 1000, outroMs: OUTRO_SEC * 1000,
    layers, captions, audio, mark,
  }));
  me.nativeId = null;

  P.url = dst;
  $('doneThumb').src = P.thumb; $('save').disabled = false;
  show('done');
  });
};

$('save').onclick = async () => {
  $('save').disabled = true; $('ringThumb').src = P.thumb; $('cancel').hidden = true;
  progress('সেভ হচ্ছে', 0);
  const sub = await Media.addListener('progress', (e) => progress('সেভ হচ্ছে', e.percent));
  try {
    await Media.save({ url: P.url, name: `CSM_Caption_${Date.now()}.mp4` });
    toast('Gallery > Movies/CSMCaption-এ সেভ হয়েছে ✅');
  } catch (e) { toast('❌ ' + e.message); $('save').disabled = false; }
  sub.remove(); $('progress').hidden = true; $('cancel').hidden = false;
};

/* render-এর progress % */
Media?.addListener('renderProgress', (e) => { if (task) progress($('stage_text').textContent, e.percent); });

/* ---------- শুরু ---------- */
frame();
history.replaceState({ name: 'lock' }, '');
setSession(session);
if (session) {
  history.replaceState({ name: 'home' }, ''); show('home', false);
  refreshProfile().catch((error) => toast(`❌ ${error.message}`));
}
