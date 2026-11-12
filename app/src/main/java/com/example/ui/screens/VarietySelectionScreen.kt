package com.example.ui.screens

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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.example.data.FarmRepository
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*

@Composable
fun VarietySelectionScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    var searchQuery by remember { mutableStateOf("") }
    var selectedVariety by remember { mutableStateOf("BPT-5204 (Samba Mahsuri)") }

    val varieties = listOf(
        Pair("BPT-5204 (Samba Mahsuri)", "High adoption in Haveri, Davangere, Shimoga · POPULAR"),
        Pair("BPT 5204 (Sona Masuri)", "Kurnool, Bellary, Raichur canal belt · FINE GRAIN"),
        Pair("MTU 1010 (Cottondora Sannalu)", "Short duration, high tillering variety"),
        Pair("Jaya", "Semi-dwarf coarse grain staple · HEAVY YIELD"),
        Pair("Swarna (MTU 7029)", "Water-logging resilient late cultivar")
    )

    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(scrollState)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Top Navigation Header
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
                            text = if (isKannada) "ತಳಿ ಗುರುತಿಸುವಿಕೆ" else "Tree of Life",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = if (isKannada) "ಬೆಳೆ ತಳಿ ಆಯ್ಕೆ" else "Variety Selection",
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

        // Stepper Progress Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "STEP 2 OF 4: VARIETY SELECTION",
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            Box(
                modifier = Modifier
                    .background(TolPink, RoundedCornerShape(3.dp))
                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                    .padding(horizontal = 6.dp, vertical = 2.dp)
            ) {
                Text(
                    text = "DIAGNOSIS ACCURACY",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = TolInk,
                    fontSize = 9.sp
                )
            }
        }

        // Stepper Pills Row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .background(TolMint, RoundedCornerShape(4.dp))
                    .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                    .padding(vertical = 4.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("1. Photo [DONE]", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, fontSize = 10.sp, color = TolInk)
            }
            Box(
                modifier = Modifier
                    .weight(1f)
                    .background(TolPink, RoundedCornerShape(4.dp))
                    .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                    .padding(vertical = 4.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("• 2. Variety", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, fontSize = 10.sp, color = TolInk)
            }
            Box(
                modifier = Modifier
                    .weight(1f)
                    .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(4.dp))
                    .border(1.dp, TolInk.copy(alpha = 0.4f), RoundedCornerShape(4.dp))
                    .padding(vertical = 4.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("3. Symptoms", style = MaterialTheme.typography.labelSmall, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.5f))
            }
            Box(
                modifier = Modifier
                    .weight(1f)
                    .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(4.dp))
                    .border(1.dp, TolInk.copy(alpha = 0.4f), RoundedCornerShape(4.dp))
                    .padding(vertical = 4.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("4. Remedy", style = MaterialTheme.typography.labelSmall, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.5f))
            }
        }

        // Title and Advisory Note
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = if (isKannada) "ಬೆಳೆ ತಳಿ ಆಯ್ಕೆ" else "Identify variety",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            Box(
                modifier = Modifier
                    .background(TolCream, RoundedCornerShape(4.dp))
                    .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                    .padding(horizontal = 6.dp, vertical = 2.dp)
            ) {
                Text("ಬೆಳೆ ತಳಿ ಆಯ್ಕೆ", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TolInk)
            }
        }

        // Yellow Advisory Banner
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(TolButter, RoundedCornerShape(6.dp))
                .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                .padding(10.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "Specific variety boosts diagnosis accuracy from 82% → 94.2%.",
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.Bold,
                    color = TolInk
                )
                Text(
                    text = "ತುರ್ತು ಸಲಹೆ: BPT-5204 ಮತ್ತು ಇತರ ತಳಿಗಳ ರೋಗಲಕ್ಷಣಗಳು ಭಿನ್ನವಾಗಿರುತ್ತವೆ.",
                    style = MaterialTheme.typography.bodySmall,
                    fontSize = 11.sp,
                    color = TolInk.copy(alpha = 0.85f)
                )
            }
        }

        // LAYER 1: Auto-Detect
        RetroWindow(
            title = "AUTO-DETECT.EXE ◆ LAYER 1",
            badgeText = "RECOMMENDED",
            badgeColor = TolPink,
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
                            text = "AI PREDICTION / ಸ್ವಯಂಚಾಲಿತ ಪತ್ತೆ",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                        )
                        Text(
                            text = "BPT-5204 (Samba Mahsuri)",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                    Box(
                        modifier = Modifier
                            .background(Color.White, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(horizontal = 6.dp, vertical = 4.dp)
                    ) {
                        Text("82% MATCH", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = TolInk)
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    AsyncImage(
                        model = "https://images.unsplash.com/photo-1530595467537-0b5996c41f2d?w=200",
                        contentDescription = "Grain Venation",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .size(54.dp)
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clip(RoundedCornerShape(4.dp))
                    )
                    Column {
                        Text(
                            text = "Detected from leaf venation & grain slender ratio.",
                            style = MaterialTheme.typography.bodySmall,
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "[LOC] Trained on Davangere & Haveri field data",
                            style = MaterialTheme.typography.labelSmall,
                            fontSize = 10.sp,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                        )
                    }
                }

                // Confidence Index Bar
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("CONFIDENCE INDEX", style = MaterialTheme.typography.labelSmall, fontSize = 9.sp)
                    Text("82.4% (HIGH)", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, fontSize = 9.sp)
                }
                LinearProgressIndicator(
                    progress = { 0.824f },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(8.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                    color = TolMint,
                    trackColor = Color.LightGray
                )

                RetroButton(
                    text = if (isKannada) "CONFIRM THIS VARIETY (ಈ ತಳಿ ದೃಢೀಕರಿಸಿ)" else "CONFIRM THIS VARIETY",
                    onClick = {
                        selectedVariety = "BPT-5204 (Samba Mahsuri)"
                        Toast.makeText(context, "Confirmed BPT-5204", Toast.LENGTH_SHORT).show()
                    },
                    backgroundColor = TolPink,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        // Layer separator
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Divider(modifier = Modifier.weight(1f), color = TolInk)
            Text(
                text = " — OR / ಅಥವಾ LAYER 2 — ",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
                modifier = Modifier.padding(horizontal = 6.dp)
            )
            Divider(modifier = Modifier.weight(1f), color = TolInk)
        }

        // LAYER 2: Seed Packet OCR
        RetroWindow(
            title = "SEED_PACKET.OCR ◆ BACKUP 1",
            badgeText = "OCR SCANNER",
            badgeColor = TolLavender,
            headerColor = TolPeach
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .background(Color.White, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.QrCodeScanner, contentDescription = null, tint = TolInk)
                    }
                    Column {
                        Text(
                            text = if (isKannada) "ಬೀಜದ ಚೀಲ ಅಥವಾ ರಶೀದಿ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ" else "Scan Seed Packet or Bill",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "Point camera at government tag or lot number",
                            style = MaterialTheme.typography.bodySmall,
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                        )
                    }
                }

                RetroButton(
                    text = "[ SCAN PACKET LABEL ]",
                    onClick = {
                        Toast.makeText(
                            context,
                            if (isKannada) "ಬೀಜದ ಚೀಲ ಗುರುತಿಸಲಾಗಿದೆ: BPT-5204" else "OCR identified: BPT-5204 Lot #44812",
                            Toast.LENGTH_SHORT
                        ).show()
                    },
                    backgroundColor = Color.White,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("OPTICAL READER: READY", style = MaterialTheme.typography.labelSmall, fontSize = 9.sp)
                    Text("STATUS: Not scanned yet", style = MaterialTheme.typography.labelSmall, fontSize = 9.sp)
                }
            }
        }

        // Layer separator
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Divider(modifier = Modifier.weight(1f), color = TolInk)
            Text(
                text = " — OR / ಅಥವಾ LAYER 3 — ",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
                modifier = Modifier.padding(horizontal = 6.dp)
            )
            Divider(modifier = Modifier.weight(1f), color = TolInk)
        }

        // LAYER 3: 50+ Variety Catalog
        RetroWindow(
            title = "VARIETY_CATALOG.DB ◆ BACKUP 2",
            badgeText = "50+ REGISTERED",
            badgeColor = TolMint,
            headerColor = TolLavender
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = if (isKannada) "ಪಟ್ಟಿಯಿಂದ ನೀವೇ ಆಯ್ಕೆ ಮಾಡಿ" else "Select manually from Karnataka registry",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )

                // Search box
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text("Search 50+ Karnataka paddy varieties...", fontSize = 11.sp) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("variety_search_input"),
                    singleLine = true,
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = TolInk) },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = TolInk,
                        unfocusedBorderColor = TolInk.copy(alpha = 0.5f)
                    )
                )

                val filteredVarieties = varieties.filter {
                    it.first.contains(searchQuery, ignoreCase = true) || it.second.contains(searchQuery, ignoreCase = true)
                }

                filteredVarieties.forEach { (name, note) ->
                    val isSelected = selectedVariety == name
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable { selectedVariety = name },
                        color = if (isSelected) TolMint else MaterialTheme.colorScheme.surface
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = name,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = note,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontSize = 10.sp,
                                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                                )
                            }
                            if (isSelected) {
                                Box(
                                    modifier = Modifier
                                        .size(20.dp)
                                        .background(TolInk, CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(14.dp))
                                }
                            }
                        }
                    }
                }
            }
        }

        // Bottom Confirmation Status Card
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(6.dp)),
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
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Default.CheckCircle, contentDescription = null, tint = TolInk)
                    Text(
                        text = "Selected: $selectedVariety",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = TolInk
                    )
                }
                Box(
                    modifier = Modifier
                        .background(Color.White, RoundedCornerShape(3.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Text("CONFIRMED", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = TolInk)
                }
            }
        }

        // Action CTA
        RetroButton(
            text = if (isKannada) "CONTINUE TO ANALYSIS → (ಮುಂದೆ ಸಾಗಿ)" else "CONTINUE TO ANALYSIS →",
            onClick = { onNavigate("analysing") },
            backgroundColor = TolCoral,
            modifier = Modifier.fillMaxWidth().testTag("continue_to_analysis_btn")
        )

        Spacer(modifier = Modifier.height(50.dp))
    }
}
