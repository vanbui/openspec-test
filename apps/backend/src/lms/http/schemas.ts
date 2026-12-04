type Schema = {
  $ref?: string; type?: string | string[]; const?: unknown; enum?: unknown[];
  properties?: Record<string, Schema | undefined>; required?: string[]; additionalProperties?: boolean;
  items?: Schema; anyOf?: Schema[]; oneOf?: Schema[]; pattern?: string; format?: string;
  minimum?: number; maximum?: number; minLength?: number; maxLength?: number;
  maxItems?: number; uniqueItems?: boolean; default?: unknown;
};

const invalid = (path: string): never => {
  throw Object.assign(new Error(`Invalid LMS input: ${path}`), { status: 400, name: "ValidationError", expose: true });
};
const own = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

/** Validates the reviewed schema subset without coercing body values or accepting unknown keys. */
export function validateLmsValue(schema: Schema, value: unknown, path = "input"): unknown {
  if (schema.$ref) {
    const name = schema.$ref.replace("#/components/schemas/", "");
    const definitions: Record<string, Schema> = LMS_SCHEMAS;
    if (!own(definitions, name)) return invalid(path);
    return validateLmsValue(definitions[name], value, path);
  }
  const alternatives = schema.oneOf ?? schema.anyOf;
  if (alternatives) {
    const matches = alternatives.filter(candidate => {
      try { validateLmsValue(candidate, value, path); return true; } catch { return false; }
    });
    if (matches.length === 0 || (schema.oneOf && matches.length !== 1)) return invalid(path);
  }
  if (own(schema, "const") && value !== schema.const) return invalid(path);
  if (schema.enum && !schema.enum.includes(value)) return invalid(path);
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  const matchesType = (type: string) => type === "null" ? value === null
    : type === "object" ? object(value) : type === "array" ? Array.isArray(value)
    : type === "integer" ? typeof value === "number" && Number.isSafeInteger(value)
    : type === "number" ? typeof value === "number" && Number.isFinite(value) : typeof value === type;
  if (types.length && !types.some(matchesType)) return invalid(path);
  if (typeof value === "string") {
    if ((schema.minLength !== undefined && value.length < schema.minLength)
      || (schema.maxLength !== undefined && value.length > schema.maxLength)
      || (schema.pattern && !new RegExp(schema.pattern).test(value))) return invalid(path);
    if (schema.format === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value)
      || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) return invalid(path);
    if (schema.format === "date-time" && (value.length > 64
      || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
      || !Number.isFinite(Date.parse(value)))) return invalid(path);
    if (schema.format === "date-time") validateLmsValue({ type: "string", format: "date" }, value.slice(0, 10), path);
    if (schema.format === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return invalid(path);
  }
  if (typeof value === "number" && ((schema.minimum !== undefined && value < schema.minimum)
    || (schema.maximum !== undefined && value > schema.maximum))) return invalid(path);
  if (Array.isArray(value)) {
    if ((schema.maxItems !== undefined && value.length > schema.maxItems)
      || (schema.uniqueItems && new Set(value.map(item => JSON.stringify(item))).size !== value.length)) return invalid(path);
    return value.map((item, index) => schema.items ? validateLmsValue(schema.items, item, `${path}.${index}`) : item);
  }
  if (object(value)) {
    const properties = schema.properties ?? {};
    for (const key of schema.required ?? []) if (!own(value, key)) return invalid(`${path}.${key}`);
    if (schema.additionalProperties === false && Object.keys(value).some(key => !own(properties, key))) return invalid(path);
    return Object.fromEntries(Object.entries(value).map(([key, item]) =>
      [key, own(properties, key) && properties[key] ? validateLmsValue(properties[key], item, `${path}.${key}`) : item]));
  }
  return value;
}

type InputContract = { parameters: Record<string, Schema>; query: Schema; request: { name: string; schema: Schema } | null };

/** Call before admission-dependent work; returned query defaults never mutate caller input. */
export function validateLmsInput(operationId: string, input: { params?: unknown; query?: unknown; body?: unknown; querystring?: string }) {
  const contracts: Record<string, InputContract> = LMS_INPUTS;
  if (!own(contracts, operationId)) return invalid("operation");
  const contract = contracts[operationId];
  const params = validateLmsValue({ type: "object", additionalProperties: false,
    properties: contract.parameters, required: Object.keys(contract.parameters) }, input.params ?? {});
  if (!object(input.query ?? {})) return invalid("query");
  const query = { ...(input.query as Record<string, unknown> ?? {}) };
  if (input.querystring !== undefined) {
    const raw = new URLSearchParams(input.querystring);
    const keys = [...raw.keys()];
    if (new Set(keys).size !== keys.length || keys.some(key => !own(contract.query.properties ?? {}, key))
      || keys.length !== Object.keys(query).length || keys.some(key => query[key] !== raw.get(key))) return invalid("query");
  }
  for (const [key, definition] of Object.entries(contract.query.properties ?? {})) {
    if (!definition) continue;
    if (!own(query, key) && own(definition, "default")) query[key] = definition.default;
    if (definition.type === "integer" && typeof query[key] === "string" && /^[1-9]\d*$/.test(query[key])) query[key] = Number(query[key]);
  }
  validateLmsValue(contract.query, query, "query");
  if (!contract.request && input.body !== undefined) return invalid("body");
  const body = contract.request ? validateLmsValue(contract.request.schema, input.body, "body") : undefined;
  return { params, query, body };
}

/** Append documentId to each domain ordering before scoped pagination. */
export function lmsStableOrder(order: ReadonlyArray<Record<string, "asc" | "desc">> = []) {
  return [...order.filter(item => !own(item, "documentId")), { documentId: "asc" as const }];
}

