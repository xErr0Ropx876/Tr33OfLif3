# Development Quality Assurance

## Introduction

During the development phase, engineers convert design specifications into executable source code. Even well-designed systems fail if implemented inconsistently, with hidden security flaws, or without clear documentation. **Development Quality Assurance** combines preventive coding standards with automated static checks and peer reviews to keep code clean and defect-free as it is written.

---

## Main Concepts

### Purpose
To ensure source code is readable, maintainable, secure, adheres to architectural boundaries, and minimizes defect injection during programming.

### Key Activities
1. **Coding Standards Enforcement:** Applying consistent naming conventions, formatting rules, modular function sizes, error handling rules, and inline documentation (e.g., PEP 8 for Python, ESLint/Prettier for TypeScript, ktlint for Kotlin).
2. **Peer Code Reviews (Pull Request Reviews):** Requiring at least one independent developer to inspect new code before merging into the main branch—checking logic correctness, edge cases, readability, and test coverage.
3. **Static Code Analysis:** Using automated tools (linters, type checkers like TypeScript `tsc`, security scanners like SonarQube) to scan source code *without executing it*, detecting unused variables, type mismatches, hardcoded secrets, and potential null-pointer bugs.
4. **Version Control Hygiene:** Enforcing feature branches, meaningful commit messages, and protected `main` branches requiring passing CI checks.

### Deliverables
* Clean, version-controlled source code
* Static Analysis & Linter Reports (zero critical warnings)
* Peer Code Review Approval Logs
* Developer Unit Tests alongside implementation

### Responsible Personnel
* **Software Developer:** Writes code following standards, writes unit tests, and reviews peers' pull requests.
* **Configuration Manager:** Manages repository branch protection rules, CI pipelines, and dependency locking.
* **Security Engineer / QA Engineer:** Configures static application security testing (SAST) rules and audits code quality metrics.

```mermaid
flowchart LR
    C["Developer Writes Code\n+ Unit Tests"] --> L["Automated Linter\n& Static Analysis"]
    L -- "Errors Found" --> C
    L -- "Clean" --> PR["Pull Request &\nPeer Code Review"]
    PR -- "Changes Requested" --> C
    PR -- "Approved" --> M["Merge to Main Branch"]
```

---

## Practical Example: Student Management System (SMS)

While implementing the GPA calculator in the **Student Management System**:
* **Coding Standard:** All service functions must include input validation, explicit TypeScript types, and JSDoc comments.
* **Static Code Analysis Catch:** The TypeScript compiler flags a potential division-by-zero (`totalCredits` could be `0` when a newly registered student has no enrolled courses yet).
* **Peer Code Review Catch:** During the pull request review, a peer notices that negative credit values are not rejected by the API schema validator and asks the author to add a `>= 0` guard before merging.
* **Outcome:** Both issues are resolved *before* the code ever reaches the QA testing environment.

---

## Summary

Development Quality Assurance bridges the gap between design and testing. Enforcing coding standards, running automated static analysis on every commit, and requiring peer code reviews dramatically reduces defect density and keeps the codebase maintainable.
