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
import androidx.compose.runtime.Composable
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

@Composable
fun ScenarioCompareScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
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
            color = TolLavender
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
                            text = if (isKannada) "ಸನ್ನಿವೇಶ ಹೋಲಿಕೆ" else "Scenario Compare",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = if (isKannada) "ಜುಲೈ ಕೊರತೆ ಪರಿಹಾರ ತಂತ್ರಗಳು" else "July Gap Resolution Engine",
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

        Text(
            text = if (isKannada)
                "ನಿಮ್ಮ ಜುಲೈ ತಿಂಗಳ ₹12,400 ಕೊರತೆಯನ್ನು ನಿವಾರಿಸಲು ಈ 3 ಪರ್ಯಾಯ ಸನ್ನಿವೇಶಗಳನ್ನು ಪರಿಶೀಲಿಸಿ:"
            else
                "Compare 3 simulated strategies to resolve your July ₹12,400 liquidity bottleneck:",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.8f)
        )

        // Scenario A: Baseline (Current)
        RetroWindow(
            title = "SCENARIO_A.DAT · CURRENT BASELINE",
            badgeText = "CURRENT PLAN",
            badgeColor = TolButter,
            headerColor = TolButter
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = "Status Quo: Sugarcane + Paddy + Dairy",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "• July Gap: -₹12,400 (High stress during DAP/Urea purchase)\n• Annual Net Profit: ₹1,42,800\n• Risk: 65% concentration in late-paying sugarcane",
                    style = MaterialTheme.typography.bodySmall,
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }

        // Scenario B: Tomato / Pulse Intercrop (Recommended)
        RetroWindow(
            title = "SCENARIO_B.SIM · INTERCROP PULSE",
            badgeText = "RECOMMENDED (+₹28k)",
            badgeColor = TolMint,
            headerColor = TolMint
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "Add 0.5 Acre Short-duration Tomato / Moong Intercrop",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "• July Gap: ELIMINATED (₹0 deficit) via early June harvest\n• Annual Net Profit: ₹1,70,800 (+₹28,000 gain)\n• Soil Benefit: Fixes atmospheric nitrogen, cuts fertilizer need by 15%",
                    style = MaterialTheme.typography.bodySmall,
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurface
                )

                RetroButton(
                    text = if (isKannada) "ಈ ಸನ್ನಿವೇಶ ಅನ್ವಯಿಸಿ (Apply Scenario B)" else "Apply Scenario B to Plan",
                    onClick = {
                        Toast.makeText(context, "Scenario B applied! July cash deficit resolved.", Toast.LENGTH_LONG).show()
                        onNavigate("plan")
                    },
                    backgroundColor = TolCoral,
                    modifier = Modifier.fillMaxWidth().testTag("apply_scenario_b_btn"),
                    leadingIcon = Icons.Default.CheckCircle
                )
            }
        }

        // Scenario C: eNAM Direct DBT Transition
        RetroWindow(
            title = "SCENARIO_C.SIM · eNAM DIRECT",
            badgeText = "FASTER PAY",
            badgeColor = TolLavender,
            headerColor = TolPeach
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "Shift Paddy Trade to eNAM (15-Day Bank DBT)",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "• Payment delay reduced from 8 months (private mills) to 15 days\n• Annual Net Profit: ₹1,48,200\n• KCC Interest Savings: ₹5,400 saved from reduced borrowing",
                    style = MaterialTheme.typography.bodySmall,
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurface
                )

                RetroButton(
                    text = if (isKannada) "ಸನ್ನಿವೇಶ C ಅನ್ವಯಿಸಿ" else "Apply Scenario C",
                    onClick = {
                        Toast.makeText(context, "Scenario C applied to payment timelines.", Toast.LENGTH_SHORT).show()
                        onNavigate("plan")
                    },
                    backgroundColor = TolButter,
                    modifier = Modifier.fillMaxWidth().testTag("apply_scenario_c_btn")
                )
            }
        }

        Spacer(modifier = Modifier.height(40.dp))
    }
}
