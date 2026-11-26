# Local LLM and Agent Skills investigation

**Status:** exploratory research / implementation evidence

**Date updated:** 30 October 2026

**Related work:** GitHub issue #13 (local LLM configuration and CSRM questionnaire/assessment draft generation)

## Purpose

This note records the research and hands-on checks performed while investigating two related questions:

1. Can an Agent Skill authored for another coding agent be used by Codex?
2. What local LLM path already exists in CSRM, and what is required to test it with Ollama?

This is an engineering research record, not the final user-facing setup guide. The procedural instructions are in [`docs/guides/local-llm-setup.md`](../guides/local-llm-setup.md).

## Findings summary

- Agent Skills are instruction packages. A workflow-oriented skill can be usable by another agent when its instructions are model-agnostic; agent-specific commands or assumptions still need adaptation.
- The CSRM backend already supports a deterministic provider and an OpenAI-compatible provider. Ollama can use the existing compatible-provider path; no new provider implementation is required for the documented local path.
- Questionnaire generation and assessment drafting have separate endpoint, API-key, model, and output-token settings.
- The repository contains a commented Ollama configuration using `qwen3.5:9b` and `http://127.0.0.1:11434/v1`.
- The current Docker Compose stack does not start Ollama. The documented path is therefore a host-running Ollama service, not a new Docker Compose integration.
- AI output remains advisory and is subject to human review and release controls.

## Research trail

### Agent Skill compatibility

The tested documentation workflow consisted of context gathering, document refinement, reader testing, and revision. The workflow itself did not require Claude APIs or Claude runtime features. The Claude-specific parts that require adaptation are references to a “fresh Claude” reader, installation conventions, and any agent-specific tool commands.

Evidence:

- The original skill was installed from the Anthropic skill source during the documentation investigation.
- It was used to refine the CSRM user-guide draft and identify reader-testing questions.
- Codex was able to follow the workflow and produce repository changes, demonstrating practical compatibility for this skill’s instruction content.

Limitation: this demonstrates compatibility of the tested instructions with Codex; it does not prove that every skill authored for another agent will work unchanged.

### Repository inspection

The following repository sources were inspected:

- [`apps/backend/README.md`](../../apps/backend/README.md), section “AI provider configuration”.
- [`apps/backend/.env.example`](../../apps/backend/.env.example), local Ollama configuration block.
- [`docs/configuration/configuration.md`](../configuration/configuration.md), AI settings table.
- [`apps/backend/config/ai.ts`](../../apps/backend/config/ai.ts), environment-variable mapping.
- [`apps/backend/src/csrm/ai-provider-selection.ts`](../../apps/backend/src/csrm/ai-provider-selection.ts), provider selection behavior.
- [`apps/backend/src/csrm/openai-compatible-client.ts`](../../apps/backend/src/csrm/openai-compatible-client.ts), compatible-provider request behavior.
- [`docker/docker-compose.yaml`](../../docker/docker-compose.yaml) and [`docker/README.md`](../../docker/README.md), local service inventory.
- CSRM questionnaire and assessment generation tests under [`apps/backend/tests`](../../apps/backend/tests) and [`apps/csrm/e2e`](../../apps/csrm/e2e).

### Local Ollama setup

On Windows, the Ollama installer was run from PowerShell using the official installation command:

```powershell
irm https://ollama.com/install.ps1 | iex
```

Observed result: the installer reported that installation completed and instructed the user to run `ollama` from the command line.

The following command was then started:

```powershell
ollama pull qwen3.5:9b
```

Observed result: the command reached `pulling manifest`. Completion of the model download was not recorded in this research session, so the model must still be confirmed with:

```powershell
ollama list
```

The endpoint should then be checked with:

```powershell
Invoke-WebRequest http://127.0.0.1:11434/api/tags
```

