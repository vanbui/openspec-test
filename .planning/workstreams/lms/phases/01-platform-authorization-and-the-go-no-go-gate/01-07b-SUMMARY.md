---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "07b"
subsystem: docs
status: complete
requirements-completed: []
remaining: []
---

# Plan 01-07b: ADR notes

Commit `267c83bc`. ADR 0002 gains the record 5 amendment: the local disable commit also bumps `grantsGeneration`, while blocking enable and non-blocking disable are unchanged. ADR 0007's notes record app-scoped loading, the admission cost (one account read per protected call, counted inside the measured loader), the cache limits and invalidation, the SQLite evidence and the pending PostgreSQL proof. ADR 0007 stays Proposed.
