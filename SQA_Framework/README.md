# Software Quality Assurance (SQA) Framework

## Introduction

Welcome to the **Software Quality Assurance (SQA) Framework**. This directory provides a complete, structured, academic, and practical reference explaining how software quality is planned, implemented, monitored, assessed, and continuously improved across the entire Software Development Life Cycle (SDLC).

Software Quality Assurance (SQA) is a systematic, process-oriented discipline that ensures software products meet both stakeholder expectations and recognized engineering standards. Unlike ad-hoc bug fixing at the end of a project, SQA embeds quality practices into every phase—from initial requirements gathering to long-term maintenance.

---

## Core Distinctions

Understanding this framework begins with two foundational distinctions in software engineering:

| Concept A | Concept B | Key Difference |
| :--- | :--- | :--- |
| **Quality Assurance (QA)** | **Quality Control (QC)** | **QA** is *process-oriented* and focuses on preventing defects by improving how work is done (e.g., audits, coding standards, reviews). **QC** is *product-oriented* and focuses on detecting defects in finished or intermediate artifacts (e.g., unit tests, system testing). |
| **Process Quality** | **Product Quality** | **Process Quality** evaluates how effectively the team builds software (e.g., ISO 9001, ISO/IEC/IEEE 12207). **Product Quality** evaluates the characteristics of the software itself (e.g., ISO/IEC 25010 reliability, security, usability). |

---

## Framework Overview & SDLC Flow

The diagram below shows how the five architectural layers of SQA wrap around the six SDLC stages and connect to standards, roles, assessment, and certification.

```mermaid
flowchart LR
    subgraph Layers["SQA Framework Layers"]
        direction TB
        L1["1. Quality Planning Layer"] --> L2["2. Quality Assurance Layer"]
        L2 --> L3["3. Quality Control Layer"]
        L3 --> L4["4. Quality Assessment Layer"]
        L4 --> L5["5. Continuous Improvement Layer"]
        L5 -. "Feedback Loop" .-> L1
    end

    subgraph SDLC["SDLC Lifecycle Stages"]
        direction LR
        S1["Requirements"] --> S2["Design"] --> S3["Development"] --> S4["Testing"] --> S5["Deployment"] --> S6["Maintenance"]
    end

    Layers --> SDLC
```

---

## Complete Navigation Guide

### 1. SQA Architecture (`01_Architecture/`)
Explains the five-layer SQA framework and how planning, assurance, control, assessment, and continuous improvement interact.
* [sqa_architecture.md](01_Architecture/sqa_architecture.md) — Detailed breakdown of all five architectural layers and QA vs. QC roles.
* [architecture_diagram.md](01_Architecture/architecture_diagram.md) — Visual Mermaid architecture diagrams showing layer interactions and data flow.

### 2. SQA Life-Cycle Components (`02_Lifecycle_Components/`)
Demonstrates how quality activities, deliverables, and reviews are integrated into every SDLC stage.
* [requirements_quality.md](02_Lifecycle_Components/requirements_quality.md) — Requirement validation, completeness, traceability, and consistency checks.
* [design_quality.md](02_Lifecycle_Components/design_quality.md) — Architecture validation, design reviews, and modularity evaluation.
* [development_quality.md](02_Lifecycle_Components/development_quality.md) — Coding standards, peer code reviews, and static code analysis.
* [testing_quality.md](02_Lifecycle_Components/testing_quality.md) — Unit, integration, system, and user acceptance testing (UAT).
* [deployment_quality.md](02_Lifecycle_Components/deployment_quality.md) — Release validation, configuration verification, and smoke/deployment testing.
* [maintenance_quality.md](02_Lifecycle_Components/maintenance_quality.md) — Defect tracking, regression testing, and post-release continuous improvement.

### 3. Software Quality Standards (`03_Standards/`)
Covers international standards distinguishing organizational QMS, product quality models, and lifecycle processes.
* [iso_9001.md](03_Standards/iso_9001.md) — Organizational Quality Management Systems (QMS) and PDCA cycle.
* [iso_25010.md](03_Standards/iso_25010.md) — Systems and Software Quality Requirements and Evaluation (SQuaRE) product quality model.
* [iso_12207.md](03_Standards/iso_12207.md) — ISO/IEC/IEEE 12207 Software Life Cycle Processes.
* [ieee_standards.md](03_Standards/ieee_standards.md) — Relevant IEEE standards for SQA plans, software testing, reviews, and requirements.

### 4. Certification (`04_Certification/`)
Explains how organizations achieve and maintain formal quality certification.
* [certification_process.md](04_Certification/certification_process.md) — Step-by-step ISO 9001 certification workflow, internal/external audits, and surveillance.
* [certification_requirements.md](04_Certification/certification_requirements.md) — Prerequisites, documented evidence, and clear clarification on certifiable vs. non-certifiable standards.

### 5. Software Quality Assessment (`05_Assessment/`)
Provides quantitative formulas, audit checklists, and formal reporting structures to evaluate quality objectively.
* [quality_metrics.md](05_Assessment/quality_metrics.md) — Formulas, worked calculations, and interpretation for 8 key SQA metrics.
* [quality_assessment.md](05_Assessment/quality_assessment.md) — Assessment workflow from metric collection to release readiness decisions.
* [audit_checklist.md](05_Assessment/audit_checklist.md) — Practical phase-by-phase SQA audit checklist.
* [assessment_report_template.md](05_Assessment/assessment_report_template.md) — Reusable template for formal quality assessment reports.

### 6. Human Roles and Responsibilities (`06_Human_Roles/`)
Defines the 10 key human roles in SQA and maps their accountability across activities.
* [roles_and_responsibilities.md](06_Human_Roles/roles_and_responsibilities.md) — Detailed profiles and interactions for all 10 SQA roles.
* [responsibility_matrix.md](06_Human_Roles/responsibility_matrix.md) — Full RACI Matrix (Responsible, Accountable, Consulted, Informed).

### 7. Practical Implementation Example (`07_Implementation_Example/`)
Applies the entire framework end-to-end to an illustrative **Student Management System (SMS)** project.
* [sample_sqa_plan.md](07_Implementation_Example/sample_sqa_plan.md) — Complete SQA plan for the Student Management System.
* [sample_test_cases.md](07_Implementation_Example/sample_test_cases.md) — Structured functional, validation, and security test cases for SMS.
* [sample_quality_report.md](07_Implementation_Example/sample_quality_report.md) — Complete sample assessment report with clearly labelled illustrative metrics, defects, risks, and recommendations.

---

## Practical Example: Connecting Theory to Practice

While this `SQA_Framework` uses a universal **Student Management System (SMS)** in Section 07 for clear academic demonstration, the exact same principles apply to complex production systems (such as dual-stack mobile/web platforms requiring automated CI unit tests, strict schema validation, security access rules, and audit logging).

## Summary

This repository serves as a self-contained textbook and operational toolkit for Software Quality Assurance. Readers new to SQA should start with `01_Architecture/sqa_architecture.md`, progress through `02_Lifecycle_Components/` and `03_Standards/`, and review `07_Implementation_Example/` to see all concepts united in one coherent example.
