# Dependency audit: platform Phase 2

Follows `prompt.SCA.md`. It covers npm packages, container images, the Terraform provider and GitHub Actions. Nothing was upgraded.

### Vulnerability Breakdown

| Severity | Count | Action Required |
|---|---|---|
| Critical | 7 | **IMMEDIATE** |
| High | 61 | **URGENT** |
| Medium | 87 | **PLANNED** |
| Low | 13 | **MONITOR** |

These are the 168 distinct npm advisories. `pnpm audit` prints 181 entries (7, 66, 94, 14), because it lists an advisory once per affected version line. Image advisories are counted separately below.

- **Commit:** `3af6e757a`; the lockfile is unchanged since `7ba5c5139`. **Date:** 2026-12-16.
- **Commands:** `pnpm audit --json`, `pnpm why -r <package>`. Tools: pnpm 11.24.0, Node 24.24.0.
- **Advisory text and scores:** the GitHub advisory API and OSV. "v4" marks a CVSS 4.0 score; the others are CVSS 3.1.
- **Since Phase 8:** that audit ended at 0 critical, 1 high, 13 moderate and 1 low. All 15 advisories it accepted are still present. The other 153 are new, and both web applications now have some.

### What matters first

The counts overstate the exposure, because most entries sit in build tools or the admin panel. These are the ones that production code reaches or ships:

| Order | Item | Why |
|---|---|---|
| 1 | `next` 16.3.6 in both web applications | signed-out denial of service with no workaround, and the image code with a published remote code execution |
| 2 | `sharp` 0.35.4, held by our override | the vulnerable image library itself, in both web images and the backend |
| 3 | Node 24.21.0 in every application image | three security releases behind |
| 4 | Keycloak 26.6.1 | an end-of-life line with an unauthenticated account takeover, which our realm setting blocks |
| 5 | `fast-xml-parser` 4.5.7 | a 16 KB upload can hang the shared backend; needs an administrator with the authoring permission |

### Vulnerability Sections

#### Critical

**1. Remote code execution in image optimisation @ next**

- **CVE:** GHSA-2464-fhr4-w9xw (no CVE id published)
- **CVSS Score:** 9.5 (v4)
- **Affected:** next@16.3.6 with sharp@0.35.4
- **Fix Available:** next 16.4.1 for this one; 16.4.5 also clears every other advisory on `next`
- **Description:** the image optimiser passes SVG data to a vulnerable library on glibc Linux.
- **Impact:** remote code execution without sign-in
- **Dependency Path:** `apps/csrm` > next > sharp; `apps/lms` > next > sharp
- **Exposure:** production runtime. Both images are Debian (glibc), and `/_next/image` is public and outside the proxy's checks. No way to feed it an attacker's image was found: there is no remote pattern, neither application serves uploaded files from its own address, and SVG is off. GHSA-7qx7-33qx-rqx2 says the SVG switch can be bypassed, so that switch is not a full control. **Not shown to be exploitable here, and not ruled out.**
- **Status:** New

**2. Remote code execution in `use cache` functions @ next**

- **CVE:** GHSA-673q-mjm6-r5xr (no CVE id published)
- **CVSS Score:** 9.5 (v4)
- **Affected:** next@16.3.6
- **Fix Available:** 16.4.1
- **Description:** affects a `use cache` function that returns typed arrays.
- **Impact:** remote code execution without sign-in
- **Dependency Path:** `apps/csrm` > next; `apps/lms` > next
- **Exposure:** production runtime, but neither application uses `use cache` or `cacheComponents`.
- **Status:** New

**3. JavaScript injection in templates @ handlebars**

- **CVE:** CVE-2026-106446 (GHSA-8r5x-fm3f-whwj), CVE-2026-106445 (GHSA-p8wg-vrv2-v86f)
- **CVSS Score:** 9.8; 9.2 (v4)
- **Affected:** handlebars@4.7.9
- **Fix Available:** 4.7.10
- **Description:** a crafted template or syntax tree runs code when compiled.
- **Impact:** remote code execution
- **Dependency Path:** `apps/backend` > @strapi/strapi > @strapi/generators > handlebars
- **Exposure:** installed in the backend image, used only by Strapi's code generators. IdamBox compiles no template from a caller.
- **Status:** New

**4. Address spoofing @ proxy-addr**

- **CVE:** CVE-2026-90711 (GHSA-jqcg-44mw-7w3h)
- **CVSS Score:** 9.1
- **Affected:** proxy-addr@2.0.7
- **Fix Available:** 2.0.8
- **Description:** a trust subnet written as an IPv4-mapped IPv6 address trusts too much.
- **Impact:** a caller can fake its address
- **Dependency Path:** `apps/backend` > @strapi/strapi > @strapi/core > @modelcontextprotocol/sdk > express > proxy-addr
- **Exposure:** installed in the backend image. It belongs to Strapi's MCP server, which is off unless `server.mcp.enabled` is set, and IdamBox does not set it.
- **Status:** New

**5. Command injection @ shell-quote**

- **CVE:** CVE-2026-102422 (GHSA-pqg4-j6r4-53mv)
- **CVSS Score:** 8.1; 9.2 (v4)
- **Affected:** shell-quote@1.10.0
- **Fix Available:** 1.11.0
- **Description:** `quote()` lets a line terminator end the command.
- **Impact:** command execution
- **Dependency Path:** `apps/backend` > @strapi/strapi > concurrently > shell-quote
- **Exposure:** installed in the backend image through a command-line tool. IdamBox does not call it.
- **Status:** New

**6. Command injection on Windows @ cross-spawn**

