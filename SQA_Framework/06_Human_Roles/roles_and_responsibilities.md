# Human Roles and Responsibilities in SQA

## Introduction

Tools, automated tests, and checklists cannot guarantee software quality on their own—software quality is fundamentally driven by **people**. Clear ownership prevents gaps where "everyone assumed someone else checked it." This document defines the ten core human roles involved in an SQA framework, detailing their responsibilities, quality contributions, and cross-team interactions.

---

## Human Roles Interaction Diagram

```mermaid
flowchart TB
    CLIENT["End User / Client"] <--> BA["Business Analyst"]
    CLIENT <--> PM["Project Manager"]
    PM <--> SQA["SQA Manager"]
    BA <--> DEV["Software Developer"]
    BA <--> QA["QA Engineer"]
    SQA --> AUDIT["External Auditor"]
    SQA --> QA
    DEV <--> QA
    DEV <--> SEC["Security Engineer"]
    QA --> TEST["Software Tester"]
    DEV --> CM["Configuration Manager"]
    CM --> TEST
    CM --> CLIENT
```

---

## Main Concepts: The 10 SQA Roles

### 1. Project Manager (PM)
* **Main Responsibilities:** Plans project schedules, allocates budgets and staffing, manages project risks, coordinates milestones, and oversees final delivery commitments.
* **Contribution to Software Quality:** Ensures quality activities (code reviews, testing windows, bug fixing buffers) receive realistic time and budget rather than being squeezed out before deadlines.
* **Interaction with Other Roles:** Works closely with the **SQA Manager** on release readiness gates, with the **Business Analyst** on scope changes, and communicates delivery status to the **End User / Client**.

### 2. SQA Manager
* **Main Responsibilities:** Authors the organizational/project SQA Plan, selects quality standards (ISO 9001, IEEE 730), leads internal quality audits, tracks organization-wide quality KPIs, and exercises authority over release quality gates.
* **Contribution to Software Quality:** Provides independent process oversight (QA focus) and drives Continuous Improvement (PDCA) across teams.
* **Interaction with Other Roles:** Audits the **Project Manager**, **Software Developers**, **QA Engineers**, and **Configuration Manager**; serves as primary liaison with the **External Auditor**.

### 3. Software Developer
* **Main Responsibilities:** Designs modules, writes clean production code following coding standards, writes automated unit tests, resolves assigned defects, and participates in peer code reviews.
* **Contribution to Software Quality:** Prevents defects at the source through modular design, static analysis compliance, and unit verification.
* **Interaction with Other Roles:** Collaborates with the **Business Analyst** to clarify requirements, **Security Engineer** to fix vulnerabilities, **QA Engineer / Software Tester** to reproduce and fix bugs, and **Configuration Manager** via Git workflows.

### 4. QA Engineer
* **Main Responsibilities:** Designs overall test strategies, builds automated integration/API/UI test suites, tracks test coverage and defect trends, and verifies acceptance criteria during requirement and design reviews.
* **Contribution to Software Quality:** Champions *both* defect prevention (reviewing requirements for testability) and automated quality control (building reliable regression safety nets).
* **Interaction with Other Roles:** Guides **Software Testers**, pairs with **Software Developers** on testability and defect root causes, and reports quality metrics to the **SQA Manager**.

### 5. Software Tester
* **Main Responsibilities:** Creates detailed manual test cases, prepares realistic test data, executes functional, exploratory, usability, and regression tests, and documents clear, reproducible defect reports.
* **Contribution to Software Quality:** Evaluates the software from an objective user perspective, uncovering edge-case defects and usability flaws missed by automated unit tests.
* **Interaction with Other Roles:** Receives test builds from the **Configuration Manager**, executes test plans coordinated by the **QA Engineer**, and logs bug tickets for **Software Developers**.

### 6. Business Analyst (BA)
* **Main Responsibilities:** Elicits stakeholder needs, authors the Software Requirements Specification (SRS), builds the initial Requirements Traceability Matrix (RTM), and defines acceptance criteria.
* **Contribution to Software Quality:** Eliminates requirement ambiguity early so engineering builds the *right* product (`Validation` focus).
* **Interaction with Other Roles:** Translates goals from the **End User / Client** into testable requirements for **Software Developers** and **QA Engineers**, and assists the client during User Acceptance Testing (UAT).

### 7. Configuration Manager (CM)
* **Main Responsibilities:** Manages version control policies (branch protection, tagging), CI/CD build pipelines, dependency versions, environment configurations, staging/production deployments, and rollback procedures.
* **Contribution to Software Quality:** Prevents "works on my machine" failures, safeguards baselines against unreviewed edits, and guarantees repeatable, auditable deployments.
* **Interaction with Other Roles:** Integrates code from **Software Developers**, delivers verified builds to **QA Engineers / Testers**, coordinates secrets/access policies with the **Security Engineer**, and follows release sign-off from the **Project Manager**.

### 8. Security Engineer
* **Main Responsibilities:** Conducts threat modeling during design, enforces authentication/authorization (RBAC) and data privacy controls, runs vulnerability scans (SAST/DAST), and reviews production infrastructure hardening.
* **Contribution to Software Quality:** Safeguards the ISO/IEC 25010 **Security** characteristic—preventing data leaks, injection attacks, and unauthorized privilege escalation.
* **Interaction with Other Roles:** Reviews architecture with **Software Developers**, validates production configuration with the **Configuration Manager**, and aligns security test scenarios with **QA Engineers**.

### 9. End User / Client
* **Main Responsibilities:** Provides domain requirements, validates prototypes, executes User Acceptance Testing (UAT), signs off on business readiness, and provides post-release satisfaction feedback (CSAT) and bug reports.
* **Contribution to Software Quality:** Serves as the ultimate validator of *fitness for use* and real-world operational value.
* **Interaction with Other Roles:** Communicates needs to the **Business Analyst** and **Project Manager**, and executes UAT guided by the **QA Engineer**.

### 10. External Auditor
* **Main Responsibilities:** Independently assesses whether the organization's Quality Management System conforms to an external standard (e.g., **ISO 9001:2015**) through documentation inspection, process sampling, and staff interviews.
* **Contribution to Software Quality:** Provides unbiased third-party verification that prevents internal blind spots and drives formal certification compliance.
* **Interaction with Other Roles:** Coordinated primarily by the **SQA Manager**; interviews sampled **Project Managers**, **Developers**, **QA Engineers**, and **Configuration Managers** to verify objective evidence.

---

## Practical Example: Role Collaboration on a Grading Bug

Suppose a teacher notices a rounding discrepancy in the **Student Management System (SMS)**:
1. **End User / Client** reports the grade rounding discrepancy (`BUG-208`).
2. **Business Analyst** confirms the official university policy ("round `8.745` to `8.75` using half-up rounding").
3. **Software Tester** logs the reproducible test case and attaches failing input data.
4. **Software Developer** fixes the rounding formula and adds an automated unit test.
5. **QA Engineer** runs the automated regression suite to confirm all other GPA calculations still pass.
6. **Configuration Manager** tags `v1.0.1` and deploys it to staging after CI checks pass.
7. **SQA Manager** verifies the audit trail and updates MTTR metrics.

---

## Summary

A healthy SQA culture balances **execution roles** (Developers, Testers, BA, CM, Security), **governance roles** (PM, SQA Manager), and **validation roles** (End User/Client, External Auditor). For a quick activity-by-activity ownership map, see the RACI Matrix in [responsibility_matrix.md](responsibility_matrix.md).
