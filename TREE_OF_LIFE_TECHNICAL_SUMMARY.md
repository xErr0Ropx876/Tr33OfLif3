# Tree of Life (ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ - Krishi Intelligence)
## Comprehensive Technical Architecture, Implementation & Changelog

> **Purpose of this document:**  
> This file provides an exhaustive, production-grade technical overview of the **Tree of Life** Android application. It details the architecture, design system, screen-by-screen feature implementations, navigation flows, bug fixes, layout logic, and key data models. You can paste this directly to any software engineering assistant or team for review, extension, and optimization.

---

## 1. Project Overview & Product Philosophy

- **Application Name:** Tree of Life (ಕೃಷಿ ಜ್ಞಾನ ವ್ಯವಸ್ಥೆ - Krishi Intelligence)
- **Target Audience:** Smallholder farmers in Karnataka, India (specifically optimized for Haveri, Davangere, and Shimoga agricultural clusters).
- **Core Problem Solved:** Bridging on-device pathogen genomics and leaf disease diagnostics with district-level APMC Mandi price intelligence and 12-month farm cash-flow management. Farmers receive not just a Latin pathogen name, but immediate financial impact calculations (₹ loss prevented vs cost of treatment), mill payment delay warnings, and liquidity solutions.
- **Visual Design Paradigm:** **Retro-OS / Neo-brutalist Agronomy UI**.
  - Solid 1dp/1.5dp black borders (`TolInk` - `#1A1A1A`).
  - Hard, unblurred drop shadows (2dp–4dp offsets).
  - Pastel paper aesthetic (`TolCream`, `TolButter`, `TolMint`, `TolPeach`, `TolLavender`, `TolPink`, `TolCoral`).
  - Terminal-style window title bars with colored window control dots (red, yellow, green) and badge chips (`[ LIVE MANDI ]`, `[ ONLINE ]`, `[ 3 ACTIVE ]`).
  - High-density typography (14sp–22sp for primary values) ensuring readability for rural users in bright outdoor sunlight.
  - **Zero-emoji rule:** System icons exclusively use Material Symbols vectors and ASCII glyphs (`::`, `✦`, `[ TAG ]`, `→`, `✓`) to maintain an authentic, high-reliability retro OS feel.
  - **Full bilingual localization:** Seamless top-bar toggle between English (`EN`) and Kannada (`ಕನ್ನಡ`).
  - **Complete Dark Mode Support:** Theme-aware palette switching with high-contrast surfaces.

---

## 2. Technical Stack & Architecture

- **Language:** Kotlin 2.0+
- **UI Toolkit:** Jetpack Compose (Material Design 3 + custom Retro-OS design system tokens)
- **Architecture Pattern:** Clean MVVM (Model-View-ViewModel) with reactive state streams
- **State Management:** Kotlin Coroutines & `MutableStateFlow` in `FarmRepository`
- **Navigation:** Single-Activity Compose router in `MainActivity.kt` with a navigation history stack and full Android gesture/hardware `BackHandler` support
- **System Insets & Edge-to-Edge:** `enableEdgeToEdge()` enabled; explicit status bar (`statusBarsPadding()`) and navigation bar (`navigationBarsPadding()`) handling
- **Text-to-Speech (TTS):** Native Android `android.speech.tts.TextToSpeech` engine with Kannada (`kn-IN`) and English voice synthesis
- **Testing:** Local JVM & Robolectric unit testing suite (`gradle :app:testDebugUnitTest`)

---

## 3. Directory & File Structure