- **CVE:** CVE-2026-137199 (GHSA-ghv9-86vm-4v8m); also high: CVE-2026-137198, CVE-2026-137197
- **CVSS Score:** 9.2 (v4)
- **Affected:** cross-spawn@7.0.6
- **Fix Available:** 7.1.0; 7.1.1 for all three
- **Description:** arguments to a batch file are not escaped correctly.
- **Impact:** command execution
- **Dependency Path:** `apps/backend` > @strapi/database > @strapi/utils > execa > cross-spawn
- **Exposure:** Windows only. Every image is Linux, so only developers on Windows are affected.
- **Status:** New

#### High, in production code

**7. Denial of service through Server Actions @ next**

- **CVE:** CVE-2026-94482 (GHSA-p3m5-59mp-jv5r)
- **CVSS Score:** 8.2 (v4)
- **Affected:** next@16.3.6
- **Fix Available:** 16.4.1. The advisory gives no workaround.
- **Description:** a crafted request makes the server spend excessive CPU time.
- **Impact:** one caller can block the whole web process
- **Dependency Path:** `apps/csrm` > next; `apps/lms` > next
- **Exposure:** production runtime, and reachable: both applications use Server Actions, sign-in included, so no session is needed.
- **Status:** New

**8. Memory error in SVG decoding @ sharp**

- **CVE:** CVE-2026-114111 (GHSA-wq5f-xc86-pv6w); the library's own id is CVE-2026-96889
- **CVSS Score:** 8.9 (v4)
- **Affected:** sharp@0.35.4
- **Fix Available:** 0.35.5
- **Description:** the bundled SVG library can be made to run code on glibc Linux. The advisory says official Node binaries lack one hardening feature that would prevent it.
- **Impact:** remote code execution
- **Dependency Path:** `apps/backend` > @strapi/strapi > @strapi/upload > sharp; both web applications > next > sharp
- **Exposure:** production runtime. In the backend, Strapi's Media Library passes every uploaded file to `sharp`, and `image/*` is allowed, so an administrator with Media Library rights can reach it. Request attachments and LMS files do not go through it. The first-administrator finding in `SECURITY_TASK.md` would give a stranger that access on the Demo.
- **Status:** New. It also fires R-08-39's re-check.

**9. Hang on a crafted document @ fast-xml-parser**

- **CVE:** CVE-2026-141469 (GHSA-7cfw-w2rf-f3jc); also low: GHSA-474x-hrwr-fgx4
- **CVSS Score:** 5.3. Listed here because IdamBox calls the affected function.
- **Affected:** fast-xml-parser@4.5.7
- **Fix Available:** 5.12.1, a major version up
- **Description:** validation time grows with the square of the white space inside a tag.
- **Impact:** one request stops the shared backend, so CSRM, LMS and running exams stop with it
- **Dependency Path:** `apps/backend` > fast-xml-parser (direct)
- **Exposure:** production runtime, and reached. `parseXmlPart` (`apps/backend/src/lms/docx/xml.ts`) validates each part of an imported Word document in the main process. A probe on the installed version took 0.07, 0.25 and 0.94 seconds for 10,000, 20,000 and 40,000 spaces. Parts may hold 16 MiB, which compresses to about 16 KB, and the structure scan before it does not limit white space. The import needs an administrator session with the authoring permission.
- **Status:** New

**10. Server-side request forgery in image optimisation @ next**

- **CVE:** CVE-2026-94483 (GHSA-cjq9-62q9-8jv4)
- **CVSS Score:** 6.5; 8.3 (v4)
- **Affected:** next@16.3.6
- **Fix Available:** 16.3.8
- **Description:** an allowed remote image address can point at a private one.
- **Impact:** requests to internal addresses
- **Dependency Path:** `apps/csrm` > next; `apps/lms` > next
- **Exposure:** not affected. The advisory needs `images.remotePatterns`, and neither application sets it.
- **Status:** New

**11. Memory exhaustion on oversized arrays @ zod**

- **CVE:** CVE-2023-54404 (GHSA-mrhx-c7xc-m3w5)
- **CVSS Score:** 7.5; 8.2 (v4)
- **Affected:** zod@4.4.3, zod@3.25.76
- **Fix Available:** 4.6.6; none listed for the 3.x line
- **Description:** every failing element of an unlimited array adds an error object.
- **Impact:** the process runs out of memory
- **Dependency Path:** `apps/backend` > zod; `apps/csrm` > zod; `apps/lms` > zod
- **Exposure:** production runtime. The search found no backend request schema with an unlimited array: the four unlimited arrays check stored rows and AI output. The web schemas it found check Strapi's responses.
- **Status:** New

**12. Connection and TLS faults @ undici**

- **CVE:** CVE-2026-109383, CVE-2026-87018, CVE-2026-19534, CVE-2026-109869
- **CVSS Score:** 7.4, 7.5, 7.5, 7.5
- **Affected:** undici@6.27.0
- **Fix Available:** 6.29.1, in the same major
- **Description:** a hostile server can crash the client, and a custom certificate check can be skipped.
- **Impact:** denial of service; accepting the wrong server
- **Dependency Path:** `apps/backend` > @strapi/strapi > @strapi/core > undici; `apps/backend` > openai > undici
- **Exposure:** production runtime, for outgoing calls only. No custom certificate check or WebSocket use was found in the backend source.
- **Status:** New. Three moderate `undici` advisories are previously accepted (R-08-23).

**13. Slow address parsing @ nodemailer**

- **CVE:** CVE-2026-90776 (GHSA-prgh-xp8r-p3m5), CVE-2026-100700 (GHSA-v53p-9fqp-m79j)
- **CVSS Score:** 7.5, 7.5
- **Affected:** nodemailer@9.1.1, held by our override
- **Fix Available:** 10.0.6 for both; 10.1.4 clears the moderate ones too
- **Description:** a long crafted address blocks the process.
- **Impact:** denial of service
- **Dependency Path:** `apps/backend` > @strapi/strapi > @strapi/email > @strapi/provider-email-sendmail > nodemailer; both web applications > next-auth > nodemailer
- **Exposure:** installed in production. IdamBox sends mail through its own mailer, and no web application has an email sign-in provider.
- **Status:** New

