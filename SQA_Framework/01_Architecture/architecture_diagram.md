# SQA Architecture Diagrams

## Introduction

Visualizing the Software Quality Assurance (SQA) architecture clarifies how governance layers, engineering activities, standards, and feedback loops operate together. This document presents two complementary views: the **Layered SQA Architecture** and the **QA vs. QC Interaction Flow** across the development pipeline.

---

## Main Concepts: Layered SQA Architecture

The architecture diagram below illustrates how the five core layers interact with organizational standards, human roles, and the SDLC execution pipeline.

```mermaid
flowchart TB
    STD["Standards & Guidelines (ISO 9001, ISO/IEC 25010, ISO/IEC/IEEE 12207, IEEE)"]
    ROLES["Human Roles & RACI Governance (PM, SQA Manager, Devs, QA/Testers, Auditor)"]

    subgraph SQA["Five-Layer SQA Architecture"]
        direction TB
        P["1. Quality Planning Layer\n(SQA Plan, Targets, Metrics, Entry/Exit Criteria)"]
        A["2. Quality Assurance Layer - Process Focus\n(Standards Compliance, Process Audits, Peer Reviews)"]
        C["3. Quality Control Layer - Product Focus\n(Static Analysis, Unit/Integration/System/UAT Testing)"]
        AS["4. Quality Assessment Layer\n(KPI Calculation, Defect Analysis, Go/No-Go Gate)"]
        CI["5. Continuous Improvement Layer\n(Root Cause Analysis, PDCA Feedback, Process Updates)"]

        P --> A
        P --> C
        A --> AS
        C --> AS
        AS --> CI
        CI -. "Refines Plans & Standards" .-> P
    end

    STD --> P
    ROLES --> SQA
    SQA --> CERT["Certification & Release Readiness\n(ISO 9001 Organizational Audit / Product Sign-off)"]
```

---

## Interaction Between QA, QC, and Assessment

A common point of confusion in software projects is how **Quality Assurance (QA)** and **Quality Control (QC)** work side by side during development. The diagram below traces an individual feature from design to release.

```mermaid
flowchart LR
    REQ["Requirements & Design"] --> DEV["Code Implementation"]
    
    subgraph QA_Track["QA Track (Preventive Process)"]
        Q1["Template & Checklist Check"]
        Q2["Coding Standard Enforcement"]
        Q3["Process Audit"]
    end

    subgraph QC_Track["QC Track (Detective Product Checks)"]
        T1["Peer Code Review & Linter"]
        T2["Automated Unit & Integration Tests"]
        T3["System & UAT Execution"]
    end

    REQ -.-> Q1
    DEV --> Q2
    DEV --> T1
    T1 --> T2
    T2 --> T3
    Q3 --> GATE["Quality Assessment Gate\n(Metrics & Defect Review)"]
    T3 --> GATE
    GATE -- "Pass" --> REL["Approved Release"]
    GATE -- "Fail" --> DEV
```

---

## Practical Example: Gate Evaluation Flow

In a university **Student Management System (SMS)** release:
1. **Inputs to the Gate:** Code review sign-offs (QA Track) + 45 executed test cases and defect metrics (QC Track).
2. **Gate Check:** The SQA Manager reviews Defect Density and Test Pass Percentage against thresholds defined in the Planning Layer.
3. **Outcome:** If critical defects = 0 and pass rate >= 95%, the build moves to Deployment; otherwise, it returns to Development with clear defect tickets.

---

## Summary

These diagrams establish the blueprint for the entire `SQA_Framework`:
* **Vertical integration** aligns standards and roles with the five SQA layers.
* **Horizontal integration** unites preventive QA audits with detective QC testing before every release milestone.