/** Approved shared contract definitions; validation is pure and performs no persistence or transport. */
export const LMS_SCHEMAS = {
  "LmsGetOnlineTestResponse": {
  "type": "object",
  "additionalProperties": false,
  "required": [
    "data"
  ],
  "properties": {
    "data": {
      "$ref": "#/components/schemas/LmsOnlineTestSafe"
    }
  }
},
  "LmsMeMembershipResponse": {
  "type": "object",
  "additionalProperties": false,
  "required": [
    "data"
  ],
  "properties": {
    "data": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "hasStudentEnrolment"
      ],
      "properties": {
        "hasStudentEnrolment": {
          "type": "boolean"
        }
      }
    }
  }
},
  "LmsLearnerProfileSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "contactPhone": {
        "type": "string"
      },
      "guardianName": {
        "type": "string"
      },
      "guardianEmail": {
        "type": "string"
      },
      "guardianPhone": {
        "type": "string"
      },
      "gender": {
        "type": "string",
        "enum": [
          "MALE",
          "FEMALE",
          "NON_BINARY",
          "PREFER_NOT_TO_SAY"
        ]
      },
      "dateOfBirth": {
        "type": "string",
        "format": "date"
      },
      "homeAddress": {
        "type": "string"
      },
      "daySchool": {
        "type": "string"
      },
      "daySchoolLevel": {
        "type": "string",
        "enum": [
          "Y1",
          "Y2",
          "Y3",
          "Y4",
          "Y5",
          "Y6",
          "Y7",
          "Y8",
          "Y9",
          "Y10",
          "Y11",
          "Y12"
        ]
      },
      "points": {
        "type": "integer"
      },
      "enrolmentSource": {
        "type": "string",
        "enum": [
          "ENROL",
          "MANUAL"
        ]
      },
      "campus": {
        "$ref": "#/components/schemas/LmsCampusSafe"
      }
    }
  },
  "LmsGetProfileResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "contactPhone": {
            "type": "string"
          },
          "guardianName": {
            "type": "string"
          },
          "guardianEmail": {
            "type": "string"
          },
          "guardianPhone": {
            "type": "string"
          },
          "gender": {
            "type": "string",
            "enum": [
              "MALE",
              "FEMALE",
              "NON_BINARY",
              "PREFER_NOT_TO_SAY"
            ]
          },
          "dateOfBirth": {
            "type": "string",
            "format": "date"
          },
          "homeAddress": {
            "type": "string"
          },
          "daySchool": {
            "type": "string"
          },
          "daySchoolLevel": {
            "type": "string",
            "enum": [
              "Y1",
              "Y2",
              "Y3",
              "Y4",
              "Y5",
              "Y6",
              "Y7",
              "Y8",
              "Y9",
              "Y10",
              "Y11",
              "Y12"
            ]
          },
          "points": {
            "type": "integer"
          },
          "enrolmentSource": {
            "type": "string",
            "enum": [
              "ENROL",
              "MANUAL"
            ]
          },
          "campus": {
            "$ref": "#/components/schemas/LmsCampusSafe"
          }
        }
      }
    }
  },
  "LmsUpdateProfileRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "contactPhone": {
            "type": "string",
            "maxLength": 120
          },
          "guardianName": {
            "type": "string",
            "maxLength": 120
          },
          "guardianEmail": {
            "type": "string",
            "maxLength": 254
          },
          "guardianPhone": {
            "type": "string",
            "maxLength": 120
          },
          "gender": {
            "enum": [
              "MALE",
              "FEMALE",
              "NON_BINARY",
              "PREFER_NOT_TO_SAY"
            ]
          },
          "dateOfBirth": {
            "type": "string",
            "format": "date"
          },
          "homeAddress": {
            "type": "string",
            "maxLength": 1000
          },
          "daySchool": {
            "type": "string",
            "maxLength": 120
          },
          "daySchoolLevel": {
            "enum": [
              "Y1",
              "Y2",
              "Y3",
              "Y4",
              "Y5",
              "Y6",
              "Y7",
              "Y8",
              "Y9",
              "Y10",
              "Y11",
              "Y12"
            ]
          }
        },
        "required": []
      }
    }
  },
  "LmsUpdateProfileResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "contactPhone": {
            "type": "string"
          },
          "guardianName": {
            "type": "string"
          },
          "guardianEmail": {
            "type": "string"
          },
          "guardianPhone": {
            "type": "string"
          },
          "gender": {
            "type": "string",
            "enum": [
              "MALE",
              "FEMALE",
              "NON_BINARY",
              "PREFER_NOT_TO_SAY"
            ]
          },
          "dateOfBirth": {
            "type": "string",
            "format": "date"
          },
          "homeAddress": {
            "type": "string"
          },
          "daySchool": {
            "type": "string"
          },
          "daySchoolLevel": {
            "type": "string",
            "enum": [
              "Y1",
              "Y2",
              "Y3",
              "Y4",
              "Y5",
              "Y6",
              "Y7",
              "Y8",
              "Y9",
              "Y10",
              "Y11",
              "Y12"
            ]
          },
          "points": {
            "type": "integer"
          },
          "enrolmentSource": {
            "type": "string",
            "enum": [
              "ENROL",
              "MANUAL"
            ]
          },
          "campus": {
            "$ref": "#/components/schemas/LmsCampusSafe"
          }
        }
      }
    }
  },
  "LmsClassSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "students": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsPersonSafe"
        }
      },
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "className": {
        "type": "string"
      },
      "description": {
        "type": "string"
      },
      "startDate": {
        "type": "string",
        "format": "date-time"
      },
      "endDate": {
        "type": "string",
        "format": "date-time"
      },
      "classDayTime": {
        "type": "string"
      },
      "zoomLink": {
        "type": "string"
      },
      "coverImage": {
        "$ref": "#/components/schemas/LmsFileSafe"
      },
      "subjectLevel": {
        "$ref": "#/components/schemas/LmsSubjectLevelSafe"
      },
      "academicPeriod": {
        "$ref": "#/components/schemas/LmsAcademicPeriodSafe"
      },
      "modules": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsModuleSafe"
        }
      }
    }
  },
  "LmsListClassesResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "students": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsPersonSafe"
              }
            },
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "className": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "startDate": {
              "type": "string",
              "format": "date-time"
            },
            "endDate": {
              "type": "string",
              "format": "date-time"
            },
            "classDayTime": {
              "type": "string"
            },
            "zoomLink": {
              "type": "string"
            },
            "coverImage": {
              "$ref": "#/components/schemas/LmsFileSafe"
            },
            "subjectLevel": {
              "$ref": "#/components/schemas/LmsSubjectLevelSafe"
            },
            "academicPeriod": {
              "$ref": "#/components/schemas/LmsAcademicPeriodSafe"
            },
            "modules": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsModuleSafe"
              }
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsGetClassResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "students": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsPersonSafe"
            }
          },
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "className": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          },
          "classDayTime": {
            "type": "string"
          },
          "zoomLink": {
            "type": "string"
          },
          "coverImage": {
            "$ref": "#/components/schemas/LmsFileSafe"
          },
          "subjectLevel": {
            "$ref": "#/components/schemas/LmsSubjectLevelSafe"
          },
          "academicPeriod": {
            "$ref": "#/components/schemas/LmsAcademicPeriodSafe"
          },
          "modules": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsModuleSafe"
            }
          }
        }
      }
    }
  },
  "LmsAnnouncementSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "title": {
        "type": "string"
      },
      "body": {
        "type": "string"
      },
      "startDate": {
        "type": "string",
        "format": "date-time"
      },
      "endDate": {
        "type": "string",
        "format": "date-time"
      },
      "targetAudience": {
        "type": "string",
        "enum": [
          "STUDENTS",
          "TUTORS",
          "ALL"
        ]
      },
      "image": {
        "$ref": "#/components/schemas/LmsFileSafe"
      }
    }
  },
  "LmsListAnnouncementsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "body": {
              "type": "string"
            },
            "startDate": {
              "type": "string",
              "format": "date-time"
            },
            "endDate": {
              "type": "string",
              "format": "date-time"
            },
            "targetAudience": {
              "type": "string",
              "enum": [
                "STUDENTS",
                "TUTORS",
                "ALL"
              ]
            },
            "image": {
              "$ref": "#/components/schemas/LmsFileSafe"
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsGetAnnouncementResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "body": {
            "type": "string"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          },
          "targetAudience": {
            "type": "string",
            "enum": [
              "STUDENTS",
              "TUTORS",
              "ALL"
            ]
          },
          "image": {
            "$ref": "#/components/schemas/LmsFileSafe"
          }
        }
      }
    }
  },
  "LmsMaterialSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "title": {
        "type": "string"
      },
      "description": {
        "type": "string"
      },
      "pdf": {
        "$ref": "#/components/schemas/LmsFileSafe"
      }
    }
  },
  "LmsListMaterialsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "pdf": {
              "$ref": "#/components/schemas/LmsFileSafe"
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsGetMaterialResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "pdf": {
            "$ref": "#/components/schemas/LmsFileSafe"
          }
        }
      }
    }
  },
  "LmsWritingHomeworkSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "title": {
        "type": "string"
      },
      "writingType": {
        "type": "string"
      },
      "promptText": {
        "type": "string"
      },
      "startDate": {
        "type": "string",
        "format": "date-time"
      },
      "endDate": {
        "type": "string",
        "format": "date-time"
      },
      "dueDate": {
        "type": "string",
        "format": "date-time"
      },
      "promptImage": {
        "$ref": "#/components/schemas/LmsFileSafe"
      },
      "criteria": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsCriterionSafe"
        }
      },
      "submissions": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
        }
      }
    }
  },
  "LmsListWritingHomeworksResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "writingType": {
              "type": "string"
            },
            "promptText": {
              "type": "string"
            },
            "startDate": {
              "type": "string",
              "format": "date-time"
            },
            "endDate": {
              "type": "string",
              "format": "date-time"
            },
            "dueDate": {
              "type": "string",
              "format": "date-time"
            },
            "promptImage": {
              "$ref": "#/components/schemas/LmsFileSafe"
            },
            "criteria": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsCriterionSafe"
              }
            },
            "submissions": {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
                  },
                  {
                    "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
                  }
                ]
              }
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsGetWritingHomeworkResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "writingType": {
            "type": "string"
          },
          "promptText": {
            "type": "string"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          },
          "dueDate": {
            "type": "string",
            "format": "date-time"
          },
          "promptImage": {
            "$ref": "#/components/schemas/LmsFileSafe"
          },
          "criteria": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsCriterionSafe"
            }
          },
          "submissions": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
                },
                {
                  "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
                }
              ]
            }
          }
        }
      }
    }
  },
  "LmsGetWritingHomeworkFeedResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "writingType": {
              "type": "string"
            },
            "promptText": {
              "type": "string"
            },
            "startDate": {
              "type": "string",
              "format": "date-time"
            },
            "endDate": {
              "type": "string",
              "format": "date-time"
            },
            "dueDate": {
              "type": "string",
              "format": "date-time"
            },
            "promptImage": {
              "$ref": "#/components/schemas/LmsFileSafe"
            },
            "criteria": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsCriterionSafe"
              }
            },
            "submissions": {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
                  },
                  {
                    "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
                  }
                ]
              }
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsCreateWritingSubmissionRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "homeworkId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "submissionText": {
            "type": "string",
            "maxLength": 100000
          }
        },
        "required": [
          "homeworkId"
        ]
      }
    }
  },
  "LmsWritingSubmissionSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "submissionText": {
        "type": "string"
      },
      "submissionStatus": {
        "type": "string",
        "enum": [
          "DRAFT",
          "SUBMITTED"
        ]
      },
      "submittedAt": {
        "type": "string",
        "format": "date-time"
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "writingHomework": {
        "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
      }
    }
  },
  "LmsCreateWritingSubmissionResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "anyOf": [
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
          }
        ]
      }
    }
  },
  "LmsUpdateWritingSubmissionRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "submissionText": {
            "type": "string",
            "maxLength": 100000
          }
        },
        "required": [
          "submissionText"
        ]
      }
    }
  },
  "LmsUpdateWritingSubmissionResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "anyOf": [
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
          }
        ]
      }
    }
  },
  "LmsSubmitWritingSubmissionRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {},
        "required": []
      }
    }
  },
  "LmsSubmitWritingSubmissionResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "anyOf": [
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
          }
        ]
      }
    }
  },
  "LmsListWritingSubmissionsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "anyOf": [
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
            },
            {
              "$ref": "#/components/schemas/LmsWritingSubmissionTutorListRow"
            }
          ]
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsGetWritingSubmissionResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "anyOf": [
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
          }
        ]
      }
    }
  },
  "LmsOnlineTestSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "title": {
        "type": "string"
      },
      "testType": {
        "type": "string",
        "enum": [
          "MODULE",
          "ENTRANCE"
        ]
      },
      "deliveryMode": {
        "type": "string",
        "enum": [
          "ONLINE",
          "OFFLINE"
        ]
      },
      "durationSeconds": {
        "type": "integer"
      },
      "startDate": {
        "type": "string",
        "format": "date-time"
      },
      "endDate": {
        "type": "string",
        "format": "date-time"
      },
      "dueDate": {
        "type": "string",
        "format": "date-time"
      },
      "passages": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
        }
      },
      "questions": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsOnlineTestQuestionSafe"
        }
      }
    }
  },
  "LmsListOnlineTestsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "testType": {
              "type": "string",
              "enum": [
                "MODULE",
                "ENTRANCE"
              ]
            },
            "deliveryMode": {
              "type": "string",
              "enum": [
                "ONLINE",
                "OFFLINE"
              ]
            },
            "durationSeconds": {
              "type": "integer"
            },
            "startDate": {
              "type": "string",
              "format": "date-time"
            },
            "endDate": {
              "type": "string",
              "format": "date-time"
            },
            "dueDate": {
              "type": "string",
              "format": "date-time"
            },
            "passages": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
              }
            },
            "questions": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsOnlineTestQuestionSafe"
              }
            },
            "ownAttempt": {
              "$ref": "#/components/schemas/LmsOwnTestState"
            }
          },
          "required": [
            "ownAttempt"
          ]
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsOwnTestState": {
    "oneOf": [
      {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "state"
        ],
        "properties": {
          "state": {
            "enum": [
              "NOT_STARTED",
              "MISSED"
            ]
          }
        }
      },
      {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "state",
          "attemptId"
        ],
        "properties": {
          "state": {
            "const": "IN_PROGRESS"
          },
          "attemptId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "state",
          "attemptId",
          "score",
          "submittedAt"
        ],
        "properties": {
          "state": {
            "const": "SUBMITTED"
          },
          "attemptId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "score": {
            "type": [
              "number",
              "null"
            ],
            "minimum": 0,
            "maximum": 100
          },
          "submittedAt": {
            "type": [
              "string",
              "null"
            ],
            "format": "date-time"
          }
        }
      }
    ]
  },
  "LmsStartOnlineTestAttemptRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {},
        "required": []
      }
    }
  },
  "LmsOnlineTestAttemptSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "attemptStatus": {
        "type": "string",
        "enum": [
          "IN_PROGRESS",
          "SUBMITTED"
        ]
      },
      "startedAt": {
        "type": "string",
        "format": "date-time"
      },
      "elapsedSeconds": {
        "type": "integer"
      },
      "answers": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsOnlineTestAnswerSafe"
        }
      }
    }
  },
  "LmsStartOnlineTestAttemptResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "attemptStatus": {
            "type": "string",
            "enum": [
              "IN_PROGRESS",
              "SUBMITTED"
            ]
          },
          "startedAt": {
            "type": "string",
            "format": "date-time"
          },
          "elapsedSeconds": {
            "type": "integer"
          },
          "answers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestAnswerSafe"
            }
          }
        }
      }
    }
  },
  "LmsSaveOnlineTestAttemptRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "answers": {
            "type": "array",
            "maxItems": 1000,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "questionId",
                "selectedOptionIndices"
              ],
              "properties": {
                "questionId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "selectedOptionIndices": {
                  "type": "array",
                  "uniqueItems": true,
                  "items": {
                    "type": "integer",
                    "minimum": 0
                  }
                }
              }
            }
          }
        },
        "required": [
          "answers"
        ]
      }
    }
  },
  "LmsSaveOnlineTestAttemptResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "attemptStatus": {
            "type": "string",
            "enum": [
              "IN_PROGRESS",
              "SUBMITTED"
            ]
          },
          "startedAt": {
            "type": "string",
            "format": "date-time"
          },
          "elapsedSeconds": {
            "type": "integer"
          },
          "answers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestAnswerSafe"
            }
          }
        }
      }
    }
  },
  "LmsSubmitOnlineTestAttemptRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "answers": {
            "type": "array",
            "maxItems": 1000,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "questionId",
                "selectedOptionIndices"
              ],
              "properties": {
                "questionId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "selectedOptionIndices": {
                  "type": "array",
                  "uniqueItems": true,
                  "items": {
                    "type": "integer",
                    "minimum": 0
                  }
                }
              }
            }
          },
          "submissionOrigin": {
            "type": "string",
            "enum": [
              "EXPLICIT",
              "TIMER_EXPIRED"
            ],
            "default": "EXPLICIT"
          }
        },
        "required": []
      }
    }
  },
  "LmsSubmitOnlineTestAttemptResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "$ref": "#/components/schemas/LmsOnlineTestAttemptSubmittedSafe"
      }
    }
  },
  "LmsGetOnlineTestResultResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "attemptStatus": {
            "type": "string",
            "enum": [
              "IN_PROGRESS",
              "SUBMITTED"
            ]
          },
          "startedAt": {
            "type": "string",
            "format": "date-time"
          },
          "elapsedSeconds": {
            "type": "integer"
          },
          "answers": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestAnswerSubmittedSafe"
            }
          },
          "score": {
            "type": "number"
          },
          "submittedAt": {
            "type": "string",
            "format": "date-time"
          },
          "analysis": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "questionId": {
                  "type": "string"
                },
                "selectedOptionIndices": {
                  "type": "array",
                  "items": {
                    "type": "integer"
                  }
                },
                "correctOptionIndices": {
                  "type": "array",
                  "items": {
                    "type": "integer"
                  }
                },
                "pointsAwarded": {
                  "type": "number"
                },
                "isCorrect": {
                  "type": "boolean"
                },
                "explanation": {
                  "type": [
                    "string",
                    "null"
                  ]
                },
                "knowledgePoints": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "properties": {
                      "documentId": {
                        "type": "string"
                      },
                      "code": {
                        "type": "string"
                      },
                      "title": {
                        "type": "string"
                      }
                    }
                  }
                }
              }
            }
          },
          "definition": {
            "$ref": "#/components/schemas/LmsOnlineTestResultDefinition"
          },
          "subjectLevel": {
            "$ref": "#/components/schemas/LmsSubjectLevelSafe"
          },
          "submissionOrigin": {
            "type": "string",
            "enum": [
              "EXPLICIT",
              "TIMER_EXPIRED",
              "UNKNOWN"
            ]
          }
        },
        "required": [
          "definition",
          "subjectLevel",
          "submissionOrigin"
        ]
      }
    }
  },
  "LmsOnlineTestResultDefinition": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "title": {
        "type": "string"
      },
      "testType": {
        "type": "string",
        "enum": [
          "MODULE",
          "ENTRANCE"
        ]
      },
      "deliveryMode": {
        "type": "string",
        "enum": [
          "ONLINE",
          "OFFLINE"
        ]
      },
      "durationSeconds": {
        "type": "integer"
      },
      "startDate": {
        "type": "string",
        "format": "date-time"
      },
      "endDate": {
        "type": "string",
        "format": "date-time"
      },
      "dueDate": {
        "type": "string",
        "format": "date-time"
      },
      "passages": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
        }
      },
      "questions": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsOnlineTestQuestionSafe"
        }
      }
    },
    "required": [
      "documentId",
      "title",
      "questions"
    ]
  },
  "LmsQuestionSetSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "name": {
        "type": "string"
      },
      "subjectLevel": {
        "$ref": "#/components/schemas/LmsSubjectLevelSafe"
      },
      "items": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
        }
      }
    }
  },
  "LmsListQuestionSetsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "name": {
              "type": "string"
            },
            "subjectLevel": {
              "$ref": "#/components/schemas/LmsSubjectLevelSafe"
            },
            "items": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
              }
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsGetPracticeResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "name": {
              "type": "string"
            },
            "subjectLevel": {
              "$ref": "#/components/schemas/LmsSubjectLevelSafe"
            },
            "items": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
              }
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsListPracticeTopicsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data",
      "meta"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "knowledgePointId",
            "title",
            "code",
            "subjectLevel",
            "questionCount"
          ],
          "properties": {
            "knowledgePointId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "code": {
              "type": [
                "string",
                "null"
              ]
            },
            "subjectLevel": {
              "$ref": "#/components/schemas/LmsSubjectLevelSafe"
            },
            "questionCount": {
              "type": "integer",
              "minimum": 0
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "pagination"
        ],
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ],
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 1
              },
              "pageSize": {
                "type": "integer",
                "minimum": 1,
                "maximum": 100
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            }
          }
        }
      }
    }
  },
  "LmsCreatePracticeAttemptRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "requestId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128,
            "pattern": "^[A-Za-z0-9_-]+$"
          },
          "questionSetId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "itemId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "questionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "selectedOptionIndices": {
            "type": "array",
            "uniqueItems": true,
            "items": {
              "type": "integer",
              "minimum": 0
            }
          }
        },
        "required": [
          "requestId",
          "questionSetId",
          "itemId",
          "questionId",
          "selectedOptionIndices"
        ]
      }
    }
  },
  "LmsQuestionAttemptSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "isCorrect": {
        "type": "boolean"
      },
      "attemptedAt": {
        "type": "string",
        "format": "date-time"
      },
      "selectedOptionIndices": {
        "type": "array",
        "uniqueItems": true,
        "items": {
          "type": "integer",
          "minimum": 0
        }
      },
      "selectedOptionTexts": {
        "type": "array",
        "items": {
          "type": "string"
        }
      }
    }
  },
  "LmsCreatePracticeAttemptResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "isCorrect": {
            "type": "boolean"
          },
          "attemptedAt": {
            "type": "string",
            "format": "date-time"
          },
          "selectedOptionIndices": {
            "type": "array",
            "uniqueItems": true,
            "items": {
              "type": "integer",
              "minimum": 0
            }
          },
          "selectedOptionTexts": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "explanation": {
            "type": [
              "string",
              "null"
            ]
          }
        }
      }
    }
  },
  "LmsGetMasteryResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "mastery": {
              "type": [
                "number",
                "null"
              ]
            },
            "knowledgePointId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "correct": {
              "type": "integer",
              "minimum": 0
            },
            "total": {
              "type": "integer",
              "minimum": 0
            },
            "knowledgePoint": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "title",
                "code",
                "subject"
              ],
              "properties": {
                "title": {
                  "type": "string"
                },
                "code": {
                  "type": [
                    "string",
                    "null"
                  ]
                },
                "subject": {
                  "type": [
                    "object",
                    "null"
                  ],
                  "additionalProperties": false,
                  "required": [
                    "documentId",
                    "name"
                  ],
                  "properties": {
                    "documentId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "name": {
                      "type": "string"
                    }
                  }
                }
              }
            }
          },
          "required": [
            "knowledgePoint"
          ]
        }
      }
    }
  },
  "LmsGetScoreTrendResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "date": {
              "type": "string"
            },
            "score": {
              "type": [
                "number",
                "null"
              ]
            },
            "totalPoints": {
              "type": [
                "number",
                "null"
              ]
            },
            "test": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "documentId",
                "title"
              ],
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "title": {
                  "type": "string"
                }
              }
            },
            "subjectLevel": {
              "$ref": "#/components/schemas/LmsSubjectLevelSafe"
            }
          },
          "required": [
            "test",
            "subjectLevel"
          ]
        }
      }
    }
  },
  "LmsGetSubjectLevelStatsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "subjectId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "levelId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "count": {
            "type": "integer",
            "minimum": 0
          },
          "meanScore": {
            "type": [
              "number",
              "null"
            ]
          }
        }
      }
    }
  },
  "LmsGetWritingSubmissionCountsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "submitted": {
            "type": "integer",
            "minimum": 0
          },
          "unreleased": {
            "type": "integer",
            "minimum": 0
          },
          "released": {
            "type": "integer",
            "minimum": 0
          },
          "toMark": {
            "type": "integer",
            "minimum": 0
          },
          "readyToPublish": {
            "type": "integer",
            "minimum": 0
          }
        },
        "required": [
          "toMark",
          "readyToPublish"
        ]
      }
    }
  },
  "LmsUpdateWritingMarkingRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "expectedUpdatedAt": {
            "type": "string",
            "format": "date-time"
          },
          "tutorFeedback": {
            "type": "string",
            "maxLength": 100000
          },
          "tutorCorrection": {
            "type": "string",
            "maxLength": 100000
          },
          "tutorRubric": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "criterionId",
                "points"
              ],
              "properties": {
                "criterionId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "points": {
                  "type": "number",
                  "minimum": 0
                }
              }
            }
          },
          "finalScore": {
            "type": "number",
            "minimum": 0
          }
        },
        "required": [
          "expectedUpdatedAt"
        ]
      }
    }
  },
  "LmsUpdateWritingMarkingResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "anyOf": [
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
          }
        ]
      }
    }
  },
  "LmsRequestWritingFeedbackRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "oneOf": [
          {
            "type": "object",
            "additionalProperties": false,
            "properties": {},
            "required": []
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "retryOfJobId"
            ],
            "properties": {
              "retryOfJobId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              }
            }
          }
        ]
      }
    }
  },
  "LmsRequestWritingFeedbackResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "documentId",
          "status",
          "createdAt",
          "completedAt"
        ],
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "status": {
            "type": "string",
            "enum": [
              "pending",
              "processing",
              "completed",
              "cancelled",
              "dead-letter"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "completedAt": {
            "type": [
              "string",
              "null"
            ],
            "format": "date-time"
          }
        }
      }
    }
  },
  "LmsGetLatestWritingFeedbackResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "anyOf": [
          {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "status": {
                "type": "string"
              },
              "createdAt": {
                "type": "string"
              },
              "completedAt": {
                "type": [
                  "string",
                  "null"
                ]
              }
            }
          },
          {
            "type": "null"
          }
        ]
      }
    }
  },
  "LmsResetWritingSubmissionRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "expectedUpdatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "expectedUpdatedAt"
        ]
      }
    }
  },
  "LmsResetWritingSubmissionResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "anyOf": [
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
          }
        ]
      }
    }
  },
  "LmsPublishWritingMarkRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "expectedUpdatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "expectedUpdatedAt"
        ]
      }
    }
  },
  "LmsPublishWritingMarkResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "anyOf": [
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
          }
        ]
      }
    }
  },
  "LmsPreviewOnlineTestResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "$ref": "#/components/schemas/LmsOnlineTestTutorPreviewSafe"
      }
    }
  },
  "LmsGetTestScoreStatsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "count": {
              "type": "integer",
              "minimum": 0
            },
            "meanScore": {
              "type": [
                "number",
                "null"
              ]
            },
            "minScore": {
              "type": [
                "number",
                "null"
              ]
            },
            "maxScore": {
              "type": [
                "number",
                "null"
              ]
            }
          }
        }
      }
    }
  },
  "LmsGetTestKpCohortResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "knowledgePointId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "correct": {
              "type": "integer",
              "minimum": 0
            },
            "total": {
              "type": "integer",
              "minimum": 0
            },
            "mastery": {
              "type": [
                "number",
                "null"
              ]
            },
            "knowledgePoint": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "title",
                "code",
                "subject"
              ],
              "properties": {
                "title": {
                  "type": "string"
                },
                "code": {
                  "type": [
                    "string",
                    "null"
                  ]
                },
                "subject": {
                  "type": [
                    "object",
                    "null"
                  ],
                  "additionalProperties": false,
                  "required": [
                    "documentId",
                    "name"
                  ],
                  "properties": {
                    "documentId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "name": {
                      "type": "string"
                    }
                  }
                }
              }
            }
          },
          "required": [
            "knowledgePoint"
          ]
        }
      }
    }
  },
  "LmsModuleSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "title": {
        "type": "string"
      },
      "description": {
        "type": "string"
      },
      "moduleType": {
        "type": "string",
        "enum": [
          "LESSON",
          "TEST"
        ]
      },
      "assessmentType": {
        "type": "string",
        "enum": [
          "PRACTICE",
          "TERM",
          "MOCK"
        ]
      },
      "orderIndex": {
        "type": "integer"
      },
      "startDate": {
        "type": "string",
        "format": "date-time"
      },
      "endDate": {
        "type": "string",
        "format": "date-time"
      },
      "materials": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsMaterialSafe"
        }
      },
      "classRecordings": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsClassRecordingSafe"
        }
      },
      "homeworkVideos": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsHomeworkVideoSafe"
        }
      },
      "writingHomeworks": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
        }
      },
      "onlineTests": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsOnlineTestSafe"
        }
      }
    }
  },
  "LmsListModulesResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "moduleType": {
              "type": "string",
              "enum": [
                "LESSON",
                "TEST"
              ]
            },
            "assessmentType": {
              "type": "string",
              "enum": [
                "PRACTICE",
                "TERM",
                "MOCK"
              ]
            },
            "orderIndex": {
              "type": "integer"
            },
            "startDate": {
              "type": "string",
              "format": "date-time"
            },
            "endDate": {
              "type": "string",
              "format": "date-time"
            },
            "materials": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsMaterialSafe"
              }
            },
            "classRecordings": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsClassRecordingSafe"
              }
            },
            "homeworkVideos": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsHomeworkVideoSafe"
              }
            },
            "writingHomeworks": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
              }
            },
            "onlineTests": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LmsOnlineTestSafe"
              }
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsGetModuleResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "moduleType": {
            "type": "string",
            "enum": [
              "LESSON",
              "TEST"
            ]
          },
          "assessmentType": {
            "type": "string",
            "enum": [
              "PRACTICE",
              "TERM",
              "MOCK"
            ]
          },
          "orderIndex": {
            "type": "integer"
          },
          "startDate": {
            "type": "string",
            "format": "date-time"
          },
          "endDate": {
            "type": "string",
            "format": "date-time"
          },
          "materials": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsMaterialSafe"
            }
          },
          "classRecordings": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsClassRecordingSafe"
            }
          },
          "homeworkVideos": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsHomeworkVideoSafe"
            }
          },
          "writingHomeworks": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
            }
          },
          "onlineTests": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsOnlineTestSafe"
            }
          }
        }
      }
    }
  },
  "LmsClassRecordingSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "title": {
        "type": "string"
      },
      "description": {
        "type": "string"
      },
      "videoDuration": {
        "type": "integer"
      },
      "uploadDate": {
        "type": "string",
        "format": "date-time"
      },
      "uploadStatus": {
        "type": "string",
        "enum": [
          "PENDING",
          "UPLOADING",
          "READY",
          "FAILED"
        ]
      },
      "playbackUrl": {
        "type": "string",
        "format": "uri-reference"
      },
      "videoThumbnailUrl": {
        "type": "string",
        "format": "uri-reference"
      }
    }
  },
  "LmsGetClassRecordingResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "videoDuration": {
            "type": "integer"
          },
          "uploadDate": {
            "type": "string",
            "format": "date-time"
          },
          "uploadStatus": {
            "type": "string",
            "enum": [
              "PENDING",
              "UPLOADING",
              "READY",
              "FAILED"
            ]
          },
          "playbackUrl": {
            "type": "string",
            "format": "uri-reference"
          },
          "videoThumbnailUrl": {
            "type": "string",
            "format": "uri-reference"
          }
        }
      }
    }
  },
  "LmsHomeworkVideoSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "title": {
        "type": "string"
      },
      "description": {
        "type": "string"
      },
      "videoDuration": {
        "type": "integer"
      },
      "uploadDate": {
        "type": "string",
        "format": "date-time"
      },
      "uploadStatus": {
        "type": "string",
        "enum": [
          "PENDING",
          "UPLOADING",
          "READY",
          "FAILED"
        ]
      },
      "playbackUrl": {
        "type": "string",
        "format": "uri-reference"
      },
      "videoThumbnailUrl": {
        "type": "string",
        "format": "uri-reference"
      }
    }
  },
  "LmsGetHomeworkVideoResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "videoDuration": {
            "type": "integer"
          },
          "uploadDate": {
            "type": "string",
            "format": "date-time"
          },
          "uploadStatus": {
            "type": "string",
            "enum": [
              "PENDING",
              "UPLOADING",
              "READY",
              "FAILED"
            ]
          },
          "playbackUrl": {
            "type": "string",
            "format": "uri-reference"
          },
          "videoThumbnailUrl": {
            "type": "string",
            "format": "uri-reference"
          }
        }
      }
    }
  },
  "LmsMaterializeQuestionSetRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "oneOf": [
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "attemptId"
            ],
            "properties": {
              "attemptId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              }
            }
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "subjectLevelId"
            ],
            "properties": {
              "subjectLevelId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "knowledgePointId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              }
            }
          }
        ]
      }
    }
  },
  "LmsMaterializeQuestionSetResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "name": {
            "type": "string"
          },
          "subjectLevel": {
            "$ref": "#/components/schemas/LmsSubjectLevelSafe"
          },
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsQuestionSetItemSafe"
            }
          }
        }
      }
    }
  },
  "LmsListPublicCampusesResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "name": {
              "type": "string"
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsListPublicClassesResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "className": {
              "type": "string"
            },
            "campus": {
              "type": "string"
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 0
              },
              "pageSize": {
                "type": "integer",
                "minimum": 0
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ]
          }
        }
      }
    }
  },
  "LmsCreateEnrolmentRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "firstName": {
            "type": "string",
            "maxLength": 120
          },
          "lastName": {
            "type": "string",
            "maxLength": 120
          },
          "contactEmail": {
            "type": "string",
            "format": "email",
            "maxLength": 254
          },
          "contactPhone": {
            "type": "string",
            "maxLength": 40
          },
          "guardianName": {
            "type": "string",
            "maxLength": 120
          },
          "guardianEmail": {
            "type": "string",
            "format": "email",
            "maxLength": 254
          },
          "guardianPhone": {
            "type": "string",
            "maxLength": 40
          },
          "campus": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        },
        "required": [
          "firstName",
          "lastName",
          "contactEmail",
          "campus"
        ]
      }
    }
  },
  "LmsCreateEnrolmentResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "accepted"
    ],
    "properties": {
      "accepted": {
        "const": true
      }
    }
  },
  "LmsAdminApproveEnrolmentRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {},
        "required": []
      }
    }
  },
  "LmsAdminApproveEnrolmentResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "enrolmentStatus": {
            "type": "string"
          },
          "provisionedUser.documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "provisionedUser": {
            "$ref": "#/components/schemas/LmsPersonSafe"
          },
          "passwordSetup": {
            "type": "string",
            "enum": [
              "sent",
              "failed",
              "not-configured"
            ],
            "description": "lms-enrolment-approval-amendment-2: what the approval did about the learner's password-setup email; absent on an idempotent replay."
          }
        }
      }
    }
  },
  "LmsPersonSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "displayName": {
        "type": "string"
      }
    }
  },
  "LmsFileSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "name": {
        "type": "string"
      },
      "mime": {
        "type": "string"
      },
      "size": {
        "type": "number"
      },
      "downloadUrl": {
        "type": "string",
        "format": "uri-reference"
      }
    }
  },
  "LmsCriterionTierSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "points": {
        "type": "number"
      },
      "description": {
        "type": "string"
      }
    }
  },
  "LmsSubjectLevelSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "displayName": {
        "type": "string"
      },
      "subject": {
        "$ref": "#/components/schemas/LmsSubjectSafe"
      },
      "level": {
        "$ref": "#/components/schemas/LmsLevelSafe"
      }
    }
  },
  "LmsSubjectSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "name": {
        "type": "string"
      },
      "displayOrder": {
        "type": "integer"
      }
    }
  },
  "LmsLevelSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "name": {
        "type": "string"
      },
      "value": {
        "type": "integer"
      }
    }
  },
  "LmsCampusSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "name": {
        "type": "string"
      }
    }
  },
  "LmsAcademicPeriodSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "name": {
        "type": "string"
      },
      "year": {
        "type": "integer"
      },
      "periodType": {
        "type": "string"
      },
      "sequence": {
        "type": "integer"
      },
      "startDate": {
        "type": "string",
        "format": "date-time"
      },
      "endDate": {
        "type": "string",
        "format": "date-time"
      }
    }
  },
  "LmsOnlineTestQuestionSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "body": {
        "type": "string"
      },
      "points": {
        "type": "number"
      },
      "answerMode": {
        "enum": [
          "SINGLE",
          "MULTIPLE"
        ]
      },
      "order": {
        "type": "integer"
      },
      "images": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsFileSafe"
        }
      },
      "passage": {
        "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
      },
      "options": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "text": {
              "type": "string"
            },
            "image": {
              "$ref": "#/components/schemas/LmsFileSafe"
            }
          }
        }
      }
    }
  },
  "LmsOnlineTestPassageSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "body": {
        "type": "string"
      },
      "images": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsFileSafe"
        }
      }
    }
  },
  "LmsOnlineTestAnswerSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "selectedOptionIndices": {
        "type": "array",
        "items": {
          "type": "integer",
          "minimum": 0
        }
      },
      "selectedOptionTexts": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "question": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      }
    }
  },
  "LmsQuestionSetItemSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "order": {
        "type": "integer"
      },
      "addedAt": {
        "type": "string",
        "format": "date-time"
      },
      "resolvedAt": {
        "type": [
          "string",
          "null"
        ],
        "format": "date-time"
      },
      "masteryStreak": {
        "type": "integer"
      },
      "nextReviewAt": {
        "type": [
          "string",
          "null"
        ],
        "format": "date-time"
      },
      "question": {
        "$ref": "#/components/schemas/LmsOnlineTestQuestionSafe"
      }
    }
  },
  "LmsCriterionSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "name": {
        "type": "string"
      },
      "description": {
        "type": "string"
      },
      "tiers": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsCriterionTierSafe"
        }
      }
    }
  },
  "LmsWritingSubmissionReleasedSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "submissionText": {
        "type": "string"
      },
      "submissionStatus": {
        "type": "string",
        "enum": [
          "DRAFT",
          "SUBMITTED"
        ]
      },
      "submittedAt": {
        "type": "string",
        "format": "date-time"
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "writingHomework": {
        "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
      },
      "tutorFeedback": {
        "type": [
          "string",
          "null"
        ]
      },
      "tutorCorrection": {
        "type": [
          "string",
          "null"
        ]
      },
      "markedAt": {
        "type": [
          "string",
          "null"
        ]
      },
      "tutorRubric": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "criterionId",
            "points"
          ],
          "properties": {
            "criterionId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "points": {
              "type": "number",
              "minimum": 0
            }
          }
        }
      },
      "finalScore": {
        "type": [
          "number",
          "null"
        ]
      },
      "releasedAt": {
        "type": "string",
        "format": "date-time"
      },
      "markVersion": {
        "type": [
          "integer",
          "null"
        ],
        "minimum": 1
      },
      "amendedAt": {
        "type": [
          "string",
          "null"
        ],
        "format": "date-time"
      },
      "amendmentNote": {
        "type": [
          "string",
          "null"
        ]
      }
    }
  },
  "LmsWritingSubmissionTutorSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "student": {
        "$ref": "#/components/schemas/LmsPersonSafe"
      },
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "submissionText": {
        "type": "string"
      },
      "submissionStatus": {
        "type": "string",
        "enum": [
          "DRAFT",
          "SUBMITTED"
        ]
      },
      "submittedAt": {
        "type": "string",
        "format": "date-time"
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "writingHomework": {
        "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
      },
      "tutorFeedback": {
        "type": [
          "string",
          "null"
        ]
      },
      "tutorCorrection": {
        "type": [
          "string",
          "null"
        ]
      },
      "markedAt": {
        "type": [
          "string",
          "null"
        ]
      },
      "tutorRubric": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "criterionId",
            "points"
          ],
          "properties": {
            "criterionId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "points": {
              "type": "number",
              "minimum": 0
            }
          }
        }
      },
      "finalScore": {
        "type": [
          "number",
          "null"
        ]
      },
      "releasedAt": {
        "type": "string",
        "format": "date-time"
      },
      "aiDraftFeedback": {
        "type": [
          "string",
          "null"
        ]
      },
      "aiDraftCorrection": {
        "type": [
          "string",
          "null"
        ]
      },
      "aiRequestedAt": {
        "type": [
          "string",
          "null"
        ]
      },
      "aiDraftRubric": {
        "type": [
          "array",
          "null"
        ],
        "items": {
          "type": "object"
        }
      },
      "published": {
        "type": "boolean"
      },
      "markVersion": {
        "type": [
          "integer",
          "null"
        ],
        "minimum": 1
      },
      "amendedAt": {
        "type": [
          "string",
          "null"
        ],
        "format": "date-time"
      },
      "amendmentNote": {
        "type": [
          "string",
          "null"
        ]
      },
      "aiConsent": {
        "type": "string",
        "enum": [
          "GIVEN",
          "NOT_GIVEN"
        ]
      }
    }
  },
  "LmsOnlineTestQuestionSubmittedSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "body": {
        "type": "string"
      },
      "points": {
        "type": "number"
      },
      "answerMode": {
        "enum": [
          "SINGLE",
          "MULTIPLE"
        ]
      },
      "order": {
        "type": "integer"
      },
      "images": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsFileSafe"
        }
      },
      "passage": {
        "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
      },
      "options": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "text": {
              "type": "string"
            },
            "image": {
              "$ref": "#/components/schemas/LmsFileSafe"
            },
            "isCorrect": {
              "type": "boolean"
            }
          }
        }
      },
      "explanation": {
        "type": [
          "string",
          "null"
        ]
      }
    }
  },
  "LmsOnlineTestAnswerSubmittedSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "selectedOptionIndices": {
        "type": "array",
        "items": {
          "type": "integer",
          "minimum": 0
        }
      },
      "selectedOptionTexts": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "question": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          }
        }
      },
      "isCorrect": {
        "type": "boolean"
      },
      "pointsAwarded": {
        "type": "number"
      },
      "correctOptionIndices": {
        "type": "array",
        "items": {
          "type": "integer"
        }
      },
      "correctOptionTexts": {
        "type": "array",
        "items": {
          "type": "string"
        }
      }
    }
  },
  "LmsOnlineTestAttemptSubmittedSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "attemptStatus": {
        "type": "string",
        "enum": [
          "IN_PROGRESS",
          "SUBMITTED"
        ]
      },
      "startedAt": {
        "type": "string",
        "format": "date-time"
      },
      "elapsedSeconds": {
        "type": "integer"
      },
      "answers": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsOnlineTestAnswerSubmittedSafe"
        }
      },
      "score": {
        "type": "number"
      },
      "submittedAt": {
        "type": "string",
        "format": "date-time"
      },
      "analysis": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "questionId": {
              "type": "string"
            },
            "selectedOptionIndices": {
              "type": "array",
              "items": {
                "type": "integer"
              }
            },
            "correctOptionIndices": {
              "type": "array",
              "items": {
                "type": "integer"
              }
            },
            "pointsAwarded": {
              "type": "number"
            },
            "isCorrect": {
              "type": "boolean"
            },
            "explanation": {
              "type": [
                "string",
                "null"
              ]
            },
            "knowledgePoints": {
              "type": "array",
              "items": {
                "type": "object",
                "additionalProperties": false,
                "properties": {
                  "documentId": {
                    "type": "string"
                  },
                  "code": {
                    "type": "string"
                  },
                  "title": {
                    "type": "string"
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  "LmsError": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "data": {
        "type": "null"
      },
      "error": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "status": {
            "type": "integer"
          },
          "name": {
            "type": "string"
          },
          "message": {
            "type": "string"
          },
          "details": {
            "type": "object"
          }
        },
        "required": [
          "status",
          "name",
          "message"
        ]
      }
    },
    "required": [
      "data",
      "error"
    ]
  },
  "LmsAmendWritingMarkResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "anyOf": [
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionReleasedSafe"
          },
          {
            "$ref": "#/components/schemas/LmsWritingSubmissionTutorSafe"
          }
        ]
      }
    }
  },
  "LmsAmendWritingMarkRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "expectedUpdatedAt",
          "tutorFeedback",
          "tutorCorrection",
          "tutorRubric",
          "finalScore",
          "amendmentNote"
        ],
        "properties": {
          "expectedUpdatedAt": {
            "type": "string",
            "format": "date-time"
          },
          "tutorFeedback": {
            "type": "string",
            "maxLength": 100000
          },
          "tutorCorrection": {
            "type": "string",
            "maxLength": 100000
          },
          "tutorRubric": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "criterionId",
                "points"
              ],
              "properties": {
                "criterionId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "points": {
                  "type": "number",
                  "minimum": 0
                }
              }
            }
          },
          "finalScore": {
            "type": "integer",
            "minimum": 0
          },
          "amendmentNote": {
            "type": "string",
            "minLength": 1,
            "maxLength": 500
          }
        }
      }
    }
  },
  "LmsGetTestInsightsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "test",
          "summary",
          "distribution",
          "students",
          "questions"
        ],
        "properties": {
          "test": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "documentId",
              "title",
              "class",
              "questionCount",
              "maxPoints"
            ],
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "title": {
                "type": "string"
              },
              "class": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "documentId",
                  "name"
                ],
                "properties": {
                  "documentId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "name": {
                    "type": "string"
                  }
                }
              },
              "questionCount": {
                "type": "integer",
                "minimum": 0
              },
              "maxPoints": {
                "type": [
                  "number",
                  "null"
                ],
                "minimum": 0
              }
            }
          },
          "summary": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "submitted",
              "notSubmitted",
              "meanScore",
              "medianScore"
            ],
            "properties": {
              "submitted": {
                "type": "integer",
                "minimum": 0
              },
              "notSubmitted": {
                "type": "integer",
                "minimum": 0
              },
              "meanScore": {
                "type": [
                  "number",
                  "null"
                ],
                "minimum": 0,
                "maximum": 100
              },
              "medianScore": {
                "type": [
                  "number",
                  "null"
                ],
                "minimum": 0,
                "maximum": 100
              }
            }
          },
          "distribution": {
            "type": "array",
            "minItems": 10,
            "maxItems": 10,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "from",
                "to",
                "count"
              ],
              "properties": {
                "from": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 90
                },
                "to": {
                  "type": "integer",
                  "minimum": 10,
                  "maximum": 100
                },
                "count": {
                  "type": "integer",
                  "minimum": 0
                }
              }
            }
          },
          "students": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "student",
                "state",
                "score",
                "submittedAt"
              ],
              "properties": {
                "student": {
                  "$ref": "#/components/schemas/LmsPersonSafe"
                },
                "state": {
                  "type": "string",
                  "enum": [
                    "NOT_STARTED",
                    "IN_PROGRESS",
                    "MISSED",
                    "SUBMITTED"
                  ]
                },
                "score": {
                  "type": [
                    "number",
                    "null"
                  ],
                  "minimum": 0,
                  "maximum": 100
                },
                "submittedAt": {
                  "type": [
                    "string",
                    "null"
                  ],
                  "format": "date-time"
                }
              }
            }
          },
          "questions": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "questionId",
                "order",
                "stem",
                "knowledgePoints",
                "correct",
                "incorrect",
                "unanswered"
              ],
              "properties": {
                "questionId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "order": {
                  "type": "integer",
                  "minimum": 1
                },
                "stem": {
                  "type": "string",
                  "maxLength": 200
                },
                "knowledgePoints": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "title",
                      "code"
                    ],
                    "properties": {
                      "title": {
                        "type": "string"
                      },
                      "code": {
                        "type": [
                          "string",
                          "null"
                        ]
                      }
                    }
                  }
                },
                "correct": {
                  "type": "integer",
                  "minimum": 0
                },
                "incorrect": {
                  "type": "integer",
                  "minimum": 0
                },
                "unanswered": {
                  "type": "integer",
                  "minimum": 0
                }
              }
            }
          }
        }
      }
    }
  },
  "LmsGetTutoredStudentResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "student",
          "classes",
          "testResults"
        ],
        "properties": {
          "student": {
            "$ref": "#/components/schemas/LmsPersonSafe"
          },
          "classes": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "class",
                "columns",
                "cells"
              ],
              "properties": {
                "class": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "documentId",
                    "name",
                    "subjectLevel"
                  ],
                  "properties": {
                    "documentId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "name": {
                      "type": "string"
                    },
                    "subjectLevel": {
                      "anyOf": [
                        {
                          "$ref": "#/components/schemas/LmsSubjectLevelSafe"
                        },
                        {
                          "type": "null"
                        }
                      ]
                    }
                  }
                },
                "columns": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsGradebookColumn"
                  }
                },
                "cells": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsGradebookCell"
                  }
                }
              }
            }
          },
          "testResults": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "subjectLevel",
                "results"
              ],
              "properties": {
                "subjectLevel": {
                  "anyOf": [
                    {
                      "$ref": "#/components/schemas/LmsSubjectLevelSafe"
                    },
                    {
                      "type": "null"
                    }
                  ]
                },
                "results": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "testId",
                      "title",
                      "score",
                      "submittedAt"
                    ],
                    "properties": {
                      "testId": {
                        "type": "string",
                        "pattern": "^[a-z0-9]{24}$"
                      },
                      "title": {
                        "type": "string"
                      },
                      "score": {
                        "type": [
                          "number",
                          "null"
                        ],
                        "minimum": 0,
                        "maximum": 100
                      },
                      "submittedAt": {
                        "type": [
                          "string",
                          "null"
                        ],
                        "format": "date-time"
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  "LmsGetClassGradebookResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data",
      "meta"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "class",
          "columns",
          "rows"
        ],
        "properties": {
          "class": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "documentId",
              "name"
            ],
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "name": {
                "type": "string"
              }
            }
          },
          "columns": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsGradebookColumn"
            }
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "student",
                "cells"
              ],
              "properties": {
                "student": {
                  "$ref": "#/components/schemas/LmsPersonSafe"
                },
                "cells": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/LmsGradebookCell"
                  }
                }
              }
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "pagination"
        ],
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ],
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 1
              },
              "pageSize": {
                "type": "integer",
                "minimum": 1,
                "maximum": 100
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            }
          }
        }
      }
    }
  },
  "LmsGradebookCell": {
    "oneOf": [
      {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "columnId",
          "state"
        ],
        "properties": {
          "columnId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "state": {
            "type": "string",
            "enum": [
              "NOT_SUBMITTED",
              "NOT_STARTED",
              "IN_PROGRESS",
              "MISSED",
              "OFFLINE"
            ]
          }
        }
      },
      {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "columnId",
          "state",
          "submissionId",
          "submittedAt"
        ],
        "properties": {
          "columnId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "state": {
            "type": "string",
            "enum": [
              "TO_MARK",
              "READY_TO_PUBLISH"
            ]
          },
          "submissionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "submittedAt": {
            "type": [
              "string",
              "null"
            ],
            "format": "date-time"
          }
        }
      },
      {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "columnId",
          "state",
          "submissionId",
          "finalScore",
          "releasedAt"
        ],
        "properties": {
          "columnId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "state": {
            "const": "PUBLISHED"
          },
          "submissionId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "finalScore": {
            "type": [
              "integer",
              "null"
            ],
            "minimum": 0
          },
          "releasedAt": {
            "type": [
              "string",
              "null"
            ],
            "format": "date-time"
          }
        }
      },
      {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "columnId",
          "state",
          "score",
          "submittedAt"
        ],
        "properties": {
          "columnId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "state": {
            "const": "SUBMITTED"
          },
          "score": {
            "type": [
              "number",
              "null"
            ],
            "minimum": 0,
            "maximum": 100
          },
          "submittedAt": {
            "type": [
              "string",
              "null"
            ],
            "format": "date-time"
          }
        }
      }
    ]
  },
  "LmsGradebookColumn": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "columnId",
      "kind",
      "title",
      "moduleId",
      "dueAt",
      "maxPoints"
    ],
    "properties": {
      "columnId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "kind": {
        "type": "string",
        "enum": [
          "WRITING_HOMEWORK",
          "ONLINE_TEST",
          "OFFLINE_TEST"
        ]
      },
      "title": {
        "type": "string"
      },
      "moduleId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "dueAt": {
        "type": [
          "string",
          "null"
        ],
        "format": "date-time"
      },
      "maxPoints": {
        "type": [
          "integer",
          "null"
        ],
        "minimum": 0
      }
    }
  },
  "LmsWritingSubmissionTutorListRow": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "student": {
        "$ref": "#/components/schemas/LmsPersonSafe"
      },
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "submissionText": {
        "type": "string"
      },
      "submissionStatus": {
        "type": "string",
        "enum": [
          "DRAFT",
          "SUBMITTED"
        ]
      },
      "submittedAt": {
        "type": "string",
        "format": "date-time"
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "writingHomework": {
        "$ref": "#/components/schemas/LmsWritingHomeworkSafe"
      },
      "tutorFeedback": {
        "type": [
          "string",
          "null"
        ]
      },
      "tutorCorrection": {
        "type": [
          "string",
          "null"
        ]
      },
      "markedAt": {
        "type": [
          "string",
          "null"
        ]
      },
      "tutorRubric": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "criterionId",
            "points"
          ],
          "properties": {
            "criterionId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "points": {
              "type": "number",
              "minimum": 0
            }
          }
        }
      },
      "finalScore": {
        "type": [
          "number",
          "null"
        ]
      },
      "releasedAt": {
        "type": "string",
        "format": "date-time"
      },
      "aiDraftFeedback": {
        "type": [
          "string",
          "null"
        ]
      },
      "aiDraftCorrection": {
        "type": [
          "string",
          "null"
        ]
      },
      "aiRequestedAt": {
        "type": [
          "string",
          "null"
        ]
      },
      "aiDraftRubric": {
        "type": [
          "array",
          "null"
        ],
        "items": {
          "type": "object"
        }
      },
      "published": {
        "type": "boolean"
      },
      "lmsClass": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "documentId",
          "name"
        ],
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "name": {
            "type": "string"
          }
        }
      },
      "markVersion": {
        "type": [
          "integer",
          "null"
        ],
        "minimum": 1
      },
      "amendedAt": {
        "type": [
          "string",
          "null"
        ],
        "format": "date-time"
      },
      "amendmentNote": {
        "type": [
          "string",
          "null"
        ]
      }
    },
    "required": [
      "lmsClass"
    ]
  },
  "LmsOnlineTestTutorPreviewSafe": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "title": {
        "type": "string"
      },
      "testType": {
        "type": "string",
        "enum": [
          "MODULE",
          "ENTRANCE"
        ]
      },
      "deliveryMode": {
        "type": "string",
        "enum": [
          "ONLINE",
          "OFFLINE"
        ]
      },
      "durationSeconds": {
        "type": "integer"
      },
      "startDate": {
        "type": "string",
        "format": "date-time"
      },
      "endDate": {
        "type": "string",
        "format": "date-time"
      },
      "dueDate": {
        "type": "string",
        "format": "date-time"
      },
      "passages": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsOnlineTestPassageSafe"
        }
      },
      "questions": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsOnlineTestQuestionSubmittedSafe"
        }
      }
    }
  },
  "LmsExamSessionResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "test",
          "attempt",
          "expiresAt"
        ],
        "properties": {
          "test": {
            "$ref": "#/components/schemas/LmsOnlineTestSafe"
          },
          "attempt": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "documentId",
                  "attemptStatus",
                  "startedAt",
                  "elapsedSeconds",
                  "answers"
                ],
                "properties": {
                  "documentId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "attemptStatus": {
                    "type": "string",
                    "enum": [
                      "IN_PROGRESS"
                    ]
                  },
                  "startedAt": {
                    "type": "string",
                    "format": "date-time"
                  },
                  "elapsedSeconds": {
                    "type": "integer"
                  },
                  "answers": {
                    "type": "array",
                    "items": {
                      "$ref": "#/components/schemas/LmsOnlineTestAnswerSafe"
                    }
                  }
                }
              }
            ]
          },
          "expiresAt": {
            "type": "string",
            "format": "date-time"
          }
        }
      }
    }
  },
  "LmsExamSubmitResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "attemptStatus",
          "submittedAt"
        ],
        "properties": {
          "attemptStatus": {
            "type": "string",
            "enum": [
              "SUBMITTED"
            ]
          },
          "submittedAt": {
            "type": "string",
            "format": "date-time"
          }
        }
      }
    }
  },
  "LmsSessionRow": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "documentId",
      "class",
      "startsAt",
      "endsAt",
      "status",
      "kind",
      "campus",
      "room",
      "onlineLink",
      "makeUpForStartsAt",
      "originalStartsAt",
      "changeNote"
    ],
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "class": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "documentId",
          "name",
          "subjectLevelName"
        ],
        "properties": {
          "documentId": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "name": {
            "type": "string"
          },
          "subjectLevelName": {
            "type": [
              "string",
              "null"
            ]
          }
        }
      },
      "startsAt": {
        "type": "string",
        "format": "date-time"
      },
      "endsAt": {
        "type": "string",
        "format": "date-time"
      },
      "status": {
        "type": "string",
        "enum": [
          "SCHEDULED",
          "CANCELLED"
        ]
      },
      "kind": {
        "type": "string",
        "enum": [
          "REGULAR",
          "MAKE_UP"
        ]
      },
      "campus": {
        "oneOf": [
          {
            "type": "null"
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "documentId",
              "name"
            ],
            "properties": {
              "documentId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "name": {
                "type": "string"
              }
            }
          }
        ]
      },
      "room": {
        "type": [
          "string",
          "null"
        ]
      },
      "onlineLink": {
        "type": [
          "string",
          "null"
        ],
        "description": "Only on SCHEDULED sessions; null on CANCELLED"
      },
      "makeUpForStartsAt": {
        "type": [
          "string",
          "null"
        ],
        "format": "date-time"
      },
      "originalStartsAt": {
        "type": [
          "string",
          "null"
        ],
        "format": "date-time"
      },
      "changeNote": {
        "type": [
          "string",
          "null"
        ]
      }
    }
  },
  "LmsListSessionsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsSessionRow"
        }
      }
    }
  },
  "LmsSessionRollEntry": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "student",
      "attendance"
    ],
    "properties": {
      "student": {
        "$ref": "#/components/schemas/LmsPersonSafe"
      },
      "attendance": {
        "oneOf": [
          {
            "type": "null"
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "status",
              "absenceReason",
              "note",
              "recordedAt"
            ],
            "properties": {
              "status": {
                "type": "string",
                "enum": [
                  "PRESENT",
                  "LATE",
                  "ABSENT",
                  "EXCUSED"
                ]
              },
              "absenceReason": {
                "enum": [
                  "SICK",
                  "FAMILY",
                  "APPOINTMENT",
                  "TRAVEL",
                  "OTHER",
                  null
                ]
              },
              "note": {
                "type": [
                  "string",
                  "null"
                ]
              },
              "recordedAt": {
                "type": "string",
                "format": "date-time"
              }
            }
          }
        ]
      }
    }
  },
  "LmsSessionRollResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "session",
          "rollOpen",
          "updatedAt",
          "entries"
        ],
        "properties": {
          "session": {
            "$ref": "#/components/schemas/LmsSessionRow"
          },
          "rollOpen": {
            "type": "boolean"
          },
          "updatedAt": {
            "type": [
              "string",
              "null"
            ],
            "format": "date-time"
          },
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/LmsSessionRollEntry"
            }
          }
        }
      }
    }
  },
  "LmsRecordSessionRollRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "expectedUpdatedAt",
          "entries"
        ],
        "properties": {
          "expectedUpdatedAt": {
            "type": [
              "string",
              "null"
            ],
            "format": "date-time"
          },
          "entries": {
            "type": "array",
            "maxItems": 200,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "studentId",
                "status"
              ],
              "properties": {
                "studentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "PRESENT",
                    "LATE",
                    "ABSENT",
                    "EXCUSED"
                  ]
                },
                "absenceReason": {
                  "enum": [
                    "SICK",
                    "FAMILY",
                    "APPOINTMENT",
                    "TRAVEL",
                    "OTHER",
                    null
                  ]
                },
                "note": {
                  "type": [
                    "string",
                    "null"
                  ],
                  "maxLength": 200
                }
              }
            }
          }
        }
      }
    }
  },
  "LmsListOwnAttendanceResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data",
      "meta"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "sessionId",
            "startsAt",
            "endsAt",
            "class",
            "status",
            "absenceReason"
          ],
          "properties": {
            "sessionId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "startsAt": {
              "type": "string",
              "format": "date-time"
            },
            "endsAt": {
              "type": "string",
              "format": "date-time"
            },
            "class": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "documentId",
                "name"
              ],
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "name": {
                  "type": "string"
                }
              }
            },
            "status": {
              "type": "string",
              "enum": [
                "PRESENT",
                "LATE",
                "ABSENT",
                "EXCUSED"
              ]
            },
            "absenceReason": {
              "enum": [
                "SICK",
                "FAMILY",
                "APPOINTMENT",
                "TRAVEL",
                "OTHER",
                null
              ]
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "pagination",
          "counts"
        ],
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ],
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 1
              },
              "pageSize": {
                "type": "integer",
                "minimum": 1,
                "maximum": 100
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            }
          },
          "counts": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "present",
              "late",
              "absent",
              "excused",
              "notRecorded"
            ],
            "properties": {
              "present": {
                "type": "integer",
                "minimum": 0
              },
              "late": {
                "type": "integer",
                "minimum": 0
              },
              "absent": {
                "type": "integer",
                "minimum": 0
              },
              "excused": {
                "type": "integer",
                "minimum": 0
              },
              "notRecorded": {
                "type": "integer",
                "minimum": 0
              }
            }
          }
        }
      }
    }
  },
  "LmsCreateFamilyEnrolmentRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "guardian",
          "campus",
          "children",
          "privacyNoticeVersion"
        ],
        "properties": {
          "guardian": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "firstName",
              "lastName",
              "email",
              "relationship"
            ],
            "properties": {
              "firstName": {
                "type": "string",
                "maxLength": 120
              },
              "lastName": {
                "type": "string",
                "maxLength": 120
              },
              "email": {
                "type": "string",
                "format": "email",
                "maxLength": 254
              },
              "phone": {
                "type": "string",
                "maxLength": 40
              },
              "relationship": {
                "type": "string",
                "enum": [
                  "PARENT",
                  "GUARDIAN",
                  "CARER"
                ]
              }
            }
          },
          "campus": {
            "type": "string",
            "pattern": "^[a-z0-9]{24}$"
          },
          "privacyNoticeVersion": {
            "type": "string",
            "maxLength": 40
          },
          "children": {
            "type": "array",
            "minItems": 1,
            "maxItems": 6,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "firstName",
                "lastName",
                "dateOfBirth",
                "yearLevel",
                "consents"
              ],
              "properties": {
                "firstName": {
                  "type": "string",
                  "maxLength": 120
                },
                "lastName": {
                  "type": "string",
                  "maxLength": 120
                },
                "email": {
                  "type": "string",
                  "format": "email",
                  "maxLength": 254
                },
                "dateOfBirth": {
                  "type": "string",
                  "format": "date"
                },
                "yearLevel": {
                  "type": "string",
                  "enum": [
                    "Y1",
                    "Y2",
                    "Y3",
                    "Y4",
                    "Y5",
                    "Y6",
                    "Y7",
                    "Y8",
                    "Y9",
                    "Y10",
                    "Y11",
                    "Y12"
                  ]
                },
                "daySchool": {
                  "type": "string",
                  "maxLength": 120
                },
                "subjects": {
                  "type": "array",
                  "maxItems": 10,
                  "items": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  }
                },
                "consents": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "AI_MARKING",
                    "MEDIA",
                    "COMMUNICATION"
                  ],
                  "properties": {
                    "AI_MARKING": {
                      "type": "boolean"
                    },
                    "MEDIA": {
                      "type": "boolean"
                    },
                    "COMMUNICATION": {
                      "type": "boolean"
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  "LmsChildRow": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "documentId",
      "firstName",
      "lastName",
      "yearLevel",
      "classes"
    ],
    "properties": {
      "documentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "firstName": {
        "type": "string"
      },
      "lastName": {
        "type": "string"
      },
      "yearLevel": {
        "type": [
          "string",
          "null"
        ]
      },
      "classes": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "documentId",
            "name",
            "subjectLevelName"
          ],
          "properties": {
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "name": {
              "type": "string"
            },
            "subjectLevelName": {
              "type": [
                "string",
                "null"
              ]
            }
          }
        }
      }
    }
  },
  "LmsListChildrenResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LmsChildRow"
        }
      }
    }
  },
  "LmsChildWorkResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "documentId",
            "title",
            "class",
            "dueAt",
            "state"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "HOMEWORK",
                "TEST"
              ]
            },
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "class": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "documentId",
                "name"
              ],
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "name": {
                  "type": "string"
                }
              }
            },
            "dueAt": {
              "type": [
                "string",
                "null"
              ],
              "format": "date-time"
            },
            "state": {
              "type": "string",
              "enum": [
                "NOT_STARTED",
                "IN_PROGRESS",
                "SUBMITTED",
                "MARKED"
              ]
            }
          }
        }
      }
    }
  },
  "LmsChildResultsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data",
      "meta"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "documentId",
            "title",
            "class",
            "score",
            "maxScore",
            "feedback",
            "markVersion",
            "at"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "WRITING",
                "TEST"
              ]
            },
            "documentId": {
              "type": "string",
              "pattern": "^[a-z0-9]{24}$"
            },
            "title": {
              "type": "string"
            },
            "class": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "documentId",
                "name"
              ],
              "properties": {
                "documentId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "name": {
                  "type": "string"
                }
              }
            },
            "score": {
              "type": [
                "integer",
                "null"
              ],
              "minimum": 0
            },
            "maxScore": {
              "type": [
                "integer",
                "null"
              ],
              "minimum": 0
            },
            "feedback": {
              "type": [
                "string",
                "null"
              ],
              "description": "Published Tutor feedback on writing only; never AI text"
            },
            "markVersion": {
              "type": [
                "integer",
                "null"
              ],
              "minimum": 1
            },
            "at": {
              "type": "string",
              "format": "date-time"
            }
          }
        }
      },
      "meta": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "pagination"
        ],
        "properties": {
          "pagination": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "page",
              "pageSize",
              "pageCount",
              "total"
            ],
            "properties": {
              "page": {
                "type": "integer",
                "minimum": 1
              },
              "pageSize": {
                "type": "integer",
                "minimum": 1,
                "maximum": 100
              },
              "pageCount": {
                "type": "integer",
                "minimum": 0
              },
              "total": {
                "type": "integer",
                "minimum": 0
              }
            }
          }
        }
      }
    }
  },
  "LmsChildProgressResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "mastery",
          "scoreTrend"
        ],
        "properties": {
          "mastery": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "mastery": {
                  "type": [
                    "number",
                    "null"
                  ]
                },
                "knowledgePointId": {
                  "type": "string",
                  "pattern": "^[a-z0-9]{24}$"
                },
                "correct": {
                  "type": "integer",
                  "minimum": 0
                },
                "total": {
                  "type": "integer",
                  "minimum": 0
                },
                "knowledgePoint": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "title",
                    "code",
                    "subject"
                  ],
                  "properties": {
                    "title": {
                      "type": "string"
                    },
                    "code": {
                      "type": [
                        "string",
                        "null"
                      ]
                    },
                    "subject": {
                      "type": [
                        "object",
                        "null"
                      ],
                      "additionalProperties": false,
                      "required": [
                        "documentId",
                        "name"
                      ],
                      "properties": {
                        "documentId": {
                          "type": "string",
                          "pattern": "^[a-z0-9]{24}$"
                        },
                        "name": {
                          "type": "string"
                        }
                      }
                    }
                  }
                }
              },
              "required": [
                "knowledgePoint"
              ]
            }
          },
          "scoreTrend": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": {
                "date": {
                  "type": "string"
                },
                "score": {
                  "type": [
                    "number",
                    "null"
                  ]
                },
                "totalPoints": {
                  "type": [
                    "number",
                    "null"
                  ]
                },
                "test": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "documentId",
                    "title"
                  ],
                  "properties": {
                    "documentId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "title": {
                      "type": "string"
                    }
                  }
                },
                "subjectLevel": {
                  "$ref": "#/components/schemas/LmsSubjectLevelSafe"
                }
              },
              "required": [
                "test",
                "subjectLevel"
              ]
            }
          }
        }
      }
    }
  },
  "LmsChildConsentsResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "kind",
            "status",
            "recordedAt",
            "recordedVia",
            "updatedAt"
          ],
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "AI_MARKING",
                "MEDIA",
                "COMMUNICATION"
              ]
            },
            "status": {
              "type": "string",
              "enum": [
                "GIVEN",
                "WITHDRAWN",
                "NOT_RECORDED"
              ]
            },
            "recordedAt": {
              "type": [
                "string",
                "null"
              ],
              "format": "date-time"
            },
            "recordedVia": {
              "enum": [
                "PARENT",
                "ENROLMENT",
                "CENTRE",
                null
              ]
            },
            "updatedAt": {
              "type": [
                "string",
                "null"
              ],
              "format": "date-time"
            }
          }
        }
      }
    }
  },
  "LmsRecordChildConsentsRequest": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "data"
    ],
    "properties": {
      "data": {
        "type": "object",
        "additionalProperties": false,
        "minProperties": 1,
        "properties": {
          "AI_MARKING": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "status",
              "expectedUpdatedAt"
            ],
            "properties": {
              "status": {
                "type": "string",
                "enum": [
                  "GIVEN",
                  "WITHDRAWN"
                ]
              },
              "expectedUpdatedAt": {
                "type": [
                  "string",
                  "null"
                ],
                "format": "date-time"
              }
            }
          },
          "MEDIA": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "status",
              "expectedUpdatedAt"
            ],
            "properties": {
              "status": {
                "type": "string",
                "enum": [
                  "GIVEN",
                  "WITHDRAWN"
                ]
              },
              "expectedUpdatedAt": {
                "type": [
                  "string",
                  "null"
                ],
                "format": "date-time"
              }
            }
          },
          "COMMUNICATION": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "status",
              "expectedUpdatedAt"
            ],
            "properties": {
              "status": {
                "type": "string",
                "enum": [
                  "GIVEN",
                  "WITHDRAWN"
                ]
              },
              "expectedUpdatedAt": {
                "type": [
                  "string",
                  "null"
                ],
                "format": "date-time"
              }
            }
          }
        }
      }
    }
  }
};

