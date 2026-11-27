package uts.sdk.modules.mobileProCredentials;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.GeneralSecurityException;
import java.io.IOException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

public final class SecureItems {
    // Same private file, key aliases and encoding as the installed Capacitor secure-storage plugin.
    private static final String FILE = "WSSecureStorageSharedPreferences";
    private static final String STORE = "AndroidKeyStore";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final char SEPARATOR = 16;
    private static final int FLAGS = Base64.NO_WRAP | Base64.NO_PADDING;

    private SecureItems() {}

    private static KeyStore openKeys() throws GeneralSecurityException, IOException {
        KeyStore keys = KeyStore.getInstance(STORE);
        keys.load(null);
        return keys;
    }

    private static SecretKey existingKey(KeyStore keys, String key) throws GeneralSecurityException {
        return (SecretKey) keys.getKey(key, null);
    }

    private static SecretKey newKey(String key) throws GeneralSecurityException {
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        generator.init(new KeyGenParameterSpec.Builder(key, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build());
        return generator.generateKey();
    }

    public static synchronized String read(Context context, String key) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE);
            String encoded = prefs.getString(key, null);
            if (encoded == null) return "{\"ok\":true,\"value\":null}";
            SecretKey secret = existingKey(openKeys(), key);
            // Restoring only the encrypted preferences on another installation restores no session.
            if (secret == null) return "{\"ok\":true,\"value\":null}";
            int split = encoded.indexOf(SEPARATOR);
            if (split < 1 || split != encoded.lastIndexOf(SEPARATOR)) return "{\"ok\":false}";
            byte[] iv = Base64.decode(encoded.substring(split + 1), FLAGS);
            if (iv.length != 12) return "{\"ok\":false}";
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, secret, new GCMParameterSpec(128, iv));
            byte[] clear = cipher.doFinal(Base64.decode(encoded.substring(0, split), FLAGS));
            return new JSONObject().put("ok", true).put("value", new String(clear, StandardCharsets.UTF_8)).toString();
        } catch (Exception ignored) {
            return "{\"ok\":false}";
        }
    }

    public static synchronized boolean write(Context context, String key, String value) {
        try {
            SecretKey secret = existingKey(openKeys(), key);
            if (secret == null) secret = newKey(key);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, secret);
            String encrypted = Base64.encodeToString(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)), FLAGS);
            String encoded = encrypted + SEPARATOR + Base64.encodeToString(cipher.getIV(), FLAGS);
            return context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().putString(key, encoded).commit();
        } catch (Exception ignored) {
            return false;
        }
    }

    public static synchronized boolean remove(Context context, String key) {
        try {
            KeyStore keys = openKeys();
            if (keys.containsAlias(key)) keys.deleteEntry(key);
            return context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().remove(key).commit();
        } catch (Exception ignored) {
            return false;
        }
    }
}