```text
/
├── app/
│   ├── build.gradle.kts                      # Dependencies, plugins & SDK configurations
│   └── src/
│       ├── main/
│       │   ├── AndroidManifest.xml           # Permissions (Camera, Vibration, Network)
│       │   ├── java/com/example/
│       │   │   ├── MainActivity.kt           # Edge-to-edge root, routing stack, top/bottom bars, assistant host
│       │   │   ├── data/
│       │   │   │   └── FarmRepository.kt     # Centralized state (language, dark mode, alerts, activities, diagnostics)
│       │   │   ├── ui/
│       │   │   │   ├── components/
│       │   │   │   │   ├── NavigationBars.kt     # SharedTopBar (status-safe) & SharedBottomBar (5 tabs)
│       │   │   │   │   ├── RetroComponents.kt   # RetroWindow, RetroButton, MarqueeTicker, IconChip
│       │   │   │   │   └── FloatingAiAssistant.kt # Gesture-driven, edge-snapping, 10% idle-sunken AI assistant
│       │   │   │   ├── screens/
│       │   │   │   │   ├── HomeScreen.kt             # Main dashboard, profile, diagnosis card, cash pulse, APMC pulse
│       │   │   │   │   ├── LeafCameraScreen.kt       # Viewfinder, 3-angle capture sequence (Upper/Canopy/Underside)
│       │   │   │   │   ├── VarietySelectionScreen.kt # 3-layer identification: AI, Seed Packet OCR, 50+ DB
│       │   │   │   │   ├── AnalysingScreen.kt        # 3-step live analysis pipeline with animated progress
│       │   │   │   │   ├── DiagnosisResultScreen.kt  # Detailed pathogen report, ₹ economics, audio, remedy Rx
│       │   │   │   │   ├── ExpertConsentDialog.kt    # Encrypted low-confidence escalation dialog
│       │   │   │   │   ├── FarmPlanScreen.kt         # Activities list, 12-month cash-flow chart, advisory flags
│       │   │   │   │   ├── ScenarioCompareScreen.kt  # 3-way cash deficit resolution comparison
│       │   │   │   │   ├── AddActivityScreen.kt      # Form to register new crop/livestock allocations
│       │   │   │   │   ├── MarketScreen.kt           # APMC Mandi price curves, mill delay tracker, buffer rules
│       │   │   │   │   ├── AlertsScreen.kt           # Weather, pest warnings, audio readout, mark-all-read
│       │   │   │   │   ├── ExpertPortalScreen.kt     # Specialist queue for escalated crop cases
│       │   │   │   │   └── SettingsScreen.kt         # Privacy, telemetry toggles, offline model management
│       │   │   │   └── theme/
│       │   │   │       ├── Color.kt                  # Pastel retro tokens (TolCream, TolButter, TolMint, TolPink, etc.)
│       │   │   │       ├── Theme.kt                  # Dynamic & static Light/Dark M3 ColorScheme
│       │   │   │       └── Type.kt                   # Scaled typography scale (titleMedium 18sp, bodyLarge 15sp)
│       │   └── res/values/strings.xml
│       └── test/java/com/example/
│           ├── ExampleRobolectricTest.kt
│           └── ExampleUnitTest.kt
├── metadata.json
└── settings.gradle.kts
```

---

## 4. Screen-by-Screen Implementation & Flow Details

### 4.1 Navigation Shell (`MainActivity.kt` & `NavigationBars.kt`)
- **SharedTopBar:**
  - Placed inside `Scaffold(topBar = { ... })`.
  - Applies `statusBarsPadding()` so system clock (`6:30`), battery, and Wi-Fi indicators sit cleanly above the interactive elements with unified surface background.
  - Houses the brand identity (`Tree of Life` / `ಕೃಷಿ ಮಾರ್ಗದರ್ಶಿ`), Farmer/Expert role toggle badge, Dark/Light mode button, and bilingual toggle (`EN / ಕನ್ನಡ`).
  - Supports automatic sub-screen back-arrow button connected to the Compose routing history stack.
- **SharedBottomBar:**
  - 5 primary tabs: `Home`, `Scan`, `Plan`, `Market`, `Alerts`.
  - Active tab is highlighted with a retro `TolButter` container with 1.5dp border and hard shadow.
  - The `Alerts` tab displays a live reactive badge pill for unread alerts.
  - Safe navigation insets via `navigationBarsPadding()`.

---

### 4.2 Home Screen (`HomeScreen.kt`)
1. **Marquee Ticker Tape:**
   - Smooth continuous sliding marquee animating from left to right at a relaxed ~35-40px/s speed, displaying live mandi rates, weather alerts, and PMFBY insurance deadlines.
2. **`KRISHI_PROFILE.SYS` Window:**
   - Farmer identity ("Namaskara, Ramesh Gowda"), Haveri cluster location, 3-acre allocation summary, and status badges (`[ KHARIF 2025 ACTIVE ]`, `[ SOIL MOISTURE 78% ]`).
   - Settings gear shortcut.
3. **Primary Action Cards:**
   - Direct launch tiles for **Scan Crop Leaf** (instant diagnosis via camera) and **12-Mo Farm Plan** (cash flow & buffer manager).
