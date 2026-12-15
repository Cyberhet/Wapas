package app.wapas.android.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.wapas.android.R
import app.wapas.android.platform.Graph
import app.wapas.core.Indicator
import app.wapas.core.IndicatorType
import app.wapas.core.LocalRules
import app.wapas.core.Status

// ---------------------------------------------------------------- Home

@Composable
fun HomeScreen(vm: MainViewModel, actions: PlatformActions) {
    val s = vm.protection
    val p = LocalPalette.current
    Column(verticalArrangement = Arrangement.spacedBy(Space.s1)) {
        Text(stringResource(R.string.app_name), style = MaterialTheme.typography.displaySmall, color = p.brand)
        Body(stringResource(R.string.tagline))
    }

    SectionCard {
        CardTitle(stringResource(R.string.call_protection))
        if (s.callProtectionActive) {
            StatusLine(ok = true, text = stringResource(R.string.call_protection_on))
        } else {
            StatusLine(ok = false, text = stringResource(R.string.call_protection_off))
        }
        if (!s.screeningRoleAvailable) {
            CheckLine(false, stringResource(R.string.role_unavailable))
        } else {
            CheckLine(s.screeningRoleHeld, stringResource(if (s.screeningRoleHeld) R.string.role_held else R.string.role_missing))
            if (!s.screeningRoleHeld) PrimaryButton(stringResource(R.string.role_request), actions::requestScreeningRole)
        }
        CheckLine(s.notificationsAllowed, stringResource(if (s.notificationsAllowed) R.string.notif_allowed else R.string.notif_missing))
        if (!s.notificationsAllowed) {
            Row(horizontalArrangement = Arrangement.spacedBy(Space.s2)) {
                PrimaryButton(stringResource(R.string.notif_request), actions::requestNotifications)
                SecondaryButton(stringResource(R.string.open_settings), actions::openAppSettings)
            }
        }
        CheckLine(s.callWarningsEnabled, stringResource(if (s.callWarningsEnabled) R.string.warnings_on else R.string.warnings_off))
        CheckLine(s.feedEntries > 0, stringResource(R.string.feed_entries, s.feedEntries))
        if (s.callProtectionNeedsFeed) Fine(stringResource(R.string.feed_empty_note))
        Fine(stringResource(R.string.call_protection_explainer))
    }

    NetworkStatusCard(vm)

    SectionCard {
        CardTitle(stringResource(R.string.quick_actions))
        PrimaryButton(stringResource(R.string.action_check_message), { vm.tab = Tab.Check }, modifier = Modifier.fillMaxWidth())
        SecondaryButton(stringResource(R.string.action_lookup), { vm.tab = Tab.Lookup }, modifier = Modifier.fillMaxWidth())
        SecondaryButton(stringResource(R.string.recovery_title), { vm.tab = Tab.Help }, modifier = Modifier.fillMaxWidth())
    }
}

@Composable
private fun StatusLine(ok: Boolean, text: String) {
    val p = LocalPalette.current
    Text(
        text,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.Bold,
        color = if (ok) p.brand else (if (p.dark) StatusStyles.getValue("suspicious").fgDark else StatusStyles.getValue("suspicious").fg),
    )
}

@Composable
fun NetworkStatusCard(vm: MainViewModel) {
    val feed = vm.feed
    SectionCard {
        CardTitle(stringResource(R.string.network_title))
        CheckLine(vm.paired, stringResource(if (vm.paired) R.string.paired_yes else R.string.paired_no))
        val last = formatTime(feed.lastSyncAt)
        Body(if (last != null) stringResource(R.string.last_sync, last) else stringResource(R.string.never_synced))
        formatTime(feed.generatedAt)?.let { Fine(stringResource(R.string.feed_generated, it)) }
        vm.syncError?.let { err ->
            CheckLine(false, stringResource(R.string.sync_failed))
            Fine(err)
            if (feed.lastSyncAt != null) Fine(stringResource(R.string.using_cached))
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.s3)) {
            PrimaryButton(stringResource(R.string.sync_now), vm::syncNow, enabled = !vm.syncing)
            if (vm.syncing) CircularProgressIndicator(modifier = Modifier.padding(4.dp))
        }
        Fine(stringResource(R.string.feed_explainer))
    }
}

