package app.wapas.android.ui

import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.outlined.Block
import androidx.compose.material.icons.outlined.Report
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Warning
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.wapas.android.R

/** One colour + icon + word per state (tokens.json risk.*). Never colour alone. */
data class RiskStyle(@StringRes val label: Int, val icon: ImageVector, val fg: Color, val bg: Color, val fgDark: Color, val bgDark: Color)

private fun c(hex: Long) = Color(hex)

private val HELP = Icons.AutoMirrored.Outlined.HelpOutline

val StatusStyles: Map<String, RiskStyle> = mapOf(
    "unknown" to RiskStyle(R.string.status_unknown, HELP, c(0xFF3B4963), c(0xFFEEF1F5), c(0xFFC3CCDB), c(0xFF22355A)),
    "no_known_reports" to RiskStyle(R.string.status_no_known_reports, Icons.Outlined.Info, c(0xFF3B4963), c(0xFFEEF1F5), c(0xFFC3CCDB), c(0xFF22355A)),
    "unverified_report" to RiskStyle(R.string.status_unverified_report, Icons.Outlined.Flag, c(0xFF7A4A00), c(0xFFFCEFD9), c(0xFFFFD28A), c(0xFF3D2A0A)),
    "suspicious" to RiskStyle(R.string.status_suspicious, Icons.Outlined.Warning, c(0xFF9A3A00), c(0xFFFDE5D2), c(0xFFFFB27A), c(0xFF47210A)),
    "high_risk" to RiskStyle(R.string.status_high_risk, Icons.Outlined.Report, c(0xFFA3121F), c(0xFFFBE7E9), c(0xFFFF9AA4), c(0xFF4A0F17)),
    "verified_malicious" to RiskStyle(R.string.status_verified_malicious, Icons.Outlined.Block, c(0xFFFFFFFF), c(0xFF8C0F1C), c(0xFFFFFFFF), c(0xFFB3172A)),
)

// tokens.json gives levels light colours only; dark uses the matching status/brand tones.
val LevelStyles: Map<String, RiskStyle> = mapOf(
    "none_found" to RiskStyle(R.string.level_none_found, Icons.Outlined.Info, c(0xFF0A6B4B), c(0xFFDDF1E8), c(0xFF6FCF9F), c(0xFF0E281E)),
    "low" to RiskStyle(R.string.level_low, Icons.Outlined.Info, c(0xFF3B4963), c(0xFFEEF1F5), c(0xFFC3CCDB), c(0xFF22355A)),
    "medium" to RiskStyle(R.string.level_medium, Icons.Outlined.Warning, c(0xFF9A3A00), c(0xFFFDE5D2), c(0xFFFFB27A), c(0xFF47210A)),
    "high" to RiskStyle(R.string.level_high, Icons.Outlined.Report, c(0xFFA3121F), c(0xFFFBE7E9), c(0xFFFF9AA4), c(0xFF4A0F17)),
)

@Composable
fun RiskBadge(style: RiskStyle, prefix: String? = null, large: Boolean = false) {
    val dark = LocalPalette.current.dark
    val fg = if (dark) style.fgDark else style.fg
    val bg = if (dark) style.bgDark else style.bg
    val word = stringResource(style.label)
    val text = if (prefix != null) "$prefix: $word" else word
    Row(
        modifier = Modifier
            .background(bg, RoundedCornerShape(999.dp))
            .padding(horizontal = if (large) 14.dp else 10.dp, vertical = if (large) 8.dp else 4.dp)
            .semantics { contentDescription = text },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Icon(style.icon, contentDescription = null, tint = fg, modifier = Modifier.size(if (large) 20.dp else 16.dp))
        Text(
            text,
            color = fg,
            style = if (large) MaterialTheme.typography.titleMedium else MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.Bold,
        )
    }
}

@Composable
fun StatusBadge(status: String, large: Boolean = false) =
    RiskBadge(StatusStyles[status] ?: StatusStyles.getValue("unknown"), large = large)

@Composable
fun LevelBadge(level: String, large: Boolean = false) =
    RiskBadge(LevelStyles[level] ?: LevelStyles.getValue("low"), large = large)

/** Big result header: tinted icon circle + the state word, with optional caption lines underneath. */
@Composable
fun RiskHero(style: RiskStyle, caption: String? = null, detail: String? = null) {
    val word = stringResource(style.label)
    Row(
        modifier = Modifier.semantics { contentDescription = word },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        IconCircle(style.icon, style.fg, style.bg, 52.dp)
        androidx.compose.foundation.layout.Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            caption?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
            Text(word, style = MaterialTheme.typography.headlineSmall, color = style.fg)
            detail?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
        }
    }
}

@Composable
fun LevelHero(level: String, caption: String? = null, detail: String? = null) =
    RiskHero(LevelStyles[level] ?: LevelStyles.getValue("low"), caption, detail)

@Composable
fun StatusHero(status: String, caption: String? = null, detail: String? = null) =
    RiskHero(StatusStyles[status] ?: StatusStyles.getValue("unknown"), caption, detail)
