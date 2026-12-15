package app.wapas.android.ui

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.wapas.android.R
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

private val HeroOn = listOf(Color(0xFF0A3F2C), Color(0xFF15724F), Color(0xFF2A9D72))
private val HeroOff = listOf(Color(0xFF1F2937), Color(0xFF374151), Color(0xFF52606F))
private val Amber = Color(0xFFFFC46B)

/**
 * Home hero. It states only what is true on this phone: whether call warnings can reach the user,
 * how many entries the saved list holds, whether the phone is linked, and when it last synced.
 */
@Composable
fun HomeHero(vm: MainViewModel) {
    val s = vm.protection
    val on = s.callProtectionActive
    val colors = if (on) HeroOn else HeroOff
    val reduce = LocalReduceMotion.current
    val shift = if (reduce) 0.5f else {
        val t = rememberInfiniteTransition(label = "sheen")
        val v by t.animateFloat(0f, 1f, infiniteRepeatable(tween(5200, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "v")
        v
    }
    Box(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(28.dp))
            .drawBehind {
                drawRect(Brush.linearGradient(colors, start = Offset(-size.width * 0.3f * shift, 0f), end = Offset(size.width * (1f + 0.3f * (1f - shift)), size.height)))
                // soft light spot that drifts with the sheen
                drawCircle(
                    Brush.radialGradient(listOf(Color.White.copy(alpha = 0.16f), Color.Transparent), center = Offset(size.width * (0.2f + 0.6f * shift), size.height * 0.18f), radius = size.width * 0.6f),
                    radius = size.width * 0.6f, center = Offset(size.width * (0.2f + 0.6f * shift), size.height * 0.18f),
                )
            }
            .padding(horizontal = 20.dp, vertical = 22.dp),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Column(Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.app_name), color = Color.White,
                    style = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.Black, letterSpacing = 3.sp))
                Text(stringResource(R.string.tagline), color = Color.White.copy(alpha = 0.72f), style = TextStyle(fontSize = 13.sp))
            }
            PulseRings(color = if (on) Color.White else Amber, size = 150.dp) {
                Box(Modifier.size(80.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.16f)), contentAlignment = Alignment.Center) {
                    Icon(if (on) Icons.Outlined.GppGood else Icons.Outlined.GppMaybe, contentDescription = null,
                        tint = if (on) Color.White else Amber, modifier = Modifier.size(44.dp))
                }
            }
            Text(
                stringResource(if (on) R.string.protection_on_title else R.string.protection_off_title),
                color = Color.White, textAlign = TextAlign.Center,
                style = TextStyle(fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.5).sp, lineHeight = 31.sp),
            )
            Text(
                if (on) stringResource(R.string.protection_on_sub, s.feedEntries) else stringResource(R.string.protection_off_sub),
                color = Color.White.copy(alpha = 0.85f), textAlign = TextAlign.Center, style = TextStyle(fontSize = 15.sp, lineHeight = 20.sp),
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatTile(stringResource(R.string.hero_stat_saved)) {
                    CountUp(s.feedEntries, TextStyle(fontSize = 16.sp, fontWeight = FontWeight.SemiBold, lineHeight = 24.sp), Color.White)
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
            .clip(RoundedCornerShape(16.dp))
            .background(Color.White.copy(alpha = 0.13f))
            .padding(horizontal = 10.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(label, color = Color.White.copy(alpha = 0.75f), style = TextStyle(fontSize = 12.sp), maxLines = 1, overflow = TextOverflow.Ellipsis)
        value()
    }
}

@Composable
private fun TileValue(text: String) =
    Text(text, color = Color.White, style = TextStyle(fontSize = 16.sp, fontWeight = FontWeight.SemiBold, lineHeight = 24.sp), maxLines = 1, overflow = TextOverflow.Ellipsis)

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
