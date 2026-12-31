package com.example.ui.screens

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.LocationManager
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.example.data.FarmRepository
import com.example.ui.components.MarqueeTicker
import com.example.ui.components.RetroButton
import com.example.ui.components.RetroWindow
import com.example.ui.theme.*

@SuppressLint("MissingPermission")
private fun readLastKnownLocation(context: Context): Pair<Double, Double>? {
    val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
    val providers = listOf(
        LocationManager.GPS_PROVIDER,
        LocationManager.NETWORK_PROVIDER,
        LocationManager.PASSIVE_PROVIDER
    )
    val best = providers.mapNotNull { provider ->
        runCatching { lm.getLastKnownLocation(provider) }.getOrNull()
    }.minByOrNull { it.accuracy }
    return best?.let { it.latitude to it.longitude }
}

private fun freshnessColor(status: String): Color = when (status.lowercase()) {
    "live" -> TolMint
    "cached" -> TolButter
    "stale" -> TolPeach
    else -> TolPink
}

private fun freshnessLabel(status: String, isKannada: Boolean): String = when (status.lowercase()) {
    "live" -> if (isKannada) "ನೇರ" else "LIVE"
    "cached" -> if (isKannada) "ಸಂಗ್ರಹಿತ" else "CACHED"
    "stale" -> if (isKannada) "ಹಳೆಯದು" else "STALE"
    else -> if (isKannada) "ಲಭ್ಯವಿಲ್ಲ" else "UNAVAILABLE"
}

private fun frequencyLabel(trend: String, isKannada: Boolean): String = when (trend) {
    "MORE_FREQUENT" -> if (isKannada) "ಹೆಚ್ಚಾಗಿ ಬರುತ್ತಿದೆ" else "Appearing more often"
    "LESS_FREQUENT" -> if (isKannada) "ಕಡಿಮೆ ಬರುತ್ತಿದೆ" else "Appearing less often"
    "STABLE" -> if (isKannada) "ಸ್ಥಿರ" else "Stable frequency"
    else -> if (isKannada) "ಸಾಕಷ್ಟು ಇತಿಹಾಸವಿಲ್ಲ" else "Not enough history"
}

