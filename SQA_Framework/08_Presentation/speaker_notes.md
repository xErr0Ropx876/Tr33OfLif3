# Speaker Notes — Software Quality Assurance for Tree of Life

## Slide 1

Opening: This talk applies SQA to the actual Tree of Life platform, which helps Karnataka farmers capture crop images, receive diagnosis guidance, and use treatment and mandi information.

Assurance means preventing defects through process controls: verified treatment data, explicit consent, and no fabricated AI fallback. Control means checking outputs and system behavior through image gates, tests, and audits. Improvement uses expert review and evaluation data to strengthen the system over time.

The cover illustration links a farmer's crop photo to image checks, diagnosis, a treatment safety gate, offline sync, and cloud services. The three cards distinguish prevention, verification, and learning.

Technical point: the project has a two-stage pathology pipeline. Stage 1 validates image bytes and quality; Stage 2 performs multimodal diagnosis and can return NOT_A_PLANT or an explicit unavailable state.

Transition: Next, map those controls onto the five SQA framework layers.

Sources: README.md; TREE_OF_LIFE_TECHNICAL_SUMMARY.md.

---

## Slide 2

Opening: The five layers become concrete when we connect each one to a Tree of Life control.

Planning defines limits and decision rules: image size and resolution, valid diagnosis states, mandatory treatment safety fields, and release criteria. Assurance makes sure consent is explicit, only approved treatments can be recommended, and AI failure never becomes a fabricated diagnosis. Control verifies the API, image validator, role checks, deterministic economics, and offline queues. Assessment reviews test evidence, evaluation metrics, freshness, privacy, and immutable audit logs. Improvement uses expert-labeled data and field feedback to improve future releases.

The vertical arrows show work moving from objectives through process and product checks into assessment. The orange return path represents lessons flowing into the next planning cycle. Governance, standards, SDLC gates, metrics, consent, and audit support all layers.

Technical distinction: Gemini suggests treatment IDs, but the backend treatment registry filters candidates and enforces approval roles and safety metadata.

Transition: These controls are applied at each stage of the software lifecycle.

Sources: README.md; ASSUMPTIONS.md; TREE_OF_LIFE_TECHNICAL_SUMMARY.md.

---

## Slide 3

Opening: Tree of Life quality starts with farmer needs and continues after a release.

Requirements specify bilingual interaction, consent, honest confidence disclosure, and clear safety disclaimers. Design separates Android and web clients from the shared API and authoritative Firestore writes. Development implements the image validator, diagnosis provider, treatment registry, and deterministic economics engine. Testing covers valid and invalid photos, NOT_A_PLANT behavior, authorization, stale APMC data, and offline queue retention. Deployment checks HTTPS, Firestore rules and indexes, and service health. Maintenance updates reference treatments and market data, and uses expert evaluation to improve the product.

The six connected stages show the SDLC. The orange loop carries farmer and expert feedback back into requirements and planning.

Technical details include a 5 MB image maximum, at least 224 by 224 resolution for high/medium pathology, and no synthetic treatment or savings claims when evidence is missing.

Transition: The next slide maps standards to these project practices and distinguishes certification from product evaluation.

Sources: README.md; TREE_OF_LIFE_TECHNICAL_SUMMARY.md; docs/local-inference-contract.md.

---

## Slide 4

Opening: Standards give the Tree of Life team shared practices, but each standard answers a different quality question.

ISO 9001 supports organizational quality management through documented processes, audits, and corrective actions. ISO/IEC 25010 supplies product-quality characteristics such as reliability, security, usability, and maintainability. ISO/IEC/IEEE 12207 structures lifecycle processes across the Android app, PWA, backend, and operations. ISO/IEC/IEEE 29119 informs systematic and traceable software testing.

The right-side sequence is a general ISO 9001 QMS certification workflow: prepare the scope, document and implement the system, audit internally and externally, close corrective actions, receive a certification decision, and continue surveillance.

Technical distinction: ISO 9001 certification applies to an organization's defined QMS scope; it does not certify the Tree of Life software product as bug-free. ISO/IEC 25010 is a product quality model and does not itself provide organizational QMS certification.

Transition: With standards and gates in place, quality assessment combines engineering metrics with model and operational evidence.

Sources: SQA_Framework/03_Standards/iso_9001.md; iso_25010.md; iso_12207.md; ieee_standards.md; SQA_Framework/04_Certification/certification_process.md.

---

## Slide 5

Opening: Tree of Life quality assessment needs standard engineering metrics and measures tailored to AI-assisted diagnosis.

The left list defines the five requested release metrics: defect density, test coverage, test pass percentage, defect removal efficiency, and mean time to repair. Test pass percentage is passed cases divided by executed cases, multiplied by 100; the example is 90 passed of 100 executed = 90%. The dashboard values are illustrative sample values required for the presentation brief; they are not results from Tree of Life.

For this project, model evaluation also tracks Top-1 and Top-3 accuracy, Macro F1, Expected Calibration Error, Brier score, and abstention precision on plot-grouped evaluation samples. The technical summary explicitly keeps calibratedProbability null and status UNCALIBRATED until expert-labeled longitudinal data supports calibration.

The assessment workflow runs from objectives to collected evidence, metrics, audit, defect analysis, report, corrective action, and improvement. Operational evidence should also include privacy and consent controls, treatment registry decisions, APMC freshness, and offline queue retention.

Transition: The final slide shows who owns these checks and how they meet in one diagnosis flow.

Sources: README.md; ASSUMPTIONS.md; TREE_OF_LIFE_TECHNICAL_SUMMARY.md; eval/GOVERNANCE.md.

---

## Slide 6

Opening: Quality is shared across the people who design, build, verify, govern, and use Tree of Life.

The role cards connect the requested ten roles to project work. Managers define objectives and audits; developers and QA engineers implement and verify the controls; testers exercise the full path and edge cases; the business analyst keeps requirements traceable; configuration and security roles protect releases and data; farmers provide consent and feedback; external auditors assess the defined QMS independently.

The flow shows a farmer capturing a crop image, the technical image gate checking it, the AI diagnosis stage returning an explicit result, the treatment whitelist enforcing agronomic governance, quality assessment reviewing evidence, and follow-up capturing field outcomes.

Technical point: treatment suggestions are not prescriptions until they resolve to approved registry records with required safety information. Farmer consent controls offline synchronization and expert evaluation data separately.

Closing: Tree of Life quality is not owned by one engineer or one model. It is shared through structured processes, measurable evidence, and ongoing improvement. Invite questions.

Sources: README.md; TREE_OF_LIFE_TECHNICAL_SUMMARY.md; ASSUMPTIONS.md; eval/GOVERNANCE.md.
