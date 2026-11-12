# Local Inference Service Contract

This document specifies the exact REST API contract for the future on-premise / edge inference service.
When the environment variable `DIAGNOSIS_PROVIDER=local` is set, the Tree of Life backend will forward requests to `${LOCAL_INFERENCE_URL}` instead of Google Gemini.

---

## Architecture Overview

```
                      +-----------------------------+
                      |   Tree of Life Express API  |
                      +--------------+--------------+
                                     |
              +----------------------+----------------------+
              | (DIAGNOSIS_PROVIDER=gemini)                 | (DIAGNOSIS_PROVIDER=local)
              v                                             v
     +-----------------+                        +-----------------------+
     |  Google Gemini  |                        | Local Python / FastAPI|
     |   Vision API    |                        |     Microservice      |
     +-----------------+                        +-----------+-----------+
                                                            |
                                        +-------------------+-------------------+
                                        |                   |                   |
                                        v                   v                   v
                               +-----------------+ +-----------------+ +-----------------+
                               | EfficientNet-B0 | |   Florence-2    | |   Qwen2.5-VL    |
                               | (Classification)| |(OCR/Localization| |(Phenotype Logic)|
                               +-----------------+ +-----------------+ +-----------------+
```

---

## 1. POST `/diagnose`

### Request Payload (`application/json`)

```json
{
  "images": [
    {
      "angle": "upper",
      "mimeType": "image/jpeg",
      "dataBase64": "<base64_encoded_jpeg_max_1024px>"
    },
    {
      "angle": "canopy",
      "mimeType": "image/jpeg",
      "dataBase64": "<base64_encoded_jpeg_max_1024px>"
    },
    {
      "angle": "underside",
      "mimeType": "image/jpeg",
      "dataBase64": "<base64_encoded_jpeg_max_1024px>"
    }
  ],
  "context": {
    "crop": "paddy",
    "variety": "BPT-5204",
    "district": "Haveri",
    "acres": 3.0
  }
}
```

### Response Payload (`application/json`)

```json
{
  "isPlant": true,
  "crop": "paddy",
  "varietyGuess": {
    "name": "BPT-5204 (Samba Mahsuri)",
    "confidence": 0.88
  },
  "imageQuality": {
    "score": 0.92,
    "issues": []
  },
  "diagnosis": {
    "nameEn": "Rice Blast",
    "nameKn": "ಭತ್ತದ ಬೆಂಕಿ ರೋಗ",
    "pathogen": "Magnaporthe oryzae",
    "type": "fungal",
    "confidence": 0.94,
    "severity": "moderate",
    "symptoms": [
      "Spindle-shaped lesions with grayish centers and brown borders",
      "Collar rot present on lower leaf sheaths"
    ],
    "reasoning": "High humidity (>85%) combined with characteristic diamond lesions on upper foliage confirms blast infection."
  },
  "differentials": [
    {
      "name": "Brown Spot (Bipolaris oryzae)",
      "confidence": 0.05
    },
    {
      "name": "Bacterial Leaf Blight (Xanthomonas oryzae)",
      "confidence": 0.01
    }
  ],
  "treatmentIds": [
    "tricyclazole_75_wp",
    "pseudomonas_fluorescens_wp"
  ],
  "needsExpert": false
}
```

---

## 2. POST `/ocr-seed-tag`

### Request Payload (`application/json`)

```json
{
  "image": {
    "mimeType": "image/jpeg",
    "dataBase64": "<base64_encoded_jpeg>"
  }
}
```

### Response Payload (`application/json`)

```json
{
  "varietyName": "BPT-5204",
  "lotNo": "KSC-2025-098",
  "certification": "Certified Grade-1",
  "germinationRate": 85.0,
  "purityRate": 98.5,
  "rawText": "KARNATAKA STATE SEEDS CORP LTD... BPT 5204..."
}
```

---

## 3. Error Handling

All error responses must follow RFC 7807 Problem Details:

```json
{
  "error": {
    "code": "IMAGE_QUALITY_INSUFFICIENT",
    "message": "Specimen is out of focus or lacks sufficient foliar detail.",
    "details": ["Blurriness detected on angle 'upper'"]
  }
}
```
