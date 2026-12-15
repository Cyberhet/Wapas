package app.wapas.android.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Light, grouped-list look (16 Dec redesign). Brand green from packages/design-tokens/tokens.json is the one
 * accent; risk colours stay the token values (see Risk.kt). The app always renders light.
 */
data class WapasPalette(
    val bg: Color, val surface: Color, val fill: Color,
    val ink: Color, val ink2: Color, val ink3: Color,
    val separator: Color,
    val primary: Color, val primaryPressed: Color, val primarySoft: Color, val onPrimary: Color,
    val brand: Color, val danger: Color, val dangerSoft: Color, val warn: Color, val warnSoft: Color, val ok: Color, val okSoft: Color,
    val dark: Boolean = false,
)

val LightPalette = WapasPalette(
    bg = Color(0xFFF5F6FA), surface = Color(0xFFFFFFFF), fill = Color(0xFFF1F3F8),
    ink = Color(0xFF0B1020), ink2 = Color(0xFF4B5563), ink3 = Color(0xFF8A8F98),
    separator = Color(0xFFE9EBF2),
    primary = Color(0xFF15724F), primaryPressed = Color(0xFF0F5A3E), primarySoft = Color(0xFFE4F2EC), onPrimary = Color.White,
    brand = Color(0xFF215F45),
    danger = Color(0xFFC81E2B), dangerSoft = Color(0xFFFDECEE),
    warn = Color(0xFFB45309), warnSoft = Color(0xFFFEF3E2),
    ok = Color(0xFF15724F), okSoft = Color(0xFFE4F2EC),
)

val LocalPalette = staticCompositionLocalOf { LightPalette }

/**
 * "Aurora" (16 Dec, second pass): every tab has its own colour world. [deep]→[main]→[glow] paint the hero,
 * the floating nav indicator and primary buttons; [soft] tints icon tiles and pills.
 */
data class Accent(val deep: Color, val main: Color, val glow: Color, val soft: Color) {
    val gradient get() = listOf(deep, main, glow)
}

object Accents {
    val Home = Accent(Color(0xFF064E3B), Color(0xFF0F8A5F), Color(0xFF34D399), Color(0xFFE3F6EE))
    val Check = Accent(Color(0xFF3B0F8C), Color(0xFF6D28D9), Color(0xFFB794FF), Color(0xFFEFE9FF))
    val Lookup = Accent(Color(0xFF0B2F7A), Color(0xFF1D5BEA), Color(0xFF6CB2FF), Color(0xFFE6EFFF))
    val Network = Accent(Color(0xFF0B4252), Color(0xFF0B8398), Color(0xFF3FE0F0), Color(0xFFE0F6F8))
    val Help = Accent(Color(0xFF7A0E1E), Color(0xFFE11D48), Color(0xFFFF8A65), Color(0xFFFFE8EA))
}

val LocalAccent = compositionLocalOf { Accents.Home }

object Space { val s1 = 4.dp; val s2 = 8.dp; val s3 = 12.dp; val s4 = 16.dp; val s5 = 24.dp; val s6 = 32.dp }
object Radius { val sm = 12.dp; val md = 24.dp; val lg = 28.dp }
val MinTouch = 48.dp

private fun typography(p: WapasPalette) = Typography(
    // Large title
    displaySmall = TextStyle(fontSize = 32.sp, fontWeight = FontWeight.Black, lineHeight = 36.sp, letterSpacing = (-1).sp, color = p.ink),
    // Title 2
    headlineSmall = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, lineHeight = 28.sp, letterSpacing = (-0.3).sp, color = p.ink),
    // Headline
    titleLarge = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.Bold, lineHeight = 25.sp, letterSpacing = (-0.2).sp, color = p.ink),
    titleMedium = TextStyle(fontSize = 17.sp, fontWeight = FontWeight.SemiBold, lineHeight = 22.sp, letterSpacing = (-0.2).sp, color = p.ink),
    // Body
    bodyLarge = TextStyle(fontSize = 16.sp, fontWeight = FontWeight.Medium, lineHeight = 22.sp, letterSpacing = (-0.2).sp, color = p.ink),
    // Subheadline
    bodyMedium = TextStyle(fontSize = 15.sp, lineHeight = 20.sp, letterSpacing = (-0.1).sp, color = p.ink2),
    // Footnote
    bodySmall = TextStyle(fontSize = 13.sp, lineHeight = 18.sp, color = p.ink3),
    labelLarge = TextStyle(fontSize = 17.sp, fontWeight = FontWeight.Bold, lineHeight = 22.sp, letterSpacing = (-0.2).sp),
    labelMedium = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.SemiBold, lineHeight = 16.sp),
    labelSmall = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.Medium, lineHeight = 13.sp),
)

@Composable
fun WapasTheme(content: @Composable () -> Unit) {
    val p = LightPalette
    val scheme = lightColorScheme(
        primary = p.primary, onPrimary = p.onPrimary, primaryContainer = p.primarySoft, onPrimaryContainer = p.primary,
        secondary = p.brand, onSecondary = Color.White, background = p.bg, onBackground = p.ink,
        surface = p.surface, onSurface = p.ink, surfaceVariant = p.fill, onSurfaceVariant = p.ink2,
        outline = p.separator, outlineVariant = p.separator,
        surfaceContainer = p.surface, surfaceContainerHigh = p.surface, surfaceContainerHighest = p.fill, surfaceContainerLow = p.surface,
        error = p.danger,
    )
    CompositionLocalProvider(LocalPalette provides p) {
        MaterialTheme(colorScheme = scheme, typography = typography(p), content = content)
    }
}
