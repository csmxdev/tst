(() => {
  const splash = document.getElementById('launchSplash');
  if (!splash) return;
  const started = performance.now();
  let closing = false;
  const dismiss = () => {
    if (closing) return;
    closing = true;
    setTimeout(() => {
      splash.classList.add('is-leaving');
      setTimeout(() => splash.remove(), 520);
    }, Math.max(0, 1400 - (performance.now() - started)));
  };
  if (document.readyState === 'complete') dismiss();
  else window.addEventListener('load', dismiss, { once: true });
  setTimeout(dismiss, 5000);
})();
