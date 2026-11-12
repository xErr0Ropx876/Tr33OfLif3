package com.example.ui.screens

import android.speech.tts.TextToSpeech
import android.widget.Toast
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
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.AlertCategory
import com.example.data.FarmRepository
import com.example.ui.components.RetroButton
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
    var selectedCategory by remember { mutableStateOf(AlertCategory.ALL) }
    var isSmsSyncEnabled by remember { mutableStateOf(true) }

    // TTS for reading alerts
    var tts by remember { mutableStateOf<TextToSpeech?>(null) }
    DisposableEffect(context) {
        var speech: TextToSpeech? = null
        speech = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                speech?.language = Locale("kn", "IN")
            }
        }
        tts = speech
        onDispose {
            speech?.stop()
            speech?.shutdown()
        }
    }

    fun playAlertsAudio() {
        val msg = if (isKannada) {
            "ಗಮನಿಸಿ: ಹಾವೇರಿ ಜಿಲ್ಲೆಯಲ್ಲಿ ಮುಂದಿನ 3 ದಿನ ಭಾರಿ ಮಳೆ ಎಚ್ಚರಿಕೆ. ಕೀಟನಾಶಕ ಸಿಂಪಡಿಸಬೇಡಿ. ಹಾವೇರಿ ಎಪಿಎಂಸಿಯಲ್ಲಿ ಭತ್ತದ ದರ 40 ರೂಪಾಯಿ ಏರಿಕೆಯಾಗಿದೆ."
        } else {
            "Attention farmer: Heavy rain warning in Haveri for the next 3 days. Postpone spraying. Paddy price is up 40 rupees at Haveri APMC."
        }
        tts?.speak(msg, TextToSpeech.QUEUE_FLUSH, null, "alerts_voice")
        Toast.makeText(context, if (isKannada) "ಎಚ್ಚರಿಕೆ ಸಂದೇಶ ಪ್ಲೇ ಆಗುತ್ತಿದೆ..." else "Playing audio summary...", Toast.LENGTH_SHORT).show()
    }

    val unreadCount = alerts.count { it.isUnread }
    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(scrollState)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Top Window Header (FEED // NODE_HAVERI_04)
        RetroWindow(
            title = "FEED // NODE_HAVERI_04",
            badgeText = "LIVE ◆",
            badgeColor = TolPeach,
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
                            text = "Farm Alerts",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (isKannada) "ಎಚ್ಚರಿಕೆಗಳು · Realtime Krishi Pulse" else "Realtime Krishi Pulse",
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
                            .background(Color.White, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable { playAlertsAudio() }
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                            .testTag("alerts_audio_btn")
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(Icons.Default.VolumeUp, contentDescription = null, tint = TolInk, modifier = Modifier.size(16.dp))
                            Text(if (isKannada) "ಧ್ವನಿ ಕೇಳಿ (Listen)" else "Listen Audio", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TolInk)
                        }
                    }

                    Text(
                        text = "MARK ALL READ",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = TolInk,
                        modifier = Modifier
                            .clickable {
                                repository.markAllAlertsRead()
                                Toast.makeText(context, "All alerts marked as read", Toast.LENGTH_SHORT).show()
                            }
                            .testTag("mark_all_read_btn")
                    )
                }
            }
        }

        // Live Advisory Yellow Box
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
            color = TolButter
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Box(
                        modifier = Modifier
                            .size(28.dp)
                            .background(Color.White, RoundedCornerShape(3.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(3.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Campaign, contentDescription = null, tint = TolInk, modifier = Modifier.size(16.dp))
                    }
                    Column {
                        Text("ADVISORY ● LIVE", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, fontSize = 9.sp, color = Color(0xFFC62828))
                        Text(
                            text = if (isKannada) "ಹಾವೇರಿ APMC ಇಂದು ಸಂಜೆ 4 ರವರೆಗೆ ತೆರೆದಿರುತ್ತದೆ" else "Haveri APMC open till 4 PM today",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                    }
                }

                Box(
                    modifier = Modifier
                        .background(Color.White, RoundedCornerShape(3.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                        .clickable { playAlertsAudio() }
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Icon(Icons.Default.VolumeUp, contentDescription = null, tint = TolInk, modifier = Modifier.size(14.dp))
                }
            }
        }

        // Horizontal Category Filter Pills
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            listOf(
                Pair(AlertCategory.ALL, "ALL (6)"),
                Pair(AlertCategory.WEATHER, "WEATHER"),
                Pair(AlertCategory.PRICE, "PRICE"),
                Pair(AlertCategory.DISEASE, "DISEASE"),
                Pair(AlertCategory.CASH, "CASH FLOW"),
                Pair(AlertCategory.INSURANCE, "INSURANCE"),
                Pair(AlertCategory.FOLLOW_UP, "FOLLOW-UP")
            ).forEach { (cat, label) ->
                val isSelected = selectedCategory == cat
                Box(
                    modifier = Modifier
                        .background(
                            if (isSelected) TolMint else MaterialTheme.colorScheme.surface,
                            RoundedCornerShape(4.dp)
                        )
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .shadow(if (isSelected) 2.dp else 1.dp, RoundedCornerShape(4.dp), spotColor = TolInk)
                        .clickable { selectedCategory = cat }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                        color = TolInk,
                        fontSize = 11.sp
                    )
                }
            }
        }

        // Alert Cards List
        val filteredAlerts = if (selectedCategory == AlertCategory.ALL) alerts else alerts.filter { it.category == selectedCategory }

        filteredAlerts.forEach { alert ->
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                    .shadow(2.dp, RoundedCornerShape(6.dp), spotColor = TolInk),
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
                                            AlertCategory.INSURANCE -> TolButter
                                            AlertCategory.FOLLOW_UP -> TolCream
                                            else -> TolButter
                                        },
                                        RoundedCornerShape(3.dp)
                                    )
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 7.dp, vertical = 3.dp)
                            ) {
                                Text(alert.category.name, fontSize = 11.sp, fontWeight = FontWeight.Black, color = TolInk)
                            }

                            Text(
                                text = alert.timestamp,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
                                fontSize = 12.sp
                            )
                        }

                        if (alert.isUnread) {
                            Box(
                                modifier = Modifier
                                    .size(10.dp)
                                    .background(Color(0xFFE53935), CircleShape)
                            )
                        } else {
                            Text("READ", style = MaterialTheme.typography.labelSmall, fontSize = 11.sp, color = Color.Gray)
                        }
                    }

                    Text(
                        text = if (isKannada) alert.titleKn else alert.titleEn,
                        style = MaterialTheme.typography.titleMedium,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )

                    Text(
                        text = if (isKannada) alert.descriptionKn else alert.descriptionEn,
                        style = MaterialTheme.typography.bodyMedium,
                        fontSize = 13.sp,
                        lineHeight = 18.sp,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.85f)
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (isKannada) alert.actionTextKn else alert.titleEn.take(20),
                            style = MaterialTheme.typography.labelMedium,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                        )

                        Box(
                            modifier = Modifier
                                .background(TolButter, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .clickable {
                                    when (alert.category) {
                                        AlertCategory.WEATHER -> Toast.makeText(context, "Opening Haveri IMD Weather Radar", Toast.LENGTH_SHORT).show()
                                        AlertCategory.PRICE -> onNavigate("market")
                                        AlertCategory.DISEASE -> onNavigate("diagnosis_result")
                                        AlertCategory.CASH -> onNavigate("plan")
                                        AlertCategory.INSURANCE -> Toast.makeText(context, "Downloaded PMFBY Enrollment Form", Toast.LENGTH_SHORT).show()
                                        AlertCategory.FOLLOW_UP -> onNavigate("scan")
                                        else -> onNavigate("home")
                                    }
                                }
                                .padding(horizontal = 10.dp, vertical = 6.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    text = if (isKannada) alert.actionTextKn else alert.actionTextEn,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = TolInk
                                )
                                Icon(Icons.Default.ArrowForward, contentDescription = null, tint = TolInk, modifier = Modifier.size(14.dp))
                            }
                        }
                    }
                }
            }
        }

        // SMS & WhatsApp Sync Toggle
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(6.dp)),
            color = Color.White
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .background(TolMint, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Forum, contentDescription = null, tint = TolInk, modifier = Modifier.size(18.dp))
                    }
                    Column {
                        Text("SMS & WHATSAPP SYNC", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = TolInk)
                        Text("Haveri KVK Krishi Broadcast Hub", style = MaterialTheme.typography.labelSmall, fontSize = 10.sp, color = Color.Gray)
                    }
                }

                Switch(
                    checked = isSmsSyncEnabled,
                    onCheckedChange = { isSmsSyncEnabled = it },
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = TolInk,
                        checkedTrackColor = TolMint,
                        uncheckedTrackColor = Color.LightGray
                    )
                )
            }
        }

        Spacer(modifier = Modifier.height(50.dp))
    }
}
