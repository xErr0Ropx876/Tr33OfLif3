package com.example.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.speech.tts.TextToSpeech
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.example.data.AlertCategory
import com.example.data.FarmAlert
import com.example.data.FarmRepository
import com.example.data.alerts.WeatherActionHandler
import com.example.data.alerts.WeatherLaunchResult
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*
import java.util.Locale

@Composable
fun AlertsScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit
) {
    val context = LocalContext.current
    val alerts by repository.alerts.collectAsState()
    val isLoading by repository.alertsLoading.collectAsState()
    val errorMsg by repository.alertsError.collectAsState()
    val sourceStatuses by repository.alertsSourceStatuses.collectAsState()
    val alertPrefs by repository.alertPreferences.collectAsState()
    var selectedCategory by remember { mutableStateOf(AlertCategory.ALL) }
    var weatherActionError by remember { mutableStateOf<String?>(null) }
    val district = alertPrefs.district.ifBlank { "Haveri" }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            repository.saveAlertPreferences(alertPrefs.copy(pushEnabled = true))
        } else {
            Toast.makeText(
                context,
                if (isKannada)
                    "ಅಧಿಸೂಚನೆ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಆ್ಯಪ್ ಒಳಗಿನ ಎಚ್ಚರಿಕೆಗಳು ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತವೆ."
                else
                    "Notification permission denied. Your in-app alert inbox still works.",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    LaunchedEffect(district) {
        repository.loadAlertPreferences(district)
        repository.refreshAlerts(district = district, forceRefresh = false)
    }

    var tts by remember { mutableStateOf<TextToSpeech?>(null) }
    DisposableEffect(context) {
        var speech: TextToSpeech? = null
        speech = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                speech?.language = if (isKannada) Locale("kn", "IN") else Locale("en", "IN")
            }
        }
        tts = speech
        onDispose {
            speech?.stop()
            speech?.shutdown()
        }
    }

    fun speakAlert(alert: FarmAlert) {
        val text = if (isKannada) "${alert.titleKn}. ${alert.descriptionKn}" else "${alert.titleEn}. ${alert.descriptionEn}"
        tts?.language = if (isKannada) Locale("kn", "IN") else Locale("en", "IN")
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, alert.id)
        repository.markAlertRead(alert.id)
    }

    val unreadCount = alerts.count { it.isUnread }
    val filteredAlerts = if (selectedCategory == AlertCategory.ALL) {
        alerts
    } else {
        alerts.filter { it.category == selectedCategory }
    }
    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(scrollState)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Header window
        RetroWindow(
            title = "ALERTS // ${district.uppercase()}",
            badgeText = if (isLoading) "SYNCING" else if (errorMsg != null) "OFFLINE" else "SOURCED",
            badgeColor = if (errorMsg != null) TolPink else TolMint,
            headerColor = TolButter
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = if (isKannada) "ಲೈವ್ ಎಚ್ಚರಿಕೆಗಳು" else "Live Alerts",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (isKannada) "$district ಜಿಲ್ಲೆ • ಮೂಲ-ಆಧಾರಿತ" else "$district district • Source-backed only",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                        )
                    }

                    if (unreadCount > 0) {
                        Box(
                            modifier = Modifier
                                .background(TolPink, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Text(
                                text = "[ $unreadCount NEW ]",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFC62828),
                                fontSize = 10.sp
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .background(TolButter, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable(enabled = !isLoading) {
                                repository.refreshAlerts(district = district, forceRefresh = true)
                            }
                            .padding(horizontal = 10.dp, vertical = 5.dp)
                            .semantics { contentDescription = "Refresh live alerts" }
                            .testTag("alerts_refresh_btn")
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(Icons.Default.Refresh, contentDescription = null, tint = TolInk, modifier = Modifier.size(15.dp))
                            Text(
                                text = if (isLoading) (if (isKannada) "ಪರಿಶೀಲಿಸುತ್ತಿದೆ..." else "Checking...") else (if (isKannada) "ನವೀಕರಿಸಿ" else "Refresh"),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                        }
                    }

                    Text(
                        text = if (isKannada) "ಎಲ್ಲ ಓದಲಾಗಿದೆ" else "MARK ALL READ",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (unreadCount > 0) TolInk else Color.Gray,
                        modifier = Modifier
                            .clickable(enabled = unreadCount > 0) {
                                repository.markAllAlertsRead(district)
                            }
                            .testTag("mark_all_read_btn")
                    )
                }
            }
        }

        // Contextual push opt-in prompt (never requested automatically on first launch)
        if (!alertPrefs.pushEnabled) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                color = Color.White
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = if (isKannada)
                            "ಹವಾಮಾನ & APMC ಪುಶ್ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಬಯಸುತ್ತೀರಾ? (ಆ್ಯಪ್ ಅಪ್‌ಡೇಟ್‌ಗಳಿಂದ ಪ್ರತ್ಯೇಕ)"
                        else
                            "Enable optional weather & APMC push alerts? (Separate from app updates.)",
                        fontSize = 10.sp,
                        color = TolInk,
                        modifier = Modifier.weight(1f).padding(end = 8.dp)
                    )
                    Box(
                        modifier = Modifier
                            .background(TolMint, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                                    ContextCompat.checkSelfPermission(
                                        context,
                                        Manifest.permission.POST_NOTIFICATIONS
                                    ) != PackageManager.PERMISSION_GRANTED
                                ) {
                                    notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                } else {
                                    repository.saveAlertPreferences(alertPrefs.copy(pushEnabled = true))
                                }
                            }
                            .padding(horizontal = 8.dp, vertical = 5.dp)
                    ) {
                        Text(if (isKannada) "ಸಕ್ರಿಯ" else "Enable", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    }
                }
            }
        }

        // Source status & freshness summary
        if (sourceStatuses.isNotEmpty()) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, TolInk, RoundedCornerShape(6.dp)),
                color = Color.White
            ) {
                Column(
                    modifier = Modifier.padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = if (isKannada) "ಮೂಲದ ಸ್ಥಿತಿ & ತಾಜಾತನ" else "SOURCE STATUS & FRESHNESS",
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Bold,
                        color = TolInk
                    )
                    sourceStatuses.forEach { st ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = st.key.replace("_", " ").uppercase(),
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                            Text(
                                text = if (st.status == "ok") st.freshness.uppercase() else st.status.uppercase(),
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = when (st.freshness) {
                                    "live" -> Color(0xFF1B5E20)
                                    "stale" -> Color(0xFFE65100)
                                    else -> Color.DarkGray
                                }
                            )
                        }
                    }
                }
            }
        }

        // Dynamic Category Filter Pills (matching real alert types & counts)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            listOf(
                Pair(AlertCategory.ALL, if (isKannada) "ಎಲ್ಲಾ" else "ALL"),
                Pair(AlertCategory.WEATHER, if (isKannada) "ಹವಾಮಾನ" else "WEATHER"),
                Pair(AlertCategory.PRICE, if (isKannada) "ಬೆಲೆ" else "PRICE"),
                Pair(AlertCategory.DISEASE, if (isKannada) "ರೋಗ" else "DISEASE"),
                Pair(AlertCategory.CASH, if (isKannada) "ಹಣಕಾಸು" else "CASH FLOW"),
                Pair(AlertCategory.FOLLOW_UP, if (isKannada) "ಮರು-ಪರಿಶೀಲನೆ" else "FOLLOW-UP")
            ).forEach { (cat, label) ->
                val count = if (cat == AlertCategory.ALL) alerts.size else alerts.count { it.category == cat }
                val isSelected = selectedCategory == cat
                Box(
                    modifier = Modifier
                        .background(
                            if (isSelected) TolMint else MaterialTheme.colorScheme.surface,
                            RoundedCornerShape(4.dp)
                        )
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .clickable { selectedCategory = cat }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "$label ($count)",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                        color = TolInk,
                        fontSize = 11.sp
                    )
                }
            }
        }

        // Loading state
        if (isLoading && alerts.isEmpty()) {
            Surface(
                modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(6.dp)),
                color = Color.White
            ) {
                Text(
                    text = if (isKannada) "ಹವಾಮಾನ, APMC ಮತ್ತು ನಿಮ್ಮ ದಾಖಲೆಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ..." else "Checking live weather, APMC, and account records...",
                    fontSize = 12.sp,
                    color = TolInk,
                    modifier = Modifier.padding(16.dp)
                )
            }
        }

        // Error / Offline state
        if (errorMsg != null) {
            Surface(
                modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(6.dp)),
                color = TolPink
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = if (isKannada) "ಸರ್ವರ್ ಸಂಪರ್ಕ ಲಭ್ಯವಿಲ್ಲ" else "Unable to load live alerts",
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        color = TolInk
                    )
                    Text(text = errorMsg ?: "", fontSize = 10.sp, color = TolInk.copy(alpha = 0.85f))
                }
            }
        }

        // Honest error banner if external weather/radar launch failed (keeps alert visible)
        if (!weatherActionError.isNullOrBlank()) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                    .testTag("weather_action_error_banner"),
                color = TolPink
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = weatherActionError ?: "",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = TolInk,
                        modifier = Modifier.weight(1f).padding(end = 8.dp)
                    )
                    Text(
                        text = if (isKannada) "ಮುಚ್ಚಿ" else "Dismiss",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = TolInk,
                        modifier = Modifier.clickable { weatherActionError = null }
                    )
                }
            }
        }

        // Empty state (honest — never fills with fake demo cards!)
        if (!isLoading && errorMsg == null && filteredAlerts.isEmpty()) {
            Surface(
                modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(6.dp)),
                color = Color.White
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Default.CheckCircle, contentDescription = null, tint = Color(0xFF2E7D32), modifier = Modifier.size(28.dp))
                    Text(
                        text = if (isKannada)
                            "ಯಾವುದೇ ಸಕ್ರಿಯ ಎಚ್ಚರಿಕೆಗಳಿಲ್ಲ. ಎಲ್ಲಾ ಮೂಲಗಳು ಸ್ಪಷ್ಟವಾಗಿವೆ."
                        else
                            "No active alerts. All monitored sources are clear or have no qualifying threshold events.",
                        fontSize = 12.sp,
                        color = TolInk
                    )
                }
            }
        }

        // Alert Cards
        filteredAlerts.forEach { alert ->
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                    .shadow(2.dp, RoundedCornerShape(6.dp), spotColor = TolInk)
                    .clickable { repository.markAlertRead(alert.id) },
                color = MaterialTheme.colorScheme.surface
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .background(
                                        when (alert.category) {
                                            AlertCategory.WEATHER -> TolPink
                                            AlertCategory.PRICE -> TolMint
                                            AlertCategory.DISEASE -> TolPeach
                                            AlertCategory.CASH -> TolLavender
                                            AlertCategory.FOLLOW_UP -> TolButter
                                            else -> TolCream
                                        },
                                        RoundedCornerShape(3.dp)
                                    )
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text(alert.category.name, fontSize = 10.sp, fontWeight = FontWeight.Black, color = TolInk)
                            }
                            Text(
                                text = alert.freshness.uppercase(),
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (alert.freshness == "stale") Color(0xFFE65100) else Color(0xFF1B5E20)
                            )
                        }
                        if (alert.isUnread) {
                            Box(
                                modifier = Modifier
                                    .size(9.dp)
                                    .background(Color(0xFFE53935), CircleShape)
                                    .semantics { contentDescription = "Unread alert" }
                            )
                        } else {
                            Text(if (isKannada) "ಓದಲಾಗಿದೆ" else "READ", fontSize = 9.sp, color = Color.Gray)
                        }
                    }

                    Text(
                        text = if (isKannada) alert.titleKn else alert.titleEn,
                        style = MaterialTheme.typography.titleMedium,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )

                    Text(
                        text = if (isKannada) alert.descriptionKn else alert.descriptionEn,
                        style = MaterialTheme.typography.bodyMedium,
                        fontSize = 12.sp,
                        lineHeight = 17.sp,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.85f)
                    )

                    // Source & provenance footer
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(TolCream, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk.copy(alpha = 0.3f), RoundedCornerShape(4.dp))
                            .padding(6.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        if (alert.source.isNotBlank()) {
                            Text("Source: ${alert.source}", fontSize = 9.sp, color = TolInk)
                        }
                        if (!alert.affectedArea.isNullOrBlank()) {
                            Text("Area: ${alert.affectedArea}", fontSize = 9.sp, color = TolInk.copy(alpha = 0.8f))
                        }
                        if (!alert.timeWindow.isNullOrBlank()) {
                            Text("Window: ${alert.timeWindow}", fontSize = 9.sp, color = TolInk.copy(alpha = 0.8f))
                        }
                        Text("Updated: ${alert.timestamp}", fontSize = 9.sp, color = TolInk.copy(alpha = 0.75f))
                    }

                    if (alert.category == AlertCategory.WEATHER || alert.actionType == "weather") {
                        val destination = WeatherActionHandler.resolveWeatherDestination(alert, fallbackDistrict = district)
                        Text(
                            text = if (isKannada) destination.coverageNoteKn else destination.coverageNoteEn,
                            fontSize = 9.sp,
                            color = TolInk.copy(alpha = 0.72f),
                            lineHeight = 12.sp
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .background(Color.White, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .clickable { speakAlert(alert) }
                                .padding(horizontal = 8.dp, vertical = 5.dp)
                                .semantics { contentDescription = "Read alert aloud" }
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = null, tint = TolInk, modifier = Modifier.size(14.dp))
                                Text(if (isKannada) "ಕೇಳಿ" else "Listen", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = TolInk)
                            }
                        }

                        if (alert.category == AlertCategory.WEATHER || alert.actionType == "weather") {
                            val destination = WeatherActionHandler.resolveWeatherDestination(alert, fallbackDistrict = district)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                if (!destination.localMapUrl.isNullOrBlank()) {
                                    Box(
                                        modifier = Modifier
                                            .background(TolMint, RoundedCornerShape(4.dp))
                                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                            .clickable {
                                                weatherActionError = null
                                                when (val res = WeatherActionHandler.launchExternalWeatherUrl(context, destination.localMapUrl)) {
                                                    is WeatherLaunchResult.Launched -> repository.markAlertRead(alert.id)
                                                    is WeatherLaunchResult.Failed -> {
                                                        weatherActionError = if (isKannada) res.messageKn else res.messageEn
                                                    }
                                                }
                                            }
                                            .padding(horizontal = 8.dp, vertical = 5.dp)
                                            .semantics {
                                                contentDescription = if (isKannada)
                                                    "ಸ್ಥಳೀಯ ಹವಾಮಾನ ನಕ್ಷೆ ತೆರೆಯಿರಿ: ${destination.locationLabel}"
                                                else
                                                    "Open local weather radar map for ${destination.locationLabel}"
                                            }
                                            .testTag("weather_local_map_btn_${alert.id}")
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                            Text(
                                                text = if (isKannada) "ಸ್ಥಳೀಯ ನಕ್ಷೆ" else "Local Map",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = TolInk
                                            )
                                            Icon(Icons.Default.OpenInBrowser, contentDescription = null, tint = TolInk, modifier = Modifier.size(13.dp))
                                        }
                                    }
                                }

                                Box(
                                    modifier = Modifier
                                        .background(TolButter, RoundedCornerShape(4.dp))
                                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                        .clickable {
                                            weatherActionError = null
                                            when (val res = WeatherActionHandler.launchExternalWeatherUrl(context, destination.officialImdUrl)) {
                                                is WeatherLaunchResult.Launched -> repository.markAlertRead(alert.id)
                                                is WeatherLaunchResult.Failed -> {
                                                    weatherActionError = if (isKannada) res.messageKn else res.messageEn
                                                }
                                            }
                                        }
                                        .padding(horizontal = 8.dp, vertical = 5.dp)
                                        .semantics {
                                            contentDescription = if (isKannada)
                                                "ಅಧಿಕೃತ IMD ಹವಾಮಾನ ರೇಡಾರ್ ಪೋರ್ಟಲ್ ತೆರೆಯಿರಿ"
                                            else
                                                "Open official IMD weather radar portal"
                                        }
                                        .testTag("weather_action_btn_${alert.id}")
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text(
                                            text = if (isKannada) "IMD ರೇಡಾರ್" else "IMD Radar",
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = TolInk
                                        )
                                        Icon(Icons.Default.OpenInBrowser, contentDescription = null, tint = TolInk, modifier = Modifier.size(13.dp))
                                    }
                                }
                            }
                        } else if (alert.actionType in listOf("market", "scan", "plan")) {
                            Box(
                                modifier = Modifier
                                    .background(TolButter, RoundedCornerShape(4.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                    .clickable {
                                        repository.markAlertRead(alert.id)
                                        when (alert.actionType) {
                                            "market" -> onNavigate("market")
                                            "scan" -> onNavigate("scan")
                                            "plan" -> onNavigate("plan")
                                        }
                                    }
                                    .padding(horizontal = 10.dp, vertical = 5.dp)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text(
                                        text = if (isKannada) alert.actionTextKn else alert.actionTextEn,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = TolInk
                                    )
                                    Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, tint = TolInk, modifier = Modifier.size(13.dp))
                                }
                            }
                        }
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(50.dp))
    }
}
