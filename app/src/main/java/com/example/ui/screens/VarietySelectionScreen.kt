package com.example.ui.screens

import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import com.example.data.FarmRepository
import com.example.data.ImageCompressor
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun VarietySelectionScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    BackHandler { onBack() }

    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    val varietiesCatalog by repository.varietiesCatalog.collectAsState()
    val selectedCrop by repository.selectedCrop.collectAsState()
    val selectedVariety by repository.selectedVariety.collectAsState()
    val symptoms by repository.farmerReportedSymptoms.collectAsState()
    val growthStage by repository.growthStage.collectAsState()

    var searchQuery by remember { mutableStateOf("") }
    var cropFilter by remember { mutableStateOf("all") }
    var isScanningTag by remember { mutableStateOf(false) }
    var ocrStatusMsg by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        repository.refreshReferenceCatalog()
    }

    val tagPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            coroutineScope.launch {
                isScanningTag = true
                ocrStatusMsg = null
                runCatching {
                    val compressed = ImageCompressor.compressUriToPrivateCache(context, uri, "seed_tag")
                    val res = repository.runSeedTagOcr(compressed.filePath)
                    ImageCompressor.deletePrivateScanFiles(listOf(compressed.filePath))
                    res.fold(
                        onSuccess = { data ->
                            ocrStatusMsg = if (data.ocrStatus == "PARSED" && !data.varietyName.isNullOrBlank()) {
                                "Packet Evidence: ${data.varietyName} | Lot: ${data.lotNo ?: "N/A"}. ${data.disclaimer ?: ""}"
                            } else {
                                data.disclaimer ?: "Seed packet OCR unavailable; choose from registry or skip."
                            }
                        },
                        onFailure = { err ->
                            ocrStatusMsg = "Seed packet OCR failed: ${err.message}"
                        }
                    )
                }.onFailure { err ->
                    ocrStatusMsg = "Could not inspect seed tag photo: ${err.message}"
                }
                isScanningTag = false
            }
        }
    }

    val cropTabs = remember(varietiesCatalog) {
        listOf("all") + varietiesCatalog.map { it.crop }.distinct()
    }

    val filteredVarieties = remember(varietiesCatalog, cropFilter, searchQuery) {
        varietiesCatalog.filter { v ->
            val cropOk = cropFilter == "all" || v.crop.equals(cropFilter, ignoreCase = true)
            val q = searchQuery.trim().lowercase()
            val queryOk = q.isEmpty() || v.name.lowercase().contains(q) ||
                v.kannadaName.lowercase().contains(q) || v.crop.lowercase().contains(q)
            cropOk && queryOk
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Header
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                .shadow(2.dp, RoundedCornerShape(4.dp), spotColor = TolInk),
            color = TolButter
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    IconButton(onClick = onBack, modifier = Modifier.size(36.dp).testTag("variety_back_btn")) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TolInk)
                    }
                    Column {
                        Text(
                            text = if (isKannada) "ಬೆಳೆ ಮತ್ತು ತಳಿ ಆಯ್ಕೆ" else "Crop, Cultivar & Context",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = "${varietiesCatalog.size} Karnataka Registered Cultivars",
                            style = MaterialTheme.typography.labelSmall,
                            color = TolInk.copy(alpha = 0.8f)
                        )
                    }
                }
            }
        }

        // Symptoms & Growth Stage Context
        RetroWindow(
            title = "FIELD_SYMPTOMS.CTX",
            badgeText = "OPTIONAL",
            badgeColor = TolMint,
            headerColor = TolMint
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = symptoms,
                    onValueChange = { repository.setFarmerReportedSymptoms(it) },
                    label = { Text(if (isKannada) "ಗಮನಿಸಿದ ರೋಗಲಕ್ಷಣಗಳು" else "Observed Symptoms (Optional)") },
                    placeholder = { Text("e.g. spindle diamond spots, yellow halo, curled leaves...") },
                    modifier = Modifier.fillMaxWidth().testTag("symptoms_input"),
                    singleLine = true
                )
                OutlinedTextField(
                    value = growthStage,
                    onValueChange = { repository.setGrowthStage(it) },
                    label = { Text(if (isKannada) "ಬೆಳೆ ಹಂತ" else "Growth Stage (Optional)") },
                    placeholder = { Text("e.g. Tillering, Flowering, Fruit set") },
                    modifier = Modifier.fillMaxWidth().testTag("growth_stage_input"),
                    singleLine = true
                )
            }
        }

        // Layer 2: Real Seed Packet OCR
        RetroWindow(
            title = "SEED_PACKET.OCR",
            badgeText = "PACKET EVIDENCE ONLY",
            badgeColor = TolLavender,
            headerColor = TolPeach
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = if (isKannada) "ಬೀಜದ ಪ್ಯಾಕೆಟ್ ಅಥವಾ ಬಿಲ್ ಫೋಟೋದಿಂದ ತಳಿ ಪರಿಶೀಲಿಸಿ (ಜೆನೆಟಿಕ್ ದೃಢೀಕರಣವಲ್ಲ)."
                    else "Scan seed packet/bill as supporting packet evidence (does not prove field plant genetics).",
                    style = MaterialTheme.typography.bodySmall,
                    color = TolInk
                )
                RetroButton(
                    text = if (isScanningTag) (if (isKannada) "ಓದಲಾಗುತ್ತಿದೆ..." else "Reading Seed Packet...")
                    else if (isKannada) "ಬೀಜದ ಪ್ಯಾಕೆಟ್ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ" else "Pick Seed Tag / Bill Image",
                    onClick = {
                        if (!isScanningTag) {
                            tagPickerLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        }
                    },
                    backgroundColor = TolButter,
                    leadingIcon = Icons.Default.QrCodeScanner,
                    modifier = Modifier.fillMaxWidth(),
                    testTag = "scan_seed_tag_btn"
                )
                if (!ocrStatusMsg.isNullOrBlank()) {
                    Text(
                        text = ocrStatusMsg!!,
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.Bold,
                        color = TolInk
                    )
                }
            }
        }

        // Layer 3: Multi-Crop Variety Registry
        RetroWindow(
            title = "VARIETY_CATALOG.DB",
            badgeText = "${varietiesCatalog.size} CULTIVARS",
            badgeColor = TolMint,
            headerColor = TolLavender
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text("Search BPT-5204, Byadgi, Arka Rakshak, Alphonso...", fontSize = 12.sp) },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = "Search", tint = TolInk) },
                    modifier = Modifier.fillMaxWidth().testTag("variety_search_input"),
                    singleLine = true
                )

                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    cropTabs.forEach { crop ->
                        val active = cropFilter == crop
                        Box(
                            modifier = Modifier
                                .background(if (active) TolInk else TolCream, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .clickable { cropFilter = crop }
                                .padding(horizontal = 10.dp, vertical = 6.dp)
                                .testTag("crop_filter_$crop")
                        ) {
                            Text(
                                text = crop.uppercase(),
                                color = if (active) Color.White else TolInk,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }

                filteredVarieties.take(25).forEach { v ->
                    val isSelected = selectedVariety == v.name && selectedCrop.equals(v.crop, ignoreCase = true)
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(if (isSelected) 2.dp else 1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable {
                                repository.setCropAndVariety(v.crop, v.name, "registry")
                                Toast.makeText(context, "Selected ${v.name}", Toast.LENGTH_SHORT).show()
                            }
                            .testTag("variety_item_${v.id}"),
                        color = if (isSelected) TolMint else MaterialTheme.colorScheme.surface
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "${v.name} (${v.crop.uppercase()})",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp,
                                    color = TolInk
                                )
                                Text(
                                    text = "${v.kannadaName} · ${v.durationDays}d · ${v.notes}",
                                    fontSize = 11.sp,
                                    color = TolInk.copy(alpha = 0.75f)
                                )
                            }
                            if (isSelected) {
                                Icon(Icons.Default.CheckCircle, contentDescription = "Selected", tint = TolInk)
                            }
                        }
                    }
                }
            }
        }

        // Actions
        RetroButton(
            text = if (isKannada) "$selectedVariety ದೃಢೀಕರಿಸಿ ಮತ್ತು ವಿಶ್ಲೇಷಿಸಿ →" else "Confirm $selectedVariety & Analyze →",
            onClick = { onNavigate("analysing") },
            backgroundColor = TolCoral,
            modifier = Modifier.fillMaxWidth(),
            leadingIcon = Icons.Default.PlayArrow,
            testTag = "continue_to_analysis_btn"
        )

        RetroButton(
            text = if (isKannada) "ತಳಿ ಬಿಟ್ಟು ನೇರ ವಿಶ್ಲೇಷಣೆ ನಡೆಸಿ" else "Skip Variety (Unbiased Visual Analysis)",
            onClick = {
                repository.setCropAndVariety(selectedCrop, "Unknown", "skipped")
                onNavigate("analysing")
            },
            backgroundColor = TolButter,
            modifier = Modifier.fillMaxWidth(),
            testTag = "skip_variety_btn"
        )

        Spacer(Modifier.height(30.dp))
    }
}
