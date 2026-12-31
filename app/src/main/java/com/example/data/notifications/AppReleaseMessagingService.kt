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
import com.example.data.FarmRepository
import com.example.data.updates.AppUpdateChecker
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/**
 * Handles opt-in FCM notifications for new Tree of Life GitHub Releases.
 * Never auto-downloads or installs APKs; tapping opens the official HTTPS release page.
 */
class AppReleaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(KEY_FCM_TOKEN, token).apply()

        val optedIn = prefs.getBoolean(KEY_OPT_IN, false)
        if (optedIn) {
            runCatching {
                val repo = FarmRepository(applicationContext)
                repo.refreshFcmTokenIfOptedIn(token)
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = message.data
        if (data["type"] != "app_release") return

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

    companion object {
        const val CHANNEL_ID = "app_updates"
        const val FCM_RELEASE_TOPIC = "app_releases"
        const val PREFS_NAME = "tol_release_prefs"
        const val KEY_OPT_IN = "release_notifications_opt_in"
        const val KEY_FCM_TOKEN = "release_fcm_token"
        const val KEY_LAST_NOTIFIED_VERSION_CODE = "last_notified_version_code"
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
    }
}
