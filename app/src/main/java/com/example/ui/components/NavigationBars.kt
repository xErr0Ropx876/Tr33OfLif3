package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.*

@Composable
fun SharedTopBar(
    isKannada: Boolean,
    isDarkMode: Boolean,
    isExpertMode: Boolean,
    onToggleLanguage: () -> Unit,
    onToggleDarkMode: () -> Unit,
    onToggleRole: () -> Unit,
    onBack: (() -> Unit)? = null,
    title: String = "Tree of Life",
    subtitle: String = if (isKannada) "ಕೃಷಿ ಮಾರ್ಗದರ್ಶಿ" else "Krishi Intelligence"
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, TolInk)
            .shadow(3.dp, spotColor = TolInk),
        color = MaterialTheme.colorScheme.surface
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            // Left: Back button or Plant Icon + Brand
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (onBack != null) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .background(TolButter, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk)
                            .clickable { onBack() }
                            .testTag("top_bar_back_btn"),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TolInk, modifier = Modifier.size(20.dp))
                    }
                } else {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .background(TolMint, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Eco, contentDescription = "Logo", tint = TolInk, modifier = Modifier.size(22.dp))
                    }
                }

                Column {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f)
                    )
                }
            }

            // Right: Language Toggle + Dark Mode + Role Switch
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                // Role Switcher (Farmer <-> Expert Portal)
                Box(
                    modifier = Modifier
                        .background(if (isExpertMode) TolPink else TolLavender, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk)
                        .clickable { onToggleRole() }
                        .padding(horizontal = 6.dp, vertical = 4.dp)
                        .testTag("role_switch_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = if (isExpertMode) "EXPERT" else "FARMER",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Black,
                        color = TolInk
                    )
                }

                // Dark mode toggle
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .background(if (isDarkMode) TolButter else TolPeach, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk)
                        .clickable { onToggleDarkMode() }
                        .testTag("dark_mode_toggle_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = if (isDarkMode) Icons.Default.LightMode else Icons.Default.DarkMode,
                        contentDescription = "Toggle Dark Mode",
                        tint = TolInk,
                        modifier = Modifier.size(18.dp)
                    )
                }

                // Bilingual Toggle (EN / ಕನ್ನಡ)
                Box(
                    modifier = Modifier
                        .background(TolButter, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk)
                        .clickable { onToggleLanguage() }
                        .padding(horizontal = 8.dp, vertical = 6.dp)
                        .testTag("language_toggle_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = if (isKannada) "ಕನ್ನಡ / EN" else "EN / ಕನ್ನಡ",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Black,
                        color = TolInk
                    )
                }
            }
        }
    }
}

@Composable
fun SharedBottomBar(
    currentRoute: String = "home",
    currentTab: String = currentRoute,
    onNavigate: (String) -> Unit = {},
    onTabSelected: (String) -> Unit = onNavigate,
    isKannada: Boolean = false,
    unreadAlertsCount: Int = 3
) {
    val effectiveTab = if (currentTab != "home") currentTab else currentRoute
    val items = listOf(
        NavigationItem("home", if (isKannada) "ಮುಖಪುಟ" else "Home", Icons.Default.Home, Icons.Outlined.Home),
        NavigationItem("scan", if (isKannada) "ಸ್ಕ್ಯಾನ್" else "Scan", Icons.Default.PhotoCamera, Icons.Outlined.PhotoCamera),
        NavigationItem("plan", if (isKannada) "ಯೋಜನೆ" else "Plan", Icons.Default.CalendarToday, Icons.Outlined.CalendarToday),
        NavigationItem("market", if (isKannada) "ಮಂಡಿ" else "Market", Icons.Default.Storefront, Icons.Outlined.Storefront),
        NavigationItem("alerts", if (isKannada) "ಎಚ್ಚರಿಕೆ" else "Alerts", Icons.Default.Notifications, Icons.Outlined.Notifications, badge = unreadAlertsCount)
    )

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, TolInk)
            .shadow(2.dp, spotColor = TolInk)
            .navigationBarsPadding(),
        color = MaterialTheme.colorScheme.surface
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(58.dp)
                .padding(horizontal = 4.dp, vertical = 3.dp),
            horizontalArrangement = Arrangement.SpaceAround,
            verticalAlignment = Alignment.CenterVertically
        ) {
            items.forEach { item ->
                val isSelected = effectiveTab == item.route
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .padding(horizontal = 2.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(if (isSelected) TolButter else Color.Transparent)
                        .then(
                            if (isSelected) Modifier
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .shadow(1.5.dp, RoundedCornerShape(4.dp), spotColor = TolInk)
                            else Modifier
                        )
                        .clickable { onTabSelected(item.route) }
                        .testTag("nav_tab_${item.route}"),
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Box {
                            Icon(
                                imageVector = if (isSelected) item.selectedIcon else item.unselectedIcon,
                                contentDescription = item.label,
                                tint = if (isSelected) (if (item.route == "scan") TolCoral else TolInk) else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f),
                                modifier = Modifier.size(22.dp)
                            )
                            if (item.badge != null) {
                                Box(
                                    modifier = Modifier
                                        .size(14.dp)
                                        .offset(x = 10.dp, y = (-4).dp)
                                        .background(TolCoral, CircleShape)
                                        .border(0.75.dp, TolInk, CircleShape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = item.badge.toString(),
                                        style = MaterialTheme.typography.labelSmall,
                                        fontSize = 8.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White
                                    )
                                }
                            }
                        }
                        Text(
                            text = item.label,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                            color = if (isSelected) TolInk else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                        )
                    }
                }
            }
        }
    }
}

data class NavigationItem(
    val route: String,
    val label: String,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    val badge: Int? = null
)
