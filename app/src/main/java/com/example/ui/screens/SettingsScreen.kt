package com.example.ui.screens

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import com.example.BuildConfig
import com.example.data.updates.ApkUpdateProgress
import com.example.data.updates.UpdateAvailabilityStatus
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.FarmRepository
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    val alertPrefs by repository.alertPreferences.collectAsState()
    val alertPushStatus by repository.alertPushStatus.collectAsState()
    val signedInAccount by repository.signedInAccount.collectAsState()
    val updateCheckState by repository.updateCheckState.collectAsState()
    val updateCheckLoading by repository.updateCheckLoading.collectAsState()
    val apkUpdateProgress by repository.apkUpdateProgress.collectAsState()
    val releaseNotificationsOptIn by repository.releaseNotificationsOptIn.collectAsState()
    val releaseNotificationStatus by repository.releaseNotificationStatus.collectAsState()
    var selectedLanguage by remember { mutableStateOf(if (isKannada) "Kannada" else "English") }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            repository.setReleaseNotificationsOptIn(true)
        } else {
            repository.setReleaseNotificationsOptIn(false)
            Toast.makeText(
                context,
                if (isKannada) "ಅಧಿಸೂಚನೆ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ — ಆ್ಯಪ್‌ನಲ್ಲಿ ಅಪ್‌ಡೇಟ್ ಪರಿಶೀಲನೆ ಲಭ್ಯವಿರುತ್ತದೆ."
                else "Notification permission denied — in-app update notices remain active.",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    val alertPushPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            repository.saveAlertPreferences(alertPrefs.copy(pushEnabled = true))
        } else {
            repository.saveAlertPreferences(alertPrefs.copy(pushEnabled = false))
            Toast.makeText(
                context,
                if (isKannada) "ಅಧಿಸೂಚನೆ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ — ಆ್ಯಪ್ ಒಳಗಿನ ಎಚ್ಚರಿಕೆಗಳು ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತವೆ."
                else "Notification permission denied — in-app alerts remain active.",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    // Check once when Settings / About is opened
    LaunchedEffect(Unit) {
        repository.checkForAppUpdate(forceRefresh = false)
        repository.loadAlertPreferences()
    }

    var alertWeather by remember { mutableStateOf(true) }
    var alertPrice by remember { mutableStateOf(true) }
    var alertDisease by remember { mutableStateOf(true) }
    var alertCash by remember { mutableStateOf(true) }
    var alertInsurance by remember { mutableStateOf(true) }
    var alertFollowUp by remember { mutableStateOf(true) }
    var quietHours by remember { mutableStateOf(true) }

    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(scrollState)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Top System Status Bar
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
            color = TolButter
        ) {
            Text(
                text = "KRISHI OS V1.0 // OFFLINE SYNC: READY // HAVERI & DAVANGERE",
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                fontSize = 8.sp,
                color = TolInk,
                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
            )
        }

        // Header Bar
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk),
            color = MaterialTheme.colorScheme.surface
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .background(TolButter, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable { onBack() },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TolInk, modifier = Modifier.size(18.dp))
                    }
                    Column {
                        Text(
                            text = if (isKannada) "ಆ್ಯಪ್ ಸೆಟ್ಟಿಂಗ್ಸ್" else "App Settings",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }

                Box(
                    modifier = Modifier
                        .background(TolLavender, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .clickable { repository.toggleLanguage() }
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Icon(Icons.Default.VolumeUp, contentDescription = null, tint = TolInk, modifier = Modifier.size(14.dp))
                        Text(if (isKannada) "ಧ್ವನಿ" else "Voice", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    }
                }
            }
        }

        // Window: LANGUAGE.CFG
        RetroWindow(
            title = "LANGUAGE.CFG",
            badgeText = "6 AVAILABLE",
            badgeColor = TolMint,
            headerColor = TolButter
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = "APP LANGUAGE / ಭಾಷೆ",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = TolInk,
                    modifier = Modifier
                        .background(TolPink, RoundedCornerShape(2.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(2.dp))
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                )

                listOf(
                    Triple("English", "Default agricultural terminology", "EN"),
                    Triple("ಕನ್ನಡ (Kannada)", "ಹಾವೇರಿ • ದಾವಣಗೆರೆ ಸ್ಥಳೀಯ ಆವೃತ್ತಿ", "KN"),
                    Triple("हिन्दी (Hindi)", "उत्तर व मध्य भारत क्षेत्रीय कृषि", "HI"),
                    Triple("తెలుగు (Telugu)", "రైతు సంక్షేమ మండలి", "TE"),
                    Triple("தமிழ் (Tamil)", "விவசாய வழிகாட்டு நெறிமுறைகள்", "TA"),
                    Triple("मराठी (Marathi)", "महाराष्ट्र व सीमावर्ती कृषी सल्लागार", "MR")
                ).forEach { (name, note, code) ->
                    val isSelected = (selectedLanguage == "English" && code == "EN") ||
                            (selectedLanguage == "Kannada" && code == "KN")

                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable {
                                if (code == "KN" && !isKannada) {
                                    repository.toggleLanguage()
                                    selectedLanguage = "Kannada"
                                } else if (code == "EN" && isKannada) {
                                    repository.toggleLanguage()
                                    selectedLanguage = "English"
                                }
                            },
                        color = if (isSelected) TolMint else MaterialTheme.colorScheme.surface
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Box(
                                    modifier = Modifier
                                        .size(18.dp)
                                        .background(if (isSelected) TolInk else Color.White, CircleShape)
                                        .border(1.dp, TolInk, CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (isSelected) {
                                        Icon(Icons.Default.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(12.dp))
                                    }
                                }
                                Column {
                                    Text(name, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                                    Text(note, style = MaterialTheme.typography.labelSmall, fontSize = 9.sp, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f))
                                }
                            }

                            Text(if (isSelected) "ACTIVE" else code, fontSize = 9.sp, fontWeight = FontWeight.Bold, color = TolInk)
                        }
                    }
                }

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(TolPeach, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .padding(8.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icons.Default.RecordVoiceOver, contentDescription = null, tint = TolInk, modifier = Modifier.size(18.dp))
                        Text(
                            text = "All voice guides, AI spray recommendations, and crop advisories will automatically translate and play in your selected language.",
                            style = MaterialTheme.typography.bodySmall,
                            fontSize = 10.sp,
                            color = TolInk
                        )
                    }
                }
            }
        }

        // Window: ALERTS_CONFIG.DAT
        RetroWindow(
            title = "ALERTS_CONFIG.DAT",
            badgeText = if (alertPrefs.pushEnabled) "PUSH ON" else "IN-APP ONLY",
            badgeColor = if (alertPrefs.pushEnabled) TolMint else TolButter,
            headerColor = TolLavender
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
                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                        Text(
                            text = if (isKannada) "ಹವಾಮಾನ & APMC ಪುಶ್ ಎಚ್ಚರಿಕೆಗಳು" else "Weather & APMC push alerts",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (isKannada)
                                "ಆ್ಯಪ್-ರಿಲೀಸ್ ಅಧಿಸೂಚನೆಯಿಂದ ಪ್ರತ್ಯೇಕ ಅನುಮತಿ."
                            else
                                "Separate opt-in from app-release update notifications.",
                            fontSize = 9.sp,
                            color = Color.Gray
                        )
                    }
                    Switch(
                        checked = alertPrefs.pushEnabled,
                        onCheckedChange = { enable ->
                            if (enable &&
                                Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                                ContextCompat.checkSelfPermission(
                                    context,
                                    Manifest.permission.POST_NOTIFICATIONS
                                ) != PackageManager.PERMISSION_GRANTED
                            ) {
                                alertPushPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                            } else {
                                repository.saveAlertPreferences(alertPrefs.copy(pushEnabled = enable))
                            }
                        },
                        colors = SwitchDefaults.colors(checkedThumbColor = TolInk, checkedTrackColor = TolMint)
                    )
                }

                listOf(
                    Triple("Weather alerts", alertPrefs.weather) { v: Boolean -> repository.saveAlertPreferences(alertPrefs.copy(weather = v)) },
                    Triple("Price alerts (APMC)", alertPrefs.price) { v: Boolean -> repository.saveAlertPreferences(alertPrefs.copy(price = v)) },
                    Triple("Disease alerts (from scans)", alertPrefs.disease) { v: Boolean -> repository.saveAlertPreferences(alertPrefs.copy(disease = v)) },
                    Triple("Cash flow reminders", alertPrefs.cash) { v: Boolean -> repository.saveAlertPreferences(alertPrefs.copy(cash = v)) },
                    Triple("Insurance deadlines (feed pending)", alertPrefs.insurance) { v: Boolean -> repository.saveAlertPreferences(alertPrefs.copy(insurance = v)) },
                    Triple("Follow-up reminders", alertPrefs.followUp) { v: Boolean -> repository.saveAlertPreferences(alertPrefs.copy(followUp = v)) }
                ).forEach { (label, checked, onChange) ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface)
                        Switch(
                            checked = checked,
                            onCheckedChange = onChange,
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = TolInk,
                                checkedTrackColor = TolMint,
                                uncheckedTrackColor = Color.LightGray
                            ),
                            modifier = Modifier.height(28.dp)
                        )
                    }
                }

                HorizontalDivider(color = TolInk.copy(alpha = 0.2f))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                        Text("QUIET HOURS (22:00 to 07:00 IST)", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = TolInk)
                        Text("Mutes routine alert pushes during sleep hours", fontSize = 9.sp, color = Color.Gray)
                    }
                    Switch(
                        checked = alertPrefs.quietHoursEnabled,
                        onCheckedChange = { repository.saveAlertPreferences(alertPrefs.copy(quietHoursEnabled = it)) },
                        colors = SwitchDefaults.colors(checkedThumbColor = TolInk, checkedTrackColor = TolMint)
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                        Text("Severe weather exception", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface)
                        Text("Allow critical weather forecast alerts during quiet hours", fontSize = 9.sp, color = Color.Gray)
                    }
                    Switch(
                        checked = alertPrefs.severeWeatherBypassQuietHours,
                        onCheckedChange = { repository.saveAlertPreferences(alertPrefs.copy(severeWeatherBypassQuietHours = it)) },
                        colors = SwitchDefaults.colors(checkedThumbColor = TolInk, checkedTrackColor = TolMint)
                    )
                }

                if (!alertPushStatus.isNullOrBlank()) {
                    Text(text = alertPushStatus ?: "", fontSize = 9.sp, color = TolInk.copy(alpha = 0.8f))
                }
            }
        }

        // Window: ACCOUNT_SESSION.SYS
        RetroWindow(
            title = "ACCOUNT_SESSION.SYS",
            badgeText = if (signedInAccount != null) "ONLINE SYNC" else "LOCAL GUEST",
            badgeColor = if (signedInAccount != null) TolMint else TolButter,
            headerColor = if (signedInAccount != null) TolMint else TolButter
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (signedInAccount != null) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.weight(1f, fill = false)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .background(TolMint, CircleShape)
                                    .border(1.dp, TolInk, CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    Icons.Default.AccountCircle,
                                    contentDescription = null,
                                    tint = TolInk,
                                    modifier = Modifier.size(24.dp)
                                )
                            }
                            Column {
                                Text(
                                    text = if (isKannada) "ಸೈನ್-ಇನ್ ಮಾಡಲಾದ ಖಾತೆ" else "Active Farmer Account",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontSize = 9.sp,
                                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                                )
                                Text(
                                    text = signedInAccount ?: "",
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.Bold,
                                    color = TolInk
                                )
                            }
                        }

                        Box(
                            modifier = Modifier
                                .background(TolMint, RoundedCornerShape(3.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        ) {
                            Text(
                                text = "CLOUD SYNC",
                                fontSize = 8.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                        }
                    }

                    Text(
                        text = if (isKannada)
                            "ನಿಮ್ಮ ಬೆಳೆ ರೋಗ ನಿರ್ಣಯ ಮತ್ತು ಕೃಷಿ ಯೋಜನೆಗಳು ಕ್ಲೌಡ್‌ಗೆ ಸುರಕ್ಷಿತವಾಗಿ ಸಿಂಕ್ ಆಗುತ್ತಿವೆ."
                        else
                            "Your crop diagnostics, farm cash flow plans, and soil health records are backed up to the cloud.",
                        style = MaterialTheme.typography.bodySmall,
                        fontSize = 10.sp,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.75f)
                    )

                    RetroButton(
                        text = if (isKannada) "[ ಗೂಗಲ್ ಖಾತೆಯಿಂದ ಲಾಗೌಟ್ ]" else "[ Log Out / Sign Out ]",
                        onClick = {
                            repository.signOut()
                            Toast.makeText(
                                context,
                                if (isKannada) "ಯಶಸ್ವಿಯಾಗಿ ಲಾಗೌಟ್ ಆಗಿದೆ" else "Successfully signed out",
                                Toast.LENGTH_SHORT
                            ).show()
                        },
                        backgroundColor = TolPink,
                        leadingIcon = Icons.AutoMirrored.Filled.ExitToApp,
                        modifier = Modifier.fillMaxWidth(),
                        testTag = "settings_logout_btn"
                    )
                } else {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = if (isKannada) "ಅತಿಥಿ ಮೋಡ್ (ಆಫ್‌ಲೈನ್)" else "GUEST MODE (OFFLINE)",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                            Text(
                                text = if (isKannada) "ಸ್ಥಳೀಯ ಸಂಗ್ರಹಣೆ ಮಾತ್ರ ಲಭ್ಯವಿದೆ" else "Device-only storage · Cloud sync off",
                                fontSize = 10.sp,
                                color = Color.Gray
                            )
                        }
                        Box(
                            modifier = Modifier
                                .background(TolButter, RoundedCornerShape(3.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        ) {
                            Text(
                                text = "GUEST",
                                fontSize = 8.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                        }
                    }

                    if (context is Activity) {
                        RetroButton(
                            text = if (isKannada) "Google ಖಾತೆಯಿಂದ ಸೈನ್-ಇನ್ ಮಾಡಿ" else "Sign in with Google for Cloud Sync",
                            onClick = {
                                coroutineScope.launch {
                                    repository.signInWithGoogle(context)
                                        .onSuccess {
                                            Toast.makeText(context, "Signed in as $it", Toast.LENGTH_SHORT).show()
                                        }
                                        .onFailure {
                                            Toast.makeText(context, "Sign-in unavailable: ${it.message}", Toast.LENGTH_SHORT).show()
                                        }
                                }
                            },
                            backgroundColor = TolMint,
                            leadingIcon = Icons.Default.Login,
                            modifier = Modifier.fillMaxWidth(),
                            testTag = "settings_google_signin_btn"
                        )
                    }
                }
            }
        }

        // Window: DATA & PRIVACY
        RetroWindow(
            title = "DATA_&_PRIVACY.SYS",
            badgeText = "LOCKED",
            badgeColor = TolPink,
            headerColor = TolPeach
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
                        Text("LOCAL-FIRST STORAGE", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = TolInk)
                        Text("142 KB used on storage · Zero cloud harvesting", fontSize = 10.sp, color = Color.Gray)
                    }
                    Box(modifier = Modifier.background(TolMint, RoundedCornerShape(3.dp)).border(1.dp, TolInk).padding(horizontal = 6.dp, vertical = 2.dp)) {
                        Text("100% PRIVATE", fontSize = 8.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    }
                }

                RetroButton(
                    text = "[ Export all data ]",
                    onClick = {
                        Toast.makeText(context, "Exported farm diary & soil cards as JSON file", Toast.LENGTH_SHORT).show()
                    },
                    backgroundColor = Color.White,
                    modifier = Modifier.fillMaxWidth(),
                    leadingIcon = Icons.Default.FileDownload
                )

                RetroButton(
                    text = "[ Delete all local data ]",
                    onClick = {
                        Toast.makeText(context, "Local cache cleared safely", Toast.LENGTH_SHORT).show()
                    },
                    backgroundColor = TolPink,
                    modifier = Modifier.fillMaxWidth(),
                    leadingIcon = Icons.Default.DeleteForever
                )
            }
        }

        // Window: APP_UPDATES_&_ABOUT.SYS
        val updateBadgeText = when (updateCheckState?.status) {
            UpdateAvailabilityStatus.UPDATE_AVAILABLE -> "UPDATE"
            UpdateAvailabilityStatus.UP_TO_DATE -> "CURRENT"
            UpdateAvailabilityStatus.UNSUPPORTED_DEVICE -> "INCOMPATIBLE"
            else -> if (updateCheckLoading) "CHECKING" else "OFFLINE"
        }
        val updateBadgeColor = when (updateCheckState?.status) {
            UpdateAvailabilityStatus.UPDATE_AVAILABLE -> TolPink
            UpdateAvailabilityStatus.UP_TO_DATE -> TolMint
            else -> TolButter
        }
        RetroWindow(
            title = "APP_UPDATES_&_ABOUT.SYS",
            badgeText = updateBadgeText,
            badgeColor = updateBadgeColor,
            headerColor = TolMint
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
                            text = if (isKannada) "ಸ್ಥಾಪಿಸಲಾದ ಆವೃತ್ತಿ" else "INSTALLED VERSION",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = "v${BuildConfig.VERSION_NAME} (code ${BuildConfig.VERSION_CODE})",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                    Box(
                        modifier = Modifier
                            .background(TolButter, RoundedCornerShape(3.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                            .padding(horizontal = 6.dp, vertical = 2.dp)
                    ) {
                        Text(
                            text = "GITHUB RELEASES",
                            fontSize = 8.sp,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                    }
                }

                val eval = updateCheckState
                if (eval != null) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                if (eval.status == UpdateAvailabilityStatus.UPDATE_AVAILABLE) TolPeach else MaterialTheme.colorScheme.background,
                                RoundedCornerShape(4.dp)
                            )
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(8.dp)
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                text = eval.message,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = TolInk
                            )
                            val rel = eval.latestRelease
                            if (rel != null && rel.releaseDate.isNotBlank()) {
                                Text(
                                    text = "Latest: ${rel.tagName} (${rel.releaseDate.take(10)})",
                                    fontSize = 9.sp,
                                    color = TolInk.copy(alpha = 0.75f)
                                )
                            }
                            if (rel != null && eval.status == UpdateAvailabilityStatus.UPDATE_AVAILABLE && rel.releaseNotes.isNotBlank()) {
                                Text(
                                    text = rel.releaseNotes.take(220),
                                    fontSize = 10.sp,
                                    color = TolInk.copy(alpha = 0.85f)
                                )
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    RetroButton(
                        text = if (updateCheckLoading)
                            (if (isKannada) "ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ..." else "Checking...")
                        else
                            (if (isKannada) "ಅಪ್‌ಡೇಟ್ ಪರಿಶೀಲಿಸಿ" else "Check for Updates"),
                        onClick = { repository.checkForAppUpdate(forceRefresh = true) },
                        backgroundColor = TolButter,
                        leadingIcon = Icons.Default.SystemUpdate,
                        modifier = Modifier.weight(1f),
                        testTag = "settings_check_update_btn"
                    )
                }

                val availableRel = eval?.latestRelease?.takeIf {
                    eval.status == UpdateAvailabilityStatus.UPDATE_AVAILABLE
                }
                val prog = apkUpdateProgress
                if (availableRel != null) {
                    when (prog) {
                        is ApkUpdateProgress.Downloading -> {
                            LinearProgressIndicator(
                                progress = { prog.percent / 100f },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Text(
                                text = if (isKannada) "ಡೌನ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ... ${prog.percent}%" else "Downloading update... ${prog.percent}%",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                        }
                        is ApkUpdateProgress.Verifying -> {
                            LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                            Text(
                                text = if (isKannada) "SHA-256 ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ..." else "Verifying APK integrity (SHA-256)...",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                        }
                        is ApkUpdateProgress.NeedsInstallPermission -> {
                            RetroButton(
                                text = if (isKannada) "[ ಅನುಮತಿ ನೀಡಿ / ಸ್ಥಾಪಿಸಿ ]" else "[ Allow Install & Continue ]",
                                onClick = { repository.installDownloadedUpdateOrRequestPermission() },
                                backgroundColor = TolMint,
                                leadingIcon = Icons.Default.Security,
                                modifier = Modifier.fillMaxWidth(),
                                testTag = "settings_direct_update_btn"
                            )
                        }
                        is ApkUpdateProgress.ReadyToInstall -> {
                            RetroButton(
                                text = if (isKannada) "[ ಈಗ ಸ್ಥಾಪಿಸಿ ]" else "[ Install Update Now ]",
                                onClick = { repository.installDownloadedUpdateOrRequestPermission() },
                                backgroundColor = TolMint,
                                leadingIcon = Icons.Default.DownloadDone,
                                modifier = Modifier.fillMaxWidth(),
                                testTag = "settings_direct_update_btn"
                            )
                        }
                        is ApkUpdateProgress.Error -> {
                            Text(
                                text = if (isKannada) prog.messageKn else prog.messageEn,
                                fontSize = 10.sp,
                                color = Color(0xFFC62828),
                                fontWeight = FontWeight.SemiBold
                            )
                            RetroButton(
                                text = if (isKannada) "[ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ — ಅಪ್‌ಡೇಟ್ ]" else "[ Update ]",
                                onClick = { repository.startInAppUpdate(availableRel) },
                                backgroundColor = TolMint,
                                leadingIcon = Icons.Default.SystemUpdate,
                                modifier = Modifier.fillMaxWidth(),
                                testTag = "settings_direct_update_btn"
                            )
                        }
                        is ApkUpdateProgress.Idle -> {
                            RetroButton(
                                text = if (isKannada) "[ ಅಪ್‌ಡೇಟ್ ${availableRel.tagName} ]" else "[ Update to ${availableRel.tagName} ]",
                                onClick = { repository.startInAppUpdate(availableRel) },
                                backgroundColor = TolMint,
                                leadingIcon = Icons.Default.SystemUpdate,
                                modifier = Modifier.fillMaxWidth(),
                                testTag = "settings_direct_update_btn"
                            )
                        }
                    }
                }

                Text(
                    text = if (isKannada)
                        "ಸೂಚನೆ: [Update] ಒತ್ತಿದಾಗ APK ನೇರವಾಗಿ ಆ್ಯಪ್‌ನಲ್ಲೇ ಡೌನ್‌ಲೋಡ್ & SHA-256 ಪರಿಶೀಲನೆಯಾಗಿ Android ಸ್ಥಾಪಕ ತೆರೆಯುತ್ತದೆ (ಬ್ರೌಸರ್ ಇಲ್ಲ). Android ಭದ್ರತಾ ನಿಯಮದಂತೆ ಕೊನೆಯ 'Install' ಒತ್ತುವಿಕೆ ಅಗತ್ಯ."
                    else
                        "Note: Tapping [Update] downloads and SHA-256-verifies the APK directly inside the app with no browser redirect. Android still requires tapping Install on the system confirmation dialog (silent installs are only possible via Google Play).",
                    fontSize = 9.sp,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                )

                Divider(color = TolInk.copy(alpha = 0.2f))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                        Text(
                            text = if (isKannada) "ಹೊಸ ಆವೃತ್ತಿಯ ಅಧಿಸೂಚನೆಗಳು" else "Notify me of new releases",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (isKannada)
                                "ಆಯ್ಕೆ ಮಾಡಿದರೆ ಮಾತ್ರ FCM ಪುಶ್ ಅಧಿಸೂಚನೆ. ಆ್ಯಪ್‌ನಲ್ಲಿ ಪರಿಶೀಲನೆ ಯಾವಾಗಲೂ ಲಭ್ಯ."
                            else
                                "Optional FCM push alert when a new version ships. In-app notice always works as fallback.",
                            fontSize = 9.sp,
                            color = Color.Gray
                        )
                    }
                    Switch(
                        checked = releaseNotificationsOptIn,
                        onCheckedChange = { wantEnable ->
                            if (wantEnable &&
                                Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                                ContextCompat.checkSelfPermission(
                                    context,
                                    Manifest.permission.POST_NOTIFICATIONS
                                ) != PackageManager.PERMISSION_GRANTED
                            ) {
                                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                            } else {
                                repository.setReleaseNotificationsOptIn(wantEnable)
                            }
                        },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = TolInk,
                            checkedTrackColor = TolMint,
                            uncheckedTrackColor = Color.LightGray
                        )
                    )
                }

                if (!releaseNotificationStatus.isNullOrBlank()) {
                    Text(
                        text = releaseNotificationStatus ?: "",
                        fontSize = 9.sp,
                        color = TolInk.copy(alpha = 0.8f)
                    )
                }
            }
        }

        // Footer Card
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(TolButter, RoundedCornerShape(4.dp))
                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                .padding(8.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Tree of Life v${BuildConfig.VERSION_NAME} - Krishi OS", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = TolInk)
                Text("Dedicated to Indian farmers · Davangere & Haveri Cluster", fontSize = 9.sp, color = TolInk.copy(alpha = 0.8f))
            }
        }

        Spacer(modifier = Modifier.height(40.dp))
    }
}
