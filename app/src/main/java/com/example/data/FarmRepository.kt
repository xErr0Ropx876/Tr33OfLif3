package com.example.data

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

class FarmRepository {

    private val _isKannada = MutableStateFlow(false)
    val isKannada: StateFlow<Boolean> = _isKannada.asStateFlow()

    private val _isDarkMode = MutableStateFlow(false)
    val isDarkMode: StateFlow<Boolean> = _isDarkMode.asStateFlow()

    private val _isExpertMode = MutableStateFlow(false)
    val isExpertMode: StateFlow<Boolean> = _isExpertMode.asStateFlow()

    private val _activities = MutableStateFlow(
        listOf(
            CropActivity(
                id = "1",
                nameEn = "Rice (IR64)",
                nameKn = "ಭತ್ತ (IR64)",
                type = ActivityType.CROP,
                varietyEn = "BPT-5204 (Samba Mahsuri)",
                varietyKn = "ಸಾಂಬಾ ಮಸೂರಿ",
                area = "2 acres · Kharif 2025",
                sowMonth = "June 2025",
                harvestMonth = "Nov 2025",
                statusAlert = "Blast treatment active (D-4)",
                monthlyEstimate = 15000,
                isAlertUrgent = true
            ),
            CropActivity(
                id = "2",
                nameEn = "Sugarcane",
                nameKn = "ಕಬ್ಬು",
                type = ActivityType.CROP,
                varietyEn = "Co 86032",
                varietyKn = "ಕೋ 86032",
                area = "1 acre · Annual rotation",
                sowMonth = "Feb 2025",
                harvestMonth = "Jan 2026",
                statusAlert = "Jaggery mill processing contracted",
                monthlyEstimate = 22000,
                isAlertUrgent = false
            ),
            CropActivity(
                id = "3",
                nameEn = "Buffaloes",
                nameKn = "ಎಮ್ಮೆಗಳು",
                type = ActivityType.LIVESTOCK,
                varietyEn = "2 animals (Murrah cross)",
                varietyKn = "ಮುರ್ರಾ ತಳಿ (2)",
                area = "Daily dairy route",
                sowMonth = "Year-round",
                harvestMonth = "Ongoing",
                statusAlert = "Milk income: ₹4,800/mo",
                monthlyEstimate = 4800,
                isAlertUrgent = false
            )
        )
    )
    val activities: StateFlow<List<CropActivity>> = _activities.asStateFlow()

