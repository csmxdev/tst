// প্রথমবার ব্যবহারে প্রতিটা বোতাম দেখিয়ে দেওয়ার গাইড
(() => {
  const tool = (k, text) => [`#tools [data-tool="${k}"]`, text];
  const STEPS = {
    home: [
      ['#newProject', 'নতুন কাজ শুরু করতে এখানে চাপুন, তারপর ভিডিও বাছুন।'],
      ['#openSettings', 'সেটিংস: বোতাম ও আইকনের সাইজ, কাচের ডিজাইন, account আর developer contact।'],
    ],
    editor: [
      ['#editor [data-back]', 'আগের স্ক্রিনে ফিরে যান।'],
      ['#lang', 'ভিডিওর ভাষা বাছুন। হিন্দি উচ্চারণ ইংরেজি অক্ষরে চাইলে Hinglish।'],
      tool('ai', 'ভিডিওর কথা শুনে নিজে থেকে caption বানায়।'),
      tool('text', 'Caption-এর লেখা ঠিক করুন বা নতুন লাইন যোগ করুন।'),
      tool('style', 'Caption-এর template, রং, সাইজ, gap, border আর shadow।'),
      tool('anim', 'Caption কীভাবে আসবে সেই animation।'),
      tool('font', 'Font বদলান বা নিজের font যোগ করুন।'),
      tool('title', 'ভিডিওর ওপর আলাদা লেখা বসান।'),
      tool('sticker', 'Sticker বা ছবি বসান।'),
      tool('music', 'গান বা music যোগ করুন।'),
      tool('voice', 'নিজের কণ্ঠ record করুন।'),
      tool('filter', 'ভিডিওতে রঙের filter দিন।'),
      tool('adjust', 'আলো, রং ইত্যাদি নিজে কম-বেশি করুন।'),
      tool('trans', 'শুরু ও শেষের transition।'),
      tool('trim', 'ভিডিওর শুরু বা শেষ কেটে ফেলুন।'),
      tool('speed', 'ভিডিওর গতি আর আওয়াজ।'),
      tool('crop', 'ভিডিওর আকার (Reels, বর্গ ইত্যাদি)।'),
      ['#play', 'ভিডিও চালান বা থামান।'],
      ['#mute', 'আওয়াজ বন্ধ বা চালু।'],
      ['#timeline', 'টেনে সামনে-পেছনে যান। Caption-এর ঘরে চাপ দিয়ে সময় ঠিক করুন।'],
      ['#stage', 'Caption টেনে সরান, দুই আঙুলে zoom করুন, চেপে ধরলে সেটিং।'],
      ['#export', 'কাজ শেষে ভিডিও তৈরি করুন।'],
    ],
  };
  const seen = (k) => { try { return localStorage.getItem('guide-' + k); } catch { return ''; } };
  const done = (k) => { try { localStorage.setItem('guide-' + k, '1'); } catch {} };
  let box = null;

  function close() { box?.remove(); box = null; }
  function start(name) {
    close();
    if (seen(name)) return;
    const steps = STEPS[name];
    box = document.createElement('div'); box.id = 'guide';
    box.innerHTML = '<i></i><div><p></p><small></small><button class="ghost small">বাদ দিন</button><button class="primary small">পরেরটা</button></div>';
    document.body.append(box);
    const [ring, card] = box.children, [skip, next] = card.querySelectorAll('button');
    let n = 0;
    const draw = () => {
      const target = document.querySelector(steps[n][0]);
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = target.getBoundingClientRect();
      Object.assign(ring.style, { left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
      card.querySelector('p').textContent = steps[n][1];
      card.querySelector('small').textContent = `${n + 1}/${steps.length}`;
      next.textContent = n === steps.length - 1 ? 'বুঝেছি' : 'পরেরটা';
      // বোতাম নিচে থাকলে লেখা ওপরে, ওপরে থাকলে নিচে
      const below = r.top + r.height / 2 < innerHeight / 2;
      card.style.top = below ? r.bottom + 16 + 'px' : '';
      card.style.bottom = below ? '' : innerHeight - r.top + 16 + 'px';
    };
    skip.onclick = () => { done(name); close(); };
    next.onclick = () => { if (++n < steps.length) draw(); else { done(name); close(); } };
    setTimeout(draw, 300); // স্ক্রিনের animation শেষ হওয়ার পর
  }
  for (const name in STEPS) {
    const screenEl = document.getElementById(name);
    new MutationObserver((m) => {
      const was = m[0].oldValue !== null, hidden = screenEl.hidden;
      if (was && !hidden) start(name);
      else if (!was && hidden) close();
    }).observe(screenEl, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
    if (!screenEl.hidden) start(name);
  }
})();
