package com.example.ui.screens

import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Refresh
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
import com.example.data.network.ExpertCaseDto
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun ExpertPortalScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    BackHandler { onBack() }

    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    val cases by repository.expertCases.collectAsState()
    val isLoading by repository.expertQueueLoading.collectAsState()
    val queueError by repository.expertQueueError.collectAsState()

    var selectedDistrict by remember { mutableStateOf("All") }
    var inspectingCase by remember { mutableStateOf<ExpertCaseDto?>(null) }
    var verdictChoice by remember { mutableStateOf("CONFIRM") }
    var verdictDiseaseName by remember { mutableStateOf("") }
    var verdictNotes by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        repository.refreshExpertCases()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk),
            color = TolPeach
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    IconButton(onClick = onBack, modifier = Modifier.size(36.dp).testTag("expert_back_btn")) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TolInk)
                    }
                    Column {
                        Text("UAS Expert Review Portal", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = TolInk)
                        Text("Live Case Triage · Haveri KVK", style = MaterialTheme.typography.labelSmall, color = TolInk.copy(alpha = 0.8f))
                    }
                }
                IconButton(onClick = { repository.refreshExpertCases() }, modifier = Modifier.testTag("expert_refresh_btn")) {
                    Icon(Icons.Default.Refresh, contentDescription = "Refresh Queue", tint = TolInk)
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            listOf("All", "Haveri", "Davangere", "Bagalkot").forEach { dist ->
                val active = selectedDistrict == dist
                Box(
                    modifier = Modifier
                        .background(if (active) TolMint else Color.White, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .clickable { selectedDistrict = dist }
                        .padding(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Text(dist, fontSize = 11.sp, fontWeight = if (active) FontWeight.Bold else FontWeight.Normal, color = TolInk)
                }
            }
        }

        RetroWindow(
            title = "ESCALATED_CASES.FIRESTORE",
            badgeText = "${cases.count { it.status == "pending" }} PENDING",
            badgeColor = TolPink,
            headerColor = TolMint
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (isLoading) {
                    LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                }
                queueError?.let { err ->
                    Text(
                        text = "Queue unavailable: $err (Expert RBAC authentication required).",
                        fontSize = 11.sp,
                        color = TolInk
                    )
                }
                val filtered = if (selectedDistrict == "All") cases else cases.filter {
                    (it.district ?: it.taluk ?: "").contains(selectedDistrict, ignoreCase = true)
                }
                if (!isLoading && filtered.isEmpty()) {
                    Text("No escalated cases found in this filter.", fontSize = 12.sp, color = TolInk)
                } else {
                    filtered.forEach { c ->
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                                .clickable {
                                    inspectingCase = c
                                    verdictChoice = "CONFIRM"
                                    verdictDiseaseName = c.preliminaryDiagnosis
                                    verdictNotes = ""
                                }
                                .testTag("expert_case_${c.id}"),
                            color = if (c.status == "verified") TolMint.copy(alpha = 0.4f) else TolButter.copy(alpha = 0.5f)
                        ) {
                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${c.id} · ${c.crop.uppercase()}", fontWeight = FontWeight.Bold, color = TolInk)
                                    Text(c.status.uppercase(), fontWeight = FontWeight.Black, fontSize = 10.sp, color = TolInk)
                                }
                                Text("Preliminary: ${c.preliminaryDiagnosis} (${(c.confidence * 100).toInt()}% AI-Estimated)", fontSize = 12.sp, color = TolInk)
                                Text("Variety: ${c.variety} · ${c.taluk ?: c.district ?: "Haveri"}", fontSize = 11.sp, color = TolInk.copy(alpha = 0.75f))
                                c.verdict?.let { v ->
                                    Text("Verdict [${v.action}]: ${v.notes}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TolInk)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    inspectingCase?.let { c ->
        AlertDialog(
            onDismissRequest = { inspectingCase = null },
            containerColor = TolCream,
            title = { Text("Review Case ${c.id}", fontWeight = FontWeight.Bold, color = TolInk) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Crop: ${c.crop} · ${c.variety}", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("CONFIRM", "CORRECT", "REJECT").forEach { v ->
                            FilterChip(
                                selected = verdictChoice == v,
                                onClick = { verdictChoice = v },
                                label = { Text(v, fontSize = 10.sp) }
                            )
                        }
                    }
                    if (verdictChoice == "CORRECT") {
                        OutlinedTextField(
                            value = verdictDiseaseName,
                            onValueChange = { verdictDiseaseName = it },
                            label = { Text("Corrected Condition") },
                            singleLine = true
                        )
                    }
                    OutlinedTextField(
                        value = verdictNotes,
                        onValueChange = { verdictNotes = it },
                        label = { Text("Clinical Review Notes (Required)") },
                        modifier = Modifier.fillMaxWidth().testTag("expert_verdict_notes_input")
                    )
                }
            },
            confirmButton = {
                RetroButton(
                    text = "Submit Verdict",
                    onClick = {
                        if (verdictNotes.trim().length < 3) {
                            Toast.makeText(context, "Enter clinical review notes first.", Toast.LENGTH_SHORT).show()
                        } else {
                            coroutineScope.launch {
                                val res = repository.submitExpertVerdict(
                                    caseId = c.id,
                                    verdict = verdictChoice,
                                    verdictDiseaseName = if (verdictChoice == "CORRECT") verdictDiseaseName else null,
                                    recommendedTreatmentIds = emptyList(),
                                    notes = verdictNotes.trim()
                                )
                                res.onSuccess {
                                    inspectingCase = null
                                    Toast.makeText(context, "Verdict recorded with audit log.", Toast.LENGTH_SHORT).show()
                                }.onFailure { err ->
                                    Toast.makeText(context, "Verdict rejected: ${err.message}", Toast.LENGTH_LONG).show()
                                }
                            }
                        }
                    },
                    backgroundColor = TolCoral,
                    testTag = "submit_verdict_btn"
                )
            },
            dismissButton = {
                OutlinedButton(onClick = { inspectingCase = null }) {
                    Text("Close", color = TolInk)
                }
            }
        )
    }
}
