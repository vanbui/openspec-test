# API Coverage — the shared platform mailer (apps/backend/src/platform/mailer)

> Full coverage by default. Opt-outs are explicit, reasoned decisions.

Phase 20 sends its reminder email through the shared `platform/mailer` (ruling 4 (A)): its `resend` provider in production, and its `stub` transport for csrm's capture mailbox in development and tests (20-15). csrm adds no provider, setting or dependency of its own.

| Capability | Decision | Reason |
|---|---|---|
| send (plain text) | INTEGRATE |  |
| send (HTML body) | OPT-OUT | explicitly out of scope: D-28 plain text only, so html is empty |
| attachments | OPT-OUT | explicitly out of scope: D-28 data minimisation, a link only |
| cc, bcc and replyTo | OPT-OUT | not needed: one recipient per reminder and replies are not read |
| templates | OPT-OUT | not needed: the server words content at send time (19.1 D-16) |
| batch send | OPT-OUT | not needed yet: one daily run's volume |
| delivery status and webhooks | OPT-OUT | not needed yet: each send records its result and retries |
| provider configuration | OPT-OUT | not needed: the shared mailer owns its settings (lms-platform-delivery.md), and csrm adds none |
