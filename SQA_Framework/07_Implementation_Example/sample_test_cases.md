# Sample Test Cases: Student Management System (SMS)

## Introduction

This document provides **ten practical, traceable test cases** structured according to **ISO/IEC/IEEE 29119 (formerly IEEE 829)** principles for the illustrative **Student Management System (SMS) v1.0.0**. Every test case maps directly back to a requirement ID defined in [sample_sqa_plan.md](sample_sqa_plan.md), demonstrating full Requirements Traceability Matrix (RTM) coverage across functional, boundary, security, and regression scenarios.

> **Illustrative Notice:** Test execution statuses and defect references below represent **illustrative pre-release cycle results** (`Release Candidate 1`) used in `sample_quality_report.md`.

---

## Main Concepts: Traceable Test Case Suite

### Requirements Traceability Summary

| Requirement ID | Linked Test Case IDs | Test Level |
| :--- | :--- | :--- |
| `REQ-AUTH-01` | `TC-001`, `TC-002` | Integration / Security |
| `REQ-STU-01` | `TC-003`, `TC-004`, `TC-005` | Integration / Unit |
| `REQ-ENR-01` | `TC-006`, `TC-007` | Unit / System |
| `REQ-GRD-02` | `TC-008`, `TC-009` | System / Security |
| `REQ-EXP-01` | `TC-010` | System / Regression |

---

### Detailed Test Case Specifications

| Test ID | Req ID | Title & Level | Preconditions | Test Steps & Input Data | Expected Result | Illustrative RC1 Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`TC-001`** | `REQ-AUTH-01` | **Valid Faculty Login & Latency**<br>*(System)* | Active account `prof.rao@uni.edu` exists. | 1. Open login page.<br>2. Enter valid email & password.<br>3. Click "Sign In". | Redirected to Faculty Dashboard in `< 2.0s`; JWT session active. | **PASS** *(0.6s)* |
| **`TC-002`** | `REQ-AUTH-01` | **Brute-Force Account Lockout**<br>*(Security)* | Account `student10@uni.edu` unlocked. | 1. Submit wrong password `5` consecutive times within `2 min`.<br>2. Attempt valid password on 6th try. | Account locks after 5th attempt (`HTTP 423`); 6th try blocked for 15 min with lockout notice. | **PASS** |
| **`TC-003`** | `REQ-STU-01` | **Register New Student Successfully**<br>*(Integration)* | Logged in as `Registrar`. | 1. `POST /api/students` with `{name: "Asha Kulkarni", email: "asha@uni.edu"}`. | `HTTP 201 Created`; unique ID assigned (e.g., `STU-2026-001`). | **PASS** |
| **`TC-004`** | `REQ-STU-01` | **Reject Duplicate Student Email**<br>*(Integration)* | `asha@uni.edu` already registered. | 1. `POST /api/students` with `{name: "Asha K", email: "asha@uni.edu"}`. | `HTTP 409 Conflict`; inline message `"Email already registered"`; no duplicate DB row. | **PASS** |
| **`TC-005`** | `REQ-STU-01` | **GPA Calculation & Zero-Credit Guard**<br>*(Unit)* | Unit test suite loaded. | 1. Call `calculateGpa([{credits:4, gp:9}, {credits:3, gp:8}])`.<br>2. Call `calculateGpa([])` (0 credits). | 1. Returns `8.57`.<br>2. Returns `0.00` cleanly without `NaN` or division-by-zero crash. | **PASS** |
| **`TC-006`** | `REQ-ENR-01` | **Course Enrollment Within Credit Limit**<br>*(System)* | Student enrolled in `20` credits; `CS301` is `4` credits. | 1. Search `"CS301"`.<br>2. Click "Enroll". | Enrollment succeeds; credit total updates to `24/24`; timetable shows `CS301`. | **PASS** |
| **`TC-007`** | `REQ-ENR-01` | **Block Enrollment Exceeding 24 Credits**<br>*(Boundary)* | Student already enrolled in `22` credits; `CS302` is `4` credits. | 1. Attempt to enroll in `CS302` (`22 + 4 = 26`). | Enrollment blocked with clear warning: `"Exceeds 24-credit semester maximum"`. | **PASS** |
| **`TC-008`** | `REQ-GRD-02` | **Reject Out-of-Range Numeric Marks**<br>*(Boundary)* | Logged in as Faculty for `CS301`. | 1. Enter mark `105` and submit.<br>2. Enter mark `-5` and submit. | Both rejected on UI and backend (`HTTP 400`); error prompt `"Marks must be 0–100"`. | **PASS** |
| **`TC-009`** | `REQ-GRD-02` | **Unauthorized Student Grade Edit Blocked**<br>*(Security)* | Logged in as `Student` (`STU-2026-001`). | 1. Send direct `PUT /api/grades/101` with `{marks: 99}` using student bearer token. | Server rejects with `HTTP 403 Forbidden`; database grade unchanged. | **PASS** |
| **`TC-010`** | `REQ-EXP-01` | **Transcript PDF Export with Special Characters**<br>*(System / Regression)* | Student `Liam O'Connor` exists with completed course grades. | 1. Open `Liam O'Connor` profile.<br>2. Click "Export Official Transcript PDF". | Valid PDF downloads cleanly; name renders properly as `Liam O'Connor` *(Verifies fix for `BUG-204`)*. | **PASS** *(Re-verified after fix)* |

---

## Practical Example: How Failures in Cycle 1 Were Handled

During an earlier sprint test cycle (before `Release Candidate 1`), two minor UI bugs were observed in the full `50`-test-case suite (`48/50` passed = `96.0%`):
* `TC-010` originally failed on names with apostrophes (`BUG-204`), which the Developer fixed alongside a unit regression test (`test_transcript_special_characters`). In RC1, `TC-010` passed.
* Two minor cosmetic layout tests (`TC-042`, `TC-049` on narrow mobile viewports — `BUG-205`, `BUG-206`) remained open as Low-severity UI polish items and are transparently documented in [sample_quality_report.md](sample_quality_report.md).

---

## Summary

Structured test cases ensure repeatable verification across positive flows, boundary values (`24` credits, `0–100` marks), security authorization (`HTTP 403`), and regression fixes (`TC-010`). Every test case provides objective audit evidence for the Quality Assessment Report.
