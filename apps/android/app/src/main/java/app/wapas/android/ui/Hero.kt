package app.wapas.android.ui

import androidx.compose.foundation.Canvas
import kotlinx.coroutines.delay
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Animatable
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

private val ArtInk = Press.green

/** The website's receipt press: sage stock, a 27dp grid, a highlight and two guide circles (one dashed). */
fun Modifier.receiptPress(radius: Dp = 16.dp): Modifier = this
    .clip(RoundedCornerShape(radius))
    .drawBehind {
        drawRect(Press.sage)
        val hl = Offset(size.width * 0.78f, size.height * 0.22f)
        drawCircle(Brush.radialGradient(listOf(Color(0xA8E2EFC2), Color.Transparent), hl, size.width * 0.6f), size.width * 0.6f, hl)
        val step = 27.dp.toPx(); val grid = Color(0x13335E3D)
        var x = 0f
        while (x < size.width) { drawLine(grid, Offset(x, 0f), Offset(x, size.height), 1f); x += step }
        var y = 0f
        while (y < size.height) { drawLine(grid, Offset(0f, y), Offset(size.width, y), 1f); y += step }
        val c = center; val ring = Color(0x453C674A)
        val r = size.maxDimension * 0.43f
        drawCircle(ring, r, c, style = Stroke(1.dp.toPx()))
        drawCircle(ring, r * 1.2f, c, style = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))))
    }
    .border(1.dp, Color(0x33335E3D), RoundedCornerShape(radius))

