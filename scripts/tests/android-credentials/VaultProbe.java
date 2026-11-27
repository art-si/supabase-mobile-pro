package io.mobilepro.qa.credentials;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import org.json.JSONObject;
import uts.sdk.modules.mobileProCredentials.SecureItems;

public final class VaultProbe extends Instrumentation {
    private static final String SESSION = "qa.mobile-pro.account.session";
    private static final String PASSWORD = "qa.mobile-pro.account.password-login";
    private String phase;

    @Override public void onCreate(Bundle options) {
        super.onCreate(options);
        phase = options.getString("phase", "checks");
        start();
    }

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static String value(Context app, String key) throws Exception {
        JSONObject reply = new JSONObject(SecureItems.read(app, key));
        check(reply.getBoolean("ok"), "Secure read failed");
        return reply.isNull("value") ? null : reply.getString("value");
    }

    private static void writeLegacyFixture(Context app) throws Exception {
        KeyGenerator generator = KeyGenerator.getInstance("AES", "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(SESSION, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes("GCM").setEncryptionPaddings("NoPadding").build());
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, generator.generateKey());
        int flags = Base64.NO_WRAP | Base64.NO_PADDING;
        String data = Base64.encodeToString(cipher.doFinal("synthetic-A".getBytes(StandardCharsets.UTF_8)), flags)
            + (char) 16 + Base64.encodeToString(cipher.getIV(), flags);
        check(app.getSharedPreferences("WSSecureStorageSharedPreferences", 0).edit().putString(SESSION, data).commit(), "Legacy seed failed");
    }

    @Override public void onStart() {
        Bundle results = new Bundle();
        try {
            Context app = getTargetContext();
            check("io.mobilepro.qa.credentials".equals(app.getPackageName()), "Test package mismatch");
            if ("checks".equals(phase)) {
                check(value(app, SESSION) == null && value(app, PASSWORD) == null, "Unexpected existing test state");
                writeLegacyFixture(app);
                check("synthetic-A".equals(value(app, SESSION)), "Legacy format did not carry over");
                check(SecureItems.write(app, SESSION, "synthetic-B"), "Account switch failed");
                check("synthetic-B".equals(value(app, SESSION)), "Account A leaked into B");
                check(SecureItems.write(app, PASSWORD, "synthetic-password"), "Second key failed");
                SharedPreferences prefs = app.getSharedPreferences("WSSecureStorageSharedPreferences", 0);
                check(!prefs.getString(PASSWORD, "").contains("synthetic-password"), "Credential stored in plaintext");
                KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
                keys.load(null);
                check(keys.getKey(SESSION, null).getEncoded() == null, "Key material is exportable");
                check(prefs.edit().putString(PASSWORD, "invalid-test-ciphertext").commit(), "Fixture write failed");
                check(!new JSONObject(SecureItems.read(app, PASSWORD)).getBoolean("ok"), "Unreadable ciphertext accepted");
                check(SecureItems.remove(app, PASSWORD) && value(app, PASSWORD) == null, "Credential removal failed");
                check("synthetic-B".equals(value(app, SESSION)), "Separate key deleted active session");
            } else if ("updated".equals(phase)) {
                check("synthetic-B".equals(value(app, SESSION)), "Signed update lost account");
                check(value(app, PASSWORD) == null, "Signed update recovered removed password");
            } else if ("fresh".equals(phase)) {
                check(value(app, SESSION) == null && value(app, PASSWORD) == null, "Reinstall reused an account");
            } else throw new AssertionError("Unknown phase");
            results.putString("result", "PASS " + phase);
            finish(Activity.RESULT_OK, results);
        } catch (Throwable failure) {
            results.putString("result", "FAIL " + phase + " " + failure.getClass().getSimpleName() + ": " + failure.getMessage());
            finish(Activity.RESULT_CANCELED, results);
        }
    }
}
