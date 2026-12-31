package com.csm.drive;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/** Wakes up on a MediaStore change: starts a backup run and re-arms itself. */
public class TriggerWorker extends Worker {
    public TriggerWorker(@NonNull Context context, @NonNull WorkerParameters params) { super(context, params); }

    @NonNull @Override
    public Result doWork() {
        Context c = getApplicationContext();
        if (!BackupStore.getConfig(c).optBoolean("enabled", true)) return Result.success();
        BackupScheduler.runNow(c, false);
        BackupScheduler.armTrigger(c);
        return Result.success();
    }
}
