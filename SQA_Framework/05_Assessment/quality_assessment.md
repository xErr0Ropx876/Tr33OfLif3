# Software Quality Assessment

## Introduction

**Software Quality Assessment** is the structured process of collecting objective evidence—metrics, test outcomes, static analysis scans, and audit findings—to judge whether a software product and its engineering processes are ready for the next milestone or production release. Rather than relying on intuition, quality assessment applies transparent **Go / Conditional-Go / No-Go** criteria.

---

## Quality Assessment Workflow Diagram

```mermaid
flowchart TD
    A["1. Define Assessment Scope\n& Target Thresholds (SQA Plan)"] --> B["2. Collect Quantitative Metrics\n(Coverage, Defect Density, Pass %, MTTR)"]
    B --> C["3. Collect Qualitative Evidence\n(Audit Checklists, Code Reviews, UAT Notes)"]
    C --> D["4. Evaluate Against ISO/IEC 25010\n& Exit Criteria"]
    D --> E{"All Critical Criteria Met?"}
    E -- "Yes" --> F["Decision: GO\n(Approve Release)"]
    E -- "Minor Open Risks Only" --> G["Decision: CONDITIONAL GO\n(Release with Tracked Action Plan)"]
    E -- "Critical Defects or Gate Failure" --> H["Decision: NO-GO\n(Return to Dev/QA for Remediation)"]
    F --> I["5. Publish Quality Assessment Report\n& Update Continuous Improvement Log"]
    G --> I
    H --> I
```

---

## Main Concepts

### Purpose
* Provide management and clients with an honest, data-backed picture of software quality.
* Identify hidden risks (e.g., untested modules, unresolved security issues, technical debt) before users experience them.
* Drive continuous process improvement by highlighting recurring failure patterns.

### Dimensions Assessed
A complete quality assessment examines two distinct pillars:
1. **Product Quality Assessment (ISO/IEC 25010 focus):**
   * Are functional requirements implemented accurately?
   * Are there any open Critical or High severity defects?
   * Do performance, security, reliability, and maintainability measurements meet baseline targets?
2. **Process Quality Assessment (ISO 9001 / 12207 focus):**
   * Were peer reviews, requirements traceability, and configuration management baselines followed?
   * Did all SDLC stages pass their internal audit checks?

### Release Decision Criteria

| Decision | Condition | Required Action |
| :--- | :--- | :--- |
| **GO (Approved)** | `0` Critical/High defects; Test Pass Rate `>= 95%`; Code Coverage `>= 80%`; Audit Checklist compliant. | Proceed to Deployment & Smoke Testing. |
| **CONDITIONAL GO** | `0` Critical defects; minor Low/Medium cosmetic defects have documented workarounds; client accepts waiver. | Deploy with scheduled patch ticket in next sprint. |
| **NO-GO (Blocked)** | `>= 1` Critical/Security defect OR Pass Rate `< 95%` OR missing UAT/traceability sign-off. | Block release; assign urgent remediation to Dev & re-run regression suite. |

---

## Practical Example: Student Management System (SMS) Gate Assessment

At the end of Sprint 4 for the **Student Management System**, the SQA Manager leads the release readiness assessment:
* **Metrics Reviewed:** Code coverage = `82%` (target `80%`), Test Pass Rate = `96%` (target `95%`), Defect Density = `1.5/KLOC` (target `< 2.0`).
* **Open Defects Inspected:** Zero Critical defects; 2 Low-severity UI alignment issues (`BUG-205`, `BUG-206`).
* **Audit Check:** All 10 sample test cases trace to SRS requirements; database migration dry-run succeeded.
* **Outcome:** Because no Critical/High defects remain and all quantitative thresholds pass, the team issues a **GO (Approved with Minor Follow-Ups)** decision and documents it in the Quality Assessment Report (`07_Implementation_Example/sample_quality_report.md`).

---

## Summary

Quality Assessment turns raw engineering outputs into clear governance decisions. By combining quantitative metrics, qualitative audit checks, and strict Go/No-Go rules, organizations protect both users and engineering credibility.