The official installation source used was [Ollama’s download page](https://ollama.com/download). This external reference is recorded because the installation command is not owned by the CSRM repository.

### CSRM configuration path

The repository’s local example maps both operations to Ollama:

```env
CSRM_AI_PROVIDER=openai-compatible
CSRM_AI_ASSESSMENT_BASE_URL=http://127.0.0.1:11434/v1
CSRM_AI_ASSESSMENT_MODEL=qwen3.5:9b
CSRM_AI_QUESTIONNAIRE_BASE_URL=http://127.0.0.1:11434/v1
CSRM_AI_QUESTIONNAIRE_MODEL=qwen3.5:9b
```

The API-key values are blank for a keyless local server. Structured output is enabled by default and responses are validated by CSRM. The backend README states that CSRM does not trim or clip the complete input context to fit a smaller model window; an unsuitable context window causes the job to fail rather than silently dropping risk-relevant data.

### Completed local smoke test

After installing Ollama and downloading `qwen3.5:9b`, the OpenAI-compatible endpoint was tested directly with a small chat-completion request. The endpoint returned HTTP 200, identified the model as `qwen3.5:9b`, stopped normally, and returned the expected `CSRM_OLLAMA_OK` response when given a 256-token output cap.

An initial request with a 32-token cap returned HTTP 200 but no visible content because the model used the available completion budget for reasoning and finished with `length`. This is evidence that model output limits must leave enough room for reasoning plus the structured response; a successful HTTP response alone is not sufficient validation.

A follow-up JSON-mode request with a 2,048-token cap returned `finish_reason: stop` and valid JSON containing the expected test risk fields: title, description, likelihood, and impact. A smaller 512-token structured request again returned HTTP 200 with `finish_reason: length` and empty visible content.

This smoke test verifies the Ollama wire compatibility only. It does not replace a CSRM-authenticated questionnaire-generation or assessment-draft workflow test.

### Strata follow-up investigation

The follow-up suggestion to evaluate [Strata](https://github.com/Niko1221/Strata) was checked without changing the working Ollama setup.

On Windows, the signed Strata terminal installer was run from PowerShell using the project’s published installation command. The installer completed successfully and installed Strata Terminal `0.1.57`, exposing CLI version `0.2.11`.

The read-only hardware/model plan was then run for the Qwen3.8-Flash-Next options. The plan reported approximately 67–77 GB of downloads for the available Q2/IQ3 model choices and warned that the model did not fit this computer. The machine has an Intel Arc GPU and an NVIDIA RTX 4070 Laptop GPU; the planned test also warned that using the Intel backend would not fit the model.

No large model download was started. No Strata server was launched, no CSRM environment variables were changed, and Ollama remains the working local provider. Strata may be reconsidered if suitable hardware or a smaller compatible model is identified.

### Test-suite investigation

The available automated suites were identified from workspace package scripts and repository files:

| Area | Command or location | Purpose |
|---|---|---|
| CSRM unit tests | `pnpm --filter @csrm/web test` | Vitest component, library, security, and client-side behavior tests |
| CSRM browser tests | `pnpm --filter @csrm/web test:e2e` | Playwright workflow and UI tests |
| Strapi/backend tests | `pnpm --filter @csrm/strapi test` | Type checking plus Node integration/unit tests |
| Backend AI tests | `apps/backend/tests/ai-provider-*.unit.test.ts` and related tests | Provider selection, structured output, failures, guardrails, and AI workflows |
| CSRM AI E2E tests | `apps/csrm/e2e/questionnaire-generation-workflow.spec.ts`, `ai-context-provenance.spec.ts`, and related files | Browser-level AI workflow coverage |

The backend suite was started successfully and produced passing results across authorization, AI data-policy, generation enqueue, proposal decisions, provenance, import, and workflow tests before it was stopped because the full suite is long-running.

The CSRM unit suite started but did not complete during the available check; it emitted jsdom navigation warnings and was stopped. The environment also reported that the repository expects Node `>=24.19.0 <25`, while the machine was running Node `24.18.0`.

## Security and confidentiality notes

- The local `.env` file must not be committed.
- The first local-model test should use synthetic or non-sensitive data.
- Local-model use does not bypass CSRM authorization or human assessment-release controls.
- The research record intentionally excludes credentials, tokens, personal data, and full prompt/response transcripts.
- The repository was the working evidence source; no confidential guide content was intentionally published outside the repository workflow.

## Open checks

- Confirmed that `qwen3.5:9b` appears in `ollama list`.
- Confirmed that Ollama’s API is reachable and returns a valid compatible chat completion.
- Confirmed that a larger-budget JSON-mode request returns valid structured risk-shaped output.
- Run one questionnaire-generation workflow with the local model.
- Run one assessment-draft workflow with the local model.
- Confirm the model can hold representative CSRM context without timeout or validation failure.
- Re-run the relevant automated tests with the repository’s required Node version.
- Decide whether a future issue should add Ollama to Docker Compose; that is not part of the existing path documented here.
- Decide whether a future issue should evaluate Strata with hardware that can support a suitable model; this investigation did not move CSRM to Strata.

## Conclusion

The investigation supports using the existing CSRM OpenAI-compatible provider path for a local Ollama experiment. The immediate work is configuration and verification, not a new provider implementation. A Docker Compose service, production data policy, model-selection decision, or broader evaluation plan would be separate follow-up work.