/** The website's logo mark, drawn from wapas-mark.svg. */
@Composable
fun BrandMark(size: Dp) = Canvas(Modifier.size(size)) {
    val k = this.size.width / 64f
    drawRoundRect(Brush.linearGradient(listOf(Color(0xFF215F45), Color(0xFF0E281E)), Offset.Zero, Offset(this.size.width, this.size.height)), cornerRadius = CornerRadius(17 * k))
    translate(4 * k, 2.5f * k) {
        val arc = Path().apply { moveTo(39.4f * k, 34f * k); cubicTo(44.5f * k, 16f * k, 37f * k, 9.5f * k, 28f * k, 10.5f * k); cubicTo(23.5f * k, 11f * k, 20.5f * k, 13f * k, 18.6f * k, 16f * k) }
        drawPath(arc, Color(0xFFF4F6E3), style = Stroke(4.4f * k, cap = StrokeCap.Round))
        val head = Path().apply { moveTo(12.6f * k, 20.6f * k); lineTo(15.2f * k, 11.4f * k); lineTo(23.4f * k, 16.4f * k); close() }
        drawPath(head, Color(0xFFF4F6E3))
        drawPath(head, Color(0xFFF4F6E3), style = Stroke(1.6f * k, join = StrokeJoin.Round))
        val w = Path().apply { moveTo(13f * k, 31f * k); lineTo(19.5f * k, 49f * k); lineTo(26.5f * k, 36f * k); lineTo(33.5f * k, 49f * k); lineTo(40f * k, 31f * k) }
        drawPath(w, Color(0xFFD6F75E), style = Stroke(6.2f * k, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

/** Monospace, tracked, green caption — the website's eyebrow. */
@Composable
fun Eyebrow(text: String, color: Color = Press.green, modifier: Modifier = Modifier) =
    Text(text.uppercase(), color = color, modifier = modifier, maxLines = 2,
        style = TextStyle(fontFamily = Mono, fontSize = 11.5.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 1.1.sp, lineHeight = 16.sp))

/**
 * Text with the website's highlighter stroke under each line. The stroke draws in from the left
 * (the site's mark-line: .7s, cubic-bezier(.25,.75,.15,1)) after [delayMs].
 */
@Composable
fun HighlightText(text: String, style: TextStyle, color: Color = Press.ink, mark: Color = Press.lime, delayMs: Long = 150,
                  modifier: Modifier = Modifier, textAlign: TextAlign? = null) {
    val reduce = LocalReduceMotion.current
    val prog = remember(text, mark) { Animatable(if (reduce) 1f else 0f) }
    LaunchedEffect(text, mark) { if (!reduce) { delay(delayMs); prog.animateTo(1f, tween(700, easing = CubicBezierEasing(.25f, .75f, .15f, 1f))) } }
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    Text(text, style = style, color = color, textAlign = textAlign, onTextLayout = { layout = it },
        modifier = modifier.drawBehind {
            val l = layout ?: return@drawBehind
            for (i in 0 until l.lineCount) {
                val left = l.getLineLeft(i); val right = l.getLineRight(i)
                val top = l.getLineTop(i); val h = l.getLineBottom(i) - top
                rotate(-1.2f, Offset(left, top + h * 0.75f)) {
                    drawRect(mark, Offset(left - 3f, top + h * 0.56f), Size((right - left + 6f) * prog.value, h * 0.32f))
                }
            }
        })
}

/** Tab header, laid out like the website hero: eyebrow and a highlighted headline, the art on a sage press. */
@Composable
fun TabHero(chip: String, title: String, subtitle: String?, art: @Composable (Modifier) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BrandMark(24.dp)
            Eyebrow(stringResource(R.string.app_name) + " · " + chip)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                HighlightText(title, TextStyle(fontSize = 32.sp, fontWeight = FontWeight.Black, lineHeight = 34.sp, letterSpacing = (-1.6).sp))
                subtitle?.let { Text(it, color = Press.ink.copy(alpha = 0.82f), style = TextStyle(fontSize = 15.sp, lineHeight = 21.sp, fontWeight = FontWeight.Medium)) }
            }
            Box(Modifier.size(116.dp).receiptPress(), contentAlignment = Alignment.Center) { art(Modifier.size(104.dp)) }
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
        drawRoundRect(ArtInk.copy(alpha = 0.14f), Offset(left, top), Size(bw, bh), r)
        drawRoundRect(ArtInk.copy(alpha = 0.42f), Offset(left, top), Size(bw, bh), r, style = Stroke(2.dp.toPx()))
        val tail = Path().apply {
            moveTo(left + bw * 0.2f, top + bh - 1f); lineTo(left + bw * 0.12f, top + bh + 22.dp.toPx()); lineTo(left + bw * 0.36f, top + bh - 1f); close()
        }
        drawPath(tail, ArtInk.copy(alpha = 0.3f))
        listOf(0.8f, 0.6f, 0.72f, 0.42f).forEachIndexed { i, f ->
            val y = top + bh * (0.2f + i * 0.18f)
            drawRoundRect(ArtInk.copy(alpha = 0.5f), Offset(left + bw * 0.1f, y), Size(bw * 0.8f * f, 7.dp.toPx()), CornerRadius(4.dp.toPx()))
        }
        val y = top + bh * (0.06f + 0.88f * t.value)
        val trail = 36.dp.toPx()
        val ts = (y - trail).coerceAtLeast(top)
        drawRect(Brush.verticalGradient(listOf(Color.Transparent, ArtInk.copy(alpha = 0.32f)), startY = ts, endY = y), Offset(left + 4f, ts), Size(bw - 8f, y - ts))
        drawLine(ArtInk, Offset(left - 6.dp.toPx(), y), Offset(left + bw + 6.dp.toPx(), y), strokeWidth = 3.dp.toPx(), cap = StrokeCap.Round)
        drawCircle(ArtInk.copy(alpha = 0.5f), 7.dp.toPx(), Offset(left + bw + 6.dp.toPx(), y))
    }
}

/** Look up: a radar sweep with blips that light up as the beam passes. */
@Composable
fun RadarArt(modifier: Modifier) {
    val t = rememberLoop(2800, label = "radar")
    Canvas(modifier) {
        val c = center; val r = size.minDimension / 2f * 0.9f
        for (i in 1..3) drawCircle(ArtInk.copy(alpha = 0.22f), r * i / 3f, c, style = Stroke(1.5.dp.toPx()))
        drawLine(ArtInk.copy(alpha = 0.14f), Offset(c.x - r, c.y), Offset(c.x + r, c.y), 1.dp.toPx())
        drawLine(ArtInk.copy(alpha = 0.14f), Offset(c.x, c.y - r), Offset(c.x, c.y + r), 1.dp.toPx())
        val angle = t.value * 360f
        rotate(angle, c) {
            drawArc(
                Brush.sweepGradient(0f to Color.Transparent, 0.78f to Color.Transparent, 1f to ArtInk.copy(alpha = 0.55f), center = c),
                startAngle = 280f, sweepAngle = 80f, useCenter = true, topLeft = Offset(c.x - r, c.y - r), size = Size(r * 2, r * 2),
            )
            drawLine(ArtInk, c, Offset(c.x + r, c.y), 2.dp.toPx(), cap = StrokeCap.Round)
        }
        listOf(40f to 0.55f, 155f to 0.8f, 250f to 0.38f, 320f to 0.72f).forEach { (deg, dist) ->
            val since = ((angle - deg) % 360f + 360f) % 360f / 360f
            val alpha = (1f - since).let { it * it }
            val rad = deg * PI.toFloat() / 180f
            val p = Offset(c.x + cos(rad) * r * dist, c.y + sin(rad) * r * dist)
            drawCircle(ArtInk.copy(alpha = 0.25f * alpha), 11.dp.toPx() * (1.2f - alpha * 0.2f), p)
            drawCircle(ArtInk.copy(alpha = 0.35f + 0.65f * alpha), 4.dp.toPx(), p)
        }
        drawCircle(ArtInk, 4.dp.toPx(), c)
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
            drawLine(ArtInk.copy(alpha = 0.18f), pts[i], pts[(i + 1) % pts.size], 1.dp.toPx())
            drawLine(ArtInk.copy(alpha = 0.38f), hub, pts[i], 1.5.dp.toPx())
            val f = (t.value * 3f + i * 0.23f) % 1f
            val packet = Offset(pts[i].x + (hub.x - pts[i].x) * f, pts[i].y + (hub.y - pts[i].y) * f)
            drawCircle(ArtInk.copy(alpha = 0.9f * (1f - f * 0.5f)), 2.6.dp.toPx(), packet)
        }
        pts.forEach { pt ->
            drawCircle(ArtInk.copy(alpha = 0.22f), 11.dp.toPx(), pt)
            drawCircle(ArtInk, 5.dp.toPx(), pt)
        }
        drawCircle(ArtInk.copy(alpha = 0.18f), 22.dp.toPx() + 10.dp.toPx() * pulse.value, hub)
        drawCircle(ArtInk.copy(alpha = 0.35f), 16.dp.toPx(), hub)
        drawCircle(ArtInk, 9.dp.toPx(), hub)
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
        drawPath(path, ArtInk.copy(alpha = 0.22f), style = Stroke(3.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        val m = PathMeasure().apply { setPath(path, false) }
        val len = m.length
        val head = len * t.value
        val seg = Path()
        m.getSegment((head - len * 0.35f).coerceAtLeast(0f), head, seg, true)
        drawPath(seg, ArtInk, style = Stroke(4.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        val hp = m.getPosition(head.coerceAtMost(len - 0.5f))
        drawCircle(ArtInk.copy(alpha = 0.3f), 12.dp.toPx(), hp)
        drawCircle(ArtInk, 5.dp.toPx(), hp)
    }
}

// ---------------------------------------------------------------- Home

/**
 * Home hero: the website's receipt press, with the printer feeding a slip that states only what is true on this
 * phone — whether call warnings can reach the user, how many entries the saved list holds, whether the phone is
 * linked, and when it last synced. The slip feeds in like the site's (1.2s, cubic-bezier(.18,.75,.25,1)).
 */
@Composable
fun HomeHero(vm: MainViewModel) {
    val s = vm.protection
    val on = s.callProtectionActive
    val reduce = LocalReduceMotion.current
    val feed = remember { Animatable(if (reduce) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (!reduce) feed.animateTo(1f, keyframes {
            durationMillis = 1200
            0.9f at 816 using CubicBezierEasing(.18f, .75f, .25f, 1f)
            0.9f at 900
        })
    }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            BrandMark(34.dp)
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.app_name), color = Press.ink, style = TextStyle(fontSize = 21.sp, fontWeight = FontWeight.Black, letterSpacing = (-0.6).sp))
                Text(stringResource(R.string.tagline), color = Press.ink.copy(alpha = 0.7f), style = TextStyle(fontSize = 12.5.sp, fontWeight = FontWeight.Medium))
            }
        }
        Box(Modifier.fillMaxWidth().receiptPress().padding(top = 34.dp, bottom = 26.dp), contentAlignment = Alignment.TopCenter) {
            Box(Modifier.fillMaxWidth(0.84f).graphicsLayer { rotationZ = -3f }) {
                Box(Modifier.padding(top = 14.dp).padding(horizontal = 12.dp).fillMaxWidth().clipToBounds().padding(bottom = 14.dp, end = 6.dp)) {
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .graphicsLayer { translationY = -(1f - feed.value) * size.height * 0.97f }
                            .drawBehind {
                                val tooth = 8.dp.toPx(); val depth = 8.dp.toPx()
                                val edge = Path().apply {
                                    moveTo(0f, size.height - 1f)
                                    var x = 0f
                                    while (x < size.width) { lineTo(x + tooth / 2, size.height + depth); lineTo((x + tooth).coerceAtMost(size.width), size.height - 1f); x += tooth }
                                    close()
                                }
                                drawRect(Color(0x3D283E2D), Offset(5.dp.toPx(), 6.dp.toPx()), size)
                                drawPath(edge, Press.paperEnd)
                            }
                            .background(Brush.verticalGradient(0f to Color(0xFFCBCABE), 0.06f to Press.paper, 0.76f to Color(0xFFFAF8E8), 1f to Press.paperEnd))
                            .padding(start = 16.dp, end = 16.dp, top = 26.dp, bottom = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(verticalAlignment = Alignment.Bottom) {
                            Text(stringResource(R.string.app_name), color = Press.slipInk, modifier = Modifier.weight(1f),
                                style = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.Black, letterSpacing = (-1.2).sp))
                            Text(stringResource(R.string.slip_label), color = Press.slipInk, style = TextStyle(fontFamily = Mono, fontSize = 11.sp))
                        }
                        DashedRule()
                        Text(stringResource(R.string.slip_phone), color = Press.slipInk, style = TextStyle(fontFamily = Mono, fontSize = 11.sp))
                        HighlightText(
                            stringResource(if (on) R.string.protection_on_title else R.string.protection_off_title),
                            TextStyle(fontSize = 26.sp, fontWeight = FontWeight.Black, lineHeight = 29.sp, letterSpacing = (-1).sp),
                            color = if (on) Press.slipInk else Press.brick, mark = if (on) Press.lime else Press.pink, delayMs = if (reduce) 0 else 1050,
                        )
                        Text(
                            if (on) stringResource(R.string.protection_on_sub, s.feedEntries) else stringResource(R.string.protection_off_sub),
                            color = Press.slipInk.copy(alpha = 0.8f), style = TextStyle(fontSize = 13.sp, lineHeight = 18.sp),
                        )
                        DashedRule()
                        SlipLine(stringResource(R.string.hero_stat_saved)) {
                            CountUp(s.feedEntries, TextStyle(fontFamily = Mono, fontSize = 13.sp, fontWeight = FontWeight.Bold), Press.slipInk)
                        }
                        SlipLine(stringResource(R.string.hero_stat_account)) { SlipValue(stringResource(if (vm.paired) R.string.state_linked else R.string.state_not_linked)) }
                        SlipLine(stringResource(R.string.hero_stat_sync)) { SlipValue(shortTime(vm.feed.lastSyncAt) ?: stringResource(R.string.never_short)) }
                        Barcode(Modifier.padding(top = 4.dp).fillMaxWidth(0.7f).height(20.dp))
                    }
                }
                PrinterSlot(Modifier.fillMaxWidth().height(32.dp))
            }
        }
    }
}

