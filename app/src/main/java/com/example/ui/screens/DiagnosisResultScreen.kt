package com.example.ui.screens

import android.speech.tts.TextToSpeech
import android.widget.Toast
import androidx.activity.compose.BackHandler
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
import com.example.data.FarmRepository
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*
import kotlinx.coroutines.launch
import java.util.Locale

@Composable
fun DiagnosisResultScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    BackHandler { onBack() }

    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    val latestDiagnosis by repository.latestDiagnosis.collectAsState()
    val latestFollowUp by repository.latestFollowUp.collectAsState()
    var showExpertConsent by remember { mutableStateOf(false) }

    var tts by remember { mutableStateOf<TextToSpeech?>(null) }
    DisposableEffect(context) {
        var speech: TextToSpeech? = null
        speech = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                speech?.language = if (isKannada) Locale("kn", "IN") else Locale.ENGLISH
            }
        }
        tts = speech
        onDispose {
            speech?.stop()
            speech?.shutdown()
        }
    }

    val diag = latestDiagnosis
    if (diag == null) {
        Column(
            modifier = Modifier.fillMaxSize().padding(16.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = if (isKannada) "ಇನ್ನೂ ಯಾವುದೇ ರೋಗನಿರ್ಣಯ ಲಭ್ಯವಿಲ್ಲ" else "No active diagnosis loaded.",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
            Spacer(Modifier.height(12.dp))
            RetroButton(
                text = if (isKannada) "ಬೆಳೆ ಸ್ಕ್ಯಾನ್ ಪ್ರಾರಂಭಿಸಿ" else "Start Crop Scan",
                onClick = { onNavigate("scan") },
                backgroundColor = TolCoral,
                testTag = "empty_start_scan_btn"
            )
        }
        return
    }

    val diseaseTitle = if (isKannada && !diag.diagnosis?.nameKn.isNullOrBlank()) {
        diag.diagnosis!!.nameKn
    } else {
        diag.diagnosis?.nameEn ?: diag.diagnosticStatus
    }
    val pctConf = (diag.modelConfidence * 100).toInt()
    val primaryRx = diag.treatments.firstOrNull()

    fun playAudioGuide() {
        val rxPart = if (primaryRx != null) {
            if (isKannada) "ಪರಿಶೀಲಿಸಿದ ಚಿಕಿತ್ಸೆ: ${primaryRx.nameKn}. ಪ್ರಮಾಣ: ${primaryRx.dosage}."
            else "Verified treatment: ${primaryRx.nameEn}. Dosage: ${primaryRx.dosage}."
        } else {
            if (isKannada) "ದೃಢೀಕರಿಸಿದ ರಾಸಾಯನಿಕ ಶಿಫಾರಸು ಇಲ್ಲ. ಕೃಷಿ ತಜ್ಞರನ್ನು ಸಂಪರ್ಕಿಸಿ."
            else "No verified treatment in approved registry; consult a UAS agronomist."
        }
        val msg = if (isKannada) {
            "$diseaseTitle (${diag.crop}). AI ಅಂದಾಜು ವಿಶ್ವಾಸಾರ್ಹತೆ $pctConf ಶೇಕಡಾ. $rxPart"
        } else {
            "$diseaseTitle on ${diag.crop}. AI-estimated confidence $pctConf percent (uncalibrated). $rxPart"
        }
        tts?.speak(msg, TextToSpeech.QUEUE_FLUSH, null, "diagnosis_voice")
        Toast.makeText(context, if (isKannada) "ಧ್ವನಿ ಮಾರ್ಗದರ್ಶಿ..." else "Speaking diagnosis...", Toast.LENGTH_SHORT).show()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Header
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk),
            color = TolButter
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    IconButton(onClick = onBack, modifier = Modifier.size(36.dp).testTag("result_back_btn")) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TolInk)
                    }
                    Column {
                        Text(
                            text = "ID: ${diag.diagnosisId}",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = "${diag.diagnosticStatus} · ${diag.calibrationStatus}",
                            style = MaterialTheme.typography.labelSmall,
                            color = TolInk.copy(alpha = 0.8f)
                        )
                    }
                }
                Box(
                    modifier = Modifier
                        .background(TolMint, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .clickable { playAudioGuide() }
                        .padding(horizontal = 10.dp, vertical = 6.dp)
                        .testTag("diagnosis_audio_guide_btn")
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Icon(Icons.Default.VolumeUp, contentDescription = "Listen", tint = TolInk, modifier = Modifier.size(16.dp))
                        Text(if (isKannada) "ಕೇಳಿ" else "Listen", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    }
                }
            }
        }

        // Confidence Integrity Banner
        Surface(
            modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(6.dp)),
            color = if (diag.diagnosticStatus == "AI_DIAGNOSIS_COMPLETED") TolMint else TolButter
        ) {
            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "AI-Estimated Confidence: $pctConf% (${diag.calibrationStatus})",
                    fontWeight = FontWeight.Black,
                    fontSize = 14.sp,
                    color = TolInk,
                    modifier = Modifier.testTag("confidence_integrity_text")
                )
                Text(
                    text = if (isKannada)
                        "ಸೂಚನೆ: ಇದು AI ಅಂದಾಜು ಮಾತ್ರ; ಪ್ರಾಯೋಗಿಕ ಕ್ಯಾಲಿಬ್ರೇಟೆಡ್ ಸಂಭವನೀಯತೆ (Calibrated Probability) ಅಲ್ಲ (${diag.calibratedProbability ?: "NULL"})."
                    else
                        "AI-estimated score (calibrated probability: ${diag.calibratedProbability ?: "null until expert-labeled validation"}).",
                    fontSize = 11.sp,
                    color = TolInk.copy(alpha = 0.85f)
                )
            }
        }

        // Follow-Up Comparison Card (if follow-up scan)
        latestFollowUp?.let { fu ->
            RetroWindow(
                title = "FOLLOWUP_COMPARISON.DAT",
                badgeText = fu.comparisonStatus,
                badgeColor = TolLavender,
                headerColor = TolLavender
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = if (isKannada && fu.visualChangeSummaryKn.isNotBlank()) fu.visualChangeSummaryKn else fu.visualChangeSummaryEn,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = TolInk
                    )
                    Text(
                        text = fu.nonCausalDisclaimer,
                        fontSize = 10.sp,
                        color = TolInk.copy(alpha = 0.75f)
                    )
                }
            }
        }

        // Core Pathogen / Condition Window
        RetroWindow(
            title = "PATHOGEN_REPORT.DAT",
            badgeText = diag.diagnosis?.severityLevel ?: diag.healthClassification,
            badgeColor = TolOrange,
            headerColor = TolPeach
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(diseaseTitle, fontSize = 19.sp, fontWeight = FontWeight.Bold, color = TolInk)
                Text(
                    text = "Pathogen: ${diag.diagnosis?.pathogen ?: "N/A"} · Crop: ${diag.crop.uppercase()} · Variety: ${diag.varietyGuess?.name ?: "Unknown"}",
                    fontSize = 12.sp,
                    color = TolInk.copy(alpha = 0.85f)
                )
                diag.diagnosis?.reasoning?.takeIf { it.isNotBlank() }?.let { reason ->
                    Text(reason, fontSize = 12.sp, color = TolInk)
                }

                // Angle-linked Visual Evidence
                if (diag.visualEvidence.isNotEmpty()) {
                    HorizontalDivider()
                    Text("OBSERVED VISUAL EVIDENCE:", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    diag.visualEvidence.forEach { ev ->
                        Text(
                            text = "• [${ev.angle.uppercase()} / ${ev.observationType}] ${ev.symptom}: ${ev.description}",
                            fontSize = 11.sp,
                            color = TolInk
                        )
                    }
                }

                // Competing Differentials
                if (diag.differentials.isNotEmpty()) {
                    HorizontalDivider()
                    Text("COMPETING DIFFERENTIALS:", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    diag.differentials.forEach { diff ->
                        Text(
                            text = "• ${diff.name} (${(diff.modelConfidence * 100).toInt()}%): ${diff.reasoning ?: ""}",
                            fontSize = 11.sp,
                            color = TolInk
                        )
                    }
                }

                // Explicit Limitations
                if (diag.limitations.isNotEmpty()) {
                    HorizontalDivider()
                    Text("LIMITATIONS:", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    diag.limitations.forEach { lim ->
                        Text("• $lim", fontSize = 11.sp, color = TolInk.copy(alpha = 0.8f))
                    }
                }
            }
        }

        // Verified Treatments Whitelist Window
        RetroWindow(
            title = "VERIFIED_RX.REG",
            badgeText = "${diag.treatments.size} APPROVED",
            badgeColor = TolMint,
            headerColor = TolMint
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (diag.treatments.isEmpty()) {
                    Text(
                        text = if (isKannada)
                            "ಅನುಮೋದಿತ ಪಟ್ಟಿಯಲ್ಲಿ ಈ ಬೆಳೆ/ರೋಗಕ್ಕೆ ಯಾವುದೇ ರಾಸಾಯನಿಕ ಶಿಫಾರಸು ದೃಢಪಟ್ಟಿಲ್ಲ. ದಯವಿಟ್ಟು UAS ಕೃಷಿ ತಜ್ಞರಿಗೆ ಕಳುಹಿಸಿ."
                        else
                            "No expert-approved treatment exists for this crop/condition in the verified registry. Escalate to a UAS agronomist.",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = TolInk
                    )
                } else {
                    diag.treatments.forEach { rx ->
                        Surface(
                            modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                            color = TolCream
                        ) {
                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    text = if (isKannada && rx.nameKn.isNotBlank()) rx.nameKn else rx.nameEn,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp,
                                    color = TolInk
                                )
                                Text(
                                    text = "Active: ${rx.activeIngredient} (${rx.formulation}) · Dosage: ${rx.dosage}",
                                    fontSize = 11.sp,
                                    color = TolInk
                                )
                                Text(
                                    text = "PHI: ${rx.phiDays?.let { "${it}d" } ?: "N/A"} · REI: ${rx.reiHours?.let { "${it}h" } ?: "N/A"} · Est: ₹${rx.pricePerAcre.toInt()}/acre",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = TolInk
                                )
                                Text(
                                    text = if (isKannada && rx.precautionKn.isNotBlank()) rx.precautionKn else rx.precautionEn,
                                    fontSize = 11.sp,
                                    color = TolInk.copy(alpha = 0.85f)
                                )
                                Text(
                                    text = "Source: ${rx.source} (${rx.verificationStatus})",
                                    fontSize = 10.sp,
                                    color = TolInk.copy(alpha = 0.7f)
                                )
                                RetroButton(
                                    text = if (isKannada) "ವೆಚ್ಚವನ್ನು ಯೋಜನೆಗೆ ಸೇರಿಸಿ" else "Add Rx Expense to Farm Plan",
                                    onClick = {
                                        val acres = diag.economics?.acres ?: 3.0
                                        repository.addRxExpenseToPlan(rx.nameEn, rx.pricePerAcre, acres)
                                        Toast.makeText(context, "Added ${rx.nameEn} expense to Farm Plan", Toast.LENGTH_SHORT).show()
                                        onNavigate("plan")
                                    },
                                    backgroundColor = TolButter,
                                    modifier = Modifier.fillMaxWidth(),
                                    testTag = "add_rx_expense_${rx.id}"
                                )
                            }
                        }
                    }
                }
            }
        }

        // Economic Integrity Window (Separated fields, honest UNAVAILABLE handling)
        diag.economics?.let { econ ->
            RetroWindow(
                title = "ECONOMIC_INTEGRITY.SYS",
                badgeText = econ.displayStatus,
                badgeColor = if (econ.displayStatus == "AVAILABLE") TolMint else TolButter,
                headerColor = TolButter
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "Treatment Expenditure: ${econ.displayTreatmentCost?.let { "₹${it.toInt()}" } ?: "UNAVAILABLE"}",
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        color = TolInk
                    )
                    Text(
                        text = "Crop Value at Risk: ${econ.displayCropValueAtRisk?.let { "₹${it.toInt()}" } ?: "UNAVAILABLE"}",
                        fontSize = 12.sp,
                        color = TolInk
                    )
                    Text(
                        text = "Potential Value Protected: ${econ.displayPotentialProtected?.let { "₹${it.toInt()}" } ?: "UNAVAILABLE"}",
                        fontSize = 12.sp,
                        color = TolInk
                    )
                    Text(
                        text = "Estimated Net Savings: ${econ.displayNetSavings?.let { "₹${it.toInt()}" } ?: "UNAVAILABLE"}",
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        color = TolInk
                    )
                    Text(
                        text = "APMC Source: ${econ.displayMarketName ?: "N/A"} (${econ.displayPriceSource ?: "Unavailable"})",
                        fontSize = 10.sp,
                        color = TolInk.copy(alpha = 0.75f)
                    )
                    econ.displayDisclaimer?.let {
                        Text(it, fontSize = 10.sp, color = TolInk.copy(alpha = 0.75f))
                    }
                }
            }
        }

        // Primary CTAs
        RetroButton(
            text = if (isKannada) "ತಜ್ಞರಿಗೆ ಕಳುಹಿಸಿ (Expert Review) →" else "Escalate to UAS Krishi Expert →",
            onClick = { showExpertConsent = true },
            backgroundColor = TolCoral,
            modifier = Modifier.fillMaxWidth(),
            leadingIcon = Icons.Default.Send,
            testTag = "send_to_expert_btn"
        )

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            RetroButton(
                text = if (isKannada) "ಮರು-ಪರೀಕ್ಷೆ ಸ್ಕ್ಯಾನ್" else "Follow-Up Scan",
                onClick = {
                    repository.startFollowUpScan(diag)
                    onNavigate("scan")
                },
                backgroundColor = TolMint,
                modifier = Modifier.weight(1f),
                leadingIcon = Icons.Default.CameraAlt,
                testTag = "followup_scan_btn"
            )
            RetroButton(
                text = if (isKannada) "ಇತಿಹಾಸ" else "History",
                onClick = { onNavigate("diagnosis_history") },
                backgroundColor = TolButter,
                modifier = Modifier.weight(1f),
                leadingIcon = Icons.Default.History,
                testTag = "view_history_btn"
            )
        }

        Spacer(Modifier.height(40.dp))
    }

    if (showExpertConsent) {
        ExpertConsentDialog(
            isKannada = isKannada,
            onDismiss = { showExpertConsent = false },
            onConfirm = { clinicalConsent, evalConsent ->
                coroutineScope.launch {
                    val res = repository.submitExpertCase(
                        consentClinical = clinicalConsent,
                        consentEvaluation = evalConsent,
                        proposedRx = primaryRx?.nameEn
                    )
                    showExpertConsent = false
                    res.onSuccess { c ->
                        Toast.makeText(context, "Case ${c.id} submitted to UAS expert queue!", Toast.LENGTH_LONG).show()
                        onNavigate("expert")
                    }.onFailure { err ->
                        Toast.makeText(context, "Submission failed: ${err.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        )
    }
}
