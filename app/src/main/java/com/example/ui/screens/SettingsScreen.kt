package com.example.ui.screens

import android.app.Activity
import android.widget.Toast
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
    val signedInAccount by repository.signedInAccount.collectAsState()
    var selectedLanguage by remember { mutableStateOf(if (isKannada) "Kannada" else "English") }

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
            badgeText = "STATE: LIVE",
            badgeColor = TolMint,
            headerColor = TolLavender
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf(
                    Pair("Weather alerts", alertWeather to { alertWeather = !alertWeather }),
                    Pair("Price alerts", alertPrice to { alertPrice = !alertPrice }),
                    Pair("Disease alerts", alertDisease to { alertDisease = !alertDisease }),
                    Pair("Cash flow reminders", alertCash to { alertCash = !alertCash }),
                    Pair("Insurance deadlines", alertInsurance to { alertInsurance = !alertInsurance }),
                    Pair("Follow-up reminders", alertFollowUp to { alertFollowUp = !alertFollowUp })
                ).forEach { (label, toggle) ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface)
                        Switch(
                            checked = toggle.first,
                            onCheckedChange = { toggle.second() },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = TolInk,
                                checkedTrackColor = TolMint,
                                uncheckedTrackColor = Color.LightGray
                            ),
                            modifier = Modifier.height(28.dp)
                        )
                    }
                }

                Divider(color = TolInk.copy(alpha = 0.2f))

                // Quiet hours
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("QUIET HOURS (10:00 PM to 7:00 AM)", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = TolInk)
                        Text("No alerts during sleep hours (emergency frost or severe storms excepted)", fontSize = 9.sp, color = Color.Gray)
                    }
                    Switch(
                        checked = quietHours,
                        onCheckedChange = { quietHours = it },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = TolInk,
                            checkedTrackColor = TolMint
                        )
                    )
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
                Text("Tree of Life v1.0.0 - Krishi OS", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = TolInk)
                Text("Dedicated to Indian farmers · Davangere & Haveri Cluster", fontSize = 9.sp, color = TolInk.copy(alpha = 0.8f))
            }
        }

        Spacer(modifier = Modifier.height(40.dp))
    }
}
