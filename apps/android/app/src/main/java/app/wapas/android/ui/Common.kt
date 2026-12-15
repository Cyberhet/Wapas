package app.wapas.android.ui

import android.os.Build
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

// ---------------------------------------------------------------- page structure

/** Large title at the top of each tab. */
@Composable
fun ScreenHeader(title: String, subtitle: String? = null) {
    Column(Modifier.appear(0).padding(start = Space.s1, top = Space.s3, bottom = Space.s1), verticalArrangement = Arrangement.spacedBy(Space.s1)) {
        Text(title, style = MaterialTheme.typography.displaySmall)
        subtitle?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
    }
}

/** Grouped section: small grey header, white rounded body, optional grey footer. */
@Composable
fun Section(header: String? = null, footer: String? = null, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val p = LocalPalette.current
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        header?.let {
            Text(it.uppercase(), style = MaterialTheme.typography.bodySmall, color = p.ink3, modifier = Modifier.padding(start = Space.s4))
        }
        Column(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(Radius.md))
                .background(p.surface),
            content = content,
        )
        footer?.let {
            Text(it, style = MaterialTheme.typography.bodySmall, color = p.ink3, modifier = Modifier.padding(horizontal = Space.s4))
        }
    }
}

/** A section whose body is padded free-form content. */
@Composable
fun SectionCard(header: String? = null, footer: String? = null, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) =
    Section(header, footer, modifier) {
        Column(Modifier.padding(Space.s4), verticalArrangement = Arrangement.spacedBy(Space.s3), content = content)
    }

/** Hairline between rows, inset to line up with row text. */
@Composable
fun RowDivider(inset: Dp = 60.dp) = HorizontalDivider(Modifier.padding(start = inset), thickness = 0.5.dp, color = LocalPalette.current.separator)

/** One list row: optional icon circle, title/subtitle, trailing slot. Tappable when [onClick] is set. */
@Composable
fun ListRow(
    title: String,
    subtitle: String? = null,
    icon: ImageVector? = null,
    tint: Color = LocalPalette.current.primary,
    iconBg: Color = LocalPalette.current.primarySoft,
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
            .heightIn(min = 56.dp)
            .then(if (onClick != null) Modifier.pressScale(src, 0.98f).clickable(src, LocalIndication.current, role = Role.Button, onClick = onClick) else Modifier)
            .padding(horizontal = Space.s4, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Space.s3),
    ) {
        icon?.let { IconCircle(it, tint, iconBg, 32.dp) }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = MaterialTheme.typography.bodyLarge, color = titleColor)
            subtitle?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = p.ink3) }
        }
        trailing?.invoke(this)
        if (chevron) Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = p.ink3.copy(alpha = 0.6f))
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
    Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(Space.s2)) {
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

/** Filled, full-width-friendly primary button. */
@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, enabled: Boolean = true, modifier: Modifier = Modifier.fillMaxWidth(),
                  color: Color = LocalPalette.current.primary, busy: Boolean = false) {
    val p = LocalPalette.current
    val src = remember { MutableInteractionSource() }
    Button(
        onClick = onClick, enabled = enabled && !busy, interactionSource = src,
        modifier = modifier.height(50.dp).pressScale(src),
        shape = RoundedCornerShape(12.dp),
        colors = ButtonDefaults.buttonColors(containerColor = color, contentColor = p.onPrimary,
            disabledContainerColor = color.copy(alpha = 0.35f), disabledContentColor = p.onPrimary),
        contentPadding = PaddingValues(horizontal = Space.s4),
    ) {
        if (busy) CircularProgressIndicator(Modifier.size(20.dp), color = p.onPrimary, strokeWidth = 2.dp)
        else Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** Tinted secondary button (soft background, accent text). */
@Composable
fun SecondaryButton(text: String, onClick: () -> Unit, enabled: Boolean = true, modifier: Modifier = Modifier.fillMaxWidth(),
                    color: Color = LocalPalette.current.primary, bg: Color = LocalPalette.current.primarySoft) {
    val src = remember { MutableInteractionSource() }
    Button(
        onClick = onClick, enabled = enabled, interactionSource = src,
        modifier = modifier.height(50.dp).pressScale(src),
        shape = RoundedCornerShape(12.dp),
        colors = ButtonDefaults.buttonColors(containerColor = bg, contentColor = color,
            disabledContainerColor = bg.copy(alpha = 0.5f), disabledContentColor = color.copy(alpha = 0.4f)),
        elevation = null,
        contentPadding = PaddingValues(horizontal = Space.s4),
    ) { Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis) }
}

/** Compact capsule for row trailing actions ("Allow", "Report"). */
@Composable
fun PillButton(text: String, onClick: () -> Unit, enabled: Boolean = true, busy: Boolean = false,
               color: Color = LocalPalette.current.primary, bg: Color = LocalPalette.current.primarySoft) {
    val src = remember { MutableInteractionSource() }
    Button(
        onClick = onClick, enabled = enabled && !busy, interactionSource = src,
        modifier = Modifier.heightIn(min = 34.dp).pressScale(src, 0.92f),
        shape = RoundedCornerShape(999.dp),
        colors = ButtonDefaults.buttonColors(containerColor = bg, contentColor = color,
            disabledContainerColor = bg.copy(alpha = 0.5f), disabledContentColor = color.copy(alpha = 0.4f)),
        elevation = null,
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 0.dp),
    ) {
        if (busy) CircularProgressIndicator(Modifier.size(16.dp), color = color, strokeWidth = 2.dp)
        else Text(text, style = MaterialTheme.typography.labelMedium.copy(fontSize = MaterialTheme.typography.bodyMedium.fontSize), maxLines = 1)
    }
}