// ---------------------------------------------------------------- Message check

@Composable
fun CheckScreen(vm: MainViewModel, actions: PlatformActions) {
    SectionCard {
        CardTitle(stringResource(R.string.check_title))
        Body(stringResource(R.string.check_intro))
        OutlinedTextField(
            value = vm.messageText,
            onValueChange = { vm.messageText = it.take(LocalRules.MAX_TEXT) },
            label = { Text(stringResource(R.string.check_hint)) },
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 140.dp),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(Space.s2), verticalAlignment = Alignment.CenterVertically) {
            PrimaryButton(stringResource(R.string.check_button), vm::checkMessage, enabled = vm.messageText.isNotBlank() && !vm.checking)
            SecondaryButton(stringResource(R.string.clear), vm::clearMessage)
            if (vm.checking) CircularProgressIndicator()
        }
        Fine(stringResource(R.string.check_privacy))
    }

    val out = vm.checkOutcome ?: return
    val a = out.assessment
    val hi = vm.isHindi()
    SectionCard {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.s2)) {
            Text(stringResource(R.string.rule_based_check), style = MaterialTheme.typography.titleMedium)
        }
        LevelBadge(a.risk.level, large = true)
        Fine(stringResource(R.string.score_line, a.risk.score))
        if (out.offline) {
            CheckLine(false, stringResource(R.string.checked_offline))
            val gen = formatTime(vm.feed.generatedAt)
            Fine(if (gen != null) stringResource(R.string.offline_feed_age, gen) else stringResource(R.string.offline_no_feed))
        }
        if (a.signals.isNotEmpty()) {
            HorizontalDivider()
            Text(stringResource(R.string.why), style = MaterialTheme.typography.titleMedium)
            a.signals.forEach { sig ->
                Column {
                    Text("• " + (if (hi) sig.labelHi ?: sig.label else sig.label), style = MaterialTheme.typography.bodyLarge)
                    sig.excerpt?.takeIf { it.isNotBlank() }?.let { Fine("“$it”") }
                }
            }
        }
        if (a.indicators.isNotEmpty()) {
            HorizontalDivider()
            Text(stringResource(R.string.found_in_message), style = MaterialTheme.typography.titleMedium)
            a.indicators.forEach { ind ->
                Column(verticalArrangement = Arrangement.spacedBy(Space.s1)) {
                    Text("${typeLabel(ind.type)}: ${ind.value}", style = MaterialTheme.typography.bodyLarge)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.s2)) {
                        StatusBadge(ind.status)
                        SecondaryButton(stringResource(R.string.report_short), { vm.startReport(Indicator(ind.type, ind.value)) })
                    }
                    if (ind.status == Status.NO_KNOWN_REPORTS || ind.status == Status.UNKNOWN) Fine(stringResource(R.string.no_reports_not_safe))
                }
            }
        }
        val advice = if (hi && a.adviceHi.isNotEmpty()) a.adviceHi else a.advice
        if (advice.isNotEmpty()) {
            HorizontalDivider()
            Text(stringResource(R.string.what_to_do), style = MaterialTheme.typography.titleMedium)
            advice.forEach { Body("• $it") }
        }
        Fine(a.disclaimer)
    }

    SectionCard {
        CardTitle(stringResource(R.string.recovery_title))
        Body(stringResource(R.string.incident_intro))
        val info = vm.incidentInfo
        if (info == null) {
            PrimaryButton(stringResource(R.string.incident_create), vm::createIncident, enabled = !vm.incidentBusy)
            vm.incidentError?.let { CheckLine(false, it) }
        } else {
            CheckLine(true, stringResource(R.string.incident_created, info.first))
            PrimaryButton(stringResource(R.string.open_recovery), { actions.openUrl(info.second) })
        }
    }
}

