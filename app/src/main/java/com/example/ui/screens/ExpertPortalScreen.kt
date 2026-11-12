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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.CaseUrgency
import com.example.data.FarmRepository
import com.example.data.TriageCase
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*

@Composable
fun ExpertPortalScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val cases by repository.triageCases.collectAsState()
    var selectedDistrict by remember { mutableStateOf("All Districts") }
    var inspectingCase by remember { mutableStateOf<TriageCase?>(null) }

    val scrollState = rememberScrollState()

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
            color = TolPeach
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
                            text = "KVK Pathologist Portal",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = "Dr. Meena (Haveri Agronomy Station)",
                            style = MaterialTheme.typography.labelSmall,
                            color = TolInk.copy(alpha = 0.8f)
                        )
                    }
                }

                Box(
                    modifier = Modifier
                        .background(TolMint, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Text(
                        text = "TRIAGE V2",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = TolInk,
                        fontSize = 9.sp
                    )
                }
            }
        }

        // District Filter Chips
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            listOf("All Districts", "Haveri", "Davangere", "Mudhol / Bagalkot").forEach { district ->
                val isSelected = selectedDistrict == district
                Box(
                    modifier = Modifier
                        .background(if (isSelected) TolMint else Color.White, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .clickable { selectedDistrict = district }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = district,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                        color = TolInk,
                        fontSize = 11.sp
                    )
                }
            }
        }

        // Cases Queue Window
        RetroWindow(
            title = "ESCALATED_TRIAGE_QUEUE.DAT",
            badgeText = "${cases.size} PENDING",
            badgeColor = TolPink,
            headerColor = TolMint
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val filteredCases = if (selectedDistrict == "All Districts") cases else cases.filter { it.taluk.contains(selectedDistrict.take(6), ignoreCase = true) }

                filteredCases.forEach { item ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                            .clickable { inspectingCase = item },
                        color = when (item.urgency) {
                            CaseUrgency.HIGH -> TolPink.copy(alpha = 0.35f)
                            CaseUrgency.MEDIUM -> TolButter.copy(alpha = 0.45f)
                            CaseUrgency.ROUTINE -> TolMint.copy(alpha = 0.35f)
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
                                Text(
                                    text = "Case #${item.id} · ${item.crop}",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = TolInk
                                )

                                Box(
                                    modifier = Modifier
                                        .background(
                                            when (item.urgency) {
                                                CaseUrgency.HIGH -> TolPink
                                                CaseUrgency.MEDIUM -> TolButter
                                                CaseUrgency.ROUTINE -> TolMint
                                            },
                                            RoundedCornerShape(3.dp)
                                        )
                                        .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                ) {
                                    Text(
                                        text = "${item.urgency.name} · ${item.slaRemaining}",
                                        fontSize = 8.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = TolInk
                                    )
                                }
                            }

                            Text(
                                text = "Pathogen: ${item.pathogenEn} (${item.pathogenScientific})",
                                style = MaterialTheme.typography.bodySmall,
                                fontSize = 11.sp,
                                color = TolInk
                            )
                            Text(
                                text = "Location: ${item.taluk} · Variety: ${item.variety}",
                                style = MaterialTheme.typography.labelSmall,
                                fontSize = 10.sp,
                                color = TolInk.copy(alpha = 0.7f)
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("AI Match: ${item.aiConfidence}%", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = TolInk)
                                Text("Tap to Review & Prescribe →", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFF1B5E20))
                            }
                        }
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(40.dp))
    }

    // Inspect Modal
    inspectingCase?.let { c ->
        AlertDialog(
            onDismissRequest = { inspectingCase = null },
            title = {
                Text("Case #${c.id} Pathologist Review", fontWeight = FontWeight.Bold, color = TolInk)
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Crop: ${c.crop} · ${c.variety}", fontWeight = FontWeight.Bold)
                    Text("Preliminary AI Flag: ${c.pathogenEn} (${c.aiConfidence}%)")
                    Text("Field Location: ${c.taluk}")
                    Text("Genomic Marker: Pi-ta locus susceptible")
                    Text("Weather: Humidity 88%, Temp 26°C (Optimal fungal sporulation)")
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        inspectingCase = null
                        Toast.makeText(context, "Prescription dispatched via encrypted SMS to farmer in ${c.taluk}!", Toast.LENGTH_LONG).show()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = TolCoral)
                ) {
                    Text("Approve & Dispatch Rx", color = TolInk, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                OutlinedButton(onClick = { inspectingCase = null }) {
                    Text("Close", color = TolInk)
                }
            },
            containerColor = TolCream
        )
    }
}
