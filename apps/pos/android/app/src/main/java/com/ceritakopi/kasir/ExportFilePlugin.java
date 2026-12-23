package com.ceritakopi.kasir;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Gives out files of the POS, such as backups. A file goes into a folder of
 * the cache first, where the share menu of Android can read it. Saving copies
 * it from there to a place the person picks in the save window of Android. The
 * window lets the app write that one file only, so the app needs no storage
 * permission.
 */
@CapacitorPlugin(name = "ExportFile")
public class ExportFilePlugin extends Plugin {

    /** The same folder as in res/xml/file_paths.xml. */
    private static final String FOLDER = "exports";

    /** Puts a file in the folder, in place of the ones before. */
    @PluginMethod
    public void write(PluginCall call) {
        String name = call.getString("name", "");
        if (!isPlainName(name)) {
            call.reject("Not a file name: " + name);
            return;
        }
        File folder = folder();
        File[] before = folder.listFiles();
        if (before != null) {
            for (File file : before) file.delete();
        }
        File file = new File(folder, name);
        try {
            if (!folder.isDirectory() && !folder.mkdirs()) {
                throw new IOException("Cannot make " + folder);
            }
            byte[] bytes = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(bytes);
            }
        } catch (IOException | IllegalArgumentException error) {
            call.reject("The file could not be written.", error);
            return;
        }
        JSObject result = new JSObject();
        result.put("uri", Uri.fromFile(file).toString());
        call.resolve(result);
    }

    /** Opens the save window of Android for a file in the folder. */
    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name", "");
        if (written(name) == null) {
            call.reject("There is no file " + name + " to save.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, intent, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        Intent data = result.getData();
        Uri place = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || place == null) {
            saved(call, false);
            return;
        }
        File file = written(call.getString("name", ""));
        // Off the main thread, so that the screen keeps going.
        getBridge().execute(() -> {
            try {
                if (file == null) throw new IOException("The file is gone.");
                copy(file, place);
                saved(call, true);
            } catch (IOException | SecurityException error) {
                call.reject("The file could not be saved there.", error);
                getBridge().releaseCall(call);
            }
        });
    }

    private File folder() {
        return new File(getContext().getCacheDir(), FOLDER);
    }

    /** A name that stays in the folder, such as "cadangan-kasir.json". */
    private static boolean isPlainName(String name) {
        return !name.isEmpty() && !name.startsWith(".") && name.equals(new File(name).getName());
    }

    private File written(String name) {
        File file = new File(folder(), name);
        return isPlainName(name) && file.isFile() ? file : null;
    }

    private void copy(File file, Uri place) throws IOException {
        try (
            InputStream in = new FileInputStream(file);
            OutputStream out = getContext().getContentResolver().openOutputStream(place, "w")
        ) {
            if (out == null) throw new IOException("Cannot write to " + place);
            byte[] buffer = new byte[64 * 1024];
            for (int read; (read = in.read(buffer)) != -1; ) {
                out.write(buffer, 0, read);
            }
        }
    }

    private void saved(PluginCall call, boolean saved) {
        JSObject result = new JSObject();
        result.put("saved", saved);
        call.resolve(result);
        // Capacitor keeps a call that started another screen until it is let go.
        getBridge().releaseCall(call);
    }
}
