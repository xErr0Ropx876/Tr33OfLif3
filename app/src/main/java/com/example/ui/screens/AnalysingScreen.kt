package com.example.ui.screens

import android.app.Activity
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.DiagnosisUiState
import com.example.data.FarmRepository
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun AnalysingScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit = { onNavigate("scan") }
) {
    BackHandler {
        repository.cancelDiagnosis()
        onBack()
    }

    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    val uiState by repository.diagnosisUiState.collectAsState()
    val traceLines by repository.traceLines.collectAsState()
    val capturedPhotos by repository.capturedPhotos.collectAsState()
    val signedInAccount by repository.signedInAccount.collectAsState()

    var queueConsentChecked by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        repository.runDiagnosis()
    }

    LaunchedEffect(uiState) {
        if (uiState is DiagnosisUiState.Success) {
            onNavigate("diagnosis_result")
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Spacer(Modifier.height(8.dp))

        Box(
            modifier = Modifier
                .size(88.dp)
                .background(TolButter, CircleShape)
                .border(2.dp, TolInk, CircleShape)
                .shadow(4.dp, CircleShape, spotColor = TolInk),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = when (uiState) {
                    is DiagnosisUiState.NotAPlant -> Icons.Default.NoPhotography
                    is DiagnosisUiState.InsufficientEvidence -> Icons.Default.Warning
                    is DiagnosisUiState.Error, is DiagnosisUiState.AiUnavailable -> Icons.Default.CloudOff
                    else -> Icons.Default.Biotech
                },
                contentDescription = "Analysis Status",
                tint = TolInk,
                modifier = Modifier.size(44.dp)
            )
        }

        when (val state = uiState) {
            is DiagnosisUiState.Idle,
            is DiagnosisUiState.Validating,
            is DiagnosisUiState.Uploading,
            is DiagnosisUiState.Analyzing -> {
                val statusTitle = when (state) {
                    is DiagnosisUiState.Validating -> if (isKannada) "ಫೋಟೋ ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ..." else state.message
                    is DiagnosisUiState.Uploading -> if (isKannada) "ಸುರಕ್ಷಿತ ಅಪ್‌ಲೋಡ್ (${state.progressPct}%)" else "Uploading captures (${state.progressPct}%)..."
                    is DiagnosisUiState.Analyzing -> if (isKannada) "Gemini ರೋಗ ವಿಶ್ಲೇಷಣೆ ನಡೆಯುತ್ತಿದೆ..." else "Gemini Multimodal Pathology & Registry Verification..."
                    else -> if (isKannada) "ಪ್ರಾರಂಭಿಸಲಾಗುತ್ತಿದೆ..." else "Starting Diagnosis Pipeline..."
                }
                Text(
                    text = statusTitle,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface,
                    textAlign = TextAlign.Center
                )
                LinearProgressIndicator(
                    modifier = Modifier.fillMaxWidth().height(8.dp),
                    color = TolCoral
                )
                RetroButton(
                    text = if (isKannada) "ರದ್ದುಮಾಡಿ" else "Cancel Upload",
                    onClick = {
                        repository.cancelDiagnosis()
                        onBack()
                    },
                    backgroundColor = TolButter,
                    modifier = Modifier.fillMaxWidth(),
                    leadingIcon = Icons.Default.Close,
                    testTag = "cancel_diagnosis_btn"
                )
            }

            is DiagnosisUiState.NotAPlant -> {
                RetroWindow(
                    title = "NOT_A_PLANT.STATUS",
                    badgeText = "STAGE 2 SEMANTIC CHECK",
                    badgeColor = TolPeach,
                    headerColor = TolPeach
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = if (isKannada) "ಸಸ್ಯ / ಎಲೆ ಗುರುತಿಸಲಾಗಲಿಲ್ಲ" else "Recognizable Crop Plant Not Detected",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = state.result.nonPlantReason ?: "Please retake clear photographs of the crop leaves and canopy.",
                            style = MaterialTheme.typography.bodySmall,
                            color = TolInk
                        )
                        RetroButton(
                            text = if (isKannada) "ಮತ್ತೆ ಫೋಟೋ ತೆಗೆಯಿರಿ" else "Retake Leaf Photos",
                            onClick = { onNavigate("scan") },
                            backgroundColor = TolCoral,
                            modifier = Modifier.fillMaxWidth(),
                            testTag = "retake_not_plant_btn"
                        )
                    }
                }
            }

            is DiagnosisUiState.InsufficientEvidence -> {
                RetroWindow(
                    title = "QUALITY_GATE.ERR",
                    badgeText = "INSUFFICIENT EVIDENCE",
                    badgeColor = TolOrange,
                    headerColor = TolButter
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = if (isKannada) "ಫೋಟೋ ಗುಣಮಟ್ಟ ಸಾಲದಿದೆ" else "Technical Image Quality / Evidence Insufficient",
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        state.issues.forEach { issue ->
                            Text("• $issue", fontSize = 12.sp, color = TolInk)
                        }
                        RetroButton(
                            text = if (isKannada) "ಸ್ಕ್ಯಾನ್‌ಗೆ ಹಿಂತಿರುಗಿ" else "Retake Clear Photos",
                            onClick = { onNavigate("scan") },
                            backgroundColor = TolCoral,
                            modifier = Modifier.fillMaxWidth(),
                            testTag = "retake_insufficient_btn"
                        )
                    }
                }
            }

            is DiagnosisUiState.AiUnavailable -> {
                RetroWindow(
                    title = "AI_SERVICE_STATUS.SYS",
                    badgeText = "AI UNAVAILABLE",
                    badgeColor = TolPink,
                    headerColor = TolPink
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(state.message, fontSize = 12.sp, color = TolInk)
                        if (state.ruleGuidanceResult != null) {
                            RetroButton(
                                text = if (isKannada) "ಲಕ್ಷಣ ಆಧಾರಿತ ಮಾರ್ಗದರ್ಶಿ ನೋಡಿ" else "View Non-Visual Rule Checklist",
                                onClick = { onNavigate("diagnosis_result") },
                                backgroundColor = TolMint,
                                modifier = Modifier.fillMaxWidth(),
                                testTag = "view_rule_guidance_btn"
                            )
                        }
                        RetroButton(
                            text = if (isKannada) "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ" else "Retry Analysis",
                            onClick = { repository.runDiagnosis() },
                            backgroundColor = TolCoral,
                            modifier = Modifier.fillMaxWidth(),
                            testTag = "retry_unavailable_btn"
                        )
                    }
                }
            }

            is DiagnosisUiState.Error -> {
                RetroWindow(
                    title = "PIPELINE_ERROR.LOG",
                    badgeText = "ACTION NEEDED",
                    badgeColor = TolCoral,
                    headerColor = TolPink
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(state.message, fontSize = 12.sp, color = TolInk, fontWeight = FontWeight.Bold)

                        if (signedInAccount == null && context is Activity) {
                            RetroButton(
                                text = if (isKannada) "Google ಸೈನ್-ಇನ್ ಮಾಡಿ" else "Sign in with Google",
                                onClick = {
                                    coroutineScope.launch {
                                        val res = repository.signInWithGoogle(context)
                                        res.onSuccess {
                                            Toast.makeText(context, "Signed in as $it", Toast.LENGTH_SHORT).show()
                                            repository.runDiagnosis()
                                        }.onFailure { err ->
                                            Toast.makeText(context, "Sign-in failed: ${err.message}", Toast.LENGTH_LONG).show()
                                        }
                                    }
                                },
                                backgroundColor = TolButter,
                                leadingIcon = Icons.Default.Login,
                                modifier = Modifier.fillMaxWidth(),
                                testTag = "google_signin_btn"
                            )
                        }

                        RetroButton(
                            text = if (isKannada) "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ" else "Retry Upload",
                            onClick = { repository.runDiagnosis() },
                            backgroundColor = TolMint,
                            modifier = Modifier.fillMaxWidth(),
                            testTag = "retry_diagnosis_btn"
                        )

                        if (state.canQueueOffline && capturedPhotos.isNotEmpty()) {
                            HorizontalDivider()
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Checkbox(
                                    checked = queueConsentChecked,
                                    onCheckedChange = { queueConsentChecked = it },
                                    modifier = Modifier.testTag("offline_queue_consent_checkbox")
                                )
                                Text(
                                    text = if (isKannada)
                                        "ಆಫ್‌ಲೈನ್ ಸಿಂಕ್‌ಗಾಗಿ ಈ ಫೋಟೋಗಳನ್ನು ತಾತ್ಕಾಲಿಕವಾಗಿ ಫೋನಿನಲ್ಲಿ ಉಳಿಸಲು ಸಮ್ಮತಿಸುತ್ತೇನೆ (ಸಿಂಕ್ ಆದ ನಂತರ ಅಳಿಸಲಾಗುತ್ತದೆ)."
                                    else
                                        "I consent to keep compressed photos privately until synced (auto-deleted immediately on sync/cancel).",
                                    fontSize = 11.sp,
                                    color = TolInk
                                )
                            }
                            RetroButton(
                                text = if (isKannada) "ಆಫ್‌ಲೈನ್ ಕ್ಯೂಗೆ ಸೇರಿಸಿ" else "Queue Offline (Consent Required)",
                                onClick = {
                                    coroutineScope.launch {
                                        val res = repository.queuePendingScan(queueConsentChecked)
                                        res.onSuccess {
                                            Toast.makeText(context, "Queued privately for auto-sync.", Toast.LENGTH_SHORT).show()
                                            onNavigate("diagnosis_history")
                                        }.onFailure { err ->
                                            Toast.makeText(context, err.message ?: "Consent required", Toast.LENGTH_SHORT).show()
                                        }
                                    }
                                },
                                backgroundColor = TolLavender,
                                modifier = Modifier.fillMaxWidth(),
                                testTag = "queue_offline_btn"
                            )
                        }
                    }
                }
            }

            is DiagnosisUiState.Success -> {
                Text("Diagnosis Complete! Opening report...")
            }
        }

        // Sanitized Pipeline Trace Window (Zero base64 or secrets)
        if (traceLines.isNotEmpty()) {
            RetroWindow(
                title = "TRACE.LOG",
                badgeText = "SANITIZED",
                badgeColor = TolMint,
                headerColor = TolButter
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    traceLines.forEach { line ->
                        Text(line, fontSize = 10.sp, color = TolInk)
                    }
                }
            }
        }
    }
}
