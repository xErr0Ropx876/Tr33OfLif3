package com.example.ui.screens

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
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.FarmRepository
import com.example.ui.components.MarqueeTicker
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*

@Composable
fun HomeScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit
) {
    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(scrollState)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Ticker Tape
        MarqueeTicker(
            text = if (isKannada)
                "[ ಮಂಡಿ ] ಹಾವೇರಿ APMC ಭತ್ತದ ದರ: ₹2,180 (+₹40) :: ಮುಂಗಾರು ಮಳೆ ಮುನ್ಸೂಚನೆ: ಮುಂದಿನ 3 ದಿನಗಳಲ್ಲಿ ಭಾರಿ ಮಳೆ :: ಬೆಳೆ ವಿಮೆ ನೋಂದಣಿಗೆ 15 ದಿನ ಬಾಕಿ"
            else
                "[ LIVE ] HAVERI APMC PADDY: ₹2,180 (+₹40) :: WEATHER: HEAVY RAIN EXPECTED IN NEXT 3 DAYS :: PMFBY ENROLLMENT DEADLINE: 15 DAYS LEFT"
        )

        // Farmer Greeting Header - KRISHI_PROFILE.SYS
        RetroWindow(
            title = "KRISHI_PROFILE.SYS",
            badgeText = if (isKannada) "ಸಕ್ರಿಯ" else "ONLINE",
            badgeColor = TolMint,
            headerColor = TolButter
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(56.dp)
                                .background(TolPeach, CircleShape)
                                .border(1.5.dp, TolInk, CircleShape)
                                .shadow(2.dp, CircleShape, spotColor = TolInk),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Default.Agriculture,
                                contentDescription = "Farmer",
                                tint = TolInk,
                                modifier = Modifier.size(34.dp)
                            )
                        }
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = if (isKannada) "ನಮಸ್ಕಾರ, ರಮೇಶ್ ಗೌಡ" else "Namaskara, Ramesh Gowda",
                                style = MaterialTheme.typography.titleMedium,
                                fontSize = 19.sp,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = if (isKannada) "ಹಾವೇರಿ ಕ್ಲಸ್ಟರ್ · 3 ಎಕರೆ (ಭತ್ತ & ಕಬ್ಬು)" else "Haveri Cluster · 3 Acres (Paddy & Cane)",
                                style = MaterialTheme.typography.bodyMedium,
                                fontSize = 13.sp,
                                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.8f)
                            )
                        }
                    }

                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .background(TolLavender, RoundedCornerShape(6.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                            .shadow(2.dp, RoundedCornerShape(6.dp), spotColor = TolInk)
                            .clickable { onNavigate("settings") }
                            .testTag("home_settings_btn"),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Default.Settings,
                            contentDescription = "Settings",
                            tint = TolInk,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                }

                // Farmer Context Tags
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .background(TolMint.copy(alpha = 0.35f), RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(horizontal = 8.dp, vertical = 3.dp)
                    ) {
                        Text(
                            text = if (isKannada) "[ ಮುಂಗಾರು 2025 ಸಕ್ರಿಯ ]" else "[ KHARIF 2025 ACTIVE ]",
                            style = MaterialTheme.typography.labelSmall,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                    }
                    Box(
                        modifier = Modifier
                            .background(TolButter.copy(alpha = 0.5f), RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(horizontal = 8.dp, vertical = 3.dp)
                    ) {
                        Text(
                            text = if (isKannada) "[ ಮಣ್ಣಿನ ತೇವಾಂಶ 78% ]" else "[ SOIL MOISTURE 78% ]",
                            style = MaterialTheme.typography.labelSmall,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                    }
                }
            }
        }

        // Primary Big Action Buttons (Designed with rich typography, generous spacing, and no empty dead space)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Big Scan Leaf Card (Coral)
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(8.dp))
                    .background(TolCoral)
                    .border(1.dp, TolInk, RoundedCornerShape(8.dp))
                    .shadow(3.dp, RoundedCornerShape(8.dp), spotColor = TolInk)
                    .clickable { onNavigate("scan") }
                    .padding(14.dp)
                    .testTag("home_action_scan_btn")
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .background(Color.White, CircleShape)
                                .border(1.dp, TolInk, CircleShape)
                                .shadow(2.dp, CircleShape, spotColor = TolInk),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Default.CameraAlt,
                                contentDescription = "Scan",
                                tint = TolInk,
                                modifier = Modifier.size(26.dp)
                            )
                        }

                        Box(
                            modifier = Modifier
                                .background(Color.White, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .padding(horizontal = 6.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = "94% ACC.",
                                style = MaterialTheme.typography.labelSmall,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black,
                                color = TolInk
                            )
                        }
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = if (isKannada) "ಎಲೆ ರೋಗ ಸ್ಕ್ಯಾನ್" else "Scan Crop Leaf",
                            style = MaterialTheme.typography.titleMedium,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = TolInk,
                            lineHeight = 22.sp
                        )
                        Text(
                            text = if (isKannada)
                                "ಕ್ಯಾಮೆರಾದಿಂದ ಬೆಂಕಿ ರೋಗ & ಕೀಟ ಪತ್ತೆ"
                            else
                                "Instant diagnosis for Rice Blast & Stem Borer",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            lineHeight = 17.sp,
                            color = TolInk.copy(alpha = 0.9f)
                        )
                    }

                    // Action Affordance Pill
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color.White.copy(alpha = 0.9f), RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(horizontal = 8.dp, vertical = 6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = if (isKannada) "ಸ್ಕ್ಯಾನ್ ಪ್ರಾರಂಭಿಸಿ" else "START SCAN",
                                style = MaterialTheme.typography.labelSmall,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                            Icon(
                                Icons.Default.ArrowForward,
                                contentDescription = null,
                                tint = TolInk,
                                modifier = Modifier.size(14.dp)
                            )
                        }
                    }
                }
            }

            // Big 12-Month Plan Card (Mint)
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(8.dp))
                    .background(TolMint)
                    .border(1.dp, TolInk, RoundedCornerShape(8.dp))
                    .shadow(3.dp, RoundedCornerShape(8.dp), spotColor = TolInk)
                    .clickable { onNavigate("plan") }
                    .padding(14.dp)
                    .testTag("home_action_plan_btn")
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .background(Color.White, CircleShape)
                                .border(1.dp, TolInk, CircleShape)
                                .shadow(2.dp, CircleShape, spotColor = TolInk),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Default.CalendarMonth,
                                contentDescription = "Plan",
                                tint = TolInk,
                                modifier = Modifier.size(26.dp)
                            )
                        }

                        Box(
                            modifier = Modifier
                                .background(Color.White, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .padding(horizontal = 6.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = "2025-26",
                                style = MaterialTheme.typography.labelSmall,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black,
                                color = TolInk
                            )
                        }
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = if (isKannada) "ಕೃಷಿ ಆಯವ್ಯಯ ಯೋಜನೆ" else "12-Mo Farm Plan",
                            style = MaterialTheme.typography.titleMedium,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = TolInk,
                            lineHeight = 22.sp
                        )
                        Text(
                            text = if (isKannada)
                                "ಜುಲೈ ಹಣ ಕೊರತೆ & ಬೆಳೆ ಆದಾಯ ವರದಿ"
                            else
                                "Manage cash flows & fertilizer buffer",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            lineHeight = 17.sp,
                            color = TolInk.copy(alpha = 0.9f)
                        )
                    }

                    // Action Affordance Pill
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color.White.copy(alpha = 0.9f), RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(horizontal = 8.dp, vertical = 6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = if (isKannada) "ಯೋಜನೆ ನೋಡಿ" else "OPEN PLAN",
                                style = MaterialTheme.typography.labelSmall,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                            Icon(
                                Icons.Default.ArrowForward,
                                contentDescription = null,
                                tint = TolInk,
                                modifier = Modifier.size(14.dp)
                            )
                        }
                    }
                }
            }
        }

        // Recent Leaf Diagnosis Card - DIAGNOSIS_LOG.DAT
        RetroWindow(
            title = "DIAGNOSIS_LOG.DAT",
            badgeText = if (isKannada) "ಮಧ್ಯಮ ತೀವ್ರತೆ" else "MODERATE",
            badgeColor = TolOrange,
            headerColor = TolPeach
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Top
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = if (isKannada) "ಭತ್ತದ ಬೆಂಕಿ ರೋಗ (Rice Blast)" else "Rice Blast (Magnaporthe oryzae)",
                            style = MaterialTheme.typography.titleMedium,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (isKannada)
                                "ತಳಿ: BPT-5204 (ಸಾಂಬಾ ಮಸೂರಿ) · 4 ದಿನಗಳ ಹಿಂದೆ"
                            else
                                "Variety: BPT-5204 (Samba Mahsuri) · Sown June · 4 days ago",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.75f)
                        )
                    }

                    Box(
                        modifier = Modifier
                            .background(TolMint, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Text(
                            text = "94% MATCH",
                            style = MaterialTheme.typography.labelSmall,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Black,
                            color = TolInk
                        )
                    }
                }

                // Prescribed Action Box (Filled, structured, bold and informative)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(TolCream, RoundedCornerShape(6.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                        .padding(12.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    Icons.Default.Medication,
                                    contentDescription = "Remedy",
                                    tint = TolInk,
                                    modifier = Modifier.size(20.dp)
                                )
                                Text(
                                    text = if (isKannada) "ಶಿಫಾರಸು ಮಾಡಿದ ಔಷಧಿ" else "RECOMMENDED FIELD TREATMENT",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = TolInk
                                )
                            }

                            Box(
                                modifier = Modifier
                                    .background(TolButter, RoundedCornerShape(3.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = "₹600 / ACRE",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = TolInk
                                )
                            }
                        }

                        Text(
                            text = if (isKannada)
                                "ಟ್ರೈಸೈಕ್ಲಾಜೋಲ್ 75 WP (Tricyclazole 75 WP)"
                            else
                                "Tricyclazole 75 WP (Beam / Baan)",
                            style = MaterialTheme.typography.titleSmall,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )

                        Text(
                            text = if (isKannada)
                                "ಸಂಜೆ 4:00 - 6:00 ಗಂಟೆಗೆ ಲೀಟರ್‌ಗೆ 0.6 ಗ್ರಾಂ ದ್ರಾವಣ ಸಿಂಪಡಿಸಿ. ಕುತ್ತಿಗೆ ಕೊಳೆ ರೋಗದಿಂದ ₹11,600 ಇಳುವರಿ ರಕ್ಷಿಸುತ್ತದೆ."
                            else
                                "Spray at 0.6g/L between 4:00 PM – 6:00 PM. Protects ~₹11,600 crop value from neck blast stage.",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            color = TolInk
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    RetroButton(
                        text = if (isKannada) "ಫಲಿತಾಂಶ ವಿವರ ನೋಡಿ" else "View Diagnosis",
                        onClick = { onNavigate("diagnosis_result") },
                        modifier = Modifier.weight(1f),
                        backgroundColor = TolButter,
                        leadingIcon = Icons.Default.Search
                    )
                    RetroButton(
                        text = if (isKannada) "ಮರು-ಪರೀಕ್ಷೆ" else "Re-scan",
                        onClick = { onNavigate("scan") },
                        modifier = Modifier.weight(1f),
                        backgroundColor = TolMint,
                        leadingIcon = Icons.Default.CameraAlt
                    )
                }
            }
        }

        // Cash Flow Alert Snapshot - CASH_FLOW_PULSE.EXE
        RetroWindow(
            title = "CASH_FLOW_PULSE.EXE",
            badgeText = "₹12,400 DEFICIT",
            badgeColor = TolPink,
            headerColor = TolPink
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = if (isKannada)
                        "[ ಎಚ್ಚರಿಕೆ ] ಜುಲೈ ತಿಂಗಳಲ್ಲಿ ಗೊಬ್ಬರ ಖರೀದಿಗೆ ಹಣದ ಕೊರತೆ"
                    else
                        "[ NOTICE ] Cash Shortfall Approaching in July",
                    style = MaterialTheme.typography.titleMedium,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )

                // High-visibility Callout Box
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(TolPink.copy(alpha = 0.45f), RoundedCornerShape(6.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                        .padding(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .background(Color.White, CircleShape)
                                .border(1.dp, TolInk, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Default.Warning,
                                contentDescription = null,
                                tint = Color(0xFFB71C1C),
                                modifier = Modifier.size(24.dp)
                            )
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "-₹12,400 DEFICIT",
                                style = MaterialTheme.typography.titleMedium,
                                fontSize = 18.sp,
                                fontWeight = FontWeight.Black,
                                color = Color(0xFFB71C1C)
                            )
                            Text(
                                text = if (isKannada)
                                    "ಖಾರೀಫ್ ರಸಗೊಬ್ಬರ (ಯೂರಿಯಾ & ಪೊಟ್ಯಾಷ್) ಖರೀದಿ ಅವಧಿ"
                                else
                                    "Kharif fertilizer & weeding expenses exceed monthly inflows",
                                style = MaterialTheme.typography.bodyMedium,
                                fontSize = 13.sp,
                                color = TolInk
                            )
                        }
                    }
                }

                Text(
                    text = if (isKannada)
                        "ನಿಮ್ಮ ಯೋಜನೆ ಪ್ರಕಾರ ಜುಲೈನಲ್ಲಿ ₹12,400 ನಗದು ಕೊರತೆಯಾಗಲಿದೆ. KCC ಸಾಲ ಪಡೆಯಿರಿ ಅಥವಾ ಅಲ್ಪಾವಧಿ ತರಕಾರಿ ಬೆಳೆಯಿಂದ ಹೊಂದಿಸಿ."
                    else
                        "You need ₹12,400 more than current inflows during Kharif fertilizer cycle. Explore KCC credit limit or tomato intercrop to bridge the gap.",
                    style = MaterialTheme.typography.bodyMedium,
                    fontSize = 14.sp,
                    lineHeight = 19.sp,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.85f)
                )

                RetroButton(
                    text = if (isKannada) "ಪರಿಹಾರ ಸನ್ನಿವೇಶಗಳನ್ನು ಹೋಲಿಸಿ →" else "Simulate 3 Solutions & Scenarios →",
                    onClick = { onNavigate("scenario_compare") },
                    backgroundColor = TolLavender,
                    modifier = Modifier.fillMaxWidth(),
                    leadingIcon = Icons.Default.CompareArrows
                )
            }
        }

        // Live Mandi Spotlight - APMC_PULSE.DAT
        RetroWindow(
            title = "APMC_PULSE.DAT",
            badgeText = if (isKannada) "ಲೈವ್ ಮಂಡಿ" else "LIVE MANDI",
            badgeColor = TolMint,
            headerColor = TolMint
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Primary Commodity Card (Mint Accent Box)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(TolMint.copy(alpha = 0.35f), RoundedCornerShape(6.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                        .padding(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .background(Color(0xFF2E7D32), CircleShape)
                                        .border(1.dp, TolInk, CircleShape)
                                )
                                Text(
                                    text = if (isKannada) "ಹಾವೇರಿ APMC · ಸ್ಪಾಟ್ ದರ" else "HAVERI APMC · SPOT RATE",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Black,
                                    color = TolInk,
                                    letterSpacing = 0.5.sp
                                )
                            }
                            Text(
                                text = if (isKannada) "ಭತ್ತ (IR64 / ಸೋನಾ ಮಸೂರಿ)" else "Paddy (IR64 / Sona Masoori)",
                                style = MaterialTheme.typography.titleMedium,
                                fontSize = 17.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                            Text(
                                text = if (isKannada)
                                    "ಇಂದಿನ ಆವಕ: 420 ಚೀಲಗಳು · ಗ್ರೇಡ್ A"
                                else
                                    "Arrivals: 420 Bags Today · Grade A",
                                style = MaterialTheme.typography.bodySmall,
                                fontSize = 12.sp,
                                color = TolInk.copy(alpha = 0.8f)
                            )
                        }

                        Column(
                            horizontalAlignment = Alignment.End,
                            verticalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Text(
                                text = "₹2,180",
                                style = MaterialTheme.typography.titleLarge,
                                fontSize = 22.sp,
                                fontWeight = FontWeight.Black,
                                color = TolInk
                            )
                            Box(
                                modifier = Modifier
                                    .background(TolMint, RoundedCornerShape(3.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = "+₹40 ↑ (+1.8%)",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF1B5E20)
                                )
                            }
                        }
                    }
                }

                // MSP Benchmark Strip
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(TolButter.copy(alpha = 0.6f), RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .padding(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (isKannada) "ಕೇಂದ್ರ ಸರ್ಕಾರ MSP: ₹2,183/ಕ್ವಿಂಟಾಲ್" else "Govt MSP: ₹2,183/qtl",
                            style = MaterialTheme.typography.labelMedium,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = if (isKannada) "ಸ್ಪಾಟ್ ವ್ಯತ್ಯಾಸ: -₹3" else "Spread: -₹3 vs MSP",
                            style = MaterialTheme.typography.labelSmall,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = TolInk
                        )
                    }
                }

                // Quick regional mandi comparison row
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    listOf(
                        ("ದಾವಣಗೆರೆ" to "Davangere") to "₹2,210 (+₹70)",
                        ("ಶಿವಮೊಗ್ಗ" to "Shimoga") to "₹2,160 (=)",
                        ("ರಾಣೆಬೆನ್ನೂರು" to "Ranebennur") to "₹2,195 (+₹25)"
                    ).forEach { (mandi, rate) ->
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .background(MaterialTheme.colorScheme.background, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .padding(vertical = 5.dp, horizontal = 4.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(
                                    text = if (isKannada) mandi.first else mandi.second,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
                                    maxLines = 1
                                )
                                Text(
                                    text = rate,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Black,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }

                RetroButton(
                    text = if (isKannada)
                        "ಎಲ್ಲಾ 14 APMC ಮಂಡಿ ದರಗಳು & ಮಿಲ್ ಪಾವತಿ ವಿವರ →"
                    else
                        "View All 14 APMC Mandis & Mill Payment Delays →",
                    onClick = { onNavigate("market") },
                    backgroundColor = TolCream,
                    modifier = Modifier.fillMaxWidth(),
                    leadingIcon = Icons.Default.Storefront
                )
            }
        }

        Spacer(modifier = Modifier.height(60.dp))
    }
}
