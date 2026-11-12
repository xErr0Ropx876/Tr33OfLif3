package com.example.ui.screens

import android.widget.Toast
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.ActivityType
import com.example.data.CropActivity
import com.example.data.FarmRepository
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*

@Composable
fun AddActivityScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    var nameEn by remember { mutableStateOf("Tomato (Hybrid)") }
    var varietyEn by remember { mutableStateOf("Shivam / Abhinav") }
    var area by remember { mutableStateOf("0.5 acre · Kharif 2025") }
    var sowMonth by remember { mutableStateOf("June 2025") }
    var harvestMonth by remember { mutableStateOf("August 2025") }
    var monthlyEstimate by remember { mutableStateOf("12000") }
    var selectedType by remember { mutableStateOf(ActivityType.CROP) }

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
            color = TolButter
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
                            text = if (isKannada) "ಹೊಸ ಚಟುವಟಿಕೆ ಸೇರಿಸಿ" else "Add Farm Activity",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = if (isKannada) "ಬೆಳೆ / ಪಶುಸಂಗೋಪನೆ ನಮೂದು" else "Crop, Livestock or Dairy",
                            style = MaterialTheme.typography.labelSmall,
                            color = TolInk.copy(alpha = 0.8f)
                        )
                    }
                }
            }
        }

        // Type Selector Pills
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ActivityType.values().forEach { type ->
                val isSelected = selectedType == type
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .background(if (isSelected) TolMint else Color.White, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .shadow(if (isSelected) 2.dp else 1.dp, RoundedCornerShape(4.dp), spotColor = TolInk)
                        .clickable { selectedType = type }
                        .padding(vertical = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = type.name,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                        color = TolInk
                    )
                }
            }
        }

        // Form Window
        RetroWindow(
            title = "ACTIVITY_ENTRY.FORM",
            badgeText = "NEW RECORD",
            badgeColor = TolMint,
            headerColor = TolMint
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = nameEn,
                    onValueChange = { nameEn = it },
                    label = { Text("Activity / Crop Name (e.g. Tomato)") },
                    modifier = Modifier.fillMaxWidth().testTag("add_name_field"),
                    singleLine = true
                )

                OutlinedTextField(
                    value = varietyEn,
                    onValueChange = { varietyEn = it },
                    label = { Text("Variety / Breed (e.g. Abhinav)") },
                    modifier = Modifier.fillMaxWidth().testTag("add_variety_field"),
                    singleLine = true
                )

                OutlinedTextField(
                    value = area,
                    onValueChange = { area = it },
                    label = { Text("Area / Units (e.g. 0.5 acre)") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = sowMonth,
                        onValueChange = { sowMonth = it },
                        label = { Text("Sow Month") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = harvestMonth,
                        onValueChange = { harvestMonth = it },
                        label = { Text("Harvest Month") },
                        modifier = Modifier.weight(1f),
                        singleLine = true
                    )
                }

                OutlinedTextField(
                    value = monthlyEstimate,
                    onValueChange = { monthlyEstimate = it },
                    label = { Text("Expected Net Monthly Revenue (₹)") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )

                RetroButton(
                    text = if (isKannada) "ಯೋಜನೆಗೆ ಉಳಿಸಿ" else "Save to Farm Plan",
                    onClick = {
                        val newActivity = CropActivity(
                            id = System.currentTimeMillis().toString(),
                            nameEn = nameEn,
                            nameKn = nameEn,
                            type = selectedType,
                            varietyEn = varietyEn,
                            varietyKn = varietyEn,
                            area = area,
                            sowMonth = sowMonth,
                            harvestMonth = harvestMonth,
                            statusAlert = "Added to Kharif 2025 plan",
                            monthlyEstimate = monthlyEstimate.toIntOrNull() ?: 10000,
                            isAlertUrgent = false
                        )
                        repository.addActivity(newActivity)
                        Toast.makeText(context, "Added $nameEn to your Farm Plan!", Toast.LENGTH_SHORT).show()
                        onNavigate("plan")
                    },
                    backgroundColor = TolCoral,
                    modifier = Modifier.fillMaxWidth().testTag("save_activity_btn"),
                    leadingIcon = Icons.Default.Save
                )
            }
        }

        Spacer(modifier = Modifier.height(40.dp))
    }
}
