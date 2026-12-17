# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`CONTEXT-MAP.md`** at the repo root. It lists the four contexts (CSRM, LMS, IAM and platform) with the terms, rules and code of each. Read every context your topic touches.
- **`docs/adr/`**: read the ADRs that touch the area you're about to work in. All contexts share this folder.

Where a tool or method asks for a `GLOSSARY.md`, use these files. Don't create one.

## File structure

```
/
├── CONTEXT-MAP.md
├── CONTEXT.md            CSRM terms
├── docs/context/         LMS, IAM and platform terms
├── docs/agents/          rules per application
└── docs/adr/             decisions, for all contexts
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in its context file. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
