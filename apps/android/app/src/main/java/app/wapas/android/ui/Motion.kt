package app.wapas.android.ui

import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

/**
 * Motion for the 16 Dec "alive" pass. Every looping or decorative animation checks [LocalReduceMotion],
 * which follows the phone's "Remove animations" setting (animator duration scale 0).
 */
val LocalReduceMotion = compositionLocalOf { false }

@Composable
fun rememberReduceMotion(): Boolean {
    val cr = LocalContext.current.contentResolver
    return remember { runCatching { Settings.Global.getFloat(cr, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }.getOrDefault(false) }
}

/** Fades and lifts content in when it first appears, staggered by [index]. */
fun Modifier.appear(index: Int = 0): Modifier = composed {
    val reduce = LocalReduceMotion.current
    val progress = remember { Animatable(if (reduce) 1f else 0f) }
    val lift = with(LocalDensity.current) { 18.dp.toPx() }
    LaunchedEffect(Unit) {
        if (!reduce) {
            delay(index * 55L)
            progress.animateTo(1f, tween(420, easing = FastOutSlowInEasing))
        }
    }
    graphicsLayer {
        alpha = progress.value
        translationY = (1f - progress.value) * lift
    }
}

/** Springy shrink while pressed. */
fun Modifier.pressScale(source: InteractionSource, pressed: Float = 0.96f): Modifier = composed {
    val isPressed by source.collectIsPressedAsState()
    val scale by animateFloatAsState(if (isPressed) pressed else 1f, spring(dampingRatio = 0.55f, stiffness = Spring.StiffnessMedium), label = "press")
    graphicsLayer { scaleX = scale; scaleY = scale }
}

/** Radar-style rings expanding from the centre, behind [content]. */
@Composable
fun PulseRings(color: Color, size: Dp, rings: Int = 3, periodMs: Int = 2600, content: @Composable BoxScope.() -> Unit) {
    val reduce = LocalReduceMotion.current
    Box(Modifier.size(size), contentAlignment = Alignment.Center) {
        if (!reduce) {
            val t = rememberInfiniteTransition(label = "pulse")
            val phase by t.animateFloat(0f, 1f, infiniteRepeatable(tween(periodMs, easing = LinearEasing)), label = "phase")
            Canvas(Modifier.size(size)) {
                val maxR = this.size.minDimension / 2f
                for (i in 0 until rings) {
                    val f = (phase + i.toFloat() / rings) % 1f
                    drawCircle(color.copy(alpha = (1f - f) * 0.45f), radius = maxR * (0.38f + 0.62f * f), style = Stroke(width = 2.dp.toPx()))
                }
            }
        } else {
            Canvas(Modifier.size(size)) { drawCircle(color.copy(alpha = 0.25f), radius = this.size.minDimension / 2.6f, style = Stroke(2.dp.toPx())) }
        }
        content()
    }
}

/** A number that counts up to [value]. */
@Composable
fun CountUp(value: Int, style: TextStyle, color: Color, modifier: Modifier = Modifier) {
    val reduce = LocalReduceMotion.current
    val shown by animateIntAsState(value, if (reduce) tween(0) else tween(900, easing = FastOutSlowInEasing), label = "count")
    Text(shown.toString(), style = style, color = color, modifier = modifier)
}

/**
 * Semicircular gauge that sweeps to [score] (0–100). The number is the rule-weight sum, not a probability;
 * the caption under it says so.
 */
@Composable
fun RiskGauge(score: Int, color: Color, track: Color, label: String, caption: String, modifier: Modifier = Modifier) {
    val reduce = LocalReduceMotion.current
    val target = score.coerceIn(0, 100) / 100f
    val sweep = remember(score) { Animatable(if (reduce) target else 0f) }
    LaunchedEffect(score) { if (!reduce) sweep.animateTo(target, spring(dampingRatio = 0.62f, stiffness = 60f)) }
    Box(modifier.fillMaxWidth().height(150.dp), contentAlignment = Alignment.BottomCenter) {
        Canvas(Modifier.size(width = 240.dp, height = 140.dp)) {
            val stroke = 18.dp.toPx()
            val d = size.width - stroke
            val topLeft = Offset(stroke / 2, stroke / 2)
            val arc = Size(d, d)
            drawArc(track, 180f, 180f, false, topLeft, arc, style = Stroke(stroke, cap = StrokeCap.Round))
            if (sweep.value > 0.005f) {
                drawArc(
                    Brush.sweepGradient(0f to color, 0.5f to color.copy(alpha = 0.55f), 1f to color, center = Offset(size.width / 2, stroke / 2 + d / 2)),
                    180f, 180f * sweep.value, false, topLeft, arc, style = Stroke(stroke, cap = StrokeCap.Round),
                )
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            CountUp(score, TextStyle(fontSize = 44.sp, fontWeight = FontWeight.Bold, letterSpacing = (-1).sp), color)
            Text(label, style = MaterialTheme.typography.titleMedium, color = color)
            Text(caption, style = MaterialTheme.typography.bodySmall)
        }
    }
}

/** Thin moving highlight shown while a check runs. */
@Composable
fun ScanningBar(color: Color, modifier: Modifier = Modifier) {
    val reduce = LocalReduceMotion.current
    val t = rememberInfiniteTransition(label = "scan")
    val x by t.animateFloat(-0.4f, 1.4f, infiniteRepeatable(tween(1100, easing = LinearEasing), RepeatMode.Restart), label = "x")
    Canvas(modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(2.dp))) {
        drawRect(color.copy(alpha = 0.15f))
        val w = size.width * 0.4f
        val start = if (reduce) 0f else size.width * x
        drawRect(Brush.horizontalGradient(listOf(Color.Transparent, color, Color.Transparent), startX = start, endX = start + w), topLeft = Offset(start, 0f), size = Size(w, size.height))
    }
}

/** Slow continuous rotation (for a syncing icon). */
@Composable
fun rememberSpin(active: Boolean): Float {
    if (!active || LocalReduceMotion.current) return 0f
    val t = rememberInfiniteTransition(label = "spin")
    val r by t.animateFloat(0f, 360f, infiniteRepeatable(tween(1000, easing = LinearEasing)), label = "r")
    return r
}

/** Gentle breathing scale, for the emergency button's halo. */
@Composable
fun rememberBreath(): Float {
    if (LocalReduceMotion.current) return 1f
    val t = rememberInfiniteTransition(label = "breath")
    val s by t.animateFloat(1f, 1.06f, infiniteRepeatable(tween(1400, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "s")
    return s
}

/** A diagonal glint that sweeps across the element every few seconds. Read in the draw phase only. */
fun Modifier.glint(active: Boolean = true): Modifier = composed {
    if (!active || LocalReduceMotion.current) return@composed this
    val t = rememberInfiniteTransition(label = "glint")
    val x = t.animateFloat(-0.6f, 1.8f, infiniteRepeatable(tween(2800, delayMillis = 900, easing = FastOutSlowInEasing)), label = "gx")
    drawWithContent {
        drawContent()
        val w = size.width * 0.35f
        val start = size.width * x.value
        drawRect(
            Brush.linearGradient(
                listOf(Color.Transparent, Color.White.copy(alpha = 0.38f), Color.Transparent),
                start = Offset(start, 0f), end = Offset(start + w, size.height),
            ),
        )
    }
}

/** A 0→1 loop as a State, so Canvas code can read it while drawing without recomposing. */
@Composable
fun rememberLoop(periodMs: Int, reverse: Boolean = false, label: String = "loop"): androidx.compose.runtime.State<Float> {
    if (LocalReduceMotion.current) return remember { androidx.compose.runtime.mutableFloatStateOf(0.35f) }
    val t = rememberInfiniteTransition(label = label)
    return t.animateFloat(
        0f, 1f,
        infiniteRepeatable(tween(periodMs, easing = if (reverse) FastOutSlowInEasing else LinearEasing), if (reverse) RepeatMode.Reverse else RepeatMode.Restart),
        label = label,
    )
}
