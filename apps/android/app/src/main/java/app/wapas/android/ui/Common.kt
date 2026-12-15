package app.wapas.android.ui

import android.os.Build
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.background
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.draw.shadow
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

// ---------------------------------------------------------------- colour helpers

fun Color.lighten(f: Float) = lerp(this, Color.White, f)
fun Color.darken(f: Float) = lerp(this, Color.Black, f)
fun brushOf(c: Color) = Brush.linearGradient(listOf(c.darken(0.12f), c, c.lighten(0.28f)))

/** Soft shadow tinted with the tab's colour, so cards float on the aurora instead of sitting on grey. */
fun Modifier.floatShadow(color: Color, radius: Dp = Radius.md, elevation: Dp = 18.dp): Modifier =
    shadow(elevation, RoundedCornerShape(radius), clip = false, ambientColor = color.copy(alpha = 0.22f), spotColor = color.copy(alpha = 0.34f))

// ---------------------------------------------------------------- page structure

/** Section label: a small gradient dot and a tracked, accent-coloured caption. */
@Composable
fun SectionLabel(text: String, color: Color = LocalAccent.current.main) {
    Row(Modifier.padding(start = Space.s2), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(brushOf(color)))
        Text(text.uppercase(), color = color, style = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 1.4.sp))
    }
}

/** Floating white card with a tinted shadow, optional label above and grey footnote below. */
@Composable
fun Section(header: String? = null, footer: String? = null, modifier: Modifier = Modifier, glow: Color? = null, content: @Composable ColumnScope.() -> Unit) {
    val p = LocalPalette.current
    val shadowColor = glow ?: LocalAccent.current.main
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        header?.let { SectionLabel(it) }
        Column(
            Modifier
                .fillMaxWidth()
                .floatShadow(shadowColor, elevation = if (glow != null) 26.dp else 16.dp)
                .clip(RoundedCornerShape(Radius.md))
                .background(p.surface)
                .border(1.dp, if (glow != null) glow.copy(alpha = 0.22f) else Color.White, RoundedCornerShape(Radius.md))
                .padding(vertical = 4.dp),
            content = content,
        )
        footer?.let {
            Text(it, style = MaterialTheme.typography.bodySmall, color = p.ink3, modifier = Modifier.padding(horizontal = Space.s3))
        }
    }
}

/** A card whose body is padded free-form content. */
@Composable
fun SectionCard(header: String? = null, footer: String? = null, modifier: Modifier = Modifier, glow: Color? = null, content: @Composable ColumnScope.() -> Unit) =
    Section(header, footer, modifier, glow) {
        Column(Modifier.padding(horizontal = 18.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(14.dp), content = content)
    }

/** Hairline between rows, inset to line up with row text. */
@Composable
fun RowDivider(inset: Dp = 72.dp) = HorizontalDivider(Modifier.padding(start = inset, end = 16.dp), thickness = 1.dp, color = LocalPalette.current.separator.copy(alpha = 0.7f))

/** One row: gradient icon tile, title/subtitle, trailing slot. Tappable when [onClick] is set. */
@Composable
fun ListRow(
    title: String,
    subtitle: String? = null,
    icon: ImageVector? = null,
    tint: Color = LocalAccent.current.main,
    @Suppress("UNUSED_PARAMETER") iconBg: Color = Color.Unspecified,
    titleColor: Color = LocalPalette.current.ink,
    onClick: (() -> Unit)? = null,
    chevron: Boolean = onClick != null,
    trailing: (@Composable RowScope.() -> Unit)? = null,
) {
    val p = LocalPalette.current
    val src = remember { MutableInteractionSource() }
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .then(if (onClick != null) Modifier.pressScale(src, 0.97f).clickable(src, LocalIndication.current, role = Role.Button, onClick = onClick) else Modifier)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        icon?.let { IconTile(it, tint) }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.SemiBold), color = titleColor)
            subtitle?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = p.ink3) }
        }
        trailing?.invoke(this)
        if (chevron) {
            Box(Modifier.size(28.dp).clip(CircleShape).background(tint.copy(alpha = 0.10f)), contentAlignment = Alignment.Center) {
                Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = tint, modifier = Modifier.size(20.dp))
            }
        }
    }
}

