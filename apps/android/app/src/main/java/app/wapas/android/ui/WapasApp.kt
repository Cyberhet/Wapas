package app.wapas.android.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.sp
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.material.icons.filled.Hub
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Sms
import androidx.compose.material.icons.filled.Sos
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.outlined.Hub
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.Sms
import androidx.compose.material.icons.outlined.Sos
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import app.wapas.android.R
import app.wapas.core.ReportCategory

/** Actions that need the Activity (role request, permission prompt, intents). */
interface PlatformActions {
    fun requestScreeningRole()
    fun requestNotifications()
    fun openAppSettings()
    fun dial1930()
    fun openUrl(url: String)
}

@Composable
fun WapasApp(vm: MainViewModel, actions: PlatformActions) {
    CompositionLocalProvider(LocalReduceMotion provides rememberReduceMotion()) { WapasShell(vm, actions) }
}

fun Tab.accent(): Accent = when (this) {
    Tab.Home -> Accents.Home
    Tab.Check -> Accents.Check
    Tab.Lookup -> Accents.Lookup
    Tab.Network -> Accents.Network
    Tab.Help -> Accents.Help
}

@Composable
private fun WapasShell(vm: MainViewModel, actions: PlatformActions) {
    val p = LocalPalette.current
    val reduce = LocalReduceMotion.current
    val accent = vm.tab.accent()
    val glow by animateColorAsState(accent.glow, tween(700), label = "bgGlow")
    val main by animateColorAsState(accent.main, tween(700), label = "bgMain")
    // Static per tab (only the colours cross-fade), so the full-screen backdrop never repaints every frame.
    val d = 0.5f
    Box(
        Modifier
            .fillMaxSize()
            .background(p.bg)
            .drawBehind {
                // The aurora: three soft blobs in the tab's colours, drifting slowly behind everything.
                val w = size.width; val h = size.height
                fun blob(c: Color, x: Float, y: Float, r: Float, a: Float) {
                    val o = Offset(w * x, h * y)
                    drawCircle(Brush.radialGradient(listOf(c.copy(alpha = a), Color.Transparent), o, w * r), w * r, o)
                }
                blob(glow, 0.1f + 0.25f * d, 0.06f, 0.9f, 0.30f)
                blob(main, 0.95f - 0.2f * d, 0.42f + 0.1f * d, 0.75f, 0.13f)
                blob(glow, 0.2f + 0.3f * (1f - d), 0.92f, 0.8f, 0.20f)
            },
    ) {
        AnimatedContent(
            targetState = vm.tab,
            modifier = Modifier.fillMaxSize(),
            transitionSpec = {
                if (reduce) {
                    fadeIn(tween(0)) togetherWith fadeOut(tween(0))
                } else {
                    val dir = if (targetState.ordinal > initialState.ordinal) 1 else -1
                    (slideInHorizontally(spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessMediumLow)) { w -> dir * w / 4 } +
                        fadeIn(tween(260)) + scaleIn(tween(360), initialScale = 0.96f)) togetherWith
                        (slideOutHorizontally(tween(220)) { w -> -dir * w / 6 } + fadeOut(tween(160)) + scaleOut(tween(220), targetScale = 0.97f))
                }
            },
            label = "tabs",
        ) { tab ->
            CompositionLocalProvider(LocalAccent provides tab.accent()) {
                Column(
                    Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .statusBarsPadding()
                        .padding(PaddingValues(start = Space.s4, end = Space.s4, top = Space.s3)),
                    verticalArrangement = Arrangement.spacedBy(Space.s5),
                ) {
                    when (tab) {
                        Tab.Home -> HomeScreen(vm, actions)
                        Tab.Check -> CheckScreen(vm, actions)
                        Tab.Lookup -> LookupScreen(vm)
                        Tab.Network -> NetworkScreen(vm)
                        Tab.Help -> HelpScreen(vm, actions)
                    }
                    Spacer(Modifier.navigationBarsPadding().height(104.dp))
                }
            }
        }
        // Edge fades so scrolled content melts away under the clock and behind the floating bar.
        Box(
            Modifier.align(Alignment.TopCenter).fillMaxWidth()
                .background(Brush.verticalGradient(listOf(p.bg, p.bg.copy(alpha = 0.9f), p.bg.copy(alpha = 0f))))
                .statusBarsPadding().height(14.dp),
        )
        Box(
            Modifier.align(Alignment.BottomCenter).fillMaxWidth()
                .background(Brush.verticalGradient(listOf(p.bg.copy(alpha = 0f), p.bg.copy(alpha = 0.85f), p.bg)))
                .navigationBarsPadding().height(72.dp),
        )
        FloatingNav(vm, Modifier.align(Alignment.BottomCenter))
    }
    CompositionLocalProvider(LocalAccent provides accent) { vm.reportDraft?.let { ReportDialog(vm) } }
}

private data class NavSpec(val tab: Tab, val icon: ImageVector, val selected: ImageVector, val label: Int)

private val NavItems = listOf(
    NavSpec(Tab.Home, Icons.Outlined.Shield, Icons.Filled.Shield, R.string.tab_home),
    NavSpec(Tab.Check, Icons.Outlined.Sms, Icons.Filled.Sms, R.string.tab_check),
    NavSpec(Tab.Lookup, Icons.Outlined.Search, Icons.Filled.Search, R.string.tab_lookup),
    NavSpec(Tab.Network, Icons.Outlined.Hub, Icons.Filled.Hub, R.string.tab_network),
    NavSpec(Tab.Help, Icons.Outlined.Sos, Icons.Filled.Sos, R.string.tab_help),
)