#### High, not on an IdamBox path

| Package | Advisories | Dependency path from `apps/backend` | Why the exposure is low |
|---|---|---|---|
| tar 7.5.22 | 22 high | @strapi/strapi > @strapi/cloud-cli, @strapi/data-transfer | command-line transfer tools that IdamBox does not run |
| axios 1.18.1, follow-redirects 1.16.0 | 7 and 3 | saxon-js; @strapi/admin | IdamBox gives neither a caller's address |
| @modelcontextprotocol/sdk 1.29.0, body-parser 2.3.0 | 4 and 1 | @strapi/strapi > @strapi/core | Strapi's MCP server is off |
| ws 8.21.1 | 1 | @strapi/data-transfer | Strapi's remote transfer sockets are on, but check a transfer token before the upgrade. `ws` 8.21.3 is test-only, through jsdom |
| react-router 6.30.6, markdown-it 14.2.0, dompurify 3.4.11 | 1, 2 and 1 | @strapi/admin, @strapi/content-manager | run in the administrator's browser |
| fast-uri 3.1.6 | 2 | @strapi/database > ajv | parses schema ids, not caller input |
| vite 5.4.21 and 7.3.6, webpack-dev-middleware, source-map-js, brace-expansion | 1, 1, 1 and 2 | build tools | build, development or command-line use |

"Why the exposure is low" comes from the dependency path and a search of IdamBox's code. The packages' own code was not traced.

#### Medium and Low

Every one is in the appendix. Those on `next` are cleared by 16.4.5. The cookie leak GHSA-f3mh-rxg3-f5g2 needs Edge-runtime routes, and the response mix-up GHSA-pc58-hwjq-p385 needs a route handler that returns a fetched response. Neither application has either.

### Images, provider and actions

| Item | Pinned as | State on 2026-12-16 | Owner |
|---|---|---|---|
| Node (three application images) | `24.21.0-bookworm-slim` | **Behind by three security releases:** 24.22.1, 24.22.3 and 24.24.0, each with High fixes. Many concern TLS and HTTP/2 servers, which the applications do not run, as Caddy ends TLS. Others concern TLS clients, DNS and HTTP. Fix: 24.24.0 | `platform` |
| Keycloak | `26.6.1` | **End of life since 2026-07-09.** See below. Latest: 26.8.3 | `iam` |
| Caddy | `2.10.2-alpine` | Behind; latest 2.11.9. The 2026 advisories concern file serving, FastCGI, `forward_auth`, rewrites, escaped path patterns, client certificates and the remote admin API, which our two Caddyfiles do not use. One low advisory on forwarded hop-by-hop headers (CVE-2026-55458) may apply | `demo` |
| Mailpit | `v1.31.5` | Affected by GHSA-379p-g4f4-hq5h (high, 7.5, fixed in 1.32.0) and three medium ones; latest 1.35.1. A crafted message can exhaust it. Local, or behind the Demo's console password | `demo` |
| midPoint | `4.8.14-alpine` | 4.8.15 is out. Its advisories were listed, not matched to this version | `iam` |
| nginx (local stub) | `1.28.0-alpine` | That line ended on 2026-04-14. Local only | `iam` |
| PostgreSQL | `16-alpine` | Supported until 2028-11-09. Floating tag: a host keeps whichever build it first pulled | `demo`, `iam` |
| ClamAV | `stable` | Floating tag | `demo` |
| Gradle (connector build) | `7.2-jdk11` | Build stage only; held back because the connector needs an old JDK | `iam` |
| AWS provider | `~> 6.0` | Latest 6.75.0; no advisory search was made | `demo` |
| `actions/checkout`, `actions/setup-node`, `pnpm/action-setup` | `@v4` | OSV lists no advisory. Movable tags; latest majors are 7, 7 and 6. See the CWE-829 entry in `SECURITY_TASK.md` | `platform` |

**Keycloak 26.6.1**

- **CVE-2026-18963 (GHSA-6qm4-x97f-55fh), critical, 9.1:** a stranger can take over any account through the password reset flow. Fixed in 26.6.6. **The IdamBox realm is not exposed**, because it sets `resetPasswordAllowed: false`, and 26.6.1's source refuses both the GET and the POST reset paths when that is off. Turning "Forgot password" on before upgrading would open every account. The `master` realm's setting is not in this repository and was not checked.
- **High, fixed in 26.6.4 or 26.6.5:** CVE-2026-16102, CVE-2026-16443, CVE-2026-16442, CVE-2026-15572, CVE-2026-15573, CVE-2026-11800, CVE-2026-9800, CVE-2026-9795, CVE-2026-9086 and CVE-2026-9099. They concern client registration, SAML brokering, the policy enforcer and limited realm administrators, and the committed realm configures none of these.

### Remediation Recommendations

**Immediate Actions (Critical/High)**

1. Upgrade `next` in `apps/csrm`, `apps/lms` and `packages/web-auth`. The fix needs 16.4.5 or later; 16.5.2 is the latest.

   ```json
   "next": "16.5.2"
   ```

   This crosses minor versions. Re-test sign-in, the content security policy nonce on every route, Server Actions and both browser suites.

2. Raise the `sharp` override with it. The current value blocks the fix: it would hold 0.35.4 even after `next` is upgraded.

   ```yaml
   overrides:
     sharp: 0.35.6
   ```

   `@strapi/upload` 5.51.0 declares exactly 0.34.5, so test one image through the Media Library.

3. Move the three application images to `node:24.24.0-bookworm-slim`.
4. Upgrade Keycloak to `quay.io/keycloak/keycloak:26.8.3`. This crosses two minor versions. Re-test realm import, provisioning and sign-in. Keep password reset off until then.
5. Limit white space inside a tag in `scanXmlStructure`, which is smaller than the major upgrade of `fast-xml-parser`. Plan the upgrade to 5.12.1 separately.

