# SQA Audit Checklist

## Introduction

An **SQA Audit Checklist** is a practical verification tool used by the SQA Manager, QA Engineers, and Internal Auditors to confirm that required engineering processes and deliverables were completed properly at each SDLC stage. Unlike software tests that check *product behavior*, this checklist checks *process compliance and evidence completeness*.

---

## Main Concepts

### How to Use This Checklist
* **Timing:** Executed at the end of major SDLC milestones (Design Sign-off, Pre-Release Gate, and Quarterly Internal Audits).
* **Scoring Options:** Mark each item **Yes (Compliant)**, **No (Non-Conformity)**, or **N/A**, and record the exact **Evidence Link** (document path, Git PR URL, CI build ID).
* **Follow-up:** Any **No** item requires a logged Corrective Action with an owner and target resolution date.

### Phase-by-Phase SQA Audit Checklist

| ID | SDLC Phase | Audit Question | Evidence Required | Status (Yes / No / N/A) |
| :--- | :--- | :--- | :--- | :--- |
| **AUD-01** | **Planning** | Is an approved SQA Plan created with measurable quality goals and defined roles? | Signed SQA Plan | `[ ]` |
| **AUD-02** | **Requirements** | Are all requirements uniquely numbered, clear, testable, and baselined? | Baselined SRS Document | `[ ]` |
| **AUD-03** | **Requirements** | Has a Requirements Traceability Matrix (RTM) been created and reviewed? | RTM Spreadsheet / File | `[ ]` |
| **AUD-04** | **Design** | Were High-Level and Low-Level designs peer-reviewed with recorded sign-offs? | Design Review Log | `[ ]` |
| **AUD-05** | **Design** | Were security boundaries (auth, RBAC, data privacy) explicitly validated in design? | Security Review Note | `[ ]` |
| **AUD-06** | **Development** | Does source code follow agreed style/coding standards without critical linter errors? | CI Static Analysis Log | `[ ]` |
| **AUD-07** | **Development** | Was 100% of merged code reviewed by at least one peer via Pull Request? | Git PR Approval History | `[ ]` |
| **AUD-08** | **Development** | Are automated unit tests written for core logic with coverage meeting target (`>= 80%`)? | Coverage Report | `[ ]` |
| **AUD-09** | **Testing** | Do test cases cover 100% of functional and security requirements in the RTM? | Test Suite & RTM | `[ ]` |
| **AUD-10** | **Testing** | Are all defects logged with severity, steps to reproduce, and verification status? | Issue Tracker Log | `[ ]` |
| **AUD-11** | **Testing** | Did the client/end-user complete and approve User Acceptance Testing (UAT)? | UAT Sign-off Record | `[ ]` |
| **AUD-12** | **Deployment** | Are production secrets, environment variables, and DB backups verified pre-launch? | Deployment Checklist | `[ ]` |
| **AUD-13** | **Deployment** | Were post-deployment smoke tests executed and passed immediately after launch? | Smoke Test Log | `[ ]` |
| **AUD-14** | **Maintenance** | Are production defects tracked with MTTR and Root Cause Analysis (RCA)? | Incident / RCA Log | `[ ]` |

---

## Practical Example: Internal Audit Spot-Check on Student Management System

During an internal audit of the **Student Management System (SMS)** before `v1.0.0` release:
* `AUD-01` through `AUD-11` scored **Yes** (RTM, PR reviews, 82% unit coverage, and UAT sign-off verified).
* `AUD-12` initially scored **No** because staging test credentials were left inside a sample `.env.example` comment that looked ambiguous.
* **Corrective Action:** The Configuration Manager clarified `.env.example` with explicit placeholder text and verified real production environment variables. `AUD-12` was re-audited and changed to **Yes** prior to release.

---

## Summary

An SQA Audit Checklist turns abstract standards (ISO 9001, ISO 12207, IEEE 1028) into concrete, repeatable verification steps. Using it consistently before releases builds reliable audit trails and prevents skipped quality gates.
