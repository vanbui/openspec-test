# Platform mail delivery

The shared backend mailer is composed with `createMailer` from
`src/platform/mailer/service.ts`. It validates messages, resolves the sender and
delegates to an explicitly injected transport. No identity or password flow is
automatically connected to mail delivery.

Development and tests default to `stub` when `IDAMBOX_MAIL_PROVIDER` is absent.
Successful stub results identify `provider: "stub"` and mean simulated delivery.
A valid sender must still be configured or supplied on the message.

For production, explicitly set `IDAMBOX_MAIL_PROVIDER=resend`, configure
`IDAMBOX_MAIL_FROM` with a valid single mailbox from a verified sending domain,
and supply `IDAMBOX_MAIL_API_KEY` through deployment secrets. Never log the key,
recipient or message/provider body. Unset production configuration is unavailable;
configuration errors leave creation/boot nonfatal and fail sends clearly.

Construct `createResendTransport({ apiKey, http })` from
`src/platform/mailer/resend-transport.ts`, using the configured key and an explicit
fetch-compatible HTTP function, then pass that transport and the same environment
to `createMailer`. There is no default HTTP client. A configured real provider
without its transport fails before any remote request.

The adapter follows the [Resend send contract](https://resend.com/docs/api-reference/emails/send-email):
one POST to `https://api.resend.com/emails`, Bearer authorization and JSON containing
only `from`, `to` (one-element array), `subject`, `html` and `text`. Redirects are
refused. Application context stays local; each invocation captures its own message.
No SDK dependency is required.

Each attempt has a fixed 10000 ms deadline covering request and streamed response
reads. The deadline resolves even when an injected client ignores cancellation;
the adapter also aborts the request and cancels any active reader. At most 64 KiB
of response bytes are retained for JSON parsing; an overflowing chunk is refused
and the stream is cancelled. Non-success responses are cancelled without parsing.
Cancellation is best effort and never delays the bounded result.

Results contain only `ok`, `provider`, optional HTTP `statusCode` and a closed
`errorName`. A 2xx response with a nonempty JSON `id` means provider acceptance,
not confirmed inbox delivery. Provider IDs and response bodies are discarded.

| Result | Meaning |
| --- | --- |
| `MAIL_INVALID_MESSAGE` | Message validation failed before HTTP. |
| `MAIL_NOT_CONFIGURED` | Provider, key, sender or transport unavailable/invalid. |
| `MAIL_TIMEOUT` | The complete attempt exceeded 10000 ms; acceptance may be uncertain. |
| `MAIL_PROVIDER_FAILED` | Network/read failure, HTTP rejection, malformed result or response overflow. |

The adapter never automatically retries, including on rate limits or timeouts.
Every invocation makes at most one HTTP request. Job callers own durable retry,
idempotency and reconciliation of uncertain sends. Delivery is at-least-once;
duplicate invocations may send duplicate mail. Exactly-once delivery is not promised.
Rollback restores the caller's prior adapter without replaying uncertain sends.

Provider unit tests use injected HTTP doubles only and establish no live-delivery
evidence. Wider plan integration and standing verification gates remain separate.

## Private-file storage and delivery

Compose `createPrivateFileStorage(options)` from `src/platform/files/storage-port.ts`
with trusted `expectedApplication`, `kind`, allowed `extensions`, repository,
provider name and an injected object transport. Its signatures are
`put(bytes, { ext, mime })`, `read(fileId)` and `remove(fileId)`. No caller filename,
owner metadata, URL or hash is accepted on writes. The server generates keys.
New local keys are `<application>/<32 hex characters>`; S3 keys are
`<application>/files/<32 hex characters>`, followed by the extension.
Canonical namespace validation rejects foreign, encoded or malformed keys before
transport lookup. File IDs and valid keys never replace authorization.

`createPrivateFileDelivery(options)` in `src/platform/files/send-stored-file.ts`
binds the same trusted storage options and exposes
`readVerifiedStoredFile({ fileId, sha256 })` and
`sendStoredFile(ctx, { fileName, mediaType, bytes })`. Read results contain verified
bytes or a closed `missing`/`integrity` failure; operational failures throw closed
storage errors. Only send the verified result. SHA-256 comparison uses constant
time equality. The low-level `verifyStoredBytes` and sender are also reused by
the CSRM compatibility wrapper. The sender retains the exact ASCII filename and
RFC 5987 encoding, attachment disposition, nosniff, no-store, sandbox CSP and
recorded media type without a charset. It never sends a storage URL.

Before any delivery call, the owning service must enforce application/function
grants, record scope, scan/quarantine state and its upload policy. CSRM keeps
these decisions, its attachment error vocabulary, and its existing local/S3
transport. Its legacy `csrm_<32 hex characters>` objects remain in the flat local
root and `csrm/attachments` S3 root, accessible only through the CSRM adapter.
No object rename, upload schema change or new LMS/public file route is introduced.

For new S3 consumers, inject `createSignedPrivateReader({ expectedApplication,
kind: "s3", getSignedUrl, http })` as `PrivateObjectTransport.read`. Signing receives
the validated record, exact object key and a fixed 60-second TTL. The trusted
signer must honor that TTL. There is no default HTTP client. Remote reads require
HTTPS and a nonempty X-Amz-Signature; plain HTTP is refused even in development.
Requests use `redirect: "error"`; only status 200 with a body is accepted.
A fixed 60000 ms deadline covers signing, HTTP and streamed reads, including
injected clients ignoring abort. Timeout aborts and cancels best effort.
Declared length and accumulated chunks enforce the unchanged 26214400-byte cap;
an overflowing chunk is refused before retaining it. The local transport checks
file size before allocation. The verified delivery also checks the returned buffer.
CSRM's existing transport limits and development endpoint behavior are unchanged.

The singleton upload registration continues to enforce no public base URL or ACL
header, SSE-KMS with the configured key, 60-second signing and disabled content-API
upload routes. Credentials stay in the existing provider chain. Restart retains
all keys and bytes. Rollback stops writes, reconciles new application namespaces
and restores wrappers/settings together; retain private objects for forward repair.
Never delete or relocate private objects to roll back.

Provider unit tests use injected signing/HTTP doubles and virtual deadlines only.
The delivery integration test boots Strapi, covers actual controller scope/scan
refusals and foreign-key denial before provider access, and uses a signed-read
double for LMS delivery. It must be compiled here and run by the orchestrator;
compilation supplies no runtime or live S3 evidence.
