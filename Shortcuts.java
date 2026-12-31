package com.csm.drive;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.os.Build;

import java.util.ArrayList;
import java.util.List;

/** Long-press the app icon: Gallery / Backup settings / Backup now. */
public class Shortcuts {
    static void register(Context c) {
        if (Build.VERSION.SDK_INT < 25) return;
        try {
            ShortcutManager sm = c.getSystemService(ShortcutManager.class);
            if (sm == null) return;
            List<ShortcutInfo> l = new ArrayList<>();
            l.add(new ShortcutInfo.Builder(c, "gallery").setShortLabel("Gallery").setLongLabel("CSM Gallery")
                    .setIcon(Icon.createWithResource(c, android.R.drawable.ic_menu_gallery))
                    .setIntent(new Intent(c, GalleryActivity.class).setAction(Intent.ACTION_VIEW)).build());
            l.add(new ShortcutInfo.Builder(c, "backup").setShortLabel("Backup").setLongLabel("Backup ও অ্যাপ লক সেটিংস")
                    .setIcon(Icon.createWithResource(c, android.R.drawable.ic_menu_preferences))
                    .setIntent(new Intent(c, BackupActivity.class).setAction(Intent.ACTION_VIEW).putExtra("settings", true)).build());
            l.add(new ShortcutInfo.Builder(c, "now").setShortLabel("এখনই Backup").setLongLabel("এখনই Backup শুরু করুন")
                    .setIcon(Icon.createWithResource(c, android.R.drawable.ic_menu_upload))
                    .setIntent(new Intent(c, BackupActivity.class).setAction(Intent.ACTION_VIEW).putExtra("run_now", true)).build());
            sm.setDynamicShortcuts(l);
        } catch (Exception ignored) { }
    }
}