@Composable
private fun PrinterSlot(modifier: Modifier) = Box(
    modifier
        .shadow(6.dp, RoundedCornerShape(12.dp), ambientColor = Color(0xFF162A22), spotColor = Color(0xFF162A22))
        .clip(RoundedCornerShape(12.dp))
        .background(Brush.verticalGradient(0f to Color(0xFF497359), 0.46f to Color(0xFF2B513F), 0.47f to Color(0xFF182E24), 1f to Color(0xFF264233)))
        .border(2.dp, Color(0xFF162D24), RoundedCornerShape(12.dp))
        .drawBehind {
            val inset = size.width * 0.05f
            drawRoundRect(Color(0xFF0B1913), Offset(inset, 10.dp.toPx()), Size(size.width - inset * 2, 8.dp.toPx()), CornerRadius(6.dp.toPx()))
        },
)

@Composable
private fun DashedRule() = Canvas(Modifier.fillMaxWidth().height(2.dp)) {
    drawLine(Color(0xFF8D9987), Offset(0f, center.y), Offset(size.width, center.y), 2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(7f, 6f)))
}

@Composable
private fun SlipLine(label: String, value: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = Press.slipInk.copy(alpha = 0.8f), style = TextStyle(fontFamily = Mono, fontSize = 12.sp), maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        value()
    }
}

