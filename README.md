# CSM Drive — Android app (ওয়েব কোড অ্যাপের ভেতরেই বান্ডল করা)

এই ভার্সনে ওয়েব কোড (`www/` ফোল্ডার) **APK-র ভেতরেই** আছে — সাইট থেকে লোড হয় না, তাই ক্যাশ/Service Worker-এর
কোনো ঝামেলা নেই। নেটিভ Auto Backup সবসময় আছে।

## APK বানানো
1. এই ফোল্ডারের সব ফাইল (`.github` সহ) GitHub repo-তে আপলোড করুন।
2. Actions → "Build APK" → Run workflow → শেষে Artifacts থেকে `app-debug.apk` ইনস্টল করুন।
   (আগের অ্যাপ থাকলে আগে আনইনস্টল করুন।)

## ওয়েব UI বদলালে
`www/` ফোল্ডারের ফাইল replace করে আবার Run workflow। (ওয়েবসাইটের GitHub Pages আলাদা, সেটা আগের মতোই চলবে।)

## ব্যবহার
Settings → Auto Backup → Albums বাছুন → Save। তারপর Battery: Unrestricted + Auto-start চালু করুন।

## Worker
নতুন `driver-worker.js` Cloudflare-এ দিন (অ্যাপের origin `https://localhost` অনুমোদিত)। `MASTER_KEY` secret থাকতে হবে।
Firebase Web API key-তে referrer সীমা থাকলে `https://localhost/*` যোগ করুন।