@Composable
fun MarketScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit
) {
    val context = LocalContext.current
    val mandiPrices by repository.mandiPrices.collectAsState()
    val buyers by repository.buyers.collectAsState()

    val locations by repository.mandiLocations.collectAsState()
    val nearbyResponse by repository.nearbyMarketsResponse.collectAsState()
    val nearbyLoading by repository.nearbyLoading.collectAsState()
    val nearbyError by repository.nearbyError.collectAsState()
    val trendsResponse by repository.selectedMarketTrends.collectAsState()
    val trendsLoading by repository.trendsLoading.collectAsState()
    val trendsError by repository.trendsError.collectAsState()

    var locationMode by remember { mutableStateOf("manual") } // "manual" or "gps"
    var gpsCoords by remember { mutableStateOf<Pair<Double, Double>?>(null) }
    var gpsNotice by remember { mutableStateOf<String?>(null) }

    var selectedDistrict by remember { mutableStateOf("Haveri") }
    var selectedTaluk by remember { mutableStateOf("") }
    var radiusKm by remember { mutableStateOf(75) }
    var selectedMarketId by remember { mutableStateOf<String?>(null) }
    var selectedRange by remember { mutableStateOf("all") }

    var showDistrictMenu by remember { mutableStateOf(false) }
    var showTalukMenu by remember { mutableStateOf(false) }
    var showReportDialog by remember { mutableStateOf(false) }
    var selectedBuyerToReport by remember { mutableStateOf("Mudhol Sugar Mill") }
    var reportedDelayText by remember { mutableStateOf("9 months") }

    val triggerFetchNearby: (Boolean) -> Unit = { refresh ->
        if (locationMode == "gps" && gpsCoords != null) {
            repository.fetchNearbyMarkets(
                lat = gpsCoords!!.first,
                lng = gpsCoords!!.second,
                radiusKm = radiusKm,
                refresh = refresh
            )
        } else {
            repository.fetchNearbyMarkets(
                district = selectedDistrict,
                taluk = selectedTaluk.ifBlank { null },
                radiusKm = radiusKm,
                refresh = refresh
            )
        }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            val coords = readLastKnownLocation(context)
            if (coords != null) {
                gpsCoords = coords
                locationMode = "gps"
                gpsNotice = null
                repository.fetchNearbyMarkets(
                    lat = coords.first,
                    lng = coords.second,
                    radiusKm = radiusKm,
                    refresh = true
                )
            } else {
                locationMode = "manual"
                gpsNotice = if (isKannada)
                    "ಸಾಧನದ ಸ್ಥಳ ಈಗ ಲಭ್ಯವಿಲ್ಲ. ಕೆಳಗೆ ಜಿಲ್ಲೆ/ತಾಲ್ಲೂಕು ಆಯ್ಕೆಮಾಡಿ."
                else
                    "Device location is unavailable right now. Select your district or taluk manually below."
            }
        } else {
            locationMode = "manual"
            gpsNotice = if (isKannada)
                "ಸ್ಥಳ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಕೆಳಗೆ ಜಿಲ್ಲೆ/ತಾಲ್ಲೂಕು ಆಯ್ಕೆಮಾಡಿ."
            else
                "Location permission denied. Select your district or taluk manually below."
        }
    }

    LaunchedEffect(Unit) {
        repository.fetchMandiLocations()
    }

    LaunchedEffect(locationMode, selectedDistrict, selectedTaluk, radiusKm, gpsCoords) {
        triggerFetchNearby(false)
    }

    LaunchedEffect(nearbyResponse) {
        val markets = nearbyResponse?.markets.orEmpty()
        if (markets.isNotEmpty()) {
            if (selectedMarketId == null || markets.none { it.marketId == selectedMarketId }) {
                selectedMarketId = markets.first().marketId
            }
        } else {
            selectedMarketId = null
        }
    }

    LaunchedEffect(selectedMarketId, selectedRange) {
        selectedMarketId?.let { id ->
            repository.fetchMarketTrends(id, selectedRange)
        }
    }

    val activeDistrictObj = locations.find { it.district.equals(selectedDistrict, ignoreCase = true) }
    val scrollState = rememberScrollState()
    val radiusOptions = listOf(25, 50, 100, 150, 250)
    val rangeOptions = listOf("7" to "7D", "30" to "30D", "90" to "90D", "365" to "1Y", "all" to "ALL")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(scrollState)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Dynamic Ticker Tape (always ₹/qtl)
        val dynamicTicker = remember(mandiPrices, isKannada) {
            if (mandiPrices.isNotEmpty()) {
                mandiPrices.take(6).joinToString(" :: ") { item ->
                    val name = if (isKannada) item.cropNameKn else item.cropNameEn
                    "${item.market.uppercase()} ${name.uppercase()}: ₹${item.price}/qtl (${item.change})"
                }
            } else if (isKannada) {
                "ಮಂಡಿ ದರ ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ..."
            } else {
                "LOADING APMC MARKET SNAPSHOT..."
            }
        }
        MarqueeTicker(text = dynamicTicker)

        // Header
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
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f)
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
                            text = if (isKannada) "ಹತ್ತಿರದ APMC ಮಾರುಕಟ್ಟೆಗಳು" else "Nearby APMC Markets & Trends",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk,
                            fontSize = 15.sp
                        )
                        Text(
                            text = if (isKannada) "ದೂರ ಮತ್ತು ಬೆಳೆ ಇತಿಹಾಸ ಪರಿಶೀಲಿಸಿ" else "Distance-sorted markets & crop history",
                            style = MaterialTheme.typography.labelSmall,
                            color = TolInk.copy(alpha = 0.8f),
                            fontSize = 10.sp
                        )
                    }
                }
                Box(
                    modifier = Modifier
                        .background(TolButter, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .clickable { triggerFetchNearby(true) }
                        .semantics { contentDescription = "Refresh nearby markets" }
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Text(
                        text = if (isKannada) "ನವೀಕರಿಸಿ" else "REFRESH",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = TolInk,
                        fontSize = 10.sp
                    )
                }
            }
        }

        // 1. Location & Radius Controls
        RetroWindow(
            title = if (isKannada) "ಸ್ಥಳ_ಮತ್ತು_ವ್ಯಾಪ್ತಿ.SYS" else "LOCATION_&_RADIUS.SYS",
            badgeText = if (locationMode == "gps") "GPS" else if (isKannada) "ಕೈಯಾರೆ" else "MANUAL",
            badgeColor = TolMint,
            headerColor = TolButter
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = if (isKannada)
                        "ನಿಮ್ಮ ತೋಟಕ್ಕೆ ಹತ್ತಿರದ APMC ಮಾರುಕಟ್ಟೆಗಳನ್ನು ಹುಡುಕಲು ಸ್ಥಳ ಅನುಮತಿ ನೀಡಿ. ದೂರವನ್ನು ನೇರ ರೇಖೆಯಲ್ಲಿ ಲೆಕ್ಕಹಾಕಲಾಗುತ್ತದೆ."
                    else
                        "Allow location access to find APMC markets closest to your farm. Distances are straight-line estimates.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TolInk,
                    fontSize = 11.sp
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    RetroButton(
                        text = if (isKannada) "ಪ್ರಸ್ತುತ ಸ್ಥಳ" else "Use Current Location",
                        onClick = {
                            val hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                            val hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                            if (hasFine || hasCoarse) {
                                val coords = readLastKnownLocation(context)
                                if (coords != null) {
                                    gpsCoords = coords
                                    locationMode = "gps"
                                    gpsNotice = null
                                    repository.fetchNearbyMarkets(
                                        lat = coords.first,
                                        lng = coords.second,
                                        radiusKm = radiusKm,
                                        refresh = true
                                    )
                                } else {
                                    locationMode = "manual"
                                    gpsNotice = if (isKannada) "ಸಾಧನದ ಸ್ಥಳ ಲಭ್ಯವಿಲ್ಲ." else "Device location unavailable. Choose area manually."
                                }
                            } else {
                                locationPermissionLauncher.launch(
                                    arrayOf(
                                        Manifest.permission.ACCESS_COARSE_LOCATION,
                                        Manifest.permission.ACCESS_FINE_LOCATION
                                    )
                                )
                            }
                        },
                        backgroundColor = TolMint,
                        modifier = Modifier.weight(1f).testTag("use_location_btn"),
                        leadingIcon = Icons.Default.MyLocation
                    )
                    Box(
                        modifier = Modifier
                            .background(if (locationMode == "manual") TolButter else Color.White, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable { locationMode = "manual" }
                            .padding(horizontal = 10.dp, vertical = 10.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = if (isKannada) "ಕೈಯಾರೆ" else "Manual",
                            fontWeight = FontWeight.Bold,
                            fontSize = 11.sp,
                            color = TolInk
                        )
                    }
                }

                gpsNotice?.let { notice ->
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(TolPeach.copy(alpha = 0.55f), RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(8.dp)
                    ) {
                        Text(notice, fontSize = 11.sp, color = TolInk)
                    }
                }

                if (locationMode == "manual") {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Box(modifier = Modifier.weight(1f)) {
                            OutlinedButton(
                                onClick = { showDistrictMenu = true },
                                modifier = Modifier.fillMaxWidth(),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                            ) {
                                Text(
                                    text = "${if (isKannada) "ಜಿಲ್ಲೆ" else "District"}: $selectedDistrict",
                                    fontSize = 11.sp,
                                    color = TolInk,
                                    maxLines = 1
                                )
                            }
                            DropdownMenu(expanded = showDistrictMenu, onDismissRequest = { showDistrictMenu = false }) {
                                val distList = if (locations.isNotEmpty()) locations.map { it.district } else listOf("Haveri", "Dharwad", "Davanagere", "Shivamogga", "Belagavi")
                                distList.forEach { d ->
                                    DropdownMenuItem(
                                        text = { Text(d, color = TolInk) },
                                        onClick = {
                                            selectedDistrict = d
                                            selectedTaluk = ""
                                            showDistrictMenu = false
                                        }
                                    )
                                }
                            }
                        }

                        Box(modifier = Modifier.weight(1f)) {
                            OutlinedButton(
                                onClick = { showTalukMenu = true },
                                modifier = Modifier.fillMaxWidth(),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                            ) {
                                Text(
                                    text = "${if (isKannada) "ತಾಲ್ಲೂಕು" else "Taluk"}: ${selectedTaluk.ifBlank { if (isKannada) "ಎಲ್ಲಾ" else "Center" }}",
                                    fontSize = 11.sp,
                                    color = TolInk,
                                    maxLines = 1
                                )
                            }
                            DropdownMenu(expanded = showTalukMenu, onDismissRequest = { showTalukMenu = false }) {
                                DropdownMenuItem(
                                    text = { Text(if (isKannada) "ಜಿಲ್ಲಾ ಕೇಂದ್ರ" else "District Center", color = TolInk) },
                                    onClick = {
                                        selectedTaluk = ""
                                        showTalukMenu = false
                                    }
                                )
                                activeDistrictObj?.taluks?.forEach { tl ->
                                    DropdownMenuItem(
                                        text = { Text(if (isKannada && tl.talukKn.isNotBlank()) tl.talukKn else tl.taluk, color = TolInk) },
                                        onClick = {
                                            selectedTaluk = tl.taluk
                                            showTalukMenu = false
                                        }
                                    )
                                }
                            }
                        }
                    }
                }

                // Radius Chips
                Text(
                    text = if (isKannada) "ಹುಡುಕಾಟ ವ್ಯಾಪ್ತಿ: $radiusKm km" else "Search Radius: $radiusKm km",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = TolInk
                )
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    radiusOptions.forEach { r ->
                        val active = radiusKm == r
                        Box(
                            modifier = Modifier
                                .background(if (active) TolCoral else TolCream, RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                .clickable { radiusKm = r }
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                        ) {
                            Text("$r km", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TolInk)
                        }
                    }
                }

                nearbyResponse?.searchCenter?.label?.takeIf { it.isNotBlank() }?.let { centerLbl ->
                    Text(
                        text = "$centerLbl · ${nearbyResponse?.distanceNote.orEmpty()}",
                        fontSize = 10.sp,
                        color = TolInk.copy(alpha = 0.72f)
                    )
                }
            }
        }

        // 2. Nearby APMC Markets List
        val overallFreshness = nearbyResponse?.freshness?.status ?: "unavailable"
        RetroWindow(
            title = if (isKannada) "ಹತ್ತಿರದ_ಮಾರುಕಟ್ಟೆಗಳು.DAT (${nearbyResponse?.count ?: 0})" else "NEARBY_APMCS.DAT (${nearbyResponse?.count ?: 0})",
            badgeText = freshnessLabel(overallFreshness, isKannada),
            badgeColor = freshnessColor(overallFreshness),
            headerColor = TolMint
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (overallFreshness == "stale") {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(TolPeach.copy(alpha = 0.6f), RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .padding(8.dp)
                    ) {
                        Text(
                            text = if (isKannada)
                                "ಈ ದಾಖಲೆಗಳು 48 ಗಂಟೆಗಳಿಗಿಂತ ಹಳೆಯದಾಗಿವೆ. ಲಭ್ಯವಿರುವ ಇತ್ತೀಚಿನ ದಿನಾಂಕಗಳನ್ನು ತೋರಿಸಲಾಗಿದೆ."
                            else
                                "Observations are older than 48 hours (stale). Showing latest available dates.",
                            fontSize = 11.sp,
                            color = TolInk
                        )
                    }
                }

                when {
                    nearbyLoading -> {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.padding(8.dp)
                        ) {
                            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = TolInk)
                            Text(if (isKannada) "ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆಗಳನ್ನು ಹುಡುಕಲಾಗುತ್ತಿದೆ..." else "Finding nearby APMC markets...", fontSize = 12.sp, color = TolInk)
                        }
                    }
                    nearbyError != null -> {
                        Text(nearbyError ?: "Error", color = Color(0xFFC62828), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                    nearbyResponse?.markets.isNullOrEmpty() -> {
                        Text(
                            text = if (isKannada)
                                "ಈ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ಯಾವುದೇ APMC ಮಾರುಕಟ್ಟೆಗಳಿಲ್ಲ. ವ್ಯಾಪ್ತಿಯನ್ನು ಹೆಚ್ಚಿಸಿ."
                            else
                                "No registered APMC markets found within $radiusKm km. Try increasing the radius.",
                            fontSize = 12.sp,
                            color = TolInk.copy(alpha = 0.75f)
                        )
                    }
                    else -> {
                        nearbyResponse!!.markets.forEach { m ->
                            val isSelected = m.marketId == selectedMarketId
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(if (isSelected) 2.dp else 1.dp, TolInk, RoundedCornerShape(4.dp))
                                    .clickable { selectedMarketId = m.marketId }
                                    .semantics {
                                        contentDescription = "${m.marketName}, ${m.distanceKm} km away, ${m.freshness}"
                                    },
                                color = if (isSelected) TolButter.copy(alpha = 0.45f) else Color.White
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.Top
                                ) {
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Text(
                                                text = if (isKannada && m.marketNameKn.isNotBlank()) m.marketNameKn else m.marketName,
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 13.sp,
                                                color = TolInk
                                            )
                                            Box(
                                                modifier = Modifier
                                                    .background(freshnessColor(m.freshness), RoundedCornerShape(3.dp))
                                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                                    .padding(horizontal = 4.dp, vertical = 1.dp)
                                            ) {
                                                Text(
                                                    text = freshnessLabel(m.freshness, isKannada),
                                                    fontSize = 8.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = TolInk
                                                )
                                            }
                                        }
                                        Text(
                                            text = "${if (isKannada && m.districtKn.isNotBlank()) m.districtKn else m.district} · ~${m.distanceKm} km (${radiusKm} km)",
                                            fontSize = 11.sp,
                                            color = TolInk.copy(alpha = 0.8f)
                                        )
                                        Text(
                                            text = if (m.hasData) "${m.latestDate ?: "—"} · ${m.source ?: ""}"
                                            else if (isKannada) "ಇನ್ನೂ ಮಂಡಿ ದಾಖಲೆ ಲಭ್ಯವಿಲ್ಲ" else "No mandi observations available yet",
                                            fontSize = 10.sp,
                                            color = TolInk.copy(alpha = 0.65f)
                                        )
                                    }

                                    Column(horizontalAlignment = Alignment.End) {
                                        val top = m.topCommodity
                                        if (top != null) {
                                            Text(
                                                text = "₹${top.modalPrice.toInt()}/qtl",
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 14.sp,
                                                color = TolInk
                                            )
                                            Text(
                                                text = if (isKannada && top.commodityKn.isNotBlank()) top.commodityKn else top.commodity,
                                                fontSize = 10.sp,
                                                color = TolInk.copy(alpha = 0.8f)
                                            )
                                            Text(
                                                text = when {
                                                    !top.arrivalsAvailable || top.arrivals == null ->
                                                        if (isKannada) "ಆಗಮನ ದತ್ತಾಂಶವಿಲ್ಲ" else "No arrival data"
                                                    top.arrivals == 0.0 ->
                                                        if (isKannada) "0 ಆಗಮನ" else "0 arrivals"
                                                    else -> "${top.arrivals.toInt()} ${top.arrivalsUnit ?: "qtl"}"
                                                },
                                                fontSize = 9.sp,
                                                color = TolInk.copy(alpha = 0.65f)
                                            )
                                        } else {
                                            Text("—", fontSize = 13.sp, color = TolInk.copy(alpha = 0.5f))
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // 3. Crop & Arrival Trends for Selected Market
        if (selectedMarketId != null) {
            RetroWindow(
                title = if (isKannada) "ಬೆಳೆ_ಮತ್ತು_ಆಗಮನ_ಟ್ರೆಂಡ್.LOG" else "CROP_&_ARRIVAL_TRENDS.LOG",
                badgeText = trendsResponse?.market?.marketName ?: selectedMarketId!!.uppercase(),
                badgeColor = TolButter,
                headerColor = TolLavender
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    // Date Range Chips
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        rangeOptions.forEach { (key, label) ->
                            val active = selectedRange == key
                            Box(
                                modifier = Modifier
                                    .background(if (active) TolButter else Color.White, RoundedCornerShape(4.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                    .clickable { selectedRange = key }
                                    .padding(horizontal = 8.dp, vertical = 4.dp)
                            ) {
                                Text(label, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = TolInk)
                            }
                        }
                    }

                    when {
                        trendsLoading -> {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = TolInk)
                                Text(if (isKannada) "ಟ್ರೆಂಡ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ..." else "Loading historical trends...", fontSize = 11.sp, color = TolInk)
                            }
                        }
                        trendsError != null -> {
                            Text(trendsError ?: "Error", color = Color(0xFFC62828), fontSize = 11.sp)
                        }
                        trendsResponse == null || trendsResponse!!.crops.isEmpty() -> {
                            Text(
                                text = if (isKannada)
                                    "ಆಯ್ಕೆಮಾಡಿದ ಅವಧಿಯಲ್ಲಿ ಈ ಮಾರುಕಟ್ಟೆಗೆ ಯಾವುದೇ ದಾಖಲೆಗಳಿಲ್ಲ. ALL ಆಯ್ಕೆಮಾಡಿ."
                                else
                                    "No historical records reported in this date range. Try ALL.",
                                fontSize = 11.sp,
                                color = TolInk.copy(alpha = 0.75f)
                            )
                        }
                        else -> {
                            trendsResponse!!.crops.forEach { crop ->
                                Surface(
                                    modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                                    color = Color.White
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(8.dp),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.Top
                                        ) {
                                            Column {
                                                Text(
                                                    text = if (isKannada && crop.commodityKn.isNotBlank()) crop.commodityKn else crop.commodity,
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 13.sp,
                                                    color = TolInk
                                                )
                                                Text(
                                                    text = "${crop.latestDate} · ${crop.observationCount} obs.",
                                                    fontSize = 10.sp,
                                                    color = TolInk.copy(alpha = 0.7f)
                                                )
                                            }
                                            Column(horizontalAlignment = Alignment.End) {
                                                Text(
                                                    text = "₹${crop.latestModalPrice.toInt()}/qtl",
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 14.sp,
                                                    color = TolInk
                                                )
                                                val delta = crop.priceChangeAmount
                                                Text(
                                                    text = if (delta != null) {
                                                        val sign = if (delta > 0) "+" else ""
                                                        "$sign₹${delta.toInt()} ($sign${crop.priceChangePct ?: 0.0}%)"
                                                    } else {
                                                        if (isKannada) "ಸಾಕಷ್ಟು ಇತಿಹಾಸವಿಲ್ಲ" else "Not enough history"
                                                    },
                                                    fontSize = 10.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = when {
                                                        delta == null -> TolInk.copy(alpha = 0.6f)
                                                        delta > 0 -> Color(0xFF2E7D32)
                                                        delta < 0 -> Color(0xFFC62828)
                                                        else -> TolInk
                                                    }
                                                )
                                            }
                                        }

                                        Text(
                                            text = "${frequencyLabel(crop.frequencyTrend, isKannada)} · ${
                                                when {
                                                    !crop.arrivalsAvailable || crop.latestArrivals == null ->
                                                        if (isKannada) "ಆಗಮನ ದತ್ತಾಂಶ ಲಭ್ಯವಿಲ್ಲ" else "No arrival data available"
                                                    crop.latestArrivals == 0.0 ->
                                                        if (isKannada) "0 ಆಗಮನ ವರದಿಯಾಗಿದೆ" else "0 arrivals reported"
                                                    else -> "Arrivals: ${crop.latestArrivals.toInt()} ${crop.arrivalsUnit ?: "qtl"}"
                                                }
                                            }",
                                            fontSize = 10.sp,
                                            color = TolInk.copy(alpha = 0.85f)
                                        )
                                        Text(
                                            text = "Source: ${crop.sources.joinToString(", ")}",
                                            fontSize = 9.sp,
                                            color = TolInk.copy(alpha = 0.65f)
                                        )
                                    }
                                }
                            }

                            trendsResponse!!.methodology?.forecastNotice?.takeIf { it.isNotBlank() }?.let { note ->
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(TolButter.copy(alpha = 0.45f), RoundedCornerShape(4.dp))
                                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                                        .padding(8.dp)
                                ) {
                                    Text(
                                        text = note,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = TolInk
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // MSP Reference Card
        RetroWindow(
            title = "GOVT_MSP_BENCHMARKS.SYS",
            badgeText = "GOI REFERENCE",
            badgeColor = TolLavender,
            headerColor = TolLavender
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Paddy (Common) MSP:", fontSize = 12.sp, color = TolInk)
                    Text("₹2,300 / qtl", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = TolInk)
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Paddy (Grade A) MSP:", fontSize = 12.sp, color = TolInk)
                    Text("₹2,320 / qtl", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = TolInk)
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Maize MSP:", fontSize = 12.sp, color = TolInk)
                    Text("₹2,225 / qtl", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = TolInk)
                }
            }
        }

        // Buyer Payment Reliability Tracker
        RetroWindow(
            title = "BUYER_PAYMENT_TRACKER.LOG",
            badgeText = "DELAY WARNINGS",
            badgeColor = TolPink,
            headerColor = TolPeach
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                buyers.forEach { buyer ->
                    Surface(
                        modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                        color = if (buyer.isSevereDelay) TolPink.copy(alpha = 0.4f) else Color.White
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(buyer.name, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = TolInk)
                                Text(
                                    "Avg Delay: ${buyer.avgDelay} · Rating: ${buyer.rating}",
                                    fontSize = 11.sp,
                                    color = if (buyer.isSevereDelay) Color(0xFFC62828) else TolInk.copy(alpha = 0.75f)
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .background(if (buyer.isSevereDelay) TolPink else TolMint, RoundedCornerShape(3.dp))
                                    .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    if (isKannada) buyer.reliabilityKn else buyer.reliabilityEn,
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.Black,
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

    if (showReportDialog) {
        AlertDialog(
            onDismissRequest = { showReportDialog = false },
            title = { Text("Report Buyer Payment Delay", fontWeight = FontWeight.Bold, color = TolInk) },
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
                        Toast.makeText(context, "Report filed for $selectedBuyerToReport.", Toast.LENGTH_SHORT).show()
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