4. **`DIAGNOSIS_LOG.DAT` Window:**
   - Shows most recent field diagnosis: **Rice Blast (*Magnaporthe oryzae*)** with `94% MATCH` badge.
   - Recommended field treatment prescription card: **Tricyclazole 75 WP** at ₹600/acre; spray between 4:00 PM – 6:00 PM to save ₹11,600 crop yield.
   - Actions to view full diagnosis result or re-scan immediately.
5. **`CASH_FLOW_PULSE.EXE` Window:**
   - July liquidity gap alert card (`-₹12,400 DEFICIT` during Kharif fertilizer purchase cycle).
   - Direct CTA to simulate 3 resolution scenarios (`ScenarioCompareScreen`).
6. **`APMC_PULSE.DAT` Window (Live Mandi Spotlight):**
   - High-density market pulse layout:
     - **Spot Rate Highlight Card:** `Paddy (IR64 / Sona Masoori)` with green live indicator, `Arrivals: 420 Bags Today · Grade A`, current price `₹2,180/qtl`, and `+₹40 ↑ (+1.8%)` trend chip.
     - **MSP Benchmark Strip:** `Govt MSP: ₹2,183/qtl` vs spot spread (`-₹3 vs MSP`).
     - **Regional Mandi Grid:** Real-time 3-column comparisons for Davangere (`₹2,210 (+₹70)`), Shimoga (`₹2,160 (=)`), and Ranebennur (`₹2,195 (+₹25)`).
     - Full-width CTA to open the full `MarketScreen`.

---

### 4.3 Leaf Camera & Diagnostics (`LeafCameraScreen.kt`, `VarietySelectionScreen.kt`, `AnalysingScreen.kt`, `DiagnosisResultScreen.kt`)
1. **Viewfinder & HUD (`LeafCameraScreen.kt`):**
   - Live camera capture flow with CameraX integration, fallback high-res macro specimen images, torch toggle, 3x3 framing grid toggle, quality meter (`✓ QUALITY: GOOD (94%)`), and reticle guidance.
   - **3-Angle Capture Sequence:** Enforces 3 distinct angles for reliable diagnosis:
     1. Upper leaf surface
     2. Canopy context
     3. Leaf underside / neck
   - Camera & Gallery picker support.
   - "Processed on this phone · 100% Private" edge computation guarantee badge.
2. **Variety Selection Wizard (`VarietySelectionScreen.kt`):**
   - Multi-layer variety identification:
     - **Layer 1 (AI auto-detect):** Identifies BPT-5204 (Samba Mahsuri) with 82% confidence from venation ratio.
     - **Layer 2 (Seed Packet OCR):** Optical scanner targeting government certification tag / lot number.
     - **Layer 3 (Karnataka Registry):** Searchable list of 50+ registered Karnataka paddy cultivars (BPT 5204, MTU 1010, Jaya, Swarna, etc.).
3. **Live Analysis Pipeline (`AnalysingScreen.kt`):**
   - Multi-step animated progress indicators (Pathogen detection -> Variety alignment -> Economic fusion) with agronomy tips.
4. **Diagnosis Result (`DiagnosisResultScreen.kt`):**
   - Pathogen report: Rice Blast (*Magnaporthe oryzae*), 94% confidence gauge.
   - Comprehensive Rx treatment plan (chemical dosage, water volume, spray timing).
   - Economic balance sheet: Cost of treatment (₹600) vs crop value protected (+₹11,600) vs potential yield loss (-₹14,200).
   - Kannada/English voice readout playback.
   - Low-confidence Expert Consent Overlay (`ExpertConsentDialog.kt`) for end-to-end encrypted second opinions.

---

### 4.4 12-Month Farm Plan & Cash Flow (`FarmPlanScreen.kt`, `ScenarioCompareScreen.kt`)
1. **`YOUR_ACTIVITIES.DAT`:**
   - Active crop & livestock registry: Rice (IR64), Sugarcane, Murrah cross buffaloes.
   - Badges for category (`CROP`, `LIVESTOCK`) with overflow protection and active treatment flags.
2. **`CASH_FLOW.EXE` Annual Projection:**
   - Net forecast: `+ ₹1,42,800` surplus.
   - **12-Month Bar Chart Box:**
     - Interactive month selection (`JUN` through `MAY`).
     - **Unified Baseline Alignment:** Each month column uses `verticalAlignment = Alignment.Bottom` with a fixed-height bar box (`80.dp`) and `contentAlignment = Alignment.BottomCenter`.
     - All 12 month labels sit strictly on the **same horizontal line**.
     - Color-coded: Mint for surplus months (e.g. November paddy harvest `+₹48,000`), Pink for deficit months (e.g. July fertilizer purchase `-₹12,400`).
