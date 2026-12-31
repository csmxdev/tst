/* CSM DRIVE — Android extras. Optional layer: the app works without it, but with it you get
   the native gallery viewer, native app-lock integration, login hand-off and blob downloads. */
(function () {
    var tries = 0;
    function csmPlugin(cap) {
        if (cap.Plugins && cap.Plugins.CsmBackup) return cap.Plugins.CsmBackup;
        if (typeof cap.registerPlugin === 'function') return cap.registerPlugin('CsmBackup');
        return new Proxy({}, { get: function (_, m) { return function (o) { return cap.nativePromise('CsmBackup', String(m), o || {}); }; } });
    }
    function isNative() {
        var cap = window.Capacitor;
        return !!(cap && cap.isNativePlatform && cap.isNativePlatform());
    }

    /* window.csmNativeCall('method', {opts}) -> Promise (rejects when not in the Android app) */
    window.csmNativeCall = function (method, opts) {
        if (!isNative()) return Promise.reject(new Error('not native'));
        try { return Promise.resolve(csmPlugin(window.Capacitor)[method](opts || {})); }
        catch (e) { return Promise.reject(e); }
    };

    /* In the Android app, tapping a photo opens the NATIVE viewer instead of the web lightbox */
    var wrapTries = 0;
    function wrapLightbox() {
        var f = window.openNexusLightbox;
        if (typeof f === 'function' && !f.__csmWrapped) {
            var w = function (id) {
                var args = arguments, self = this;
                if (!isNative()) return f.apply(self, args);
                window.csmNativeCall('openGallery', { id: String(id) }).catch(function () { f.apply(self, args); });
            };
            w.__csmWrapped = true;
            window.openNexusLightbox = w;
            return;
        }
        if (wrapTries++ < 50) setTimeout(wrapLightbox, 200);
    }
    wrapLightbox();

    function init(cap) {
        var B = csmPlugin(cap);
        function sendAuth(d) { try { B.setAuth(d); } catch (e) { console.warn('[native] setAuth', e); } }
        window.addEventListener('csm-auth', function (e) { sendAuth(e.detail); });
        if (window.__csmAuth) sendAuth(window.__csmAuth);

        document.addEventListener('click', async function (e) {
            var a = e.target.closest && e.target.closest('a[download][href^="blob:"]');
            if (!a) return;
            e.preventDefault(); e.stopPropagation();
            try {
                var blob = await (await fetch(a.href)).blob();
                var b64 = await new Promise(function (res, rej) {
                    var r = new FileReader();
                    r.onload = function () { res(String(r.result).split(',')[1]); };
                    r.onerror = rej; r.readAsDataURL(blob);
                });
                await B.saveFile({ name: a.download || 'file', mime: blob.type || 'application/octet-stream', base64: b64 });
                if (window.showToast) window.showToast('Saved to Downloads/CSM Drive', 'success');
            } catch (err) { if (window.showToast) window.showToast('Save failed: ' + (err.message || err), 'error'); }
        }, true);
    }
    function wait() {
        if (isNative()) return init(window.Capacitor);
        if (tries++ < 20) setTimeout(wait, 300);
    }
    wait();
})();
