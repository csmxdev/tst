#!/usr/bin/env python3
"""Run after `npx cap add android`: copies native Java files, patches manifest + gradle."""
import re, shutil, pathlib, sys

root = pathlib.Path(__file__).resolve().parent.parent
app = root / 'android' / 'app'
pkg_dir = app / 'src' / 'main' / 'java' / 'com' / 'csm' / 'drive'
pkg_dir.mkdir(parents=True, exist_ok=True)

# 1) native sources (MainActivity.java replaces the generated one)
for f in (root / 'native').glob('*.java'):
    shutil.copy(f, pkg_dir / f.name)
print('copied', len(list((root / 'native').glob('*.java'))), 'java files')

# 2) manifest
mf = app / 'src' / 'main' / 'AndroidManifest.xml'
x = mf.read_text(encoding='utf8')
if 'xmlns:tools' not in x:
    x = x.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ', 1)
perms = [
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />',
    '<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />',
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />',
    '<uses-permission android:name="android.permission.USE_BIOMETRIC" />',
]
add = '\n    '.join(p for p in perms if p.split('"')[1] not in x)
if add:
    x = x.replace('<application', add + '\n\n    <application', 1)
if 'largeHeap' not in x:
    x = x.replace('<application', '<application android:largeHeap="true"', 1)
if 'BackupActivity' not in x:
    x = x.replace('</application>',
        '    <activity android:name="com.csm.drive.BackupActivity" android:exported="true"\n'
        '        android:label="CSM Backup" android:launchMode="singleTop"\n'
        '        android:theme="@android:style/Theme.DeviceDefault.NoActionBar">\n'
        '        <intent-filter>\n'
        '            <action android:name="android.intent.action.MAIN" />\n'
        '            <category android:name="android.intent.category.LAUNCHER" />\n'
        '        </intent-filter>\n'
        '    </activity>\n    </application>', 1)
if 'GalleryActivity' not in x:
    x = x.replace('</application>',
        '    <activity android:name="com.csm.drive.GalleryActivity" android:exported="false"\n'
        '        android:label="CSM Drive" android:launchMode="singleTop"\n'
        '        android:configChanges="orientation|screenSize|keyboardHidden"\n'
        '        android:theme="@android:style/Theme.DeviceDefault.NoActionBar" />\n    </application>', 1)
if 'SystemForegroundService' not in x:
    x = x.replace('</application>',
        '    <service android:name="androidx.work.impl.foreground.SystemForegroundService"\n'
        '        android:foregroundServiceType="dataSync" tools:node="merge" />\n    </application>', 1)
if 'BackupService' not in x:
    x = x.replace('</application>',
        '    <service android:name="com.csm.drive.BackupService" android:exported="false"\n'
        '        android:foregroundServiceType="dataSync" />\n'
        '    <receiver android:name="com.csm.drive.BootReceiver" android:exported="true">\n'
        '        <intent-filter>\n'
        '            <action android:name="android.intent.action.BOOT_COMPLETED" />\n'
        '            <action android:name="android.intent.action.LOCKED_BOOT_COMPLETED" />\n'
        '            <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />\n'
        '            <action android:name="android.intent.action.QUICKBOOT_POWERON" />\n'
        '        </intent-filter>\n'
        '    </receiver>\n    </application>', 1)
# Capacitor's web MainActivity is no longer an entry point: strip its launcher/share filters so
# the web page can never show up. Only the native BackupActivity (login → gallery) launches.
import re as _re
x = _re.sub(r'(<activity\b[^>]*\.MainActivity\b[^>]*?)(/>|>.*?</activity>)',
            '<activity android:name=".MainActivity" android:exported="false" android:theme="@android:style/Theme.DeviceDefault.NoActionBar" />',
            x, count=1, flags=_re.S)