3. **`ADVISORY_FLAGS.SYS`:**
   - 3 actionable risk advisories:
     1. **Liquidity gap in July (`URGENT`)**
     2. **Concentration risk (`PORTFOLIO`)** — 65% revenue tied to sugarcane.
     3. **Payment delay advisory (`TIMELINE`)** — Sugarcane mills typically paying 8 months late in Mudhol/Haveri circle.
   - Every badge enforces single-line rendering (`maxLines = 1`, `softWrap = false`) with `Modifier.weight(1f)` on titles, eliminating vertical text stretching.
4. **Scenario Comparator (`ScenarioCompareScreen.kt`):**
   - Compares 3 concrete solutions to eliminate the July -₹12,400 liquidity gap:
     1. **Kisan Credit Card (KCC) Drawdown** (7% subsidized interest).
     2. **Tomato Intercropping in Sugarcane furrows** (60-day cash turnover).
     3. **Advance Milk Contract Sale** via KMF dairy milk route.

---

### 4.5 Market & APMC Intelligence (`MarketScreen.kt`)
- Live mandi price tracking across Haveri, Davangere, Mudhol, and Hubli APMCs.
- Commodity tabs: Paddy, Maize, Sugarcane, Cotton.
- Historical trend curves and arrivals volume tracker.
- **Sugar Mill Bad Debt & Delay Tracker:** Displays verified average payment delay days per mill to protect farmers from cash flow crunches.

---

### 4.6 Regional Alerts & Weather (`AlertsScreen.kt`)
- Filterable alert feed: Weather (Heavy rain warnings), Disease outbreaks (Blast in neighbouring taluks), Price spikes, and Subsidy deadlines.
- Audio speech readout of urgent alerts in Kannada and English.
- "Mark All Read" action updating the reactive bottom navigation badge.

---

### 4.7 Expert Portal & Verification (`ExpertPortalScreen.kt`)
- Dedicated UI for agronomists and university extension officers.
- Case queue with pathogen verification cards, confidence distribution graphs, and one-tap farmer prescription feedback.

---

## 5. Floating AI Assistant (`FloatingAiAssistant.kt`)

The app includes an omnipresent, gesture-driven floating AI assistant mascot specifically designed for rural usability:

### 5.1 Gesture Dragging & Automatic Edge Snapping
- **Long-Press Activation:** User presses and holds the circular mascot button for ~500ms.
- **Haptic Feedback:** Triggers device vibration and tactile haptic response.
- **Scale Feedback:** Enlarges to 1.25x scale to clearly indicate drag readiness.
- **Automatic Edge Snapping:** When released anywhere on screen, it computes the nearest side edge (left or right) and cleanly snaps there via a spring animation (`Spring.DampingRatioMediumBouncy`), ensuring it never blocks middle content.

### 5.2 Idle Sinking Mechanism (10% Visible Edge Tab)
- **Automatic Inactivity Timer:** If untouched and unexpanded for 3 seconds, the assistant automatically enters an **idle state** (`isIdle = true`).
- **90% Sunken Offset:**
  - Shifts horizontally by `68dp` towards the docked edge.
  - 16dp of padding is covered, and ~52dp (90%) of the 58dp button is pushed off-screen.
  - **Exactly ~10% (~6dp)** remains peeking out from the screen edge.
- **Visual Peek Indicator:**
  - When docked on the right: Displays an inward-pointing chevron (`<`) on a bright Coral background with a solid retro border.
  - When docked on the left: Displays an inward-pointing chevron (`>`).
- **Touch-to-Appear Interaction:**
  - Tapping the 10% visible peek tab immediately wakes the assistant up (`isIdle = false`), playing haptic feedback and spring-animating it out to **100% full view**.
  - Tapping again expands the assistant dialog bubble.
  - Closing the dialog or ending a drag resets the 3-second timer, after which it smoothly glides back into the edge.

### 5.3 Contextual Knowledge & Voice
- Detects the active screen (`currentScreen`) and delivers screen-specific advice in both Kannada and English.
- Native Text-to-Speech (TTS) playback button.
- Voice input mic interface and quick navigation chips (`Scan`, `Plan`, `Market`).

