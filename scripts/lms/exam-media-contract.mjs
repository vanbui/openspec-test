// Closed non-Admin addition approved independently of the 49 Admin rows.
export const EXAM_MEDIA_RECORD = 'docs/contract-gaps/lms-phase-21-exam-images.md';
export const EXAM_MEDIA_PATH = '/v1/lms/exam/files/{fileId}';
export const EXAM_MEDIA_ID = 'lms/get-exam-file';
export const EXAM_MEDIA_SPEC = {
  "get": {
    "operationId": "lms/get-exam-file",
    "tags": [
      "lms"
    ],
    "servers": [
      {
        "url": "/api"
      }
    ],
    "security": [],
    "parameters": [
      {
        "name": "fileId",
        "in": "path",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      },
      {
        "name": "x-lms-exam-token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string"
        }
      }
    ],
    "x-lms-row": "get-exam-file",
    "x-lms-scope": {
      "resource": "exam",
      "kind": "action",
      "binding": "token-assignment-student-test"
    },
    "x-lms-projection": "Private image bytes owned by the token-bound test; no storage keys or public URLs",
    "responses": {
      "200": {
        "description": "Private image owned by the bound test",
        "headers": {
          "Cache-Control": {
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "X-Content-Type-Options": {
            "schema": {
              "type": "string",
              "const": "nosniff"
            }
          }
        },
        "content": {
          "image/png": {
            "schema": {
              "type": "string",
              "format": "binary"
            }
          },
          "image/jpeg": {
            "schema": {
              "type": "string",
              "format": "binary"
            }
          },
          "image/gif": {
            "schema": {
              "type": "string",
              "format": "binary"
            }
          },
          "image/webp": {
            "schema": {
              "type": "string",
              "format": "binary"
            }
          }
        }
      },
      "400": {
        "description": "Request refused",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/LmsError"
            }
          }
        }
      },
      "404": {
        "description": "Request refused",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/LmsError"
            }
          }
        }
      },
      "429": {
        "description": "Request refused",
        "headers": {
          "Retry-After": {
            "schema": {
              "type": "integer",
              "minimum": 0
            }
          }
        },
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/LmsError"
            }
          }
        }
      },
      "503": {
        "description": "Request refused",
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/LmsError"
            }
          }
        }
      }
    }
  }
};
export const EXAM_MEDIA_INPUT = { parameters: { fileId: { type: 'string', pattern: '^[a-z0-9]{24}$' } },
  query: { type: 'object', additionalProperties: false, properties: {} }, request: null };
export const EXAM_MEDIA_ROUTE = 'apps/backend/src/api/lms-online-test-attempt/routes/exam.ts';
export const EXAM_MEDIA_MATCHER = String.raw`export function examFilePath(path: unknown): boolean {
  const match = /^\/api\/v1\/lms\/exam\/files\/([^/]+)\/?$/i.exec(String(path ?? ""));
  return !!match && /^[a-z0-9]{24}$/.test(match[1]);
}`;
export function mediaActive(s) { return !!s.spec.paths[EXAM_MEDIA_PATH] || !!s.inputs[EXAM_MEDIA_ID]; }
export function withoutExamMedia(snapshot) {
  const s = structuredClone(snapshot);
  delete s.spec.paths[EXAM_MEDIA_PATH]; delete s.inputs[EXAM_MEDIA_ID];
  s.routes[EXAM_MEDIA_ROUTE] = (s.routes[EXAM_MEDIA_ROUTE] ?? []).filter(r => !(r.method === 'GET' && r.path === '/v1/lms/exam/files/:fileId'));
  s.inventory.lms.served = s.inventory.lms.served.filter(r => r.specOperationId !== EXAM_MEDIA_ID && r.catalogueUrl !== 'GET:/api' + EXAM_MEDIA_PATH);
  s.inventory.lms.specOnly = (s.inventory.lms.specOnly ?? []).filter(r => r.operationId !== EXAM_MEDIA_ID);
  return s;
}
export function checkExamMedia(s, { same, need, installedConfig, inventoryRequired }) {
  need(/^\*\*Status:\*\* Approved as written by the operator \(vanbui\) on 2026-12-10\./m.test(s.examMediaApproval ?? '')
    && /^2026-12-10 \(operator vanbui\): approved as written\./m.test(s.examMediaApproval ?? ''), 'Exam media approval required');
  need(same(s.spec.paths[EXAM_MEDIA_PATH], EXAM_MEDIA_SPEC), 'Exam media path item drift');
  need(same(s.inputs[EXAM_MEDIA_ID], EXAM_MEDIA_INPUT), 'Exam media input drift');
  need(s.examTokenPolicy?.includes(EXAM_MEDIA_MATCHER), 'Exam media exact path matcher drift');
  need(!s.catalogue.functionApis.some(a => a.url === 'GET:/api' + EXAM_MEDIA_PATH || a.id.includes('exam-file'))
    && !s.registry.includes('GET:/api' + EXAM_MEDIA_PATH), 'Exam media FunctionAPI forbidden');
  const rows = Object.entries(s.routes).flatMap(([file, rows]) => rows.filter(r => r.path === '/v1/lms/exam/files/:fileId').map(r => ({ file, ...r })));
  need(rows.length === 1 && rows[0].file === EXAM_MEDIA_ROUTE && rows[0].method === 'GET' && rows[0].handler === 'exam.file', 'Exam media route drift');
  need(same(installedConfig(rows[0].config), { auth: false, policies: [
    { name: 'global::idambox-app-enabled', config: { application: 'lms' } }, 'global::lms-exam-token',
  ] }), 'Exam media admission drift');
  if (inventoryRequired) {
    const rows = s.inventory.lms.served.filter(r => r.specOperationId === EXAM_MEDIA_ID || r.catalogueUrl === 'GET:/api' + EXAM_MEDIA_PATH);
    need(rows.length === 1 && rows[0].specOperationId === EXAM_MEDIA_ID && rows[0].catalogueUrl === 'GET:/api' + EXAM_MEDIA_PATH
      && (rows[0].functionApiIds ?? []).length === 0, 'Exam media served inventory drift');
  }
}

export const EXAM_MEDIA_ROW = { row: 'get-exam-file', method: 'GET', path: '/api' + EXAM_MEDIA_PATH, specPath: EXAM_MEDIA_PATH,
  operationId: EXAM_MEDIA_ID, handler: 'exam.file', role: ['public'], functionAPI: null,
  parameters: EXAM_MEDIA_INPUT.parameters, query: EXAM_MEDIA_INPUT.query, request: null,
  scope: EXAM_MEDIA_SPEC.get['x-lms-scope'], projection: EXAM_MEDIA_SPEC.get['x-lms-projection'],
  routeFiles: [EXAM_MEDIA_ROUTE], controllerFile: 'apps/backend/src/api/lms-online-test-attempt/controllers/exam.ts', ownerPlan: '21-15',
};
