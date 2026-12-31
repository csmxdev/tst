// ওয়াটারমার্ক: সঠিক PIN (Worker যাচাই করে) না দেওয়া পর্যন্ত থাকবে
const markLogo = new Image(); markLogo.src = 'icon.png';
const unlocked = () => !!session && store.get('nowm') === session.email;

/** corner: 0 ওপর-বাম, 1 ওপর-ডান, 2 নিচ-বাম, 3 নিচ-ডান */
function drawMark(ctx, w, h, corner) {
  const px = Math.min(w, h) * 0.026, ic = px * 2, pad = px * 0.35, bh = ic + pad * 2, m = px * 1.2;
  ctx.save(); ctx.textBaseline = 'middle';
  ctx.font = `800 ${px}px system-ui, sans-serif`;
  const bw = Math.max(ctx.measureText('CSM Editor').width, px * 4) + ic + pad * 2 + px * 1.3;
  const x = corner % 2 ? w - bw - m : m, y = corner > 1 ? h - bh - m : m;
  const g = ctx.createLinearGradient(x, y, x + bw, y);
  g.addColorStop(0, 'rgba(124,58,237,.85)'); g.addColorStop(1, 'rgba(10,10,20,.55)');
  ctx.beginPath(); ctx.roundRect(x, y, bw, bh, px * 0.8); ctx.fillStyle = g; ctx.fill();
  if (markLogo.complete && markLogo.naturalWidth) ctx.drawImage(markLogo, x + pad, y + pad, ic, ic);
  const tx = x + pad + ic + px * 0.6;
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = `500 ${px * 0.65}px system-ui, sans-serif`; ctx.fillText('MADE WITH', tx, y + bh * 0.32);
  ctx.fillStyle = '#fff'; ctx.font = `800 ${px}px system-ui, sans-serif`; ctx.fillText('CSM Editor', tx, y + bh * 0.68);
  ctx.restore();
  return { x, y, w: bw, h: bh };
}

function askPin() {
  if (document.getElementById('pinbox')) return;
  vid.pause();
  const box = document.createElement('div'); box.id = 'pinbox';
  box.innerHTML = '<div><b>ওয়াটারমার্ক সরাতে PIN দিন</b><input type="password" inputmode="numeric" maxlength="6" placeholder="6 সংখ্যার PIN" autocomplete="off"><p class="err"></p><button class="primary small">ঠিক আছে</button><button class="ghost small">বাতিল</button></div>';
  document.body.append(box);
  const input = box.querySelector('input'), msg = box.querySelector('p'), [ok, cancel] = box.querySelectorAll('button');
  cancel.onclick = () => box.remove();
  ok.onclick = async () => {
    if (!/^\d{6}$/.test(input.value)) return (msg.textContent = '6 সংখ্যার PIN দিন');
    ok.disabled = true; msg.textContent = '';
    try {
      await apiFetch('/api/unlock', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: input.value }),
      });
      store.set('nowm', session.email); box.remove(); toast('ওয়াটারমার্ক সরানো হয়েছে ✅');
    } catch (e) { msg.textContent = e.message; ok.disabled = false; }
  };
  input.focus();
}
