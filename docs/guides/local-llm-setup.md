# Local LLM setup for CSRM

This guide describes the existing local-provider path for questionnaire generation and assessment drafting in CSRM. It uses Ollama as an OpenAI-compatible local server.

## What this setup does

CSRM uses a deterministic provider by default. This guide changes the backend to use a locally running Ollama model for questionnaire generation and assessment draft generation.

AI output is advisory. It must be reviewed by an authorised human analyst and cannot release an assessment automatically.

> **Important:** This path is for local development or evaluation. Do not send production or sensitive information to a local model unless the deployment has been approved for that data.

## Prerequisites

You need a working CSRM checkout with backend dependencies installed, permission to run the backend locally, and Ollama installed on the same machine as the backend or reachable from it over the network.

The repository documents the Ollama endpoint as `http://127.0.0.1:11434/v1`. Docker Compose does not currently start Ollama as part of the CSRM stack.

## 1. Install and start Ollama

Install Ollama using the official instructions for your operating system: <https://ollama.com/download>

Start the Ollama service using the normal application or service command for your operating system. Keep it running while using CSRM.

> **MANUAL CHECK:** Confirm the installation method and service-start command used by the target development environment. This repository does not prescribe an OS-specific command.

## 2. Download the configured model

The repository’s local example uses `qwen3.5:9b`:

```sh
ollama pull qwen3.5:9b
ollama list
```

The model name returned by `ollama list` must match the model name in the CSRM environment variables.

## 3. Verify the Ollama endpoint

Check that Ollama is responding:

```sh
curl http://127.0.0.1:11434/api/tags
```

The response should list the downloaded model. CSRM uses the OpenAI-compatible base URL with the `/v1` suffix:

```text
http://127.0.0.1:11434/v1
```

If the backend runs in a container, `127.0.0.1` refers to that container rather than the host. Use a host name or network address that allows the container to reach Ollama and confirm it with the development environment owner.

## 4. Configure the CSRM backend

Copy the backend example file:

```sh
cp apps/backend/.env.example apps/backend/.env
```

On Windows PowerShell:

```powershell
Copy-Item apps/backend/.env.example apps/backend/.env
```

Edit `apps/backend/.env` and add or uncomment this block:

```env
CSRM_AI_PROVIDER=openai-compatible
CSRM_AI_PROVIDER_LABEL=openai-compatible
CSRM_AI_STRUCTURED_OUTPUT=true
CSRM_AI_REQUEST_TIMEOUT_MS=60000
CSRM_AI_REASONING_EFFORT=

CSRM_AI_ASSESSMENT_BASE_URL=http://127.0.0.1:11434/v1
CSRM_AI_ASSESSMENT_API_KEY=
CSRM_AI_ASSESSMENT_MODEL=qwen3.5:9b
CSRM_AI_ASSESSMENT_MAX_OUTPUT_TOKENS=8000

CSRM_AI_QUESTIONNAIRE_BASE_URL=http://127.0.0.1:11434/v1
CSRM_AI_QUESTIONNAIRE_API_KEY=
CSRM_AI_QUESTIONNAIRE_MODEL=qwen3.5:9b
CSRM_AI_QUESTIONNAIRE_MAX_OUTPUT_TOKENS=16000
```

Questionnaire and assessment operations have separate endpoint, key, model, and output-token settings. For a simple local setup, point both operations at the same Ollama model. A local keyless server can leave both API-key values blank.

Do not commit `apps/backend/.env`; it may contain credentials or environment-specific settings.

## 5. Start the CSRM backend

Start the backend using the project’s normal development command. From the repository root, this is typically:

```sh
pnpm --filter @csrm/strapi dev
```

If the workspace uses a different package name or command, follow the backend README and existing startup instructions. Restart the backend after changing `.env`; provider selection occurs when the backend starts.

> **MANUAL CHECK:** Confirm the exact backend package command for the current release branch before publishing this guide.

## 6. Test questionnaire generation

Using a development account with the required permissions:

1. Create or open a test request.
2. Open the questionnaire workflow.
3. Start questionnaire generation.
4. Wait for the generation request to finish.
5. Check that the result is returned as reviewable AI proposals or draft content.
6. Review, edit, accept, or reject the generated content according to the normal workflow.

Use test data rather than real sensitive information for the first run. Record the model name, approximate response time, and any validation or timeout errors.

## 7. Test assessment draft generation

Using a test request with questionnaire answers and the required risk and control reference data:

1. Open the assessment workflow as an authorised Security Analyst.
2. Start assessment draft generation.
3. Wait for the generation request to finish.
4. Check that the response is a valid draft rather than free-form unstructured text.
5. Review and correct proposed risks, ratings, controls, and treatment information.
6. Confirm that the draft cannot be released without the required human review and approval steps.

AI generation does not replace analyst judgement and does not automatically release an assessment.

## 8. Troubleshooting

### The backend continues to use deterministic output

Check that `CSRM_AI_PROVIDER=openai-compatible` is present in `apps/backend/.env`, the backend was restarted, and the variable name and value are exact. Other values select the deterministic provider.

### The model cannot be found

Run `ollama list` and make sure both model variables exactly match the installed model name.

### The backend cannot connect to Ollama

Check that Ollama is running and that the configured base URL is reachable from the backend process. For a host-running backend, the usual local URL is `http://127.0.0.1:11434/v1`. For a containerised backend, do not assume that `127.0.0.1` reaches the host.

### The request times out

The default request timeout is 60 seconds. A local model may need longer for a large prompt or cold start. Increase `CSRM_AI_REQUEST_TIMEOUT_MS` only after confirming that the model is otherwise responding.

### The response fails validation

CSRM expects a structured response and validates it before accepting the result. Check that the selected model supports the required output reliably. Structured output can be disabled with `CSRM_AI_STRUCTURED_OUTPUT=false` only when an endpoint rejects or ignores the request; the response is still validated and invalid output still fails.

### The model runs out of context

CSRM does not silently trim questionnaire answers, Risk Types, or Control reference data. Use a model with sufficient context capacity, reduce test-data size, or select a larger model. Increasing the output-token limit does not fix an input context-window failure.

## Configuration reference

The authoritative references are:

- [`apps/backend/.env.example`](../../apps/backend/.env.example)
- [`apps/backend/README.md`](../../apps/backend/README.md#ai-provider-configuration)
- [`docs/configuration/configuration.md`](../configuration/configuration.md#ai-settings)

The repository does not currently provide a Docker Compose Ollama service. Adding one would be a separate implementation task, not part of this existing configuration path.

## Items to confirm before publishing

- [ ] Confirm supported Ollama installation and service-start instructions for the target operating system.
- [ ] Confirm the exact backend start command for the release branch.
- [ ] Run one questionnaire-generation test with a local model.
- [ ] Run one assessment-draft test with a local model.
- [ ] Confirm the UI labels and permissions used by both workflows.
- [ ] Confirm the model’s context capacity is adequate for representative CSRM data.
