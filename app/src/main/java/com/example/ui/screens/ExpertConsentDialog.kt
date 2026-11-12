package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
    onConfirm: () -> Unit
) {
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
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Verified Pathologist Triage Tag
            Box(
                modifier = Modifier
                    .background(TolButter, RoundedCornerShape(4.dp))
                    .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                    .padding(horizontal = 8.dp, vertical = 4.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Default.VerifiedUser, contentDescription = null, tint = TolInk, modifier = Modifier.size(16.dp))
                    Text(
                        text = "VERIFIED PATHOLOGIST TRIAGE",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = TolInk,
                        fontSize = 10.sp
                    )
                }
            }

            // Title
            Column {
                Text(
                    text = if (isKannada) "ತಜ್ಞರಿಗೆ ಕಳುಹಿಸುವುದೇ?" else "Send to an expert?",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = TolInk
                )
                Text(
                    text = if (isKannada)
                        "ಕೃಷಿ ವಿಜ್ಞಾನಿಗಳು ಶೀಘ್ರದಲ್ಲೇ ಪರಿಶೀಲಿಸುತ್ತಾರೆ. ತುರ್ತು ಪ್ರಕರಣಗಳಿಗೆ ಆದ್ಯತೆ ನೀಡಲಾಗುತ್ತದೆ."
                    else
                        "A verified scientist will respond soon. Urgent cases are prioritised.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TolInk.copy(alpha = 0.8f)
                )
            }

            // Window: PRIVACY PROTOCOL
            RetroWindow(
                title = "PRIVACY_PROTOCOL.DAT",
                badgeText = "E2EE ACTIVE",
                badgeColor = TolMint,
                headerColor = TolMint
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.Top,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(28.dp)
                                .background(Color.White, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Default.Lock, contentDescription = null, tint = TolInk, modifier = Modifier.size(16.dp))
                        }
                        Column {
                            Text(
                                text = "Local phone encryption:",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                            Text(
                                text = "Photos are encrypted before leaving device, directed solely to a matched agri-scientist.",
                                style = MaterialTheme.typography.bodySmall,
                                fontSize = 10.sp,
                                color = TolInk.copy(alpha = 0.85f)
                            )
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.Top,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(28.dp)
                                .background(Color.White, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Default.VisibilityOff, contentDescription = null, tint = TolInk, modifier = Modifier.size(16.dp))
                        }
                        Column {
                            Text(
                                text = "Zero cloud archival:",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                            Text(
                                text = "Photos stay encrypted. Only your matched expert can open them. They expire automatically after review.",
                                style = MaterialTheme.typography.bodySmall,
                                fontSize = 10.sp,
                                color = TolInk.copy(alpha = 0.85f)
                            )
                        }
                    }

                    // Relay Diagram Box
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color.White, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Box(
                                modifier = Modifier
                                    .background(TolCream, RoundedCornerShape(3.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text("AES-256", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = TolInk)
                            }

                            Box(
                                modifier = Modifier
                                    .background(TolPeach, RoundedCornerShape(3.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text("ENCRYPTED RELAY · EXPIRES IN 24H", fontSize = 8.sp, fontWeight = FontWeight.Bold, color = TolInk)
                            }

                            Box(
                                modifier = Modifier
                                    .background(TolMint, RoundedCornerShape(3.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text("EXPERT", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = TolInk)
                            }
                        }
                    }
                }
            }

            // Window: DATA DISCLOSURE SPECIFICATION
            RetroWindow(
                title = "DATA DISCLOSURE SPECIFICATION",
                badgeText = "AUDIT V2",
                badgeColor = TolLavender,
                headerColor = TolLavender
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(TolMint.copy(alpha = 0.5f), RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Default.Check, contentDescription = null, tint = Color(0xFF1B5E20), modifier = Modifier.size(16.dp))
                            Text("Leaf photos (encrypted)", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = TolInk)
                        }
                    }

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(TolMint.copy(alpha = 0.5f), RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Default.Check, contentDescription = null, tint = Color(0xFF1B5E20), modifier = Modifier.size(16.dp))
                            Text("AI analysis signals & 94% score", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = TolInk)
                        }
                    }

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(TolButter, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Default.Close, contentDescription = null, tint = Color(0xFFC62828), modifier = Modifier.size(16.dp))
                            Text("Name, phone, land survey # (NEVER)", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = Color(0xFFC62828))
                        }
                    }
                }
            }

            // Buttons
            RetroButton(
                text = if (isKannada) "ALLOW & SEND TO EXPERT (ತಜ್ಞರಿಗೆ ಕಳುಹಿಸಿ)" else "ALLOW & SEND TO EXPERT",
                onClick = onConfirm,
                backgroundColor = TolCoral,
                modifier = Modifier.fillMaxWidth().testTag("allow_send_expert_btn"),
                leadingIcon = Icons.Default.Lock
            )

            RetroButton(
                text = if (isKannada) "CANCEL & RETURN TO HOME (ರದ್ದುಮಾಡಿ)" else "CANCEL & RETURN TO HOME",
                onClick = onDismiss,
                backgroundColor = Color.White,
                modifier = Modifier.fillMaxWidth().testTag("cancel_expert_btn")
            )

            Spacer(modifier = Modifier.height(24.dp))
        }
    }
}
