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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * The website's "print desk" look (wapas/web/styles.css): stock paper, ink text, forest-green actions, a lime
 * highlighter and a sage receipt press. Risk colours stay the token values (see Risk.kt). Always light.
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
    bg = Color(0xFFF5F4EC), surface = Color(0xFFFFFFFF), fill = Color(0xFFEEEDE3),
    ink = Color(0xFF14251F), ink2 = Color(0xFF35423C), ink3 = Color(0xFF6E6E73),
    separator = Color(0xFFDDD7CC),
    primary = Color(0xFF174B3A), primaryPressed = Color(0xFF10392C), primarySoft = Color(0xFFE7EFD9), onPrimary = Color.White,
    brand = Color(0xFF174B3A),
    danger = Color(0xFF812F23), dangerSoft = Color(0xFFFBEDEA),
    warn = Color(0xFF8A4A06), warnSoft = Color(0xFFFDF1D6),
    ok = Color(0xFF1F7A55), okSoft = Color(0xFFE4F3EE),
)

/** Values copied from the website's print-desk stylesheet. */
object Press {
    val ink = Color(0xFF14251F)
    val green = Color(0xFF174B3A)
    val lime = Color(0xFFD1F65C)
    val stock = Color(0xFFF5F4EC)
    val sage = Color(0xFFC9DDAC)
    val rule = Color(0xFFB8C1AD)
    val line = Color(0xFFDDD7CC)
    val brick = Color(0xFF812F23)
    val pink = Color(0xFFF9C9BF)
    val paper = Color(0xFFFFFDF0)
    val paperEnd = Color(0xFFF3EFD9)
    val slipInk = Color(0xFF1D2A21)
    val cream = Color(0xFFFFF9E9)
}
val Mono = FontFamily.Monospace

val LocalPalette = staticCompositionLocalOf { LightPalette }

/**
 * One action colour, like the website: forest green with the lime highlighter. Help uses the brick red of the
 * website's "Call 1930" button. [soft] tints rows and pills.
 */
data class Accent(val deep: Color, val main: Color, val glow: Color, val soft: Color) {
    val gradient get() = listOf(main, main)
}

object Accents {
    private val Desk = Accent(Press.ink, Press.green, Press.lime, Color(0xFFE7EFD9))
    val Home = Desk
    val Check = Desk
    val Lookup = Desk
    val Network = Desk
    val Help = Accent(Color(0xFF5A1F17), Press.brick, Press.pink, Color(0xFFFBEDEA))
}

val LocalAccent = compositionLocalOf { Accents.Home }

object Space { val s1 = 4.dp; val s2 = 8.dp; val s3 = 12.dp; val s4 = 16.dp; val s5 = 24.dp; val s6 = 32.dp }
object Radius { val sm = 7.dp; val md = 16.dp; val lg = 20.dp }
val MinTouch = 48.dp

private fun typography(p: WapasPalette) = Typography(
    // Large title
    displaySmall = TextStyle(fontSize = 34.sp, fontWeight = FontWeight.Black, lineHeight = 36.sp, letterSpacing = (-1.6).sp, color = p.ink),
    // Title 2
    headlineSmall = TextStyle(fontSize = 23.sp, fontWeight = FontWeight.Black, lineHeight = 27.sp, letterSpacing = (-0.8).sp, color = p.ink),
    // Headline
    titleLarge = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.Black, lineHeight = 24.sp, letterSpacing = (-0.6).sp, color = p.ink),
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
