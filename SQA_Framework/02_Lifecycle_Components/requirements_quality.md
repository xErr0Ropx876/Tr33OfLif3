# Requirements Quality Assurance

## Introduction

Requirements Engineering is the foundation of software quality. Industry research consistently shows that fixing a defect introduced during Requirements Analysis costs far more during testing or production than catching it before a single line of code is written. **Requirements Quality Assurance** ensures that every functional and non-functional requirement is clear, complete, testable, and aligned with user needs before design begins.

---

## SQA Lifecycle Flow

The diagram below shows how Requirements Quality sits as the first quality gate in the complete six-stage SQA lifecycle.

```mermaid
flowchart LR
    S1["1. Requirement Analysis\n(Validation & Completeness)"] --> S2["2. Software Design\n(Architecture Review)"]
    S2 --> S3["3. Development\n(Coding Standards & Reviews)"]
    S3 --> S4["4. Testing\n(Unit to UAT)"]
    S4 --> S5["5. Deployment\n(Release Verification)"]
    S5 --> S6["6. Maintenance\n(Bug Tracking & Regression)"]
    S6 -. "Improvement Feedback" .-> S1
```

---

## Main Concepts

### Purpose
To eliminate ambiguity, omissions, and contradictions in the Software Requirements Specification (SRS) so the development and testing teams build and verify the *right* system.

### Key Activities
1. **Requirement Validation:** Confirming with stakeholders that documented requirements accurately reflect real business rules and user workflows.
2. **Completeness Checks:** Ensuring all inputs, outputs, error conditions, edge cases, security rules, and performance constraints (non-functional requirements) are specified.
3. **Consistency Checks:** Detecting conflicting rules (for example, one section stating "only Admins edit grades" while another states "Teaching Assistants can modify final grades").
4. **Testability Verification:** Ensuring every requirement has measurable acceptance criteria (replacing vague terms like "system should be fast" with "search results must return within 1.5 seconds").
5. **Requirements Traceability Matrix (RTM) Creation:** Assigning unique IDs (e.g., `REQ-01`) so every requirement can later be traced to design modules and test cases.

### Deliverables
* Reviewed and Baselined Software Requirements Specification (SRS)
* Requirements Traceability Matrix (RTM)
* Requirements Review Inspection Log

### Responsible Personnel
* **Business Analyst:** Authors requirements and clarifies domain rules with clients.
* **SQA Manager / QA Engineer:** Facilitates review checklists and enforces acceptance criteria standards.
* **Project Manager & End User / Client:** Approve the baselined requirements.

| Quality Check | Bad Requirement Example | High-Quality Requirement Example |
| :--- | :--- | :--- |
| **Clarity & Testability** | "The login page must be secure and fast." | "`REQ-AUTH-01`: Failed login attempts exceeding 5 tries within 10 minutes must lock the account for 15 minutes; valid logins must complete in under 2 seconds." |
| **Completeness** | "Allow teachers to enter marks." | "`REQ-GRD-02`: Teachers may enter numeric marks between 0 and 100 for enrolled students in their assigned courses; out-of-range values must display an inline validation error." |

---

## Practical Example: Student Management System (SMS)

During requirements validation for the **Student Management System**:
* **Initial Draft:** "The system shall register students and calculate GPA."
* **Completeness & Consistency Check:** The QA Engineer identifies missing rules: What happens if a duplicate email is used? What GPA scale is used (4.0 or 10.0)?
* **Corrected Requirement (`REQ-STU-01`):** "The system must assign a unique Student ID upon registration, reject duplicate email addresses with HTTP 409/UI error, and compute semester GPA on a 10.0 scale rounded to two decimal places."
* **Result:** Ambiguity is removed before database schema design starts.

---

## Summary

Requirements Quality Assurance catches conceptual errors at the earliest and cheapest stage of the SDLC. By enforcing validation, completeness, consistency, and traceability checks, the team establishes an objective baseline for design, coding, and testing.
