package com.example.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import coil.compose.AsyncImage
import com.example.data.FarmRepository
import com.example.data.ImageCompressor
import com.example.ui.components.RetroButton
import com.example.ui.theme.*
import kotlinx.coroutines.launch
import java.io.File
import java.util.UUID

@Composable
fun LeafCameraScreen(
    repository: FarmRepository,
    isKannada: Boolean,
    onNavigate: (String) -> Unit,
    onBack: () -> Unit
) {
    BackHandler { onBack() }

    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val coroutineScope = rememberCoroutineScope()

    val capturedPhotos by repository.capturedPhotos.collectAsState()
    val selectedCrop by repository.selectedCrop.collectAsState()
    val selectedVariety by repository.selectedVariety.collectAsState()
    val followUpPriorId by repository.followUpPriorDiagnosisId.collectAsState()
    val followUpDays by repository.followUpDaysSinceLastScan.collectAsState()
    val followUpNote by repository.followUpTreatmentNote.collectAsState()

    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        )
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasCameraPermission = granted
    }

    val angles = listOf("upper", "canopy", "underside")
    val angleLabelsEn = listOf("1. Upper Leaf", "2. Whole Canopy", "3. Leaf Underside")
    val angleLabelsKn = listOf("1. ಮೇಲ್ಭಾಗ", "2. ಪೂರ್ಣ ಗಿಡ", "3. ಹಿಂಭಾಗ")
    var selectedAngleIndex by remember { mutableIntStateOf(0) }
    val currentAngle = angles[selectedAngleIndex]

    val imageCaptureRef = remember { mutableStateOf<ImageCapture?>(null) }
    var isCapturing by remember { mutableStateOf(false) }

    // Android Zero-Permission Photo Picker (Google Play Policy Compliant)
    val photoPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            coroutineScope.launch {
                runCatching {
                    val compressed = ImageCompressor.compressUriToPrivateCache(context, uri, currentAngle)
                    repository.setCapturedAngle(currentAngle, compressed.filePath, compressed.sizeBytes)
                    val nextEmpty = angles.indexOfFirst { it != currentAngle && !capturedPhotos.containsKey(it) }
                    if (nextEmpty >= 0) selectedAngleIndex = nextEmpty
                }.onFailure {
                    Toast.makeText(context, "Unable to process selected image.", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    fun captureFromCameraX() {
        val captureUseCase = imageCaptureRef.value
        if (!hasCameraPermission || captureUseCase == null) {
            photoPickerLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
            return
        }
        if (isCapturing) return
        isCapturing = true
        val scanDir = File(context.cacheDir, "scans").apply { mkdirs() }
        val rawFile = File(scanDir, "raw_${currentAngle}_${UUID.randomUUID()}.jpg")
        val outputOptions = ImageCapture.OutputFileOptions.Builder(rawFile).build()
        captureUseCase.takePicture(
            outputOptions,
            ContextCompat.getMainExecutor(context),
            object : ImageCapture.OnImageSavedCallback {
                override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
                    coroutineScope.launch {
                        runCatching {
                            val compressed = ImageCompressor.compressFileToPrivateCache(context, rawFile, currentAngle)
                            repository.setCapturedAngle(currentAngle, compressed.filePath, compressed.sizeBytes)
                            val nextEmpty = angles.indexOfFirst { it != currentAngle && !capturedPhotos.containsKey(it) }
                            if (nextEmpty >= 0) selectedAngleIndex = nextEmpty
                        }.onFailure {
                            Toast.makeText(context, "Compression error on capture.", Toast.LENGTH_SHORT).show()
                        }
                        isCapturing = false
                    }
                }

                override fun onError(exception: ImageCaptureException) {
                    isCapturing = false
                    Toast.makeText(context, "Camera capture failed: ${exception.message}", Toast.LENGTH_SHORT).show()
                }
            }
        )
    }

    val infiniteTransition = rememberInfiniteTransition(label = "scanline")
    val scanlineOffset by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(animation = tween(2200, easing = LinearEasing), repeatMode = RepeatMode.Restart),
        label = "scanlineOffset"
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Header bar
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
                    IconButton(onClick = onBack, modifier = Modifier.size(36.dp).testTag("scan_back_btn")) {
                        Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = TolInk)
                    }
                    Column {
                        Text(
                            text = if (followUpPriorId != null) (if (isKannada) "ಮರು-ಪರೀಕ್ಷೆ ಸ್ಕ್ಯಾನ್" else "Follow-Up Scan")
                            else if (isKannada) "ಎಲೆ ರೋಗ ಸ್ಕ್ಯಾನ್" else "Multi-Angle Crop Scan",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TolInk
                        )
                        Text(
                            text = "${selectedCrop.uppercase()} · $selectedVariety (${capturedPhotos.size}/3)",
                            style = MaterialTheme.typography.labelSmall,
                            color = TolInk.copy(alpha = 0.8f)
                        )
                    }
                }
                Box(
                    modifier = Modifier
                        .background(MaterialTheme.colorScheme.surface, RoundedCornerShape(4.dp))
                        .border(1.dp, TolInk, RoundedCornerShape(4.dp))
                        .clickable { onNavigate("diagnosis_history") }
                        .padding(horizontal = 8.dp, vertical = 6.dp)
                        .testTag("open_history_from_scan_btn")
                ) {
                    Text(if (isKannada) "ಇತಿಹಾಸ" else "HISTORY", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = TolInk)
                }
            }
        }

        // Follow-up Context Inputs if follow-up mode is active
        if (followUpPriorId != null) {
            Surface(
                modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(6.dp)),
                color = TolLavender.copy(alpha = 0.4f)
            ) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = if (isKannada) "ಹಿಂದಿನ ಪರೀಕ್ಷೆ ($followUpPriorId) ನಂತರದ ಬದಲಾವಣೆ" else "Follow-Up Comparison for Prior Case ($followUpPriorId)",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = TolInk
                    )
                    OutlinedTextField(
                        value = followUpNote,
                        onValueChange = { repository.setFollowUpContext(followUpPriorId, followUpDays, it) },
                        label = { Text(if (isKannada) "ಬಳಸಿದ ಚಿಕಿತ್ಸೆ / ಗಮನಿಸಿದ ಬದಲಾವಣೆ" else "Treatment applied / observed change") },
                        modifier = Modifier.fillMaxWidth().testTag("followup_note_input"),
                        singleLine = true
                    )
                }
            }
        }

        // Viewfinder Frame
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(290.dp)
                .border(2.dp, TolInk, RoundedCornerShape(8.dp))
                .clip(RoundedCornerShape(8.dp))
                .background(Color(0xFF1F2A24))
        ) {
            if (hasCameraPermission) {
                AndroidView(
                    factory = { ctx ->
                        val previewView = PreviewView(ctx).apply { scaleType = PreviewView.ScaleType.FILL_CENTER }
                        val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
                        cameraProviderFuture.addListener({
                            runCatching {
                                val provider = cameraProviderFuture.get()
                                val preview = Preview.Builder().build().also { it.surfaceProvider = previewView.surfaceProvider }
                                val imageCapture = ImageCapture.Builder()
                                    .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                                    .build()
                                imageCaptureRef.value = imageCapture
                                provider.unbindAll()
                                provider.bindToLifecycle(
                                    lifecycleOwner,
                                    CameraSelector.DEFAULT_BACK_CAMERA,
                                    preview,
                                    imageCapture
                                )
                            }
                        }, ContextCompat.getMainExecutor(ctx))
                        previewView
                    },
                    modifier = Modifier.fillMaxSize()
                )
            } else {
                Column(
                    modifier = Modifier.fillMaxSize().padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center
                ) {
                    Icon(Icons.Default.PhotoCamera, contentDescription = "Camera inactive", tint = Color.White, modifier = Modifier.size(44.dp))
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = if (isKannada) "ಲೈವ್ ಕ್ಯಾಮೆರಾ ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ಗ್ಯಾಲರಿಯಿಂದ ಆಯ್ಕೆಮಾಡಿ"
                        else "Enable camera or pick compressed photos from Photo Picker",
                        color = Color.White,
                        style = MaterialTheme.typography.bodySmall
                    )
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = { cameraPermissionLauncher.launch(Manifest.permission.CAMERA) },
                        modifier = Modifier.testTag("enable_camera_btn")
                    ) {
                        Text(if (isKannada) "ಕ್ಯಾಮೆರಾ ಅನುಮತಿಸಿ" else "Allow Camera")
                    }
                }
            }

            // Center Target Reticle
            Box(
                modifier = Modifier
                    .size(180.dp)
                    .align(Alignment.Center)
                    .border(2.dp, TolButter, RoundedCornerShape(8.dp))
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(2.dp)
                        .offset(y = (180 * scanlineOffset).dp)
                        .background(TolMint)
                )
            }

            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 8.dp)
                    .background(Color(0xCC000000), RoundedCornerShape(4.dp))
                    .padding(horizontal = 10.dp, vertical = 4.dp)
            ) {
                Text(
                    text = if (isKannada) angleLabelsKn[selectedAngleIndex] else "TARGET: ${angleLabelsEn[selectedAngleIndex]}",
                    color = TolMint,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }

        // 3 Angle Capture Stepper Slots (Zero hard-coded sample photos!)
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            angles.forEachIndexed { idx, angle ->
                val photo = capturedPhotos[angle]
                val isSelected = selectedAngleIndex == idx
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(100.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(if (isSelected) TolPeach else MaterialTheme.colorScheme.surface)
                        .border(if (isSelected) 2.dp else 1.dp, TolInk, RoundedCornerShape(6.dp))
                        .clickable { selectedAngleIndex = idx }
                        .testTag("angle_slot_$angle")
                ) {
                    if (photo != null) {
                        AsyncImage(
                            model = File(photo.localFilePath),
                            contentDescription = angle,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(4.dp)
                                .size(22.dp)
                                .background(TolCoral, CircleShape)
                                .border(1.dp, TolInk, CircleShape)
                                .clickable { repository.clearCapturedAngle(angle) }
                                .testTag("clear_angle_$angle"),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Default.Close, contentDescription = "Remove $angle", tint = TolInk, modifier = Modifier.size(14.dp))
                        }
                    } else {
                        Column(
                            modifier = Modifier.fillMaxSize().padding(4.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center
                        ) {
                            Icon(Icons.Default.AddAPhoto, contentDescription = "Capture $angle", tint = TolInk, modifier = Modifier.size(22.dp))
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = if (isKannada) angleLabelsKn[idx] else angleLabelsEn[idx],
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = TolInk
                            )
                        }
                    }
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .fillMaxWidth()
                            .background(Color(0xBB000000))
                            .padding(vertical = 2.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(angle.uppercase(), color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        // Partial <3 warning
        if (capturedPhotos.size in 1..2) {
            Surface(
                modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(4.dp)),
                color = TolButter
            ) {
                Text(
                    text = if (isKannada)
                        "ಸೂಚನೆ: ನಿಖರ ವಿಶ್ಲೇಷಣೆಗೆ ಎಲ್ಲಾ 3 ಕೋನಗಳ ಫೋಟೋಗಳನ್ನು ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ (ಪ್ರಸ್ತುತ ${capturedPhotos.size}/3)."
                    else
                        "Partial capture (${capturedPhotos.size}/3): 3 angles recommended; missing angles lower confidence.",
                    modifier = Modifier.padding(8.dp),
                    fontSize = 11.sp,
                    color = TolInk
                )
            }
        }

        // Shutter + Zero-Permission Photo Picker Row
        Row(
            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            RetroButton(
                text = if (isKannada) "ಫೋಟೋ ಆಯ್ಕೆ" else "Photo Picker",
                onClick = {
                    photoPickerLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                },
                backgroundColor = TolButter,
                leadingIcon = Icons.Default.PhotoLibrary,
                modifier = Modifier.weight(1f),
                testTag = "camera_gallery_btn"
            )
            Spacer(Modifier.width(10.dp))
            RetroButton(
                text = if (isCapturing) "..." else if (isKannada) "ಫೋಟೋ ತೆಗೆ" else "Capture",
                onClick = { captureFromCameraX() },
                backgroundColor = TolCoral,
                leadingIcon = Icons.Default.CameraAlt,
                modifier = Modifier.weight(1f),
                testTag = "camera_shutter_btn"
            )
        }

        // Privacy statement (Honest about cloud upload)
        Surface(
            modifier = Modifier.fillMaxWidth().border(1.dp, TolInk, RoundedCornerShape(6.dp)),
            color = TolMint
        ) {
            Row(
                modifier = Modifier.padding(10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(Icons.Default.Lock, contentDescription = null, tint = TolInk, modifier = Modifier.size(18.dp))
                Text(
                    text = if (isKannada)
                        "ಫೋಟೋಗಳನ್ನು ಸುರಕ್ಷಿತವಾಗಿ Gemini ರೋಗ ವಿಶ್ಲೇಷಣೆಗಾಗಿ ಕಳುಹಿಸಲಾಗುತ್ತದೆ; ರಾವ್ ಚಿತ್ರಗಳನ್ನು Firestore ನಲ್ಲಿ ಉಳಿಸಲಾಗುವುದಿಲ್ಲ."
                    else
                        "Photos are compressed locally and sent securely to the authenticated Diagnosis API; raw images are never stored in Firestore.",
                    fontSize = 11.sp,
                    color = TolInk
                )
            }
        }

        // Proceed CTA
        RetroButton(
            text = if (isKannada) "ತಳಿ ಮತ್ತು ಲಕ್ಷಣಗಳನ್ನು ದೃಢೀಕರಿಸಿ →" else "Continue to Crop & Variety (${capturedPhotos.size}/3) →",
            onClick = {
                if (capturedPhotos.isEmpty()) {
                    Toast.makeText(context, "Capture or pick at least 1 leaf photo first.", Toast.LENGTH_SHORT).show()
                } else {
                    onNavigate(if (followUpPriorId != null) "analysing" else "variety_select")
                }
            },
            backgroundColor = if (capturedPhotos.isNotEmpty()) TolCoral else Color.LightGray,
            modifier = Modifier.fillMaxWidth(),
            leadingIcon = Icons.Default.CheckCircle,
            testTag = "continue_to_variety_btn"
        )
    }
}
