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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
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
fun MarketScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit
) {
    val context = LocalContext.current
    val mandiPrices by repository.mandiPrices.collectAsState()
    val buyers by repository.buyers.collectAsState()

    var showReportDialog by remember { mutableStateOf(false) }
    var selectedBuyerToReport by remember { mutableStateOf("Mudhol Sugar Mill") }
    var reportedDelayText by remember { mutableStateOf("9 months") }

    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(scrollState)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Dynamic Ticker Tape
        val dynamicTicker = remember(mandiPrices, isKannada) {
            if (mandiPrices.isNotEmpty()) {
                mandiPrices.take(6).joinToString(" :: ") { item ->
                    val name = if (isKannada) item.cropNameKn else item.cropNameEn
                    "${item.market.uppercase()} ${name.uppercase()}: ₹${item.price} (${item.change})"
                }
            } else if (isKannada) {
                "ಹಾವೇರಿ APMC ಭತ್ತ: ₹2,180 (+₹40) :: ಮುಧೋಳ ಕಬ್ಬು: ₹3,100 (+₹50)"
            } else {
                "HAVERI APMC PADDY: ₹2,180 (+₹40) :: MUDHOL CANE: ₹3,100 (+₹50)"
            }
        }
        MarqueeTicker(text = dynamicTicker)

        // Top Header Card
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
                        Icon(Icons.Default.Storefront, contentDescription = null, tint = TolInk, modifier = Modifier.size(18.dp))
                    }
                    Column {
                        Text(
                            text = if (isKannada) "ಮಾರುಕಟ್ಟೆ & ಮಂಡಿ ದರಗಳು" else "APMC Mandi & Markets",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = if (isKannada) "ಹಾವೇರಿ & ದಾವಣಗೆರೆ ಮಂಡಿ ದರ ಸೂಚ್ಯಂಕ" else "Haveri & Davangere Price Index",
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

        // Live APMC Mandi Rates Table
        RetroWindow(
            title = "APMC_LIVE_FEED.DAT",
            badgeText = "LIVE AGMARKNET",
            badgeColor = TolMint,
            headerColor = TolButter
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                mandiPrices.forEach { item ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                        color = Color.White
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = if (isKannada) item.cropNameKn else item.cropNameEn,
                                    style = MaterialTheme.typography.titleMedium,
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = TolInk
                                )
                                Text(
                                    text = "${item.variety} · ${item.market}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = TolInk.copy(alpha = 0.75f),
                                    fontSize = 12.sp
                                )
                            }

                            Column(
                                horizontalAlignment = Alignment.End,
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Text(
                                    text = "₹${item.price} / ${item.unit}",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = TolInk
                                )
                                Text(
                                    text = item.change,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = if (item.isPositive) Color(0xFF2E7D32) else Color(0xFFC62828),
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }
                }
            }
        }

        // MSP Reference Card
        RetroWindow(
            title = "GOVT_MSP_BENCHMARKS.SYS",
            badgeText = "KHARIF 2024-25",
            badgeColor = TolLavender,
            headerColor = TolLavender
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Paddy (Common) MSP:", style = MaterialTheme.typography.bodyMedium, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurface)
                        Text("₹2,300 / qtl", style = MaterialTheme.typography.bodyMedium, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Paddy (Grade A) MSP:", style = MaterialTheme.typography.bodyMedium, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurface)
                        Text("₹2,320 / qtl", style = MaterialTheme.typography.bodyMedium, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Maize MSP:", style = MaterialTheme.typography.bodyMedium, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurface)
                        Text("₹2,225 / qtl", style = MaterialTheme.typography.bodyMedium, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = TolInk)
                    }

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(TolCream, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(8.dp)
                    ) {
                        Text(
                            text = if (isKannada)
                                "ಸೂಚನೆ: ಮಂಡಿಯಲ್ಲಿ ಎಂಎಸ್‌ಪಿಗಿಂತ ಕಡಿಮೆ ಬೆಲೆ ಇದ್ದರೆ, ಸರ್ಕಾರಿ ಖರೀದಿ ಕೇಂದ್ರಗಳಲ್ಲಿ ನೋಂದಾಯಿಸಿ."
                            else
                                "Statutory Note: If market price drops below MSP, register at APMC procurement portal for guaranteed price.",
                            style = MaterialTheme.typography.bodySmall,
                            fontSize = 12.sp,
                            lineHeight = 16.sp,
                            color = TolInk
                        )
                    }
            }
        }

        // Buyer Payment Reliability Tracker (Highlights 8-month delay warning!)
        RetroWindow(
            title = "BUYER_PAYMENT_TRACKER.LOG",
            badgeText = "DELAY WARNINGS",
            badgeColor = TolPink,
            headerColor = TolPeach
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = if (isKannada) "ಖರೀದಿದಾರರ ಪಾವತಿ ವಿಳಂಬ ಇತಿಹಾಸ (ಸ್ಥಳೀಯ ರೈತರ ವರದಿ)" else "Buyer Payment Delay History (Crowdsourced)",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )

                buyers.forEach { buyer ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                        color = if (buyer.isSevereDelay) TolPink.copy(alpha = 0.4f) else Color.White
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = buyer.name,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = TolInk
                                )
                                Text(
                                    text = "Avg Delay: ${buyer.avgDelay} · Rating: ${buyer.rating}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (buyer.isSevereDelay) Color(0xFFC62828) else TolInk.copy(alpha = 0.75f),
                                    fontSize = 12.sp,
                                    fontWeight = if (buyer.isSevereDelay) FontWeight.Bold else FontWeight.Normal
                                )
                            }

                            Box(
                                modifier = Modifier
                                    .background(
                                        if (buyer.isSevereDelay) TolPink else TolMint,
                                        RoundedCornerShape(3.dp)
                                    )
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 7.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = if (isKannada) buyer.reliabilityKn else buyer.reliabilityEn,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 10.sp,
                                    color = TolInk
                                )
                            }
                        }
                    }
                }

                RetroButton(
                    text = if (isKannada) "ಖರೀದಿದಾರರ ವಿಳಂಬ ವರದಿ ಮಾಡಿ" else "Report Buyer Payment Delay",
                    onClick = { showReportDialog = true },
                    backgroundColor = TolPeach,
                    modifier = Modifier.fillMaxWidth().testTag("report_delay_btn"),
                    leadingIcon = Icons.Default.ReportProblem
                )
            }
        }

        Spacer(modifier = Modifier.height(50.dp))
    }

    // Report Dialog
    if (showReportDialog) {
        AlertDialog(
            onDismissRequest = { showReportDialog = false },
            title = {
                Text("Report Buyer Payment Delay", fontWeight = FontWeight.Bold, color = TolInk)
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Select Buyer / Mill:", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = selectedBuyerToReport,
                        onValueChange = { selectedBuyerToReport = it },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    Text("Reported Delay Duration:", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = reportedDelayText,
                        onValueChange = { reportedDelayText = it },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        repository.reportBuyerDelay(selectedBuyerToReport)
                        showReportDialog = false
                        Toast.makeText(context, "Report filed for $selectedBuyerToReport. Updated community delay log.", Toast.LENGTH_SHORT).show()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = TolCoral)
                ) {
                    Text("Submit Report", color = TolInk, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                OutlinedButton(onClick = { showReportDialog = false }) {
                    Text("Cancel", color = TolInk)
                }
            },
            containerColor = TolCream
        )
    }
}
