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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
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

/** The website's sheet shadow: a hairline and a soft, cool drop. [color] is kept for callers and ignored. */
@Suppress("UNUSED_PARAMETER")
fun Modifier.floatShadow(color: Color, radius: Dp = Radius.md, elevation: Dp = 18.dp): Modifier =
    shadow((elevation.value * 0.45f).dp, RoundedCornerShape(radius), clip = false,
        ambientColor = Color(0xFF13233F).copy(alpha = 0.10f), spotColor = Color(0xFF13233F).copy(alpha = 0.30f))

// ---------------------------------------------------------------- page structure

/** Section label: the website's monospace, tracked, green eyebrow. */
@Composable
fun SectionLabel(text: String, color: Color = LocalAccent.current.main) {
    Text(text.uppercase(), color = color, modifier = Modifier.padding(start = 4.dp),
        style = TextStyle(fontFamily = Mono, fontSize = 11.5.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 1.1.sp))
}

/** White sheet with a hairline border; [glow] becomes a coloured top edge, like the website's letter cards. */
@Composable
fun Section(header: String? = null, footer: String? = null, modifier: Modifier = Modifier, glow: Color? = null, content: @Composable ColumnScope.() -> Unit) {
    val p = LocalPalette.current
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        header?.let { SectionLabel(it) }
        Column(
            Modifier
                .fillMaxWidth()
                .floatShadow(Color.Unspecified, elevation = 16.dp)
                .clip(RoundedCornerShape(Radius.md))
                .background(p.surface)
                .border(1.dp, p.separator, RoundedCornerShape(Radius.md)),
        ) {
            if (glow != null) Box(Modifier.fillMaxWidth().height(6.dp).background(glow))
            Column(Modifier.fillMaxWidth().padding(vertical = 4.dp), content = content)
        }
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
fun RowDivider(inset: Dp = 72.dp) = HorizontalDivider(Modifier.padding(start = inset, end = 16.dp), thickness = 1.dp, color = LocalPalette.current.separator)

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
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = tint, modifier = Modifier.size(22.dp))
        }
    }
}

/** Rounded-square tile: a soft wash of [tint] with the glyph in [tint]. */
@Composable
fun IconTile(icon: ImageVector, tint: Color, size: Dp = 42.dp) {
    Box(
        Modifier
            .size(size)
            .clip(RoundedCornerShape(size * 0.24f))
            .background(tint.lighten(0.86f))
            .border(1.dp, tint.copy(alpha = 0.16f), RoundedCornerShape(size * 0.24f)),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(size * 0.54f))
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
    val bar = if (ok) p.ok else p.warn
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(topEnd = 7.dp, bottomEnd = 7.dp)).background(if (ok) p.okSoft else p.warnSoft)
            .drawBehind { drawRect(bar, Offset.Zero, Size(4.dp.toPx(), size.height)) }.padding(start = 14.dp, top = 11.dp, end = 12.dp, bottom = 11.dp),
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

/** The website's primary button: solid forest green, 7dp corners, white label and a lime arrow. */
@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, enabled: Boolean = true, modifier: Modifier = Modifier.fillMaxWidth(),
                  color: Color? = null, busy: Boolean = false) {
    val a = LocalAccent.current
    val src = remember { MutableInteractionSource() }
    val live = enabled && !busy
    val fill = color ?: (if (a.main == Press.green) Press.ink else a.main)
    val arrow = if (fill == Press.green || fill == Press.ink) Press.lime else Color.White.copy(alpha = 0.85f)
    Box(
        modifier
            .height(54.dp)
            .pressScale(src, 0.97f)
            .graphicsLayer { alpha = if (enabled) 1f else 0.42f }
            .clip(CircleShape)
            .background(fill)
            .clickable(src, LocalIndication.current, enabled = live, role = Role.Button, onClick = onClick)
            .padding(horizontal = Space.s4),
        contentAlignment = Alignment.Center,
    ) {
        if (busy) CircularProgressIndicator(Modifier.size(22.dp), color = Color.White, strokeWidth = 2.5.dp)
        else Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(text, color = Color.White, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            Text("↗", color = arrow, style = TextStyle(fontSize = 18.sp, fontWeight = FontWeight.Black))
        }
    }
}

