package app.wapas.android.ui

import androidx.compose.animation.AnimatedContent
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

@Composable
private fun WapasShell(vm: MainViewModel, actions: PlatformActions) {
    val p = LocalPalette.current
    val reduce = LocalReduceMotion.current
    Scaffold(
        containerColor = p.bg,
        bottomBar = {
            Column {
                HorizontalDivider(thickness = 0.5.dp, color = p.separator)
                NavigationBar(containerColor = p.surface.copy(alpha = 0.97f), tonalElevation = 0.dp) {
                    NavItem(vm, Tab.Home, Icons.Outlined.Shield, Icons.Filled.Shield, R.string.tab_home)
                    NavItem(vm, Tab.Check, Icons.Outlined.Sms, Icons.Filled.Sms, R.string.tab_check)
                    NavItem(vm, Tab.Lookup, Icons.Outlined.Search, Icons.Filled.Search, R.string.tab_lookup)
                    NavItem(vm, Tab.Network, Icons.Outlined.Hub, Icons.Filled.Hub, R.string.tab_network)
                    NavItem(vm, Tab.Help, Icons.Outlined.Sos, Icons.Filled.Sos, R.string.tab_help)
                }
            }
        },
    ) { inner ->
        AnimatedContent(
            targetState = vm.tab,
            modifier = Modifier.fillMaxSize().padding(inner),
            transitionSpec = {
                if (reduce) {
                    fadeIn(tween(0)) togetherWith fadeOut(tween(0))
                } else {
                    val dir = if (targetState.ordinal > initialState.ordinal) 1 else -1
                    (slideInHorizontally(tween(320)) { w -> dir * w / 5 } + fadeIn(tween(320))) togetherWith
                        (slideOutHorizontally(tween(220)) { w -> -dir * w / 8 } + fadeOut(tween(180)))
                }
            },
            label = "tabs",
        ) { tab ->
            Column(
                Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(PaddingValues(start = Space.s4, end = Space.s4, top = Space.s2, bottom = Space.s6)),
                verticalArrangement = Arrangement.spacedBy(Space.s5),
            ) {
                when (tab) {
                    Tab.Home -> HomeScreen(vm, actions)
                    Tab.Check -> CheckScreen(vm, actions)
                    Tab.Lookup -> LookupScreen(vm)
                    Tab.Network -> NetworkScreen(vm)
                    Tab.Help -> HelpScreen(vm, actions)
                }
            }
        }
    }
    vm.reportDraft?.let { ReportDialog(vm) }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.NavItem(
    vm: MainViewModel, tab: Tab,
    icon: androidx.compose.ui.graphics.vector.ImageVector, selectedIcon: androidx.compose.ui.graphics.vector.ImageVector, label: Int,
) {
    val p = LocalPalette.current
    val selected = vm.tab == tab
    val scale by animateFloatAsState(if (selected) 1.12f else 1f, spring(dampingRatio = 0.4f, stiffness = Spring.StiffnessMedium), label = "nav")
    NavigationBarItem(
        selected = selected,
        onClick = { vm.tab = tab },
        icon = { Icon(if (selected) selectedIcon else icon, contentDescription = null, modifier = Modifier.graphicsLayer { scaleX = scale; scaleY = scale }) },
        label = { Text(stringResource(label), maxLines = 1, style = MaterialTheme.typography.labelSmall) },
        colors = NavigationBarItemDefaults.colors(
            selectedIconColor = p.primary, selectedTextColor = p.primary, indicatorColor = p.primarySoft,
            unselectedIconColor = p.ink3, unselectedTextColor = p.ink3,
        ),
    )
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
                            RadioButton(selected = category == c, onClick = null, colors = RadioButtonDefaults.colors(selectedColor = LocalPalette.current.primary))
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
