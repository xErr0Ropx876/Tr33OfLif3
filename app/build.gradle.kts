import com.google.gms.googleservices.GoogleServicesPlugin.MissingGoogleServicesStrategy

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
  alias(libs.plugins.google.devtools.ksp)
  alias(libs.plugins.secrets)
  alias(libs.plugins.google.services)
}

android {
  namespace = "com.example"
  compileSdk { version = release(36) { minorApiLevel = 1 } }

  defaultConfig {
    applicationId = "com.aistudio.treeoflife.agrik"
    minSdk = 24
    targetSdk = 36
    val resolvedVersionCode = (System.getenv("APP_VERSION_CODE")
      ?: providers.gradleProperty("APP_VERSION_CODE").orNull
      ?: "1").toInt()
    val resolvedVersionName = (System.getenv("APP_VERSION_NAME")
      ?: providers.gradleProperty("APP_VERSION_NAME").orNull
      ?: "1.0.0")
    versionCode = resolvedVersionCode
    versionName = resolvedVersionName

    val githubReleasesUrl = (System.getenv("GITHUB_RELEASES_URL")
      ?: providers.gradleProperty("GITHUB_RELEASES_URL").orNull
      ?: "https://github.com/xErr0Ropx876/Tr33OfLif3/releases/latest")
    buildConfigField("String", "GITHUB_RELEASES_URL", "\"$githubReleasesUrl\"")

    testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
  }

  // Do not remove or modify these signingConfigs. They are necessary for building, installing,
  // and updating Android apps in AI Studio.
  signingConfigs {
    create("release") {
      val keystorePath = System.getenv("KEYSTORE_PATH") ?: "${rootDir}/my-upload-key.jks"
      storeFile = file(keystorePath)
      storePassword = System.getenv("STORE_PASSWORD")
      keyAlias = System.getenv("KEY_ALIAS")?.takeIf { it.isNotBlank() } ?: "upload"
      keyPassword = System.getenv("KEY_PASSWORD")
    }
    create("debugConfig") {
      storeFile = file("${rootDir}/debug.keystore")
      storePassword = "android"
      keyAlias = "androiddebugkey"
      keyPassword = "android"
    }
  }

  buildTypes {
    release {
      isCrunchPngs = false
      isMinifyEnabled = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      val releaseApiBase = (System.getenv("RELEASE_API_BASE_URL")
        ?: providers.gradleProperty("RELEASE_API_BASE_URL").orNull
        ?: "https://api.treeoflife-e1838.web.app/").let { if (it.endsWith("/")) it else "$it/" }
      buildConfigField("String", "API_BASE_URL", "\"$releaseApiBase\"")
      val releaseMetaUrl = (System.getenv("RELEASE_METADATA_URL")
        ?: providers.gradleProperty("RELEASE_METADATA_URL").orNull
        ?: "${releaseApiBase}api/app-release/latest")
      buildConfigField("String", "RELEASE_METADATA_URL", "\"$releaseMetaUrl\"")
      // Do not remove or modify this signingConfig assignment. It is necessary for Android apps in
      // AI Studio.
      signingConfig = signingConfigs.getByName("release")
    }
    debug {
      val debugApiBase = (System.getenv("DEBUG_API_BASE_URL")
        ?: providers.gradleProperty("DEBUG_API_BASE_URL").orNull
        ?: "http://10.0.2.2:3001/").let { if (it.endsWith("/")) it else "$it/" }
      buildConfigField("String", "API_BASE_URL", "\"$debugApiBase\"")
      buildConfigField("String", "RELEASE_METADATA_URL", "\"${debugApiBase}api/app-release/latest\"")
      // Do not remove or modify this signingConfig assignment. It is necessary for Android apps in
      // AI Studio.
      signingConfig = signingConfigs.getByName("debugConfig")
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
  }
  buildFeatures {
    compose = true
    buildConfig = true
  }
  testOptions { unitTests { isIncludeAndroidResources = true } }
  dependenciesInfo {
    includeInApk = false
    includeInBundle = true
  }
}

// Configure the Secrets Gradle Plugin to use .env and .env.example files
// to match the convention used in Web projects.
secrets {
  propertiesFileName = ".env"
  defaultPropertiesFileName = ".env.example"
  ignoreList.add("FIREBASE_APPCHECK_DEBUG_TOKEN")
  ignoreList.add("DATA_GOV_API_KEY")
  ignoreList.add("FIREBASE_CLIENT_EMAIL")
  ignoreList.add("FIREBASE_PRIVATE_KEY")
  ignoreList.add("FIREBASE_SERVICE_ACCOUNT")
  ignoreList.add("GEMINI_API_KEY")
  ignoreList.add("PORT")
  ignoreList.add("SCRAPER_RATE_LIMIT_MS")
  ignoreList.add("GEMINI_MODEL_LIVE")
  ignoreList.add("GEMINI_MODEL_CHAT")
  ignoreList.add("GEMINI_MODEL_PLANNING")
  ignoreList.add("GEMINI_MODEL_VISION")
  ignoreList.add("GEMINI_MODEL_FALLBACK")
  ignoreList.add("MONGODB_URI")
  ignoreList.add("MONGODB_DB_NAME")
  ignoreList.add("DB_MODE")
  ignoreList.add("DB_PRIMARY_READ")
  ignoreList.add("DB_DUAL_WRITE_STRICT")
  ignoreList.add("GITHUB_TOKEN")
  ignoreList.add("RELEASE_ADMIN_SECRET")
  ignoreList.add("APP_RELEASES_URL")
}

googleServices { missingGoogleServicesStrategy = MissingGoogleServicesStrategy.WARN }

// Dependencies for Tree of Life
dependencies {
  implementation(platform(libs.androidx.compose.bom))
  implementation(platform(libs.firebase.bom))
  implementation(libs.androidx.activity.compose)
  implementation(libs.androidx.camera.camera2)
  implementation(libs.androidx.camera.core)
  implementation(libs.androidx.camera.lifecycle)
  implementation(libs.androidx.camera.view)
  implementation(libs.androidx.compose.material.icons.core)
  implementation(libs.androidx.compose.material.icons.extended)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.graphics)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.datastore.preferences)
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.lifecycle.viewmodel.compose)
  implementation(libs.androidx.navigation.compose)
  implementation(libs.androidx.room.ktx)
  implementation(libs.androidx.room.runtime)
  implementation(libs.coil.compose)
  implementation(libs.converter.moshi)
  implementation(libs.firebase.ai)
  implementation(libs.firebase.firestore)
  implementation(libs.firebase.auth)
  implementation(libs.firebase.messaging)
  implementation(libs.androidx.credentials)
  implementation(libs.androidx.credentials.play.services)
  implementation(libs.googleid)
  implementation(libs.firebase.appcheck.recaptcha)
  implementation(libs.firebase.appcheck.debug)
  implementation(libs.kotlinx.coroutines.android)
  implementation(libs.kotlinx.coroutines.core)
  implementation(libs.logging.interceptor)
  implementation(libs.moshi.kotlin)
  implementation(libs.okhttp)
  // implementation(libs.play.services.location)
  implementation(libs.retrofit)
  implementation(libs.androidx.work.runtime.ktx)
  testImplementation(libs.androidx.compose.ui.test.junit4)
  testImplementation(libs.androidx.core)
  testImplementation(libs.androidx.junit)
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)
  testImplementation(libs.robolectric)
  androidTestImplementation(platform(libs.androidx.compose.bom))
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  androidTestImplementation(libs.androidx.espresso.core)
  androidTestImplementation(libs.androidx.junit)
  androidTestImplementation(libs.androidx.runner)
  debugImplementation(libs.androidx.compose.ui.test.manifest)
  debugImplementation(libs.androidx.compose.ui.tooling)
  "ksp"(libs.androidx.room.compiler)
  "ksp"(libs.moshi.kotlin.codegen)
}
