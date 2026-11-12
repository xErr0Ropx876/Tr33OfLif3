package com.example.ui.screens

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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.ActivityType
import com.example.data.FarmRepository
import com.example.ui.components.MarqueeTicker
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*

@Composable
fun FarmPlanScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit
) {
    val context = LocalContext.current
    val activities by repository.activities.collectAsState()
    val scrollState = rememberScrollState()

    // 12 Months cash flow values in thousands (K):
    // Jun: +12, Jul: -12.4, Aug: +8, Sep: +10, Oct: -8, Nov: +48, Dec: +14, Jan: +22, Feb: +12, Mar: -6, Apr: +9, May: -7
    val months = listOf(
        Pair("JUN", 12),
        Pair("JUL", -12),
        Pair("AUG", 8),
        Pair("SEP", 10),
        Pair("OCT", -8),
        Pair("NOV", 48),
        Pair("DEC", 14),
        Pair("JAN", 22),
        Pair("FEB", 12),
        Pair("MAR", -6),
        Pair("APR", 9),
        Pair("MAY", -7)
    )

    var selectedMonth by remember { mutableStateOf("JUL") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(scrollState)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Top Bar
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk),
            color = TolMint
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
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.CalendarMonth, contentDescription = null, tint = TolInk, modifier = Modifier.size(18.dp))
                    }
                    Column {
                        Text(
                            text = "Farm Plan",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = if (isKannada) "ಕೃಷಿ ಆಯವ್ಯಯ ಯೋಜನೆ" else "Annual Allocation",
                            style = MaterialTheme.typography.labelSmall,
                            color = TolInk.copy(alpha = 0.8f)
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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

                    Box(
                        modifier = Modifier
                            .background(TolCoral, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable { onNavigate("add_activity") }
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                            .testTag("farm_plan_add_activity_btn")
                    ) {
                        Text(
                            text = if (isKannada) "+ ಸೇರಿಸಿ" else "+ Add",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                    }
                }
            }
        }

        // Ticker Tape
        MarqueeTicker(
            text = if (isKannada)
                "ಖಾರೀಫ್ 2025 ಹಂಚಿಕೆಗಳು :: ಮಣ್ಣಿನ ತೇವಾಂಶ ಅತ್ಯುತ್ತಮವಾಗಿದೆ (ಹಾವೇರಿ ಮತ್ತು ದಾವಣಗೆರೆ) :: ಮುಂಬರುವ ಗೊಬ್ಬರ ಖರೀದಿ ಜುಲೈನಲ್ಲಿ"
            else
                "KHARIF 2025 ALLOCATIONS :: SOIL MOISTURE OPTIMAL (HAVERI & DAVANGERE) :: FERTILIZER CYCLE JUL"
        )

        // Window: YOUR_ACTIVITIES.DAT [3 ACTIVE]
        RetroWindow(
            title = "YOUR_ACTIVITIES.DAT",
            badgeText = "${activities.size} ACTIVE",
            badgeColor = TolMint,
            headerColor = TolButter
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                activities.forEach { activity ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, TolInk, RoundedCornerShape(6.dp)),
                        color = when (activity.type) {
                            ActivityType.CROP -> if (activity.nameEn.contains("Rice")) TolMint.copy(alpha = 0.4f) else TolPeach.copy(alpha = 0.4f)
                            ActivityType.LIVESTOCK -> TolLavender.copy(alpha = 0.4f)
                            ActivityType.OFF_FARM -> TolButter.copy(alpha = 0.4f)
                        }
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    modifier = Modifier.weight(1f),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Icon(
                                        when (activity.type) {
                                             ActivityType.CROP -> Icons.Default.Eco
                                             ActivityType.LIVESTOCK -> Icons.Default.Pets
                                             ActivityType.OFF_FARM -> Icons.Default.Store
                                        },
                                        contentDescription = null,
                                        tint = TolInk,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Text(
                                        text = if (isKannada) activity.nameKn else activity.nameEn,
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = TolInk,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }

                                Spacer(modifier = Modifier.width(6.dp))

                                Box(
                                    modifier = Modifier
                                        .wrapContentWidth()
                                        .background(Color.White, RoundedCornerShape(3.dp))
                                        .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                ) {
                                    Text(
                                        text = activity.type.name,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 10.sp,
                                        color = TolInk,
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                }
                            }

                            Text(
                                text = "${activity.area} · ${if (isKannada) activity.varietyKn else activity.varietyEn}",
                                style = MaterialTheme.typography.bodyMedium,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = TolInk.copy(alpha = 0.85f)
                            )
                            Text(
                                text = "Sown: ${activity.sowMonth} · Harvest: ${activity.harvestMonth}",
                                style = MaterialTheme.typography.bodySmall,
                                fontSize = 12.sp,
                                color = TolInk.copy(alpha = 0.7f)
                            )

                            // Status Pill
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(if (activity.isAlertUrgent) TolButter else Color.White, RoundedCornerShape(4.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                    .padding(horizontal = 8.dp, vertical = 6.dp)
                            ) {
                                Text(
                                    text = activity.statusAlert,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = TolInk,
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }
                }
            }
        }

        // Window: CASH_FLOW.EXE · 2025-26 [ANNUAL PROJECTION]
        RetroWindow(
            title = "CASH_FLOW.EXE · 2025-26",
            badgeText = "ANNUAL PROJECTION",
            badgeColor = TolLavender,
            headerColor = TolLavender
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
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = "FORECAST NET FARM INCOME",
                            style = MaterialTheme.typography.labelMedium,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.75f)
                        )
                        Box(
                            modifier = Modifier
                                .background(TolMint, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                        ) {
                            Text(
                                text = "+ ₹1,42,800",
                                style = MaterialTheme.typography.titleLarge,
                                fontSize = 21.sp,
                                fontWeight = FontWeight.Black,
                                color = TolInk
                            )
                        }
                    }

                    // Legend
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Box(modifier = Modifier.size(12.dp).background(TolMint, RoundedCornerShape(2.dp)).border(1.dp, TolInk))
                            Text("SURPLUS", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Box(modifier = Modifier.size(12.dp).background(TolPink, RoundedCornerShape(2.dp)).border(1.dp, TolInk))
                            Text("DEFICIT", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                // 12-Month Bar Chart Box
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                        .padding(10.dp),
                    color = Color.White
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Selected Month: $selectedMonth (${if (selectedMonth == "JUL") "-₹12,400 Shortfall" else if (selectedMonth == "NOV") "+₹48,000 Paddy Harvest" else "+₹14,000"})",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk,
                            fontSize = 12.sp
                        )

                        // Bars Row - aligned along uniform bottom baseline
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(110.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Bottom
                        ) {
                            months.forEach { (m, v) ->
                                val isNegative = v < 0
                                val barHeight = (kotlin.math.abs(v) * 1.5f).coerceIn(14f, 76f).dp
                                val isSelected = selectedMonth == m

                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    modifier = Modifier
                                        .weight(1f)
                                        .clickable { selectedMonth = m },
                                    verticalArrangement = Arrangement.Bottom
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(80.dp),
                                        contentAlignment = Alignment.BottomCenter
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .width(17.dp)
                                                .height(barHeight)
                                                .background(
                                                    if (isNegative) TolPink else TolMint,
                                                    RoundedCornerShape(topStart = 3.dp, topEnd = 3.dp)
                                                )
                                                .border(
                                                    if (isSelected) 2.dp else 1.dp,
                                                    TolInk,
                                                    RoundedCornerShape(topStart = 3.dp, topEnd = 3.dp)
                                                )
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(
                                        text = m,
                                        fontSize = 10.sp,
                                        fontWeight = if (isSelected) FontWeight.Black else FontWeight.Bold,
                                        color = if (isSelected) TolCoral else TolInk
                                    )
                                }
                            }
                        }

                        // Bottom Axis label
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Peak Month: NOV (Paddy)", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TolInk)
                            Text("Critical: JUL (Fertilizer)", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFFC62828))
                        }
                    }
                }
            }
        }

        // Advisory Flags (3) [ACTION REQUIRED]
        RetroWindow(
            title = "ADVISORY_FLAGS.SYS",
            badgeText = "3 ACTION REQUIRED",
            badgeColor = TolPink,
            headerColor = TolPeach
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // Flag 1
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(TolPink.copy(alpha = 0.5f), RoundedCornerShape(6.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                        .padding(12.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "[ GAP ] Liquidity gap in July",
                                style = MaterialTheme.typography.titleMedium,
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk,
                                modifier = Modifier.weight(1f)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Box(
                                modifier = Modifier
                                    .wrapContentWidth()
                                    .background(TolPink, RoundedCornerShape(3.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 7.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = "URGENT",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Black,
                                    color = TolInk,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }
                        Text(
                            text = "You need ₹12,400 more than expected income. Consider: advance milk sale or KCC drawdown.",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            color = TolInk
                        )
                        RetroButton(
                            text = "Explore KCC Drawdown →",
                            onClick = { onNavigate("scenario_compare") },
                            backgroundColor = Color.White,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                // Flag 2
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(TolButter.copy(alpha = 0.6f), RoundedCornerShape(6.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                        .padding(12.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "[ RISK ] Concentration risk",
                                style = MaterialTheme.typography.titleMedium,
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk,
                                modifier = Modifier.weight(1f)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Box(
                                modifier = Modifier
                                    .wrapContentWidth()
                                    .background(TolButter, RoundedCornerShape(3.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 7.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = "PORTFOLIO",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Black,
                                    color = TolInk,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }
                        Text(
                            text = "65% income depends on sugarcane. Diversify with short pulse crop to reduce mono-harvest risk.",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            color = TolInk
                        )
                        RetroButton(
                            text = "Intercropping Guide →",
                            onClick = { onNavigate("scenario_compare") },
                            backgroundColor = Color.White,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                // Flag 3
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
                            Text(
                                text = "[ DELAY ] Payment delay advisory",
                                style = MaterialTheme.typography.titleMedium,
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk,
                                modifier = Modifier.weight(1f)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Box(
                                modifier = Modifier
                                    .wrapContentWidth()
                                    .background(TolCream, RoundedCornerShape(3.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 7.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = "TIMELINE",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Black,
                                    color = TolInk,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }
                        Text(
                            text = "Sugarcane mills typically pay 8 months late in Mudhol/Haveri circle. Maintain buffer.",
                            style = MaterialTheme.typography.bodyMedium,
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            color = TolInk
                        )
                        RetroButton(
                            text = "APMC Buffer Rule →",
                            onClick = { onNavigate("market") },
                            backgroundColor = Color.White,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }

        // Stored only on this phone banner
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
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(Icons.Default.Lock, contentDescription = null, tint = TolInk, modifier = Modifier.size(20.dp))
                Text(
                    text = "STORED ONLY ON THIS PHONE · ZERO CLOUD TELEMETRY",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = TolInk,
                    fontSize = 11.sp
                )
            }
        }

        // Export Backup CTA
        RetroButton(
            text = if (isKannada) "EXPORT BACKUP / ಡೌನ್‌ಲೋಡ್" else "EXPORT BACKUP / DOWNLOAD JSON",
            onClick = {
                Toast.makeText(context, "Exported 12-month farm plan to Downloads folder", Toast.LENGTH_SHORT).show()
            },
            backgroundColor = Color.White,
            modifier = Modifier.fillMaxWidth(),
            leadingIcon = Icons.Default.Download
        )

        // Footer Banner
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(TolCoral, RoundedCornerShape(6.dp))
                .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                .padding(12.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = "TREE OF LIFE",
                    style = MaterialTheme.typography.titleMedium,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = TolInk
                )
                Text(
                    text = "ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ · VER 2.4.1 · RETRO OS",
                    style = MaterialTheme.typography.labelMedium,
                    color = TolInk.copy(alpha = 0.85f),
                    fontSize = 12.sp
                )
            }
        }

        Spacer(modifier = Modifier.height(50.dp))
    }
}
