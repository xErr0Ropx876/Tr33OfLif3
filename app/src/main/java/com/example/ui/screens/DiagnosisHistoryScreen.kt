package com.example.ui.screens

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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.FarmRepository
import com.example.data.local.SyncStatus
import com.example.data.sync.SyncQueueGovernance
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*

@Composable
fun DiagnosisHistoryScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    BackHandler { onBack() }

    val history by repository.diagnosisHistory.collectAsState()
    val pendingScans by repository.pendingScans.collectAsState()

    LaunchedEffect(Unit) {
        repository.refreshDiagnosisHistory()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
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
                    IconButton(onClick = onBack, modifier = Modifier.size(36.dp).testTag("history_back_btn")) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TolInk)
                    }
                    Column {
                        Text(
                            text = if (isKannada) "ರೋಗನಿರ್ಣಯ ಇತಿಹಾಸ" else "Diagnosis History & Queue",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = "${history.size} Synced · ${pendingScans.count { it.status != SyncStatus.SYNCED }} Pending",
                            style = MaterialTheme.typography.labelSmall,
                            color = TolInk.copy(alpha = 0.8f)
                        )
                    }
                }
                RetroButton(
                    text = if (isKannada) "ಸಿಂಕ್" else "Sync Now",
                    onClick = { repository.syncPendingNow() },
                    backgroundColor = TolMint,
                    testTag = "history_sync_now_btn"
                )
            }
        }

        // Offline Pending Queue Window
        RetroWindow(
            title = "OFFLINE_QUEUE.DB",
            badgeText = "${pendingScans.size} ITEMS",
            badgeColor = TolPeach,
            headerColor = TolPeach
        ) {
            if (pendingScans.isEmpty()) {
                Text(
                    text = if (isKannada) "ಯಾವುದೇ ಬಾಕಿ ಆಫ್‌ಲೈನ್ ಸ್ಕ್ಯಾನ್‌ಗಳಿಲ್ಲ." else "No pending offline uploads.",
                    fontSize = 12.sp,
                    color = TolInk
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    pendingScans.forEach { item ->
                        val isStale = SyncQueueGovernance.isStale(item)
                        Surface(
                            modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                            color = TolCream
                        ) {
                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text("${item.crop.uppercase()} · ${item.variety}", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = TolInk)
                                    Text(item.status, fontWeight = FontWeight.Black, fontSize = 10.sp, color = TolInk)
                                }
                                if (isStale) {
                                    Text(
                                        text = if (isKannada)
                                            "24 ಗಂಟೆಗಿಂತ ಹಳೆಯ ಸ್ಕ್ಯಾನ್: ಬೆಳೆ ಲಕ್ಷಣಗಳು ಬದಲಾಗಿರಬಹುದು. ಅಪ್‌ಲೋಡ್ ದೃಢೀಕರಿಸಿ."
                                        else
                                            "Queued >24h ago: field symptoms may have changed. Confirm before uploading or cancel.",
                                        fontSize = 11.sp,
                                        color = TolInk
                                    )
                                }
                                item.lastError?.let {
                                    Text("Last note: $it", fontSize = 10.sp, color = TolInk.copy(alpha = 0.75f))
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (isStale) {
                                        RetroButton(
                                            text = "Confirm Upload",
                                            onClick = { repository.confirmStalePendingScan(item.id) },
                                            backgroundColor = TolMint,
                                            modifier = Modifier.weight(1f),
                                            testTag = "confirm_stale_${item.id}"
                                        )
                                    }
                                    RetroButton(
                                        text = if (isKannada) "ರದ್ದು ಮತ್ತು ಅಳಿಸಿ" else "Cancel & Delete",
                                        onClick = { repository.cancelPendingScan(item.id) },
                                        backgroundColor = TolPink,
                                        modifier = Modifier.weight(1f),
                                        testTag = "cancel_pending_${item.id}"
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Authoritative History Cache
        RetroWindow(
            title = "CLOUD_DIAGNOSIS_CACHE.DAT",
            badgeText = "${history.size} RECORDS",
            badgeColor = TolMint,
            headerColor = TolMint
        ) {
            if (history.isEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = if (isKannada) "ಇನ್ನೂ ಯಾವುದೇ ಬೆಳೆ ಪರೀಕ್ಷೆ ದಾಖಲಾಗಿಲ್ಲ." else "No completed scans stored yet.",
                        fontSize = 12.sp,
                        color = TolInk
                    )
                    RetroButton(
                        text = if (isKannada) "ಹೊಸ ಸ್ಕ್ಯಾನ್ ಪ್ರಾರಂಭಿಸಿ" else "Start New Scan",
                        onClick = { onNavigate("scan") },
                        backgroundColor = TolCoral,
                        modifier = Modifier.fillMaxWidth(),
                        testTag = "history_new_scan_btn"
                    )
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    history.forEach { d ->
                        val title = if (isKannada && !d.diagnosis?.nameKn.isNullOrBlank()) {
                            d.diagnosis!!.nameKn
                        } else {
                            d.diagnosis?.nameEn ?: d.diagnosticStatus
                        }
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .clickable {
                                    repository.selectHistoryDiagnosis(d)
                                    onNavigate("diagnosis_result")
                                }
                                .testTag("history_item_${d.diagnosisId}"),
                            color = TolCream
                        ) {
                            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(title, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = TolInk)
                                    Text("${(d.modelConfidence * 100).toInt()}% (AI)", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TolInk)
                                }
                                Text(
                                    text = "${d.crop.uppercase()} · ${d.varietyGuess?.name ?: "Unknown"} · ${d.diagnosticStatus} · ${d.followUps.size} follow-up(s)",
                                    fontSize = 11.sp,
                                    color = TolInk.copy(alpha = 0.8f)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
