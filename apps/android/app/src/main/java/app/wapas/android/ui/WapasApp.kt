package app.wapas.android.ui

import androidx.compose.animation.slideInVertically
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AddPhotoAlternate
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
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
    Box(
        Modifier
            .fillMaxSize()
            .background(p.bg),
    ) {
        AnimatedContent(
            targetState = vm.tab,
            modifier = Modifier.fillMaxSize(),
            transitionSpec = {
                if (reduce) {
                    fadeIn(tween(0)) togetherWith fadeOut(tween(0))
                } else {
                    val dir = if (targetState.ordinal > initialState.ordinal) 1 else -1
                    // The website's screen-in: a short rise and fade on cubic-bezier(.2,.8,.2,1).
                    val ease = CubicBezierEasing(.2f, .8f, .2f, 1f)
                    (slideInHorizontally(tween(420, easing = ease)) { w -> dir * w / 10 } + slideInVertically(tween(420, easing = ease)) { 24 } +
                        fadeIn(tween(320, easing = ease))) togetherWith
                        (slideOutHorizontally(tween(200)) { w -> -dir * w / 14 } + fadeOut(tween(150)))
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

/** White sheet bar with the website's hairline; a solid green block springs to the selected tab (brick on Help). */
@Composable
private fun FloatingNav(vm: MainViewModel, modifier: Modifier) {
    val p = LocalPalette.current
    val block by animateColorAsState(if (vm.tab == Tab.Help) Press.brick else Press.ink, tween(300), label = "navBlock")
    val idx = NavItems.indexOfFirst { it.tab == vm.tab }
    BoxWithConstraints(
        modifier
            .navigationBarsPadding()
            .padding(start = 14.dp, end = 14.dp, bottom = 10.dp)
            .fillMaxWidth()
            .floatShadow(Color.Unspecified, 18.dp, 22.dp)
            .clip(RoundedCornerShape(26.dp))
            .background(Color.White)
            .border(1.dp, p.separator, RoundedCornerShape(26.dp))
            .padding(6.dp),
    ) {
        val slot = maxWidth / NavItems.size
        val x by animateDpAsState(slot * idx, spring(dampingRatio = 0.72f, stiffness = Spring.StiffnessMediumLow), label = "navx")
        Box(
            Modifier
                .offset(x = x + 3.dp)
                .width(slot - 6.dp)
                .height(62.dp)
                .clip(RoundedCornerShape(20.dp))
                .background(block),
        )
        Row(Modifier.fillMaxWidth()) {
            NavItems.forEach { spec ->
                val selected = vm.tab == spec.tab
                val scale by animateFloatAsState(if (selected) 1.08f else 1f, spring(dampingRatio = 0.5f, stiffness = Spring.StiffnessMedium), label = "nav")
                val tint by animateColorAsState(if (selected) (if (spec.tab == Tab.Help) Color.White else Press.lime) else p.ink3, label = "navc")
                Column(
                    Modifier
                        .weight(1f)
                        .height(62.dp)
                        .clip(RoundedCornerShape(12.dp))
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
    var category by remember(draft.idempotencyKey) { mutableStateOf("other") }
    var note by remember(draft.idempotencyKey) { mutableStateOf("") }
    val done = vm.reportResult
    val p = LocalPalette.current

    val openDocFallback = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        vm.selectReportScreenshot(uri)
    }
    val pickMedia = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        vm.selectReportScreenshot(uri)
    }
    fun launchPicker() {
        try {
            pickMedia.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
        } catch (_: Exception) {
            openDocFallback.launch(arrayOf("image/png", "image/jpeg", "image/webp"))
        }
    }

    AlertDialog(
        containerColor = p.surface,
        shape = RoundedCornerShape(Radius.lg),
        onDismissRequest = { if (!vm.reportBusy) vm.dismissReport() },
        title = { Text(stringResource(R.string.report_title)) },
        text = {
            Column(
                Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(Space.s2),
            ) {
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

                    HorizontalDivider(color = p.separator, modifier = Modifier.padding(vertical = Space.s1))

                    ScreenshotAttachmentSection(
                        vm = vm,
                        onPick = ::launchPicker,
                        onRetry = { vm.submitReport(category, note, includeScreenshot = true) },
                        onSendWithout = { vm.submitReport(category, note, includeScreenshot = false) },
                    )
                }
            }
        },
        confirmButton = {
            if (!vm.paired) {
                PlainButton(stringResource(R.string.go_to_network), { vm.dismissReport(); vm.tab = Tab.Network })
            } else if (done == null) {
                PlainButton(
                    stringResource(R.string.report_submit),
                    { vm.submitReport(category, note, includeScreenshot = true) },
                    enabled = !vm.reportBusy && !vm.reportScreenshotProcessing,
                )
            } else {
                PlainButton(stringResource(R.string.done), { vm.dismissReport() })
            }
        },
        dismissButton = {
            if (done == null) {
                PlainButton(stringResource(R.string.cancel), { vm.dismissReport() }, color = p.ink2, enabled = !vm.reportBusy)
            }
        },
    )
}

@Composable
private fun ScreenshotAttachmentSection(
    vm: MainViewModel,
    onPick: () -> Unit,
    onRetry: () -> Unit,
    onSendWithout: () -> Unit,
) {
    val p = LocalPalette.current
    val shot = vm.reportScreenshot

    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            stringResource(R.string.evidence_heading),
            style = MaterialTheme.typography.titleSmall,
            color = p.ink,
            fontWeight = FontWeight.SemiBold,
        )
        Text(
            stringResource(R.string.evidence_optional),
            style = MaterialTheme.typography.bodySmall,
            color = p.ink3,
        )
    }

    when {
        vm.reportScreenshotProcessing -> {
            Row(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(Radius.sm))
                    .background(p.fill)
                    .padding(Space.s3),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.s3),
            ) {
                CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp, color = p.primary)
                Text(stringResource(R.string.evidence_processing), style = MaterialTheme.typography.bodyMedium, color = p.ink)
            }
        }
        shot == null -> {
            val dashColor = Press.rule
            Row(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = MinTouch)
                    .clip(RoundedCornerShape(Radius.sm))
                    .background(p.fill)
                    .drawBehind {
                        val stroke = Stroke(
                            width = 1.dp.toPx(),
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 8f), 0f),
                        )
                        val r = Radius.sm.toPx()
                        drawRoundRect(color = dashColor, cornerRadius = CornerRadius(r, r), style = stroke)
                    }
                    .clickable(enabled = !vm.reportBusy, onClick = onPick)
                    .padding(horizontal = Space.s3, vertical = Space.s3),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.s3),
            ) {
                Box(
                    Modifier
                        .size(36.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(Press.sage.copy(alpha = 0.7f)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Outlined.AddPhotoAlternate, contentDescription = null, tint = p.primary, modifier = Modifier.size(20.dp))
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(stringResource(R.string.evidence_add), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = p.primary)
                    Text(stringResource(R.string.evidence_formats), style = MaterialTheme.typography.bodySmall, color = p.ink3)
                }
                Icon(Icons.Outlined.Add, contentDescription = stringResource(R.string.evidence_add), tint = p.ink2, modifier = Modifier.size(20.dp))
            }
        }
        else -> {
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(Radius.sm))
                    .background(p.fill)
                    .border(1.dp, p.separator, RoundedCornerShape(Radius.sm))
                    .padding(Space.s3),
                verticalArrangement = Arrangement.spacedBy(Space.s2),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(Space.s3),
                ) {
                    Image(
                        bitmap = shot.preview.asImageBitmap(),
                        contentDescription = stringResource(R.string.evidence_heading),
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .size(56.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .border(1.dp, p.separator, RoundedCornerShape(8.dp)),
                    )
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        val fmt = when (shot.mimeType) {
                            "image/png" -> "PNG"
                            "image/webp" -> "WebP"
                            else -> "JPG"
                        }
                        val sizeLabel = if (shot.sizeBytes >= 1024 * 1024) {
                            String.format("%.1f MB", shot.sizeBytes / (1024f * 1024f))
                        } else {
                            "${(shot.sizeBytes / 1024).coerceAtLeast(1)} KB"
                        }
                        Text(stringResource(R.string.evidence_meta, fmt, sizeLabel), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium, color = p.ink)
                        Text(stringResource(R.string.evidence_pending_review), style = MaterialTheme.typography.bodySmall, color = p.ink3)
                    }
                }
                if (vm.reportBusy) {
                    LinearProgressIndicator(Modifier.fillMaxWidth(), color = p.primary, trackColor = p.separator)
                    Text(stringResource(R.string.evidence_uploading), style = MaterialTheme.typography.bodySmall, color = p.ink2)
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(Space.s2)) {
                        PlainButton(stringResource(R.string.evidence_replace), onPick, color = p.primary)
                        PlainButton(stringResource(R.string.evidence_remove), { vm.removeReportScreenshot() }, color = p.ink2)
                    }
                }
            }
        }
    }

    vm.reportScreenshotError?.let { err ->
        Text(err, style = MaterialTheme.typography.bodySmall, color = p.danger)
    }

    vm.reportError?.let { err ->
        Column(verticalArrangement = Arrangement.spacedBy(Space.s1)) {
            Text(
                if (vm.reportEvidenceUploadFailed) stringResource(R.string.evidence_upload_failed) else err,
                style = MaterialTheme.typography.bodySmall,
                color = p.danger,
            )
            if (vm.reportEvidenceUploadFailed && !vm.reportBusy) {
                Row(horizontalArrangement = Arrangement.spacedBy(Space.s2)) {
                    PlainButton(stringResource(R.string.evidence_retry), onRetry, color = p.primary)
                    PlainButton(stringResource(R.string.evidence_send_without), onSendWithout, color = p.ink2)
                }
            }
        }
    }

    Row(
        Modifier.padding(top = Space.s1),
        horizontalArrangement = Arrangement.spacedBy(Space.s2),
        verticalAlignment = Alignment.Top,
    ) {
        Icon(Icons.Outlined.Lock, contentDescription = null, tint = p.ink3, modifier = Modifier.padding(top = 2.dp).size(14.dp))
        Fine(stringResource(R.string.evidence_privacy))
    }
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
