# LMS Admin CSV templates

These app-owned templates implement approved admin operations §7. Replace the uppercase ID placeholders with real 24-character lowercase alphanumeric documentIds from LMS; numeric database ids and display names are never references. Do not import passwords or Roles. Example keys are file-local, unique and at most 64 characters (child keys are unique within a family).

Required STUDENTS headers and example:

```csv
studentKey,firstName,lastName,email,campusId
student-1,Ana,Li,ana@example.test,CAMPUS_DOCUMENT_ID
```

Optional headers: `dateOfBirth,yearLevel,daySchool,contactPhone,guardianName,guardianEmail,guardianPhone,subjectIds`.
Each Student becomes a PENDING/APPLICANT lead only. No account, Role or consent is inferred; existing identities and duplicate leads block import.

Required FAMILIES headers and example:

```csv
familyKey,childKey,guardianFirstName,guardianLastName,guardianEmail,relationship,campusId,privacyNoticeVersion,childFirstName,childLastName,dateOfBirth,yearLevel,AI_MARKING,MEDIA,COMMUNICATION
family-1,child-1,Pat,Li,pat@example.test,PARENT,CAMPUS_DOCUMENT_ID,ACCEPTED_NOTICE_VERSION,Ana,Li,2016-01-01,Y5,true,false,true
```

Optional headers: `guardianPhone,childEmail,daySchool,subjectIds`.
Repeat a family key for its 1–6 children; guardian details, relationship, campus and notice version must agree. Preserve evidence that the source family accepted the notice version and made each explicit consent choice. Operator confirmation must attest that evidence before import; `false` is a valid choice. These are requested consents, becoming current only at approval. A child without `childEmail` has `childHasOwnEmail=false` and remains unapprovable. Relationships are exactly PARENT, GUARDIAN or CARER. DOB age is 3–25, year level Y1–Y12; at most ten distinct valid subjectIds, separated by semicolons.

Required CLASSES headers and example:

```csv
classKey,className,subjectLevelId,academicPeriodId,campusId
class-1,Maths Year 5,SUBJECT_LEVEL_DOCUMENT_ID,PERIOD_DOCUMENT_ID,CAMPUS_DOCUMENT_ID
```

Optional headers: `description,startDate,endDate,classDayTime,zoomLink,tutorIds`.
Creates classes only. Tutor links refer to at most twenty distinct existing active explicit LMS Tutors. No learners, content or new Tutors are imported. Self-Tutor additions are refused. Dates must fit the academic period; meeting links use HTTPS.

All files use UTF-8 (optional BOM), commas and standard double-quote escaping. Required headers must appear exactly once; optional headers may be omitted or reordered. Unknown headers are refused. At least one and at most 500 data rows, at most 2 MiB, at most 1000 characters per cell before trimming; smaller domain field bounds prevail. No rows are skipped, truncated or updated. Empty optional cells mean absent values. Trim outer whitespace, lowercase email, preserve name case and internal spaces. Dates are real YYYY-MM-DD dates, booleans exactly true/false, ids in multi-id fields have no surrounding spaces.

Only quoted CLASSES `description` may contain LF or CRLF, normalized to LF; lone CR is refused. Every other cell is single-line. Control characters and formula prefixes (=,+,-,@ after outer whitespace) are row errors. File structure/bounds/encoding failures refuse the file; row errors block import and remain available for correction.

Tasks 1–2 supply parsing and read-only domain validation. Preview persistence, pagination and routes belong to Task 3; commit is a later plan. No import operation is served by these templates alone. Do not put raw CSV, emails or DOBs in logs or audit payloads.
