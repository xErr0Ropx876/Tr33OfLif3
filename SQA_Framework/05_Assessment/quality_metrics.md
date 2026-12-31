# Software Quality Metrics

## Introduction

*"You cannot improve what you cannot measure."* **Software Quality Metrics** translate subjective impressions ("the app feels buggy" or "testing went fine") into objective, quantitative numbers. Teams use these metrics during Quality Assessment to decide whether a build is safe to release and where engineering processes need improvement.

All example calculations below use consistent **illustrative values** based on our Student Management System (SMS) case study (12 KLOC codebase).

---

## Main Concepts: Core SQA Metrics

### 1. Defect Density
* **Definition:** Measures the number of confirmed defects found in a software module or release relative to its code size (typically per thousand lines of code, KLOC).
* **Formula:**
  $$\text{Defect Density} = \frac{\text{Total Confirmed Defects}}{\text{Size in KLOC}}$$
* **Example Calculation:**
  * Confirmed defects found during testing: `18`
  * Codebase size: `12 KLOC` (12,000 lines of code)
  * $\text{Defect Density} = \frac{18}{12} = 1.5\text{ defects/KLOC}$
* **Interpretation:** Lower values indicate cleaner code. Generally, `< 2.0 defects/KLOC` before UAT is healthy for academic/enterprise web systems; a sudden spike in one module signals weak design or rushed coding needing refactoring.

---

### 2. Test Coverage (Code & Requirement Coverage)
* **Definition:** Measures the percentage of source code (lines/branches) or documented requirements exercised by automated or manual tests.
* **Formula:**
  $$\text{Code Coverage (\%)} = \left( \frac{\text{Lines or Statements Executed by Tests}}{\text{Total Executable Lines or Statements}} \right) \times 100$$
* **Example Calculation:**
  * Lines executed by automated Jest/unit suite: `4,100`
  * Total executable lines in SMS backend: `5,000`
  * $\text{Code Coverage} = \left(\frac{4,100}{5,000}\right) \times 100 = 82.0\%$
* **Interpretation:** `80%+` is a strong industry target for core business logic. Note that high coverage guarantees code *ran*, not that assertions were meaningful—so pair code coverage with **Requirement Coverage** (percentage of SRS requirements linked to executed test cases, targeting `100%`).

---

### 3. Defect Detection Rate (DDR / Defect Removal Efficiency)
* **Definition:** Measures how effectively the team catches defects *before* software reaches end users (also known as Defect Removal Efficiency, DRE).
* **Formula:**
  $$\text{DDR (\%)} = \left( \frac{\text{Defects Found Pre-Release (QA/Testing)}}{\text{Defects Found Pre-Release} + \text{Defects Found Post-Release (Production)}} \right) \times 100$$
* **Example Calculation:**
  * Defects found before release (Code Review + System Testing + UAT): `18`
  * Defects reported by users in the first month of production: `2`
  * $\text{DDR} = \left(\frac{18}{18 + 2}\right) \times 100 = 90.0\%$
* **Interpretation:** Higher is better (`>= 90%` is strong; `< 80%` means too many bugs are escaping into production and testing gaps exist).

---

### 4. Test Pass Percentage
* **Definition:** Measures the proportion of executed test cases in a test cycle that passed without failing.
* **Formula:**
  $$\text{Test Pass Percentage (\%)} = \left( \frac{\text{Number of Passed Test Cases}}{\text{Total Executed Test Cases}} \right) \times 100$$
* **Example Calculation:**
  * Total test cases executed in Release Candidate 1: `50`
  * Passed test cases: `48` (2 failed due to minor UI validation bugs)
  * $\text{Test Pass Percentage} = \left(\frac{48}{50}\right) \times 100 = 96.0\%$
* **Interpretation:** Most release gates require `>= 95%` pass rate overall and `100%` pass rate on critical/security test cases.

---

### 5. Mean Time to Repair (MTTR)
* **Definition:** Measures the average time elapsed from when a failure or bug is reported/detected until a verified fix is restored to operation.
* **Formula:**
  $$\text{MTTR} = \frac{\text{Total Downtime or Resolution Hours Across Incidents}}{\text{Number of Resolved Incidents}}$$
* **Example Calculation:**
  * 4 production/staging bugs resolved in `2h`, `4h`, `6h`, and `8h` respectively:
  * $\text{MTTR} = \frac{2 + 4 + 6 + 8}{4} = \frac{20}{4} = 5.0\text{ hours}$
