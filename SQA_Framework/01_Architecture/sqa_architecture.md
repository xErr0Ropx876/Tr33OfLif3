# SQA Architecture

## Introduction

A **Software Quality Assurance (SQA) Architecture** defines the structured layers through which quality is planned, enforced, verified, measured, and improved across a software organization and its projects. Without an organized architecture, quality activities become fragmented—teams might run tests at the end of a sprint while ignoring unclear requirements or inconsistent code styles at the beginning.

This framework organizes SQA into **five interacting layers** that span both **process quality** (how software is built) and **product quality** (how well the resulting software works).

---

## Main Concepts: The Five SQA Layers

### 1. Quality Planning Layer
* **Purpose:** Define quality goals, applicable standards, tools, schedules, and exit criteria *before* development begins.
* **Key Activities:**
  * Creating the project SQA Plan.
  * Selecting standards (e.g., ISO/IEC 25010 attributes, coding conventions).
  * Establishing defect severity classifications and release thresholds (e.g., minimum 80% unit test coverage, zero critical defects).
  * Assigning quality roles and RACI responsibilities.
* **Primary Output:** Approved SQA Plan and Quality Objectives.

### 2. Quality Assurance (QA) Layer — *Process-Oriented & Preventive*
* **Purpose:** Ensure that engineering processes are followed correctly so defects are **prevented** from entering the product.
* **Key Activities:**
  * Establishing coding standards, branching policies, and design templates.
  * Conducting process audits and peer walkthroughs.
  * Ensuring developers and testers have training, checklists, and automated CI pipelines.
  * Verifying compliance with ISO 9001 / ISO 12207 process definitions.
* **Primary Output:** Process Audit Logs, Standards Compliance Records, Review Checklists.

### 3. Quality Control (QC) Layer — *Product-Oriented & Detective*
* **Purpose:** Inspect and test actual software artifacts (requirements documents, design diagrams, source code, builds) to **detect and remove defects**.
* **Key Activities:**
  * Requirements reviews and design inspections.
  * Static code analysis (linters, security scanners).
  * Executing Unit, Integration, System, Regression, and User Acceptance Tests.
  * Logging, prioritizing, and verifying bug fixes.
* **Primary Output:** Test Execution Reports, Defect Logs, Static Analysis Reports.

### 4. Quality Assessment Layer
* **Purpose:** Quantitatively and qualitatively evaluate whether the product and process meet the targets defined in the Quality Planning Layer.
* **Key Activities:**
  * Collecting objective metrics (Defect Density, Test Coverage, MTTR, Test Pass Rate).
  * Evaluating ISO/IEC 25010 product quality characteristics (Reliability, Security, Maintainability, Usability).
  * Performing milestone gate assessments (Go / No-Go release readiness reviews).
* **Primary Output:** Quality Assessment Reports and Release Sign-Off Decisions.

### 5. Continuous Improvement Layer
* **Purpose:** Learn from defects, customer feedback, and audit findings to refine processes for future iterations and projects.
* **Key Activities:**
  * Conducting Root Cause Analysis (RCA) for escaped production defects.
  * Running sprint retrospectives and post-release reviews.
  * Updating checklists, test suites, and training materials (implementing the **Plan–Do–Check–Act (PDCA)** cycle).
* **Primary Output:** Updated Process Standards, Preventive Action Plans, Knowledge Base Updates.

---

## How the Layers Interact

The five layers form a closed-loop governance system:
1. **Top-Down Governance:** The *Planning Layer* sets the rules and targets that guide the *Assurance* (process) and *Control* (testing) layers.
2. **Evidence Flow:** The *Assurance* and *Control* layers generate raw evidence—audit logs, review notes, test results, and defect counts—and feed them into the *Assessment Layer*.
3. **Feedback Loop:** The *Assessment Layer* identifies recurring gaps or bottlenecks and passes insights to the *Continuous Improvement Layer*, which updates the *Planning Layer* for the next release or project.

| Layer | Orientation | Primary Question Answered | Key Artifact |
| :--- | :--- | :--- | :--- |
| **1. Quality Planning** | Strategic | *What quality targets and rules must we meet?* | SQA Plan |
| **2. Quality Assurance** | Process (Preventive) | *Are we following the right engineering processes?* | Audit Checklist & Logs |
| **3. Quality Control** | Product (Detective) | *Does the built software have defects?* | Test Cases & Defect Reports |
| **4. Quality Assessment** | Analytical | *Did we achieve our measurable quality goals?* | Quality Assessment Report |
| **5. Continuous Improvement** | Adaptive | *How can we prevent these issues next time?* | Corrective/Preventive Actions |

---

## Practical Example: Applying the Five Layers to a Login Feature

Consider building a user authentication module for a **Student Management System**:
1. **Planning Layer:** Sets target criteria: passwords must be hashed, login response time must be < 2 seconds, and 100% of authentication edge cases must pass automated tests.
2. **Quality Assurance Layer:** Enforces a secure coding checklist (no plaintext passwords, mandatory peer code review before merging to `main`).
3. **Quality Control Layer:** QA Engineers and Testers run automated unit tests, test invalid password lockouts, and run a security scan checking for SQL injection.
4. **Quality Assessment Layer:** Calculates metrics—e.g., 24/24 security and functional tests passed (100% Pass Rate), 0 critical defects, 88% branch coverage—and approves the module for release.
5. **Continuous Improvement Layer:** Reviews a minor usability issue reported during testing (unclear error message on expired tokens) and adds "clear error wording check" to the UI review checklist for future features.

---

## Summary

The SQA Architecture ensures that quality is never an afterthought. By separating **planning**, **preventive assurance**, **detective control**, **objective assessment**, and **continuous improvement**, organizations achieve predictable software reliability and steady process maturity. For visual representations of these relationships, see [architecture_diagram.md](architecture_diagram.md).
