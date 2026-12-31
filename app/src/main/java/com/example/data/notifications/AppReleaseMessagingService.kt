package com.example.data.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.example.BuildConfig
import com.example.MainActivity
import com.example.data.FarmRepository
import com.example.data.updates.AppUpdateChecker
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/**
 * Handles opt-in FCM notifications for:
 * 1) New Tree of Life GitHub Releases (`type == "app_release"`, channel `app_updates`)
 * 2) Weather & APMC farm alerts (`type == "farm_alert"`, channel `farm_alerts`)
 * Consent preferences are strictly separate. Release notifications never auto-download APKs.
 */
class AppReleaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(KEY_FCM_TOKEN, token).apply()

        val releaseOptedIn = prefs.getBoolean(KEY_OPT_IN, false)
        val alertOptedIn = prefs.getBoolean(KEY_ALERT_PUSH_OPT_IN, false)
        if (releaseOptedIn || alertOptedIn) {
            runCatching {
                val repo = FarmRepository(applicationContext)
                if (releaseOptedIn) repo.refreshFcmTokenIfOptedIn(token)
                if (alertOptedIn) repo.refreshAlertFcmTokenIfOptedIn(token)
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = message.data
        when (data["type"]) {
            "app_release" -> handleAppReleaseMessage(message, data)
            "farm_alert" -> handleFarmAlertMessage(message, data)
            else -> return
        }
    }

    private fun handleFarmAlertMessage(message: RemoteMessage, data: Map<String, String>) {
        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_ALERT_PUSH_OPT_IN, false)) return

        val alertId = data["alertId"] ?: return
        val lastAlertIds = prefs.getStringSet(KEY_SEEN_ALERT_IDS, emptySet()) ?: emptySet()
        if (alertId in lastAlertIds) return

        val title = message.notification?.title ?: "Tree of Life Alert"
        val body = message.notification?.body ?: "Open the app to review this alert."
        val targetRoute = if (data["alertRoute"] == "market") "market" else "alerts"
        val severity = data["severity"] ?: "warning"

        showFarmAlertNotification(title, body, alertId, targetRoute, severity)

        val updated = (lastAlertIds + alertId).toList().takeLast(50).toSet()
        prefs.edit().putStringSet(KEY_SEEN_ALERT_IDS, updated).apply()
    }

    private fun handleAppReleaseMessage(message: RemoteMessage, data: Map<String, String>) {

        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_OPT_IN, false)) return

        // Avoid displaying duplicate notification for the same versionCode on this device
        val incomingCode = data["versionCode"]?.toIntOrNull()
        val lastNotifiedCode = prefs.getInt(KEY_LAST_NOTIFIED_VERSION_CODE, -1)
        if (incomingCode != null && incomingCode <= lastNotifiedCode) return

        val releaseUrl = data["releasePageUrl"]?.takeIf {
            AppUpdateChecker.isValidHttpsUrl(it, allowLocalDebugHttp = false)
        } ?: BuildConfig.GITHUB_RELEASES_URL

        val title = message.notification?.title
            ?: "Tree of Life ${data["tagName"] ?: ""} Available".trim()
        val body = message.notification?.body
            ?: "A new version is ready on GitHub Releases. Tap to review and download."

        showReleaseNotification(title, body, releaseUrl)

        if (incomingCode != null) {
            prefs.edit().putInt(KEY_LAST_NOTIFIED_VERSION_CODE, incomingCode).apply()
        }
    }

    private fun showReleaseNotification(title: String, body: String, releaseUrl: String) {
        ensureChannel(applicationContext)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(
                applicationContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }

        val viewIntent = Intent(Intent.ACTION_VIEW, Uri.parse(releaseUrl)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val pendingIntent = PendingIntent.getActivity(
            applicationContext,
            NOTIFICATION_ID,
            viewIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        runCatching {
            NotificationManagerCompat.from(applicationContext).notify(NOTIFICATION_ID, notification)
        }
    }

    private fun showFarmAlertNotification(
        title: String,
        body: String,
        alertId: String,
        targetRoute: String,
        severity: String
    ) {
        ensureAlertChannel(applicationContext)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(
                applicationContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }

        val tapIntent = Intent(applicationContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_ALERT_ID, alertId)
            putExtra(EXTRA_ALERT_ROUTE, targetRoute)
        }
        val pendingIntent = PendingIntent.getActivity(
            applicationContext,
            alertId.hashCode(),
            tapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val priority = if (severity == "critical") NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT
        val notification = NotificationCompat.Builder(applicationContext, ALERT_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(priority)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        runCatching {
            NotificationManagerCompat.from(applicationContext).notify(alertId.hashCode(), notification)
        }
    }

    companion object {
        const val CHANNEL_ID = "app_updates"
        const val ALERT_CHANNEL_ID = "farm_alerts"
        const val FCM_RELEASE_TOPIC = "app_releases"
        const val PREFS_NAME = "tol_release_prefs"
        const val KEY_OPT_IN = "release_notifications_opt_in"
        const val KEY_ALERT_PUSH_OPT_IN = "farm_alert_push_opt_in"
        const val KEY_FCM_TOKEN = "release_fcm_token"
        const val KEY_LAST_NOTIFIED_VERSION_CODE = "last_notified_version_code"
        const val KEY_SEEN_ALERT_IDS = "seen_farm_alert_ids"
        const val EXTRA_ALERT_ID = "alert_id"
        const val EXTRA_ALERT_ROUTE = "alert_route"
        private const val NOTIFICATION_ID = 4102

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val manager = context.getSystemService(NotificationManager::class.java) ?: return
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "App Updates",
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "Optional notifications when a new Tree of Life version is published on GitHub Releases."
                }
                manager.createNotificationChannel(channel)
            }
        }

        fun ensureAlertChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val manager = context.getSystemService(NotificationManager::class.java) ?: return
                val channel = NotificationChannel(
                    ALERT_CHANNEL_ID,
                    "Weather & Market Alerts",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Opt-in weather forecast threshold and APMC crop price change alerts."
                }
                manager.createNotificationChannel(channel)
            }
        }
    }
}