if 'ShareActivity' not in x:
    x = x.replace('</application>',
        '''    <activity android:name="com.csm.drive.ShareActivity" android:exported="true"
        android:theme="@android:style/Theme.Translucent.NoTitleBar" android:excludeFromRecents="true"
        android:noHistory="true" android:taskAffinity="">
        <intent-filter>
            <action android:name="android.intent.action.SEND" />
            <category android:name="android.intent.category.DEFAULT" />
            <data android:mimeType="image/*" />
            <data android:mimeType="video/*" />
        </intent-filter>
        <intent-filter>
            <action android:name="android.intent.action.SEND_MULTIPLE" />
            <category android:name="android.intent.category.DEFAULT" />
            <data android:mimeType="image/*" />
            <data android:mimeType="video/*" />
        </intent-filter>
    </activity>
    <receiver android:name="com.csm.drive.BackupControlReceiver" android:exported="false" />
    </application>''', 1)
mf.write_text(x, encoding='utf8')


# FileProvider (share / open decrypted files). Capacitor normally ships one; add it only if missing.
x = mf.read_text(encoding='utf8')
if 'fileprovider' not in x:
    x = x.replace('</application>',
        '    <provider android:name="androidx.core.content.FileProvider" android:authorities="${applicationId}.fileprovider"\n'
        '        android:exported="false" android:grantUriPermissions="true">\n'
        '        <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/csm_file_paths" />\n'
        '    </provider>\n    </application>', 1)
    mf.write_text(x, encoding='utf8')
    xd = app / 'src' / 'main' / 'res' / 'xml'
    xd.mkdir(parents=True, exist_ok=True)
    (xd / 'csm_file_paths.xml').write_text('<?xml version="1.0" encoding="utf-8"?>\n<paths><cache-path name="all" path="." /></paths>\n', encoding='utf8')

# 3) gradle deps
g = app / 'build.gradle'
t = g.read_text(encoding='utf8')
if 'work-runtime' not in t:
    t = t.replace('dependencies {',
        'dependencies {\n    implementation "androidx.work:work-runtime:2.9.0"\n'
        '    implementation "androidx.security:security-crypto:1.1.0-alpha06"\n'
        '    implementation "cz.adaptech.tesseract4android:tesseract4android:4.9.0"\n'
        '    implementation "androidx.recyclerview:recyclerview:1.3.2"\n'
        '    implementation "androidx.viewpager:viewpager:1.0.0"', 1)
g.write_text(t, encoding='utf8')

# 3b) JitPack repo (Tesseract4Android is only published there)
# The jitpack repo must go in the dependencyResolutionManagement one, or
# Gradle will never look there when resolving tesseract4android.
sg = root / 'android' / 'settings.gradle'
st = sg.read_text(encoding='utf8')
if 'jitpack.io' not in st:
    jitpack_line = '        maven { url "https://jitpack.io" }\n'
    if 'dependencyResolutionManagement' in st:
        # insert right after the repositories { that belongs to
        # dependencyResolutionManagement, not the one in pluginManagement
        new_st, n = re.subn(
            r'(dependencyResolutionManagement\s*\{[^}]*?repositories\s*\{\n)',
            r'\1' + jitpack_line,
            st,
            count=1,
            flags=re.S,
        )
        if n == 1:
            st = new_st
        else:
            # fallback: couldn't match the expected shape, append a new block
            st += ('\ndependencyResolutionManagement {\n'
                   '    repositories {\n' + jitpack_line + '    }\n}\n')
    else:
        # no centralized repo management at all -> add project-level repos
        # to the root build.gradle instead (older Capacitor template)
        bg = root / 'android' / 'build.gradle'
        bt = bg.read_text(encoding='utf8')
        if 'jitpack.io' not in bt:
            bt, n = re.subn(
                r'(allprojects\s*\{[^}]*?repositories\s*\{\n)',
                r'\1' + jitpack_line,
                bt,
                count=1,
                flags=re.S,
            )
            bg.write_text(bt, encoding='utf8')
            print('patched root build.gradle (allprojects) with jitpack')
        st = None
    if st is not None:
        sg.write_text(st, encoding='utf8')
        print('patched settings.gradle with jitpack')

