package app.wapas.android.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.GppGood
import androidx.compose.material.icons.outlined.GppMaybe
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.wapas.android.R
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

private val HeroOff = listOf(Color(0xFF1E2433), Color(0xFF3A4256), Color(0xFF6B7488))
private val Amber = Color(0xFFFFC46B)
private val HeroText = Shadow(Color.Black.copy(alpha = 0.22f), Offset(0f, 3f), 12f)

/** Gradient body shared by every hero: drifting light, a coloured under-glow and a faint dot grid. */
fun Modifier.heroBackground(colors: List<Color>, drift: State<Float>, radius: Dp = 32.dp): Modifier = this
    .floatShadow(colors[1], radius, 26.dp)
    .clip(RoundedCornerShape(radius))
    .drawBehind {
        val s = drift.value
        drawRect(Brush.linearGradient(colors, start = Offset(-size.width * 0.3f * s, 0f), end = Offset(size.width * (1f + 0.3f * (1f - s)), size.height)))
        val c1 = Offset(size.width * (0.15f + 0.7f * s), size.height * 0.08f)
        drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.24f), Color.Transparent), c1, size.width * 0.55f), size.width * 0.55f, c1)
        val c2 = Offset(size.width * (0.95f - 0.6f * s), size.height * 1.05f)
        drawCircle(Brush.radialGradient(listOf(colors[2].copy(alpha = 0.6f), Color.Transparent), c2, size.width * 0.65f), size.width * 0.65f, c2)
        val step = 22.dp.toPx()
        val dot = 1.2.dp.toPx()
        var x = step / 2
        while (x < size.width) {
            var y = step / 2
            while (y < size.height) { drawCircle(Color.White.copy(alpha = 0.08f), dot, Offset(x, y)); y += step }
            x += step
        }
    }

@Composable
fun GlassChip(text: String) {
    Row(
        Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(Color.White.copy(alpha = 0.16f))
            .border(1.dp, Color.White.copy(alpha = 0.28f), RoundedCornerShape(999.dp))
            .padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(Modifier.size(7.dp).clip(CircleShape).background(Color.White))
        Text(text, color = Color.White, style = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 1.2.sp), maxLines = 1)
    }
}

/** Big gradient header for a tab, with that tab's own animated artwork in the corner. */
@Composable
fun TabHero(chip: String, title: String, subtitle: String?, art: @Composable (Modifier) -> Unit) {
    val a = LocalAccent.current
    val drift = rememberLoop(6000, reverse = true, label = "drift")
    Box(Modifier.fillMaxWidth().heroBackground(a.gradient, drift)) {
        art(Modifier.align(Alignment.TopEnd).offset(x = 26.dp, y = (-6).dp).size(186.dp))
        Column(Modifier.fillMaxWidth().padding(horizontal = 22.dp, vertical = 22.dp)) {
            GlassChip(stringResource(R.string.app_name) + "  ·  " + chip.uppercase())
            Spacer(Modifier.height(84.dp))
            Text(title, color = Color.White,
                style = TextStyle(fontSize = 30.sp, fontWeight = FontWeight.Black, lineHeight = 34.sp, letterSpacing = (-0.8).sp, shadow = HeroText))
            subtitle?.let {
                Spacer(Modifier.height(8.dp))
                Text(it, color = Color.White.copy(alpha = 0.88f), style = TextStyle(fontSize = 15.sp, lineHeight = 21.sp, shadow = HeroText))
            }
        }
    }
}

// ---------------------------------------------------------------- per-tab artwork

