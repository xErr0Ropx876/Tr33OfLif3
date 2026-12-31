# Design Quality Assurance

## Introduction

Once requirements are baselined, the team translates them into a software blueprint: system architecture, database schemas, API contracts, and user interface flows. **Design Quality Assurance** evaluates whether this architecture can realistically fulfill functional and non-functional requirements (such as security, scalability, and maintainability) before implementation begins.

---

## Main Concepts

### Purpose
To verify that the technical architecture and module-level designs are sound, modular, secure, and fully traceable to approved requirements.

### Key Activities
1. **Design Reviews (Walkthroughs & Inspections):** Structured peer reviews of High-Level Design (HLD) and Low-Level Design (LLD) documents to detect missing error handling, tight coupling, or single points of failure.
2. **Architecture Validation:** Evaluating whether chosen technologies, database normalization, API boundaries, and authentication flows satisfy performance, reliability, and security attributes (aligned with ISO/IEC 25010).
3. **Design Quality Evaluation:** Checking software engineering principles such as **modularity**, **separation of concerns**, **low coupling**, **high cohesion**, and **reusability**.
4. **Traceability Update:** Linking each requirement ID in the RTM to specific architecture components, database tables, and API endpoints.

### Deliverables
* Approved High-Level Design (HLD) & System Architecture Document
* Low-Level Design (LLD) / Database ER Diagram / API Specification (e.g., OpenAPI/REST contracts)
* Design Review Sign-off Record & Updated RTM

### Responsible Personnel
* **Software Architect / Senior Software Developer:** Produces HLD, LLD, and interface specifications.
* **Security Engineer:** Reviews authentication boundaries, data encryption, and privilege separation.
* **QA Engineer & SQA Manager:** Verify design completeness, testability, and requirement traceability.

| Design Attribute | Poor Design Indicator | High-Quality Design Indicator |
| :--- | :--- | :--- |
| **Modularity** | Business logic, database SQL, and UI HTML mixed in one file. | Clear separation between Presentation (UI), Business Logic (Service), and Data Access layers. |
| **Error Handling** | Unhandled exceptions crash the server or expose stack traces. | Standardized error JSON format with clear status codes and sanitized messages. |
| **Testability** | Components hardcode external dependencies. | Dependency injection or clean interfaces allowing isolated unit testing. |

---

## Practical Example: Student Management System (SMS)

During the design review of the **Student Management System**:
* **Architecture Check:** The team proposes a three-tier layered architecture: React Web UI $\rightarrow$ REST API Service $\rightarrow$ Relational Database.
* **Design Issue Found:** In the initial ER diagram, student course grades were stored as a comma-separated string inside the `Students` table, violating First Normal Form (1NF) and making GPA queries unreliable.
* **Design Fix:** The team introduces a dedicated `Enrollments` junction table linking `student_id` and `course_id` with an indexed `grade` column.
* **Security Review:** The Security Engineer verifies that role-based access control (RBAC) is enforced on the backend API rather than relying solely on hiding buttons in the UI.

---

## Summary

Design Quality Assurance prevents structural flaws that would otherwise require expensive code rewrites later. Thorough design reviews, architecture validation, and modularity checks ensure the system is secure, maintainable, and ready for clean development.