# 3c) fixed debug signing key: new APKs update OVER the old app (login, folders, settings are kept)
ks_src = root / 'scripts' / 'csm-debug.keystore'
if ks_src.exists():
    shutil.copy(ks_src, app / 'csm-debug.keystore')
    t = g.read_text(encoding='utf8')
    if 'csm-debug.keystore' not in t:
        t += ('\nandroid {\n    signingConfigs {\n        debug {\n'
              '            storeFile file("csm-debug.keystore")\n'
              '            storePassword "android"\n            keyAlias "androiddebugkey"\n            keyPassword "android"\n'
              '        }\n    }\n}\n')
        g.write_text(t, encoding='utf8')
        print('fixed debug keystore applied')

print('patched manifest + gradle')


# 4) app icon from the repo's icon/ folder (replace icon/icon.png on GitHub to change it)
def apply_icon():
    src = root / 'icon' / 'icon.png'
    if not src.exists():
        print('no icon/icon.png - keeping default icon'); return
    try:
        from PIL import Image, ImageDraw
    except Exception as e:
        print('Pillow missing, icon not applied:', e); return
    res = app / 'src' / 'main' / 'res'
    base = Image.open(src).convert('RGBA')
    fg_src = root / 'icon' / 'foreground.png'
    fg = Image.open(fg_src).convert('RGBA') if fg_src.exists() else None
    bgf = root / 'icon' / 'background.txt'
    if bgf.exists() and bgf.read_text().strip():
        bg_hex = bgf.read_text().strip().split()[0]
    else:
        r, g_, b_, _ = base.getpixel((6, 6))
        bg_hex = '#%02X%02X%02X' % (r, g_, b_)
    dens = {'mdpi': (48, 108), 'hdpi': (72, 162), 'xhdpi': (96, 216), 'xxhdpi': (144, 324), 'xxxhdpi': (192, 432)}
    for d, (leg, ad) in dens.items():
        out = res / ('mipmap-' + d)
        out.mkdir(parents=True, exist_ok=True)
        sq = base.resize((leg, leg), Image.LANCZOS)
        sq.save(out / 'ic_launcher.png')
        mask = Image.new('L', (leg * 4, leg * 4), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, leg * 4 - 1, leg * 4 - 1), fill=255)
        mask = mask.resize((leg, leg), Image.LANCZOS)
        rd = Image.new('RGBA', (leg, leg), (0, 0, 0, 0)); rd.paste(sq, (0, 0), mask)
        rd.save(out / 'ic_launcher_round.png')
        canvas = Image.new('RGBA', (ad, ad), (0, 0, 0, 0))
        inner = int(ad * (1.0 if fg else 0.62))
        art = (fg if fg else base).resize((inner, inner), Image.LANCZOS)
        canvas.paste(art, ((ad - inner) // 2, (ad - inner) // 2), art)
        canvas.save(out / 'ic_launcher_foreground.png')
    vals = res / 'values'
    vals.mkdir(parents=True, exist_ok=True)
    (vals / 'ic_launcher_background.xml').write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">%s</color>\n</resources>\n' % bg_hex, encoding='utf8')
    # adaptive icon xml (API 26+) so the foreground/background files above are actually used
    any26 = res / 'mipmap-anydpi-v26'
    any26.mkdir(parents=True, exist_ok=True)
    xml = ('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
           '    <background android:drawable="@color/ic_launcher_background"/>\n'
           '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n')
    (any26 / 'ic_launcher.xml').write_text(xml, encoding='utf8')
    (any26 / 'ic_launcher_round.xml').write_text(xml, encoding='utf8')
    # drop drawable-based foreground that Capacitor ships, if any, so it cannot shadow ours
    for f in list(res.glob('drawable*/ic_launcher_foreground.xml')):
        f.unlink()
    print('app icon applied, bg', bg_hex)

apply_icon()