/** Check: a message bubble with a laser line scanning it. */
@Composable
fun ScanArt(modifier: Modifier) {
    val t = rememberLoop(2000, reverse = true, label = "scan")
    Canvas(modifier) {
        val w = size.width; val h = size.height
        val bw = w * 0.74f; val bh = h * 0.56f; val left = (w - bw) / 2; val top = h * 0.16f
        val r = CornerRadius(26.dp.toPx())
        drawRoundRect(Color.White.copy(alpha = 0.14f), Offset(left, top), Size(bw, bh), r)
        drawRoundRect(Color.White.copy(alpha = 0.42f), Offset(left, top), Size(bw, bh), r, style = Stroke(2.dp.toPx()))
        val tail = Path().apply {
            moveTo(left + bw * 0.2f, top + bh - 1f); lineTo(left + bw * 0.12f, top + bh + 22.dp.toPx()); lineTo(left + bw * 0.36f, top + bh - 1f); close()
        }
        drawPath(tail, Color.White.copy(alpha = 0.3f))
        listOf(0.8f, 0.6f, 0.72f, 0.42f).forEachIndexed { i, f ->
            val y = top + bh * (0.2f + i * 0.18f)
            drawRoundRect(Color.White.copy(alpha = 0.5f), Offset(left + bw * 0.1f, y), Size(bw * 0.8f * f, 7.dp.toPx()), CornerRadius(4.dp.toPx()))
        }
        val y = top + bh * (0.06f + 0.88f * t.value)
        val trail = 36.dp.toPx()
        val ts = (y - trail).coerceAtLeast(top)
        drawRect(Brush.verticalGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.32f)), startY = ts, endY = y), Offset(left + 4f, ts), Size(bw - 8f, y - ts))
        drawLine(Color.White, Offset(left - 6.dp.toPx(), y), Offset(left + bw + 6.dp.toPx(), y), strokeWidth = 3.dp.toPx(), cap = StrokeCap.Round)
        drawCircle(Color.White.copy(alpha = 0.5f), 7.dp.toPx(), Offset(left + bw + 6.dp.toPx(), y))
    }
}

/** Look up: a radar sweep with blips that light up as the beam passes. */
@Composable
fun RadarArt(modifier: Modifier) {
    val t = rememberLoop(2800, label = "radar")
    Canvas(modifier) {
        val c = center; val r = size.minDimension / 2f * 0.9f
        for (i in 1..3) drawCircle(Color.White.copy(alpha = 0.22f), r * i / 3f, c, style = Stroke(1.5.dp.toPx()))
        drawLine(Color.White.copy(alpha = 0.14f), Offset(c.x - r, c.y), Offset(c.x + r, c.y), 1.dp.toPx())
        drawLine(Color.White.copy(alpha = 0.14f), Offset(c.x, c.y - r), Offset(c.x, c.y + r), 1.dp.toPx())
        val angle = t.value * 360f
        rotate(angle, c) {
            drawArc(
                Brush.sweepGradient(0f to Color.Transparent, 0.78f to Color.Transparent, 1f to Color.White.copy(alpha = 0.55f), center = c),
                startAngle = 280f, sweepAngle = 80f, useCenter = true, topLeft = Offset(c.x - r, c.y - r), size = Size(r * 2, r * 2),
            )
            drawLine(Color.White, c, Offset(c.x + r, c.y), 2.dp.toPx(), cap = StrokeCap.Round)
        }
        listOf(40f to 0.55f, 155f to 0.8f, 250f to 0.38f, 320f to 0.72f).forEach { (deg, dist) ->
            val since = ((angle - deg) % 360f + 360f) % 360f / 360f
            val alpha = (1f - since).let { it * it }
            val rad = deg * PI.toFloat() / 180f
            val p = Offset(c.x + cos(rad) * r * dist, c.y + sin(rad) * r * dist)
            drawCircle(Color.White.copy(alpha = 0.25f * alpha), 11.dp.toPx() * (1.2f - alpha * 0.2f), p)
            drawCircle(Color.White.copy(alpha = 0.35f + 0.65f * alpha), 4.dp.toPx(), p)
        }
        drawCircle(Color.White, 4.dp.toPx(), c)
    }
}