---

## 6. Critical Bug Fixes & Refactoring Changelog

| Component | Issue Identified | Root Cause | Engineering Solution |
| :--- | :--- | :--- | :--- |
| **`SharedTopBar`** | Clock (`6:30`), Wi-Fi, and battery overlapped app logo and language toggle. | Missing system window insets when `enableEdgeToEdge()` was active. | Added `.statusBarsPadding()` to the TopBar's inner `Row`, allowing the surface background to cover the status bar while padding the content down. |
| **`APMC_PULSE.DAT` (`HomeScreen.kt`)** | Massive 200dp+ empty void inside the card; price (`₹2,180`) pushed off-screen. | Row items lacked `weight(1f)`, causing unconstrained intrinsic measurement; nested double `12.dp` padding. | Applied `Modifier.weight(1f)` to commodity info column, removed redundant nested padding, and added an MSP benchmark strip + 3-mandi rate comparison grid. |
| **`ADVISORY_FLAGS.SYS` (`FarmPlanScreen.kt`)** | Badges wrapped vertically into single-character toothpicks (`T \n I \n M \n E \n L \n I \n N \n E` over 8 lines); card stretched vertically. | Title text filled 95% of row width; badge container had no minimum width and lacked `softWrap = false`. | Added `Modifier.weight(1f)` to flag titles, added `wrapContentWidth()` and `softWrap = false` + `maxLines = 1` on all badges. |
| **`CASH_FLOW.EXE` Chart (`FarmPlanScreen.kt`)** | Month labels (`JUN` to `MAY`) floated at uneven vertical positions. | Chart row used `verticalAlignment = CenterVertically`, centering each bar+text column independently. | Changed row alignment to `Alignment.Bottom` and wrapped each bar in a fixed `80.dp` container with `Alignment.BottomCenter`, ensuring a unified horizontal baseline for all labels. |
| **`YOUR_ACTIVITIES.DAT` (`FarmPlanScreen.kt`)** | Activity tags wrapped awkwardly (e.g. `LIVESTOC \n K`, `CRO \n P`). | Left title row lacked `weight(1f)`, squeezing the right tag container. | Added `weight(1f)` to title row and `softWrap = false` to activity category chips. |
| **Double Nested Padding Across Cards** | Content felt cramped ("100 sq ft room with 40 sq ft occupied"). | `RetroWindow` already provided `12.dp` internal padding; inner composables were re-applying another `10.dp`–`12.dp` padding. | Stripped all duplicate padding from child columns inside `RetroWindow`. |
| **Floating Assistant Idle State** | Assistant was permanently occupying screen space when inactive. | No idle state existed. | Introduced `isIdle` state with 3-second timer, 68dp edge offset (leaving 10% visible tab with directional chevron), and touch-to-appear wake-up. |

---

## 7. Design Tokens & Styling Cheat Sheet

```kotlin
// Pastel Palette (com.example.ui.theme.Color.kt)
val TolCream    = Color(0xFFFFFBEA) // Primary retro background
val TolButter   = Color(0xFFFFEDB3) // Window header / Active tabs
val TolMint     = Color(0xFFC7F3D6) // Good quality / Success / Surplus
val TolPeach    = Color(0xFFFFD8B8) // Neutral highlights / OCR
val TolLavender = Color(0xFFE5DEFF) // Compare / Scenario cards
val TolPink     = Color(0xFFFFD1DC) // Deficit / Alerts / Urgent
val TolCoral    = Color(0xFFFF6B6B) // Primary action buttons / AI Mascot
val TolInk      = Color(0xFF1A1A1A) // High-contrast border & text

// Typography Scale (com.example.ui.theme.Type.kt)
// titleLarge:  22sp, FontWeight.Black
// titleMedium: 18sp, FontWeight.Bold
// bodyMedium:  14sp, FontWeight.Normal, lineHeight = 19sp
// labelMedium: 12sp, FontWeight.Bold
// labelSmall:  10sp–11sp, FontWeight.Black
```

---

## 8. Verification & Test Commands

To verify and test changes on this codebase:
- **Build & Verification:** `compile_applet` (invokes Android Gradle assembly).
- **Unit & Robolectric Tests:** Run via shell:
  ```bash
  gradle :app:testDebugUnitTest
  ```
  *(Note: Always use `gradle`, never `./gradlew` in this container).*

---

*Generated for AI coding assistants and software engineering review.*