export const LMS_INPUTS = {
  "lms/get-online-test": {
  "parameters": {
    "testId": {
      "type": "string",
      "pattern": "^[a-z0-9]{24}$"
    }
  },
  "query": {
    "type": "object",
    "additionalProperties": false,
    "properties": {}
  },
  "request": null
},
  "getLmsMeMembership": {
  "parameters": {},
  "query": {
    "type": "object",
    "additionalProperties": false,
    "maxProperties": 0
  },
  "request": null
},
  "lms/get-profile": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/update-profile": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsUpdateProfileRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "contactPhone": {
                "type": "string",
                "maxLength": 120
              },
              "guardianName": {
                "type": "string",
                "maxLength": 120
              },
              "guardianEmail": {
                "type": "string",
                "maxLength": 254
              },
              "guardianPhone": {
                "type": "string",
                "maxLength": 120
              },
              "gender": {
                "enum": [
                  "MALE",
                  "FEMALE",
                  "NON_BINARY",
                  "PREFER_NOT_TO_SAY"
                ]
              },
              "dateOfBirth": {
                "type": "string",
                "format": "date"
              },
              "homeAddress": {
                "type": "string",
                "maxLength": 1000
              },
              "daySchool": {
                "type": "string",
                "maxLength": 120
              },
              "daySchoolLevel": {
                "enum": [
                  "Y1",
                  "Y2",
                  "Y3",
                  "Y4",
                  "Y5",
                  "Y6",
                  "Y7",
                  "Y8",
                  "Y9",
                  "Y10",
                  "Y11",
                  "Y12"
                ]
              }
            },
            "required": []
          }
        }
      }
    }
  },
  "lms/list-classes": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        }
      }
    },
    "request": null
  },
  "lms/get-class": {
    "parameters": {
      "classId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/list-announcements": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/get-announcement": {
    "parameters": {
      "announcementId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/list-materials": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/get-material": {
    "parameters": {
      "materialId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/get-file": {
    "parameters": {
      "fileId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/list-writing-homeworks": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/get-writing-homework": {
    "parameters": {
      "homeworkId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/get-writing-homework-feed": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/create-writing-submission": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsCreateWritingSubmissionRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "homeworkId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "submissionText": {
                "type": "string",
                "maxLength": 100000
              }
            },
            "required": [
              "homeworkId"
            ]
          }
        }
      }
    }
  },
  "lms/update-writing-submission": {
    "parameters": {
      "submissionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsUpdateWritingSubmissionRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "submissionText": {
                "type": "string",
                "maxLength": 100000
              }
            },
            "required": [
              "submissionText"
            ]
          }
        }
      }
    }
  },
  "lms/submit-writing-submission": {
    "parameters": {
      "submissionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsSubmitWritingSubmissionRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {},
            "required": []
          }
        }
      }
    }
  },
  "lms/list-writing-submissions": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "queue": {
          "type": "string",
          "enum": [
            "awaiting-marking",
            "to-mark",
            "ready-to-publish",
            "published"
          ]
        },
        "homeworkId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "studentId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "sort": {
          "type": "string",
          "enum": [
            "submitted-asc",
            "submitted-desc",
            "due-asc",
            "due-desc"
          ]
        }
      }
    },
    "request": null
  },
  "lms/get-writing-submission": {
    "parameters": {
      "submissionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/list-online-tests": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        }
      }
    },
    "request": null
  },
  "lms/start-online-test-attempt": {
    "parameters": {
      "testId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsStartOnlineTestAttemptRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {},
            "required": []
          }
        }
      }
    }
  },
  "lms/save-online-test-attempt": {
    "parameters": {
      "testId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "attemptId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsSaveOnlineTestAttemptRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "answers": {
                "type": "array",
                "maxItems": 1000,
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "questionId",
                    "selectedOptionIndices"
                  ],
                  "properties": {
                    "questionId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "selectedOptionIndices": {
                      "type": "array",
                      "uniqueItems": true,
                      "items": {
                        "type": "integer",
                        "minimum": 0
                      }
                    }
                  }
                }
              }
            },
            "required": [
              "answers"
            ]
          }
        }
      }
    }
  },
  "lms/submit-online-test-attempt": {
    "parameters": {
      "testId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      },
      "attemptId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsSubmitOnlineTestAttemptRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "answers": {
                "type": "array",
                "maxItems": 1000,
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "questionId",
                    "selectedOptionIndices"
                  ],
                  "properties": {
                    "questionId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "selectedOptionIndices": {
                      "type": "array",
                      "uniqueItems": true,
                      "items": {
                        "type": "integer",
                        "minimum": 0
                      }
                    }
                  }
                }
              },
              "submissionOrigin": {
                "type": "string",
                "enum": [
                  "EXPLICIT",
                  "TIMER_EXPIRED"
                ],
                "default": "EXPLICIT"
              }
            },
            "required": []
          }
        }
      }
    }
  },
  "lms/get-online-test-result": {
    "parameters": {
      "testId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/list-question-sets": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        }
      }
    },
    "request": null
  },
  "lms/get-practice": {
    "parameters": {
      "subjectId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "knowledgePointId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "levelId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "review": {
          "type": "string",
          "enum": [
            "due",
            "all"
          ],
          "default": "due"
        }
      }
    },
    "request": null
  },
  "lms/list-practice-topics": {
    "parameters": {
      "subjectId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "levelId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        }
      }
    },
    "request": null
  },
  "lms/amend-writing-mark": {
    "parameters": {
      "submissionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsAmendWritingMarkRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "expectedUpdatedAt",
              "tutorFeedback",
              "tutorCorrection",
              "tutorRubric",
              "finalScore",
              "amendmentNote"
            ],
            "properties": {
              "expectedUpdatedAt": {
                "type": "string",
                "format": "date-time"
              },
              "tutorFeedback": {
                "type": "string",
                "maxLength": 100000
              },
              "tutorCorrection": {
                "type": "string",
                "maxLength": 100000
              },
              "tutorRubric": {
                "type": "array",
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "criterionId",
                    "points"
                  ],
                  "properties": {
                    "criterionId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "points": {
                      "type": "number",
                      "minimum": 0
                    }
                  }
                }
              },
              "finalScore": {
                "type": "integer",
                "minimum": 0
              },
              "amendmentNote": {
                "type": "string",
                "minLength": 1,
                "maxLength": 500
              }
            }
          }
        }
      }
    }
  },
  "lms/get-test-insights": {
    "parameters": {
      "testId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/get-tutored-student": {
    "parameters": {
      "studentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/get-class-gradebook": {
    "parameters": {
      "classId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "columnId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/create-practice-attempt": {
    "parameters": {
      "subjectId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsCreatePracticeAttemptRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "requestId": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128,
                "pattern": "^[A-Za-z0-9_-]+$"
              },
              "questionSetId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "itemId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "questionId": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "selectedOptionIndices": {
                "type": "array",
                "uniqueItems": true,
                "items": {
                  "type": "integer",
                  "minimum": 0
                }
              }
            },
            "required": [
              "requestId",
              "questionSetId",
              "itemId",
              "questionId",
              "selectedOptionIndices"
            ]
          }
        }
      }
    }
  },
  "lms/get-mastery": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "subjectId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "levelId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "from": {
          "type": "string",
          "format": "date-time"
        },
        "to": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "request": null
  },
  "lms/get-score-trend": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "subjectId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "levelId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "from": {
          "type": "string",
          "format": "date-time"
        },
        "to": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "request": null
  },
  "lms/get-subject-level-stats": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "subjectId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "levelId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "from": {
          "type": "string",
          "format": "date-time"
        },
        "to": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "request": null
  },
  "lms/get-writing-submission-counts": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/update-writing-marking": {
    "parameters": {
      "submissionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsUpdateWritingMarkingRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "expectedUpdatedAt": {
                "type": "string",
                "format": "date-time"
              },
              "tutorFeedback": {
                "type": "string",
                "maxLength": 100000
              },
              "tutorCorrection": {
                "type": "string",
                "maxLength": 100000
              },
              "tutorRubric": {
                "type": "array",
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "criterionId",
                    "points"
                  ],
                  "properties": {
                    "criterionId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "points": {
                      "type": "number",
                      "minimum": 0
                    }
                  }
                }
              },
              "finalScore": {
                "type": "number",
                "minimum": 0
              }
            },
            "required": [
              "expectedUpdatedAt"
            ]
          }
        }
      }
    }
  },
  "lms/request-writing-feedback": {
    "parameters": {
      "submissionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsRequestWritingFeedbackRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "oneOf": [
              {
                "type": "object",
                "additionalProperties": false,
                "properties": {},
                "required": []
              },
              {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "retryOfJobId"
                ],
                "properties": {
                  "retryOfJobId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  }
                }
              }
            ]
          }
        }
      }
    }
  },
  "lms/get-latest-writing-feedback": {
    "parameters": {
      "submissionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/reset-writing-submission": {
    "parameters": {
      "submissionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsResetWritingSubmissionRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "expectedUpdatedAt": {
                "type": "string",
                "format": "date-time"
              }
            },
            "required": [
              "expectedUpdatedAt"
            ]
          }
        }
      }
    }
  },
  "lms/publish-writing-mark": {
    "parameters": {
      "submissionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsPublishWritingMarkRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "expectedUpdatedAt": {
                "type": "string",
                "format": "date-time"
              }
            },
            "required": [
              "expectedUpdatedAt"
            ]
          }
        }
      }
    }
  },
  "lms/preview-online-test": {
    "parameters": {
      "testId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/get-test-score-stats": {
    "parameters": {
      "testId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "subjectId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "levelId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "from": {
          "type": "string",
          "format": "date-time"
        },
        "to": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "request": null
  },
  "lms/get-test-kp-cohort": {
    "parameters": {
      "testId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "subjectId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "levelId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        },
        "from": {
          "type": "string",
          "format": "date-time"
        },
        "to": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "request": null
  },
  "lms/list-modules": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/get-module": {
    "parameters": {
      "moduleId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/get-class-recording": {
    "parameters": {
      "recordingId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/get-homework-video": {
    "parameters": {
      "videoId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/materialize-question-set": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsMaterializeQuestionSetRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "oneOf": [
              {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "attemptId"
                ],
                "properties": {
                  "attemptId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  }
                }
              },
              {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "subjectLevelId"
                ],
                "properties": {
                  "subjectLevelId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  },
                  "knowledgePointId": {
                    "type": "string",
                    "pattern": "^[a-z0-9]{24}$"
                  }
                }
              }
            ]
          }
        }
      }
    }
  },
  "lms/list-public-campuses": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        }
      }
    },
    "request": null
  },
  "lms/list-public-classes": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "campus": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/create-enrolment": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsCreateEnrolmentRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "firstName": {
                "type": "string",
                "maxLength": 120
              },
              "lastName": {
                "type": "string",
                "maxLength": 120
              },
              "contactEmail": {
                "type": "string",
                "format": "email",
                "maxLength": 254
              },
              "contactPhone": {
                "type": "string",
                "maxLength": 40
              },
              "guardianName": {
                "type": "string",
                "maxLength": 120
              },
              "guardianEmail": {
                "type": "string",
                "format": "email",
                "maxLength": 254
              },
              "guardianPhone": {
                "type": "string",
                "maxLength": 40
              },
              "campus": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              }
            },
            "required": [
              "firstName",
              "lastName",
              "contactEmail",
              "campus"
            ]
          }
        }
      }
    }
  },
  "lms/admin-approve-enrolment": {
    "parameters": {
      "enrolmentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsAdminApproveEnrolmentRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {},
            "required": []
          }
        }
      }
    }
  },
  "lms/get-exam-session": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/start-exam-attempt": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsStartOnlineTestAttemptRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {},
            "required": []
          }
        }
      }
    }
  },
  "lms/save-exam-attempt": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsSaveOnlineTestAttemptRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "answers": {
                "type": "array",
                "maxItems": 1000,
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "questionId",
                    "selectedOptionIndices"
                  ],
                  "properties": {
                    "questionId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "selectedOptionIndices": {
                      "type": "array",
                      "uniqueItems": true,
                      "items": {
                        "type": "integer",
                        "minimum": 0
                      }
                    }
                  }
                }
              }
            },
            "required": [
              "answers"
            ]
          }
        }
      }
    }
  },
  "lms/submit-exam-attempt": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsStartOnlineTestAttemptRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "properties": {},
            "required": []
          }
        }
      }
    }
  },
  "lms/list-sessions": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "from",
        "to"
      ],
      "properties": {
        "from": {
          "type": "string",
          "format": "date"
        },
        "to": {
          "type": "string",
          "format": "date"
        },
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/get-session-roll": {
    "parameters": {
      "sessionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/record-session-roll": {
    "parameters": {
      "sessionId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsRecordSessionRollRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "expectedUpdatedAt",
              "entries"
            ],
            "properties": {
              "expectedUpdatedAt": {
                "type": [
                  "string",
                  "null"
                ],
                "format": "date-time"
              },
              "entries": {
                "type": "array",
                "maxItems": 200,
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "studentId",
                    "status"
                  ],
                  "properties": {
                    "studentId": {
                      "type": "string",
                      "pattern": "^[a-z0-9]{24}$"
                    },
                    "status": {
                      "type": "string",
                      "enum": [
                        "PRESENT",
                        "LATE",
                        "ABSENT",
                        "EXCUSED"
                      ]
                    },
                    "absenceReason": {
                      "enum": [
                        "SICK",
                        "FAMILY",
                        "APPOINTMENT",
                        "TRAVEL",
                        "OTHER",
                        null
                      ]
                    },
                    "note": {
                      "type": [
                        "string",
                        "null"
                      ],
                      "maxLength": 200
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  "lms/list-own-attendance": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/create-family-enrolment": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsCreateFamilyEnrolmentRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "guardian",
              "campus",
              "children",
              "privacyNoticeVersion"
            ],
            "properties": {
              "guardian": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "firstName",
                  "lastName",
                  "email",
                  "relationship"
                ],
                "properties": {
                  "firstName": {
                    "type": "string",
                    "maxLength": 120
                  },
                  "lastName": {
                    "type": "string",
                    "maxLength": 120
                  },
                  "email": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 254
                  },
                  "phone": {
                    "type": "string",
                    "maxLength": 40
                  },
                  "relationship": {
                    "type": "string",
                    "enum": [
                      "PARENT",
                      "GUARDIAN",
                      "CARER"
                    ]
                  }
                }
              },
              "campus": {
                "type": "string",
                "pattern": "^[a-z0-9]{24}$"
              },
              "privacyNoticeVersion": {
                "type": "string",
                "maxLength": 40
              },
              "children": {
                "type": "array",
                "minItems": 1,
                "maxItems": 6,
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "firstName",
                    "lastName",
                    "dateOfBirth",
                    "yearLevel",
                    "consents"
                  ],
                  "properties": {
                    "firstName": {
                      "type": "string",
                      "maxLength": 120
                    },
                    "lastName": {
                      "type": "string",
                      "maxLength": 120
                    },
                    "email": {
                      "type": "string",
                      "format": "email",
                      "maxLength": 254
                    },
                    "dateOfBirth": {
                      "type": "string",
                      "format": "date"
                    },
                    "yearLevel": {
                      "type": "string",
                      "enum": [
                        "Y1",
                        "Y2",
                        "Y3",
                        "Y4",
                        "Y5",
                        "Y6",
                        "Y7",
                        "Y8",
                        "Y9",
                        "Y10",
                        "Y11",
                        "Y12"
                      ]
                    },
                    "daySchool": {
                      "type": "string",
                      "maxLength": 120
                    },
                    "subjects": {
                      "type": "array",
                      "maxItems": 10,
                      "items": {
                        "type": "string",
                        "pattern": "^[a-z0-9]{24}$"
                      }
                    },
                    "consents": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": [
                        "AI_MARKING",
                        "MEDIA",
                        "COMMUNICATION"
                      ],
                      "properties": {
                        "AI_MARKING": {
                          "type": "boolean"
                        },
                        "MEDIA": {
                          "type": "boolean"
                        },
                        "COMMUNICATION": {
                          "type": "boolean"
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  "lms/list-children": {
    "parameters": {},
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/list-child-sessions": {
    "parameters": {
      "studentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "from",
        "to"
      ],
      "properties": {
        "from": {
          "type": "string",
          "format": "date"
        },
        "to": {
          "type": "string",
          "format": "date"
        }
      }
    },
    "request": null
  },
  "lms/get-child-work": {
    "parameters": {
      "studentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/list-child-results": {
    "parameters": {
      "studentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        }
      }
    },
    "request": null
  },
  "lms/list-child-attendance": {
    "parameters": {
      "studentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "page": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "pageSize": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "classId": {
          "type": "string",
          "pattern": "^[a-z0-9]{24}$"
        }
      }
    },
    "request": null
  },
  "lms/get-child-progress": {
    "parameters": {
      "studentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/get-child-consents": {
    "parameters": {
      "studentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": null
  },
  "lms/record-child-consents": {
    "parameters": {
      "studentId": {
        "type": "string",
        "pattern": "^[a-z0-9]{24}$"
      }
    },
    "query": {
      "type": "object",
      "additionalProperties": false,
      "properties": {}
    },
    "request": {
      "name": "LmsRecordChildConsentsRequest",
      "schema": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "data"
        ],
        "properties": {
          "data": {
            "type": "object",
            "additionalProperties": false,
            "minProperties": 1,
            "properties": {
              "AI_MARKING": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "status",
                  "expectedUpdatedAt"
                ],
                "properties": {
                  "status": {
                    "type": "string",
                    "enum": [
                      "GIVEN",
                      "WITHDRAWN"
                    ]
                  },
                  "expectedUpdatedAt": {
                    "type": [
                      "string",
                      "null"
                    ],
                    "format": "date-time"
                  }
                }
              },
              "MEDIA": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "status",
                  "expectedUpdatedAt"
                ],
                "properties": {
                  "status": {
                    "type": "string",
                    "enum": [
                      "GIVEN",
                      "WITHDRAWN"
                    ]
                  },
                  "expectedUpdatedAt": {
                    "type": [
                      "string",
                      "null"
                    ],
                    "format": "date-time"
                  }
                }
              },
              "COMMUNICATION": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "status",
                  "expectedUpdatedAt"
                ],
                "properties": {
                  "status": {
                    "type": "string",
                    "enum": [
                      "GIVEN",
                      "WITHDRAWN"
                    ]
                  },
                  "expectedUpdatedAt": {
                    "type": [
                      "string",
                      "null"
                    ],
                    "format": "date-time"
                  }
                }
              }
            }
          }
        }
      }
    }
  }
};