* **Interpretation:** Lower MTTR reflects strong observability, clean modular code, and fast CI/CD rollback/patching. Critical defects typically target MTTR `< 4–24 hours`.

---

### 6. Customer Satisfaction (CSAT)
* **Definition:** Measures how satisfied end users or clients are with the delivered software's usability, reliability, and value (typically collected via post-release or post-UAT surveys on a 1–5 scale).
* **Formula:**
  $$\text{CSAT (\%)} = \left( \frac{\text{Number of Positive Responses (4 or 5 out of 5)}}{\text{Total Survey Responses}} \right) \times 100$$
* **Example Calculation:**
  * Post-UAT & Semester-Launch survey responses: `40` staff/students
  * Responses rating 4 (Satisfied) or 5 (Very Satisfied): `35`
  * $\text{CSAT} = \left(\frac{35}{40}\right) \times 100 = 87.5\%$
* **Interpretation:** `>= 80%` shows strong user acceptance; low CSAT despite high test pass rates warns of misunderstood requirements or poor UX.

---

### 7. Reliability (System Availability & MTBF)
* **Definition:** Measures the probability that the software operates consistently without failure over a specified period (aligned with ISO/IEC 25010 Reliability). Often expressed via **Availability (%)** or **Mean Time Between Failures (MTBF)**.
* **Formula:**
  $$\text{Availability (\%)} = \left( \frac{\text{MTBF}}{\text{MTBF} + \text{MTTR}} \right) \times 100 \quad \text{where} \quad \text{MTBF} = \frac{\text{Total Operating Time}}{\text{Number of Failures}}$$
* **Example Calculation:**
  * Operating window: `720 hours` (30 days); `2` minor outages totaling `2 hours` downtime (`MTTR = 1 hr`):
  * $\text{MTBF} = \frac{720 - 2}{2} = 359\text{ hours}$
  * $\text{Availability} = \left(\frac{359}{359 + 1}\right) \times 100 = 99.72\%$
* **Interpretation:** High availability (`>= 99.5%` for campus portals; `>= 99.9%` for mission-critical services) demonstrates strong fault tolerance and error recovery.

---

### 8. Maintainability (Cyclomatic Complexity & Change Failure Rate)
* **Definition:** Evaluates how easily engineers can understand, modify, and extend the codebase without introducing regressions (ISO/IEC 25010 Maintainability). Measured via **Average Cyclomatic Complexity** (number of independent execution paths per function) and **Change Failure Rate (CFR)**.
* **Formula:**
  $$\text{Average Cyclomatic Complexity} = \frac{\sum \text{Decision Paths }(E - N + 2P)}{\text{Total Functions}}$$
  $$\text{Change Failure Rate (\%)} = \left( \frac{\text{Deployments Causing Failure or Hotfix}}{\text{Total Deployments}} \right) \times 100$$
* **Example Calculation:**
  * Static analyzer inspects `120` functions with total complexity score `420`: $\text{Avg Complexity} = \frac{420}{120} = 3.5$
  * Out of `10` deployments, `1` required a rollback/hotfix: $\text{CFR} = \left(\frac{1}{10}\right) \times 100 = 10\%$
* **Interpretation:** Average Cyclomatic Complexity `<= 10` per function indicates readable, modular, easily testable code; CFR `<= 15%` demonstrates safe, maintainable deployments.

---

## Practical Example Summary Table

| Metric | Target Threshold | SMS Illustrative Value | Status |
| :--- | :--- | :--- | :--- |
| **Defect Density** | `< 2.0 / KLOC` | `1.5 / KLOC` | Pass |
| **Test Coverage** | `>= 80%` | `82.0%` | Pass |
| **Defect Detection Rate** | `>= 90%` | `90.0%` | Pass |
| **Test Pass Percentage** | `>= 95%` | `96.0%` | Pass |
| **MTTR** | `<= 8 hours` | `5.0 hours` | Pass |
| **Customer Satisfaction** | `>= 80%` | `87.5%` | Pass |
| **Reliability (Availability)** | `>= 99.5%` | `99.72%` | Pass |
| **Maintainability (Avg Complexity)** | `<= 10.0` | `3.5` | Pass |

---

## Summary

Together, these eight metrics cover **code health** (Defect Density, Maintainability), **verification thoroughness** (Test Coverage, Test Pass Percentage, DDR), **operational resilience** (MTTR, Reliability), and **business value** (CSAT). Relying on a balanced scorecard prevents teams from gaming any single metric.