/** Network: phones linked to the shared list, with reports travelling along the links. */
@Composable
fun ConstellationArt(modifier: Modifier) {
    val t = rememberLoop(7000, label = "nodes")
    val pulse = rememberLoop(1600, reverse = true, label = "hub")
    val base = remember { listOf(0.2f to 0.3f, 0.8f to 0.24f, 0.14f to 0.7f, 0.86f to 0.68f, 0.52f to 0.1f, 0.56f to 0.9f) }
    Canvas(modifier) {
        val w = size.width; val h = size.height
        val hub = Offset(w * 0.5f, h * 0.5f)
        val pts = base.mapIndexed { i, (bx, by) ->
            val ph = 2f * PI.toFloat() * (t.value + i * 0.17f)
            Offset(w * (bx + sin(ph) * 0.035f), h * (by + cos(ph * 1.3f) * 0.035f))
        }
        for (i in pts.indices) {
            drawLine(Color.White.copy(alpha = 0.18f), pts[i], pts[(i + 1) % pts.size], 1.dp.toPx())
            drawLine(Color.White.copy(alpha = 0.38f), hub, pts[i], 1.5.dp.toPx())
            val f = (t.value * 3f + i * 0.23f) % 1f
            val packet = Offset(pts[i].x + (hub.x - pts[i].x) * f, pts[i].y + (hub.y - pts[i].y) * f)
            drawCircle(Color.White.copy(alpha = 0.9f * (1f - f * 0.5f)), 2.6.dp.toPx(), packet)
        }
        pts.forEach { pt ->
            drawCircle(Color.White.copy(alpha = 0.22f), 11.dp.toPx(), pt)
            drawCircle(Color.White, 5.dp.toPx(), pt)
        }
        drawCircle(Color.White.copy(alpha = 0.18f), 22.dp.toPx() + 10.dp.toPx() * pulse.value, hub)
        drawCircle(Color.White.copy(alpha = 0.35f), 16.dp.toPx(), hub)
        drawCircle(Color.White, 9.dp.toPx(), hub)
    }
}

/** Help: a heartbeat line — act in the first hours. */
@Composable
fun PulseLineArt(modifier: Modifier) {
    val t = rememberLoop(1900, label = "ecg")
    Canvas(modifier) {
        val w = size.width; val h = size.height; val mid = h * 0.46f
        val pts = listOf(0f to 0f, 0.22f to 0f, 0.3f to -0.08f, 0.36f to 0f, 0.42f to 0f, 0.47f to 0.18f, 0.54f to -0.32f, 0.6f to 0.28f, 0.65f to 0f, 0.74f to 0f, 0.8f to -0.12f, 0.87f to 0f, 1f to 0f)
        val path = Path().apply {
            pts.forEachIndexed { i, (x, y) -> val o = Offset(w * x, mid + h * y); if (i == 0) moveTo(o.x, o.y) else lineTo(o.x, o.y) }
        }
        drawPath(path, Color.White.copy(alpha = 0.22f), style = Stroke(3.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        val m = PathMeasure().apply { setPath(path, false) }
        val len = m.length
        val head = len * t.value
        val seg = Path()
        m.getSegment((head - len * 0.35f).coerceAtLeast(0f), head, seg, true)
        drawPath(seg, Color.White, style = Stroke(4.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        val hp = m.getPosition(head.coerceAtMost(len - 0.5f))
        drawCircle(Color.White.copy(alpha = 0.3f), 12.dp.toPx(), hp)
        drawCircle(Color.White, 5.dp.toPx(), hp)
    }
}

// ---------------------------------------------------------------- Home

/**
 * Home hero. It states only what is true on this phone: whether call warnings can reach the user,
 * how many entries the saved list holds, whether the phone is linked, and when it last synced.
 */
@Composable
fun HomeHero(vm: MainViewModel) {
    val s = vm.protection
    val on = s.callProtectionActive
    val colors = if (on) Accents.Home.gradient else HeroOff
    val drift = rememberLoop(6000, reverse = true, label = "drift")
    val orbit = rememberLoop(9000, label = "orbit")
    val ringColor = if (on) Color.White else Amber
    Box(Modifier.fillMaxWidth().heroBackground(colors, drift).padding(horizontal = 20.dp, vertical = 22.dp)) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.app_name), color = Color.White,
                        style = TextStyle(fontSize = 18.sp, fontWeight = FontWeight.Black, letterSpacing = 3.sp))
                    Text(stringResource(R.string.tagline), color = Color.White.copy(alpha = 0.75f), style = TextStyle(fontSize = 13.sp))
                }
            }
            Box(contentAlignment = Alignment.Center) {
                Canvas(Modifier.size(190.dp)) {
                    val r = size.minDimension / 2f * 0.9f
                    drawCircle(ringColor.copy(alpha = 0.16f), r, style = Stroke(1.dp.toPx()))
                    for (i in 0 until 3) {
                        val a = 2f * PI.toFloat() * (orbit.value + i / 3f)
                        drawCircle(ringColor.copy(alpha = 0.9f - i * 0.2f), (4.5f - i).dp.toPx(), Offset(center.x + cos(a) * r, center.y + sin(a) * r))
                    }
                }
                PulseRings(color = ringColor, size = 160.dp) {
                    Box(
                        Modifier.size(88.dp).clip(CircleShape).background(Brush.linearGradient(listOf(Color.White.copy(alpha = 0.32f), Color.White.copy(alpha = 0.1f))))
                            .border(1.5.dp, Color.White.copy(alpha = 0.45f), CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(if (on) Icons.Outlined.GppGood else Icons.Outlined.GppMaybe, contentDescription = null, tint = ringColor, modifier = Modifier.size(48.dp))
                    }
                }
            }
            Text(
                stringResource(if (on) R.string.protection_on_title else R.string.protection_off_title),
                color = Color.White, textAlign = TextAlign.Center,
                style = TextStyle(fontSize = 30.sp, fontWeight = FontWeight.Black, letterSpacing = (-0.8).sp, lineHeight = 34.sp, shadow = HeroText),
            )
            Text(
                if (on) stringResource(R.string.protection_on_sub, s.feedEntries) else stringResource(R.string.protection_off_sub),
                color = Color.White.copy(alpha = 0.88f), textAlign = TextAlign.Center, style = TextStyle(fontSize = 15.sp, lineHeight = 21.sp),
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatTile(stringResource(R.string.hero_stat_saved)) {
                    CountUp(s.feedEntries, TextStyle(fontSize = 20.sp, fontWeight = FontWeight.Black, lineHeight = 26.sp), Color.White)
                }
                StatTile(stringResource(R.string.hero_stat_account)) {
                    TileValue(stringResource(if (vm.paired) R.string.state_linked else R.string.state_not_linked))
                }
                StatTile(stringResource(R.string.hero_stat_sync)) {
                    TileValue(shortTime(vm.feed.lastSyncAt) ?: stringResource(R.string.never_short))
                }
            }
        }
    }
}

