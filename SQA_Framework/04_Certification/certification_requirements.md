# Certification Requirements

## Introduction

Achieving organizational certification (such as **ISO 9001:2015**) requires concrete, auditable evidence rather than verbal promises. External auditors look for alignment between **what an organization says it does** (documented policies and plans), **what it actually does** (project execution records), and **how it improves** (metrics and corrective actions).

> **Key Reminder:** Only an organization's **Quality Management System (QMS)** receives formal certification under **ISO 9001**. Technical references such as **ISO/IEC 25010** (product quality model), **ISO/IEC/IEEE 12207** (lifecycle processes), and **IEEE 730/1028/29119** support certification readiness by providing disciplined engineering practices, even though they do not issue separate certifications.

---

## Main Concepts

### Core Certification Requirements Checklist

To pass an ISO 9001 certification audit, a software organization must satisfy requirements across five operational areas:

#### 1. Context, Scope, and Leadership Commitment
* Clearly defined QMS scope (e.g., *"Design, development, testing, and maintenance of web and mobile enterprise applications"*).
* Documented **Quality Policy** signed by top management and communicated to every employee.
* Measurable **Quality Objectives** (e.g., maintaining UAT defect escape rate < 2% and critical defect MTTR < 24 hours).

#### 2. Documented Information & Baseline Control
Auditors check that critical artifacts are version-controlled, reviewed, and protected against unauthorized edits:
* Project SQA Plans and SDLC Process Guides.
* Baselined Software Requirements Specifications (SRS) and change request logs.
* Architecture/Design documents and peer review approval logs.
* Source code repositories with access control and release tags.

#### 3. Competency, Roles, and Infrastructure
* Clearly assigned roles and accountability (e.g., RACI matrix covering Project Manager, SQA Manager, Developers, Testers, Configuration Manager).
* Training records showing staff know coding standards, security practices, and testing tools.
* Reliable build, test, and staging environments managed under Configuration Management.

#### 4. Operational Control & Traceability Evidence
* Objective proof that SDLC gates were executed on active projects:
  * Requirements Traceability Matrix (RTM) linking Requirements $\rightarrow$ Design $\rightarrow$ Test Cases.
  * Code review sign-offs and static analysis reports.
  * Executed test logs (Unit, Integration, System, UAT) and defect resolution histories.
  * Deployment verification (smoke test logs) and rollback plans.

#### 5. Performance Evaluation & Non-Conformity Handling
* Scheduled **Internal Audit Reports** covering all departments/projects.
* **Management Review Meeting Minutes** demonstrating executive oversight of quality metrics and customer satisfaction trends.
* **Corrective Action Records (CARs)** documenting Root Cause Analysis and verification that fixes resolved recurring problems.

---

### Certifiable vs. Non-Certifiable Quality Frameworks

| Standard / Model | Role in Certification | Explanation |
| :--- | :--- | :--- |
| **ISO 9001:2015** | **Certifiable Organizational QMS** | Audited by accredited certification bodies (registrars); grants a 3-year certificate with annual surveillance. |
| **ISO/IEC 25010** | **Not a Certification** (Product Model) | Evaluates product characteristics (Reliability, Security, etc.). Used to define measurable quality goals inside an ISO 9001 QMS. |
| **ISO/IEC/IEEE 12207** | **Not a Certification** (Lifecycle Reference) | Defines SDLC engineering processes; often used to implement the technical clauses of ISO 9001 for software teams. |
| **IEEE Standards** | **Not a Certification** (Engineering Practice) | Supplies templates and procedures (SQA Plans, Reviews, Test Docs) that act as audit evidence. |

---

## Practical Example: Pre-Audit Evidence Package for the Student Management System

Before calling an External Auditor, the **Student Management System (SMS)** team prepares its evidence folder:

| Requirement | Concrete Evidence Artifact Prepared | Status |
| :--- | :--- | :--- |
| Quality Planning | `sample_sqa_plan.md` approved by PM & SQA Manager | Ready |
| Requirement Traceability | RTM linking `REQ-STU-01..05` to `TC-001..010` | Ready |
| Development Control | Git PR log showing 100% peer review & zero linter errors | Ready |
| Testing Verification | Test execution summary (`sample_quality_report.md`) & UAT sign-off | Ready |
| Internal Audit & Improvement | Internal Audit Report + Root Cause Analysis for `BUG-204` | Ready |

---

## Summary

Meeting certification requirements comes down to **consistency and verifiable evidence**. When teams naturally record their reviews, trace their requirements to tests, audit their own compliance, and fix root causes through corrective actions, passing an ISO 9001 external audit becomes a smooth confirmation of everyday engineering excellence.
