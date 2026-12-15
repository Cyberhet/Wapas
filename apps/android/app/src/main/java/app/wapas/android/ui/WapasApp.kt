package app.wapas.android.ui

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
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.LocalHospital
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
    val p = LocalPalette.current
    Scaffold(
        containerColor = p.bg,
        bottomBar = {
            NavigationBar(containerColor = p.surface) {
                NavItem(vm, Tab.Home, Icons.Outlined.Home, R.string.tab_home)
                NavItem(vm, Tab.Check, Icons.Outlined.Email, R.string.tab_check)
                NavItem(vm, Tab.Lookup, Icons.Outlined.Search, R.string.tab_lookup)
                NavItem(vm, Tab.Network, Icons.Outlined.People, R.string.tab_network)
                NavItem(vm, Tab.Help, Icons.Outlined.LocalHospital, R.string.tab_help)
            }
        },
    ) { inner ->
        Column(
            Modifier
                .fillMaxSize()
                .padding(inner)
                .verticalScroll(rememberScrollState())
                .padding(PaddingValues(horizontal = Space.s4, vertical = Space.s4)),
            verticalArrangement = Arrangement.spacedBy(Space.s4),
        ) {
            when (vm.tab) {
                Tab.Home -> HomeScreen(vm, actions)
                Tab.Check -> CheckScreen(vm, actions)
                Tab.Lookup -> LookupScreen(vm)
                Tab.Network -> NetworkScreen(vm)
                Tab.Help -> HelpScreen(vm, actions)
            }
        }
    }
    vm.reportDraft?.let { ReportDialog(vm) }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.NavItem(vm: MainViewModel, tab: Tab, icon: androidx.compose.ui.graphics.vector.ImageVector, label: Int) {
    NavigationBarItem(
        selected = vm.tab == tab,
        onClick = { vm.tab = tab },
        icon = { Icon(icon, contentDescription = null) },
        label = { Text(stringResource(label), maxLines = 1) },
    )
}

@Composable
fun ReportDialog(vm: MainViewModel) {
    val draft = vm.reportDraft ?: return
    var category by remember(draft) { mutableStateOf("other") }
    var note by remember(draft) { mutableStateOf("") }
    val done = vm.reportResult
    AlertDialog(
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
                            RadioButton(selected = category == c, onClick = null)
                            Text(categoryLabel(c), modifier = Modifier.padding(start = Space.s2))
                        }
                    }
                    OutlinedTextField(
                        value = note,
                        onValueChange = { note = it.take(500) },
                        label = { Text(stringResource(R.string.report_note)) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Fine(stringResource(R.string.report_note_private))
                }
            }
        },
        confirmButton = {
            if (!vm.paired) {
                TextButton(onClick = { vm.dismissReport(); vm.tab = Tab.Network }) { Text(stringResource(R.string.go_to_network)) }
            } else if (done == null) {
                TextButton(enabled = !vm.reportBusy, onClick = { vm.submitReport(category, note) }) { Text(stringResource(R.string.report_submit)) }
            } else {
                TextButton(onClick = { vm.dismissReport() }) { Text(stringResource(R.string.done)) }
            }
        },
        dismissButton = {
            if (done == null) TextButton(onClick = { vm.dismissReport() }) { Text(stringResource(R.string.cancel)) }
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