@Composable
private fun SlipValue(text: String) =
    Text(text, color = Press.slipInk, style = TextStyle(fontFamily = Mono, fontSize = 13.sp, fontWeight = FontWeight.Bold), maxLines = 1, overflow = TextOverflow.Ellipsis)

@Composable
private fun Barcode(modifier: Modifier) = Canvas(modifier) {
    val pattern = intArrayOf(2, 2, 1, 3, 3, 1, 1, 2, 2, 1, 1, 3, 2, 2, 3, 1, 1, 1, 2, 3)
    var x = 0f; var i = 0; val u = 1.6.dp.toPx()
    while (x < size.width) {
        val w = pattern[i % pattern.size] * u
        if (i % 2 == 0) drawRect(Press.slipInk, Offset(x, 0f), Size(w.coerceAtMost(size.width - x), size.height))
        x += w; i++
    }
}

/** The website's dark band link ("Estimate your recovery ↘"): ink stock, white label, lime arrow. Help uses brick. */
@Composable
fun ActionTile(icon: ImageVector, label: String, accent: Accent, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val src = remember { MutableInteractionSource() }
    val help = accent == Accents.Help
    val arrow = if (help) Press.pink else Press.lime
    Column(
        modifier
            .heightIn(min = 124.dp)
            .pressScale(src, 0.95f)
            .clip(RoundedCornerShape(12.dp))
            .background(if (help) Press.brick else Press.ink)
            .clickable(src, LocalIndication.current, role = Role.Button, onClick = onClick)
            .padding(14.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = arrow, modifier = Modifier.size(24.dp))
            Spacer(Modifier.weight(1f))
            Text("↘", color = arrow, style = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.Black))
        }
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