@Composable
fun typeLabel(type: String): String = stringResource(
    when (type) {
        IndicatorType.PHONE -> R.string.type_phone
        IndicatorType.UPI -> R.string.type_upi
        IndicatorType.URL -> R.string.type_url
        IndicatorType.DOMAIN -> R.string.type_domain
        else -> R.string.type_other
    },
)

// ---------------------------------------------------------------- Lookup + payment

@Composable
fun LookupScreen(vm: MainViewModel) {
    SectionCard {
        CardTitle(stringResource(R.string.lookup_title))
        Body(stringResource(R.string.lookup_intro))
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(Space.s2)) {
            listOf(IndicatorType.PHONE, IndicatorType.UPI, IndicatorType.URL, IndicatorType.DOMAIN).forEach { t ->
                FilterChip(selected = vm.lookupType == t, onClick = { vm.lookupType = t }, label = { Text(typeLabel(t)) })
            }
        }
        OutlinedTextField(
            value = vm.lookupInput,
            onValueChange = { vm.lookupInput = it.take(2048) },
            label = { Text(stringResource(R.string.lookup_hint)) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = if (vm.lookupType == IndicatorType.PHONE) KeyboardType.Phone else KeyboardType.Uri),
            modifier = Modifier.fillMaxWidth(),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(Space.s2), verticalAlignment = Alignment.CenterVertically) {
            PrimaryButton(stringResource(R.string.lookup_button), vm::lookup, enabled = vm.lookupInput.isNotBlank() && !vm.lookingUp)
            if (vm.lookingUp) CircularProgressIndicator()
        }
        Fine(stringResource(R.string.payment_hint))
        vm.lookupError?.let { CheckLine(false, it) }
    }

    vm.payment?.let { pay ->
        SectionCard {
            CardTitle(stringResource(R.string.payment_title))
            Body(stringResource(R.string.payment_to, pay.payeeAddress))
            pay.payeeName?.let { Body(stringResource(R.string.payment_name, it)) }
            pay.amount?.let { Body(stringResource(R.string.payment_amount, it)) }
            pay.note?.let { Body(stringResource(R.string.payment_note, it)) }
            Fine(stringResource(R.string.payment_name_warning))
        }
    }

    val out = vm.lookupOutcome ?: return
    val st = out.status
    SectionCard {
        Text("${typeLabel(st.indicator.type)}: ${st.indicator.value}", style = MaterialTheme.typography.titleMedium)
        StatusBadge(st.status, large = true)
        if (!st.valid) Fine(stringResource(R.string.not_valid_indicator))
        if (st.status == Status.NO_KNOWN_REPORTS || st.status == Status.UNKNOWN) Body(stringResource(R.string.no_reports_not_safe))
        if (st.reportCount > 0) Body(stringResource(R.string.reports_line, st.reportCount, st.independentReporters))
        if (st.categories.isNotEmpty()) Fine(stringResource(R.string.categories_line, st.categories.joinToString { it.replace('_', ' ') }))
        st.explanation?.let { Fine(it) }
        if (out.offline) {
            CheckLine(false, stringResource(R.string.lookup_offline))
            formatTime(out.cacheGeneratedAt)?.let { Fine(stringResource(R.string.offline_feed_age, it)) }
        }
        SecondaryButton(stringResource(R.string.report_title), { vm.startReport(st.indicator) })
    }
}

// ---------------------------------------------------------------- Network (account, alerts, settings)

