package cn.shiguang.kitchen;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

// Only private ciphertext survives process death. The wrapping key never leaves AndroidKeyStore.
final class AssistantKey {
    private static final String STORE = "AndroidKeyStore";
    private static final String ALIAS = "shiguang.ai";
    private final SharedPreferences prefs;

    AssistantKey(Context context) {
        prefs = context.getSharedPreferences("assistant", Context.MODE_PRIVATE);
    }

    boolean saved() {
        return prefs.contains("token");
    }

    private KeyStore open() throws GeneralSecurityException, IOException {
        KeyStore store = KeyStore.getInstance(STORE);
        store.load(null);
        return store;
    }

    String read() throws GeneralSecurityException, IOException {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        byte[] iv = Base64.decode(prefs.getString("iv", ""), Base64.NO_WRAP);
        cipher.init(Cipher.DECRYPT_MODE, open().getKey(ALIAS, null), new GCMParameterSpec(128, iv));
        byte[] bytes = Base64.decode(prefs.getString("token", ""), Base64.NO_WRAP);
        return new String(cipher.doFinal(bytes), StandardCharsets.UTF_8);
    }

    void save(String token) throws GeneralSecurityException, IOException {
        SecretKey key = (SecretKey) open().getKey(ALIAS, null);
        if (key == null) {
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
            generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
            key = generator.generateKey();
        }
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key);
        byte[] encrypted = cipher.doFinal(token.getBytes(StandardCharsets.UTF_8));
        if (!prefs.edit().putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                .putString("token", Base64.encodeToString(encrypted, Base64.NO_WRAP)).commit())
            throw new IOException();
    }

    void clear() throws GeneralSecurityException, IOException {
        open().deleteEntry(ALIAS);
        if (!prefs.edit().clear().commit()) throw new IOException();
    }
}
