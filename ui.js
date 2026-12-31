// ডিজাইন সেটিংস: ফোনেই সেভ থাকে
(() => {
  const def = { s: 1, ic: 1, glass: 0.09, blur: 18, round: 1 };
  const themes = { navy: ['#090d18', '#647cff', '#22c9d6'], ocean: ['#07141c', '#348bff', '#51d6bd'], violet: ['#100d1c', '#9b6cff', '#ef75ba'] };
  let ui = { ...def };
  try { Object.assign(ui, JSON.parse(localStorage.getItem('ui') || '{}')); } catch {}
  let theme = localStorage.getItem('theme') || 'navy';
  const inputs = document.querySelectorAll('[data-ui]');
  const apply = () => {
    for (const k in def) document.documentElement.style.setProperty('--' + k, ui[k] + (k === 'blur' ? 'px' : ''));
    inputs.forEach((i) => (i.value = ui[i.dataset.ui]));
  };
  const applyTheme = () => {
    const [bg, a, b] = themes[theme] || themes.navy;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.setProperty('--bg', bg);
    document.documentElement.style.setProperty('--a', a);
    document.documentElement.style.setProperty('--b', b);
    document.querySelectorAll('[data-theme]').forEach((button) => button.classList.toggle('active', button.dataset.theme === theme));
  };
  const save = () => { try { localStorage.setItem('ui', JSON.stringify(ui)); } catch {} };
  document.querySelectorAll('[data-theme]').forEach((button) => {
    button.onclick = () => { theme = button.dataset.theme; localStorage.setItem('theme', theme); applyTheme(); };
  });
  inputs.forEach((i) => (i.oninput = () => { ui[i.dataset.ui] = +i.value; apply(); save(); }));
  document.getElementById('uiReset').onclick = () => { ui = { ...def }; apply(); save(); };
  apply(); applyTheme();
})();
