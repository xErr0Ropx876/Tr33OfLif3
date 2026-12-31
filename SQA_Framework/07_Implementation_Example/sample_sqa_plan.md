# Sample SQA Plan: Student Management System (SMS)

## Introduction

This document provides a complete, practical example of a **Software Quality Assurance Plan (SQAP)** modeled on **IEEE 730** and applied to an illustrative project: the **University Student Management System (SMS) v1.0.0**. It demonstrates how the abstract concepts from Sections `01` through `06` come together in a single executable plan from requirements through maintenance.

> **Illustrative Notice:** All project names, dates, team names, and metrics in Section `07_Implementation_Example/` are clearly labelled **illustrative academic examples** created to demonstrate the SQA framework end-to-end.

---

## Main Concepts: Student Management System SQA Plan

### 1. Purpose and Scope
* **Project Name:** Student Management System (SMS) – Release `v1.0.0` (Illustrative Project)
* **System Scope:** Web portal and REST API supporting Student Registration, Course Enrollment (max 24 credits), Faculty Grade Entry, Automated GPA Calculation (10.0 scale), and Transcript PDF Export.
* **Estimated Size:** `12 KLOC` (Frontend TypeScript/React + Backend Node/Express + PostgreSQL).

### 2. Referenced Standards & Models
* **ISO 9001:2015:** Organizational QMS governance (document control, internal audits, corrective actions).
* **ISO/IEC 25010:** Product quality targets (Functional Suitability, Security RBAC, < 1.5s search latency, Maintainability).
* **ISO/IEC/IEEE 12207:** SDLC process structure and Verification vs. Validation gates.
* **IEEE 730 / 1028 / 29119 / 29148 / 1044:** Templates for this SQA Plan, formal design reviews, test cases, SRS, and defect severity classification.

### 3. Baseline Requirements Covered (Excerpt from SRS)

| Requirement ID | Module | Summary Specification |
| :--- | :--- | :--- |
| **`REQ-AUTH-01`** | Authentication | Lock account for 15 min after 5 failed logins in 10 min; valid login `< 2s`. |
| **`REQ-STU-01`** | Registration | Assign unique Student ID, reject duplicate emails (HTTP 409), compute GPA on `10.0` scale rounded to 2 decimals. |
| **`REQ-ENR-01`** | Enrollment | Prevent student enrollment exceeding `24` semester credits or duplicate course registration. |
| **`REQ-GRD-02`** | Grading | Allow assigned Faculty only to enter numeric marks `0–100`; reject out-of-range inputs. |
| **`REQ-EXP-01`** | Transcripts | Generate downloadable PDF transcript including special characters (e.g., apostrophes, hyphens). |

### 4. SQA Organization & Responsibilities
* **Project Manager:** Owns schedule, risk register, and final release authorization.
* **SQA Manager:** Conducts Sprint-end audits using `05_Assessment/audit_checklist.md` and compiles the Quality Assessment Report.
* **Business Analyst:** Maintains baselined SRS and RTM (`REQ-*` to `TC-*`).
* **Software Developers:** Enforce ESLint/TypeScript rules, peer-review 100% of Pull Requests, and maintain `>= 80%` unit test coverage.
* **QA Engineer & Software Testers:** Execute `sample_test_cases.md` across Integration, System, and Regression cycles.
* **Security Engineer:** Audits RBAC checks (`Student` vs. `Faculty` vs. `Registrar`) and password hashing.
* **Configuration Manager:** Protects `main` branch, runs CI build/test pipelines, and manages staging/production deployment.
* **End User / Client (University Registrar):** Executes UAT and signs off prior to launch.

### 5. Lifecycle Quality Gates & Targets

| SDLC Phase | Required QA/QC Activity | Exit Criteria (Gate) |
| :--- | :--- | :--- |
| **Requirements** | SRS completeness check & RTM creation | 100% requirements have unique IDs & testable criteria |
| **Design** | IEEE 1028 Design Inspection & DB 3NF/RBAC review | Design Review Log signed by Architect, QA, and Security |
| **Development** | Static analysis (`tsc`, ESLint) + Peer PR Review + Unit Tests | 0 critical lint errors; 100% PR reviewed; `>= 80%` unit coverage |
| **Testing** | Integration, System, Security, and UAT execution | `>= 95%` Test Pass Rate; 0 open Critical/High defects; UAT signed |
| **Deployment** | Config verification, DB migration dry-run, Smoke Test | Smoke test `3/3` passed immediately post-deploy |
| **Maintenance** | Bug triage, RCA, mandatory regression test per patch | MTTR `<= 8 hours`; Defect Detection Rate `>= 90%` |

---

## Practical Example: End-to-End Application Flow

The diagram below traces how this SQA plan operates across the 8-week SMS development schedule:

```mermaid
flowchart LR
    W1["Weeks 1-2: Requirements & Design\n(SRS Baseline, RTM, RBAC Review)"] --> W3["Weeks 3-5: Development\n(PR Reviews, Static Analysis, Unit Tests)"]
    W3 --> W6["Weeks 6-7: System Testing & UAT\n(50 Test Cases, Security Scan, Registrar UAT)"]
    W6 --> W8["Week 8: Audit, Assessment & Launch\n(Audit Checklist, Quality Report, Smoke Test)"]
    W8 --> M["Post-Launch Maintenance\n(MTTR Monitoring, RCA, Regression Suite)"]
```

---

## Summary

This Sample SQA Plan translates organizational quality standards into concrete, measurable engineering rules for the Student Management System. To see how requirements from Section 3 are verified in practice, proceed to [sample_test_cases.md](sample_test_cases.md).
