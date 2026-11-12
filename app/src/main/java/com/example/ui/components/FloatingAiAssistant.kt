package com.example.ui.components

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.speech.tts.TextToSpeech
import androidx.compose.animation.*
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.*
import java.util.Locale
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun FloatingAiAssistant(
    currentScreen: String,
    isKannada: Boolean,
    onNavigate: (String) -> Unit
) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val density = LocalDensity.current
    val configuration = LocalConfiguration.current
    val coroutineScope = rememberCoroutineScope()

    var isExpanded by remember { mutableStateOf(false) }
    var assistantSpeech by remember { mutableStateOf("") }
    var isListening by remember { mutableStateOf(false) }

    // Position coordinates for dragging
    // Animatable offsetX allows continuous smooth spring snap to the left or right screen edge on drop
    val offsetXAnim = remember { Animatable(0f) }
    var offsetY by remember { mutableFloatStateOf(0f) }
    var isDragging by remember { mutableStateOf(false) }

    // Idle state: sinks into the edge so only ~10% is visible
    var isIdle by remember { mutableStateOf(false) }
    var lastInteractionTime by remember { mutableLongStateOf(System.currentTimeMillis()) }

    // Automatically transition to idle sunken state after 3 seconds of inactivity
    LaunchedEffect(lastInteractionTime, isExpanded, isDragging, currentScreen) {
        if (!isExpanded && !isDragging) {
            delay(3000L)
            isIdle = true
        } else {
            isIdle = false
        }
    }

    val scale by animateFloatAsState(
        targetValue = if (isDragging) 1.25f else 1.0f,
        animationSpec = spring(),
        label = "assistantScale"
    )

    // Calculate maximum drag boundaries so assistant docks perfectly at screen edges
    // Button width: 58dp, padding: 16dp on each side
    val screenWidthPx = with(density) { configuration.screenWidthDp.dp.toPx() }
    val screenHeightPx = with(density) { configuration.screenHeightDp.dp.toPx() }
    val minOffsetX = -with(density) { (configuration.screenWidthDp.dp - 90.dp).toPx() }
    val maxOffsetX = 0f
    val minOffsetY = -screenHeightPx + with(density) { 150.dp.toPx() }
    val maxOffsetY = 0f

    // Determines whether assistant is currently closer to the left edge or right edge
    val isDockedOnLeft by remember {
        derivedStateOf { offsetXAnim.value < minOffsetX / 2f }
    }

    // Distance to sink into the edge so only ~10% (approx 6dp) remains visible
    // 16dp padding + 52dp (90% of 58dp) = 68dp
    val sinkDistancePx = with(density) { 68.dp.toPx() }

    // Smooth spring animation for the sunken offset
    val sinkOffsetAnim by animateFloatAsState(
        targetValue = if (isIdle && !isDragging && !isExpanded) {
            if (isDockedOnLeft) -sinkDistancePx else sinkDistancePx
        } else {
            0f
        },
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMediumLow
        ),
        label = "sinkOffset"
    )

    fun triggerVibration() {
        try {
            val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator?.vibrate(VibrationEffect.createOneShot(120, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator?.vibrate(120)
            }
        } catch (_: Exception) {}
    }

    // TTS engine for farmer voice assistance
    var tts by remember { mutableStateOf<TextToSpeech?>(null) }
    DisposableEffect(context) {
        var speech: TextToSpeech? = null
        speech = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                speech?.language = Locale("kn", "IN")
            }
        }
        tts = speech
        onDispose {
            speech?.stop()
            speech?.shutdown()
        }
    }

    fun speak(text: String) {
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "assistant_voice")
    }

    // Contextual guidance based on current screen
    val contextualTipEn = when (currentScreen) {
        "home" -> "Namaskara! I am your Krishi Guide. Tap 'Scan Leaf' to check disease, or check July cash flow."
        "scan" -> "Aim leaf in the frame. Capture 3 angles: Upper, Canopy, and Underside for 94% accuracy."
        "plan" -> "Here is your 12-month farm budget. Notice the ₹12,400 July gap during fertilizer purchase."
        "market" -> "Haveri mandi paddy rate is ₹2,180/qtl (+₹40 today). Compare with Davangere and Mudhol."
        "alerts" -> "Heavy rainfall warning active in Haveri. Delay spraying for 2 days to prevent runoff."
        "expert" -> "Welcome Dr. Meena! 4 high-urgency pathogen escalations pending in Haveri cluster."
        else -> "How can I help your farm today?"
    }

    val contextualTipKn = when (currentScreen) {
        "home" -> "ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಕೃಷಿ ಸಹಾಯಕ. ಎಲೆ ಸ್ಕ್ಯಾನ್ ಮಾಡಲು ಅಥವಾ ಜುಲೈ ಹಣಕಾಸು ಕೊರತೆ ಪರಿಶೀಲಿಸಲು ನಾನು ಮಾರ್ಗದರ್ಶನ ನೀಡುತ್ತೇನೆ."
        "scan" -> "ಎಲೆಯನ್ನು ಚೌಕಟ್ಟಿನಲ್ಲಿರಿಸಿ. ಮೇಲ್ಭಾಗ, ಮುಂಭಾಗ ಮತ್ತು ಹಿಂಭಾಗ 3 ಕೋನಗಳಲ್ಲಿ ಫೋಟೋ ತೆಗೆಯಿರಿ."
        "plan" -> "ನಿಮ್ಮ 12 ತಿಂಗಳ ಕೃಷಿ ಯೋಜನೆ. ಜುಲೈನಲ್ಲಿ ಗೊಬ್ಬರ ಖರೀದಿಗೆ ₹12,400 ಕೊರತೆ ಎದುರಾಗಲಿದೆ."
        "market" -> "ಹಾವೇರಿ ಮಂಡಿಯಲ್ಲಿ ಭತ್ತದ ದರ ಕ್ವಿಂಟಾಲ್‌ಗೆ ₹2,180. ದಾವಣಗೆರೆ ಮತ್ತು ಮುಧೋಳ ದರ ಹೋಲಿಸಿ."
        "alerts" -> "ಹಾವೇರಿಯಲ್ಲಿ ಭಾರಿ ಮಳೆ ಮುನ್ಸೂಚನೆ. ಕೀಟನಾಶಕ ಸಿಂಪಡಣೆಯನ್ನು 2 ದಿನ ಮುಂದೂಡಿ."
        "expert" -> "ಡಾ. ಮೀನಾ ರವರಿಗೆ ಸ್ವಾಗತ. ಹಾವೇರಿ ವಿಭಾಗದಲ್ಲಿ 4 ತುರ್ತು ರೋಗ ಪರಿಶೀಲನೆಗಳು ಕಾಯುತ್ತಿವೆ."
        else -> "ಇಂದು ನಿಮ್ಮ ಕೃಷಿಗೆ ನಾನು ಹೇಗೆ ನೆರವಾಗಲಿ?"
    }

    val currentAdvice = if (isKannada) contextualTipKn else contextualTipEn

    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(bottom = 76.dp, end = 16.dp),
        contentAlignment = Alignment.BottomEnd
    ) {
        Column(
            modifier = Modifier
                .offset { IntOffset((offsetXAnim.value + sinkOffsetAnim).roundToInt(), offsetY.roundToInt()) },
            horizontalAlignment = if (isDockedOnLeft) Alignment.Start else Alignment.End,
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            // Expanded Dialog / Assistance Bubble
            AnimatedVisibility(
                visible = isExpanded,
                enter = fadeIn() + expandVertically(),
                exit = fadeOut() + shrinkVertically()
            ) {
                Card(
                    modifier = Modifier
                        .widthIn(max = 310.dp)
                        .border(1.5.dp, TolInk, RoundedCornerShape(8.dp))
                        .shadow(4.dp, RoundedCornerShape(8.dp), spotColor = TolInk),
                    colors = CardDefaults.cardColors(containerColor = TolButter),
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(24.dp)
                                        .background(TolCoral, RoundedCornerShape(4.dp))
                                        .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.SmartToy,
                                        contentDescription = null,
                                        tint = TolInk,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                                Text(
                                    text = if (isKannada) "ಕೃಷಿ AI ಸಹಾಯಕ" else "Krishi AI Guide",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = TolInk
                                )
                            }
                            IconButton(
                                onClick = { isExpanded = false },
                                modifier = Modifier.size(24.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Close,
                                    contentDescription = "Close",
                                    tint = TolInk,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }

                        // Drag hint banner explaining the automatic edge drop
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, TolInk.copy(alpha = 0.5f), RoundedCornerShape(4.dp)),
                            color = Color.White.copy(alpha = 0.8f)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(Icons.Default.TouchApp, contentDescription = null, tint = TolInk, modifier = Modifier.size(14.dp))
                                Text(
                                    text = if (isKannada)
                                        "[ಸನ್ನೆ] ಒತ್ತಿ ಹಿಡಿದು ಸರಿಸಿ, ಬಿಟ್ಟಾಗ ಪಕ್ಕದ ಅಂಚಿಗೆ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ"
                                    else
                                        "[GESTURE] Long press and drag. Drops automatically at the nearest screen edge",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = TolInk
                                )
                            }
                        }

                        Text(
                            text = if (assistantSpeech.isNotEmpty()) assistantSpeech else currentAdvice,
                            style = MaterialTheme.typography.bodyMedium,
                            color = TolInk,
                            lineHeight = 18.sp
                        )

                        // Quick Navigation & Voice Actions
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            // Listen Audio button
                            Button(
                                onClick = { speak(if (assistantSpeech.isNotEmpty()) assistantSpeech else currentAdvice) },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(36.dp)
                                    .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                                colors = ButtonDefaults.buttonColors(containerColor = TolMint, contentColor = TolInk),
                                shape = RoundedCornerShape(4.dp),
                                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 2.dp)
                            ) {
                                Icon(Icons.Default.VolumeUp, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(if (isKannada) "ಧ್ವನಿ ಕೇಳಿ" else "Speak", style = MaterialTheme.typography.labelSmall)
                            }

                            // Interactive Mic button
                            Button(
                                onClick = {
                                    isListening = !isListening
                                    if (isListening) {
                                        assistantSpeech = if (isKannada)
                                            "ಕೇಳಿಸಿಕೊಳ್ಳಲಾಗುತ್ತಿದೆ... 'ಸ್ಕ್ಯಾನ್ ಮಾಡಿ' ಅಥವಾ 'ಬೆಲೆ ಎಷ್ಟಿದೆ' ಎಂದು ಕೇಳಿ."
                                        else
                                            "Listening... Try asking 'Take me to scan' or 'What is the price?'"
                                    } else {
                                        assistantSpeech = if (isKannada)
                                            "ಭತ್ತದ ಎಲೆಯಲ್ಲಿ ಬೆಂಕಿ ರೋಗ ಶಂಕೆಯಿದೆ. ಈಗಲೇ ಕ್ಯಾಮೆರಾ ತೆರೆಯಿರಿ!"
                                        else
                                            "Navigating to Leaf Camera for blast verification."
                                        onNavigate("scan")
                                    }
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(36.dp)
                                    .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (isListening) TolCoral else TolPeach,
                                    contentColor = TolInk
                                ),
                                shape = RoundedCornerShape(4.dp),
                                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 2.dp)
                            ) {
                                Icon(
                                    imageVector = if (isListening) Icons.Default.MicOff else Icons.Default.Mic,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = if (isListening) (if (isKannada) "ನಿಲ್ಲಿಸಿ" else "Stop") else (if (isKannada) "ಮಾತನಾಡಿ" else "Mic"),
                                    style = MaterialTheme.typography.labelSmall
                                )
                            }
                        }

                        // Quick Screen Shortcut Badges
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            AssistChip(
                                onClick = { onNavigate("scan"); isExpanded = false },
                                label = { Text(if (isKannada) "ಸ್ಕ್ಯಾನ್" else "Scan", style = MaterialTheme.typography.labelSmall) }
                            )
                            AssistChip(
                                onClick = { onNavigate("plan"); isExpanded = false },
                                label = { Text(if (isKannada) "ಯೋಜನೆ" else "Plan", style = MaterialTheme.typography.labelSmall) }
                            )
                            AssistChip(
                                onClick = { onNavigate("market"); isExpanded = false },
                                label = { Text(if (isKannada) "ಮಂಡಿ" else "Market", style = MaterialTheme.typography.labelSmall) }
                            )
                        }
                    }
                }
            }

            // Dragging feedback badge
            if (isDragging) {
                Box(
                    modifier = Modifier
                        .background(TolPeach, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = if (isKannada) "[ ಅಂಚಿಗೆ ಸರಿಸಿ ಬಿಡಿ ]" else "[ DRAG & DROP TO EDGE ]",
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Bold,
                        color = TolInk
                    )
                }
            }

            // Floating Mascot Button with Long-Press Drag Gesture & Automatic Edge Snap
            Box(
                modifier = Modifier
                    .scale(scale)
                    .size(58.dp)
                    .border(
                        width = if (isDragging) 2.5.dp else 1.5.dp,
                        color = if (isDragging) TolCoral else TolInk,
                        shape = CircleShape
                    )
                    .shadow(
                        elevation = if (isDragging) 10.dp else 4.dp,
                        shape = CircleShape,
                        spotColor = TolInk
                    )
                    .background(if (isDragging) TolPeach else TolCoral, CircleShape)
                    .pointerInput(Unit) {
                        detectDragGesturesAfterLongPress(
                            onDragStart = {
                                isDragging = true
                                isIdle = false
                                lastInteractionTime = System.currentTimeMillis()
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                triggerVibration()
                            },
                            onDrag = { change, dragAmount ->
                                change.consume()
                                isIdle = false
                                lastInteractionTime = System.currentTimeMillis()
                                coroutineScope.launch {
                                    val newX = (offsetXAnim.value + dragAmount.x).coerceIn(minOffsetX, maxOffsetX)
                                    offsetXAnim.snapTo(newX)
                                }
                                offsetY = (offsetY + dragAmount.y).coerceIn(minOffsetY, maxOffsetY)
                            },
                            onDragEnd = {
                                isDragging = false
                                isIdle = false
                                lastInteractionTime = System.currentTimeMillis()
                                // CRITICAL: Always drop cleanly at the nearest side edge, never anywhere in between!
                                val targetX = if (offsetXAnim.value < minOffsetX / 2f) minOffsetX else 0f
                                coroutineScope.launch {
                                    offsetXAnim.animateTo(
                                        targetValue = targetX,
                                        animationSpec = spring(
                                            dampingRatio = Spring.DampingRatioMediumBouncy,
                                            stiffness = Spring.StiffnessMediumLow
                                        )
                                    )
                                }
                            },
                            onDragCancel = {
                                isDragging = false
                                isIdle = false
                                lastInteractionTime = System.currentTimeMillis()
                                val targetX = if (offsetXAnim.value < minOffsetX / 2f) minOffsetX else 0f
                                coroutineScope.launch {
                                    offsetXAnim.animateTo(
                                        targetValue = targetX,
                                        animationSpec = spring(
                                            dampingRatio = Spring.DampingRatioMediumBouncy,
                                            stiffness = Spring.StiffnessMediumLow
                                        )
                                    )
                                }
                            }
                        )
                    }
                    .clickable {
                        if (!isDragging) {
                            if (isIdle) {
                                // Touching the 10% visible peek tab immediately brings it out to full view!
                                isIdle = false
                                lastInteractionTime = System.currentTimeMillis()
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                triggerVibration()
                            } else {
                                // Already visible, toggle expanded assistant dialog
                                isExpanded = !isExpanded
                                lastInteractionTime = System.currentTimeMillis()
                            }
                        }
                    }
                    .testTag("floating_ai_assistant_btn"),
                contentAlignment = Alignment.Center
            ) {
                if (isIdle) {
                    // Small peeking indicator when 90% sunken in the edge (only 10% visible)
                    Icon(
                        imageVector = if (isDockedOnLeft) Icons.Default.ChevronRight else Icons.Default.ChevronLeft,
                        contentDescription = "AI Assistant Peek Tab (Tap to open)",
                        tint = TolInk,
                        modifier = Modifier.size(24.dp)
                    )
                } else {
                    Icon(
                        imageVector = if (isDragging) Icons.Default.OpenWith else Icons.Default.Psychology,
                        contentDescription = "AI Farmer Assistant (Long press to drag, drops at edge)",
                        tint = TolInk,
                        modifier = Modifier.size(32.dp)
                    )
                }
            }
        }
    }
}