/** Rounded-square tile with a gradient of [tint] and a white glyph. */
@Composable
fun IconTile(icon: ImageVector, tint: Color, size: Dp = 42.dp) {
    Box(
        Modifier
            .size(size)
            .shadow(6.dp, RoundedCornerShape(size * 0.32f), ambientColor = tint, spotColor = tint)
            .clip(RoundedCornerShape(size * 0.32f))
            .background(Brush.linearGradient(listOf(tint.lighten(0.22f), tint, tint.darken(0.18f)))),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(size * 0.54f))
    }
}

@Composable
fun IconCircle(icon: ImageVector, tint: Color, bg: Color, size: Dp = 32.dp) {
    Box(Modifier.size(size).clip(CircleShape).background(bg), contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(size * 0.56f))
    }
}

// ---------------------------------------------------------------- text

@Composable
fun CardTitle(text: String) = Text(text, style = MaterialTheme.typography.titleLarge)

@Composable
fun Body(text: String) = Text(text, style = MaterialTheme.typography.bodyMedium)

@Composable
fun Fine(text: String) = Text(text, style = MaterialTheme.typography.bodySmall)

/** A requirement line: icon + word, never colour alone. */
@Composable
fun CheckLine(ok: Boolean, text: String) {
    val p = LocalPalette.current
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (ok) p.okSoft else p.warnSoft).padding(12.dp),
        verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(Space.s2),
    ) {
        Icon(
            if (ok) Icons.Outlined.CheckCircle else Icons.Outlined.ErrorOutline,
            contentDescription = null,
            tint = if (ok) p.ok else p.warn,
            modifier = Modifier.padding(top = 1.dp).size(20.dp),
        )
        Text(text, style = MaterialTheme.typography.bodyMedium, color = p.ink)
    }
}

// ---------------------------------------------------------------- controls

