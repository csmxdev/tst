package com.csm.drive;

import android.net.Uri;

/** One file waiting to be backed up (either a MediaStore item or a shared/queued file). */
class Item {
    String key;        // dedupe key (media items)
    Uri uri;           // media item
    String path;       // queued (shared) file in app cache
    String name;       // display name incl. extension
    String mime;
    long size;
    long takenMs;
    long queueId = -1; // >=0 for queued items
}