/** Plain accent-coloured text button. */
@Composable
fun PlainButton(text: String, onClick: () -> Unit, color: Color = LocalPalette.current.primary, enabled: Boolean = true) =
    TextButton(onClick = onClick, enabled = enabled) { Text(text, color = color, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium) }

/** Borderless filled text field on a light grey fill. */
@Composable
fun WapasField(
    value: String, onValueChange: (String) -> Unit, placeholder: String,
    singleLine: Boolean = true, minHeight: Dp = 50.dp,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    modifier: Modifier = Modifier,
) {
    val p = LocalPalette.current
    TextField(
        value = value, onValueChange = onValueChange,
        placeholder = { Text(placeholder, color = p.ink3, style = MaterialTheme.typography.bodyLarge) },
        singleLine = singleLine,
        textStyle = MaterialTheme.typography.bodyLarge,
        keyboardOptions = keyboardOptions,
        shape = RoundedCornerShape(12.dp),
        colors = TextFieldDefaults.colors(
            focusedContainerColor = p.fill, unfocusedContainerColor = p.fill, disabledContainerColor = p.fill,
            focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent, disabledIndicatorColor = Color.Transparent,
            cursorColor = p.primary, focusedTextColor = p.ink, unfocusedTextColor = p.ink,
        ),
        modifier = modifier.fillMaxWidth().heightIn(min = minHeight),
    )
}

/** iOS-style segmented control; the white pill slides to the selected option. */
@Composable
fun Segmented(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    val p = LocalPalette.current
    val idx = options.indexOfFirst { it.first == selected }.coerceAtLeast(0)
    BoxWithConstraints(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(p.fill).padding(2.dp),
    ) {
        val segW = maxWidth / options.size
        val x by animateDpAsState(segW * idx, spring(dampingRatio = 0.75f, stiffness = Spring.StiffnessMediumLow), label = "seg")
        Box(
            Modifier
                .offset(x = x)
                .width(segW)
                .heightIn(min = 36.dp)
                .shadow(2.dp, RoundedCornerShape(8.dp))
                .clip(RoundedCornerShape(8.dp))
                .background(p.surface),
        )
        Row(Modifier.fillMaxWidth()) {
            options.forEachIndexed { i, (key, label) ->
                val on = i == idx
                val color by animateColorAsState(if (on) p.ink else p.ink2, label = "segc")
                Box(
                    Modifier
                        .weight(1f)
                        .heightIn(min = 36.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .clickable(role = Role.Tab) { onSelect(key) },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(label, style = MaterialTheme.typography.labelMedium.copy(fontSize = MaterialTheme.typography.bodyMedium.fontSize),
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
