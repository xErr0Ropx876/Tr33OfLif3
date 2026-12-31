# Testing Quality Assurance

## Introduction

Testing is the primary **Quality Control (QC)** activity within the SQA framework. While Quality Assurance (QA) focuses on preventing defects through good processes, **Testing Quality Assurance** ensures that testing itself is systematic, risk-based, traceable to requirements, and executed across multiple levels—from individual functions up to end-user acceptance.

---

## Main Concepts

### Purpose
To systematically verify that all implemented features behave according to specifications, uncover defects before release, and validate overall fitness for use.

### The Four Core Testing Levels

| Level | Scope | Primary Focus | Typical Owner |
| :--- | :--- | :--- | :--- |
| **1. Unit Testing** | Individual functions, classes, or methods | Logic accuracy, boundary conditions, error throws in isolation (using mocks/stubs) | Software Developer |
| **2. Integration Testing** | Interaction between modules, APIs, and database | Data flow, contract compatibility, schema serialization, DB transactions | Developer / QA Engineer |
| **3. System Testing** | Complete, integrated application end-to-end | Functional workflows, performance, security, usability against the SRS | Software Tester / QA Engineer |
| **4. Acceptance Testing (UAT)** | Real-world business scenarios | Confirming readiness and business value from the client's perspective | End User / Client / BA |

### Key Activities
1. **Test Planning & Test Case Design:** Writing structured test cases with preconditions, steps, test data, and expected results linked to RTM IDs.
2. **Test Execution & Defect Logging:** Running automated and manual suites; recording reproducible bug reports (severity, priority, steps to reproduce, screenshots/logs).
3. **Verification & Retesting:** Confirming fixed bugs actually work and running regression suites to ensure fixes did not break existing features.

### Deliverables
* Master Test Plan & Test Case Specifications
* Automated Test Execution Reports & Code Coverage Metrics
* Defect / Bug Tracking Logs
* UAT Sign-Off Certificate

### Responsible Personnel
* **QA Engineer:** Designs test strategies, builds automated integration/system test frameworks, and monitors coverage.
* **Software Tester:** Executes manual exploratory, functional, and regression test cases and logs defects.
* **Software Developer:** Authors and maintains unit tests.
* **End User / Client & Business Analyst:** Conduct User Acceptance Testing (UAT) and sign off.

---

## Practical Example: Student Management System (SMS)

Testing the "Course Enrollment" workflow in the **Student Management System**:
1. **Unit Test:** Verifies `canEnroll(currentCredits, courseCredits, maxLimit)` returns `false` if `currentCredits + courseCredits > 24`.
2. **Integration Test:** Sends a `POST /api/enrollments` request and verifies the database commits the row and returns HTTP `201 Created`, or returns `409 Conflict` if already enrolled.
3. **System Test:** Logs in as a student on the web interface, searches for "CS301", clicks "Enroll", and verifies the course appears on the student's timetable and updates total credit count.
4. **User Acceptance Test (UAT):** A university registrar tests enrolling a full batch of students before semester registration opens and signs off that the workflow matches university policy.

---

## Summary

Structured testing across Unit, Integration, System, and Acceptance levels provides layered confidence in software quality. By tying every test case back to requirements and tracking defects transparently, teams avoid releasing broken features.
