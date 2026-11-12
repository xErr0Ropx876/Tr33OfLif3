package com.example.ui.screens

import android.speech.tts.TextToSpeech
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
import com.example.data.FarmRepository
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*
import java.util.Locale

@Composable
fun DiagnosisResultScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    var showExpertConsent by remember { mutableStateOf(false) }

    // TTS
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

    fun playAudioGuide() {
        val message = if (isKannada) {
            "ನಿಮ್ಮ ಭತ್ತದ ಪೈರಿನಲ್ಲಿ ಬೆಂಕಿ ರೋಗ ದೃಢಪಟ್ಟಿದೆ. ತಕ್ಷಣ ಟ್ರೈಸೈಕ್ಲಾಜೋಲ್ 75 ಡಬ್ಲ್ಯೂಪಿ ಸಿಂಪಡಿಸಿ. ಇದರಿಂದ 11,600 ರೂಪಾಯಿ ಬೆಳೆ ನಷ್ಟ ತಪ್ಪಿಸಬಹುದು."
        } else {
            "Rice blast detected on your paddy crop with 94 percent confidence. Apply Tricyclazole 75 WP at 600 rupees per acre to protect 11,600 rupees worth of harvest."
        }
        tts?.speak(message, TextToSpeech.QUEUE_FLUSH, null, "diagnosis_voice")
        Toast.makeText(context, if (isKannada) "ಧ್ವನಿ ಮಾರ್ಗದರ್ಶಿ ಪ್ಲೇ ಆಗುತ್ತಿದೆ..." else "Playing audio guide...", Toast.LENGTH_SHORT).show()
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
        // Top App Bar
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk),
            color = TolButter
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
                            .background(Color.White, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable { onBack() },
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TolInk, modifier = Modifier.size(18.dp))
                    }
                    Column {
                        Text(
                            text = "DIAGNOSIS #R-409",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = if (isKannada) "ಎಲೆ ರೋಗ ಫಲಿತಾಂಶ" else "Specimen Analysis Result",
                            style = MaterialTheme.typography.labelSmall,
                            color = TolInk.copy(alpha = 0.8f)
                        )
                    }
                }

                Box(
                    modifier = Modifier
                        .background(Color.White, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .clickable { repository.toggleLanguage() }
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Text(
                        text = if (isKannada) "ಕನ್ನಡ" else "EN",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = TolInk
                    )
                }
            }
        }

        // Confidence Banner
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                .shadow(2.dp, RoundedCornerShape(6.dp), spotColor = TolInk),
            color = TolMint
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .background(Color.White, CircleShape)
                            .border(1.dp, TolInk, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Verified, contentDescription = null, tint = Color(0xFF2E7D32))
                    }
                    Column {
                        Text(
                            text = "94% CONFIDENCE · HIGH",
                            style = MaterialTheme.typography.titleSmall,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = "HAVERI CLUSTER · LOCALIZED MODEL",
                            style = MaterialTheme.typography.labelSmall,
                            fontSize = 11.sp,
                            color = TolInk.copy(alpha = 0.85f)
                        )
                    }
                }

                // Audio listen button
                Box(
                    modifier = Modifier
                        .background(TolButter, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .clickable { playAudioGuide() }
                        .padding(horizontal = 10.dp, vertical = 6.dp)
                        .testTag("diagnosis_audio_guide_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(Icons.Default.VolumeUp, contentDescription = "Audio", tint = TolInk, modifier = Modifier.size(18.dp))
                        Text(if (isKannada) "ಧ್ವನಿ ಕೇಳಿ" else "Listen", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    }
                }
            }
        }

        // Diagnosis Core Details Card
        RetroWindow(
            title = "PATHOGEN_REPORT.DAT",
            badgeText = "MODERATE SEVERITY",
            badgeColor = TolOrange,
            headerColor = TolPeach
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = if (isKannada) "ಭತ್ತದ ಬೆಂಕಿ ರೋಗ (Rice Blast)" else "Rice Blast (Magnaporthe oryzae)",
                    style = MaterialTheme.typography.titleLarge,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = if (isKannada) "ಬೆಳೆ: ಭತ್ತ · ತಳಿ: BPT-5204 (ಸಾಂಬಾ ಮಸೂರಿ)" else "Crop: Paddy (Rice) · Variety: BPT-5204 (Samba Mahsuri)",
                    style = MaterialTheme.typography.bodyMedium,
                    fontSize = 14.sp,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.8f)
                )

                // 3-step severity rating pills
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .background(Color.White, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk.copy(alpha = 0.3f), RoundedCornerShape(4.dp))
                            .padding(vertical = 6.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("1. LOW", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .background(TolOrange, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(vertical = 6.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("2. MODERATE [ACTIVE]", fontSize = 11.sp, fontWeight = FontWeight.Black, color = TolInk)
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .background(Color.White, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk.copy(alpha = 0.3f), RoundedCornerShape(4.dp))
                            .padding(vertical = 6.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("3. SEVERE", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    }
                }

                // Dual-Path Agreement Box
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(TolCream, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .padding(10.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "DUAL-PATH AGREEMENT VERIFIED:",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = TolInk,
                            fontSize = 11.sp
                        )
                        Text(
                            text = "• Visual: Eye-shaped spindle lesions with gray center (96%)\n• Variety: BPT-5204 vulnerable to Haveri blast race IB-45 (92%)",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            color = TolInk
                        )
                    }
                }
            }
        }

        // Recommended Treatment (Rx) Card
        RetroWindow(
            title = "PRESCRIPTION_RX.EXE",
            badgeText = "ACTION REQUIRED",
            badgeColor = TolPink,
            headerColor = TolMint
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .background(TolButter, CircleShape)
                            .border(1.dp, TolInk, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Medication, contentDescription = null, tint = TolInk)
                    }
                    Column {
                        Text(
                            text = if (isKannada) "ಶಿಫಾರಸು ಮಾಡಿದ ಔಷಧಿ" else "Chemical Treatment (Primary)",
                            style = MaterialTheme.typography.labelMedium,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "Tricyclazole 75 WP (Beam / Baan)",
                            style = MaterialTheme.typography.titleMedium,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF1B5E20)
                        )
                    }
                }

                Text(
                    text = if (isKannada)
                        "ಪ್ರಮಾಣ: 120 ಗ್ರಾಂ ಪ್ರತಿ ಎಕರೆಗೆ (0.6 ಗ್ರಾಂ ಪ್ರತಿ ಲೀಟರ್ ನೀರಿಗೆ). ಸಂಜೆ 4 ರಿಂದ 6 ರ ನಡುವೆ ಸಿಂಪಡಿಸಿ."
                    else
                        "Dosage: 120g / acre (0.6g / L water). Spray during late afternoon (4 to 6 PM) before upcoming rain.",
                    style = MaterialTheme.typography.bodyMedium,
                    fontSize = 13.sp,
                    lineHeight = 18.sp,
                    color = MaterialTheme.colorScheme.onSurface
                )

                // Organic alternative
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(TolLavender, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .padding(10.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = if (isKannada) "ಸಾವಯವ ಪರ್ಯಾಯ:" else "Organic Alternative:",
                            style = MaterialTheme.typography.labelSmall,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = "Pseudomonas fluorescens 2.5 kg/acre mixed with 100 kg compost/FYM.",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            color = TolInk
                        )
                    }
                }
            }
        }

        // Economic Impact Calculator Card
        RetroWindow(
            title = "ECONOMIC_IMPACT.SYS",
            badgeText = "₹11,600 SAVED",
            badgeColor = TolMint,
            headerColor = TolButter
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = if (isKannada) "ಔಷಧ ಸಿಂಪಡಿಸದಿದ್ದರೆ ನಷ್ಟ" else "Cost of inaction (Yield loss)",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.75f)
                        )
                        Text(
                            text = "-₹14,200",
                            style = MaterialTheme.typography.titleMedium,
                            fontSize = 19.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFFC62828)
                        )
                    }

                    Column(
                        horizontalAlignment = Alignment.End,
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            text = if (isKannada) "ಔಷಧ ವೆಚ್ಚ" else "Treatment cost",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.75f)
                        )
                        Text(
                            text = "₹600 / acre",
                            style = MaterialTheme.typography.titleMedium,
                            fontSize = 19.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }

                HorizontalDivider(color = TolInk.copy(alpha = 0.2f))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (isKannada) "ನಿವ್ವಳ ಉಳಿತಾಯ ಆದಾಯ:" else "Net Protected Farm Revenue:",
                        style = MaterialTheme.typography.bodyLarge,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = "+₹11,600",
                        style = MaterialTheme.typography.titleLarge,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Black,
                        color = Color(0xFF2E7D32)
                    )
                }
            }
        }

        // Primary Action CTAs
        RetroButton(
            text = if (isKannada) "ತಜ್ಞರಿಗೆ ಕಳುಹಿಸಿ (Ask Krishi Expert) →" else "Send to Krishi Expert →",
            onClick = { showExpertConsent = true },
            backgroundColor = TolCoral,
            modifier = Modifier.fillMaxWidth().testTag("send_to_expert_btn"),
            leadingIcon = Icons.Default.Send
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            RetroButton(
                text = if (isKannada) "ಯೋಜನೆಗೆ ಸೇರಿಸಿ" else "Add to Plan",
                onClick = {
                    Toast.makeText(context, "Added spray schedule to Farm Plan", Toast.LENGTH_SHORT).show()
                    onNavigate("plan")
                },
                backgroundColor = TolMint,
                modifier = Modifier.weight(1f),
                leadingIcon = Icons.Default.CalendarMonth
            )

            RetroButton(
                text = if (isKannada) "ಮುಖಪುಟಕ್ಕೆ ಮರಳಿ" else "Home",
                onClick = { onNavigate("home") },
                backgroundColor = TolCream,
                modifier = Modifier.weight(1f),
                leadingIcon = Icons.Default.Home
            )
        }

        Spacer(modifier = Modifier.height(50.dp))
    }

    // Expert Consent Bottom Sheet Dialog (Matching Image 29 / 30)
    if (showExpertConsent) {
        ExpertConsentDialog(
            isKannada = isKannada,
            onDismiss = { showExpertConsent = false },
            onConfirm = {
                showExpertConsent = false
                Toast.makeText(
                    context,
                    if (isKannada) "ಪ್ರಕರಣವನ್ನು ಡಾ. ಮೀನಾ (ಹಾವೇರಿ ಕೃಷಿ ವಿಜ್ಞಾನಿ) ರವರಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ!"
                    else "Specimen dispatched securely to Dr. Meena (Haveri KVK Pathologist)!",
                    Toast.LENGTH_LONG
                ).show()
                onNavigate("expert")
            }
        )
    }
}
