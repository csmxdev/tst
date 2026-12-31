package com.csm.drive;

import android.util.Base64;

import org.json.JSONObject;

import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Talks to Firebase (token refresh + database) and the Cloudflare Worker. Same crypto format as the web app. */
public class Backend {

    static class HttpError extends IOException {
        final int code;
        HttpError(int code, String msg) { super(msg); this.code = code; }
    }

    private static String readAll(InputStream in) throws IOException {
        if (in == null) return "";
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] b = new byte[8192]; int n;
        while ((n = in.read(b)) > 0) bo.write(b, 0, n);
        return bo.toString("UTF-8");
    }

    private static String errMsg(String body, int code) {
        try {
            Object e = new JSONObject(body).opt("error");
            if (e instanceof JSONObject) return ((JSONObject) e).optString("message", "HTTP " + code);
            return e != null ? e.toString() : "HTTP " + code;
        } catch (Exception ex) { return "HTTP " + code + (body.isEmpty() ? "" : ": " + body); }
    }

    private static String finish(HttpURLConnection c) throws IOException {
        int code = c.getResponseCode();
        String body = readAll(code >= 400 ? c.getErrorStream() : c.getInputStream());
        if (code >= 400) throw new HttpError(code, errMsg(body, code));
        return body;
    }


    /** Plain GET (Firebase REST). */
    static String httpGet(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod("GET");
        c.setConnectTimeout(20000); c.setReadTimeout(60000);
        return finish(c);
    }

    /** Firebase: set one field of a record (PUT /my_gallery/{id}/{field}). value is raw JSON (true/false/number). */
    static void fbSetField(String dbUrl, String idToken, String id, String field, String jsonValue) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(dbUrl + "/my_gallery/" + id + "/" + field + ".json?auth=" + idToken).openConnection();
        c.setRequestMethod("PUT");
        c.setConnectTimeout(20000); c.setReadTimeout(30000);
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/json");
        try (OutputStream o = c.getOutputStream()) { o.write(jsonValue.getBytes(StandardCharsets.UTF_8)); }
        finish(c);
    }

    /** Generic Firebase REST call (PUT / POST / DELETE). path like "folders/abc/name". Returns the response body. */
    static String fbRequest(String dbUrl, String idToken, String method, String path, String jsonBody) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(dbUrl + "/" + path + ".json?auth=" + idToken).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(20000); c.setReadTimeout(30000);
        if (jsonBody != null) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            try (OutputStream o = c.getOutputStream()) { o.write(jsonBody.getBytes(StandardCharsets.UTF_8)); }
        }
        return finish(c);
    }

    static void fbDelete(String dbUrl, String idToken, String id) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(dbUrl + "/my_gallery/" + id + ".json?auth=" + idToken).openConnection();
        c.setRequestMethod("DELETE");
        c.setConnectTimeout(20000); c.setReadTimeout(30000);
        finish(c);
    }

    /** Frees the file on Cloudinary through the Worker (same call the web app makes). */
    static void cloudinaryDelete(String workerUrl, String idToken, String publicId, String account,
                                 String resourceType, double sizeMb) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(workerUrl + "/cloudinary/delete").openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000); c.setReadTimeout(60000);
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Authorization", "Bearer " + idToken);
        JSONObject b = new JSONObject();
        b.put("publicId", publicId); b.put("account", account);
        b.put("resourceType", resourceType); b.put("sizeMb", sizeMb);
        try (OutputStream o = c.getOutputStream()) { o.write(b.toString().getBytes(StandardCharsets.UTF_8)); }
        finish(c);
    }

    /** Streams a URL into a file. */
    static void download(String url, File out) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000); c.setReadTimeout(120000);
        int code = c.getResponseCode();
        if (code >= 400) throw new HttpError(code, "HTTP " + code);
        try (InputStream in = c.getInputStream(); OutputStream o = new BufferedOutputStream(new FileOutputStream(out))) {
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
        }
    }

    /** AES-256-GCM decrypt (same format as the web app). Deletes the output and throws on a wrong key. */
    static void decryptFile(File enc, byte[] key, String ivB64, File out) throws Exception {
        byte[] iv = Base64.decode(ivB64, Base64.DEFAULT);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        try (InputStream in = new java.io.BufferedInputStream(new FileInputStream(enc));
             OutputStream o = new BufferedOutputStream(new FileOutputStream(out))) {
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) {
                byte[] part = cipher.update(buf, 0, n);
                if (part != null && part.length > 0) o.write(part);
            }
            o.write(cipher.doFinal());
        } catch (Exception e) {
            //noinspection ResultOfMethodCallIgnored
            out.delete();
            throw e;
        }
    }

    /** Email + password login (Firebase REST). Returns {idToken, refreshToken, localId}. */
    static JSONObject signIn(String apiKey, String email, String password) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(
                "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + apiKey).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000); c.setReadTimeout(30000);
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Referer", "https://drive.mohasin.bro.bd/");
        JSONObject body = new JSONObject();
        body.put("email", email); body.put("password", password); body.put("returnSecureToken", true);
        try (OutputStream o = c.getOutputStream()) { o.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
        return new JSONObject(finish(c));
    }

    /** Firebase refresh token -> short-lived ID token. Also rotates the stored refresh token if Google sends a new one. */
    static String refreshIdToken(android.content.Context ctx, JSONObject auth) throws Exception {
        URL u = new URL("https://securetoken.googleapis.com/v1/token?key=" + auth.getString("apiKey"));
        HttpURLConnection c = (HttpURLConnection) u.openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000); c.setReadTimeout(30000);
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
        // The web API key may be restricted to the website, so present the site as referrer.
        c.setRequestProperty("Referer", "https://drive.mohasin.bro.bd/");
        byte[] body = ("grant_type=refresh_token&refresh_token=" + auth.getString("refreshToken"))
                .getBytes(StandardCharsets.UTF_8);
        try (OutputStream o = c.getOutputStream()) { o.write(body); }
        JSONObject r = new JSONObject(finish(c));
        String nr = r.optString("refresh_token", "");
        if (!nr.isEmpty() && !nr.equals(auth.getString("refreshToken"))) {
            BackupStore.setRefresh(ctx, nr);
            auth.put("refreshToken", nr);
        }
        return r.getString("id_token");
    }

    /** Asks the Worker for the master key (it checks the Firebase token + owner UID). */
    static byte[] fetchKey(String workerUrl, String idToken) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(workerUrl + "/key").openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000); c.setReadTimeout(30000);
        c.setRequestProperty("Authorization", "Bearer " + idToken);
        c.setDoOutput(true);
        c.getOutputStream().close();
        JSONObject r = new JSONObject(finish(c));
        return Base64.decode(r.getString("key"), Base64.DEFAULT);
    }

    /** AES-256-GCM, 12-byte IV, output = ciphertext||tag — identical to WebCrypto in the web app. Returns IV (base64). */
    static String encrypt(InputStream in, File out, byte[] key) throws Exception {
        byte[] iv = new byte[12];
        new SecureRandom().nextBytes(iv);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        try (OutputStream o = new BufferedOutputStream(new FileOutputStream(out))) {
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) {
                byte[] part = cipher.update(buf, 0, n);
                if (part != null && part.length > 0) o.write(part);
            }
            o.write(cipher.doFinal());
        }
        return Base64.encodeToString(iv, Base64.NO_WRAP);
    }

    /** multipart POST of the encrypted file to the Worker. */
    static JSONObject upload(String workerUrl, String idToken, File enc, String filename) throws Exception {
        String boundary = "----csm" + System.nanoTime();
        HttpURLConnection c = (HttpURLConnection) new URL(workerUrl + "/cloudinary/upload").openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000); c.setReadTimeout(180000);
        c.setDoOutput(true);
        c.setChunkedStreamingMode(65536);
        c.setRequestProperty("Authorization", "Bearer " + idToken);
        c.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);
        try (OutputStream o = new BufferedOutputStream(c.getOutputStream(), 65536)) {
            String head = "--" + boundary + "\r\n"
                    + "Content-Disposition: form-data; name=\"file\"; filename=\"" + filename.replace("\"", "_") + "\"\r\n"
                    + "Content-Type: application/octet-stream\r\n\r\n";
            o.write(head.getBytes(StandardCharsets.UTF_8));
            try (InputStream in = new FileInputStream(enc)) {
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
            }
            o.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        }
        return new JSONObject(finish(c));
    }

    /** Creates the gallery record in Firebase Realtime Database (same fields the web app writes). */
    static String pushRecord(String dbUrl, String idToken, Item it, JSONObject up, String ivB64) throws Exception {
        return pushRecord(dbUrl, idToken, it, up, ivB64, null);
    }

    /** Returns the new record id. */
    static String pushRecord(String dbUrl, String idToken, Item it, JSONObject up, String ivB64, String ocr) throws Exception {
        String base = it.name.replaceAll("\\.[^.]+$", "");
        String ext = it.name.contains(".") ? it.name.substring(it.name.lastIndexOf('.') + 1).toLowerCase() : "";
        String cat = it.mime != null && it.mime.startsWith("video/") ? "video"
                : it.mime != null && it.mime.startsWith("image/") ? "image" : "file";
        JSONObject r = new JSONObject();
        r.put("url", up.getString("secure_url"));
        r.put("publicId", up.getString("publicId"));
        r.put("account", up.getString("account"));
        r.put("resourceType", up.optString("resourceType", "raw"));
        r.put("cat", cat);
        r.put("name", base);
        r.put("ext", ext);
        r.put("size", String.format(java.util.Locale.US, "%.2f MB", it.size / 1024.0 / 1024.0));
        r.put("bytes", it.size);
        r.put("folder", "");
        r.put("time", it.takenMs);
        r.put("ocrText", ocr == null ? "" : ocr);
        r.put("ocrDone", ocr != null);
        r.put("encrypted", true);
        r.put("iv", ivB64);
        r.put("origType", it.mime);
        r.put("starred", false);
        r.put("locked", false);
        r.put("trash", false);
        r.put("duress", false);
        HttpURLConnection c = (HttpURLConnection) new URL(dbUrl + "/my_gallery.json?auth=" + idToken).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000); c.setReadTimeout(30000);
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/json");
        try (OutputStream o = c.getOutputStream()) { o.write(r.toString().getBytes(StandardCharsets.UTF_8)); }
        String resp = finish(c);
        try { return new JSONObject(resp).optString("name", ""); } catch (Exception e) { return ""; }
    }

    /** POST (empty body) to a Worker route with the Firebase token, e.g. /cloudinary/sync-usage. */
    static String workerPost(String workerUrl, String path, String idToken) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(workerUrl + path).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(20000); c.setReadTimeout(120000);
        c.setRequestProperty("Authorization", "Bearer " + idToken);
        c.setDoOutput(true);
        try (OutputStream o = c.getOutputStream()) { o.write(new byte[0]); }
        return finish(c);
    }
}