/** Floating glass bar; a gradient capsule in the tab's colours springs to the selected icon. */
@Composable
private fun FloatingNav(vm: MainViewModel, modifier: Modifier) {
    val p = LocalPalette.current
    val accent = vm.tab.accent()
    val c0 by animateColorAsState(accent.deep, tween(450), label = "n0")
    val c1 by animateColorAsState(accent.main, tween(450), label = "n1")
    val c2 by animateColorAsState(accent.glow, tween(450), label = "n2")
    val idx = NavItems.indexOfFirst { it.tab == vm.tab }
    BoxWithConstraints(
        modifier
            .navigationBarsPadding()
            .padding(start = 14.dp, end = 14.dp, bottom = 10.dp)
            .fillMaxWidth()
            .floatShadow(c1, 30.dp, 22.dp)
            .clip(RoundedCornerShape(30.dp))
            .background(Color.White.copy(alpha = 0.97f))
            .border(1.dp, Color.White, RoundedCornerShape(30.dp))
            .padding(6.dp),
    ) {
        val slot = maxWidth / NavItems.size
        val x by animateDpAsState(slot * idx, spring(dampingRatio = 0.68f, stiffness = Spring.StiffnessMediumLow), label = "navx")
        Box(
            Modifier
                .offset(x = x + 4.dp)
                .width(slot - 8.dp)
                .height(62.dp)
                .shadow(10.dp, RoundedCornerShape(24.dp), ambientColor = c1, spotColor = c1)
                .clip(RoundedCornerShape(24.dp))
                .background(Brush.linearGradient(listOf(c0, c1, c2))),
        )
        Row(Modifier.fillMaxWidth()) {
            NavItems.forEach { spec ->
                val selected = vm.tab == spec.tab
                val scale by animateFloatAsState(if (selected) 1.15f else 1f, spring(dampingRatio = 0.4f, stiffness = Spring.StiffnessMedium), label = "nav")
                val tint by animateColorAsState(if (selected) Color.White else p.ink3, label = "navc")
                Column(
                    Modifier
                        .weight(1f)
                        .height(62.dp)
                        .clip(RoundedCornerShape(24.dp))
                        .selectable(selected = selected, onClick = { vm.tab = spec.tab }, role = Role.Tab),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    Icon(if (selected) spec.selected else spec.icon, contentDescription = null, tint = tint,
                        modifier = Modifier.size(24.dp).graphicsLayer { scaleX = scale; scaleY = scale })
                    Text(stringResource(spec.label), color = tint, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        style = TextStyle(fontSize = 11.sp, fontWeight = if (selected) FontWeight.ExtraBold else FontWeight.SemiBold),
                        modifier = Modifier.padding(top = 3.dp, start = 2.dp, end = 2.dp))
                }
            }
        }
    }
}

@Composable
fun ReportDialog(vm: MainViewModel) {
    val draft = vm.reportDraft ?: return
    var category by remember(draft) { mutableStateOf("other") }
    var note by remember(draft) { mutableStateOf("") }
    val done = vm.reportResult
    AlertDialog(
        containerColor = LocalPalette.current.surface,
        shape = RoundedCornerShape(Radius.lg),
        onDismissRequest = { vm.dismissReport() },
        title = { Text(stringResource(R.string.report_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(Space.s2)) {
                Text("${draft.indicator.type}: ${draft.indicator.value}", style = MaterialTheme.typography.bodyLarge)
                if (!vm.paired) {
                    Body(stringResource(R.string.need_account))
                } else if (done != null) {
                    Body(done)
                } else {
                    Fine(stringResource(R.string.report_explainer))
                    ReportCategory.ALL.forEach { c ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .heightIn(min = MinTouch)
                                .selectable(selected = category == c, onClick = { category = c }, role = Role.RadioButton),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RadioButton(selected = category == c, onClick = null, colors = RadioButtonDefaults.colors(selectedColor = LocalAccent.current.main))
                            Text(categoryLabel(c), modifier = Modifier.padding(start = Space.s2))
                        }
                    }
                    WapasField(value = note, onValueChange = { note = it.take(500) }, placeholder = stringResource(R.string.report_note), singleLine = false)
                    Fine(stringResource(R.string.report_note_private))
                }
            }
        },
        confirmButton = {
            if (!vm.paired) {
                PlainButton(stringResource(R.string.go_to_network), { vm.dismissReport(); vm.tab = Tab.Network })
            } else if (done == null) {
                PlainButton(stringResource(R.string.report_submit), { vm.submitReport(category, note) }, enabled = !vm.reportBusy)
            } else {
                PlainButton(stringResource(R.string.done), { vm.dismissReport() })
            }
        },
        dismissButton = {
            if (done == null) PlainButton(stringResource(R.string.cancel), { vm.dismissReport() }, color = LocalPalette.current.ink2)
        },
    )
}

@Composable
fun categoryLabel(c: String): String = stringResource(
    when (c) {
        "phishing" -> R.string.cat_phishing
        "payment_fraud" -> R.string.cat_payment_fraud
        "impersonation" -> R.string.cat_impersonation
        "fake_kyc" -> R.string.cat_fake_kyc
        "digital_arrest" -> R.string.cat_digital_arrest
        "job_investment" -> R.string.cat_job_investment
        "otp_request" -> R.string.cat_otp_request
        "not_scam" -> R.string.cat_not_scam
        else -> R.string.cat_other
    },
)
