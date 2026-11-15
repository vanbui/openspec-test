# Phase 5 gate evidence

Recorded 2026-11-11 by the orchestrator (05-07 Task 3). There is one entry per plan. Each comes from that plan's own summary (bound by digest), or, for 05-07, from the repository-contained gate logs under `apps/lms/.tmp/gate/` (git-ignored, bound by digest). Check it with `node scripts/lms/verify-phase5-evidence.mjs`.

**Phase 5 gate evidence is complete.** The three blockers that Task 3 reported are closed or accepted by the operator rulings of 2026-11-11 (05-07 Task 4), and each ruling is recorded per command on its plan's gate: attributed, dated and bound to that command's record (amendment 12). The validator confirms the gates; it does not approve the phase.

**Rerun 2026-11-12 (05-07 Task 6, amendments 15 and 16):** the 05-07 gate entry was re-recorded from a rerun of the whole gate on this macOS host, because the Windows logs are not here. The earlier plans' entries are unchanged. The batch digest, the approved digests and the progress binding now match the approved batch: 26 observations and integrations 1 (PR #31), 2 (`56080b2f`) and 3 (`28f1a124`).

```json
{
  "phase": "05-apps-lms-shell",
  "batchDigest": "cb39f10199c1b4aa00e936dc9000460755a5edbfd1314e829fc392f25f5901b2",
  "approved": {
    "records": {
      "docs/contract-gaps/lms-shell-membership.md": "2d4079bc2040b00130025cadbb72327aec854d2f934bca5694eed49952fc479a",
      "docs/contract-gaps/lms-shell-edbright-contrast.md": "db4a2f944161ee0b4887534bb4d7e7a0e9c9ab3fb21df8eabb65858ff8ff75dc"
    },
    "controlDigests": {
      "scripts/lms/verify-phase5-contract-batch.mjs": "bb0e18022d37b1b8869ce6ce5d309073dc9c8f818635e112bb529a57f3547c65",
      "scripts/lms/verify-phase5-contract-batch.test.mjs": "22265849e64d16e63fab7838b753f80c53dc2319e772e31cf30273271b44612c"
    },
    "planDigests": {
      "05-01": "67b2b3331f7607aa557fece1121e6a96f59fcbdd4609662f562910026d8d53a0",
      "05-02": "7a7fcd8ef3d860132c100a4da5da963e38ed37e787965e8305c3f05e59321846",
      "05-03": "69b7ed183300271d8360dae9aae0ef516586de8cc25eee312e3dc107a05284c1",
      "05-04": "25db5fccae9f214225abd782339d9c43c07ac39a9ca80dd659abe9ab3605e44f",
      "05-05": "965a19f93f1efc0fc8ad2a9f9cd328c3d90ddd8e6a9e379025ccb0af8a3b3163",
      "05-06": "6d0f02ce592a94d1d7093ad6285375d4cc33bb804146ee015a90d1e39f49fcb4",
      "05-07": "ad9f1c995ea188b5a5bfdff7abaded5a53d60e9f06f2b68550f8b230b68ab1bf"
    }
  },
  "progress": {
    "observations": 26,
    "integrations": 4,
    "sha256": "0c449aee8926bfbc21d4e588a35894833e88869382c024560a490125eaf526ca"
  },
  "plans": {
    "05-01": {
      "runBy": "orchestrator",
      "revision": "5c336ec424d3e9b2c0ad891007b785148b87634d",
      "tree": "02e954ac45da49767c59bda13c6b11fa61c57c7d",
      "host": {
        "os": "macOS (i7-8750H, 16 GiB)",
        "node": "v24.20.0",
        "pnpm": "11.24.0",
        "unitWorkers": 6
      },
      "summary": ".planning/workstreams/lms/phases/05-apps-lms-shell/05-01-SUMMARY.md",
      "summarySha256": "7ab92ded3005c63dd249c95b92c50cedb8cff82ddfa5cc9c260f8d82c69fd19a",
      "revisionNote": "The backend suite started at 400d808d (same backend, CSRM and specification bytes).",
      "commands": [
        {
          "id": "backend",
          "command": "pnpm --dir apps/backend test",
          "outcome": "fail",
          "result": "FAIL on time only: 5,091 tests, 1 fail (iam-write-discipline 60-second inventory budget exceeded; no finding). The backend run started at 400d808d with the same backend bytes. Open operator item; no closure ruling recorded.",
          "closedBy": "05-07"
        },
        {
          "id": "csrm-typecheck",
          "command": "pnpm --dir apps/csrm typecheck",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "csrm-unit",
          "command": "pnpm --dir apps/csrm test --maxWorkers=6",
          "outcome": "pass",
          "result": "PASS: 7,454 tests"
        },
        {
          "id": "csrm-e2e",
          "command": "pnpm --dir apps/csrm test:e2e",
          "outcome": "allowed-fail",
          "result": "285 passed, 10 failed: the nine allow-listed plus the response-stage editing-pause timing flake",
          "allowList": "CSRM decision-9 allow-list (17.1-04 summary): exactly nine named failures until 17.1-18",
          "rerun": {
            "command": "-g \"editing pause\" --project=desktop",
            "outcome": "pass",
            "result": "1 passed alone"
          }
        },
        {
          "id": "csrm-api",
          "command": "pnpm --dir apps/csrm api:check",
          "outcome": "pass",
          "result": "PASS (no diff)"
        }
      ],
      "rulings": {
        "backend": {
          "operator": "vanbui",
          "date": "2026-11-11",
          "reason": "Operator ruling 2026-11-11 (STATE): the passing backend run of the full standing gate after 05-07 closes the 05-01 timing-only failure.",
          "commandSha256": "7ad8b48b4226cecc5787a7af7eb10892cc205c9de76f35b7f604b87f2163be22"
        }
      }
    },
    "05-02": {
      "runBy": "orchestrator",
      "revision": "ef22b2ccda8b5e449bc14105b6bb84f6a74d17b6",
      "tree": "f3acafc438f24576acd3604396a83f56c2fde04a",
      "host": {
        "os": "macOS (i7-8750H, 16 GiB)",
        "node": "v24.20.0",
        "pnpm": "11.24.0",
        "unitWorkers": 6
      },
      "summary": ".planning/workstreams/lms/phases/05-apps-lms-shell/05-02-SUMMARY.md",
      "summarySha256": "31099a8d8c90afc96232806f41007cdaed1bd4025a042d559552f7c662a7e0f8",
      "revisionNote": "The gate ran on the reviewed working tree that ef22b2cc committed.",
      "commands": [
        {
          "id": "backend",
          "command": "`pnpm --dir apps/backend test`",
          "outcome": "pass",
          "result": "PASS: 5,091 tests, 0 fail"
        },
        {
          "id": "csrm-typecheck",
          "command": "CSRM `typecheck`, `test`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "csrm-unit",
          "command": "CSRM `typecheck`, `test`, `api:check`",
          "outcome": "pass",
          "result": "PASS: 7,454/7,454"
        },
        {
          "id": "csrm-e2e",
          "command": "CSRM `test:e2e`",
          "outcome": "allowed-fail",
          "result": "286 passed, 9 failed: exactly the allow-list",
          "allowList": "CSRM decision-9 allow-list (17.1-04 summary): exactly nine named failures until 17.1-18"
        },
        {
          "id": "csrm-api",
          "command": "CSRM `typecheck`, `test`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-typecheck",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `test --maxWorkers=6`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-lint",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `test --maxWorkers=6`, `api:check`",
          "outcome": "pass",
          "result": "PASS: 0 style violations"
        },
        {
          "id": "lms-unit",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `test --maxWorkers=6`, `api:check`",
          "outcome": "pass",
          "result": "PASS: 11/11"
        },
        {
          "id": "lms-api",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `test --maxWorkers=6`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-build",
          "command": "`pnpm --dir apps/lms build`, EdBright and BProton (`LMS_NEXT_DIST_DIR=.tmp/build-bproton`)",
          "outcome": "pass",
          "result": "PASS, both themes"
        },
        {
          "id": "lms-e2e",
          "command": "`pnpm --dir apps/lms test:e2e`, both themes",
          "outcome": "pass",
          "result": "PASS: 2/2 per theme"
        }
      ]
    },
    "05-03": {
      "runBy": "orchestrator",
      "revision": "042a9e249b0abdc9ee35caf209f3d1559151386c",
      "tree": "e7ab19a88838c67a87e7e895d106a6e71fd90fdb",
      "host": {
        "os": "macOS (i7-8750H, 16 GiB)",
        "node": "v24.20.0",
        "pnpm": "11.24.0",
        "unitWorkers": 6
      },
      "summary": ".planning/workstreams/lms/phases/05-apps-lms-shell/05-03-SUMMARY.md",
      "summarySha256": "23dda1180225343968cc6a75eed69b5819c851b6a22d94729d7af2306d06e943",
      "revisionNote": "The gate ran on the Task 3 working tree that 042a9e24 committed.",
      "commands": [
        {
          "id": "backend",
          "command": "Backend test",
          "outcome": "pass",
          "result": "PASS: 5091 tests, 0 failed"
        },
        {
          "id": "csrm-typecheck",
          "command": "CSRM `typecheck`, `test`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "csrm-unit",
          "command": "CSRM `typecheck`, `test`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "csrm-e2e",
          "command": "CSRM `test:e2e`",
          "outcome": "allowed-fail",
          "result": "286 passed, 9 failed: exactly the allow-list",
          "allowList": "CSRM decision-9 allow-list (17.1-04 summary): exactly nine named failures until 17.1-18"
        },
        {
          "id": "csrm-api",
          "command": "CSRM `typecheck`, `test`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-typecheck",
          "command": "`apps/lms` typecheck, lint, `test --maxWorkers=6`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-lint",
          "command": "`apps/lms` typecheck, lint, `test --maxWorkers=6`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-unit",
          "command": "`apps/lms` typecheck, lint, `test --maxWorkers=6`, `api:check`",
          "outcome": "pass",
          "result": "PASS: 30/30"
        },
        {
          "id": "lms-api",
          "command": "`apps/lms` typecheck, lint, `test --maxWorkers=6`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-build",
          "command": "`pnpm --dir apps/lms build` (Turbopack), EdBright and BProton",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-e2e",
          "command": "`test:e2e`, default mode, both themes",
          "outcome": "pass",
          "result": "PASS: 2/2 per theme; OIDC 10/10 and development 4/4 per theme"
        }
      ]
    },
    "05-04": {
      "runBy": "orchestrator",
      "revision": "f1c0240d66f1f90a8d2b910564a4349e9bd4486c",
      "tree": "7ed7b58c43357997f0aa2924472cb94332b45aba",
      "host": {
        "os": "macOS (i7-8750H, 16 GiB)",
        "node": "v24.20.0",
        "pnpm": "11.24.0",
        "unitWorkers": 6
      },
      "summary": ".planning/workstreams/lms/phases/05-apps-lms-shell/05-04-SUMMARY.md",
      "summarySha256": "64f3a5b9b96b8932385851fb726c8fcb4221ad9cacdd7da5bc7dfd646839f187",
      "commands": [
        {
          "id": "backend",
          "command": "pnpm --dir apps/backend test",
          "outcome": "pass",
          "result": "PASS: 5103 tests, 0 failures"
        },
        {
          "id": "csrm-typecheck",
          "command": "pnpm --dir apps/csrm typecheck",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "csrm-unit",
          "command": "pnpm --dir apps/csrm test",
          "outcome": "pass",
          "result": "PASS: 7454/7454"
        },
        {
          "id": "csrm-e2e",
          "command": "pnpm --dir apps/csrm test:e2e",
          "outcome": "allowed-fail",
          "result": "285 passed, 10 failed: the nine allow-listed plus the response-stage editing-pause timing flake",
          "allowList": "CSRM decision-9 allow-list (17.1-04 summary): exactly nine named failures until 17.1-18",
          "rerun": {
            "command": "Rerun alone twice with `--repeat-each=2`",
            "outcome": "pass",
            "result": "2/2 passed"
          }
        },
        {
          "id": "csrm-api",
          "command": "pnpm --dir apps/csrm api:check",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "csrm-performance",
          "command": "pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts",
          "outcome": "pass",
          "result": "PASS: 12/12"
        },
        {
          "id": "lms-typecheck",
          "command": "pnpm --dir apps/lms typecheck",
          "outcome": "pass",
          "result": "PASS (recorded before the gate)"
        },
        {
          "id": "lms-lint",
          "command": "pnpm --dir apps/lms lint",
          "outcome": "pass",
          "result": "PASS (recorded before the gate)"
        },
        {
          "id": "lms-unit",
          "command": "pnpm --dir apps/lms exec vitest run src/features/access/membership-service.test.ts",
          "outcome": "blocked",
          "result": "Not run in full at the 05-04 gate: only the membership-service file (22/22)",
          "closedBy": "05-05"
        },
        {
          "id": "lms-api",
          "command": "pnpm --dir apps/lms api:check",
          "outcome": "pass",
          "result": "PASS (recorded before the gate)"
        },
        {
          "id": "lms-build",
          "command": "Standing gate (D-21) at `f1c0240d`",
          "outcome": "blocked",
          "result": "Not run at the 05-04 gate",
          "closedBy": "05-05"
        },
        {
          "id": "lms-e2e",
          "command": "Standing gate (D-21) at `f1c0240d`",
          "outcome": "blocked",
          "result": "Not run at the 05-04 gate",
          "closedBy": "05-05"
        }
      ],
      "rulings": {
        "lms-unit": {
          "operator": "vanbui",
          "date": "2026-11-11",
          "reason": "Operator ruling 2026-11-11 (STATE): the passing full LMS unit, build and E2E runs at the 05-05 gate cover the runs the 05-04 gate did not record.",
          "commandSha256": "086c5107dd3750b8d75f0090a0ad6510290b3a719d2424b0c3743f43c9c3aa9c"
        },
        "lms-build": {
          "operator": "vanbui",
          "date": "2026-11-11",
          "reason": "Operator ruling 2026-11-11 (STATE): the passing full LMS unit, build and E2E runs at the 05-05 gate cover the runs the 05-04 gate did not record.",
          "commandSha256": "26a2571a77d7a0f2a51dc3fe446783c493a4981d6a5d198eab6e157d452e8161"
        },
        "lms-e2e": {
          "operator": "vanbui",
          "date": "2026-11-11",
          "reason": "Operator ruling 2026-11-11 (STATE): the passing full LMS unit, build and E2E runs at the 05-05 gate cover the runs the 05-04 gate did not record.",
          "commandSha256": "4ac1a91fc9bee7376d861f0eb8926eac03eb1472723f8ab328da38e94a2a3bea"
        }
      }
    },
    "05-05": {
      "runBy": "orchestrator",
      "revision": "1683dff4bd5d9768fb619e965a095460b8e4e3ab",
      "tree": "3efff029d66f5b420d3804fe51bdcc73baa76c0c",
      "host": {
        "os": "macOS (i7-8750H, 16 GiB)",
        "node": "v24.20.0",
        "pnpm": "11.24.0",
        "unitWorkers": 6
      },
      "summary": ".planning/workstreams/lms/phases/05-apps-lms-shell/05-05-SUMMARY.md",
      "summarySha256": "63c6c8a57b6537e03f5bd36ddf3b3f28119ea2f014ce265f659713f3246b934f",
      "commands": [
        {
          "id": "backend",
          "command": "pnpm --dir apps/backend test",
          "outcome": "pass",
          "result": "PASS: 5103 tests, 0 failures"
        },
        {
          "id": "csrm-typecheck",
          "command": "pnpm --dir apps/csrm typecheck",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "csrm-unit",
          "command": "pnpm --dir apps/csrm test",
          "outcome": "pass",
          "result": "PASS: 7454/7454"
        },
        {
          "id": "csrm-e2e",
          "command": "pnpm --dir apps/csrm test:e2e",
          "outcome": "allowed-fail",
          "result": "286 passed, 9 failed: exactly the allow-list",
          "allowList": "CSRM decision-9 allow-list (17.1-04 summary): exactly nine named failures until 17.1-18"
        },
        {
          "id": "csrm-api",
          "command": "pnpm --dir apps/csrm api:check",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-typecheck",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `api:check`, `build`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-lint",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `api:check`, `build`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-api",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `api:check`, `build`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-build",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `api:check`, `build`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-unit",
          "command": "pnpm --dir apps/lms test --maxWorkers=6",
          "outcome": "pass",
          "result": "PASS: 52/52"
        },
        {
          "id": "lms-e2e",
          "command": "pnpm --dir apps/lms test:e2e",
          "outcome": "pass",
          "result": "PASS: 2 passed, 92 skipped (gated cells)"
        },
        {
          "id": "csrm-visual-double-capture",
          "command": "node scripts/lms/capture-phase5-csrm-visual.mjs --after",
          "outcome": "pass",
          "result": "PASS: 36/36 cells captured twice byte-identically and identical to the frozen before matrix"
        }
      ]
    },
    "05-06": {
      "runBy": "orchestrator",
      "revision": "5f724a514b511ea99d6fb92254f0e9a24e1a76ae",
      "tree": "7a823eebb8caccc3c977a58278092efd07b57968",
      "host": {
        "os": "macOS (i7-8750H, 16 GiB)",
        "node": "v24.20.0",
        "pnpm": "11.24.0",
        "unitWorkers": 6
      },
      "summary": ".planning/workstreams/lms/phases/05-apps-lms-shell/05-06-SUMMARY.md",
      "summarySha256": "dedd1aa1e2a518f8b948286df065ede7bb760cbdfab85d609748d871b8e1753a",
      "commands": [
        {
          "id": "backend",
          "command": "pnpm --dir apps/backend test",
          "outcome": "fail",
          "result": "FAIL on time only: iam-write-discipline 60322 ms against 60 s (no finding)",
          "closedBy": "05-07"
        },
        {
          "id": "csrm-typecheck",
          "command": "pnpm --dir apps/csrm typecheck",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "csrm-unit",
          "command": "pnpm --dir apps/csrm test",
          "outcome": "pass",
          "result": "PASS: 7454/7454"
        },
        {
          "id": "csrm-e2e",
          "command": "pnpm --dir apps/csrm test:e2e",
          "outcome": "allowed-fail",
          "result": "286 passed, 9 failed: exactly the allow-list",
          "allowList": "CSRM decision-9 allow-list (17.1-04 summary): exactly nine named failures until 17.1-18"
        },
        {
          "id": "csrm-api",
          "command": "pnpm --dir apps/csrm api:check",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-typecheck",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-lint",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-api",
          "command": "`pnpm --dir apps/lms typecheck`, `lint`, `api:check`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-unit",
          "command": "pnpm --dir apps/lms test --maxWorkers=6",
          "outcome": "pass",
          "result": "PASS: 193/193"
        },
        {
          "id": "lms-build",
          "command": "`pnpm --dir apps/lms build`; `IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms build`",
          "outcome": "pass",
          "result": "PASS"
        },
        {
          "id": "lms-e2e",
          "command": "pnpm --dir apps/lms test:e2e",
          "outcome": "pass",
          "result": "PASS: 2 passed, 156 skipped (gated cells)"
        }
      ],
      "rulings": {
        "backend": {
          "operator": "vanbui",
          "date": "2026-11-11",
          "reason": "Operator ruling 2026-11-11 (STATE): the full standing gate after 05-07 closes 05-06; its passing backend run replaces this failed one.",
          "commandSha256": "5e49ab2ade17dad527cee204f46ff9a087fc53d6e39236e1a275c23010d3e264"
        }
      }
    },
    "05-07": {
      "runBy": "orchestrator",
      "revision": "fc4de3a6cf123cdf26ce65a1f4ac67e13dd2a640",
      "tree": "da295c1bb295cadf1c50a8ed3eb74e6f8c39d02d",
      "host": {
        "os": "macOS 15.7.9 (this host; amendment 15)",
        "node": "v24.20.0",
        "pnpm": "11.24.0",
        "unitWorkers": 6
      },
      "summary": ".planning/workstreams/lms/phases/05-apps-lms-shell/05-07-SUMMARY.md",
      "summarySha256": "d68db6a778d424790ff8f20207a3d0cd5db4b9431ad6000faa9c6037761f6335",
      "revisionNote": "Rerun of the whole 05-07 gate on this host (amendment 15), 2026-11-12, every command at fc4de3a6 except the reruns: the backend suite at 22b03119 after fix commit 28f1a124 (integration 3), and the two CSRM and theme-build reruns after it.",
      "workingTree": {
        "log": "apps/lms/.tmp/gate/status-after.txt",
        "logSha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
      },
      "commands": [
        {
          "id": "backend",
          "command": "pnpm --dir apps/backend test",
          "log": "apps/lms/.tmp/gate/logs/backend-full-rerun.log",
          "logSha256": "66e05e4635f61f16ccea4652e8ec38fdf71179f8286665f0f2d6875af27df99f",
          "outcome": "pass",
          "result": "PASS, exit 0: full suite rerun at 22b03119 (integration 3). The gate's first run at fc4de3a6 failed one test, the showcase renderer case that PR #31 broke (apps/lms/.tmp/gate/logs/backend.log, sha256 5107c1568e119d64778219059639edcb3532fb83a224f2d680ca5b38e6f00887); 28f1a124 fixed it."
        },
        {
          "id": "csrm-typecheck",
          "command": "pnpm --dir apps/csrm typecheck",
          "log": "apps/lms/.tmp/gate/logs/csrm-typecheck.log",
          "logSha256": "99d7c2179cdd316467c51f37901025a0753453664d741214ba56fc631fa6c0bc",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "csrm-unit",
          "command": "pnpm --dir apps/csrm test --maxWorkers=6",
          "log": "apps/lms/.tmp/gate/logs/csrm-unit.log",
          "logSha256": "2c88809aaf424da600ebe015e4f1be7a0e7cd236b51acd11a1cf55eb5265bc9e",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "csrm-e2e",
          "command": "pnpm --dir apps/csrm test:e2e",
          "log": "apps/lms/.tmp/gate/logs/csrm-e2e.log",
          "logSha256": "3637d677b246394160f28e0b0ded9511491cc439ab1e6f512c3dddcdba7cc85f",
          "counts": {
            "passed": 284,
            "failed": 11,
            "skipped": 40,
            "flaky": 0,
            "didNotRun": 2
          },
          "outcome": "allowed-fail",
          "allowList": "CSRM decision-9 allow-list (17.1-04 summary): exactly nine named failures until 17.1-18",
          "result": "284 passed, 11 failed, 40 skipped: the nine allow-listed runs plus two timing flakes (response-stage editing pause; request-attachments COLLAB02_UAT012), each 2/2 alone",
          "reruns": [
            {
              "command": "pnpm --dir apps/csrm exec playwright test e2e/response-stage.spec.ts -g \"the editing pause holds\" --project=desktop --repeat-each=2",
              "outcome": "pass",
              "result": "2/2 passed",
              "log": "apps/lms/.tmp/gate/logs/rerun-csrm-e2e.log",
              "logSha256": "7046e4ca148a8c2c1cc0c868ce65fae80bbb8f9b5323ad478af8cbf75724bd8a"
            },
            {
              "command": "pnpm --dir apps/csrm exec playwright test e2e/request-attachments.spec.ts -g \"COLLAB02_UAT012_SCENARIO\" --project=desktop --repeat-each=2",
              "outcome": "pass",
              "result": "2/2 passed",
              "log": "apps/lms/.tmp/gate/logs/rerun-csrm-e2e-attachments.log",
              "logSha256": "e266fcaa0fdaabf72f97b0d8fb216321f08f2b064d6ea75860f3f1f72a567798"
            }
          ]
        },
        {
          "id": "csrm-api",
          "command": "pnpm --dir apps/csrm api:check",
          "log": "apps/lms/.tmp/gate/logs/csrm-api.log",
          "logSha256": "14ff809f4f5e013ba76f3c2db7f3fad2d252e43c87ca350fcc9d95b80ed4e149",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "csrm-performance",
          "command": "pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts",
          "log": "apps/lms/.tmp/gate/logs/csrm-performance.log",
          "logSha256": "95fe05a1cc191dab57dd282674546a02ac3a07e4fb28f5d548893d39ed7d515b",
          "counts": {
            "passed": 12,
            "failed": 0,
            "skipped": 0,
            "flaky": 0,
            "didNotRun": 0
          },
          "outcome": "pass",
          "result": "PASS, exit 0: 12 passed, 0 skipped"
        },
        {
          "id": "web-auth-typecheck",
          "command": "pnpm --dir packages/web-auth typecheck",
          "log": "apps/lms/.tmp/gate/logs/web-auth-typecheck.log",
          "logSha256": "8366207267355d3e3d5bf3bf6e8c94c5f93f6078c34f08973fa2b38cdda6cc92",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "web-auth-test",
          "command": "pnpm --dir packages/web-auth test",
          "log": "apps/lms/.tmp/gate/logs/web-auth-test.log",
          "logSha256": "b5711062d9de1b90335ba1b45f695dc38aec99c4502015f8b7204543ac0824b7",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "web-auth-lint",
          "command": "pnpm --dir packages/web-auth lint",
          "log": "apps/lms/.tmp/gate/logs/web-auth-lint.log",
          "logSha256": "5d596681de06e668f996bdde627ea561119d8f51ddd7c079c32f896097d33c99",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "strapi-client-typecheck",
          "command": "pnpm --dir packages/strapi-client typecheck",
          "log": "apps/lms/.tmp/gate/logs/strapi-client-typecheck.log",
          "logSha256": "8366207267355d3e3d5bf3bf6e8c94c5f93f6078c34f08973fa2b38cdda6cc92",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "strapi-client-test",
          "command": "pnpm --dir packages/strapi-client test",
          "log": "apps/lms/.tmp/gate/logs/strapi-client-test.log",
          "logSha256": "dd7897ce676d295166d03d080598be67857ce12f6b4e73105b8f1e0231a07502",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "strapi-client-lint",
          "command": "pnpm --dir packages/strapi-client lint",
          "log": "apps/lms/.tmp/gate/logs/strapi-client-lint.log",
          "logSha256": "78cb8d31a5c43c688855318aed8c399265dcb175752d6cf64d71948d36dc510c",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "design-tokens-test",
          "command": "pnpm --dir packages/design-tokens test",
          "log": "apps/lms/.tmp/gate/logs/design-tokens-test.log",
          "logSha256": "0694b786e113986cf9dd18171173cd7bbf310578b21cd3b74c4d810137d2aa81",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "design-tokens-lint",
          "command": "pnpm --dir packages/design-tokens lint",
          "log": "apps/lms/.tmp/gate/logs/design-tokens-lint.log",
          "logSha256": "d21f08a7b8506928bee32e84595d0e8ea7947e10d5a2eab46c72b7a21703a1b3",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "design-tokens-themes",
          "command": "pnpm --dir packages/design-tokens test:themes",
          "log": "apps/lms/.tmp/gate/logs/design-tokens-themes.log",
          "logSha256": "4c93740acb1f12a1ddf6b0a0ef8585c8e882d67fafd7ff951eef357f01b7349f",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "lms-typecheck",
          "command": "pnpm --dir apps/lms typecheck",
          "log": "apps/lms/.tmp/gate/logs/lms-typecheck.log",
          "logSha256": "8366207267355d3e3d5bf3bf6e8c94c5f93f6078c34f08973fa2b38cdda6cc92",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "lms-lint",
          "command": "pnpm --dir apps/lms lint",
          "log": "apps/lms/.tmp/gate/logs/lms-lint.log",
          "logSha256": "bfd860b7cba22321b325d03b90b67b69464e4bf314dfbaa3fd1693b587318a3d",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "lms-unit",
          "command": "pnpm --dir apps/lms test --maxWorkers=6",
          "log": "apps/lms/.tmp/gate/logs/lms-unit.log",
          "logSha256": "05f0df8f490aa168e39d5a6ac9b78aacf7b33de04bc86abdb8f28f3ebe2e093b",
          "outcome": "pass",
          "result": "PASS, exit 0: 198/198"
        },
        {
          "id": "lms-api",
          "command": "pnpm --dir apps/lms api:check",
          "log": "apps/lms/.tmp/gate/logs/lms-api.log",
          "logSha256": "db9706a9b0855d4f89a0b42f7e7f3d23bbe0c1c4eb55ce2d9c958f39bf73dff3",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "lms-build",
          "command": "pnpm --dir apps/lms build",
          "log": "apps/lms/.tmp/gate/logs/lms-build.log",
          "logSha256": "3c06404ad2050f34fc8a68877f34aead42934f1997973fbf590dd1c7a685b61a",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "lms-build-bproton",
          "command": "env IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms build",
          "log": "apps/lms/.tmp/gate/logs/lms-build-bproton.log",
          "logSha256": "8feed4ebf81ef31d5c514fd1770137f0ba084f0d845bca8952f9c7af46307f8f",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "lms-e2e",
          "command": "pnpm --dir apps/lms test:e2e",
          "log": "apps/lms/.tmp/gate/logs/lms-e2e.log",
          "logSha256": "ecf9fd3f1d986383c111c2031dfa110df190c5e608fb7d0707f9eb29d4de3a5e",
          "counts": {
            "passed": 4,
            "failed": 0,
            "skipped": 242,
            "flaky": 0,
            "didNotRun": 0
          },
          "outcome": "pass",
          "result": "PASS, exit 0: 4 passed, 242 skipped"
        },
        {
          "id": "lms-e2e-oidc",
          "command": "env LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test",
          "log": "apps/lms/.tmp/gate/logs/lms-e2e-oidc.log",
          "logSha256": "4f457ffecc40a5bfaedfcf8e270a584e5adf1d72f58bd98ce118b9cdc38eafb2",
          "counts": {
            "passed": 92,
            "failed": 0,
            "skipped": 154,
            "flaky": 0,
            "didNotRun": 0
          },
          "outcome": "pass",
          "result": "PASS, exit 0: 92 passed, 154 skipped"
        },
        {
          "id": "lms-e2e-oidc-bproton",
          "command": "env LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test",
          "log": "apps/lms/.tmp/gate/logs/lms-e2e-oidc-bproton.log",
          "logSha256": "59a3bf5284821d437b1e0f542fd808c43d421b324613204cc3d816e907dd0133",
          "counts": {
            "passed": 92,
            "failed": 0,
            "skipped": 154,
            "flaky": 0,
            "didNotRun": 0
          },
          "outcome": "pass",
          "result": "PASS, exit 0: 92 passed, 154 skipped"
        },
        {
          "id": "lms-e2e-shell",
          "command": "env LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts",
          "log": "apps/lms/.tmp/gate/logs/lms-e2e-shell.log",
          "logSha256": "eb5c299243d964090a8bd74b01f1784f6d0b65870a06c53b72d9f01039a295c7",
          "counts": {
            "passed": 67,
            "failed": 0,
            "skipped": 1,
            "flaky": 0,
            "didNotRun": 0
          },
          "outcome": "pass",
          "result": "PASS, exit 0: 67 passed, 1 skipped"
        },
        {
          "id": "lms-theme-builds",
          "command": "node apps/lms/scripts/verify-theme-builds.mjs",
          "log": "apps/lms/.tmp/gate/logs/lms-theme-builds.log",
          "logSha256": "199c966ecf2928e8d39a24ba62d5fdd3f0f6728e31977a750551e8baee1e423f",
          "outcome": "rerun-pass",
          "result": "Refused at start: a local env file was present in apps/lms (host setup, not code); passed with it moved aside by the operator",
          "rerun": {
            "command": "node apps/lms/scripts/verify-theme-builds.mjs",
            "outcome": "pass",
            "result": "PASS, exit 0",
            "log": "apps/lms/.tmp/gate/logs/rerun-lms-theme-builds.log",
            "logSha256": "d88e516d0665b3f3204fcd1746c413ccdd97add58c0b35abc4c53459286e7d9d"
          }
        },
        {
          "id": "lms-stale-schema",
          "command": "node apps/lms/scripts/check-api-schema.test.mjs",
          "log": "apps/lms/.tmp/gate/logs/lms-stale-schema.log",
          "logSha256": "220cf623cba7f881835db0f42ada46da6969576a1f3dd2814db8ebc87d26568f",
          "outcome": "pass",
          "result": "PASS, exit 0"
        },
        {
          "id": "batch-approved",
          "command": "node scripts/lms/verify-phase5-contract-batch.mjs --approved",
          "log": "apps/lms/.tmp/gate/logs/batch-approved.log",
          "logSha256": "007414779b42c0dbd7b4bc40bf004fe5692fc3a80e70cdeaa4ba15288fe45b2e",
          "outcome": "pass",
          "result": "PASS, exit 0"
        }
      ]
    }
  },
  "blockers": []
}
```
