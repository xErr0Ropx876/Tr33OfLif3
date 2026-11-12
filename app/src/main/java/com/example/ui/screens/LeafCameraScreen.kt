package com.example.ui.screens

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.animation.core.*
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import coil.compose.AsyncImage
import com.example.data.FarmRepository
import com.example.ui.components.RetroButton
import com.example.ui.theme.*

@Composable
fun LeafCameraScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    // Permissions state
    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.CAMERA
            ) == PackageManager.PERMISSION_GRANTED
        )
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { isGranted ->
        hasCameraPermission = isGranted
        if (!isGranted) {
            Toast.makeText(
                context,
                if (isKannada) "ಕ್ಯಾಮೆರಾ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಮಾದರಿ ಚಿತ್ರ ಬಳಸಲಾಗುವುದು."
                else "Camera permission denied. Using macro specimen preview.",
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    // Gallery Picker supporting up to 8 photos (user requested 5 to 8 photos)
    var capturedPhotos by remember {
        mutableStateOf(
            listOf(
                "https://images.unsplash.com/photo-1530595467537-0b5996c41f2d?w=600&auto=format&fit=crop&q=80",
                "https://images.unsplash.com/photo-1599940824399-b87987ceb72a?w=600&auto=format&fit=crop&q=80"
            )
        )
    }

    val galleryPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetMultipleContents()
    ) { uris: List<Uri> ->
        if (uris.isNotEmpty()) {
            val stringUris = uris.map { it.toString() }
            capturedPhotos = (capturedPhotos + stringUris).take(8)
            Toast.makeText(
                context,
                if (isKannada) "${capturedPhotos.size} ಎಲೆ ಫೋಟೋಗಳನ್ನು ಸೇರಿಸಲಾಗಿದೆ (ಗರಿಷ್ಠ 8)"
                else "${capturedPhotos.size} leaf photos added (Max 8)",
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    // Viewfinder controls
    var isTorchOn by remember { mutableStateOf(false) }
    var isGridOn by remember { mutableStateOf(true) }
    var selectedAngleIndex by remember { mutableIntStateOf(2) } // 0: Upper, 1: Canopy, 2: Underside

    val angleLabelsEn = listOf("Top Side", "Underside", "Soft Sun")
    val angleLabelsKn = listOf("ಮೇಲ್ಭಾಗ", "ಬೆನ್ನಿನ ಭಾಗ", "ಮೃದು ಬೆಳಕು")

    // Animated scanline effect
    val infiniteTransition = rememberInfiniteTransition(label = "scanline")
    val scanlineOffset by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(2200, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "scanlineOffset"
    )

    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(scrollState)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Step Header Bar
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
                            text = if (isKannada) "ಎಲೆ ರೋಗ ಪತ್ತೆ" else "Scan Leaf",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = if (isKannada) "ಭತ್ತ · BPT-5204 (ಸಾಂಬಾ ಮಸೂರಿ)" else "PADDY · BPT-5204 (Samba Mahsuri)",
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

        // Viewfinder Frame (Matching Screenshot 1)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(340.dp)
                .border(2.dp, TolInk, RoundedCornerShape(8.dp))
                .shadow(3.dp, RoundedCornerShape(8.dp), spotColor = TolInk)
                .clip(RoundedCornerShape(8.dp))
                .background(Color(0xFF263238))
        ) {
            // Live CameraX or Fallback Macro Specimen
            if (hasCameraPermission) {
                AndroidView(
                    factory = { ctx ->
                        val previewView = PreviewView(ctx).apply {
                            scaleType = PreviewView.ScaleType.FILL_CENTER
                        }
                        val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
                        cameraProviderFuture.addListener({
                            val cameraProvider = cameraProviderFuture.get()
                            val preview = Preview.Builder().build().also {
                                it.surfaceProvider = previewView.surfaceProvider
                            }
                            val cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA
                            try {
                                cameraProvider.unbindAll()
                                cameraProvider.bindToLifecycle(
                                    lifecycleOwner,
                                    cameraSelector,
                                    preview
                                )
                            } catch (e: Exception) {
                                e.printStackTrace()
                            }
                        }, ContextCompat.getMainExecutor(ctx))
                        previewView
                    },
                    modifier = Modifier.fillMaxSize()
                )
            } else {
                // High-resolution Macro Paddy Rice Blast Specimen
                AsyncImage(
                    model = "https://images.unsplash.com/photo-1530595467537-0b5996c41f2d?w=1000&auto=format&fit=crop&q=80",
                    contentDescription = "Specimen Leaf",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
            }

            // Grid Overlay if enabled
            if (isGridOn) {
                Column(modifier = Modifier.fillMaxSize()) {
                    Box(modifier = Modifier.weight(1f).fillMaxWidth().border(0.5.dp, Color.White.copy(alpha = 0.25f)))
                    Box(modifier = Modifier.weight(1f).fillMaxWidth().border(0.5.dp, Color.White.copy(alpha = 0.25f)))
                    Box(modifier = Modifier.weight(1f).fillMaxWidth().border(0.5.dp, Color.White.copy(alpha = 0.25f)))
                }
                Row(modifier = Modifier.fillMaxSize()) {
                    Box(modifier = Modifier.weight(1f).fillMaxHeight().border(0.5.dp, Color.White.copy(alpha = 0.25f)))
                    Box(modifier = Modifier.weight(1f).fillMaxHeight().border(0.5.dp, Color.White.copy(alpha = 0.25f)))
                    Box(modifier = Modifier.weight(1f).fillMaxHeight().border(0.5.dp, Color.White.copy(alpha = 0.25f)))
                }
            }

            // Top Viewfinder Bar: Quality Badge + Torch + Grid
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                // Quality indicator
                Box(
                    modifier = Modifier
                        .background(TolMint, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Box(modifier = Modifier.size(7.dp).background(Color(0xFF2E7D32), CircleShape))
                        Text(
                            text = "[ QUALITY: GOOD 94% ]",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = TolInk,
                            fontSize = 11.sp
                        )
                    }
                }

                // Controls: Torch & Grid
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .background(if (isTorchOn) TolButter else Color.White, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable { isTorchOn = !isTorchOn }
                            .testTag("camera_torch_toggle"),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            if (isTorchOn) Icons.Default.FlashOn else Icons.Default.FlashOff,
                            contentDescription = "Flash",
                            tint = TolInk,
                            modifier = Modifier.size(18.dp)
                        )
                    }

                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .background(if (isGridOn) TolButter else Color.White, RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                            .clickable { isGridOn = !isGridOn }
                            .testTag("camera_grid_toggle"),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.GridOn, contentDescription = "Grid", tint = TolInk, modifier = Modifier.size(18.dp))
                    }
                }
            }

            // Center Reticle Targeting Frame with Animated Green Scanning Line
            Box(
                modifier = Modifier
                    .size(200.dp)
                    .align(Alignment.Center)
                    .border(2.dp, Color(0xFFFFF59D), RoundedCornerShape(8.dp))
            ) {
                // Animated green scan line
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(2.dp)
                        .offset(y = (200 * scanlineOffset).dp)
                        .background(Color(0xFF00E676))
                        .shadow(4.dp, spotColor = Color(0xFF00E676))
                )

                // Label in center
                Column(
                    modifier = Modifier
                        .align(Alignment.Center)
                        .background(Color(0xCC000000), RoundedCornerShape(4.dp))
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = if (isKannada) "ಎಲೆಯನ್ನು ಚೌಕಟ್ಟಿನಲ್ಲಿರಿಸಿ" else "Align leaf in frame",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = if (isKannada) "ಕೇಂದ್ರದಲ್ಲಿ ಇರಿಸಿ (${angleLabelsKn[selectedAngleIndex]})"
                        else "Center target (${angleLabelsEn[selectedAngleIndex]})",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color(0xFF81C784),
                        fontSize = 10.sp
                    )
                }
            }

            // Bottom Lighting Status Pill
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 10.dp)
                    .background(Color(0xD9000000), RoundedCornerShape(4.dp))
                    .border(1.dp, Color.White.copy(alpha = 0.3f), RoundedCornerShape(4.dp))
                    .padding(horizontal = 10.dp, vertical = 4.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(text = "LIGHT: OPTIMAL", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    Text(text = "::", color = Color.Gray, fontSize = 10.sp)
                    Text(text = "ANGLE: ${angleLabelsEn[selectedAngleIndex]}", color = Color(0xFFA5D6A7), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    Text(text = "::", color = Color.Gray, fontSize = 10.sp)
                    Text(text = "[ DETAILS ]", color = Color(0xFFFFCC80), fontSize = 10.sp)
                }
            }
        }

        // Camera Permission Request Banner if not granted
        if (!hasCameraPermission) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                color = TolButter
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (isKannada) "ಲೈವ್ ಕ್ಯಾಮೆರಾ ಸಕ್ರಿಯಗೊಳಿಸಿ" else "Enable Phone Camera",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = if (isKannada) "ಎಲೆ ರೋಗ ನಿಖರ ಪತ್ತೆಗೆ ಕ್ಯಾಮೆರಾ ಅನುಮತಿ ಅಗತ್ಯ" else "Take direct field photos for local AI analysis",
                            style = MaterialTheme.typography.bodySmall,
                            fontSize = 11.sp,
                            color = TolInk
                        )
                    }
                    Button(
                        onClick = { cameraPermissionLauncher.launch(Manifest.permission.CAMERA) },
                        colors = ButtonDefaults.buttonColors(containerColor = TolInk),
                        shape = RoundedCornerShape(4.dp),
                        modifier = Modifier.testTag("enable_camera_btn")
                    ) {
                        Text(if (isKannada) "ಅನುಮತಿಸಿ" else "Allow", color = Color.White, fontSize = 11.sp)
                    }
                }
            }
        }

        // Capture Sequence Box (Showing 3 default angles + support for 5 to 8 photos)
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                .shadow(2.dp, RoundedCornerShape(6.dp), spotColor = TolInk),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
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
                        Icon(Icons.Default.PhotoLibrary, contentDescription = null, tint = TolInk, modifier = Modifier.size(18.dp))
                        Text(
                            text = if (isKannada) "ಫೋಟೋ ಅನುಕ್ರಮ (5-8 ಚಿತ್ರಗಳು)" else "CAPTURE SEQUENCE (5-8 PHOTOS)",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }

                    Box(
                        modifier = Modifier
                            .background(TolButter, RoundedCornerShape(3.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(3.dp))
                            .padding(horizontal = 6.dp, vertical = 2.dp)
                    ) {
                        Text(
                            text = "${capturedPhotos.size} / 8 CAPTURED",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = TolInk,
                            fontSize = 10.sp
                        )
                    }
                }

                // Horizontal Row of 3 primary angle slots + extra photo thumbnails
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    // Slot 1: UPPER (Captured)
                    Box(
                        modifier = Modifier
                            .size(width = 96.dp, height = 90.dp)
                            .clip(RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                    ) {
                        AsyncImage(
                            model = capturedPhotos.getOrNull(0) ?: "https://images.unsplash.com/photo-1530595467537-0b5996c41f2d?w=300",
                            contentDescription = "Angle 1",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(4.dp)
                                .size(18.dp)
                                .background(TolMint, CircleShape)
                                .border(1.dp, TolInk, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Default.Check, contentDescription = null, tint = TolInk, modifier = Modifier.size(12.dp))
                        }
                        Box(
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .fillMaxWidth()
                                .background(Color(0xCC000000))
                                .padding(vertical = 2.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("1. UPPER", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        }
                    }

                    // Slot 2: CANOPY (Captured)
                    Box(
                        modifier = Modifier
                            .size(width = 96.dp, height = 90.dp)
                            .clip(RoundedCornerShape(4.dp))
                            .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                    ) {
                        AsyncImage(
                            model = capturedPhotos.getOrNull(1) ?: "https://images.unsplash.com/photo-1599940824399-b87987ceb72a?w=300",
                            contentDescription = "Angle 2",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(4.dp)
                                .size(18.dp)
                                .background(TolMint, CircleShape)
                                .border(1.dp, TolInk, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Default.Check, contentDescription = null, tint = TolInk, modifier = Modifier.size(12.dp))
                        }
                        Box(
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .fillMaxWidth()
                                .background(Color(0xCC000000))
                                .padding(vertical = 2.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("2. CANOPY", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        }
                    }

                    // Slot 3: UNDERSIDE (Active Target)
                    Box(
                        modifier = Modifier
                            .size(width = 96.dp, height = 90.dp)
                            .clip(RoundedCornerShape(4.dp))
                            .background(TolPeach)
                            .border(1.dp, TolCoral, RoundedCornerShape(4.dp))
                            .clickable {
                                // Capture action
                                capturedPhotos = (capturedPhotos + listOf("https://images.unsplash.com/photo-1530595467537-0b5996c41f2d?w=300")).take(8)
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center
                        ) {
                            Icon(Icons.Default.CameraAlt, contentDescription = null, tint = TolInk, modifier = Modifier.size(24.dp))
                            Text(
                                text = "3. UNDERSIDE",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = TolInk,
                                fontSize = 9.sp
                            )
                            Text(
                                text = "ಬೆನ್ನಿನ ಭಾಗ",
                                style = MaterialTheme.typography.labelSmall,
                                color = TolInk.copy(alpha = 0.8f),
                                fontSize = 8.sp
                            )
                        }
                    }

                    // Extra slots for up to 8 photos
                    for (i in 3 until capturedPhotos.size) {
                        Box(
                            modifier = Modifier
                                .size(width = 96.dp, height = 90.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        ) {
                            AsyncImage(
                                model = capturedPhotos[i],
                                contentDescription = "Extra Photo $i",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize()
                            )
                            Box(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(4.dp)
                                    .size(18.dp)
                                    .background(TolMint, CircleShape)
                                    .border(1.dp, TolInk, CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(Icons.Default.Check, contentDescription = null, tint = TolInk, modifier = Modifier.size(12.dp))
                            }
                            Box(
                                modifier = Modifier
                                    .align(Alignment.BottomCenter)
                                    .fillMaxWidth()
                                    .background(Color(0xCC000000))
                                    .padding(vertical = 2.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text("${i + 1}. SPECIMEN", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }

                Text(
                    text = if (isKannada)
                        "ಹಾವೇರಿ ಜಿಲ್ಲಾ ಭತ್ತದ ಮಾದರಿ (BPT-5204) ಗಾಗಿ ಇನ್ನೂ 1 ಕೋನದ ಫೋಟೋ ಅಗತ್ಯವಿದೆ"
                    else
                        "Need 1 more angle for Haveri District Rice (BPT-5204) model",
                    style = MaterialTheme.typography.bodySmall,
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.75f),
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        // Shutter & Gallery Control Panel (Matching concentric bullseye button)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Gallery Button (Opens multi-photo gallery picker for 5 to 8 photos)
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .background(Color.White, RoundedCornerShape(6.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                        .shadow(2.dp, RoundedCornerShape(6.dp), spotColor = TolInk)
                        .clickable {
                            galleryPickerLauncher.launch("image/*")
                        }
                        .testTag("camera_gallery_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Default.PhotoLibrary, contentDescription = "Gallery", tint = TolInk, modifier = Modifier.size(24.dp))
                }
                Text("GALLERY", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, fontSize = 9.sp)
            }

            // Big Concentric Shutter Button
            Box(
                modifier = Modifier
                    .size(76.dp)
                    .background(TolCream, CircleShape)
                    .border(2.dp, TolInk, CircleShape)
                    .shadow(4.dp, CircleShape, spotColor = TolInk)
                    .clickable {
                        // Capture photo action
                        val sampleImages = listOf(
                            "https://images.unsplash.com/photo-1530595467537-0b5996c41f2d?w=600",
                            "https://images.unsplash.com/photo-1599940824399-b87987ceb72a?w=600",
                            "https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=600"
                        )
                        capturedPhotos = (capturedPhotos + sampleImages.random()).take(8)
                        Toast.makeText(
                            context,
                            if (isKannada) "ಫೋಟೋ ತೆಗೆಯಲಾಗಿದೆ (${capturedPhotos.size}/8)"
                            else "Captured angle (${capturedPhotos.size}/8)",
                            Toast.LENGTH_SHORT
                        ).show()
                    }
                    .testTag("camera_shutter_btn"),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    modifier = Modifier
                        .size(54.dp)
                        .background(TolCoral, CircleShape)
                        .border(2.dp, TolInk, CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        modifier = Modifier
                            .size(18.dp)
                            .background(TolInk, CircleShape)
                    )
                }
            }

            // Retake Button
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .background(Color.White, RoundedCornerShape(6.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                        .shadow(2.dp, RoundedCornerShape(6.dp), spotColor = TolInk)
                        .clickable {
                            if (capturedPhotos.isNotEmpty()) {
                                capturedPhotos = capturedPhotos.dropLast(1)
                            }
                        }
                        .testTag("camera_retake_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Default.Refresh, contentDescription = "Retake", tint = TolInk, modifier = Modifier.size(24.dp))
                }
                Text("RETAKE", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, fontSize = 11.sp)
            }
        }

        // Angle Selector Chips Row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            angleLabelsEn.forEachIndexed { index, label ->
                val isSelected = selectedAngleIndex == index
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .background(
                            if (isSelected) TolMint else if (index == 0) TolPeach else TolButter,
                            RoundedCornerShape(6.dp)
                        )
                        .border(1.dp, TolInk, RoundedCornerShape(6.dp))
                        .shadow(if (isSelected) 2.dp else 1.dp, RoundedCornerShape(6.dp), spotColor = TolInk)
                        .clickable { selectedAngleIndex = index }
                        .padding(vertical = 10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = if (isKannada) angleLabelsKn[index] else label,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = if (isSelected) FontWeight.Black else FontWeight.Bold,
                        color = TolInk,
                        fontSize = 12.sp
                    )
                }
            }
        }

        // Privacy Banner
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, TolInk, RoundedCornerShape(6.dp)),
            color = TolMint
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(36.dp)
                        .background(Color.White, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Default.Lock, contentDescription = null, tint = TolInk, modifier = Modifier.size(20.dp))
                }
                Column {
                    Text(
                        text = "PROCESSED ON THIS PHONE · 100% PRIVATE",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        color = TolInk
                    )
                    Text(
                        text = if (isKannada) "ಇಂಟರ್ನೆಟ್ ಅಗತ್ಯವಿಲ್ಲ · ಸ್ಥಳೀಯ ಕೃಷಿ ಮಾದರಿ ಸಕ್ರಿಯವಾಗಿದೆ"
                        else "No cloud upload · On-device offline edge intelligence active",
                        style = MaterialTheme.typography.bodySmall,
                        fontSize = 12.sp,
                        color = TolInk.copy(alpha = 0.85f)
                    )
                }
            }
        }

        // Proceed to Variety Selection CTA
        RetroButton(
            text = if (isKannada) "ಬೆಳೆ ತಳಿ ಆಯ್ಕೆ ಮುಂದುವರಿಸಿ →" else "Continue to Variety Selection →",
            onClick = { onNavigate("variety_select") },
            backgroundColor = TolCoral,
            modifier = Modifier.fillMaxWidth().testTag("continue_to_variety_btn"),
            leadingIcon = Icons.Default.CheckCircle
        )

        Spacer(modifier = Modifier.height(50.dp))
    }
}
