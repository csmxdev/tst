package com.csm.drive;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** Legacy entry point. The app is fully native now: just forward to the native screens. */
public class MainActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Intent i = new Intent(this, BackupActivity.class);
        startActivity(i);
        finish();
    }
}
