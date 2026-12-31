const TEMPLATE_CATEGORIES = [
  { id: 'music', title: 'Music Reel', detail: 'গানের সঙ্গে ছোট lyric edit' },
  { id: 'long-music', title: 'Long Music Video', detail: 'লম্বা গান ও cinematic caption' },
  { id: 'short', title: 'Short / Reel', detail: 'দ্রুত, চোখে পড়ে এমন caption' },
  { id: 'status', title: 'Status', detail: 'পরিষ্কার mobile status style' },
  { id: 'community', title: 'আমার ও Community', detail: 'নিজের cloud template ও সবার design' },
];

const STARTER_TEMPLATES = [
  { id: 'preset-music-pulse', category: 'music', name: 'Lyric Pulse', description: 'প্রতি শব্দে bold highlight', style: { template: 'oneword', font: 'CsmAnek', size: 10, x: 0.5, y: 0.76, per: 2, anim: 'pop', stroke: 0.18, strokeColor: '#000000', shadow: 0.1 }, edit: { ratio: '9:16', intro: 'zoom', outro: 'black' } },
  { id: 'preset-music-glow', category: 'music', name: 'Neon Lyrics', description: 'রঙিন music-reel look', style: { template: 'neon', font: 'CsmBaloo', size: 9, x: 0.5, y: 0.78, per: 3, anim: 'fade', stroke: 0.1, strokeColor: '#17102c' }, edit: { ratio: '9:16', intro: 'black', outro: 'black' } },
  { id: 'preset-long-cinema', category: 'long-music', name: 'Cinema Lyrics', description: 'শান্ত, পড়তে আরামদায়ক caption', style: { template: 'cinema', font: 'CsmTiro', size: 7, x: 0.5, y: 0.8, per: 5, anim: 'fade', stroke: 0.08, strokeColor: '#000000' }, edit: { ratio: 'original', intro: 'black', outro: 'black' } },
  { id: 'preset-long-elegant', category: 'long-music', name: 'Soft Story', description: 'soft font ও smooth transition', style: { template: 'elegant', font: 'CsmSerif', size: 7, x: 0.5, y: 0.78, per: 5, anim: 'slide', stroke: 0.04, strokeColor: '#000000' }, edit: { ratio: 'original', intro: 'white', outro: 'black' } },
  { id: 'preset-short-bold', category: 'short', name: 'Bold Hook', description: 'ঝটপট short-form caption', style: { template: 'hormozi', font: 'CsmAnek', size: 11, x: 0.5, y: 0.76, per: 3, anim: 'pop', stroke: 0.2, strokeColor: '#000000' }, edit: { ratio: '9:16', intro: 'zoom', outro: 'black' } },
  { id: 'preset-short-beast', category: 'short', name: 'Bright Energy', description: 'উজ্জ্বল রং ও bounce animation', style: { template: 'beast', font: 'CsmBaloo', size: 10, x: 0.5, y: 0.74, per: 3, anim: 'bounce', stroke: 0.24, strokeColor: '#000000' }, edit: { ratio: '9:16', intro: 'zoom', outro: 'black' } },
  { id: 'preset-status-clean', category: 'status', name: 'Clean Status', description: 'সহজে পড়া যায়, screen-safe placement', style: { template: 'clean', font: 'CsmHind', size: 8, x: 0.5, y: 0.72, per: 4, anim: 'fade', stroke: 0.06, strokeColor: '#000000' }, edit: { ratio: '9:16', intro: 'black', outro: 'black' } },
  { id: 'preset-status-paper', category: 'status', name: 'Paper Note', description: 'নরম রংয়ের status caption', style: { template: 'paper', font: 'CsmAtma', size: 8, x: 0.5, y: 0.75, per: 4, anim: 'pop', stroke: 0.04, strokeColor: '#ffffff' }, edit: { ratio: '9:16', intro: 'white', outro: 'black' } },
];
