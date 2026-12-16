package app.wapas.android.ui

import androidx.compose.foundation.background
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.ui.draw.clip
import androidx.compose.runtime.key
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextAlign
import app.wapas.core.CheckOutcome
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.Call
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.CloudDone
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.CloudSync
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.GppGood
import androidx.compose.material.icons.outlined.GppMaybe
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.LinkOff
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Sms
import androidx.compose.material.icons.outlined.Sos
import androidx.compose.material.icons.outlined.Storage
import androidx.compose.material.icons.outlined.Warning
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
    Box(Modifier.appear(0).padding(top = Space.s2)) { HomeHero(vm) }

    Column(Modifier.appear(1), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SectionLabel(stringResource(R.string.section_quick))
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            ActionTile(Icons.Outlined.Sms, stringResource(R.string.action_check_message), Accents.Check, { vm.tab = Tab.Check }, Modifier.weight(1f).fillMaxHeight())
            ActionTile(Icons.Outlined.Search, stringResource(R.string.action_lookup), Accents.Lookup, { vm.tab = Tab.Lookup }, Modifier.weight(1f).fillMaxHeight())
            ActionTile(Icons.Outlined.Sos, stringResource(R.string.emergency_row), Accents.Help, { vm.tab = Tab.Help }, Modifier.weight(1f).fillMaxHeight())
        }
    }

    Section(header = stringResource(R.string.section_setup), footer = stringResource(R.string.call_protection_explainer), modifier = Modifier.appear(2)) {
        if (!s.screeningRoleAvailable) {
            ListRow(stringResource(R.string.row_call_screening), stringResource(R.string.role_unavailable), Icons.Outlined.Call, p.ink3, p.fill)
        } else {
            ListRow(
                stringResource(R.string.row_call_screening),
                stringResource(if (s.screeningRoleHeld) R.string.state_allowed else R.string.state_not_allowed),
                Icons.Outlined.Call,
            ) { if (s.screeningRoleHeld) DoneMark() else PillButton(stringResource(R.string.allow), actions::requestScreeningRole) }
        }
        RowDivider()
        ListRow(
            stringResource(R.string.row_notifications),
            stringResource(if (s.notificationsAllowed) R.string.state_allowed else R.string.notif_missing),
            Icons.Outlined.Notifications, Amber500,
        ) { if (s.notificationsAllowed) DoneMark() else PillButton(stringResource(R.string.allow), actions::requestNotifications) }
        if (!s.notificationsAllowed) {
            RowDivider()
            ListRow(stringResource(R.string.open_settings), icon = Icons.Outlined.Storage, tint = p.ink2, iconBg = p.fill, onClick = actions::openAppSettings)
        }
        RowDivider()
        ListRow(stringResource(R.string.row_call_warnings), icon = Icons.Outlined.NotificationsActive, tint = Accents.Check.main) {
            WapasSwitch(s.callWarningsEnabled, vm::setCallWarnings)
        }
        RowDivider()
        ListRow(
            stringResource(R.string.row_saved_list),
            stringResource(R.string.row_saved_count, s.feedEntries) + if (s.callProtectionNeedsFeed) "\n" + stringResource(R.string.feed_empty_note) else "",
            Icons.Outlined.Storage, Accents.Lookup.main,
        )
    }

    NetworkSection(vm, Modifier.appear(3))
}

@Composable
private fun DoneMark() = Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = LocalPalette.current.ok, modifier = Modifier.size(24.dp))

@Composable
private fun WapasSwitch(checked: Boolean, onChange: (Boolean) -> Unit) {
    val p = LocalPalette.current
    Switch(
        checked = checked, onCheckedChange = onChange,
        colors = SwitchDefaults.colors(
            checkedTrackColor = LocalAccent.current.main, checkedThumbColor = Color.White, checkedBorderColor = Color.Transparent,
            uncheckedTrackColor = p.separator, uncheckedThumbColor = Color.White, uncheckedBorderColor = Color.Transparent,
        ),
    )
}

