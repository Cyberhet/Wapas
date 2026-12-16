package app.wapas.android.platform

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import app.wapas.core.ScreenshotEvidence
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

data class SelectedScreenshot(
    val bytes: ByteArray,
    val mimeType: String,
    val width: Int,
    val height: Int,
    val preview: Bitmap,
    val isProcessedDerivative: Boolean,
) {
    val sizeBytes: Int get() = bytes.size
}

sealed class ScreenshotLoadResult {
    data class Ok(val screenshot: SelectedScreenshot) : ScreenshotLoadResult()
    data class Err(val reason: Reason) : ScreenshotLoadResult()
    enum class Reason { UNREADABLE, UNSUPPORTED_FORMAT, CORRUPTED, TOO_LARGE }
}

/**
 * Loads, validates, strips EXIF metadata, and safely bounds a user-selected screenshot on [Dispatchers.IO].
 * Never modifies the original gallery file and never writes temporary files to disk.
 */
object ScreenshotProcessor {
    private const val MAX_READ_BYTES = 16 * 1024 * 1024
    private const val MAX_EDGE_PX = 2048
    private const val MAX_RAW_DIMENSION = 16384

    suspend fun process(context: Context, uri: Uri): ScreenshotLoadResult = withContext(Dispatchers.IO) {
        val raw = try {
            context.contentResolver.openInputStream(uri)?.use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(16 * 1024)
                var total = 0
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    total += n
                    if (total > MAX_READ_BYTES) return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.TOO_LARGE)
                    out.write(buf, 0, n)
                }
                out.toByteArray()
            } ?: return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.UNREADABLE)
        } catch (_: SecurityException) {
            return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.UNREADABLE)
        } catch (_: Exception) {
            return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.UNREADABLE)
        }

        if (raw.isEmpty()) return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.CORRUPTED)

        val detectedMime = ScreenshotEvidence.detectMimeType(raw)
            ?: return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.UNSUPPORTED_FORMAT)
        val declaredMime = ScreenshotEvidence.normalizeMimeType(runCatching { context.contentResolver.getType(uri) }.getOrNull())
        if (declaredMime != null && (declaredMime !in ScreenshotEvidence.ALLOWED_MIME_TYPES || declaredMime != detectedMime)) {
            return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.UNSUPPORTED_FORMAT)
        }

        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(raw, 0, raw.size, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.CORRUPTED)
        }
        if (bounds.outWidth > MAX_RAW_DIMENSION || bounds.outHeight > MAX_RAW_DIMENSION) {
            return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.TOO_LARGE)
        }

        var sample = 1
        while ((bounds.outWidth / sample) > MAX_EDGE_PX || (bounds.outHeight / sample) > MAX_EDGE_PX) {
            sample *= 2
        }
        val decodeOpts = BitmapFactory.Options().apply {
            inSampleSize = sample
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        val decoded = BitmapFactory.decodeByteArray(raw, 0, raw.size, decodeOpts)
            ?: return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.CORRUPTED)

        val scaled = scaleIfNeeded(decoded)
        if (scaled !== decoded) decoded.recycle()

        // Re-encoding strips EXIF/location metadata and guarantees output <= 2 MiB while keeping text readable.
        val encoded = encodeUnderLimit(scaled, detectedMime)
            ?: run {
                scaled.recycle()
                return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.TOO_LARGE)
            }

        val finalMime = encoded.second
        val finalBytes = encoded.first
        val valid = ScreenshotEvidence.validate(finalBytes, finalMime)
        if (valid !is ScreenshotEvidence.Validation.Valid) {
            scaled.recycle()
            return@withContext ScreenshotLoadResult.Err(ScreenshotLoadResult.Reason.TOO_LARGE)
        }

        ScreenshotLoadResult.Ok(
            SelectedScreenshot(
                bytes = finalBytes,
                mimeType = valid.mimeType,
                width = scaled.width,
                height = scaled.height,
                preview = scaled,
                isProcessedDerivative = true,
            ),
        )
    }

    private fun scaleIfNeeded(bmp: Bitmap): Bitmap {
        val maxEdge = maxOf(bmp.width, bmp.height)
        if (maxEdge <= MAX_EDGE_PX) return bmp
        val ratio = MAX_EDGE_PX.toFloat() / maxEdge.toFloat()
        val w = (bmp.width * ratio).toInt().coerceAtLeast(1)
        val h = (bmp.height * ratio).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bmp, w, h, true)
    }

    private fun encodeUnderLimit(bmp: Bitmap, preferredMime: String): Pair<ByteArray, String>? {
        if (preferredMime == "image/png") {
            val pngBytes = compress(bmp, Bitmap.CompressFormat.PNG, 100)
            if (pngBytes.size <= ScreenshotEvidence.MAX_BYTES) return pngBytes to "image/png"
        }
        if (preferredMime == "image/webp") {
            val fmt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Bitmap.CompressFormat.WEBP_LOSSY
            } else {
                @Suppress("DEPRECATION")
                Bitmap.CompressFormat.WEBP
            }
            for (q in intArrayOf(92, 84, 75, 65)) {
                val out = compress(bmp, fmt, q)
                if (out.size <= ScreenshotEvidence.MAX_BYTES) return out to "image/webp"
            }
        }
        for (q in intArrayOf(92, 84, 75, 65)) {
            val out = compress(bmp, Bitmap.CompressFormat.JPEG, q)
            if (out.size <= ScreenshotEvidence.MAX_BYTES) return out to "image/jpeg"
        }
        return null
    }

    private fun compress(bmp: Bitmap, fmt: Bitmap.CompressFormat, quality: Int): ByteArray {
        val out = ByteArrayOutputStream()
        bmp.compress(fmt, quality, out)
        return out.toByteArray()
    }
}
