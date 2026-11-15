---
quick_id: 261025-hwf
type: quick
autonomous: true
files_modified:
  - apps/backend/example-risk-questions/example-csrm-questions.json
  - docs/example-risk-questions/example-csrm-questions.json
---

# Quick 261025-hwf: Move apps/backend/example-risk-questions to docs

<objective>
Move the sample CSRM risk-question file out of the Strapi backend into docs/, keeping its folder name: docs/example-risk-questions/example-csrm-questions.json.
</objective>

<tasks>
<task type="auto">
  <name>Task 1: Move the folder with git mv</name>
  <files>apps/backend/example-risk-questions/example-csrm-questions.json, docs/example-risk-questions/example-csrm-questions.json</files>
  <action>git mv apps/backend/example-risk-questions docs/example-risk-questions. `git grep "risk-questions"` finds no references in code, docs or config, so nothing else changes.</action>
  <verify>git status shows a rename (R100); apps/backend/example-risk-questions no longer exists; `git grep -n "risk-questions"` is still empty.</verify>
  <done>The file lives at docs/example-risk-questions/ with identical content and history; committed as `chore(docs): move example risk questions from the backend to docs`.</done>
</task>
</tasks>
