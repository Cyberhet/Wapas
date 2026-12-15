package app.wapas.android

import android.Manifest
import android.app.role.RoleManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import app.wapas.android.platform.Notifier
import app.wapas.android.ui.MainViewModel
import app.wapas.android.ui.PlatformActions
import app.wapas.android.ui.Tab
import app.wapas.android.ui.WapasApp
import app.wapas.android.ui.WapasTheme
import app.wapas.core.IndicatorType

class MainActivity : ComponentActivity(), PlatformActions {
    private val vm: MainViewModel by viewModels()

    // Results are re-read from the system (not trusted from the callback); denial just leaves
    // the status card showing what is missing.
    private val roleLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { vm.refreshStatus() }
    private val notifLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { vm.refreshStatus() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The app is always light, so force dark status/navigation bar icons even when the phone is in dark mode.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT),
        )
        if (savedInstanceState == null) handleIntent(intent)
        setContent { WapasTheme { WapasApp(vm, this) } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        vm.refreshStatus()
    }

    private fun handleIntent(intent: Intent?) {
        intent ?: return
        when {
            intent.action == Intent.ACTION_SEND && intent.type?.startsWith("text/") == true -> {
                val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.take(app.wapas.core.LocalRules.MAX_TEXT)
                if (!text.isNullOrBlank()) {
                    vm.clearMessage()
                    vm.messageText = text
                    vm.tab = Tab.Check
                    vm.checkMessage()
                }
            }
            intent.action == Intent.ACTION_VIEW && intent.data?.scheme.equals("upi", ignoreCase = true) -> {
                // Check the payee before paying; we never forward or complete the payment.
                vm.prefillLookup(IndicatorType.UPI, intent.dataString ?: return)
            }
            intent.hasExtra(Notifier.EXTRA_LOOKUP_PHONE) -> {
                vm.prefillLookup(IndicatorType.PHONE, intent.getStringExtra(Notifier.EXTRA_LOOKUP_PHONE) ?: return)
            }
        }
    }

    override fun requestScreeningRole() {
        val rm = getSystemService(RoleManager::class.java)
        if (rm == null || !rm.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)) {
            toast(getString(R.string.role_unavailable)); return
        }
        try {
            roleLauncher.launch(rm.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING))
        } catch (e: ActivityNotFoundException) {
            toast(getString(R.string.role_unavailable))
        }
    }

    override fun requestNotifications() {
        if (Build.VERSION.SDK_INT >= 33) {
            notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            openAppSettings()
        }
    }

    override fun openAppSettings() {
        val i = if (Build.VERSION.SDK_INT >= 26) {
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))
        }
        safeStart(i)
    }

    override fun dial1930() {
        // ACTION_DIAL needs no permission; the user presses call themselves.
        safeStart(Intent(Intent.ACTION_DIAL, Uri.parse("tel:1930")))
    }

    override fun openUrl(url: String) {
        safeStart(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE))
    }

    private fun safeStart(i: Intent) {
        try {
            startActivity(i)
        } catch (e: ActivityNotFoundException) {
            toast(getString(R.string.no_app_for_action))
        } catch (e: SecurityException) {
            toast(getString(R.string.no_app_for_action))
        }
    }

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
}