@Composable
fun NetworkScreen(vm: MainViewModel) {
    LaunchedEffect(vm.paired) { vm.loadAlerts() }
    SectionCard {
        CardTitle(stringResource(R.string.account_title))
        if (vm.paired) {
            val c = Graph.credentials.load()
            CheckLine(true, stringResource(R.string.paired_yes))
            c?.let { Fine(stringResource(R.string.device_line, it.deviceId)) }
            SecondaryButton(stringResource(R.string.unpair), vm::unpair)
        } else {
            Body(stringResource(R.string.account_intro))
            OutlinedTextField(
                value = vm.pairCode,
                onValueChange = { vm.pairCode = it.uppercase().filter { ch -> ch.isLetterOrDigit() }.take(8) },
                label = { Text(stringResource(R.string.pair_code)) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Fine(stringResource(R.string.pair_code_hint))
            Row(horizontalArrangement = Arrangement.spacedBy(Space.s2), verticalAlignment = Alignment.CenterVertically) {
                PrimaryButton(stringResource(R.string.pair_button), vm::pair, enabled = !vm.accountBusy)
                SecondaryButton(stringResource(R.string.create_account), vm::createAccount, enabled = !vm.accountBusy)
            }
            if (vm.accountBusy) CircularProgressIndicator()
            vm.accountError?.let { CheckLine(false, it) }
        }
    }

    NetworkStatusCard(vm)

    if (vm.paired) {
        SectionCard {
            CardTitle(stringResource(R.string.alerts_title))
            SecondaryButton(stringResource(R.string.refresh), vm::loadAlerts)
            vm.alertsError?.let { CheckLine(false, it) }
            if (vm.alerts.isEmpty() && vm.alertsError == null) Body(stringResource(R.string.alerts_empty))
            vm.alerts.forEach { al ->
                Column(Modifier.padding(vertical = Space.s1)) {
                    Text(al.title.ifBlank { al.kind }, style = MaterialTheme.typography.bodyLarge)
                    Fine(listOfNotNull(al.kind.replace('_', ' '), al.platform, formatTime(al.createdAt), al.indicator?.value).joinToString(" · "))
                }
                HorizontalDivider()
            }
        }
    }

    SectionCard {
        CardTitle(stringResource(R.string.settings_title))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.setting_call_warnings), modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
            Switch(checked = vm.protection.callWarningsEnabled, onCheckedChange = vm::setCallWarnings)
        }
        var api by remember { mutableStateOf(Graph.prefs.apiBaseOverride ?: "") }
        var web by remember { mutableStateOf(Graph.prefs.webBaseOverride ?: "") }
        Fine(stringResource(R.string.current_server, Graph.prefs.apiBase))
        OutlinedTextField(value = api, onValueChange = { api = it.trim() }, label = { Text(stringResource(R.string.api_base)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = web, onValueChange = { web = it.trim() }, label = { Text(stringResource(R.string.web_base)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
        SecondaryButton(stringResource(R.string.save), { vm.saveBaseUrls(api, web) })
        Fine(stringResource(R.string.not_supported_note))
    }
}

// ---------------------------------------------------------------- Help / recovery (works offline)

@Composable
fun HelpScreen(vm: MainViewModel, actions: PlatformActions) {
    SectionCard {
        CardTitle(stringResource(R.string.recovery_title))
        Body(stringResource(R.string.emergency_intro))
        PrimaryButton(stringResource(R.string.call_1930), actions::dial1930, modifier = Modifier.fillMaxWidth())
        SecondaryButton(stringResource(R.string.open_portal), { actions.openUrl("https://cybercrime.gov.in/") }, modifier = Modifier.fillMaxWidth())
    }
    SectionCard {
        CardTitle(stringResource(R.string.checklist_title))
        listOf(
            R.string.checklist_1, R.string.checklist_2, R.string.checklist_3, R.string.checklist_4,
            R.string.checklist_5, R.string.checklist_6, R.string.checklist_7,
        ).forEachIndexed { i, id ->
            Text("${i + 1}. " + stringResource(id), style = MaterialTheme.typography.bodyLarge)
        }
        Fine(stringResource(R.string.checklist_note))
    }
    SectionCard {
        CardTitle(stringResource(R.string.web_recovery_title))
        Body(stringResource(R.string.web_recovery_intro))
        vm.incidentInfo?.let { Fine(stringResource(R.string.incident_created, it.first)) }
        SecondaryButton(stringResource(R.string.open_recovery), { actions.openUrl(vm.recoveryUrl()) })
    }
}