@Composable
private fun RowScope.StatTile(label: String, value: @Composable () -> Unit) {
    Column(
        Modifier
            .weight(1f)
            .clip(RoundedCornerShape(18.dp))
            .background(Color.White.copy(alpha = 0.14f))
            .border(1.dp, Color.White.copy(alpha = 0.22f), RoundedCornerShape(18.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(label, color = Color.White.copy(alpha = 0.75f), style = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.SemiBold), maxLines = 1, overflow = TextOverflow.Ellipsis)
        value()
    }
}

@Composable
private fun TileValue(text: String) =
    Text(text, color = Color.White, style = TextStyle(fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, lineHeight = 26.sp), maxLines = 1, overflow = TextOverflow.Ellipsis)

/** A big gradient shortcut in the colours of the tab it opens. */
@Composable
fun ActionTile(icon: ImageVector, label: String, accent: Accent, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val src = remember { MutableInteractionSource() }
    Column(
        modifier
            .heightIn(min = 132.dp)
            .pressScale(src, 0.93f)
            .floatShadow(accent.main, 24.dp, 16.dp)
            .clip(RoundedCornerShape(24.dp))
            .background(Brush.linearGradient(listOf(accent.glow, accent.main, accent.deep)))
            .glint()
            .clickable(src, LocalIndication.current, role = Role.Button, onClick = onClick)
            .padding(14.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Box(
            Modifier.size(44.dp).clip(RoundedCornerShape(14.dp)).background(Color.White.copy(alpha = 0.22f))
                .border(1.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(14.dp)),
            contentAlignment = Alignment.Center,
        ) { Icon(icon, null, tint = Color.White, modifier = Modifier.size(24.dp)) }
        Spacer(Modifier.height(14.dp))
        Text(label, color = Color.White, style = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.ExtraBold, lineHeight = 19.sp), maxLines = 3)
    }
}

/** "2:35 AM" for today, "15 Dec" otherwise; null when there is no time. */
fun shortTime(iso: String?): String? {
    if (iso.isNullOrBlank()) return null
    return runCatching {
        val zone = ZoneId.systemDefault()
        val t = Instant.parse(iso).atZone(zone)
        if (t.toLocalDate() == LocalDate.now(zone)) DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).format(t)
        else DateTimeFormatter.ofPattern("d MMM").format(t)
    }.getOrNull()
}
