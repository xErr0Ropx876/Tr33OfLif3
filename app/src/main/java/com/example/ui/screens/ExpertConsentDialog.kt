package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExpertConsentDialog(
    isKannada: Boolean,
    onDismiss: () -> Unit,
    onConfirm: (clinicalConsent: Boolean, evaluationConsent: Boolean) -> Unit
) {
    var clinicalConsent by remember { mutableStateOf(true) }
    var evaluationConsent by remember { mutableStateOf(false) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = TolCream,
        dragHandle = {
            Box(
                modifier = Modifier
                    .padding(vertical = 8.dp)
                    .width(48.dp)
                    .height(4.dp)
                    .background(TolInk, RoundedCornerShape(2.dp))
            )
        }
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(Icons.Default.VerifiedUser, contentDescription = null, tint = TolInk, modifier = Modifier.size(18.dp))
                Text(
                    text = if (isKannada) "UAS ಕೃಷಿ ತಜ್ಞರ ಪರಿಶೀಲನೆ ಸಮ್ಮತಿ" else "UAS Agronomist Case Escalation",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = TolInk
                )
            }

            RetroWindow(
                title = "PRIVACY_CONSENT.SYS",
                badgeText = "EXPLICIT OPT-IN",
                badgeColor = TolMint,
                headerColor = TolMint
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = clinicalConsent,
                            onCheckedChange = { clinicalConsent = it },
                            modifier = Modifier.testTag("clinical_consent_checkbox")
                        )
                        Text(
                            text = if (isKannada)
                                "(ಅಗತ್ಯ) ಈ ರೋಗನಿರ್ಣಯ ಮತ್ತು ಬೆಳೆ ವಿವರಗಳನ್ನು UAS ತಜ್ಞರಿಗೆ ಕಳುಹಿಸಲು ನಾನು ಸಮ್ಮತಿಸುತ್ತೇನೆ."
                            else
                                "(Required) Share this diagnosis summary & metadata with verified UAS clinical reviewers.",
                            fontSize = 11.sp,
                            color = TolInk
                        )
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = evaluationConsent,
                            onCheckedChange = { evaluationConsent = it },
                            modifier = Modifier.testTag("eval_consent_checkbox")
                        )
                        Text(
                            text = if (isKannada)
                                "(ಐಚ್ಛಿಕ) ಗುರುತು ರಹಿತ ಮಾದರಿಗಳನ್ನು ಮಾದರಿ ಸುಧಾರಣೆಗೆ ಬಳಸಲು ಸಮ್ಮತಿಸುತ್ತೇನೆ."
                            else
                                "(Optional) Allow de-identified data use for agronomy quality evaluation (separate opt-in).",
                            fontSize = 11.sp,
                            color = TolInk
                        )
                    }
                }
            }

            RetroButton(
                text = if (isKannada) "ಸಮ್ಮತಿಸಿ ತಜ್ಞರಿಗೆ ಕಳುಹಿಸಿ" else "Confirm & Submit to UAS Expert",
                onClick = { if (clinicalConsent) onConfirm(true, evaluationConsent) },
                backgroundColor = if (clinicalConsent) TolCoral else Color.LightGray,
                modifier = Modifier.fillMaxWidth(),
                leadingIcon = Icons.Default.Lock,
                testTag = "allow_send_expert_btn"
            )

            RetroButton(
                text = if (isKannada) "ರದ್ದುಮಾಡಿ" else "Cancel",
                onClick = onDismiss,
                backgroundColor = Color.White,
                modifier = Modifier.fillMaxWidth(),
                testTag = "cancel_expert_btn"
            )

            Spacer(Modifier.height(20.dp))
        }
    }
}
