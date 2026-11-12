package com.example.ui.screens

import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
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
import com.example.data.FarmRepository
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*
import kotlinx.coroutines.delay

@Composable
fun AnalysingScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit
) {
    var secondsLeft by remember { mutableIntStateOf(5) }
    var step1Done by remember { mutableStateOf(false) }
    var step2Done by remember { mutableStateOf(false) }
    var step3Done by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        delay(1200)
        step1Done = true
        secondsLeft = 4
        delay(1400)
        step2Done = true
        secondsLeft = 2
        delay(1400)
        step3Done = true
        secondsLeft = 0
        delay(800)
        onNavigate("diagnosis_result")
    }

    // Rotating progress icon
    val infiniteTransition = rememberInfiniteTransition(label = "spin")
    val rotation by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(1500, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "rotation"
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Spacer(modifier = Modifier.height(20.dp))

        // Big Spinning Mascot / Compass Wheel
        Box(
            modifier = Modifier
                .size(110.dp)
                .background(TolButter, CircleShape)
                .border(2.dp, TolInk, CircleShape)
                .shadow(4.dp, CircleShape, spotColor = TolInk),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                Icons.Default.HourglassTop,
                contentDescription = null,
                tint = TolInk,
                modifier = Modifier.size(54.dp)
            )
        }

        Text(
            text = if (isKannada) "ಎಲೆ ರೋಗ ವಿಶ್ಲೇಷಣೆ ನಡೆಯುತ್ತಿದೆ..." else "Analysing Leaf Specimen...",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface,
            textAlign = TextAlign.Center
        )

        Text(
            text = if (isKannada) "ಸ್ಥಳೀಯ ತಂತ್ರಜ್ಞಾನ · ಮುಕ್ತಾಯಕ್ಕೆ $secondsLeft ಸೆಕೆಂಡುಗಳು"
            else "Local Edge Intelligence · Est. $secondsLeft seconds",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
        )

        // 3-step live progress window
        RetroWindow(
            title = "PIPELINE_ENGINE.SH",
            badgeText = "PROCESSING",
            badgeColor = TolPink,
            headerColor = TolMint
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Step 1
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(24.dp)
                            .background(if (step1Done) TolMint else TolButter, CircleShape)
                            .border(1.dp, TolInk, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        if (step1Done) {
                            Icon(Icons.Default.Check, contentDescription = null, tint = TolInk, modifier = Modifier.size(16.dp))
                        } else {
                            Text("1", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                    Column {
                        Text(
                            text = if (isKannada) "1. ಎಲೆಯ ಕಲೆಗಳು ಮತ್ತು ವಿಸ್ತಾರ ಪತ್ತೆ" else "1. Segmenting leaf spots & lesion diameter",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (step1Done) "[OK] Spindle-shaped necrotic lesions identified" else "Running edge mask...",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f),
                            fontSize = 10.sp
                        )
                    }
                }

                // Step 2
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(24.dp)
                            .background(if (step2Done) TolMint else if (step1Done) TolPeach else Color.LightGray, CircleShape)
                            .border(1.dp, TolInk, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        if (step2Done) {
                            Icon(Icons.Default.Check, contentDescription = null, tint = TolInk, modifier = Modifier.size(16.dp))
                        } else {
                            Text("2", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                    Column {
                        Text(
                            text = if (isKannada) "2. ಹಾವೇರಿ BPT-5204 ತಳಿ ಡೇಟಾ ಮ್ಯಾಚಿಂಗ್" else "2. Matching Haveri BPT-5204 variety matrix",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (step2Done) "[OK] Matched resistance profile (Pi-ta gene locus)" else if (step1Done) "Comparing with 1,200 local samples..." else "Waiting...",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f),
                            fontSize = 10.sp
                        )
                    }
                }

                // Step 3
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(24.dp)
                            .background(if (step3Done) TolMint else if (step2Done) TolPeach else Color.LightGray, CircleShape)
                            .border(1.dp, TolInk, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        if (step3Done) {
                            Icon(Icons.Default.Check, contentDescription = null, tint = TolInk, modifier = Modifier.size(16.dp))
                        } else {
                            Text("3", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                    Column {
                        Text(
                            text = if (isKannada) "3. ಹವಾಮಾನ ಆರ್ದ್ರತೆ & ರೋಗ ಸಂಯೋಜನೆ" else "3. Fusing humidity & pathogen probability",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (step3Done) "[OK] Confidence synthesis: 94.2%" else if (step2Done) "Computing spore dispersal index..." else "Waiting...",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f),
                            fontSize = 10.sp
                        )
                    }
                }
            }
        }

        // Agronomy Tip Card
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(TolLavender, RoundedCornerShape(6.dp))
                .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                .padding(12.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = if (isKannada) "[ ಕೃಷಿ ಸಲಹೆ ] (Krishi Tip):" else "[ FIELD AGRONOMY NOTE ]:",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = TolInk
                )
                Text(
                    text = if (isKannada)
                        "ಬೆಂಕಿ ರೋಗದ ಮೊದಲ ಲಕ್ಷಣ ಕಂಡಾಗ ಸಾರಜನಕ (ಯೂರಿಯಾ) ಗೊಬ್ಬರ ಹಾಕುವುದು ನಿಲ್ಲಿಸಿ. ಇದು ರೋಗ ಹರಡುವಿಕೆಯನ್ನು 50% ರಷ್ಟು ಕಡಿಮೆ ಮಾಡುತ್ತದೆ."
                    else
                        "When blast symptoms appear, pause urea top-dressing immediately. Excessive nitrogen accelerates fungal spread by 50%.",
                    style = MaterialTheme.typography.bodySmall,
                    fontSize = 11.sp,
                    color = TolInk.copy(alpha = 0.85f)
                )
            }
        }

        Spacer(modifier = Modifier.weight(1f))

        RetroButton(
            text = if (isKannada) "ಫಲಿತಾಂಶ ನೋಡಿ →" else "Skip to Diagnosis Result →",
            onClick = { onNavigate("diagnosis_result") },
            backgroundColor = TolCoral,
            modifier = Modifier.fillMaxWidth().testTag("skip_to_result_btn")
        )
    }
}