/** Account + sync state, shared by Home and Network. */
@Composable
fun NetworkSection(vm: MainViewModel, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val feed = vm.feed
    val last = formatTime(feed.lastSyncAt)
    Section(header = stringResource(R.string.network_title), footer = stringResource(R.string.feed_explainer), modifier = modifier) {
        if (vm.tab != Tab.Network) {
            ListRow(
                stringResource(if (vm.paired) R.string.account_row_linked else R.string.account_row_unlinked),
                icon = if (vm.paired) Icons.Outlined.Link else Icons.Outlined.LinkOff,
                tint = if (vm.paired) p.ok else p.warn, iconBg = if (vm.paired) p.okSoft else p.warnSoft,
                onClick = if (vm.paired) null else ({ vm.tab = Tab.Network }),
            )
            RowDivider()
        }
        ListRow(
            stringResource(R.string.row_last_sync),
            last ?: stringResource(if (vm.paired) R.string.never_synced else R.string.link_to_sync),
            Icons.Outlined.CloudSync,
        ) {
            if (vm.paired) PillButton(stringResource(R.string.sync_now), vm::syncNow, busy = vm.syncing)
        }
        vm.syncError?.takeIf { vm.paired }?.let { err ->
            RowDivider()
            val hint = if (!isEmulator && Graph.prefs.apiBase.contains("10.0.2.2")) stringResource(R.string.emulator_address_hint, Graph.prefs.apiBase) else null
            ListRow(
                stringResource(R.string.sync_failed),
                listOfNotNull(hint ?: err, if (feed.lastSyncAt != null) stringResource(R.string.using_cached) else null).joinToString("\n"),
                Icons.Outlined.CloudOff, p.warn, p.warnSoft,
            )
        }
    }
}

// ---------------------------------------------------------------- Message check

@Composable
fun CheckScreen(vm: MainViewModel, actions: PlatformActions) {
    val p = LocalPalette.current
    Box(Modifier.appear(0)) {
        TabHero(stringResource(R.string.tab_check), stringResource(R.string.check_title), stringResource(R.string.check_intro)) { ScanArt(it) }
    }

    SectionCard(footer = stringResource(R.string.check_privacy), modifier = Modifier.appear(1)) {
        WapasField(
            value = vm.messageText,
            onValueChange = { vm.messageText = it.take(LocalRules.MAX_TEXT) },
            placeholder = stringResource(R.string.check_hint),
            singleLine = false, minHeight = 140.dp,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(Space.s2)) {
            PrimaryButton(stringResource(R.string.check_button), vm::checkMessage, enabled = vm.messageText.isNotBlank(),
                busy = vm.checking, modifier = Modifier.weight(1f))
            SecondaryButton(stringResource(R.string.clear), vm::clearMessage, modifier = Modifier.weight(1f))
        }
        if (vm.checking) {
            ScanningBar(LocalAccent.current.main)
            Fine(stringResource(R.string.scanning))
        }
    }

    val out = vm.checkOutcome ?: return
    key(out) { CheckResults(vm, actions, out) }
}

