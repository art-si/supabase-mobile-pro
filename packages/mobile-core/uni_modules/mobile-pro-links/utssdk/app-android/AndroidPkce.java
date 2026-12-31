package uts.sdk.modules.mobileProLinks;

import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;

/** A fresh proof per authorization. Only its challenge goes to the browser. */
public final class AndroidPkce {
    private static final int FLAGS = Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING;

    private AndroidPkce() {}

    public static String create() {
        byte[] entropy = new byte[32];
        new SecureRandom().nextBytes(entropy);
        String verifier = Base64.encodeToString(entropy, FLAGS);
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(verifier.getBytes(StandardCharsets.US_ASCII));
            // A period is outside the base64url alphabet. UTS splits this into its own string[].
            return verifier + "." + Base64.encodeToString(digest, FLAGS);
        } catch (NoSuchAlgorithmException unavailable) {
            throw new IllegalStateException("SHA-256 unavailable", unavailable);
        }
    }
}