    private val _alerts = MutableStateFlow(
        listOf(
            FarmAlert(
                id = "a1",
                category = AlertCategory.WEATHER,
                titleEn = "Heavy rain forecast — next 3 days",
                titleKn = "ಮುಂದಿನ 3 ದಿನ ಭಾರಿ ಮಳೆ ಮುನ್ಸೂಚನೆ",
                descriptionEn = "IMD warns 60-80mm rainfall in Haveri. Delay pesticide application. Risk of fungal spread.",
                descriptionKn = "ಹಾವೇರಿಯಲ್ಲಿ 60-80ಮಿಮೀ ಮಳೆ ಎಚ್ಚರಿಕೆ. ಕೀಟನಾಶಕ ಸಿಂಪಡಣೆಯನ್ನು 2 ದಿನ ಮುಂದೂಡಿ.",
                timestamp = "2 hours ago",
                actionTextEn = "View Weather Radar",
                actionTextKn = "ಮಳೆ ರೇಡಾರ್ ವೀಕ್ಷಿಸಿ",
                isUnread = true
            ),
            FarmAlert(
                id = "a2",
                category = AlertCategory.PRICE,
                titleEn = "Rice price up +₹40 at Haveri APMC",
                titleKn = "ಹಾವೇರಿ ಮಂಡಿಯಲ್ಲಿ ಭತ್ತದ ಬೆಲೆ +₹40 ಏರಿಕೆ",
                descriptionEn = "₹2,180/qtl today. Consider selling if you have stored stock.",
                descriptionKn = "ಇಂದು ಕ್ವಿಂಟಾಲ್‌ಗೆ ₹2,180. ದಾಸ್ತಾನು ಇದ್ದರೆ ಮಾರಾಟ ಮಾಡಲು ಯೋಚಿಸಿ.",
                timestamp = "5 hours ago",
                actionTextEn = "Compare Mandis",
                actionTextKn = "ಮಂಡಿ ದರ ಹೋಲಿಕೆ",
                isUnread = true
            ),
            FarmAlert(
                id = "a3",
                category = AlertCategory.DISEASE,
                titleEn = "Rice Blast outbreak — Haveri district",
                titleKn = "ಹಾವೇರಿ ಜಿಲ್ಲೆಯಲ್ಲಿ ಬೆಂಕಿ ರೋಗ ತೀವ್ರತೆ",
                descriptionEn = "12 new cases reported this week. Apply preventive Tricyclazole if not already treated.",
                descriptionKn = "ಈ ವಾರ 12 ಹೊಸ ಪ್ರಕರಣಗಳು ದೃಢಪಟ್ಟಿವೆ. ಮುನ್ನೆಚ್ಚರಿಕೆಯಾಗಿ ಟ್ರೈಸೈಕ್ಲಾಜೋಲ್ ಸಿಂಪಡಿಸಿ.",
                timestamp = "Yesterday",
                actionTextEn = "Find Subsidy Info",
                actionTextKn = "ಸಬ್ಸಿಡಿ ಮಾಹಿತಿ ಪಡೆಯಿರಿ",
                isUnread = true
            ),
            FarmAlert(
                id = "a4",
                category = AlertCategory.CASH,
                titleEn = "Liquidity gap approaching — July",
                titleKn = "ಜುಲೈ ತಿಂಗಳಲ್ಲಿ ಹಣಕಾಸಿನ ಕೊರತೆ",
                descriptionEn = "Your farm plan shows ₹12,400 shortfall in July. Tap to explore scenarios.",
                descriptionKn = "ನಿಮ್ಮ ಕೃಷಿ ಯೋಜನೆಯಲ್ಲಿ ಜುಲೈನಲ್ಲಿ ₹12,400 ಕೊರತೆ ಕಂಡುಬಂದಿದೆ. ಪರಿಹಾರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.",
                timestamp = "2 days ago",
                actionTextEn = "Simulate Solutions",
                actionTextKn = "ಪರ್ಯಾಯ ಸನ್ನಿವೇಶ ನೋಡಿ",
                isUnread = false
            ),
            FarmAlert(
                id = "a5",
                category = AlertCategory.INSURANCE,
                titleEn = "PMFBY enrollment deadline — 15 days left",
                titleKn = "ಬೆಳೆ ವಿಮೆ (PMFBY) ನೋಂದಣಿಗೆ 15 ದಿನ ಬಾಕಿ",
                descriptionEn = "Kharif rice insurance premium: ₹900 for 2 acres. Enroll at your bank or CSC.",
                descriptionKn = "ಖಾರೀಫ್ ಭತ್ತದ ವಿಮೆ ಕಂತು: 2 ಎಕರೆಗೆ ₹900. ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಅಥವಾ ಸಿಎಸ್ಸಿ ಕೇಂದ್ರದಲ್ಲಿ ನೋಂದಾಯಿಸಿ.",
                timestamp = "3 days ago",
                actionTextEn = "Download Form / Details",
                actionTextKn = "ವಿಮೆ ಅರ್ಜಿ ವಿವರಗಳು",
                isUnread = false
            ),
            FarmAlert(
                id = "a6",
                category = AlertCategory.FOLLOW_UP,
                titleEn = "Recheck treated rice field",
                titleKn = "ಔಷಧಿ ಸಿಂಪಡಿಸಿದ ಭತ್ತದ ಗದ್ದೆ ಪರಿಶೀಲಿಸಿ",
                descriptionEn = "7 days since Tricyclazole application. Scan again to monitor recovery.",
                descriptionKn = "ಟ್ರೈಸೈಕ್ಲಾಜೋಲ್ ಸಿಂಪಡಿಸಿ 7 ದಿನಗಳಾಗಿವೆ. ಚೇತರಿಕೆ ತಿಳಿಯಲು ಎಲೆ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ.",
                timestamp = "5 days ago",
                actionTextEn = "Open Leaf Camera",
                actionTextKn = "ಕ್ಯಾಮೆರಾ ತೆರೆಯಿರಿ",
                isUnread = false
            )
        )
    )
    val alerts: StateFlow<List<FarmAlert>> = _alerts.asStateFlow()