@Composable
private fun CheckResults(vm: MainViewModel, actions: PlatformActions, out: CheckOutcome) {
    val p = LocalPalette.current
    val a = out.assessment
    val hi = vm.isHindi()
    val haptics = LocalHapticFeedback.current
    LaunchedEffect(Unit) { if (a.risk.level == "high") haptics.performHapticFeedback(HapticFeedbackType.LongPress) }

    val style = LevelStyles[a.risk.level] ?: LevelStyles.getValue("low")
    SectionCard(modifier = Modifier.appear(2), glow = style.fg) {
        RiskGauge(a.risk.score, style.fg, p.fill, stringResource(style.label), stringResource(R.string.rule_based_caption))
        Text(stringResource(R.string.score_line, a.risk.score), style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        if (out.offline) {
            val gen = formatTime(vm.feed.generatedAt)
            CheckLine(false, stringResource(R.string.checked_offline) + "\n" +
                (if (gen != null) stringResource(R.string.offline_feed_age, gen) else stringResource(R.string.offline_no_feed)))
        }
    }

    if (a.signals.isNotEmpty()) {
        Section(header = stringResource(R.string.section_why), modifier = Modifier.appear(3)) {
            a.signals.forEachIndexed { i, sig ->
                if (i > 0) RowDivider()
                Box(Modifier.appear(4 + i)) {
                    ListRow(
                        if (hi) sig.labelHi ?: sig.label else sig.label,
                        sig.excerpt?.takeIf { it.isNotBlank() }?.let { "“$it”" },
                        Icons.Outlined.Warning, p.warn, p.warnSoft,
                    )
                }
            }
        }
    }

    if (a.indicators.isNotEmpty()) {
        Section(header = stringResource(R.string.section_found), modifier = Modifier.appear(4)) {
            a.indicators.forEachIndexed { i, ind ->
                if (i > 0) RowDivider(16.dp)
                Column(Modifier.padding(horizontal = Space.s4, vertical = Space.s3), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(typeLabel(ind.type), style = MaterialTheme.typography.bodySmall)
                    Text(ind.value, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.s2)) {
                        StatusBadge(ind.status)
                        Spacer(Modifier.weight(1f))
                        PillButton(stringResource(R.string.report_short), { vm.startReport(Indicator(ind.type, ind.value)) })
                    }
                    if (ind.status == Status.NO_KNOWN_REPORTS || ind.status == Status.UNKNOWN) Fine(stringResource(R.string.no_reports_not_safe))
                }
            }
        }
    }

    val advice = if (hi && a.adviceHi.isNotEmpty()) a.adviceHi else a.advice
    if (advice.isNotEmpty()) {
        SectionCard(header = stringResource(R.string.section_todo), footer = a.disclaimer, modifier = Modifier.appear(5)) {
            advice.forEachIndexed { i, line ->
                Row(horizontalArrangement = Arrangement.spacedBy(Space.s3)) {
                    NumberBadge(i + 1, LocalAccent.current)
                    Text(line, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
                }
            }
        }
    } else {
        Fine(a.disclaimer)
    }

    SectionCard(header = stringResource(R.string.recovery_title), modifier = Modifier.appear(6)) {
        Body(stringResource(R.string.incident_intro))
        val info = vm.incidentInfo
        if (info == null) {
            PrimaryButton(stringResource(R.string.incident_create), vm::createIncident, busy = vm.incidentBusy)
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
    Box(Modifier.appear(0)) {
        TabHero(stringResource(R.string.tab_lookup), stringResource(R.string.lookup_title), stringResource(R.string.lookup_intro)) { RadarArt(it) }
    }

    SectionCard(footer = stringResource(R.string.payment_hint), modifier = Modifier.appear(1)) {
        Segmented(
            listOf(IndicatorType.PHONE, IndicatorType.UPI, IndicatorType.URL, IndicatorType.DOMAIN).map { it to typeLabel(it) },
            vm.lookupType,
        ) { vm.lookupType = it }
        WapasField(
            value = vm.lookupInput,
            onValueChange = { vm.lookupInput = it.take(2048) },
            placeholder = stringResource(R.string.lookup_hint),
            keyboardOptions = KeyboardOptions(keyboardType = if (vm.lookupType == IndicatorType.PHONE) KeyboardType.Phone else KeyboardType.Uri),
        )
        PrimaryButton(stringResource(R.string.lookup_button), vm::lookup, enabled = vm.lookupInput.isNotBlank(), busy = vm.lookingUp)
        vm.lookupError?.let { CheckLine(false, it) }
    }

    vm.payment?.let { pay ->
        Section(header = stringResource(R.string.payment_title), footer = stringResource(R.string.payment_name_warning), modifier = Modifier.appear(2)) {
            ListRow(stringResource(R.string.payment_to, pay.payeeAddress), icon = Icons.Outlined.Payments)
            pay.payeeName?.let { RowDivider(); ListRow(stringResource(R.string.payment_name, it)) }
            pay.amount?.let { RowDivider(16.dp); ListRow(stringResource(R.string.payment_amount, it)) }
            pay.note?.let { RowDivider(16.dp); ListRow(stringResource(R.string.payment_note, it)) }
        }
    }

    val out = vm.lookupOutcome ?: return
    val st = out.status
    SectionCard(modifier = Modifier.appear(3), glow = (StatusStyles[st.status] ?: StatusStyles.getValue("unknown")).fg) {
        Text(typeLabel(st.indicator.type), style = MaterialTheme.typography.bodySmall)
        Text(st.indicator.value, style = MaterialTheme.typography.titleMedium)
        StatusHero(st.status)
        if (!st.valid) Fine(stringResource(R.string.not_valid_indicator))
        if (st.status == Status.NO_KNOWN_REPORTS || st.status == Status.UNKNOWN) Body(stringResource(R.string.no_reports_not_safe))
        if (st.reportCount > 0) Body(stringResource(R.string.reports_line, st.reportCount, st.independentReporters))
        if (st.categories.isNotEmpty()) Fine(stringResource(R.string.categories_line, st.categories.map { categoryLabel(it) }.joinToString()))
        // The server's explanation is English only; in Hindi show the same fact from local strings.
        if (LocalConfiguration.current.locales[0].language == "hi") {
            when {
                st.status == Status.VERIFIED_MALICIOUS -> Fine(stringResource(R.string.why_verified))
                st.reportCount > 0 -> Fine(stringResource(R.string.why_reports_claims))
            }
        } else {
            st.explanation?.let { Fine(it) }
        }
        if (out.offline) {
            CheckLine(false, stringResource(R.string.lookup_offline) +
                (formatTime(out.cacheGeneratedAt)?.let { "\n" + stringResource(R.string.offline_feed_age, it) } ?: ""))
        }
        SecondaryButton(stringResource(R.string.report_title), { vm.startReport(st.indicator) })
    }
}

// ---------------------------------------------------------------- Network (account, alerts, settings)

@Composable
fun NetworkScreen(vm: MainViewModel) {
    val p = LocalPalette.current
    LaunchedEffect(vm.paired) { vm.loadAlerts() }
    LaunchedEffect(Unit) { vm.testConnection() }
    Box(Modifier.appear(0)) {
        TabHero(stringResource(R.string.tab_network), stringResource(R.string.network_title), stringResource(R.string.network_intro)) { ConstellationArt(it) }
    }

    // Live answer to "is this phone talking to the server?"
    Section(header = stringResource(R.string.conn_title), modifier = Modifier.appear(1)) {
        val conn = vm.connection
        val testing = conn is MainViewModel.Connection.Testing || conn is MainViewModel.Connection.Idle
        when (conn) {
            is MainViewModel.Connection.Ok -> ListRow(stringResource(R.string.conn_ok, conn.engine), Graph.prefs.apiBase, Icons.Outlined.CloudDone, p.ok, p.okSoft) {
                PillButton(stringResource(R.string.conn_test), vm::testConnection)
            }
            is MainViewModel.Connection.Failed -> ListRow(conn.message, Graph.prefs.apiBase, Icons.Outlined.CloudOff, p.danger, p.dangerSoft) {
                PillButton(stringResource(R.string.conn_test), vm::testConnection, color = p.danger, bg = p.dangerSoft)
            }
            else -> ListRow(stringResource(R.string.conn_testing), Graph.prefs.apiBase, Icons.Outlined.CloudSync) {
                PillButton(stringResource(R.string.conn_test), vm::testConnection, busy = testing)
            }
        }
    }

    if (vm.paired) {
        val c = Graph.credentials.load()
        Section(header = stringResource(R.string.account_title), modifier = Modifier.appear(1)) {
            ListRow(stringResource(R.string.paired_yes), c?.let { stringResource(R.string.device_line, it.deviceId) }, Icons.Outlined.Link, p.ok, p.okSoft)
            RowDivider()
            ListRow(stringResource(R.string.unpair), stringResource(R.string.unpair_clears_feed), icon = Icons.AutoMirrored.Outlined.Logout, tint = p.danger, iconBg = p.dangerSoft,
                titleColor = p.danger, onClick = vm::unpair, chevron = false)
        }
    } else {
        SectionCard(header = stringResource(R.string.account_title), footer = stringResource(R.string.pair_code_hint), modifier = Modifier.appear(2)) {
            Body(stringResource(R.string.account_intro))
            WapasField(
                value = vm.pairCode,
                onValueChange = { vm.pairCode = it.uppercase().filter { ch -> ch.isLetterOrDigit() }.take(8) },
                placeholder = stringResource(R.string.pair_code),
                textStyle = MaterialTheme.typography.titleLarge.copy(fontFamily = FontFamily.Monospace, letterSpacing = 4.sp),
            )
            PrimaryButton(stringResource(R.string.pair_button), vm::pair, busy = vm.accountBusy)
            SecondaryButton(stringResource(R.string.create_account), vm::createAccount, enabled = !vm.accountBusy)
            vm.accountError?.let { CheckLine(false, it) }
        }
    }

    NetworkSection(vm, Modifier.appear(3))

    if (vm.paired) {
        Section(header = stringResource(R.string.alerts_title), modifier = Modifier.appear(4)) {
            vm.alertsError?.let { ListRow(it, icon = Icons.Outlined.ErrorOutline, tint = p.warn, iconBg = p.warnSoft); RowDivider() }
            if (vm.alerts.isEmpty() && vm.alertsError == null) { ListRow(stringResource(R.string.alerts_empty)); RowDivider(16.dp) }
            vm.alerts.forEach { al ->
                ListRow(
                    al.title.ifBlank { al.kind },
                    listOfNotNull(al.kind.replace('_', ' '), al.platform, formatTime(al.createdAt), al.indicator?.value).joinToString(" · "),
                    Icons.Outlined.NotificationsActive,
                )
                RowDivider()
            }
            ListRow(stringResource(R.string.refresh), onClick = vm::loadAlerts, titleColor = p.primary, chevron = false)
        }
    }

    var api by remember { mutableStateOf(Graph.prefs.apiBaseOverride ?: "") }
    var web by remember { mutableStateOf(Graph.prefs.webBaseOverride ?: "") }
    Section(header = stringResource(R.string.settings_title), modifier = Modifier.appear(5)) {
        ListRow(stringResource(R.string.row_call_warnings), icon = Icons.Outlined.NotificationsActive, tint = Accents.Check.main) {
            WapasSwitch(vm.protection.callWarningsEnabled, vm::setCallWarnings)
        }
    }
    SectionCard(header = stringResource(R.string.section_server), footer = stringResource(R.string.not_supported_note), modifier = Modifier.appear(6)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.s2)) {
            Icon(Icons.Outlined.Public, null, tint = p.ink3, modifier = Modifier.size(18.dp))
            Text(stringResource(R.string.current_server, Graph.prefs.apiBase), style = MaterialTheme.typography.bodyMedium)
        }
        if (!isEmulator && Graph.prefs.apiBase.contains("10.0.2.2")) {
            CheckLine(false, stringResource(R.string.emulator_address_hint, Graph.prefs.apiBase))
        }
        Fine(stringResource(R.string.api_base))
        WapasField(api, { api = it.trim() }, stringResource(R.string.server_api_placeholder), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
        Fine(stringResource(R.string.web_base))
        WapasField(web, { web = it.trim() }, stringResource(R.string.server_api_placeholder), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
        PrimaryButton(stringResource(R.string.save), { vm.saveBaseUrls(api, web) })
        if (vm.serverSaved) CheckLine(true, stringResource(R.string.saved_syncing))
    }
    Text(
        stringResource(R.string.app_version, app.wapas.android.BuildConfig.VERSION_NAME),
        style = MaterialTheme.typography.bodySmall,
        modifier = Modifier.padding(horizontal = Space.s4),
    )
}

// ---------------------------------------------------------------- Help / recovery (works offline)

@Composable
fun HelpScreen(vm: MainViewModel, actions: PlatformActions) {
    val p = LocalPalette.current
    Box(Modifier.appear(0)) {
        TabHero(stringResource(R.string.tab_help), stringResource(R.string.recovery_title), stringResource(R.string.emergency_intro)) { PulseLineArt(it) }
    }

    val callLabel = stringResource(R.string.call_1930)
    SectionCard(modifier = Modifier.appear(1), glow = Accents.Help.main) {
        val src = remember { MutableInteractionSource() }
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            PulseRings(color = Accents.Help.main, size = 230.dp, rings = 3, periodMs = 2200) {
                Column(
                    Modifier
                        .size(144.dp)
                        .pressScale(src, 0.9f)
                        .floatShadow(Accents.Help.main, 72.dp, 20.dp)
                        .clip(CircleShape)
                        .background(Accents.Help.main)

                        .clickable(src, LocalIndication.current, role = Role.Button, onClick = actions::dial1930)
                        .semantics { contentDescription = callLabel },
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    Icon(Icons.Outlined.Call, null, tint = Color.White, modifier = Modifier.size(30.dp))
                    Text("1930", color = Color.White, style = TextStyle(fontSize = 38.sp, fontWeight = FontWeight.Black, letterSpacing = (-1).sp))
                }
            }
        }
        Text(callLabel, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        SecondaryButton(stringResource(R.string.open_portal), { actions.openUrl("https://cybercrime.gov.in/") })
    }

    Section(header = stringResource(R.string.checklist_title), footer = stringResource(R.string.checklist_note), modifier = Modifier.appear(2)) {
        val steps = listOf(
            R.string.checklist_1, R.string.checklist_2, R.string.checklist_3, R.string.checklist_4,
            R.string.checklist_5, R.string.checklist_6, R.string.checklist_7,
        )
        val line = Accents.Help.main.copy(alpha = 0.22f)
        steps.forEachIndexed { i, id ->
            Row(
                Modifier.fillMaxWidth().height(IntrinsicSize.Min).padding(horizontal = 16.dp).appear(3 + i),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Column(Modifier.fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.width(2.dp).height(10.dp).background(if (i == 0) Color.Transparent else line))
                    NumberBadge(i + 1, Accents.Help, 34.dp)
                    Box(Modifier.width(2.dp).weight(1f).background(if (i == steps.lastIndex) Color.Transparent else line))
                }
                Text(stringResource(id), style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f).padding(top = 16.dp, bottom = 14.dp))
            }
        }
    }

    SectionCard(header = stringResource(R.string.web_recovery_title), modifier = Modifier.appear(3)) {
        Body(stringResource(R.string.web_recovery_intro))
        vm.incidentInfo?.let { CheckLine(true, stringResource(R.string.incident_created, it.first)) }
        SecondaryButton(stringResource(R.string.open_recovery), { actions.openUrl(vm.recoveryUrl()) })
    }
}

/** Numbered gradient circle for ordered steps. */
@Composable
fun NumberBadge(n: Int, accent: Accent, size: androidx.compose.ui.unit.Dp = 26.dp) {
    Box(
        Modifier.size(size).clip(CircleShape).background(accent.main),
        contentAlignment = Alignment.Center,
    ) { Text("$n", color = Color.White, style = TextStyle(fontSize = (size.value * 0.42f).sp, fontWeight = FontWeight.Black)) }
}

private val Amber500 = Color(0xFF8A4A06)
