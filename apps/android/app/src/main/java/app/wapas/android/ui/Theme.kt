package app.wapas.android.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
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
    bg = Color(0xFFF2F2F7), surface = Color(0xFFFFFFFF), fill = Color(0xFFF2F2F7),
    ink = Color(0xFF111827), ink2 = Color(0xFF4B5563), ink3 = Color(0xFF8A8F98),
    separator = Color(0xFFE5E5EA),
    primary = Color(0xFF15724F), primaryPressed = Color(0xFF0F5A3E), primarySoft = Color(0xFFE4F2EC), onPrimary = Color.White,
    brand = Color(0xFF215F45),
    danger = Color(0xFFC81E2B), dangerSoft = Color(0xFFFDECEE),
    warn = Color(0xFFB45309), warnSoft = Color(0xFFFEF3E2),
    ok = Color(0xFF15724F), okSoft = Color(0xFFE4F2EC),
)

val LocalPalette = staticCompositionLocalOf { LightPalette }

object Space { val s1 = 4.dp; val s2 = 8.dp; val s3 = 12.dp; val s4 = 16.dp; val s5 = 24.dp; val s6 = 32.dp }
object Radius { val sm = 10.dp; val md = 14.dp; val lg = 20.dp }
val MinTouch = 48.dp

private fun typography(p: WapasPalette) = Typography(
    // Large title
    displaySmall = TextStyle(fontSize = 34.sp, fontWeight = FontWeight.Bold, lineHeight = 41.sp, letterSpacing = (-0.6).sp, color = p.ink),
    // Title 2
    headlineSmall = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.SemiBold, lineHeight = 28.sp, letterSpacing = (-0.3).sp, color = p.ink),
    // Headline
    titleLarge = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.SemiBold, lineHeight = 25.sp, letterSpacing = (-0.2).sp, color = p.ink),
    titleMedium = TextStyle(fontSize = 17.sp, fontWeight = FontWeight.SemiBold, lineHeight = 22.sp, letterSpacing = (-0.2).sp, color = p.ink),
    // Body
    bodyLarge = TextStyle(fontSize = 17.sp, lineHeight = 22.sp, letterSpacing = (-0.2).sp, color = p.ink),
    // Subheadline
    bodyMedium = TextStyle(fontSize = 15.sp, lineHeight = 20.sp, letterSpacing = (-0.1).sp, color = p.ink2),
    // Footnote
    bodySmall = TextStyle(fontSize = 13.sp, lineHeight = 18.sp, color = p.ink3),
    labelLarge = TextStyle(fontSize = 17.sp, fontWeight = FontWeight.SemiBold, lineHeight = 22.sp, letterSpacing = (-0.2).sp),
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