    private val _mandiPrices = MutableStateFlow(
        listOf(
            MandiPrice("Rice (IR64)", "ಭತ್ತ - IR64", "Common", "Haveri APMC", 2180, "qtl", "+₹40 ↑", true),
            MandiPrice("Sona Masuri", "ಸೋನಾ ಮಸೂರಿ", "Medium slender", "Davangere APMC", 2250, "qtl", "-₹15 ↓", false),
            MandiPrice("Sugarcane", "ಕಬ್ಬು", "Co 86032", "Mudhol", 3100, "ton", "+₹50 ↑", true),
            MandiPrice("Maize", "ಮೆಕ್ಕೆಜೋಳ", "Hybrid", "Haveri APMC", 2090, "qtl", "No change →", true),
            MandiPrice("Groundnut", "ಕಡಲೆಕಾಯಿ", "TMV-2", "Davangere APMC", 5400, "qtl", "+₹120 ↑", true)
        )
    )
    val mandiPrices: StateFlow<List<MandiPrice>> = _mandiPrices.asStateFlow()

    private val _buyers = MutableStateFlow(
        listOf(
            BuyerRecord("Haveri APMC Direct", "7 days", "RELIABLE", "ವಿಶ್ವಾಸಾರ್ಹ", "4.2 / 5.0"),
            BuyerRecord("Shree Traders (local)", "21 days", "MODERATE", "ಮಧ್ಯಮ", "3.2 / 5.0"),
            BuyerRecord("Mudhol Sugar Mill", "8 months", "LONG DELAY", "ತೀವ್ರ ವಿಳಂಬ", "1.8 / 5.0 (DELAY)", isSevereDelay = true),
            BuyerRecord("eNAM Online (Direct DBT)", "15 days", "RELIABLE", "ನೇರ ಪಾವತಿ", "4.9 / 5.0")
        )
    )
    val buyers: StateFlow<List<BuyerRecord>> = _buyers.asStateFlow()

    private val _triageCases = MutableStateFlow(
        listOf(
            TriageCase("A-0142", "Paddy / Rice", "IR64 / BPT-5204", "Haveri / Savanur", "Rice Blast", "Magnaporthe oryzae", 87, "1h 42m left", CaseUrgency.HIGH),
            TriageCase("A-0143", "Sugarcane", "Co 86032", "Mudhol / Bagalkot", "Red Rot", "Colletotrichum", 72, "2h 14m left", CaseUrgency.HIGH),
            TriageCase("B-0891", "Cotton", "Bt RCH-2", "Davangere / Honnali", "Bacterial Blight", "Xanthomonas", 91, "4h 10m left", CaseUrgency.MEDIUM),
            TriageCase("B-0892", "Maize", "NK 6240", "Haveri / Ranebennur", "Fall Armyworm", "Spodoptera", 84, "5h 32m left", CaseUrgency.MEDIUM),
            TriageCase("A-0144", "Chilli", "Byadgi KDL", "Haveri / Byadgi", "Anthracnose Fruit Rot", "Colletotrichum", 94, "0h 48m left", CaseUrgency.HIGH),
            TriageCase("B-0895", "Groundnut", "TMV-2", "Davangere / Harapanahalli", "Tikka Leaf Spot", "Cercospora", 79, "6h 15m left", CaseUrgency.MEDIUM),
            TriageCase("C-0210", "Paddy", "JGL 1798", "Mudhol / Lokapur", "Zinc Deficiency", "Physiological", 88, "11h 00m left", CaseUrgency.ROUTINE)
        )
    )
    val triageCases: StateFlow<List<TriageCase>> = _triageCases.asStateFlow()

    fun toggleLanguage() {
        _isKannada.update { !it }
    }

    fun toggleDarkMode() {
        _isDarkMode.update { !it }
    }

    fun toggleRole() {
        _isExpertMode.update { !it }
    }

    fun markAllAlertsRead() {
        _alerts.update { list -> list.map { it.copy(isUnread = false) } }
    }

    fun addActivity(activity: CropActivity) {
        _activities.update { listOf(activity) + it }
    }

    fun reportBuyerDelay(buyerName: String) {
        _buyers.update { list ->
            list.map {
                if (it.name == buyerName) it.copy(avgDelay = "${it.avgDelay} (Reported)") else it
            }
        }
    }
}