/** Gradient button with a glint that sweeps across it. [color] overrides the tab's accent. */
@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, enabled: Boolean = true, modifier: Modifier = Modifier.fillMaxWidth(),
                  color: Color? = null, busy: Boolean = false) {
    val a = LocalAccent.current
    val src = remember { MutableInteractionSource() }
    val live = enabled && !busy
    val colors = if (color != null) listOf(color.darken(0.18f), color, color.lighten(0.25f)) else listOf(a.deep, a.main, a.glow)
    val glowColor = color ?: a.main
    Box(
        modifier
            .height(56.dp)
            .pressScale(src, 0.95f)
            .graphicsLayer { alpha = if (enabled) 1f else 0.42f }
            .then(if (enabled) Modifier.floatShadow(glowColor, 18.dp, 14.dp) else Modifier)
            .clip(RoundedCornerShape(18.dp))
            .background(Brush.horizontalGradient(colors))
            .glint(live)
            .clickable(src, LocalIndication.current, enabled = live, role = Role.Button, onClick = onClick)
            .padding(horizontal = Space.s4),
        contentAlignment = Alignment.Center,
    ) {
        if (busy) CircularProgressIndicator(Modifier.size(22.dp), color = Color.White, strokeWidth = 2.5.dp)
        else Text(text, color = Color.White, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** Tinted secondary button. */
@Composable
fun SecondaryButton(text: String, onClick: () -> Unit, enabled: Boolean = true, modifier: Modifier = Modifier.fillMaxWidth(),
                    color: Color = LocalAccent.current.main, bg: Color = LocalAccent.current.soft) {
    val src = remember { MutableInteractionSource() }
    Box(
        modifier
            .height(56.dp)
            .pressScale(src, 0.95f)
            .graphicsLayer { alpha = if (enabled) 1f else 0.45f }
            .clip(RoundedCornerShape(18.dp))
            .background(bg)
            .border(1.5.dp, color.copy(alpha = 0.18f), RoundedCornerShape(18.dp))
            .clickable(src, LocalIndication.current, enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = Space.s4),
        contentAlignment = Alignment.Center,
    ) { Text(text, color = color, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis) }
}

/** Compact capsule for row trailing actions ("Allow", "Report"). */
@Composable
fun PillButton(text: String, onClick: () -> Unit, enabled: Boolean = true, busy: Boolean = false,
               color: Color = LocalAccent.current.main, bg: Color = LocalAccent.current.soft) {
    val src = remember { MutableInteractionSource() }
    Box(
        Modifier
            .heightIn(min = 38.dp)
            .pressScale(src, 0.9f)
            .graphicsLayer { alpha = if (enabled) 1f else 0.45f }
            .clip(RoundedCornerShape(999.dp))
            .background(bg)
            .border(1.dp, color.copy(alpha = 0.2f), RoundedCornerShape(999.dp))
            .clickable(src, LocalIndication.current, enabled = enabled && !busy, role = Role.Button, onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        if (busy) CircularProgressIndicator(Modifier.size(18.dp), color = color, strokeWidth = 2.dp)
        else Text(text, color = color, style = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.Bold), maxLines = 1)
    }
}

/** Plain accent-coloured text button. */
@Composable
fun PlainButton(text: String, onClick: () -> Unit, color: Color = LocalAccent.current.main, enabled: Boolean = true) =
    TextButton(onClick = onClick, enabled = enabled) { Text(text, color = color, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Bold) }

/** Text field on a soft fill; a gradient ring grows around it while it has focus. */
@Composable
fun WapasField(
    value: String, onValueChange: (String) -> Unit, placeholder: String,
    singleLine: Boolean = true, minHeight: Dp = 54.dp,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    modifier: Modifier = Modifier,
    textStyle: TextStyle = MaterialTheme.typography.bodyLarge,
) {
    val p = LocalPalette.current
    val a = LocalAccent.current
    val src = remember { MutableInteractionSource() }
    val focused by src.collectIsFocusedAsState()
    val ring by animateDpAsState(if (focused) 2.dp else 1.dp, label = "ring")
    val fill by animateColorAsState(if (focused) Color.White else p.fill, label = "fill")
    TextField(
        value = value, onValueChange = onValueChange,
        placeholder = { Text(placeholder, color = p.ink3, style = textStyle.copy(fontWeight = FontWeight.Normal)) },
        singleLine = singleLine,
        textStyle = textStyle,
        keyboardOptions = keyboardOptions,
        interactionSource = src,
        shape = RoundedCornerShape(18.dp),
        colors = TextFieldDefaults.colors(
            focusedContainerColor = fill, unfocusedContainerColor = fill, disabledContainerColor = fill,
            focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent, disabledIndicatorColor = Color.Transparent,
            cursorColor = a.main, focusedTextColor = p.ink, unfocusedTextColor = p.ink,
        ),
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = minHeight)
            .then(if (focused) Modifier.floatShadow(a.main, 18.dp, 10.dp) else Modifier)
            .border(ring, if (focused) Brush.linearGradient(a.gradient) else Brush.linearGradient(listOf(p.separator, p.separator)), RoundedCornerShape(18.dp)),
    )
}

/** Segmented control; a gradient capsule springs to the selected option. */
@Composable
fun Segmented(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    val p = LocalPalette.current
    val a = LocalAccent.current
    val idx = options.indexOfFirst { it.first == selected }.coerceAtLeast(0)
    BoxWithConstraints(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(p.fill).padding(4.dp),
    ) {
        val segW = maxWidth / options.size
        val x by animateDpAsState(segW * idx, spring(dampingRatio = 0.7f, stiffness = Spring.StiffnessMediumLow), label = "seg")
        Box(
            Modifier
                .offset(x = x)
                .width(segW)
                .height(42.dp)
                .floatShadow(a.main, 12.dp, 8.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(Brush.horizontalGradient(a.gradient)),
        )
        Row(Modifier.fillMaxWidth()) {
            options.forEachIndexed { i, (key, label) ->
                val on = i == idx
                val color by animateColorAsState(if (on) Color.White else p.ink2, label = "segc")
                Box(
                    Modifier
                        .weight(1f)
                        .height(42.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .clickable(role = Role.Tab) { onSelect(key) },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(label, style = TextStyle(fontSize = 14.sp, fontWeight = FontWeight.Bold),
                        color = color, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 4.dp))
                }
            }
        }
    }
}

@Composable
fun VSpace(h: Dp) = Spacer(Modifier.height(h))

// ---------------------------------------------------------------- helpers

/** True on the Android emulator, where 10.0.2.2 reaches the host computer. */
val isEmulator: Boolean by lazy {
    Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish") ||
        Build.FINGERPRINT.startsWith("generic") || Build.PRODUCT.contains("sdk")
}

/** Formats an ISO-8601 timestamp in the device's zone; returns the raw string if it doesn't parse. */
fun formatTime(iso: String?): String? {
    if (iso.isNullOrBlank()) return null
    return runCatching {
        DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT)
            .withZone(ZoneId.systemDefault())
            .format(Instant.parse(iso))
    }.getOrDefault(iso)
}