**Dependency Updates (transitive, same major)**

```yaml
overrides:
  handlebars: 4.7.10
  shell-quote: 1.11.0
  cross-spawn: 7.1.1
  proxy-addr: 2.0.8
  undici: 6.29.1
```

`@strapi/*` 5.66.0 is out. It declares handlebars 4.7.10, sharp 0.35.5, vite 6.4.6, undici 8.13.0, nodemailer 10.1.4 and ws 8.23.0, so one Strapi upgrade replaces most of these overrides. It is also the re-check trigger for R-08-21, R-08-22 and R-08-39. Upgrade all `@strapi/*` packages together and run the full backend suite.

**Overrides**

| Override | Fixed | Vulnerable now | Can it go? |
|---|---|---|---|
| `sharp: 0.35.4` | GHSA-f88m-g3jw-g9cj, GHSA-rgj7-g3m4-5g8c | **Yes** | after both the `next` and Strapi upgrades |
| `nodemailer: 9.1.1` | GHSA-2x7j-588g-ccc2 and three moderate | **Yes**, 2 high and 10 moderate | after the Strapi upgrade, once `next-auth`'s copy is checked |
| `tar: 7.5.22` | GHSA-r292-9mhp-454m | **Yes**, 22 high and 1 moderate. Most need 8.x | Strapi 5.66.0 declares the same 7.5.22, so the override adds nothing then, and the advisories stay |
| `js-yaml: 4.3.2` | GHSA-2883-xcg3-v3hh | No | not yet: `openapi-typescript` 7.13.0 still uses the older `@redocly/openapi-core` line |
| `@types/react`, `@types/react-dom` | none; they align types | No | not a security matter |

**Previously accepted advisories**

| Record | Holds? |
|---|---|
| R-08-21 (vite) | Yes, development server only. Now rated moderate. Its trigger can be met: Strapi 5.66.0 declares vite 6.4.6 |
| R-08-22 (vite, esbuild, react-router, stream-json) | Yes. The same upgrade is the trigger |
| R-08-23 (undici, ajv, qs, dompurify) | Yes. Its trigger, the next dependency pass, is Phase 3 |
| R-08-39 (the `sharp` override) | **No.** The override was accepted because it removed two high advisories. It now holds a version with a new one |

### Risk Assessment

**High.** Anyone can use the `next` denial of service against both web applications without signing in. The critical image flaw is in the same package, and no path to it was found. Most other critical and high entries are in tools that production does not run.

### Not Verified

- **Whether `/_next/image` can be fed an attacker's image.** Settle it with a test of the built images, or make it moot by upgrading.
- **The exploits themselves.** Only the `fast-xml-parser` slowdown was measured, on the library rather than through an import.
- **Operating system packages in the images.** No image scanner is installed. Run `grype <image>` or `trivy image <image>` on each built image.
- **`osv-scanner`, `grype` and `trivy` on the lockfile.** Not installed, so `pnpm audit` is the only lockfile scan.
- **midPoint 4.8.14, ClamAV, PostgreSQL, Gradle and the AWS provider** against their advisories, and the connector's Java dependencies, whose build takes the newest matching version.
- **Versions running on the Demo.** It was not contacted.
- **Scores shown as "—"** in the appendix. For high ones, only a CVSS 4.0 vector without a number was available. Moderate and low scores were not looked up.

### Next Steps

- **Immediate:** `next` with `sharp`, then Node and Keycloak.
- **Short-term:** the `@strapi/*` upgrade, the white-space limit, Caddy and Mailpit.
- **Ongoing:** add `pnpm audit --audit-level high` and an image scan to `.github/workflows/ci.yml`, and produce an SBOM for each image. CI must be running again first.
- **Monitoring:** turn on dependency alerts for the repository, and watch the Keycloak, Node and Caddy release feeds.

## Appendix: every npm advisory

"Workspaces" are those whose dependency tree holds the package; `root` is the repository's own tooling.

