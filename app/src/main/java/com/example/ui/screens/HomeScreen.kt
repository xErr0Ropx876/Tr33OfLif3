package com.example.ui.screens

import android.app.Activity
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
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
import com.example.data.ActivityType
import com.example.data.AlertCategory
import com.example.data.FarmRepository
import com.example.data.local.SyncStatus
import com.example.ui.components.CapsuleActionCard
import com.example.ui.components.IconChip
import com.example.ui.components.MarqueeTicker
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun HomeScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit
) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    val scrollState = rememberScrollState()

    val latestDiagnosis by repository.latestDiagnosis.collectAsState()
    val diagnosisHistory by repository.diagnosisHistory.collectAsState()
    val pendingScans by repository.pendingScans.collectAsState()
    val signedInAccount by repository.signedInAccount.collectAsState()
    val mandiPrices by repository.mandiPrices.collectAsState()
    val activities by repository.activities.collectAsState()
    val alerts by repository.alerts.collectAsState()

    val activeDiag = latestDiagnosis ?: diagnosisHistory.firstOrNull()
    val pendingCount = pendingScans.count { it.status != SyncStatus.SYNCED }

    val primaryMandi = mandiPrices.firstOrNull()
    val topAlert = alerts.firstOrNull { it.isUnread } ?: alerts.firstOrNull()
    val cashAlert = alerts.firstOrNull { it.category == AlertCategory.CASH }

    val cropActivities = remember(activities) {
        activities.filter { it.type == ActivityType.CROP }
    }
    val netMonthlyEstimate = remember(activities) {
        activities.sumOf { it.monthlyEstimate }
    }

    val tickerText = remember(primaryMandi, topAlert, isKannada) {
        val mandiSegment = if (primaryMandi != null) {
            if (isKannada) {
                "[ ಮಂಡಿ ] ${primaryMandi.market} ${primaryMandi.cropNameKn}: ₹${primaryMandi.price}/${primaryMandi.unit} (${primaryMandi.change})"
            } else {
                "[ APMC ] ${primaryMandi.market.uppercase()} ${primaryMandi.cropNameEn.uppercase()}: ₹${primaryMandi.price}/${primaryMandi.unit} (${primaryMandi.change})"
            }
        } else {
            if (isKannada) "[ ಮಂಡಿ ] ಮಾರುಕಟ್ಟೆ ದರ ಲಭ್ಯವಿಲ್ಲ" else "[ APMC ] MARKET SNAPSHOT UNAVAILABLE"
        }

        val alertSegment = if (topAlert != null) {
            if (isKannada) topAlert.titleKn else topAlert.titleEn
        } else {
            if (isKannada) "ಎಲ್ಲಾ ಕ್ಷೇತ್ರ ಸೂಚನೆಗಳು ನವೀಕೃತವಾಗಿವೆ" else "FIELD ADVISORIES UP TO DATE"
        }

        "$mandiSegment :: $alertSegment"
    }

    val cropSummary = remember(cropActivities, isKannada) {
        if (cropActivities.isEmpty()) {
            if (isKannada) "ಸಕ್ರಿಯ ಬೆಳೆಗಳು ದಾಖಲಾಗಿಲ್ಲ" else "No active crop plots logged"
        } else {
            cropActivities.joinToString(" · ") { if (isKannada) it.nameKn else it.nameEn }
        }
    }

    val farmPlanMetadata = remember(activities, isKannada) {
        if (activities.isEmpty()) null
        else if (isKannada) "${activities.size} ಸಕ್ರಿಯ"
        else "${activities.size} ACTIVE"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(scrollState)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // 1. Original APMC Marquee Ticker Strip
        MarqueeTicker(text = tickerText)

        // 2. Original Farmer Profile Retro Card
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                .shadow(3.dp, RoundedCornerShape(6.dp), spotColor = TolInk, ambientColor = TolInk),
            shape = RoundedCornerShape(6.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    IconChip(
                        icon = Icons.Default.Agriculture,
                        backgroundColor = TolPeach,
                        iconColor = TolInk,
                        size = 44.dp,
                        contentDescription = if (isKannada) "ರೈತ ವಿವರ" else "Farmer profile"
                    )

                    Column(modifier = Modifier.weight(1f)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = if (isKannada) "ನಮಸ್ಕಾರ, ರಮೇಶ್ ಗೌಡ" else "Namaskara, Ramesh Gowda",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Box(
                                modifier = Modifier
                                    .background(
                                        if (signedInAccount != null) TolMint else TolButter,
                                        RoundedCornerShape(3.dp)
                                    )
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 5.dp, vertical = 1.dp)
                            ) {
                                Text(
                                    text = if (signedInAccount != null) {
                                        if (isKannada) "ಪರಿಶೀಲಿತ" else "VERIFIED"
                                    } else {
                                        if (isKannada) "ಸ್ಥಳೀಯ" else "LOCAL"
                                    },
                                    style = MaterialTheme.typography.labelSmall,
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.Black,
                                    color = TolInk
                                )
                            }
                        }
                        Text(
                            text = signedInAccount?.let { "Haveri · $it · $cropSummary" }
                                ?: if (isKannada) "ಹಾವೇರಿ · $cropSummary" else "Haveri · $cropSummary",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.78f)
                        )
                    }

                    Box(
                        modifier = Modifier
                            .size(48.dp)
                            .background(TolLavender, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable { onNavigate("settings") }
                            .testTag("home_settings_btn"),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.Settings,
                            contentDescription = if (isKannada) "ಸೆಟ್ಟಿಂಗ್‌ಗಳು" else "Settings",
                            tint = TolInk,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }

                if (signedInAccount == null && context is Activity) {
                    RetroButton(
                        text = if (isKannada) "Google ಖಾತೆಯಿಂದ ಸೈನ್-ಇನ್ ಮಾಡಿ" else "Sign in with Google for Cloud Sync",
                        onClick = {
                            coroutineScope.launch {
                                repository.signInWithGoogle(context)
                                    .onSuccess { Toast.makeText(context, "Signed in as $it", Toast.LENGTH_SHORT).show() }
                                    .onFailure { Toast.makeText(context, "Sign-in unavailable: ${it.message}", Toast.LENGTH_SHORT).show() }
                            }
                        },
                        backgroundColor = TolMint,
                        leadingIcon = Icons.Default.Login,
                        modifier = Modifier.fillMaxWidth(),
                        testTag = "home_google_signin_btn"
                    )
                }
            }
        }

        // 3. ONLY THESE TWO REDESIGNED CYLINDRICAL ACTION CAPSULES
        BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
            val useTwoColumns = maxWidth >= 660.dp
            if (useTwoColumns) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    CapsuleActionCard(
                        title = if (isKannada) "ಬೆಳೆ ಎಲೆ ಸ್ಕ್ಯಾನ್" else "Scan Crop Leaf",
                        description = if (isKannada) {
                            "ಮೂರು ಸಸ್ಯದ ಫೋಟೋಗಳಿಂದ ಬೆಳೆ ರೋಗಗಳನ್ನು ಪತ್ತೆಹಚ್ಚಿ."
                        } else {
                            "Detect possible crop diseases using three plant photographs."
                        },
                        icon = Icons.Default.CameraAlt,
                        containerColor = TolCoral,
                        metadataBadge = if (isKannada) "3 ಕೋನ ಸ್ಕ್ಯಾನ್" else "3 ANGLE SCAN",
                        onClick = {
                            repository.setFollowUpContext(null, 7, "")
                            onNavigate("scan")
                        },
                        modifier = Modifier.weight(1f),
                        testTag = "home_action_scan_btn"
                    )
                    CapsuleActionCard(
                        title = if (isKannada) "12-ತಿಂಗಳ ಕೃಷಿ ಯೋಜನೆ" else "12-Month Farm Plan",
                        description = if (isKannada) {
                            "ಕೃಷಿ ಆದಾಯ, ವೆಚ್ಚ ಮತ್ತು ಬೆಳೆ ಬಜೆಟ್ ಅಂದಾಜಿಸಿ."
                        } else {
                            "Forecast farm income, expenses and crop budgets."
                        },
                        icon = Icons.Default.CalendarMonth,
                        containerColor = TolMint,
                        metadataBadge = farmPlanMetadata,
                        onClick = { onNavigate("plan") },
                        modifier = Modifier.weight(1f),
                        testTag = "home_action_plan_btn"
                    )
                }
            } else {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    CapsuleActionCard(
                        title = if (isKannada) "ಬೆಳೆ ಎಲೆ ಸ್ಕ್ಯಾನ್" else "Scan Crop Leaf",
                        description = if (isKannada) {
                            "ಮೂರು ಸಸ್ಯದ ಫೋಟೋಗಳಿಂದ ಬೆಳೆ ರೋಗಗಳನ್ನು ಪತ್ತೆಹಚ್ಚಿ."
                        } else {
                            "Detect possible crop diseases using three plant photographs."
                        },
                        icon = Icons.Default.CameraAlt,
                        containerColor = TolCoral,
                        metadataBadge = if (isKannada) "3 ಕೋನ ಸ್ಕ್ಯಾನ್" else "3 ANGLE SCAN",
                        onClick = {
                            repository.setFollowUpContext(null, 7, "")
                            onNavigate("scan")
                        },
                        testTag = "home_action_scan_btn"
                    )
                    CapsuleActionCard(
                        title = if (isKannada) "12-ತಿಂಗಳ ಕೃಷಿ ಯೋಜನೆ" else "12-Month Farm Plan",
                        description = if (isKannada) {
                            "ಕೃಷಿ ಆದಾಯ, ವೆಚ್ಚ ಮತ್ತು ಬೆಳೆ ಬಜೆಟ್ ಅಂದಾಜಿಸಿ."
                        } else {
                            "Forecast farm income, expenses and crop budgets."
                        },
                        icon = Icons.Default.CalendarMonth,
                        containerColor = TolMint,
                        metadataBadge = farmPlanMetadata,
                        onClick = { onNavigate("plan") },
                        testTag = "home_action_plan_btn"
                    )
                }
            }
        }

        // 4. Original DIAGNOSIS_LOG.DAT Retro Window
        val diagStatusBadge = when {
            activeDiag != null -> activeDiag.diagnosis?.severity?.uppercase() ?: activeDiag.diagnosticStatus
            pendingCount > 0 -> if (isKannada) "$pendingCount ಬಾಕಿ" else "$pendingCount PENDING"
            else -> if (isKannada) "ಸಿದ್ಧ" else "NO SCAN"
        }

        RetroWindow(
            title = "DIAGNOSIS_LOG.DAT",
            badgeText = diagStatusBadge,
            badgeColor = if (activeDiag != null) TolPeach else TolButter,
            headerColor = TolButter,
            modifier = Modifier.testTag("home_diagnosis_card")
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (activeDiag != null) {
                    val diseaseTitle = if (isKannada && !activeDiag.diagnosis?.nameKn.isNullOrBlank()) {
                        activeDiag.diagnosis!!.nameKn
                    } else {
                        activeDiag.diagnosis?.nameEn ?: activeDiag.diagnosticStatus
                    }
                    val pct = (activeDiag.modelConfidence * 100).toInt()
                    val primaryRx = activeDiag.treatments.firstOrNull()

                    Text(
                        text = diseaseTitle,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = "${activeDiag.crop.uppercase()} · ${activeDiag.varietyGuess?.name ?: "Unknown variety"} · AI-Estimated: $pct%",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.8f)
                    )
                    if (primaryRx != null) {
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                            color = TolCream
                        ) {
                            Text(
                                text = "Rx: ${if (isKannada) primaryRx.nameKn.ifBlank { primaryRx.nameEn } else primaryRx.nameEn} (${primaryRx.dosage})",
                                style = MaterialTheme.typography.labelMedium,
                                color = TolInk,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp)
                            )
                        }
                    }
                } else {
                    Text(
                        text = if (isKannada) "ಇನ್ನೂ ಯಾವುದೇ ಬೆಳೆ ಸ್ಕ್ಯಾನ್ ದಾಖಲಾಗಿಲ್ಲ" else "No crop diagnosis recorded yet",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = if (isKannada) {
                            "ರೋಗ ಲಕ್ಷಣಗಳು ಮತ್ತು ಪರಿಶೀಲಿಸಿದ ಚಿಕಿತ್ಸಾ ಮಾರ್ಗದರ್ಶಿಗಾಗಿ 3 ಕೋನಗಳ ಫೋಟೋಗಳನ್ನು ಸ್ಕ್ಯಾನ್ ಮಾಡಿ."
                        } else {
                            "Capture upper leaf, canopy and underside photos to review symptoms and verified treatments."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.8f)
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    RetroButton(
                        text = if (activeDiag != null) {
                            if (isKannada) "ರೋಗನಿರ್ಣಯ ನೋಡಿ" else "View Diagnosis"
                        } else {
                            if (isKannada) "ಸ್ಕ್ಯಾನ್ ಪ್ರಾರಂಭಿಸಿ" else "Start Crop Scan"
                        },
                        onClick = { onNavigate(if (activeDiag != null) "diagnosis_result" else "scan") },
                        backgroundColor = TolButter,
                        leadingIcon = if (activeDiag != null) Icons.Default.Visibility else Icons.Default.CameraAlt,
                        modifier = Modifier.weight(1f),
                        testTag = "home_diagnosis_primary_btn"
                    )
                    RetroButton(
                        text = if (isKannada) "ಇತಿಹಾಸ ($pendingCount)" else "History ($pendingCount)",
                        onClick = { onNavigate("diagnosis_history") },
                        backgroundColor = TolLavender,
                        leadingIcon = Icons.Default.History,
                        modifier = Modifier.weight(1f),
                        testTag = "home_diagnosis_history_btn"
                    )
                }
            }
        }

        // 5. Original Cash Flow Retro Window
        val cashTitle = when {
            cashAlert != null -> if (isKannada) cashAlert.titleKn else cashAlert.titleEn
            activities.isNotEmpty() -> {
                val sign = if (netMonthlyEstimate >= 0) "+" else ""
                if (isKannada) "ಮಾಸಿಕ ನಿವ್ವಳ: $sign₹$netMonthlyEstimate (${activities.size} ಘಟಕ)"
                else "Monthly Estimate: $sign₹$netMonthlyEstimate (${activities.size} units)"
            }
            else -> if (isKannada) "ಲಭ್ಯವಿಲ್ಲ" else "UNAVAILABLE"
        }
        val cashBody = when {
            cashAlert != null -> if (isKannada) cashAlert.descriptionKn else cashAlert.descriptionEn
            activities.isNotEmpty() -> if (isKannada) {
                "ನಿಮ್ಮ ಸಕ್ರಿಯ ಬೆಳೆ ಮತ್ತು ಪಶುಸಂಗೋಪನೆ ವಹಿವಾಟುಗಳಿಂದ ಲೆಕ್ಕಹಾಕಿದ ನಗದು ಸಾರಾಂಶ."
            } else {
                "Calculated from your active crop and livestock farm plan entries."
            }
            else -> if (isKannada) {
                "ನಗದು ಹರಿವನ್ನು ಅಂದಾಜಿಸಲು ಕೃಷಿ ಚಟುವಟಿಕೆಗಳನ್ನು ಸೇರಿಸಿ."
            } else {
                "Add crop or livestock entries to compute cash-flow projections."
            }
        }

        RetroWindow(
            title = if (isKannada) "CASH_FLOW_PULSE.SYS" else "CASH_FLOW_PULSE.SYS",
            badgeText = when {
                cashAlert != null -> if (isKannada) "ಎಚ್ಚರಿಕೆ" else "NOTICE"
                activities.isNotEmpty() -> if (isKannada) "ಸಕ್ರಿಯ" else "ACTIVE"
                else -> if (isKannada) "ಲಭ್ಯವಿಲ್ಲ" else "UNAVAILABLE"
            },
            badgeColor = if (cashAlert != null) TolPink else TolMint,
            headerColor = TolPeach
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = cashTitle,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = cashBody,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.8f)
                )
                RetroButton(
                    text = if (isKannada) "ಪರಿಹಾರ ಸನ್ನಿವೇಶ ಹೋಲಿಸಿ →" else "Explore Scenarios →",
                    onClick = { onNavigate("scenario_compare") },
                    backgroundColor = TolLavender,
                    modifier = Modifier.fillMaxWidth(),
                    testTag = "home_scenarios_btn"
                )
            }
        }

        // 6. Original APMC Market Retro Window
        RetroWindow(
            title = "APMC_MARKET.DAT",
            badgeText = if (primaryMandi != null) {
                if (isKannada) "ಸಕ್ರಿಯ ದರ" else "LIVE STATE"
            } else {
                if (isKannada) "ಲಭ್ಯವಿಲ್ಲ" else "UNAVAILABLE"
            },
            badgeColor = if (primaryMandi != null) TolMint else TolButter,
            headerColor = TolMint
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (primaryMandi != null) {
                                if (isKannada) primaryMandi.cropNameKn else primaryMandi.cropNameEn
                            } else {
                                if (isKannada) "APMC ಮಾರುಕಟ್ಟೆ ದರ" else "APMC Market Rate"
                            },
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = primaryMandi?.market
                                ?: if (isKannada) "ಮಾರುಕಟ್ಟೆ ಡೇಟಾ ಲಭ್ಯವಿಲ್ಲ" else "No market feed loaded",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.78f)
                        )
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(
                            text = primaryMandi?.let { "₹${it.price}/${it.unit}" }
                                ?: if (isKannada) "ಲಭ್ಯವಿಲ್ಲ" else "UNAVAILABLE",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        if (primaryMandi != null) {
                            Text(
                                text = primaryMandi.change,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.78f)
                            )
                        }
                    }
                }

                RetroButton(
                    text = if (isKannada) "ಎಲ್ಲಾ APMC ಮಂಡಿ ದರಗಳು →" else "View APMC Mandis →",
                    onClick = { onNavigate("market") },
                    backgroundColor = TolMint,
                    modifier = Modifier.fillMaxWidth(),
                    testTag = "home_market_btn"
                )
            }
        }

        Spacer(modifier = Modifier.height(64.dp))
    }
}