/** The website's secondary button: transparent with a 2dp outline in the action colour. */
@Composable
fun SecondaryButton(text: String, onClick: () -> Unit, enabled: Boolean = true, modifier: Modifier = Modifier.fillMaxWidth(),
                    color: Color = LocalAccent.current.main, @Suppress("UNUSED_PARAMETER") bg: Color = Color.Transparent) {
    val src = remember { MutableInteractionSource() }
    Box(
        modifier
            .height(54.dp)
            .pressScale(src, 0.97f)
            .graphicsLayer { alpha = if (enabled) 1f else 0.45f }
            .clip(CircleShape)
            .background(Color.White)
            .border(1.5.dp, if (color == Press.green) Color(0xFFC9D5C6) else color, CircleShape)
            .clickable(src, LocalIndication.current, enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = Space.s4),
        contentAlignment = Alignment.Center,
    ) { Text(text, color = if (color == Press.green) Press.ink else color, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis) }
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
            .border(1.5.dp, color.copy(alpha = 0.55f), RoundedCornerShape(999.dp))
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
    TextButton(onClick = onClick, enabled = enabled) { Text(text, color = color, style = MaterialTheme.typography.bodyLarge.copy(textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline), fontWeight = FontWeight.Bold) }

/** White field with the website's sage-grey rule; it turns green with a soft ring while focused. */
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
    val edge by animateColorAsState(if (focused) a.main else Press.rule, label = "edge")
    val halo by animateColorAsState(if (focused) a.main.copy(alpha = 0.14f) else Color.Transparent, label = "halo")
    TextField(
        value = value, onValueChange = onValueChange,
        placeholder = { Text(placeholder, color = p.ink3, style = textStyle.copy(fontWeight = FontWeight.Normal)) },
        singleLine = singleLine,
        textStyle = textStyle,
        keyboardOptions = keyboardOptions,
        interactionSource = src,
        shape = RoundedCornerShape(Radius.sm),
        colors = TextFieldDefaults.colors(
            focusedContainerColor = Color.White, unfocusedContainerColor = Color.White, disabledContainerColor = Color.White,
            focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent, disabledIndicatorColor = Color.Transparent,
            cursorColor = a.main, focusedTextColor = p.ink, unfocusedTextColor = p.ink,
        ),
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = minHeight)
            .border(4.dp, halo, RoundedCornerShape(Radius.sm + 3.dp))
            .padding(3.dp)
            .border(ring, edge, RoundedCornerShape(Radius.sm)),
    )
}

/** The website's "Today / Day 5 / Day 9" switch: a green block springs to the chosen option. */
@Composable
fun Segmented(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    val p = LocalPalette.current
    val a = LocalAccent.current
    val idx = options.indexOfFirst { it.first == selected }.coerceAtLeast(0)
    BoxWithConstraints(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(11.dp)).background(Color(0xFFE6EBDD)).border(1.dp, Press.rule, RoundedCornerShape(11.dp)).padding(4.dp),
    ) {
        val segW = maxWidth / options.size
        val x by animateDpAsState(segW * idx, spring(dampingRatio = 0.72f, stiffness = Spring.StiffnessMediumLow), label = "seg")
        Box(Modifier.offset(x = x).width(segW).height(42.dp).clip(RoundedCornerShape(Radius.sm + 1.dp)).background(a.main))
        Row(Modifier.fillMaxWidth()) {
            options.forEachIndexed { i, (key, label) ->
                val on = i == idx
                val color by animateColorAsState(if (on) Press.cream else p.ink2, label = "segc")
                Box(
                    Modifier
                        .weight(1f)
                        .height(42.dp)
                        .clip(RoundedCornerShape(Radius.sm))
                        .clickable(role = Role.Tab) { onSelect(key) },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(label, style = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.Bold),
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