| Advisory | Package | Severity | CVSS | Fixed in | Workspaces | Status |
|---|---|---|---|---|---|---|
| GHSA-ghv9-86vm-4v8m / CVE-2026-137199 | cross-spawn 7.0.6 | critical | v4 9.2 | >=7.1.0 | backend | New |
| GHSA-8r5x-fm3f-whwj / CVE-2026-106446 | handlebars 4.7.9 | critical | 9.8 | >=4.7.10 | backend | New |
| GHSA-p8wg-vrv2-v86f / CVE-2026-106445 | handlebars 4.7.9 | critical | v4 9.2 | >=4.7.10 | backend | New |
| GHSA-2464-fhr4-w9xw | next 16.3.6 | critical | v4 9.5 | >=16.4.1 | csrm, lms, web-auth | New |
| GHSA-673q-mjm6-r5xr | next 16.3.6 | critical | v4 9.5 | >=16.4.1 | csrm, lms, web-auth | New |
| GHSA-jqcg-44mw-7w3h / CVE-2026-90711 | proxy-addr 2.0.7 | critical | 9.1 | >=2.0.8 | backend | New |
| GHSA-pqg4-j6r4-53mv / CVE-2026-102422 | shell-quote 1.10.0 | critical | 8.1 (v4 9.2) | >=1.11.0 | backend | New |
| GHSA-22jm-h49p-29qw / CVE-2026-111767 | @modelcontextprotocol/sdk 1.29.0 | high | 8.6 | >=1.32.0 | backend | New |
| GHSA-46jr-4wx8-v453 / CVE-2026-111768 | @modelcontextprotocol/sdk 1.29.0 | high | 7.5 | >=1.32.0 | backend | New |
| GHSA-6qxp-vccf-f47h / CVE-2026-104850 | @modelcontextprotocol/sdk 1.29.0 | high | 7.5 | >=1.31.0 | backend | New |
| GHSA-f897-62hf-6gxq | @modelcontextprotocol/sdk 1.29.0 | high | 7.5 | >=1.30.1 | backend | New |
| GHSA-3pq3-5fj3-cg6v / CVE-2026-101898 | axios 1.18.1 | high | v4 7.0 | >=1.20.0 | backend | New |
| GHSA-542g-h47m-68v8 / CVE-2026-101901 | axios 1.18.1 | high | v4 8.2 | >=1.20.0 | backend | New |
| GHSA-c29m-xwm3-cm6r / CVE-2026-101903 | axios 1.18.1 | high | v4 8.2 | >=1.20.0 | backend | New |
| GHSA-m8m8-qj5v-23w3 / CVE-2026-101905 | axios 1.18.1 | high | — | >=1.20.0 | backend | New |
| GHSA-mghh-pgcx-3jjj / CVE-2026-101906 | axios 1.18.1 | high | — | >=1.20.0 | backend | New |
| GHSA-r4gj-5m52-g5wh / CVE-2026-101907 | axios 1.18.1 | high | — | >=1.20.0 | backend | New |
| GHSA-x97p-jq2g-jp4f / CVE-2026-101909 | axios 1.18.1 | high | — | >=1.20.0 | backend | New |
| GHSA-27r3-jxmh-p828 / CVE-2026-111181 | body-parser 2.3.0 | high | 7.5 | >=2.4.0 | backend | New |
| GHSA-6j4f-fj2g-mc7p / CVE-2026-102276 | brace-expansion 1.1.18, 2.1.4, 5.0.9 | high | 7.5 | >=1.1.19; >=2.1.5; >=5.0.10 | backend, csrm, lms | New |
| GHSA-qhr7-859c-m2p7 / CVE-2026-102278 | brace-expansion 1.1.18, 2.1.4, 5.0.9 | high | 7.5 | >=1.1.20; >=2.1.6; >=5.0.11 | backend, csrm, lms | New |
| GHSA-m6qr-m48x-3xhh / CVE-2026-137198 | cross-spawn 7.0.6 | high | — | >=7.1.0 | backend | New |
| GHSA-w3gc-668g-rf8f / CVE-2026-137197 | cross-spawn 7.0.6 | high | 8.1 | >=7.1.1 | backend | New |
| GHSA-hrxw-jjj6-2g2j / CVE-2026-144292 | dompurify 3.4.11 | high | — | >=3.5.0 | backend | New |
| GHSA-58mr-gqgx-xq4g / CVE-2026-84394 | fast-uri 3.1.6 | high | 7.5 | none published | backend | New |
| GHSA-qw65-cvwx-89v3 / CVE-2026-84292 | fast-uri 3.1.6 | high | 7.5 | >=3.1.7 | backend | New |
| GHSA-8r9p-f939-6h3c / CVE-2026-111755 | follow-redirects 1.16.0 | high | — | >=1.16.1 | backend | New |
| GHSA-mrwp-f3q8-3g9p / CVE-2026-116689 | follow-redirects 1.16.0 | high | 5.9 | >=1.16.2 | backend | New |
| GHSA-q3jh-wrc6-jgq8 / CVE-2026-111756 | follow-redirects 1.16.0 | high | — | >=1.16.1 | backend | New |
| GHSA-gfr2-rv44-r23c / CVE-2026-111758 | markdown-it 14.2.0 | high | 7.5 | >=14.3.3 | backend | New |
| GHSA-r7fv-28h4-cvq7 / CVE-2026-111759 | markdown-it 14.2.0 | high | 7.5 | >=14.3.2 | backend | New |
| GHSA-cjq9-62q9-8jv4 / CVE-2026-94483 | next 16.3.6 | high | 6.5 (v4 8.3) | >=16.3.8 | csrm, lms, web-auth | New |
| GHSA-p3m5-59mp-jv5r / CVE-2026-94482 | next 16.3.6 | high | v4 8.2 | >=16.4.1 | csrm, lms, web-auth | New |
| GHSA-prgh-xp8r-p3m5 / CVE-2026-90776 | nodemailer 9.1.1 | high | 7.5 | >=10.0.5 | backend, csrm, lms, web-auth | New |
| GHSA-v53p-9fqp-m79j / CVE-2026-100700 | nodemailer 9.1.1 | high | 7.5 | >=10.0.6 | backend, csrm, lms, web-auth | New |
| GHSA-x8j4-g9rr-8j87 / CVE-2026-139998 | react-router 6.30.6 | high | — | >=7.18.3 | backend | New |
| GHSA-wq5f-xc86-pv6w / CVE-2026-114111 | sharp 0.35.4 | high | v4 8.9 | >=0.35.5 | backend, csrm, lms, web-auth | New |
| GHSA-68fv-2mgg-jv7q / CVE-2026-93749 | source-map-js 1.2.1 | high | 7.5 | >=1.2.2 | backend, csrm, lms, math-markdown, strapi-client, web-auth | New |
| GHSA-25mm-r35j-6hgm / CVE-2026-140252 | tar 7.5.22 | high | v4 7.1 | >=8.0.0 | backend | New |
| GHSA-343g-5v7x-x325 / CVE-2026-140118 | tar 7.5.22 | high | v4 7.1 | >=8.0.0 | backend | New |
| GHSA-3wwj-8j6r-q339 / CVE-2026-140250 | tar 7.5.22 | high | v4 7.2 | >=8.0.0 | backend | New |
| GHSA-4pf9-5fpx-xmr6 / CVE-2026-140249 | tar 7.5.22 | high | v4 7.2 | >=8.0.0 | backend | New |
| GHSA-5qxq-cgm8-6j7r / CVE-2026-140119 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-6wwr-g865-f46r / CVE-2026-140248 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-72fp-85cc-g945 / CVE-2026-140241 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-7c32-79xj-j3jp / CVE-2026-140240 | tar 7.5.22 | high | — | >=8.0.2 | backend | New |
| GHSA-9239-v992-p74f / CVE-2026-140229 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-98v3-7xjr-fg83 / CVE-2026-140251 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-9hmx-4f52-v64x / CVE-2026-140231 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-ffhw-4r4q-5cwv / CVE-2026-140239 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-gvrf-jx37-rjv5 / CVE-2026-140247 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-hqgx-p3r3-2cfg / CVE-2026-140246 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-jmj2-9c5q-vw73 / CVE-2026-140245 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-mhqm-9wj8-w7r4 / CVE-2026-140244 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-mpg7-vg3p-wc3m / CVE-2026-140238 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-ph3c-p786-j4rp / CVE-2026-140242 | tar 7.5.22 | high | — | >=7.5.24 | backend | New |
| GHSA-qv2w-fc3h-pm27 / CVE-2026-140236 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-rgjp-p5j7-w36x / CVE-2026-140235 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-wpwg-r92p-fjjh / CVE-2026-140234 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-xm6h-2993-3ch9 / CVE-2026-140230 | tar 7.5.22 | high | — | >=8.0.0 | backend | New |
| GHSA-2m5v-pch6-74hx / CVE-2026-109383 | undici 6.27.0 | high | 7.4 | >=6.29.1 | backend | New |
| GHSA-qrxm-fqhp-jwvm / CVE-2026-87018 | undici 6.27.0 | high | 7.5 | >=6.29.1 | backend | New |
| GHSA-rfgv-xxqx-mfg5 / CVE-2026-19534 | undici 6.27.0 | high | 7.5 | >=6.28.1 | backend | New |
| GHSA-xjj6-f33q-929c / CVE-2026-109869 | undici 6.27.0 | high | 7.5 | >=6.29.1 | backend | New |
| GHSA-587h-7wmj-h5pm / CVE-2026-112942 | vite 5.4.21, 7.3.6 | high | v4 7.5 | >=6.4.4; >=7.3.7 | backend, csrm, lms, math-markdown, strapi-client, web-auth | New |
| GHSA-g84c-rxfj-3j2c / CVE-2026-76844 | webpack-dev-middleware 6.1.3 | high | 7.4 | >=7.4.6 | backend | New |
| GHSA-37g9-w4hg-h9qr / CVE-2026-140009 | ws 8.21.1, 8.21.3 | high | 7.5 | >=8.23.0 | backend, csrm, lms, math-markdown, strapi-client, web-auth | New |
| GHSA-mrhx-c7xc-m3w5 / CVE-2023-54404 | zod 3.25.76, 4.4.3 | high | 7.5 (v4 8.2) | >=4.6.6 | backend, csrm, lms, root | New |
| GHSA-jpvv-r467-5p4w | @hono/node-server 1.19.17 | moderate | — | >=1.19.18 | backend | New |
| GHSA-rmxm-3fg6-px4f | @hono/node-server 1.19.17 | moderate | — | >=2.1.3 | backend | New |
| GHSA-6prh-2h8m-c8cw | @modelcontextprotocol/sdk 1.29.0 | moderate | — | >=1.32.0 | backend | New |
| GHSA-rvq5-wwqv-78pq | @modelcontextprotocol/sdk 1.29.0 | moderate | — | >=1.32.0 | backend | New |
| GHSA-qxg6-89mg-rqv8 | @vitest/mocker 4.1.11 | moderate | — | >=4.1.12 | csrm, lms, math-markdown, strapi-client, web-auth | New |
| GHSA-xp26-3454-mjgp | @vitest/mocker 4.1.11 | moderate | — | >=4.1.12 | csrm, lms, math-markdown, strapi-client, web-auth | New |
| GHSA-2g4f-4pwh-qvx6 | ajv 8.13.0 | moderate | — | >=8.18.0 | backend | Previously accepted |
| GHSA-44g4-m2mj-wpvx | axios 1.18.1 | moderate | — | >=1.20.0 | backend | New |
| GHSA-4hqw-qxg8-jxx2 | axios 1.18.1 | moderate | — | >=1.20.0 | backend | New |
| GHSA-9fr6-4gfg-395g | axios 1.18.1 | moderate | — | >=1.20.0 | backend | New |
| GHSA-j8rh-479h-cp32 | axios 1.18.1 | moderate | — | >=1.20.0 | backend | New |
| GHSA-vh66-26gq-q6x8 | axios 1.18.1 | moderate | — | >=1.20.0 | backend | New |
| GHSA-q2hr-2g5m-vwhr | brace-expansion 1.1.18, 2.1.4, 5.0.9 | moderate | — | >=1.1.21; >=2.1.7; >=5.0.12 | backend, csrm, lms | New |
| GHSA-2xp8-p559-r942 | css-what 6.2.2 | moderate | — | >=8.1.0 | backend | New |
| GHSA-4x64-245j-54h4 | css-what 6.2.2 | moderate | — | >=8.1.0 | backend | New |
| GHSA-9j36-46c5-8qff | css-what 6.2.2 | moderate | — | >=8.1.0 | backend | New |
| GHSA-55q2-fjhq-7xh7 | dompurify 3.4.11 | moderate | — | >=3.4.13 | backend | Previously accepted |
| GHSA-qm7q-q8h9-jg8q | dompurify 3.4.11 | moderate | — | >=3.4.18 | backend | New |
| GHSA-67mh-4wv8-2f99 | esbuild 0.21.5 | moderate | — | >=0.25.0 | backend | Previously accepted |
| GHSA-hrr3-gc8f-f4qj | fast-uri 3.1.6 | moderate | — | >=3.1.8 | backend | New |
| GHSA-w74x-v6f9-j3xg | fast-uri 3.1.6 | moderate | — | >=3.1.9 | backend | New |
| GHSA-wjr9-j795-jxcr | fast-uri 3.1.6 | moderate | — | >=3.1.9 | backend | New |
| GHSA-7cfw-w2rf-f3jc | fast-xml-parser 4.5.7 | moderate | — | >=5.12.1 | backend | New |
| GHSA-3g3m-2fjr-6pw4 | glob 13.0.6 | moderate | — | >=14.0.0 | backend | New |
| GHSA-c6wh-w8c3-cv3g | glob 13.0.6, 7.2.3 | moderate | — | >=14.0.6 | backend | New |
| GHSA-qxr8-q827-836c | glob 13.0.6 | moderate | — | >=14.0.6 | backend | New |
| GHSA-xw65-4hp5-5hc7 | handlebars 4.7.9 | moderate | — | >=4.7.10 | backend | New |
| GHSA-46wx-v44x-9hh2 | hono 4.13.5 | moderate | — | >=4.13.16 | backend | New |
| GHSA-4h7h-rv7c-7m2v | hono 4.13.5 | moderate | — | >=4.13.16 | backend | New |
| GHSA-4m76-xfj5-7975 | hono 4.13.5 | moderate | — | >=4.13.16 | backend | New |
| GHSA-5r4p-p66f-jhc7 | hono 4.13.5 | moderate | — | >=4.13.11 | backend | New |
| GHSA-h7mg-cq63-vhpq | hono 4.13.5 | moderate | — | >=4.13.16 | backend | New |
| GHSA-hxh3-vqpv-xpqv | hono 4.13.5 | moderate | — | >=4.13.7 | backend | New |
| GHSA-2vr4-cq9g-pvrc | ip-address 10.5.0 | moderate | — | >=10.5.1 | backend | New |
| GHSA-h3mg-xc3c-68pw | ip-address 10.5.0 | moderate | — | >=10.7.1 | backend | New |
| GHSA-j6r3-76f7-8jcv | ip-address 10.5.0 | moderate | — | >=10.7.1 | backend | New |
| GHSA-rpw4-54j3-4h4q | ip-address 10.5.0 | moderate | — | >=10.5.1 | backend | New |
| GHSA-rxp7-6hxx-x8q5 | ip-address 10.5.0 | moderate | — | >=10.7.4 | backend | New |
| GHSA-253c-mchw-3w2r | markdown-it 14.2.0 | moderate | — | >=14.3.1 | backend | New |
| GHSA-c859-jr93-m5j4 | minimatch 10.2.5, 10.2.6 | moderate | — | >=11.0.8 | backend | New |
| GHSA-g3hv-75wg-m249 | minimatch 10.2.5, 10.2.6 | moderate | — | >=11.0.1 | backend | New |
| GHSA-3w37-wq28-93x7 | next 16.3.6 | moderate | — | >=16.3.8 | csrm, lms, web-auth | New |
| GHSA-4jqv-mc3x-m676 | next 16.3.6 | moderate | — | >=16.3.8 | csrm, lms, web-auth | New |
| GHSA-7qx7-33qx-rqx2 | next 16.3.6 | moderate | — | >=16.4.5 | csrm, lms, web-auth | New |
| GHSA-f3mh-rxg3-f5g2 | next 16.3.6 | moderate | — | >=16.4.5 | csrm, lms, web-auth | New |
| GHSA-f87g-xv8r-7p7x | next 16.3.6 | moderate | — | >=16.3.8 | csrm, lms, web-auth | New |
| GHSA-h694-7cp9-m8p3 | next 16.3.6 | moderate | — | >=16.3.8 | csrm, lms, web-auth | New |
| GHSA-mcj8-r9mp-w47p | next 16.3.6 | moderate | — | >=16.3.8 | csrm, lms, web-auth | New |
| GHSA-mfr8-8qww-v76h | next 16.3.6 | moderate | — | >=16.4.5 | csrm, lms, web-auth | New |
| GHSA-pc58-hwjq-p385 | next 16.3.6 | moderate | — | >=16.4.5 | csrm, lms, web-auth | New |
| GHSA-rhh4-g77r-r9qj | next 16.3.6 | moderate | — | >=16.4.5 | csrm, lms, web-auth | New |
| GHSA-vc7v-qv4w-wrv8 | next 16.3.6 | moderate | — | >=16.4.5 | csrm, lms, web-auth | New |
| GHSA-39m8-27wv-hr27 | nodemailer 9.1.1 | moderate | — | >=10.0.10 | backend, csrm, lms, web-auth | New |
| GHSA-4ffr-jq9g-5ffx | nodemailer 9.1.1 | moderate | — | >=10.0.13 | backend, csrm, lms, web-auth | New |
| GHSA-4g23-2xm8-66gc | nodemailer 9.1.1 | moderate | — | >=10.0.10 | backend, csrm, lms, web-auth | New |
| GHSA-6vj9-mwq6-2f5v | nodemailer 9.1.1 | moderate | — | >=10.0.2 | backend, csrm, lms, web-auth | New |
| GHSA-85x2-q946-cp5h | nodemailer 9.1.1 | moderate | — | >=10.1.4 | backend, csrm, lms, web-auth | New |
| GHSA-8c8m-p3m8-cjg8 | nodemailer 9.1.1 | moderate | — | >=10.1.4 | backend, csrm, lms, web-auth | New |
| GHSA-8vvx-rff5-p5rq | nodemailer 9.1.1 | moderate | — | >=10.0.2 | backend, csrm, lms, web-auth | New |
| GHSA-g57g-f23g-4646 | nodemailer 9.1.1 | moderate | — | >=10.0.9 | backend, csrm, lms, web-auth | New |
| GHSA-g73g-hqqh-jr95 | nodemailer 9.1.1 | moderate | — | >=10.0.13 | backend, csrm, lms, web-auth | New |
| GHSA-m943-m63m-w62w | nodemailer 9.1.1 | moderate | — | >=10.1.4 | backend, csrm, lms, web-auth | New |
| GHSA-rj75-hqrm-r3gf | postcss-selector-parser 7.1.5 | moderate | — | >=7.1.6 | backend | New |
| GHSA-4mjr-xmp4-gh2g | qs 6.15.3 | moderate | — | >=6.16.0 | backend | Previously accepted |
| GHSA-6pq8-jhm2-2vcw | qs 6.15.3 | moderate | — | >=6.16.1 | backend | New |
| GHSA-x5fp-wj9c-mxmx | qs 6.15.3 | moderate | — | >=6.15.4 | backend | Previously accepted |
| GHSA-337j-9hxr-rhxg | react-router 6.30.6 | moderate | — | >=7.18.0 | backend | Previously accepted |
| GHSA-7m2v-44vx-v55w | react-router 6.30.6 | moderate | — | >=7.18.3 | backend | New |
| GHSA-wrjc-x8rr-h8h6 | react-router 6.30.6 | moderate | — | >=7.18.0 | backend | Previously accepted |
| GHSA-rfgr-cjwv-66j6 | semver 5.7.2, 6.3.1, 7.5.4, 7.7.4, 7.8.5 | moderate | — | >=5.7.3; >=6.3.2; >=7.8.6 | backend | New |
| GHSA-528h-pc64-c93x | stream-json 1.9.1 | moderate | — | >=3.5.0 | backend | Previously accepted |
| GHSA-hqr4-qq8f-hg3x | stream-json 1.9.1 | moderate | — | >=3.6.0 | backend | New |
| GHSA-mjw6-4jj6-33hc | stream-json 1.9.1 | moderate | — | >=3.6.0 | backend | New |
| GHSA-p96f-8xj2-g85p | tar 7.5.22 | moderate | — | >=8.0.0 | backend | New |
| GHSA-6jpm-p5cq-9q44 | terser 5.51.0 | moderate | — | >=5.51.3 | backend, csrm, lms, math-markdown, strapi-client, web-auth | New |
| GHSA-3wwx-pv8p-q78v | undici 6.27.0 | moderate | — | >=6.28.1 | backend | New |
| GHSA-4qv8-2p9j-2685 | undici 6.27.0 | moderate | — | >=6.29.1 | backend | New |
| GHSA-8xcm-r25x-g524 | undici 6.27.0 | moderate | — | >=6.28.0 | backend | Previously accepted |
| GHSA-9fm3-97px-rjf6 | undici 6.27.0 | moderate | — | >=6.29.1 | backend | New |
| GHSA-m8rv-5g2x-5cg5 | undici 6.27.0 | moderate | — | >=6.28.0 | backend | Previously accepted |
| GHSA-v3r7-h72x-cjcm | undici 6.27.0 | moderate | — | >=6.28.0 | backend | Previously accepted |
| GHSA-4w7w-66w2-5vf9 | vite 5.4.21 | moderate | — | >=6.4.2 | backend | Previously accepted |
| GHSA-698v-4r3x-3vcv | vite 5.4.21, 7.3.6 | moderate | — | >=6.4.4; >=7.3.7 | backend, csrm, lms, math-markdown, strapi-client, web-auth | New |
| GHSA-fx2h-pf6j-xcff | vite 5.4.21 | moderate | — | >=6.4.3 | backend | Previously accepted |
| GHSA-r825-w8mm-5pxw | vite 5.4.21, 7.3.6 | moderate | — | >=6.4.4; >=7.3.7 | backend, csrm, lms, math-markdown, strapi-client, web-auth | New |
| GHSA-rq7h-c2jc-7f22 | vite 5.4.21, 7.3.6 | moderate | — | >=6.4.4; >=7.3.7 | backend, csrm, lms, math-markdown, strapi-client, web-auth | New |
| GHSA-v6wh-96g9-6wx3 | vite 5.4.21 | moderate | — | >=6.4.3 | backend | Previously accepted |
| GHSA-6688-9rhm-gjv2 | dompurify 3.4.11 | low | — | >=3.4.16 | backend | New |
| GHSA-c2j3-45gr-mqc4 | dompurify 3.4.11 | low | — | >=3.4.12 | backend | Previously accepted |
| GHSA-c6gr-qvv4-5v3f | dompurify 3.4.11 | low | — | >=3.4.17 | backend | New |
| GHSA-cg2g-xh64-v4q7 | dompurify 3.4.11 | low | — | >=3.4.17 | backend | New |
| GHSA-mrv2-3pqr-j5jr | dompurify 3.4.11 | low | — | >=3.4.17 | backend | New |
| GHSA-333x-w4r6-6crp | fast-uri 3.1.6 | low | — | >=3.1.9 | backend | New |
| GHSA-xhq7-xmqj-769h | fast-uri 3.1.6 | low | — | >=3.1.9 | backend | New |
| GHSA-474x-hrwr-fgx4 | fast-xml-parser 4.5.7 | low | — | >=5.12.0 | backend | New |
| GHSA-3gg2-335m-rxc6 | hono 4.13.5 | low | — | >=4.13.16 | backend | New |
| GHSA-vfgh-jcmw-g37q | markdown-it 14.2.0 | low | — | >=14.3.3 | backend | New |
| GHSA-39w2-rjm5-chcv | next 16.3.6 | low | — | >=16.3.8 | csrm, lms, web-auth | New |
| GHSA-r53p-7pc4-xj5r | undici 6.27.0 | low | — | >=6.28.1 | backend | New |
| GHSA-9jrq-w75r-8gcw | vite 5.4.21, 7.3.6 | low | — | >=6.4.4; >=7.3.7 | backend, csrm, lms, math-markdown, strapi-client, web-auth | New |
