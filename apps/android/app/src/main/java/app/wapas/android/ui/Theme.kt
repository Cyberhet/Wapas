package app.wapas.android.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Colours from packages/design-tokens/tokens.json (color.light / color.dark). */
data class WapasPalette(
    val bg: Color, val surface: Color, val surface2: Color,
    val ink: Color, val ink2: Color, val ink3: Color,
    val rule: Color, val ruleSoft: Color,
    val primary: Color, val primaryHover: Color, val primarySoft: Color, val onPrimary: Color,
    val brandDeep: Color, val brand: Color, val focus: Color,
    val dark: Boolean,
)

val LightPalette = WapasPalette(
    bg = Color(0xFFE6EEEB), surface = Color(0xFFFFFFFF), surface2 = Color(0xFFF2F6F4),
    ink = Color(0xFF13233F), ink2 = Color(0xFF3B4963), ink3 = Color(0xFF5F6B82),
    rule = Color(0xFFBCCDC7), ruleSoft = Color(0xFFD5E1DD),
    primary = Color(0xFF4B33C4), primaryHover = Color(0xFF3C27A6), primarySoft = Color(0xFFECE8FC), onPrimary = Color(0xFFFFFFFF),
    brandDeep = Color(0xFF0E281E), brand = Color(0xFF215F45), focus = Color(0xFF4B33C4), dark = false,
)

val DarkPalette = WapasPalette(
    bg = Color(0xFF0B1424), surface = Color(0xFF13233F), surface2 = Color(0xFF1A2C4C),
    ink = Color(0xFFEEF2F8), ink2 = Color(0xFFC3CCDB), ink3 = Color(0xFF93A0B6),
    rule = Color(0xFF33466A), ruleSoft = Color(0xFF22355A),
    primary = Color(0xFFA99BFF), primaryHover = Color(0xFFC4BAFF), primarySoft = Color(0xFF2B2466), onPrimary = Color(0xFF0B1424),
    brandDeep = Color(0xFF0E281E), brand = Color(0xFF6FCF9F), focus = Color(0xFFC4BAFF), dark = true,
)

val LocalPalette = staticCompositionLocalOf { LightPalette }

/** tokens.space and tokens.radius */
object Space { val s1 = 4.dp; val s2 = 8.dp; val s3 = 12.dp; val s4 = 16.dp; val s5 = 24.dp; val s6 = 32.dp }
object Radius { val sm = 8.dp; val md = 12.dp; val lg = 20.dp }
val MinTouch = 48.dp

private fun typography(p: WapasPalette) = Typography(
    displaySmall = TextStyle(fontSize = 32.sp, fontWeight = FontWeight.Bold, lineHeight = 38.sp, color = p.ink),
    headlineSmall = TextStyle(fontSize = 24.sp, fontWeight = FontWeight.Bold, lineHeight = 29.sp, color = p.ink),
    titleLarge = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.Medium, lineHeight = 24.sp, color = p.ink),
    titleMedium = TextStyle(fontSize = 16.sp, fontWeight = FontWeight.Medium, lineHeight = 24.sp, color = p.ink),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 24.sp, color = p.ink),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 21.sp, color = p.ink2),
    labelLarge = TextStyle(fontSize = 14.sp, fontWeight = FontWeight.Medium, lineHeight = 20.sp),
    labelMedium = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.Medium, lineHeight = 16.sp),
    bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 18.sp, color = p.ink3),
)

@Composable
fun WapasTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val p = if (dark) DarkPalette else LightPalette
    val scheme = if (dark) {
        darkColorScheme(
            primary = p.primary, onPrimary = p.onPrimary, primaryContainer = p.primarySoft, onPrimaryContainer = p.ink,
            secondary = p.brand, onSecondary = p.bg, background = p.bg, onBackground = p.ink,
            surface = p.surface, onSurface = p.ink, surfaceVariant = p.surface2, onSurfaceVariant = p.ink2,
            outline = p.rule, outlineVariant = p.ruleSoft, surfaceContainer = p.surface, surfaceContainerHigh = p.surface2,
        )
    } else {
        lightColorScheme(
            primary = p.primary, onPrimary = p.onPrimary, primaryContainer = p.primarySoft, onPrimaryContainer = p.ink,
            secondary = p.brand, onSecondary = Color.White, background = p.bg, onBackground = p.ink,
            surface = p.surface, onSurface = p.ink, surfaceVariant = p.surface2, onSurfaceVariant = p.ink2,
            outline = p.rule, outlineVariant = p.ruleSoft, surfaceContainer = p.surface, surfaceContainerHigh = p.surface2,
        )
    }
    CompositionLocalProvider(LocalPalette provides p) {
        MaterialTheme(colorScheme = scheme, typography = typography(p), content = content)
    }
}
