# SQA Responsibility Matrix (RACI)

## Introduction

While role descriptions clarify individual duties, teams also need an unambiguous quick-reference grid showing who executes, approves, advises on, and stays updated about every major SQA activity. This document provides a **RACI Matrix** spanning all ten SQA roles across the complete SDLC and audit lifecycle.

---

## Main Concepts: RACI Definitions

* **R – Responsible:** The person or role who actually *does the work* to complete the task. (At least one `R` per row.)
* **A – Accountable:** The single decision-maker who *owns the final outcome* and signs off on the work. (**Strictly one `A` per row** to avoid split accountability.)
* **C – Consulted:** Subject-matter experts providing two-way input *before* the activity is finalized.
* **I – Informed:** Stakeholders kept updated on outcomes or milestones via one-way communication.

---

## Full SQA RACI Matrix

*(Legend: PM = Project Manager, SQA = SQA Manager, Dev = Software Developer, QA = QA Engineer, Tester = Software Tester, BA = Business Analyst, CM = Configuration Manager, Sec = Security Engineer, Client = End User / Client, Auditor = External Auditor)*

| SQA Activity / Deliverable | PM | SQA | Dev | QA | Tester | BA | CM | Sec | Client | Auditor |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Create & Approve Project SQA Plan** | C | **A / R** | I | C | I | C | C | C | I | I |
| **2. Requirements Gathering & SRS Authoring** | I | I | C | C | I | **R** | I | C | **A** | — |
| **3. Requirements Validation & Traceability (RTM)** | I | **A** | C | **R** | C | **R** | I | C | C | — |
| **4. System Design & Architecture Review** | I | C | **A / R** | C | I | C | C | **R** | I | — |
| **5. Coding Standards & Static Analysis Compliance** | I | **A** | **R** | C | I | — | **R** | C | — | — |
| **6. Peer Code Reviews (Pull Requests)** | I | I | **A / R** | C | — | — | C | C | — | — |
| **7. Unit Test Authoring & Execution** | I | I | **A / R** | C | I | — | C | — | — | — |
| **8. Integration & System Test Design / Automation** | I | **A** | C | **R** | **R** | C | C | C | — | — |
| **9. Manual Test Execution & Defect Logging** | I | I | C | **A** | **R** | C | I | — | — | — |
| **10. Security Vulnerability & RBAC Verification** | I | **A** | C | C | I | — | C | **R** | — | — |
| **11. User Acceptance Testing (UAT) & Sign-off** | C | I | I | C | C | **R** | I | — | **A / R** | — |
| **12. Build Packaging, Tagging & Release Deployment** | **A** | C | I | C | C | I | **R** | C | I | — |
| **13. Release Go / No-Go Quality Gate Assessment** | **A** | **R** | I | C | I | C | C | C | I | — |
| **14. Internal Quality Audit (ISO 9001 Readiness)** | C | **A / R** | C | C | C | C | C | C | — | I |
| **15. External Certification Audit** | C | **R** | C | C | I | I | C | C | — | **A / R** |
| **16. Post-Release Maintenance & Root Cause Analysis** | I | **A** | **R** | **R** | C | C | C | C | I | — |

*(Note: In rows marked `A / R`, the Accountable owner also performs the primary execution work, which is common in lean academic or small agile teams. External Auditors are marked `—` for internal day-to-day activities because they remain independent until formal audit cycles.)*

---

## Practical Example: Applying RACI During Release Week

Before deploying `v1.0.0` of the **Student Management System (SMS)**:
* **Row 11 (UAT):** The **End User / Client** (University Registrar) is Accountable (`A`) and Responsible (`R`) for executing UAT scenarios, supported by the **Business Analyst** (`R`) and consulted **QA Engineer** (`C`).
* **Row 12 (Deployment):** The **Configuration Manager** (`R`) executes the production build and migration script while the **Project Manager** (`A`) holds final schedule authority.
* **Row 13 (Quality Gate):** The **SQA Manager** (`R`) compiles the metrics and audit checklist into the Quality Assessment Report so the **Project Manager** (`A`) can issue an informed Go/No-Go decision.

---

## Summary

The RACI Matrix eliminates ambiguity across all 10 SQA roles. By assigning a single Accountable owner (`A`) and explicit Responsible executors (`R`) for every lifecycle phase, teams maintain smooth collaboration without duplicated effort or skipped reviews.
