package com.example.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.*
import kotlin.math.roundToInt

// Reusable Retro-OS Window Frame with 3 colored dots and titlebar
@Composable
fun RetroWindow(
    title: String,
    badgeText: String? = null,
    badgeColor: Color = TolMint,
    headerColor: Color = TolButter,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .border(1.dp, TolInk, RoundedCornerShape(6.dp))
            .shadow(3.dp, RoundedCornerShape(6.dp), spotColor = TolInk, ambientColor = TolInk)
            .clip(RoundedCornerShape(6.dp))
            .background(MaterialTheme.colorScheme.surface)
    ) {
        // Title Bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(headerColor)
                .border(1.dp, TolInk, RoundedCornerShape(topStart = 6.dp, topEnd = 6.dp))
                .padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(9.dp)
                        .background(TolCoral, CircleShape)
                        .border(1.dp, TolInk, CircleShape)
                )
                Box(
                    modifier = Modifier
                        .size(9.dp)
                        .background(TolButter, CircleShape)
                        .border(1.dp, TolInk, CircleShape)
                )
                Box(
                    modifier = Modifier
                        .size(9.dp)
                        .background(TolMint, CircleShape)
                        .border(1.dp, TolInk, CircleShape)
                )
                Spacer(modifier = Modifier.width(4.dp))
                Text(
                    text = title,
                    style = MaterialTheme.typography.labelMedium,
                    fontSize = 12.sp,
                    color = TolInk,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.8.sp
                )
            }
            if (badgeText != null) {
                Box(
                    modifier = Modifier
                        .background(badgeColor, RoundedCornerShape(3.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                        .padding(horizontal = 7.dp, vertical = 3.dp)
                ) {
                    Text(
                        text = badgeText,
                        style = MaterialTheme.typography.labelSmall,
                        fontSize = 11.sp,
                        color = TolInk,
                        fontWeight = FontWeight.Black
                    )
                }
            }
        }

        // Body Content
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp)
        ) {
            content()
        }
    }
}

// Animated Marquee Ticker Strip sliding continuously from left to right with slow movement
@Composable
fun MarqueeTicker(
    text: String,
    backgroundColor: Color = TolButter,
    textColor: Color = TolInk
) {
    var segmentWidthPx by remember { mutableFloatStateOf(800f) }

    // Slow and relaxed movement: ~35-40 pixels per second
    val durationMillis = remember(segmentWidthPx) {
        val calc = ((segmentWidthPx / 40f) * 1000f).toInt()
        calc.coerceIn(16000, 36000)
    }

    val infiniteTransition = rememberInfiniteTransition(label = "marqueeTicker")
    val animatedOffset by infiniteTransition.animateFloat(
        initialValue = -segmentWidthPx,
        targetValue = 0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "tickerOffset"
    )

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(backgroundColor, RoundedCornerShape(4.dp))
            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
            .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk)
            .clip(RoundedCornerShape(4.dp))
            .padding(vertical = 5.dp, horizontal = 4.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clipToBounds(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Left fixed retro ticker indicator
            Box(
                modifier = Modifier
                    .padding(end = 6.dp)
                    .background(TolInk, RoundedCornerShape(2.dp))
                    .padding(horizontal = 4.dp, vertical = 2.dp),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Default.PlayArrow,
                    contentDescription = "Ticker",
                    tint = backgroundColor,
                    modifier = Modifier.size(10.dp)
                )
            }

            // Animated row sliding smoothly from left to right
            Row(
                modifier = Modifier
                    .offset { IntOffset(animatedOffset.roundToInt(), 0) }
                    .onSizeChanged { size ->
                        if (size.width > 0) {
                            segmentWidthPx = (size.width / 3f).coerceAtLeast(100f)
                        }
                    },
                verticalAlignment = Alignment.CenterVertically
            ) {
                repeat(3) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(end = 24.dp)
                    ) {
                        Text(
                            text = ":: $text ",
                            style = MaterialTheme.typography.labelMedium,
                            color = textColor,
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 0.8.sp,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }
        }
    }
}

// Standard Icon Chip 28x28dp with 1px border
@Composable
fun IconChip(
    icon: ImageVector,
    backgroundColor: Color = TolCream,
    iconColor: Color = TolInk,
    size: Dp = 28.dp,
    contentDescription: String? = null
) {
    Box(
        modifier = Modifier
            .size(size)
            .background(backgroundColor, RoundedCornerShape(4.dp))
            .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = contentDescription,
            tint = iconColor,
            modifier = Modifier.size(18.dp)
        )
    }
}

// Retro Action Button with hard offset shadow
@Composable
fun RetroButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    backgroundColor: Color = TolCoral,
    textColor: Color = TolInk,
    icon: ImageVector? = null,
    leadingIcon: ImageVector? = null,
    testTag: String = "retro_button"
) {
    val displayIcon = leadingIcon ?: icon
    Button(
        onClick = onClick,
        modifier = modifier
            .testTag(testTag)
            .height(48.dp)
            .border(1.dp, TolInk, RoundedCornerShape(6.dp))
            .shadow(3.dp, RoundedCornerShape(6.dp), spotColor = TolInk, ambientColor = TolInk),
        colors = ButtonDefaults.buttonColors(
            containerColor = backgroundColor,
            contentColor = textColor
        ),
        shape = RoundedCornerShape(6.dp),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (displayIcon != null) {
                Icon(
                    imageVector = displayIcon,
                    contentDescription = null,
                    modifier = Modifier.size(20.dp),
                    tint = textColor
                )
            }
            Text(
                text = text,
                style = MaterialTheme.typography.labelLarge,
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 0.5.sp
            )
        }
    }
}
