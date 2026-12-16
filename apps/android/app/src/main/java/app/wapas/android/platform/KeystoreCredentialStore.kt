package app.wapas.android.platform

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import app.wapas.core.CredentialStore
import app.wapas.core.DeviceCredentials
import app.wapas.core.WapasJson
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Device credentials encrypted with an AES-256-GCM key that lives in the Android Keystore
 * (non-exportable). Only the ciphertext is written to app-private SharedPreferences, and the
 * prefs file is excluded from backup (see res/xml/backup_rules.xml / data_extraction_rules.xml).
 */
class KeystoreCredentialStore(context: Context) : CredentialStore {
    private val prefs = context.getSharedPreferences("wapas_secure", Context.MODE_PRIVATE)
    @Volatile private var cache: DeviceCredentials? = null

    override fun load(): DeviceCredentials? {
        cache?.let { return it }
        val blob = prefs.getString(KEY_BLOB, null) ?: return null
        return try {
            val raw = Base64.decode(blob, Base64.NO_WRAP)
            val iv = raw.copyOfRange(0, IV_LEN)
            val ct = raw.copyOfRange(IV_LEN, raw.size)
            val c = Cipher.getInstance(TRANSFORM)
            c.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, iv))
            val json = String(c.doFinal(ct), Charsets.UTF_8)
            WapasJson.decodeFromString(DeviceCredentials.serializer(), json).also { cache = it }
        } catch (e: Exception) {
            // Key lost (e.g. restored to a new device) or data corrupt: treat as unpaired.
            prefs.edit().remove(KEY_BLOB).apply()
            null
        }
    }

    override fun save(credentials: DeviceCredentials) {
        val c = Cipher.getInstance(TRANSFORM)
        c.init(Cipher.ENCRYPT_MODE, key())
        val ct = c.doFinal(WapasJson.encodeToString(DeviceCredentials.serializer(), credentials).toByteArray(Charsets.UTF_8))
        val out = c.iv + ct
        prefs.edit().putString(KEY_BLOB, Base64.encodeToString(out, Base64.NO_WRAP)).apply()
        cache = credentials
    }

    override fun clear() {
        prefs.edit().remove(KEY_BLOB).apply()
        cache = null
    }

    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return gen.generateKey()
    }

    private companion object {
        const val ALIAS = "wapas_device_token_v1"
        const val KEY_BLOB = "credentials"
        const val TRANSFORM = "AES/GCM/NoPadding"
        const val IV_LEN = 12
    }
}
