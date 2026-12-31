import { registerPlugin } from '@capacitor/core';

const GitHubBrowser = registerPlugin('GitHubBrowser');
const status = document.querySelector('#status');
const desktopButton = document.querySelector('#desktop');
const zoomInput = document.querySelector('#zoom');
const zoomValue = document.querySelector('#zoom-value');

async function run(action) {
  try {
    await action();
    status.hidden = true;
  } catch (error) {
    status.hidden = false;
    status.textContent = error instanceof Error ? error.message : 'GitHub could not be opened.';
  }
}

document.querySelector('#back').addEventListener('click', () => run(() => GitHubBrowser.back()));
document.querySelector('#forward').addEventListener('click', () => run(() => GitHubBrowser.forward()));
document.querySelector('#reload').addEventListener('click', () => run(() => GitHubBrowser.reload()));
document.querySelector('#passkey').addEventListener('click', () => run(() => GitHubBrowser.openPasskeySignIn()));

desktopButton.addEventListener('click', async () => {
  const enabled = desktopButton.getAttribute('aria-pressed') !== 'true';
  await run(() => GitHubBrowser.setDesktop({ enabled }));
  desktopButton.setAttribute('aria-pressed', String(enabled));
});

zoomInput.addEventListener('input', () => {
  const percent = Number(zoomInput.value);
  zoomValue.value = `${percent}%`;
  run(() => GitHubBrowser.setZoom({ percent }));
});

async function start() {
  const splash = document.querySelector('#launch-splash');
  const splashStartedAt = performance.now();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const splashDuration = reducedMotion ? 180 : 1650;
  let settings;
  let startupError;

  try {
    settings = await GitHubBrowser.getSettings();
    desktopButton.setAttribute('aria-pressed', String(settings.desktop));
    zoomInput.value = String(settings.zoom);
    zoomValue.value = `${settings.zoom}%`;
  } catch (error) {
    startupError = error;
  }

  const remaining = splashDuration - (performance.now() - splashStartedAt);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
  splash.classList.add('is-leaving');
  await new Promise((resolve) => setTimeout(resolve, 450));
  splash.hidden = true;

  if (startupError) {
    status.hidden = false;
    status.textContent = startupError instanceof Error ? startupError.message : 'GitHub could not be opened.';
    return;
  }

  try {
    await GitHubBrowser.open({ url: 'https://github.com' });
    status.hidden = true;
  } catch (error) {
    status.hidden = false;
    status.textContent = error instanceof Error ? error.message : 'GitHub could not be opened.';
  }
}

start();
