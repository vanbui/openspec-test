import type { Schema, Struct } from '@strapi/strapi';

export interface AdminApiToken extends Struct.CollectionTypeSchema {
  collectionName: 'strapi_api_tokens';
  info: {
    description: '';
    displayName: 'Api Token';
    name: 'Api Token';
    pluralName: 'api-tokens';
    singularName: 'api-token';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    accessKey: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    adminPermissions: Schema.Attribute.Relation<
      'oneToMany',
      'admin::permission'
    >;
    adminUserOwner: Schema.Attribute.Relation<'manyToOne', 'admin::user'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }> &
      Schema.Attribute.DefaultTo<''>;
    encryptedKey: Schema.Attribute.Text &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    expiresAt: Schema.Attribute.DateTime;
    kind: Schema.Attribute.Enumeration<['content-api', 'admin']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'content-api'>;
    lastUsedAt: Schema.Attribute.DateTime;
    lifespan: Schema.Attribute.BigInteger;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<'oneToMany', 'admin::api-token'> &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    permissions: Schema.Attribute.Relation<
      'oneToMany',
      'admin::api-token-permission'
    >;
    publishedAt: Schema.Attribute.DateTime;
    type: Schema.Attribute.Enumeration<['read-only', 'full-access', 'custom']> &
      Schema.Attribute.DefaultTo<'read-only'>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface AdminApiTokenPermission extends Struct.CollectionTypeSchema {
  collectionName: 'strapi_api_token_permissions';
  info: {
    description: '';
    displayName: 'API Token Permission';
    name: 'API Token Permission';
    pluralName: 'api-token-permissions';
    singularName: 'api-token-permission';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    action: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'admin::api-token-permission'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    token: Schema.Attribute.Relation<'manyToOne', 'admin::api-token'>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface AdminAuditLog extends Struct.CollectionTypeSchema {
  collectionName: 'strapi_audit_logs';
  info: {
    displayName: 'Audit Log';
    pluralName: 'audit-logs';
    singularName: 'audit-log';
  };
  options: {
    draftAndPublish: false;
    timestamps: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    action: Schema.Attribute.String & Schema.Attribute.Required;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    date: Schema.Attribute.DateTime & Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<'oneToMany', 'admin::audit-log'> &
      Schema.Attribute.Private;
    payload: Schema.Attribute.JSON;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    user: Schema.Attribute.Relation<'oneToOne', 'admin::user'>;
  };
}

export interface AdminPermission extends Struct.CollectionTypeSchema {
  collectionName: 'admin_permissions';
  info: {
    description: '';
    displayName: 'Permission';
    name: 'Permission';
    pluralName: 'permissions';
    singularName: 'permission';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    action: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    actionParameters: Schema.Attribute.JSON & Schema.Attribute.DefaultTo<{}>;
    apiToken: Schema.Attribute.Relation<'manyToOne', 'admin::api-token'>;
    conditions: Schema.Attribute.JSON & Schema.Attribute.DefaultTo<[]>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<'oneToMany', 'admin::permission'> &
      Schema.Attribute.Private;
    properties: Schema.Attribute.JSON & Schema.Attribute.DefaultTo<{}>;
    publishedAt: Schema.Attribute.DateTime;
    role: Schema.Attribute.Relation<'manyToOne', 'admin::role'>;
    subject: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface AdminRole extends Struct.CollectionTypeSchema {
  collectionName: 'admin_roles';
  info: {
    description: '';
    displayName: 'Role';
    name: 'Role';
    pluralName: 'roles';
    singularName: 'role';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    code: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.String;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<'oneToMany', 'admin::role'> &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    permissions: Schema.Attribute.Relation<'oneToMany', 'admin::permission'>;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    users: Schema.Attribute.Relation<'manyToMany', 'admin::user'>;
  };
}

export interface AdminSession extends Struct.CollectionTypeSchema {
  collectionName: 'strapi_sessions';
  info: {
    description: 'Session Manager storage';
    displayName: 'Session';
    name: 'Session';
    pluralName: 'sessions';
    singularName: 'session';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
    i18n: {
      localized: false;
    };
  };
  attributes: {
    absoluteExpiresAt: Schema.Attribute.DateTime & Schema.Attribute.Private;
    childId: Schema.Attribute.String & Schema.Attribute.Private;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    deviceId: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    expiresAt: Schema.Attribute.DateTime &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<'oneToMany', 'admin::session'> &
      Schema.Attribute.Private;
    metadata: Schema.Attribute.JSON & Schema.Attribute.Private;
    origin: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    sessionId: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.Unique;
    status: Schema.Attribute.String & Schema.Attribute.Private;
    type: Schema.Attribute.String & Schema.Attribute.Private;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    userId: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
  };
}

export interface AdminTransferToken extends Struct.CollectionTypeSchema {
  collectionName: 'strapi_transfer_tokens';
  info: {
    description: '';
    displayName: 'Transfer Token';
    name: 'Transfer Token';
    pluralName: 'transfer-tokens';
    singularName: 'transfer-token';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    accessKey: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }> &
      Schema.Attribute.DefaultTo<''>;
    expiresAt: Schema.Attribute.DateTime;
    lastUsedAt: Schema.Attribute.DateTime;
    lifespan: Schema.Attribute.BigInteger;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'admin::transfer-token'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    permissions: Schema.Attribute.Relation<
      'oneToMany',
      'admin::transfer-token-permission'
    >;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface AdminTransferTokenPermission
  extends Struct.CollectionTypeSchema {
  collectionName: 'strapi_transfer_token_permissions';
  info: {
    description: '';
    displayName: 'Transfer Token Permission';
    name: 'Transfer Token Permission';
    pluralName: 'transfer-token-permissions';
    singularName: 'transfer-token-permission';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    action: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'admin::transfer-token-permission'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    token: Schema.Attribute.Relation<'manyToOne', 'admin::transfer-token'>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface AdminUser extends Struct.CollectionTypeSchema {
  collectionName: 'admin_users';
  info: {
    description: '';
    displayName: 'User';
    name: 'User';
    pluralName: 'users';
    singularName: 'user';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    apiTokens: Schema.Attribute.Relation<'oneToMany', 'admin::api-token'> &
      Schema.Attribute.Private;
    blocked: Schema.Attribute.Boolean &
      Schema.Attribute.Private &
      Schema.Attribute.DefaultTo<false>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    email: Schema.Attribute.Email &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 6;
      }>;
    firstname: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    isActive: Schema.Attribute.Boolean &
      Schema.Attribute.Private &
      Schema.Attribute.DefaultTo<false>;
    lastname: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<'oneToMany', 'admin::user'> &
      Schema.Attribute.Private;
    password: Schema.Attribute.Password &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 6;
      }>;
    preferedLanguage: Schema.Attribute.String;
    publishedAt: Schema.Attribute.DateTime;
    registrationToken: Schema.Attribute.String & Schema.Attribute.Private;
    resetPasswordToken: Schema.Attribute.String & Schema.Attribute.Private;
    resetPasswordTokenExpiresAt: Schema.Attribute.DateTime &
      Schema.Attribute.Private;
    roles: Schema.Attribute.Relation<'manyToMany', 'admin::role'> &
      Schema.Attribute.Private;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    username: Schema.Attribute.String;
  };
}

export interface ApiApplicationApplication extends Struct.CollectionTypeSchema {
  collectionName: 'idambox_applications';
  info: {
    description: 'IdamBox platform application module';
    displayName: 'Application';
    pluralName: 'applications';
    singularName: 'application';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    applicationStatus: Schema.Attribute.Enumeration<['active', 'inactive']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'active'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    functions: Schema.Attribute.Relation<'oneToMany', 'api::function.function'>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::application.application'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    publishedAt: Schema.Attribute.DateTime;
    slug: Schema.Attribute.UID<'name'> & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmAiRunCsrmAiRun extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_ai_runs';
  info: {
    displayName: 'CSRM AI Run';
    pluralName: 'csrm-ai-runs';
    singularName: 'csrm-ai-run';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    assessmentRequest: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-request.csrm-assessment-request'
    >;
    attempt: Schema.Attribute.Integer;
    completedAt: Schema.Attribute.DateTime;
    contextSummary: Schema.Attribute.JSON;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    decisions: Schema.Attribute.JSON;
    failureCode: Schema.Attribute.String;
    failureMessage: Schema.Attribute.String;
    initiatedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    instruction: Schema.Attribute.Text;
    jobId: Schema.Attribute.String;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-ai-run.csrm-ai-run'
    > &
      Schema.Attribute.Private;
    operation: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    proposal: Schema.Attribute.JSON;
    providerName: Schema.Attribute.String & Schema.Attribute.Required;
    providerVersion: Schema.Attribute.String & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    questionnaire: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-questionnaire.csrm-questionnaire'
    >;
    risk: Schema.Attribute.Relation<'manyToOne', 'api::csrm-risk.csrm-risk'>;
    startedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    status: Schema.Attribute.Enumeration<
      ['running', 'completed', 'failed', 'interrupted']
    > &
      Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmAssessmentRequestCsrmAssessmentRequest
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_assessment_requests';
  info: {
    description: 'Cyber security risk management assessment request';
    displayName: 'CSRM Assessment Request';
    pluralName: 'csrm-assessment-requests';
    singularName: 'csrm-assessment-request';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessment: Schema.Attribute.Relation<
      'oneToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    assessmentType: Schema.Attribute.Enumeration<['BAU', 'Project', 'Other']>;
    assignedAnalyst: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Private;
    assignedAt: Schema.Attribute.DateTime & Schema.Attribute.Private;
    assignedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Private;
    assignmentLog: Schema.Attribute.JSON & Schema.Attribute.Private;
    businessCriticality: Schema.Attribute.Enumeration<
      ['Low', 'Moderate', 'High', 'Critical']
    >;
    businessPurpose: Schema.Attribute.Text;
    businessUnit: Schema.Attribute.String;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    division: Schema.Attribute.String;
    dueDate: Schema.Attribute.Date;
    informationAssets: Schema.Attribute.Relation<
      'manyToMany',
      'api::csrm-information-asset.csrm-information-asset'
    >;
    informationSystems: Schema.Attribute.Relation<
      'manyToMany',
      'api::csrm-information-system.csrm-information-system'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-assessment-request.csrm-assessment-request'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    questionnaire: Schema.Attribute.Relation<
      'oneToOne',
      'api::csrm-questionnaire.csrm-questionnaire'
    >;
    regulatoryRequirements: Schema.Attribute.Text;
    requestNumber: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    requestor: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    requestStatus: Schema.Attribute.Enumeration<
      [
        'draft',
        'submitted',
        'questionnaire-in-progress',
        'risk-assessment-drafted',
        'under-review',
        'approved',
        'closed',
      ]
    > &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'draft'>;
    revertedAt: Schema.Attribute.DateTime;
    revertedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    revertReason: Schema.Attribute.Text;
    sponsor: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    submittedDate: Schema.Attribute.DateTime;
    thirdPartyDetails: Schema.Attribute.Text;
    thirdPartyInvolvement: Schema.Attribute.Boolean;
    title: Schema.Attribute.String & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmAssessmentRoundCsrmAssessmentRound
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_assessment_rounds';
  info: {
    description: 'One numbered round of an assessment (Phase 17, docs/contract-gaps/phase-17-response-rounds.md): who opened and closed it, when, and with what message. Written only by the open and close operations.';
    displayName: 'CSRM Assessment Round';
    pluralName: 'csrm-assessment-rounds';
    singularName: 'csrm-assessment-round';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    closedAt: Schema.Attribute.DateTime;
    closedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    closedByParts: Schema.Attribute.JSON;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    criteria: Schema.Attribute.JSON;
    kind: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-assessment-round.csrm-assessment-round'
    > &
      Schema.Attribute.Private;
    message: Schema.Attribute.Text &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 2000;
      }>;
    number: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      >;
    openedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    openedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    outcome: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    outcomeReason: Schema.Attribute.Text &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 2000;
      }>;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmAssessmentCsrmAssessment
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_assessments';
  info: {
    description: 'Risk assessment generated from a CSRM assessment request';
    displayName: 'CSRM Assessment';
    pluralName: 'csrm-assessments';
    singularName: 'csrm-assessment';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    aiProvenance: Schema.Attribute.JSON;
    approvalDate: Schema.Attribute.DateTime;
    approvedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    assessmentDate: Schema.Attribute.DateTime;
    assessmentNumber: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    assessmentRequest: Schema.Attribute.Relation<
      'oneToOne',
      'api::csrm-assessment-request.csrm-assessment-request'
    >;
    assessmentStatus: Schema.Attribute.Enumeration<
      ['draft', 'in-review', 'approved', 'closed']
    > &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'draft'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    generatedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    generatedDate: Schema.Attribute.DateTime;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-assessment.csrm-assessment'
    > &
      Schema.Attribute.Private;
    nextReviewDate: Schema.Attribute.Date;
    overallControlEffectiveness: Schema.Attribute.Enumeration<
      ['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed']
    >;
    overallRating: Schema.Attribute.String;
    overallRiskRationale: Schema.Attribute.Text;
    peerApprovalRequestedAt: Schema.Attribute.DateTime;
    peerApprovedAt: Schema.Attribute.DateTime;
    peerApprovedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    peerApprover: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    providerName: Schema.Attribute.String;
    providerVersion: Schema.Attribute.String;
    publishedAt: Schema.Attribute.DateTime;
    recommendationsSummary: Schema.Attribute.Text;
    reviewedAt: Schema.Attribute.DateTime;
    reviewedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    reviewLog: Schema.Attribute.JSON;
    reviewWithdrawnAt: Schema.Attribute.DateTime;
    reviewWithdrawnBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    risks: Schema.Attribute.Relation<'oneToMany', 'api::csrm-risk.csrm-risk'>;
    sharedWithParticipantsAt: Schema.Attribute.DateTime &
      Schema.Attribute.Private;
    sharedWithParticipantsBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Private;
    summary: Schema.Attribute.Text;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmBusinessUnitCsrmBusinessUnit
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_business_units';
  info: {
    description: "One business unit within a division on the Admin's request list, with its position, whether it is active and whether it was retired with its division (Phase 22, docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md); hidden from the admin panel and written only by the list operations.";
    displayName: 'CSRM Business Unit';
    pluralName: 'csrm-business-units';
    singularName: 'csrm-business-unit';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    division: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-division.csrm-division'
    >;
    isActive: Schema.Attribute.Boolean &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<true>;
    label: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 100;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-business-unit.csrm-business-unit'
    > &
      Schema.Attribute.Private;
    position: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      >;
    publishedAt: Schema.Attribute.DateTime;
    retiredWithDivision: Schema.Attribute.Boolean &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<false>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmConfigurationChangeCsrmConfigurationChange
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_configuration_changes';
  info: {
    description: "One append-only change log entry for a configuration, list, reference data, shared view or role change: who or what made it, the subject, the action and each field's old and new value (Phase 22, docs/contract-gaps/phase-22-configuration-and-change-log.md); hidden from the admin panel and never updated or deleted.";
    displayName: 'CSRM Configuration Change';
    pluralName: 'csrm-configuration-changes';
    singularName: 'csrm-configuration-change';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    action: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    actor: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    actorLabel: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    area: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    batchId: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    changes: Schema.Attribute.JSON & Schema.Attribute.Required;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-configuration-change.csrm-configuration-change'
    > &
      Schema.Attribute.Private;
    origin: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    originDetail: Schema.Attribute.JSON;
    publishedAt: Schema.Attribute.DateTime;
    reason: Schema.Attribute.Text &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 500;
      }>;
    subjectLabel: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    subjectRef: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 80;
      }>;
    subjectType: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmConfigurationSettingCsrmConfigurationSetting
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_configuration_settings';
  info: {
    description: 'One Admin-governed CSRM setting, its current closed value and version, and who changed it when (Phase 22, docs/contract-gaps/phase-22-configuration-and-change-log.md); hidden from the admin panel and written only by the configuration operations.';
    displayName: 'CSRM Configuration Setting';
    pluralName: 'csrm-configuration-settings';
    singularName: 'csrm-configuration-setting';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    changedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    changedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    key: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 40;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-configuration-setting.csrm-configuration-setting'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    value: Schema.Attribute.JSON & Schema.Attribute.Required;
    version: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      >;
  };
}

export interface ApiCsrmContestPointCsrmContestEntry
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_contest_entries';
  info: {
    description: 'One act on one contest point (Phase 17.2, docs/contract-gaps/phase-17.2-contest-points.md): a reply, an answer, a resolution, a withdrawal or an undo, with its author and parts. Append-only; written only by the contest operations, never updated and never by a core route.';
    displayName: 'CSRM Contest Entry';
    pluralName: 'csrm-contest-entries';
    singularName: 'csrm-contest-entry';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    answerOutcome: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 16;
      }>;
    author: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    authorParts: Schema.Attribute.JSON;
    body: Schema.Attribute.Text;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    kind: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-contest-point.csrm-contest-entry'
    > &
      Schema.Attribute.Private;
    point: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-contest-point.csrm-contest-point'
    >;
    postedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    sequence: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    viaUndo: Schema.Attribute.Boolean & Schema.Attribute.DefaultTo<false>;
  };
}

export interface ApiCsrmContestPointCsrmContestPoint
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_contest_points';
  info: {
    description: "One point a participant contests in an assessment's acceptance round (Phase 17.2, docs/contract-gaps/phase-17.2-contest-points.md): its target, the target's snapshot as the raiser's projection showed it, and why. Created only by raising; its cached status is the only attribute written after creation, never by a core route.";
    displayName: 'CSRM Contest Point';
    pluralName: 'csrm-contest-points';
    singularName: 'csrm-contest-point';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    controlImplementation: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-control-implementation.csrm-control-implementation'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    followsUp: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-contest-point.csrm-contest-point'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-contest-point.csrm-contest-point'
    > &
      Schema.Attribute.Private;
    number: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      >;
    publishedAt: Schema.Attribute.DateTime;
    raisedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    raisedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    raiserParts: Schema.Attribute.JSON;
    reason: Schema.Attribute.Text & Schema.Attribute.Required;
    risk: Schema.Attribute.Relation<'manyToOne', 'api::csrm-risk.csrm-risk'>;
    round: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-round.csrm-assessment-round'
    >;
    status: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    targetField: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    targetKind: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    targetSnapshot: Schema.Attribute.JSON & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmControlImplementationCsrmControlImplementation
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_control_implementations';
  info: {
    description: 'Implementation of a CSRM control for a particular risk';
    displayName: 'CSRM Control Implementation';
    pluralName: 'csrm-control-implementations';
    singularName: 'csrm-control-implementation';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    control: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-control.csrm-control'
    > &
      Schema.Attribute.Required;
    controlOwner: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    controlStatus: Schema.Attribute.Enumeration<
      ['Existing', 'Planned', 'Implemented', 'Retired']
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    effectivenessRating: Schema.Attribute.Enumeration<
      ['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed']
    >;
    evidence: Schema.Attribute.Text;
    implementationDueDate: Schema.Attribute.Date;
    implementedDate: Schema.Attribute.Date;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-control-implementation.csrm-control-implementation'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    reviewDate: Schema.Attribute.Date;
    risk: Schema.Attribute.Relation<'manyToOne', 'api::csrm-risk.csrm-risk'> &
      Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmControlCsrmControl extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_controls';
  info: {
    description: 'Reusable CSRM control definition';
    displayName: 'CSRM Control';
    pluralName: 'csrm-controls';
    singularName: 'csrm-control';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    controlNumber: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    controlReference: Schema.Attribute.String;
    controlType: Schema.Attribute.Enumeration<
      ['Preventive', 'Detective', 'Corrective', 'Compensating']
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    framework: Schema.Attribute.String & Schema.Attribute.Required;
    frameworkSource: Schema.Attribute.String;
    frameworkVersion: Schema.Attribute.String;
    implementations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-control-implementation.csrm-control-implementation'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-control.csrm-control'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    sourceData: Schema.Attribute.JSON;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmDivisionCsrmDivision
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_divisions';
  info: {
    description: "One division on the Admin's request list, with its position and whether it is active (Phase 22, docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md); hidden from the admin panel and written only by the list operations.";
    displayName: 'CSRM Division';
    pluralName: 'csrm-divisions';
    singularName: 'csrm-division';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    isActive: Schema.Attribute.Boolean &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<true>;
    label: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 100;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-division.csrm-division'
    > &
      Schema.Attribute.Private;
    position: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      >;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmInformationAssetCsrmInformationAsset
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_information_assets';
  info: {
    description: 'Information asset included in a CSRM assessment request';
    displayName: 'CSRM Information Asset';
    pluralName: 'csrm-information-assets';
    singularName: 'csrm-information-asset';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessmentRequests: Schema.Attribute.Relation<
      'manyToMany',
      'api::csrm-assessment-request.csrm-assessment-request'
    >;
    availabilityRating: Schema.Attribute.String;
    comments: Schema.Attribute.Text;
    confidentialityRating: Schema.Attribute.String;
    containsCreditCardData: Schema.Attribute.Boolean &
      Schema.Attribute.DefaultTo<false>;
    containsLegalData: Schema.Attribute.Boolean &
      Schema.Attribute.DefaultTo<false>;
    containsPersonalData: Schema.Attribute.Boolean &
      Schema.Attribute.DefaultTo<false>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    dataClassification: Schema.Attribute.Enumeration<
      ['Public', 'Internal', 'Restricted', 'Critical Infrastructure Sensitive']
    >;
    description: Schema.Attribute.Text;
    integrityRating: Schema.Attribute.String;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-information-asset.csrm-information-asset'
    > &
      Schema.Attribute.Private;
    location: Schema.Attribute.String;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    owner: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    publishedAt: Schema.Attribute.DateTime;
    type: Schema.Attribute.String;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmInformationSystemCsrmInformationSystem
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_information_systems';
  info: {
    description: 'Information system included in a CSRM assessment request';
    displayName: 'CSRM Information System';
    pluralName: 'csrm-information-systems';
    singularName: 'csrm-information-system';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessmentRequests: Schema.Attribute.Relation<
      'manyToMany',
      'api::csrm-assessment-request.csrm-assessment-request'
    >;
    businessCriticality: Schema.Attribute.String;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    deploymentModel: Schema.Attribute.Enumeration<['On-prem', 'Cloud', 'SaaS']>;
    description: Schema.Attribute.Text;
    environment: Schema.Attribute.Enumeration<['Production', 'Non-production']>;
    externalAccessRequired: Schema.Attribute.Boolean &
      Schema.Attribute.DefaultTo<false>;
    hostingLocation: Schema.Attribute.String;
    internetFacing: Schema.Attribute.Boolean &
      Schema.Attribute.DefaultTo<false>;
    lifecycleState: Schema.Attribute.Enumeration<
      ['New', 'Changed', 'Existing', 'Decommissioning']
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-information-system.csrm-information-system'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    owner: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    publishedAt: Schema.Attribute.DateTime;
    systemType: Schema.Attribute.String;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmNotificationCsrmNotification
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_notifications';
  info: {
    description: 'One person told, in one part, that work moved on a record (Phase 19.1, docs/contract-gaps/phase-19.1-notifications.md). Worded, linked and checked for readability at read time; written only by the notification service.';
    displayName: 'CSRM Notification';
    pluralName: 'csrm-notifications';
    singularName: 'csrm-notification';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    assessmentRequest: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-request.csrm-assessment-request'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    facts: Schema.Attribute.JSON;
    kind: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-notification.csrm-notification'
    > &
      Schema.Attribute.Private;
    notifiedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    questionnaire: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-questionnaire.csrm-questionnaire'
    >;
    readAt: Schema.Attribute.DateTime;
    recipient: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    recipientPart: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    risk: Schema.Attribute.Relation<'manyToOne', 'api::csrm-risk.csrm-risk'>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmQuestionCsrmQuestion
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_questions';
  info: {
    description: 'Question and answer within a CSRM questionnaire';
    displayName: 'CSRM Question';
    pluralName: 'csrm-questions';
    singularName: 'csrm-question';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    answer: Schema.Attribute.JSON;
    answerType: Schema.Attribute.Enumeration<
      [
        'Text',
        'Long text',
        'Boolean',
        'Single select',
        'Multi select',
        'Date',
        'File upload',
      ]
    > &
      Schema.Attribute.Required;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    helpText: Schema.Attribute.Text;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-question.csrm-question'
    > &
      Schema.Attribute.Private;
    options: Schema.Attribute.JSON;
    order: Schema.Attribute.Integer;
    publishedAt: Schema.Attribute.DateTime;
    questionnaire: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-questionnaire.csrm-questionnaire'
    >;
    questionText: Schema.Attribute.Text & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmQuestionnaireCsrmQuestionnaire
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_questionnaires';
  info: {
    description: 'Questionnaire attached to a CSRM assessment request';
    displayName: 'CSRM Questionnaire';
    pluralName: 'csrm-questionnaires';
    singularName: 'csrm-questionnaire';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessmentRequest: Schema.Attribute.Relation<
      'oneToOne',
      'api::csrm-assessment-request.csrm-assessment-request'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    generatedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    generatedDate: Schema.Attribute.DateTime;
    governanceLog: Schema.Attribute.JSON;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-questionnaire.csrm-questionnaire'
    > &
      Schema.Attribute.Private;
    providerName: Schema.Attribute.String;
    providerVersion: Schema.Attribute.String;
    publishedAt: Schema.Attribute.DateTime;
    questionnaireNumber: Schema.Attribute.String & Schema.Attribute.Unique;
    questions: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-question.csrm-question'
    >;
    releasedAt: Schema.Attribute.DateTime;
    releasedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    revertedAt: Schema.Attribute.DateTime;
    revertedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    revertReason: Schema.Attribute.Text;
    title: Schema.Attribute.String & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmReminderDeliveryCsrmReminderDelivery
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_reminder_deliveries';
  info: {
    description: 'One reminder per recipient per period, claimed exactly once through its unique reminder key, with its email delivery state (Phase 20, docs/contract-gaps/phase-20-reminders-and-email.md).';
    displayName: 'CSRM Reminder Delivery';
    pluralName: 'csrm-reminder-deliveries';
    singularName: 'csrm-reminder-delivery';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    emailAttempts: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      > &
      Schema.Attribute.DefaultTo<0>;
    emailErrorCode: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    emailLastAttemptAt: Schema.Attribute.DateTime;
    emailSentAt: Schema.Attribute.DateTime;
    emailSkipReason: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    emailStatus: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 16;
      }>;
    kind: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-reminder-delivery.csrm-reminder-delivery'
    > &
      Schema.Attribute.Private;
    notification: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-notification.csrm-notification'
    >;
    periodKey: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    publishedAt: Schema.Attribute.DateTime;
    recipient: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    reminderKey: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    risk: Schema.Attribute.Relation<'manyToOne', 'api::csrm-risk.csrm-risk'>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmRequestAttachmentCsrmRequestAttachment
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_request_attachments';
  info: {
    description: 'A supporting file attached to an assessment request by its requestor or a Security Analyst, screened, scanned and stored privately (Phase 14, docs/contract-gaps/phase-14-request-attachments.md).';
    displayName: 'CSRM Request Attachment';
    pluralName: 'csrm-request-attachments';
    singularName: 'csrm-request-attachment';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    aiText: Schema.Attribute.Text & Schema.Attribute.Private;
    aiTextFacts: Schema.Attribute.JSON;
    aiTextIncluded: Schema.Attribute.Boolean &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<false>;
    assessmentRequest: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-request.csrm-assessment-request'
    >;
    byteSize: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          max: 26214400;
          min: 1;
        },
        number
      >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    eventLog: Schema.Attribute.JSON;
    file: Schema.Attribute.Media<'files' | 'images'> & Schema.Attribute.Private;
    fileName: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
        minLength: 1;
      }>;
    fileType: Schema.Attribute.Enumeration<
      ['pdf', 'docx', 'xlsx', 'pptx', 'csv', 'txt', 'png', 'jpeg']
    > &
      Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-request-attachment.csrm-request-attachment'
    > &
      Schema.Attribute.Private;
    note: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-request-note.csrm-request-note'
    >;
    publishedAt: Schema.Attribute.DateTime;
    removedAt: Schema.Attribute.DateTime;
    removedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    scanAttempts: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      > &
      Schema.Attribute.DefaultTo<0>;
    scanCheckedAt: Schema.Attribute.DateTime;
    scanDetection: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 128;
      }>;
    scanEngine: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    scanStatus: Schema.Attribute.Enumeration<['pending', 'clean', 'blocked']> &
      Schema.Attribute.Required;
    sha256: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
        minLength: 64;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    uploadedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    uploadedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    uploaderPart: Schema.Attribute.Enumeration<
      ['requestor', 'security-analyst']
    > &
      Schema.Attribute.Required;
  };
}

export interface ApiCsrmRequestNoteCsrmRequestNote
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_request_notes';
  info: {
    description: 'An attributed, append-only, plain-text note on an assessment request (Phase 13, docs/contract-gaps/phase-13-request-notes.md).';
    displayName: 'CSRM Request Note';
    pluralName: 'csrm-request-notes';
    singularName: 'csrm-request-note';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    aiInputLog: Schema.Attribute.JSON;
    assessmentRequest: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-request.csrm-assessment-request'
    >;
    author: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    authorPart: Schema.Attribute.Enumeration<
      ['requestor', 'security-analyst']
    > &
      Schema.Attribute.Required;
    body: Schema.Attribute.Text & Schema.Attribute.Required;
    changesAiInputs: Schema.Attribute.Boolean &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<false>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-request-note.csrm-request-note'
    > &
      Schema.Attribute.Private;
    postedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    sequence: Schema.Attribute.Integer & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmRequestNoteCsrmRequestNoteReadState
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_request_note_read_states';
  info: {
    description: "One person's read state of one request's notes, by note sequence (Phase 13, docs/contract-gaps/phase-13-request-notes.md).";
    displayName: 'CSRM Request Note Read State';
    pluralName: 'csrm-request-note-read-states';
    singularName: 'csrm-request-note-read-state';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessmentRequest: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-request.csrm-assessment-request'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    lastReadAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    lastReadSequence: Schema.Attribute.Integer & Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-request-note.csrm-request-note-read-state'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    reader: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmResponseItemCsrmResponseItem
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_response_items';
  info: {
    description: 'One proposal of a submitted response (Phase 17, docs/contract-gaps/phase-17-response-rounds.md). Created only at submission, from the validated draft, and never edited afterwards except for its decision facts.';
    displayName: 'CSRM Response Item';
    pluralName: 'csrm-response-items';
    singularName: 'csrm-response-item';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    acceptedFingerprint: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 128;
      }>;
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    controlImplementation: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-control-implementation.csrm-control-implementation'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    decidedAt: Schema.Attribute.DateTime;
    decidedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    decidedValues: Schema.Attribute.JSON;
    decision: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    decisionLog: Schema.Attribute.JSON;
    decisionReason: Schema.Attribute.Text &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 500;
      }>;
    kind: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-response-item.csrm-response-item'
    > &
      Schema.Attribute.Private;
    position: Schema.Attribute.Integer & Schema.Attribute.Required;
    proposal: Schema.Attribute.JSON & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    response: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-round-response.csrm-round-response'
    >;
    risk: Schema.Attribute.Relation<'manyToOne', 'api::csrm-risk.csrm-risk'>;
    round: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-round.csrm-assessment-round'
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmRiskDecisionCsrmRiskDecision
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_risk_decisions';
  info: {
    description: "One act on one risk in one acceptance round (Phase 17.1, docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md): a risk owner's or executive approver's decide, propose or approve, or a void. Append-only; written only by the decision, submission and withdrawal operations, never by a core route.";
    displayName: 'CSRM Risk Decision';
    pluralName: 'csrm-risk-decisions';
    singularName: 'csrm-risk-decision';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    act: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    actor: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    approves: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-risk-decision.csrm-risk-decision'
    >;
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    authority: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    choice: Schema.Attribute.Enumeration<['Accept', 'Treat']>;
    comment: Schema.Attribute.Text;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    fingerprint: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 80;
      }>;
    fingerprintVersion: Schema.Attribute.Integer;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-risk-decision.csrm-risk-decision'
    > &
      Schema.Attribute.Private;
    part: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    publishedAt: Schema.Attribute.DateTime;
    rationale: Schema.Attribute.Text;
    recordedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    residualRating: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 16;
      }>;
    reviewDate: Schema.Attribute.Date;
    revision: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      >;
    risk: Schema.Attribute.Relation<'manyToOne', 'api::csrm-risk.csrm-risk'>;
    round: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-round.csrm-assessment-round'
    >;
    snapshot: Schema.Attribute.JSON;
    supersedes: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-risk-decision.csrm-risk-decision'
    >;
    treatmentOwner: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    treatmentPlan: Schema.Attribute.Text;
    treatmentResolveDate: Schema.Attribute.Date;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    voidCause: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    voidRoundNumber: Schema.Attribute.Integer;
    voids: Schema.Attribute.JSON;
  };
}

export interface ApiCsrmRiskHistoryEventCsrmRiskHistoryEvent
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_risk_history_events';
  info: {
    description: 'One append-only record of a change to a CSRM Risk or one of its control implementations';
    displayName: 'CSRM Risk History Event';
    pluralName: 'csrm-risk-history-events';
    singularName: 'csrm-risk-history-event';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    actor: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    aiRun: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-ai-run.csrm-ai-run'
    >;
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    batchId: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    changes: Schema.Attribute.JSON;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    kind: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-risk-history-event.csrm-risk-history-event'
    > &
      Schema.Attribute.Private;
    occurredAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    proposalItem: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    publishedAt: Schema.Attribute.DateTime;
    reason: Schema.Attribute.Text;
    risk: Schema.Attribute.Relation<'manyToOne', 'api::csrm-risk.csrm-risk'>;
    sourceKind: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    undo: Schema.Attribute.Boolean & Schema.Attribute.DefaultTo<false>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmRiskTypeCsrmRiskType
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_risk_types';
  info: {
    description: 'Reusable generic risk definition for CSRM assessments';
    displayName: 'CSRM Risk Type';
    pluralName: 'csrm-risk-types';
    singularName: 'csrm-risk-type';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    applicableControls: Schema.Attribute.Relation<
      'manyToMany',
      'api::csrm-control.csrm-control'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    isActive: Schema.Attribute.Boolean &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<true>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-risk-type.csrm-risk-type'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    publishedAt: Schema.Attribute.DateTime;
    risks: Schema.Attribute.Relation<'oneToMany', 'api::csrm-risk.csrm-risk'>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmRiskCsrmRisk extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_risks';
  info: {
    description: 'Risk identified during a CSRM assessment';
    displayName: 'CSRM Risk';
    pluralName: 'csrm-risks';
    singularName: 'csrm-risk';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    acceptanceState: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    aiProvenance: Schema.Attribute.JSON;
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    closedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    closureDate: Schema.Attribute.Date;
    closureReason: Schema.Attribute.Text;
    comments: Schema.Attribute.Text;
    controlEffectiveness: Schema.Attribute.Enumeration<
      ['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed']
    >;
    controlImplementations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-control-implementation.csrm-control-implementation'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    dataClassification: Schema.Attribute.Enumeration<
      ['Public', 'Internal', 'Restricted', 'Critical Infrastructure Sensitive']
    >;
    decisionReviewDate: Schema.Attribute.Date;
    decisionReviewOutcome: Schema.Attribute.Enumeration<
      ['confirmed', 'not-confirmed']
    >;
    escalationDetails: Schema.Attribute.Text;
    executiveApprover: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    exemptionReviewDate: Schema.Attribute.DateTime;
    highestInherentConsequence: Schema.Attribute.String;
    highestResidualConsequence: Schema.Attribute.String;
    identifiedDate: Schema.Attribute.Date;
    informationAssetImpacted: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-information-asset.csrm-information-asset'
    >;
    informationSystemImpacted: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-information-system.csrm-information-system'
    >;
    inherentLikelihood: Schema.Attribute.String;
    inherentRating: Schema.Attribute.String;
    inherentRatingOverrideReason: Schema.Attribute.Text &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 500;
      }>;
    inherentRatingRationale: Schema.Attribute.Text;
    isExempted: Schema.Attribute.Boolean;
    issueStatement: Schema.Attribute.Text;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-risk.csrm-risk'
    > &
      Schema.Attribute.Private;
    potentialImpact: Schema.Attribute.Text;
    publishedAt: Schema.Attribute.DateTime;
    residualLikelihood: Schema.Attribute.String;
    residualRating: Schema.Attribute.String;
    residualRatingOverrideReason: Schema.Attribute.Text &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 500;
      }>;
    residualRatingRationale: Schema.Attribute.Text;
    riskCategory: Schema.Attribute.String;
    riskCause: Schema.Attribute.Text;
    riskCommunicationDate: Schema.Attribute.Date;
    riskNumber: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    riskOwner: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    riskStatement: Schema.Attribute.Text & Schema.Attribute.Required;
    riskSubCategory: Schema.Attribute.String;
    riskType: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-risk-type.csrm-risk-type'
    >;
    riskVelocity: Schema.Attribute.Enumeration<
      ['Low', 'Moderate', 'High', 'Very High']
    >;
    targetDate: Schema.Attribute.Date;
    treatmentAction: Schema.Attribute.Enumeration<['Accept', 'Treat']>;
    treatmentCompletedAt: Schema.Attribute.DateTime;
    treatmentCompletedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    treatmentEvidence: Schema.Attribute.Text;
    treatmentOwner: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    treatmentPlan: Schema.Attribute.Text;
    treatmentProgress: Schema.Attribute.Enumeration<
      ['Not Started', 'In Progress', 'Complete']
    >;
    treatmentResolveDate: Schema.Attribute.Date;
    treatmentStatus: Schema.Attribute.Enumeration<
      ['Not Started', 'In Progress', 'Overdue', 'Complete']
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    withdrawalReason: Schema.Attribute.Text;
    withdrawnAt: Schema.Attribute.DateTime;
    withdrawnBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
  };
}

export interface ApiCsrmRoundResponseCsrmRoundResponse
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_round_responses';
  info: {
    description: "One participant's answer in one round (Phase 17, docs/contract-gaps/phase-17-response-rounds.md). The draft is private to its author until submitted, then frozen; written only by its author's save and submit and by the open and close operations.";
    displayName: 'CSRM Round Response';
    pluralName: 'csrm-round-responses';
    singularName: 'csrm-round-response';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    carriedFromRound: Schema.Attribute.Integer;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    draft: Schema.Attribute.JSON;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-round-response.csrm-round-response'
    > &
      Schema.Attribute.Private;
    nothingToAdd: Schema.Attribute.Boolean & Schema.Attribute.DefaultTo<false>;
    partsAtOpening: Schema.Attribute.JSON;
    publishedAt: Schema.Attribute.DateTime;
    responder: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    round: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-round.csrm-assessment-round'
    >;
    savedAt: Schema.Attribute.DateTime;
    status: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    submittedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmSavedViewCsrmSavedView
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_saved_views';
  info: {
    description: "One analyst's named arrangement of a CSRM table (Phase 18, docs/contract-gaps/phase-18-saved-views.md): its view key, name, visibility and definition, owned by the analyst who created it. Written only by the saved-view operations, never by a core route.";
    displayName: 'CSRM Saved View';
    pluralName: 'csrm-saved-views';
    singularName: 'csrm-saved-view';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    definition: Schema.Attribute.JSON & Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-saved-view.csrm-saved-view'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 80;
      }>;
    owner: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    viewKey: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    visibility: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 16;
      }>;
  };
}

export interface ApiCsrmStageTransitionCsrmStageTransition
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_stage_transitions';
  info: {
    description: "One immutable row per stage a request enters (Phase 21, docs/contract-gaps/phase-21-stage-history.md): the stage, when and by whom it was entered, the act that caused it and its round. Written only by the stage recorder inside the act's transaction.";
    displayName: 'CSRM Stage Transition';
    pluralName: 'csrm-stage-transitions';
    singularName: 'csrm-stage-transition';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    cause: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    enteredAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    enteredBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-stage-transition.csrm-stage-transition'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    request: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-request.csrm-assessment-request'
    >;
    round: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment-round.csrm-assessment-round'
    >;
    sequence: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      >;
    stage: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiCsrmTreatmentEvidenceCsrmTreatmentEvidence
  extends Struct.CollectionTypeSchema {
  collectionName: 'csrm_treatment_evidence';
  info: {
    description: "One evidence file on a released risk's treatment, screened, scanned and stored privately through Phase 14's pipeline, with no AI fact (Phase 20, docs/contract-gaps/phase-20-treatment-tracking.md).";
    displayName: 'CSRM Treatment Evidence';
    pluralName: 'csrm-treatment-evidences';
    singularName: 'csrm-treatment-evidence';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessment: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-assessment.csrm-assessment'
    >;
    byteSize: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          max: 26214400;
          min: 1;
        },
        number
      >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    eventLog: Schema.Attribute.JSON;
    file: Schema.Attribute.Media<'files' | 'images'> & Schema.Attribute.Private;
    fileName: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
        minLength: 1;
      }>;
    fileType: Schema.Attribute.Enumeration<
      ['pdf', 'docx', 'xlsx', 'pptx', 'csv', 'txt', 'png', 'jpeg']
    > &
      Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::csrm-treatment-evidence.csrm-treatment-evidence'
    > &
      Schema.Attribute.Private;
    progressNote: Schema.Attribute.Relation<
      'manyToOne',
      'api::csrm-risk-history-event.csrm-risk-history-event'
    >;
    publishedAt: Schema.Attribute.DateTime;
    removedAt: Schema.Attribute.DateTime;
    removedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    risk: Schema.Attribute.Relation<'manyToOne', 'api::csrm-risk.csrm-risk'>;
    scanAttempts: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      > &
      Schema.Attribute.DefaultTo<0>;
    scanCheckedAt: Schema.Attribute.DateTime;
    scanDetection: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 128;
      }>;
    scanEngine: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    scanStatus: Schema.Attribute.Enumeration<['pending', 'clean', 'blocked']> &
      Schema.Attribute.Required;
    sha256: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
        minLength: 64;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    uploadedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    uploadedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    uploaderPart: Schema.Attribute.Enumeration<
      ['treatment-owner', 'risk-owner', 'security-analyst']
    > &
      Schema.Attribute.Required;
  };
}

export interface ApiFunctionApiFunctionApi extends Struct.CollectionTypeSchema {
  collectionName: 'idambox_function_apis';
  info: {
    description: 'API endpoint associated with an IdamBox function';
    displayName: 'FunctionApi';
    pluralName: 'function-apis';
    singularName: 'function-api';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::function-api.function-api'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    url: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface ApiFunctionFunction extends Struct.CollectionTypeSchema {
  collectionName: 'idambox_entitlements';
  info: {
    description: 'Function defined by a specific IdamBox application';
    displayName: 'Function';
    pluralName: 'functions';
    singularName: 'function';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    application: Schema.Attribute.Relation<
      'manyToOne',
      'api::application.application'
    > &
      Schema.Attribute.Required;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    functionApis: Schema.Attribute.Relation<
      'oneToMany',
      'api::function-api.function-api'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::function.function'
    > &
      Schema.Attribute.Private;
    menuPath: Schema.Attribute.Text;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    roles: Schema.Attribute.Relation<'manyToMany', 'api::role.role'>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiIdamboxJobIdamboxJob extends Struct.CollectionTypeSchema {
  collectionName: 'idambox_jobs';
  info: {
    displayName: 'IdamBox Job';
    pluralName: 'idambox-jobs';
    singularName: 'idambox-job';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    application: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    attempts: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      > &
      Schema.Attribute.DefaultTo<0>;
    completedAt: Schema.Attribute.DateTime;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    dedupeKey: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    generation: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      > &
      Schema.Attribute.DefaultTo<1>;
    idamboxUser: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    >;
    lastErrorCode: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 120;
      }>;
    leaseExpiresAt: Schema.Attribute.DateTime & Schema.Attribute.Private;
    leaseOwner: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 36;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::idambox-job.idambox-job'
    > &
      Schema.Attribute.Private;
    maxAttempts: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          max: 100;
          min: 1;
        },
        number
      > &
      Schema.Attribute.DefaultTo<10>;
    nextAttemptAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    payload: Schema.Attribute.JSON & Schema.Attribute.Private;
    payloadVersion: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      > &
      Schema.Attribute.DefaultTo<1>;
    publishedAt: Schema.Attribute.DateTime;
    scopedDedupeKey: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    status: Schema.Attribute.Enumeration<
      ['pending', 'processing', 'completed', 'cancelled', 'dead-letter']
    > &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'pending'>;
    type: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 120;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    userDocumentId: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 24;
      }>;
  };
}

export interface ApiIdamboxUserIdamboxUser extends Struct.CollectionTypeSchema {
  collectionName: 'idambox_users';
  info: {
    description: 'Product user represented inside the IdamBox platform';
    displayName: 'IdamBox User';
    pluralName: 'idambox-users';
    singularName: 'idambox-user';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    accountStatus: Schema.Attribute.Enumeration<['active', 'inactive']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'active'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    department: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    displayName: Schema.Attribute.String & Schema.Attribute.Required;
    email: Schema.Attribute.Email &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    employeeNumber: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    externalSubject: Schema.Attribute.String & Schema.Attribute.Unique;
    firstName: Schema.Attribute.String;
    grantsGeneration: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      > &
      Schema.Attribute.DefaultTo<0>;
    identitySource: Schema.Attribute.Relation<
      'manyToOne',
      'api::identity-source.identity-source'
    >;
    jobTitle: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    lastName: Schema.Attribute.String;
    lastSyncedAt: Schema.Attribute.DateTime;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Private;
    password: Schema.Attribute.Password &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 6;
      }>;
    protected: Schema.Attribute.Boolean &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<false>;
    publishedAt: Schema.Attribute.DateTime;
    roles: Schema.Attribute.Relation<'manyToMany', 'api::role.role'>;
    sourceDeletedAt: Schema.Attribute.DateTime;
    sourceExternalId: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    sourceIdentityKey: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
        minLength: 64;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    username: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
  };
}

export interface ApiIdentitySourceIdentitySource
  extends Struct.CollectionTypeSchema {
  collectionName: 'identity_sources';
  info: {
    displayName: 'Identity Source';
    pluralName: 'identity-sources';
    singularName: 'identity-source';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    lastActivityAt: Schema.Attribute.DateTime;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::identity-source.identity-source'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    publishedAt: Schema.Attribute.DateTime;
    serviceUser: Schema.Attribute.Relation<
      'oneToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required;
    sourceStatus: Schema.Attribute.Enumeration<['active', 'inactive']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'active'>;
    tokenHash: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    tokenRotatedAt: Schema.Attribute.DateTime & Schema.Attribute.Private;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsAcademicPeriodLmsAcademicPeriod
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_academic_periods';
  info: {
    description: 'A term or holiday of a school year';
    displayName: 'LMS Academic Period';
    pluralName: 'lms-academic-periods';
    singularName: 'lms-academic-period';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    classes: Schema.Attribute.Relation<'oneToMany', 'api::lms-class.lms-class'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    endDate: Schema.Attribute.DateTime;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-academic-period.lms-academic-period'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String;
    periodType: Schema.Attribute.Enumeration<['TERM', 'HOLIDAY']> &
      Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    sequence: Schema.Attribute.Integer & Schema.Attribute.Required;
    startDate: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    year: Schema.Attribute.Integer & Schema.Attribute.Required;
  };
}

export interface ApiLmsAnnouncementLmsAnnouncement
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_announcements';
  info: {
    description: 'Class announcement for an audience and time window';
    displayName: 'LMS Announcement';
    pluralName: 'lms-announcements';
    singularName: 'lms-announcement';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    body: Schema.Attribute.Text;
    classes: Schema.Attribute.Relation<
      'manyToMany',
      'api::lms-class.lms-class'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    endDate: Schema.Attribute.DateTime;
    image: Schema.Attribute.Media<'images'> & Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-announcement.lms-announcement'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    startDate: Schema.Attribute.DateTime;
    targetAudience: Schema.Attribute.Enumeration<
      ['STUDENTS', 'TUTORS', 'ALL']
    > &
      Schema.Attribute.Required;
    title: Schema.Attribute.String & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsAttendanceLmsAttendance
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_attendances';
  info: {
    description: "A Student's attendance at one session";
    displayName: 'LMS Attendance';
    pluralName: 'lms-attendances';
    singularName: 'lms-attendance';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    absenceReason: Schema.Attribute.Enumeration<
      ['SICK', 'FAMILY', 'APPOINTMENT', 'TRAVEL', 'OTHER']
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-attendance.lms-attendance'
    > &
      Schema.Attribute.Private;
    note: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 200;
      }>;
    publishedAt: Schema.Attribute.DateTime;
    recordedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    recordedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Private;
    session: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-session.lms-session'
    > &
      Schema.Attribute.Required;
    status: Schema.Attribute.Enumeration<
      ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED']
    > &
      Schema.Attribute.Required;
    student: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsCampusLmsCampus extends Struct.CollectionTypeSchema {
  collectionName: 'lms_campuses';
  info: {
    description: 'Teaching campus';
    displayName: 'LMS Campus';
    pluralName: 'lms-campuses';
    singularName: 'lms-campus';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    classes: Schema.Attribute.Relation<'oneToMany', 'api::lms-class.lms-class'>;
    code: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 32;
      }>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    learnerProfiles: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-learner-profile.lms-learner-profile'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-campus.lms-campus'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsClassRecordingLmsClassRecording
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_class_recordings';
  info: {
    description: 'Recorded class video of a module';
    displayName: 'LMS Class Recording';
    pluralName: 'lms-class-recordings';
    singularName: 'lms-class-recording';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-class-recording.lms-class-recording'
    > &
      Schema.Attribute.Private;
    module: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-module.lms-module'
    > &
      Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    title: Schema.Attribute.String & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    uploadDate: Schema.Attribute.DateTime;
    uploadStatus: Schema.Attribute.Enumeration<
      ['PENDING', 'UPLOADING', 'READY', 'FAILED']
    >;
    videoDuration: Schema.Attribute.Integer;
    videoFile: Schema.Attribute.Media<'videos'> & Schema.Attribute.Private;
    videoProviderId: Schema.Attribute.String;
    videoThumbnailUrl: Schema.Attribute.String;
  };
}

export interface ApiLmsClassLmsClass extends Struct.CollectionTypeSchema {
  collectionName: 'lms_classes';
  info: {
    description: 'A class of one subject-level in one academic period';
    displayName: 'LMS Class';
    pluralName: 'lms-classes';
    singularName: 'lms-class';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    academicPeriod: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-academic-period.lms-academic-period'
    > &
      Schema.Attribute.Required;
    announcements: Schema.Attribute.Relation<
      'manyToMany',
      'api::lms-announcement.lms-announcement'
    >;
    campus: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-campus.lms-campus'
    >;
    classDayTime: Schema.Attribute.String;
    className: Schema.Attribute.String & Schema.Attribute.Required;
    coverImage: Schema.Attribute.Media<'images' | 'files'> &
      Schema.Attribute.Private;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.String;
    endDate: Schema.Attribute.DateTime;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-class.lms-class'
    > &
      Schema.Attribute.Private;
    modules: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-module.lms-module'
    >;
    publishedAt: Schema.Attribute.DateTime;
    sessions: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-session.lms-session'
    >;
    startDate: Schema.Attribute.DateTime;
    students: Schema.Attribute.Relation<
      'manyToMany',
      'api::idambox-user.idambox-user'
    >;
    subjectLevel: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-subject-level.lms-subject-level'
    > &
      Schema.Attribute.Required;
    tutors: Schema.Attribute.Relation<
      'manyToMany',
      'api::idambox-user.idambox-user'
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    zoomLink: Schema.Attribute.String & Schema.Attribute.Private;
  };
}

export interface ApiLmsCriterionLmsCriterion
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_criteria';
  info: {
    description: 'Writing rubric criterion with scored tiers';
    displayName: 'LMS Criterion';
    pluralName: 'lms-criteria';
    singularName: 'lms-criterion';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-criterion.lms-criterion'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    tiers: Schema.Attribute.Component<'lms.rubric-tier', true> &
      Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    writingHomeworks: Schema.Attribute.Relation<
      'manyToMany',
      'api::lms-writing-homework.lms-writing-homework'
    >;
  };
}

export interface ApiLmsEnrolmentLmsEnrolment
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_enrolments';
  info: {
    description: 'Enrolment application; administrator only';
    displayName: 'LMS Enrolment';
    pluralName: 'lms-enrolments';
    singularName: 'lms-enrolment';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    academicPeriod: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-academic-period.lms-academic-period'
    >;
    campus: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-campus.lms-campus'
    >;
    childHasOwnEmail: Schema.Attribute.Boolean & Schema.Attribute.Private;
    closedAt: Schema.Attribute.DateTime;
    contactEmail: Schema.Attribute.Email &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    contactPhone: Schema.Attribute.String & Schema.Attribute.Private;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    dateOfBirth: Schema.Attribute.Date & Schema.Attribute.Private;
    daySchool: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 120;
      }>;
    decisionReason: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 500;
      }>;
    enrolmentStatus: Schema.Attribute.Enumeration<
      ['PENDING', 'APPROVED', 'REJECTED']
    > &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'PENDING'>;
    familyEnrolment: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-family-enrolment.lms-family-enrolment'
    >;
    firstName: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    guardianEmail: Schema.Attribute.String & Schema.Attribute.Private;
    guardianName: Schema.Attribute.String & Schema.Attribute.Private;
    guardianPhone: Schema.Attribute.String & Schema.Attribute.Private;
    lastName: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    lifecycleChangedAt: Schema.Attribute.DateTime;
    lifecycleStatus: Schema.Attribute.Enumeration<
      [
        'APPLICANT',
        'WAITLIST',
        'TRIAL',
        'PLACEMENT',
        'ENROLLED',
        'WITHDRAWN',
        'TRANSFERRED',
        'REJECTED',
      ]
    >;
    lmsClass: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-class.lms-class'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-enrolment.lms-enrolment'
    > &
      Schema.Attribute.Private;
    pendingContacts: Schema.Attribute.JSON & Schema.Attribute.Private;
    placementAssignment: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test-assignment.lms-online-test-assignment'
    >;
    predecessor: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-enrolment.lms-enrolment'
    >;
    provisionedUser: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    requestedConsents: Schema.Attribute.JSON & Schema.Attribute.Private;
    subjectLevel: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-subject-level.lms-subject-level'
    >;
    subjects: Schema.Attribute.Relation<
      'manyToMany',
      'api::lms-subject.lms-subject'
    >;
    trialOutcome: Schema.Attribute.Enumeration<
      ['ATTENDED', 'NO_SHOW', 'CANCELLED']
    >;
    trialSession: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-session.lms-session'
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    waitlistedAt: Schema.Attribute.DateTime;
    yearLevel: Schema.Attribute.Enumeration<
      [
        'Y1',
        'Y2',
        'Y3',
        'Y4',
        'Y5',
        'Y6',
        'Y7',
        'Y8',
        'Y9',
        'Y10',
        'Y11',
        'Y12',
      ]
    >;
  };
}

export interface ApiLmsEventLogLmsEventLog extends Struct.CollectionTypeSchema {
  collectionName: 'lms_event_logs';
  info: {
    description: 'Append-only LMS audit events';
    displayName: 'LMS Event Log';
    pluralName: 'lms-event-logs';
    singularName: 'lms-event-log';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    actor: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Private;
    actorRole: Schema.Attribute.String;
    correlationId: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 36;
      }>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    dedupeKey: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    eventType: Schema.Attribute.String & Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-event-log.lms-event-log'
    > &
      Schema.Attribute.Private;
    occurredAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    payload: Schema.Attribute.JSON &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<{}>;
    publishedAt: Schema.Attribute.DateTime;
    reason: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 500;
      }>;
    schemaVersion: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      > &
      Schema.Attribute.DefaultTo<1>;
    sourceDocumentId: Schema.Attribute.String;
    sourceId: Schema.Attribute.Integer;
    sourceType: Schema.Attribute.String & Schema.Attribute.Required;
    targetDocumentId: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 24;
      }>;
    targetType: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 120;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    userDocumentId: Schema.Attribute.String & Schema.Attribute.Private;
    userId: Schema.Attribute.Integer;
  };
}

export interface ApiLmsExamAttemptTokenLmsExamAttemptToken
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_exam_attempt_tokens';
  info: {
    description: 'Hashed single-test expiring attempt token; never a login session';
    displayName: 'LMS Exam Attempt Token';
    pluralName: 'lms-exam-attempt-tokens';
    singularName: 'lms-exam-attempt-token';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assignment: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test-assignment.lms-online-test-assignment'
    > &
      Schema.Attribute.Required;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    expiresAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-exam-attempt-token.lms-exam-attempt-token'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    tokenHash: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
        minLength: 64;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    usedAt: Schema.Attribute.DateTime;
  };
}

export interface ApiLmsFamilyEnrolmentLmsFamilyEnrolment
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_family_enrolments';
  info: {
    description: "One family's enrolment application for one or more children; administrator only";
    displayName: 'LMS Family Enrolment';
    pluralName: 'lms-family-enrolments';
    singularName: 'lms-family-enrolment';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    campus: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-campus.lms-campus'
    > &
      Schema.Attribute.Required;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    enrolments: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-enrolment.lms-enrolment'
    >;
    guardianEmail: Schema.Attribute.Email &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 254;
      }>;
    guardianFirstName: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 120;
      }>;
    guardianLastName: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 120;
      }>;
    guardianPhone: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 40;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-family-enrolment.lms-family-enrolment'
    > &
      Schema.Attribute.Private;
    privacyNoticeVersion: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 40;
      }>;
    publishedAt: Schema.Attribute.DateTime;
    relationship: Schema.Attribute.Enumeration<
      ['PARENT', 'GUARDIAN', 'CARER']
    > &
      Schema.Attribute.Required;
    submittedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsGuardianLinkLmsGuardianLink
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_guardian_links';
  info: {
    description: "A guardian's link to one Student; admits the Parent's family reads while ACTIVE";
    displayName: 'LMS Guardian Link';
    pluralName: 'lms-guardian-links';
    singularName: 'lms-guardian-link';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    guardian: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    linkedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-guardian-link.lms-guardian-link'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    relationship: Schema.Attribute.Enumeration<
      ['PARENT', 'GUARDIAN', 'CARER']
    > &
      Schema.Attribute.Required;
    revokedAt: Schema.Attribute.DateTime;
    source: Schema.Attribute.Enumeration<['ENROLMENT', 'CENTRE']> &
      Schema.Attribute.Required;
    status: Schema.Attribute.Enumeration<['ACTIVE', 'REVOKED']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'ACTIVE'>;
    student: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsHomeworkVideoLmsHomeworkVideo
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_homework_videos';
  info: {
    description: 'Homework walkthrough video of a module';
    displayName: 'LMS Homework Video';
    pluralName: 'lms-homework-videos';
    singularName: 'lms-homework-video';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-homework-video.lms-homework-video'
    > &
      Schema.Attribute.Private;
    module: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-module.lms-module'
    > &
      Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    title: Schema.Attribute.String & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    uploadDate: Schema.Attribute.DateTime;
    uploadStatus: Schema.Attribute.Enumeration<
      ['PENDING', 'UPLOADING', 'READY', 'FAILED']
    >;
    videoDuration: Schema.Attribute.Integer;
    videoFile: Schema.Attribute.Media<'videos'> & Schema.Attribute.Private;
    videoProviderId: Schema.Attribute.String;
    videoThumbnailUrl: Schema.Attribute.String;
  };
}

export interface ApiLmsImportPreviewLmsImportPreview
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_import_previews';
  info: {
    displayName: 'LMS Import Preview';
    pluralName: 'lms-import-previews';
    singularName: 'lms-import-preview';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    actor: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    commitSummary: Schema.Attribute.JSON & Schema.Attribute.Private;
    committedAt: Schema.Attribute.DateTime & Schema.Attribute.Private;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    diagnostics: Schema.Attribute.JSON &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    digest: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
        minLength: 64;
      }>;
    expiresAt: Schema.Attribute.DateTime &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    kind: Schema.Attribute.Enumeration<['STUDENTS', 'FAMILIES', 'CLASSES']> &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-import-preview.lms-import-preview'
    > &
      Schema.Attribute.Private;
    normalizedRows: Schema.Attribute.JSON &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    status: Schema.Attribute.Enumeration<
      ['READY', 'INVALID', 'COMMITTED', 'EXPIRED']
    > &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsKnowledgePointLmsKnowledgePoint
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_knowledge_points';
  info: {
    description: 'Curriculum knowledge point with a canonical code';
    displayName: 'LMS Knowledge Point';
    pluralName: 'lms-knowledge-points';
    singularName: 'lms-knowledge-point';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    answers: Schema.Attribute.Relation<
      'manyToMany',
      'api::lms-online-test-answer.lms-online-test-answer'
    >;
    code: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 40;
      }>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-knowledge-point.lms-knowledge-point'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    questions: Schema.Attribute.Relation<
      'manyToMany',
      'api::lms-online-test-question.lms-online-test-question'
    >;
    strand: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-strand.lms-strand'
    > &
      Schema.Attribute.Required;
    subjectLevel: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-subject-level.lms-subject-level'
    > &
      Schema.Attribute.Required;
    title: Schema.Attribute.String & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsLearnerConsentLmsLearnerConsent
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_learner_consents';
  info: {
    description: 'The current guardian consent of one learner for one kind; history is in the event log';
    displayName: 'LMS Learner Consent';
    pluralName: 'lms-learner-consents';
    singularName: 'lms-learner-consent';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    kind: Schema.Attribute.Enumeration<
      ['AI_MARKING', 'MEDIA', 'COMMUNICATION']
    > &
      Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-learner-consent.lms-learner-consent'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    recordedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    recordedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Private;
    recordedVia: Schema.Attribute.Enumeration<
      ['PARENT', 'ENROLMENT', 'CENTRE']
    > &
      Schema.Attribute.Required;
    status: Schema.Attribute.Enumeration<['GIVEN', 'WITHDRAWN']> &
      Schema.Attribute.Required;
    student: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsLearnerProfileLmsLearnerProfile
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_learner_profiles';
  info: {
    description: 'Learner details of one IdamBox User; never an identity record';
    displayName: 'LMS Learner Profile';
    pluralName: 'lms-learner-profiles';
    singularName: 'lms-learner-profile';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    campus: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-campus.lms-campus'
    >;
    contactPhone: Schema.Attribute.String & Schema.Attribute.Private;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    dateOfBirth: Schema.Attribute.Date & Schema.Attribute.Private;
    daySchool: Schema.Attribute.String & Schema.Attribute.Private;
    daySchoolLevel: Schema.Attribute.Enumeration<
      [
        'Y1',
        'Y2',
        'Y3',
        'Y4',
        'Y5',
        'Y6',
        'Y7',
        'Y8',
        'Y9',
        'Y10',
        'Y11',
        'Y12',
      ]
    >;
    enrolmentSource: Schema.Attribute.Enumeration<['ENROL', 'MANUAL']> &
      Schema.Attribute.DefaultTo<'MANUAL'>;
    gender: Schema.Attribute.Enumeration<
      ['MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY']
    > &
      Schema.Attribute.Private;
    guardianEmail: Schema.Attribute.String & Schema.Attribute.Private;
    guardianName: Schema.Attribute.String & Schema.Attribute.Private;
    guardianPhone: Schema.Attribute.String & Schema.Attribute.Private;
    homeAddress: Schema.Attribute.Text & Schema.Attribute.Private;
    idamboxUser: Schema.Attribute.Relation<
      'oneToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-learner-profile.lms-learner-profile'
    > &
      Schema.Attribute.Private;
    points: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      > &
      Schema.Attribute.DefaultTo<0>;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsLevelLmsLevel extends Struct.CollectionTypeSchema {
  collectionName: 'lms_levels';
  info: {
    description: 'School grade level, for example Grade 3';
    displayName: 'LMS Level';
    pluralName: 'lms-levels';
    singularName: 'lms-level';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-level.lms-level'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    publishedAt: Schema.Attribute.DateTime;
    subjectLevels: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-subject-level.lms-subject-level'
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    value: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
  };
}

export interface ApiLmsMaterialLmsMaterial extends Struct.CollectionTypeSchema {
  collectionName: 'lms_materials';
  info: {
    description: 'PDF material of a module';
    displayName: 'LMS Material';
    pluralName: 'lms-materials';
    singularName: 'lms-material';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.String;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-material.lms-material'
    > &
      Schema.Attribute.Private;
    module: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-module.lms-module'
    > &
      Schema.Attribute.Required;
    pdf: Schema.Attribute.Media<'files'> &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    title: Schema.Attribute.String & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsModuleLmsModule extends Struct.CollectionTypeSchema {
  collectionName: 'lms_modules';
  info: {
    description: 'A lesson or test module of a class';
    displayName: 'LMS Module';
    pluralName: 'lms-modules';
    singularName: 'lms-module';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assessmentType: Schema.Attribute.Enumeration<['PRACTICE', 'TERM', 'MOCK']>;
    classRecordings: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-class-recording.lms-class-recording'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.String;
    endDate: Schema.Attribute.DateTime;
    homeworkVideos: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-homework-video.lms-homework-video'
    >;
    lmsClass: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-class.lms-class'
    > &
      Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-module.lms-module'
    > &
      Schema.Attribute.Private;
    materials: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-material.lms-material'
    >;
    moduleType: Schema.Attribute.Enumeration<['LESSON', 'TEST']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'LESSON'>;
    onlineTests: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test.lms-online-test'
    >;
    orderIndex: Schema.Attribute.Integer & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    startDate: Schema.Attribute.DateTime;
    title: Schema.Attribute.String & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    writingHomeworks: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-writing-homework.lms-writing-homework'
    >;
  };
}

export interface ApiLmsOnlineTestAnswerLmsOnlineTestAnswer
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_online_test_answers';
  info: {
    description: 'Answer to one question within one attempt';
    displayName: 'LMS Online Test Answer';
    pluralName: 'lms-online-test-answers';
    singularName: 'lms-online-test-answer';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    answerKey: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetPluginOptions<{
        'content-manager': {
          visible: false;
        };
      }> &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    attempt: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test-attempt.lms-online-test-attempt'
    > &
      Schema.Attribute.Required;
    correctOptionIndices: Schema.Attribute.JSON & Schema.Attribute.Private;
    correctOptionTexts: Schema.Attribute.JSON & Schema.Attribute.Private;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    isCorrect: Schema.Attribute.Boolean & Schema.Attribute.Private;
    knowledgePoints: Schema.Attribute.Relation<
      'manyToMany',
      'api::lms-knowledge-point.lms-knowledge-point'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test-answer.lms-online-test-answer'
    > &
      Schema.Attribute.Private;
    pointsAwarded: Schema.Attribute.Integer & Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    question: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test-question.lms-online-test-question'
    > &
      Schema.Attribute.Required;
    selectedOptionIndices: Schema.Attribute.JSON;
    selectedOptionTexts: Schema.Attribute.JSON;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsOnlineTestAssignmentLmsOnlineTestAssignment
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_online_test_assignments';
  info: {
    description: 'Assignment of an online test to one Student';
    displayName: 'LMS Online Test Assignment';
    pluralName: 'lms-online-test-assignments';
    singularName: 'lms-online-test-assignment';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    assignedAt: Schema.Attribute.DateTime;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    enrolment: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-enrolment.lms-enrolment'
    > &
      Schema.Attribute.Private;
    lastSentBy: Schema.Attribute.Integer & Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test-assignment.lms-online-test-assignment'
    > &
      Schema.Attribute.Private;
    onlineTest: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test.lms-online-test'
    > &
      Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    purpose: Schema.Attribute.Enumeration<['ENTRANCE', 'PLACEMENT']> &
      Schema.Attribute.Private;
    revokedAt: Schema.Attribute.DateTime;
    revokedBy: Schema.Attribute.Integer & Schema.Attribute.Private;
    sendCount: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      > &
      Schema.Attribute.DefaultTo<0>;
    sentAt: Schema.Attribute.DateTime;
    student: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required;
    studentTestKey: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetPluginOptions<{
        'content-manager': {
          visible: false;
        };
      }> &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsOnlineTestAttemptLmsOnlineTestAttempt
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_online_test_attempts';
  info: {
    description: "One Student's attempt at one online test";
    displayName: 'LMS Online Test Attempt';
    pluralName: 'lms-online-test-attempts';
    singularName: 'lms-online-test-attempt';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    answers: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test-answer.lms-online-test-answer'
    >;
    attemptSource: Schema.Attribute.Enumeration<['ONLINE', 'OMR']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'ONLINE'>;
    attemptStatus: Schema.Attribute.Enumeration<['IN_PROGRESS', 'SUBMITTED']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'IN_PROGRESS'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    elapsedSeconds: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      > &
      Schema.Attribute.DefaultTo<0>;
    lastResumedAt: Schema.Attribute.DateTime;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test-attempt.lms-online-test-attempt'
    > &
      Schema.Attribute.Private;
    onlineTest: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test.lms-online-test'
    > &
      Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    score: Schema.Attribute.Decimal;
    startedAt: Schema.Attribute.DateTime;
    student: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required;
    studentTestKey: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetPluginOptions<{
        'content-manager': {
          visible: false;
        };
      }> &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    submittedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsOnlineTestPassageLmsOnlineTestPassage
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_online_test_passages';
  info: {
    description: 'Reading passage shared by questions of one test';
    displayName: 'LMS Online Test Passage';
    pluralName: 'lms-online-test-passages';
    singularName: 'lms-online-test-passage';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    body: Schema.Attribute.Text &
      Schema.Attribute.CustomField<'global::math-markdown'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    images: Schema.Attribute.Media<'images', true> & Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test-passage.lms-online-test-passage'
    > &
      Schema.Attribute.Private;
    onlineTest: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test.lms-online-test'
    > &
      Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsOnlineTestQuestionLmsOnlineTestQuestion
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_online_test_questions';
  info: {
    description: 'Single or multiple choice question with options';
    displayName: 'LMS Online Test Question';
    pluralName: 'lms-online-test-questions';
    singularName: 'lms-online-test-question';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    answerMode: Schema.Attribute.Enumeration<['SINGLE', 'MULTIPLE']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'SINGLE'>;
    body: Schema.Attribute.Text &
      Schema.Attribute.CustomField<'global::math-markdown'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    difficulty: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          max: 5;
          min: 1;
        },
        number
      >;
    explanation: Schema.Attribute.Text &
      Schema.Attribute.Private &
      Schema.Attribute.CustomField<'global::math-markdown'>;
    images: Schema.Attribute.Media<'images', true> & Schema.Attribute.Private;
    knowledgePoints: Schema.Attribute.Relation<
      'manyToMany',
      'api::lms-knowledge-point.lms-knowledge-point'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test-question.lms-online-test-question'
    > &
      Schema.Attribute.Private;
    onlineTest: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test.lms-online-test'
    > &
      Schema.Attribute.Required;
    options: Schema.Attribute.Component<'lms.test-option', true>;
    order: Schema.Attribute.Integer;
    passage: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test-passage.lms-online-test-passage'
    >;
    points: Schema.Attribute.Integer & Schema.Attribute.DefaultTo<1>;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsOnlineTestLmsOnlineTest
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_online_tests';
  info: {
    description: 'Module test or entrance test';
    displayName: 'LMS Online Test';
    pluralName: 'lms-online-tests';
    singularName: 'lms-online-test';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    answerKeyConfirmedAt: Schema.Attribute.DateTime & Schema.Attribute.Private;
    attempts: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test-attempt.lms-online-test-attempt'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    deliveryMode: Schema.Attribute.Enumeration<['ONLINE', 'OFFLINE']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'ONLINE'>;
    dueDate: Schema.Attribute.DateTime;
    durationSeconds: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 60;
        },
        number
      >;
    endDate: Schema.Attribute.DateTime;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test.lms-online-test'
    > &
      Schema.Attribute.Private;
    module: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-module.lms-module'
    >;
    passages: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test-passage.lms-online-test-passage'
    >;
    publishedAt: Schema.Attribute.DateTime;
    questions: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-online-test-question.lms-online-test-question'
    >;
    startDate: Schema.Attribute.DateTime;
    subjectLevel: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-subject-level.lms-subject-level'
    >;
    testType: Schema.Attribute.Enumeration<['MODULE', 'ENTRANCE']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'MODULE'>;
    title: Schema.Attribute.String;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsPublicRateLimitBucketLmsPublicRateLimitBucket
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_public_rate_limit_buckets';
  info: {
    displayName: 'LMS Public Rate Limit Bucket';
    pluralName: 'lms-public-rate-limit-buckets';
    singularName: 'lms-public-rate-limit-bucket';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    bucketKey: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.SetPluginOptions<{
        'content-manager': {
          visible: false;
        };
      }> &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 64;
      }>;
    count: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      > &
      Schema.Attribute.DefaultTo<0>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    expiresAt: Schema.Attribute.DateTime &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    windowStart: Schema.Attribute.DateTime &
      Schema.Attribute.Required &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsQuestionAttemptLmsQuestionAttempt
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_question_attempts';
  info: {
    description: 'One practice answer by a Student';
    displayName: 'LMS Question Attempt';
    pluralName: 'lms-question-attempts';
    singularName: 'lms-question-attempt';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    attemptedAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    isCorrect: Schema.Attribute.Boolean;
    knowledgePoints: Schema.Attribute.Relation<
      'manyToMany',
      'api::lms-knowledge-point.lms-knowledge-point'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-question-attempt.lms-question-attempt'
    > &
      Schema.Attribute.Private;
    masteryAppliedAt: Schema.Attribute.DateTime &
      Schema.Attribute.Private &
      Schema.Attribute.SetPluginOptions<{
        'content-manager': {
          visible: false;
        };
      }>;
    publishedAt: Schema.Attribute.DateTime;
    question: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test-question.lms-online-test-question'
    > &
      Schema.Attribute.Required;
    questionSet: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-question-set.lms-question-set'
    >;
    questionSetItem: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-question-set-item.lms-question-set-item'
    >;
    requestKey: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetPluginOptions<{
        'content-manager': {
          visible: false;
        };
      }> &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    selectedOptionIndices: Schema.Attribute.JSON;
    selectedOptionTexts: Schema.Attribute.JSON;
    student: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsQuestionSetItemLmsQuestionSetItem
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_question_set_items';
  info: {
    description: 'A question in a practice set with its mastery state';
    displayName: 'LMS Question Set Item';
    pluralName: 'lms-question-set-items';
    singularName: 'lms-question-set-item';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    addedAt: Schema.Attribute.DateTime;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    itemKey: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetPluginOptions<{
        'content-manager': {
          visible: false;
        };
      }> &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-question-set-item.lms-question-set-item'
    > &
      Schema.Attribute.Private;
    masteryStreak: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      > &
      Schema.Attribute.DefaultTo<0>;
    nextReviewAt: Schema.Attribute.DateTime;
    order: Schema.Attribute.Integer;
    publishedAt: Schema.Attribute.DateTime;
    question: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test-question.lms-online-test-question'
    > &
      Schema.Attribute.Required;
    questionSet: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-question-set.lms-question-set'
    > &
      Schema.Attribute.Required;
    resolvedAt: Schema.Attribute.DateTime;
    sourceAnswer: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-online-test-answer.lms-online-test-answer'
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsQuestionSetLmsQuestionSet
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_question_sets';
  info: {
    description: "A Student's practice set for one subject-level";
    displayName: 'LMS Question Set';
    pluralName: 'lms-question-sets';
    singularName: 'lms-question-set';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    items: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-question-set-item.lms-question-set-item'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-question-set.lms-question-set'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String;
    owner: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    setKey: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetPluginOptions<{
        'content-manager': {
          visible: false;
        };
      }> &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    subjectLevel: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-subject-level.lms-subject-level'
    > &
      Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsSessionLmsSession extends Struct.CollectionTypeSchema {
  collectionName: 'lms_sessions';
  info: {
    description: 'One dated meeting of a class';
    displayName: 'LMS Session';
    pluralName: 'lms-sessions';
    singularName: 'lms-session';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    attendances: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-attendance.lms-attendance'
    >;
    campus: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-campus.lms-campus'
    >;
    changeNote: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 200;
      }>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    endsAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    kind: Schema.Attribute.Enumeration<['REGULAR', 'MAKE_UP']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'REGULAR'>;
    lmsClass: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-class.lms-class'
    > &
      Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-session.lms-session'
    > &
      Schema.Attribute.Private;
    makeUpFor: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-session.lms-session'
    >;
    onlineLink: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 500;
      }>;
    originalStartsAt: Schema.Attribute.DateTime;
    publishedAt: Schema.Attribute.DateTime;
    room: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 100;
      }>;
    startsAt: Schema.Attribute.DateTime & Schema.Attribute.Required;
    status: Schema.Attribute.Enumeration<['SCHEDULED', 'CANCELLED']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'SCHEDULED'>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsStrandLmsStrand extends Struct.CollectionTypeSchema {
  collectionName: 'lms_strands';
  info: {
    description: 'Curriculum strand within a subject';
    displayName: 'LMS Strand';
    pluralName: 'lms-strands';
    singularName: 'lms-strand';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-strand.lms-strand'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 200;
      }>;
    publishedAt: Schema.Attribute.DateTime;
    subject: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-subject.lms-subject'
    > &
      Schema.Attribute.Required;
    uniqueKey: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetPluginOptions<{
        'content-manager': {
          visible: false;
        };
      }> &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsSubjectLevelLmsSubjectLevel
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_subject_levels';
  info: {
    description: 'A subject at one level; the grain of classes, knowledge points and practice';
    displayName: 'LMS Subject Level';
    pluralName: 'lms-subject-levels';
    singularName: 'lms-subject-level';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    classes: Schema.Attribute.Relation<'oneToMany', 'api::lms-class.lms-class'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    displayName: Schema.Attribute.String;
    level: Schema.Attribute.Relation<'manyToOne', 'api::lms-level.lms-level'> &
      Schema.Attribute.Required;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-subject-level.lms-subject-level'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    subject: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-subject.lms-subject'
    > &
      Schema.Attribute.Required;
    uniqueKey: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.SetPluginOptions<{
        'content-manager': {
          visible: false;
        };
      }> &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 255;
      }>;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsSubjectLmsSubject extends Struct.CollectionTypeSchema {
  collectionName: 'lms_subjects';
  info: {
    description: 'Curriculum subject, for example Maths';
    displayName: 'LMS Subject';
    pluralName: 'lms-subjects';
    singularName: 'lms-subject';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    displayOrder: Schema.Attribute.Integer;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-subject.lms-subject'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    publishedAt: Schema.Attribute.DateTime;
    subjectLevels: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-subject-level.lms-subject-level'
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsWritingAiSettingsLmsWritingAiSettings
  extends Struct.SingleTypeSchema {
  collectionName: 'lms_writing_ai_settings';
  info: {
    description: 'Prompt templates for advisory writing feedback drafts';
    displayName: 'LMS Writing AI Settings';
    pluralName: 'lms-writing-ai-settings-entries';
    singularName: 'lms-writing-ai-settings';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    correctionPrompt: Schema.Attribute.Text;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    feedbackPrompt: Schema.Attribute.Text;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-writing-ai-settings.lms-writing-ai-settings'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    rubricPrompt: Schema.Attribute.Text;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface ApiLmsWritingHomeworkLmsWritingHomework
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_writing_homeworks';
  info: {
    description: 'Writing task of a module';
    displayName: 'LMS Writing Homework';
    pluralName: 'lms-writing-homeworks';
    singularName: 'lms-writing-homework';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    criteria: Schema.Attribute.Relation<
      'manyToMany',
      'api::lms-criterion.lms-criterion'
    >;
    dueDate: Schema.Attribute.DateTime;
    endDate: Schema.Attribute.DateTime;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-writing-homework.lms-writing-homework'
    > &
      Schema.Attribute.Private;
    module: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-module.lms-module'
    > &
      Schema.Attribute.Required;
    promptImage: Schema.Attribute.Media<'images'> & Schema.Attribute.Private;
    promptText: Schema.Attribute.Text & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    startDate: Schema.Attribute.DateTime;
    submissions: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-writing-submission.lms-writing-submission'
    >;
    title: Schema.Attribute.String & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    writingType: Schema.Attribute.String;
  };
}

export interface ApiLmsWritingSubmissionLmsWritingSubmission
  extends Struct.CollectionTypeSchema {
  collectionName: 'lms_writing_submissions';
  info: {
    description: "A Student's writing for a homework, with advisory drafts and Tutor marking";
    displayName: 'LMS Writing Submission';
    pluralName: 'lms-writing-submissions';
    singularName: 'lms-writing-submission';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    aiDraftCorrection: Schema.Attribute.Text & Schema.Attribute.Private;
    aiDraftFeedback: Schema.Attribute.Text & Schema.Attribute.Private;
    aiDraftJob: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-job.idambox-job'
    > &
      Schema.Attribute.Private;
    aiDraftRubric: Schema.Attribute.Text & Schema.Attribute.Private;
    aiRequestedAt: Schema.Attribute.DateTime & Schema.Attribute.Private;
    amendedAt: Schema.Attribute.DateTime & Schema.Attribute.Private;
    amendmentNote: Schema.Attribute.Text & Schema.Attribute.Private;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    finalScore: Schema.Attribute.Integer &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'api::lms-writing-submission.lms-writing-submission'
    > &
      Schema.Attribute.Private;
    markedAt: Schema.Attribute.DateTime;
    markVersion: Schema.Attribute.Integer &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      >;
    published: Schema.Attribute.Boolean &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<false>;
    publishedAt: Schema.Attribute.DateTime;
    publishedBy: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Private;
    releasedAt: Schema.Attribute.DateTime;
    student: Schema.Attribute.Relation<
      'manyToOne',
      'api::idambox-user.idambox-user'
    > &
      Schema.Attribute.Required;
    submissionStatus: Schema.Attribute.Enumeration<['DRAFT', 'SUBMITTED']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'DRAFT'>;
    submissionText: Schema.Attribute.Text & Schema.Attribute.Required;
    submittedAt: Schema.Attribute.DateTime;
    tutorCorrection: Schema.Attribute.Text & Schema.Attribute.Private;
    tutorFeedback: Schema.Attribute.Text & Schema.Attribute.Private;
    tutorRubric: Schema.Attribute.Text & Schema.Attribute.Private;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    writingHomework: Schema.Attribute.Relation<
      'manyToOne',
      'api::lms-writing-homework.lms-writing-homework'
    > &
      Schema.Attribute.Required;
  };
}

export interface ApiRoleRole extends Struct.CollectionTypeSchema {
  collectionName: 'idambox_roles';
  info: {
    description: 'Reusable bundle of IdamBox functions';
    displayName: 'Role';
    pluralName: 'roles';
    singularName: 'role';
  };
  options: {
    draftAndPublish: false;
  };
  attributes: {
    application: Schema.Attribute.Relation<
      'manyToOne',
      'api::application.application'
    > &
      Schema.Attribute.Required;
    birthright: Schema.Attribute.Boolean &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<false>;
    birthrightApplicationKey: Schema.Attribute.String &
      Schema.Attribute.Private &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 24;
      }>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.Text;
    functions: Schema.Attribute.Relation<
      'manyToMany',
      'api::function.function'
    >;
    idamboxUsers: Schema.Attribute.Relation<
      'manyToMany',
      'api::idambox-user.idambox-user'
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<'oneToMany', 'api::role.role'> &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface PluginContentReleasesRelease
  extends Struct.CollectionTypeSchema {
  collectionName: 'strapi_releases';
  info: {
    displayName: 'Release';
    pluralName: 'releases';
    singularName: 'release';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    actions: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::content-releases.release-action'
    >;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    failureReason: Schema.Attribute.Enumeration<
      ['missed_schedule', 'failed_before_upgrade']
    >;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::content-releases.release'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    publishedAt: Schema.Attribute.DateTime;
    releaseCondition: Schema.Attribute.Enumeration<
      ['all_or_nothing', 'allow_partial']
    > &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'all_or_nothing'>;
    releasedAt: Schema.Attribute.DateTime;
    scheduledAt: Schema.Attribute.DateTime;
    status: Schema.Attribute.Enumeration<
      ['ready', 'blocked', 'failed', 'done', 'partial', 'empty']
    > &
      Schema.Attribute.Required;
    timezone: Schema.Attribute.String;
    totalPublishedEntries: Schema.Attribute.Integer;
    totalSkippedEntries: Schema.Attribute.Integer;
    totalUnpublishedEntries: Schema.Attribute.Integer;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface PluginContentReleasesReleaseAction
  extends Struct.CollectionTypeSchema {
  collectionName: 'strapi_release_actions';
  info: {
    displayName: 'Release Action';
    pluralName: 'release-actions';
    singularName: 'release-action';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    contentType: Schema.Attribute.String & Schema.Attribute.Required;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    entryDocumentId: Schema.Attribute.String;
    isEntryValid: Schema.Attribute.Boolean;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::content-releases.release-action'
    > &
      Schema.Attribute.Private;
    outcome: Schema.Attribute.Enumeration<
      [
        'published',
        'unpublished',
        'skipped_invalid',
        'skipped_not_approved',
        'skipped_error',
        'skipped_held',
        'skipped_missed',
      ]
    >;
    publishedAt: Schema.Attribute.DateTime;
    reason: Schema.Attribute.JSON;
    release: Schema.Attribute.Relation<
      'manyToOne',
      'plugin::content-releases.release'
    >;
    type: Schema.Attribute.Enumeration<['publish', 'unpublish']> &
      Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface PluginI18NLocale extends Struct.CollectionTypeSchema {
  collectionName: 'i18n_locale';
  info: {
    collectionName: 'locales';
    description: '';
    displayName: 'Locale';
    pluralName: 'locales';
    singularName: 'locale';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    code: Schema.Attribute.String & Schema.Attribute.Unique;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::i18n.locale'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.SetMinMax<
        {
          max: 50;
          min: 1;
        },
        number
      >;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface PluginReviewWorkflowsWorkflow
  extends Struct.CollectionTypeSchema {
  collectionName: 'strapi_workflows';
  info: {
    description: '';
    displayName: 'Workflow';
    name: 'Workflow';
    pluralName: 'workflows';
    singularName: 'workflow';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    contentTypes: Schema.Attribute.JSON &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'[]'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::review-workflows.workflow'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    publishedAt: Schema.Attribute.DateTime;
    stageRequiredToPublish: Schema.Attribute.Relation<
      'oneToOne',
      'plugin::review-workflows.workflow-stage'
    >;
    stages: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::review-workflows.workflow-stage'
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface PluginReviewWorkflowsWorkflowStage
  extends Struct.CollectionTypeSchema {
  collectionName: 'strapi_workflows_stages';
  info: {
    description: '';
    displayName: 'Stages';
    name: 'Workflow Stage';
    pluralName: 'workflow-stages';
    singularName: 'workflow-stage';
  };
  options: {
    draftAndPublish: false;
    version: '1.1.0';
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    color: Schema.Attribute.String & Schema.Attribute.DefaultTo<'#4945FF'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::review-workflows.workflow-stage'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String;
    permissions: Schema.Attribute.Relation<'manyToMany', 'admin::permission'>;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    workflow: Schema.Attribute.Relation<
      'manyToOne',
      'plugin::review-workflows.workflow'
    >;
  };
}

export interface PluginUploadFile extends Struct.CollectionTypeSchema {
  collectionName: 'files';
  info: {
    description: '';
    displayName: 'File';
    pluralName: 'files';
    singularName: 'file';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    alternativeText: Schema.Attribute.Text;
    caption: Schema.Attribute.Text;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    ext: Schema.Attribute.String;
    focalPoint: Schema.Attribute.JSON;
    folder: Schema.Attribute.Relation<'manyToOne', 'plugin::upload.folder'> &
      Schema.Attribute.Private;
    folderPath: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    formats: Schema.Attribute.JSON;
    hash: Schema.Attribute.String & Schema.Attribute.Required;
    height: Schema.Attribute.Integer;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::upload.file'
    > &
      Schema.Attribute.Private;
    mime: Schema.Attribute.String & Schema.Attribute.Required;
    name: Schema.Attribute.String & Schema.Attribute.Required;
    previewUrl: Schema.Attribute.Text;
    provider: Schema.Attribute.String & Schema.Attribute.Required;
    provider_metadata: Schema.Attribute.JSON;
    publishedAt: Schema.Attribute.DateTime;
    related: Schema.Attribute.Relation<'morphToMany'>;
    size: Schema.Attribute.Decimal & Schema.Attribute.Required;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    url: Schema.Attribute.Text & Schema.Attribute.Required;
    width: Schema.Attribute.Integer;
  };
}

export interface PluginUploadFolder extends Struct.CollectionTypeSchema {
  collectionName: 'upload_folders';
  info: {
    displayName: 'Folder';
    pluralName: 'folders';
    singularName: 'folder';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    children: Schema.Attribute.Relation<'oneToMany', 'plugin::upload.folder'>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    files: Schema.Attribute.Relation<'oneToMany', 'plugin::upload.file'>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::upload.folder'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    parent: Schema.Attribute.Relation<'manyToOne', 'plugin::upload.folder'>;
    path: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 1;
      }>;
    pathId: Schema.Attribute.Integer &
      Schema.Attribute.Required &
      Schema.Attribute.Unique;
    publishedAt: Schema.Attribute.DateTime;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface PluginUsersPermissionsPermission
  extends Struct.CollectionTypeSchema {
  collectionName: 'up_permissions';
  info: {
    description: '';
    displayName: 'Permission';
    name: 'permission';
    pluralName: 'permissions';
    singularName: 'permission';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    action: Schema.Attribute.String & Schema.Attribute.Required;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::users-permissions.permission'
    > &
      Schema.Attribute.Private;
    publishedAt: Schema.Attribute.DateTime;
    role: Schema.Attribute.Relation<
      'manyToOne',
      'plugin::users-permissions.role'
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
  };
}

export interface PluginUsersPermissionsRole
  extends Struct.CollectionTypeSchema {
  collectionName: 'up_roles';
  info: {
    description: '';
    displayName: 'Role';
    name: 'role';
    pluralName: 'roles';
    singularName: 'role';
  };
  options: {
    draftAndPublish: false;
  };
  pluginOptions: {
    'content-manager': {
      visible: false;
    };
    'content-type-builder': {
      visible: false;
    };
  };
  attributes: {
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    description: Schema.Attribute.String;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::users-permissions.role'
    > &
      Schema.Attribute.Private;
    name: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 3;
      }>;
    permissions: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::users-permissions.permission'
    >;
    publishedAt: Schema.Attribute.DateTime;
    type: Schema.Attribute.String & Schema.Attribute.Unique;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    users: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::users-permissions.user'
    >;
  };
}

export interface PluginUsersPermissionsUser
  extends Struct.CollectionTypeSchema {
  collectionName: 'up_users';
  info: {
    description: '';
    displayName: 'User';
    name: 'user';
    pluralName: 'users';
    singularName: 'user';
  };
  options: {
    draftAndPublish: false;
    timestamps: true;
  };
  attributes: {
    blocked: Schema.Attribute.Boolean & Schema.Attribute.DefaultTo<false>;
    confirmationToken: Schema.Attribute.String & Schema.Attribute.Private;
    confirmed: Schema.Attribute.Boolean & Schema.Attribute.DefaultTo<false>;
    createdAt: Schema.Attribute.DateTime;
    createdBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    email: Schema.Attribute.Email &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 6;
      }>;
    locale: Schema.Attribute.String & Schema.Attribute.Private;
    localizations: Schema.Attribute.Relation<
      'oneToMany',
      'plugin::users-permissions.user'
    > &
      Schema.Attribute.Private;
    password: Schema.Attribute.Password &
      Schema.Attribute.Private &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 6;
      }>;
    provider: Schema.Attribute.String;
    publishedAt: Schema.Attribute.DateTime;
    resetPasswordToken: Schema.Attribute.String & Schema.Attribute.Private;
    role: Schema.Attribute.Relation<
      'manyToOne',
      'plugin::users-permissions.role'
    >;
    updatedAt: Schema.Attribute.DateTime;
    updatedBy: Schema.Attribute.Relation<'oneToOne', 'admin::user'> &
      Schema.Attribute.Private;
    username: Schema.Attribute.String &
      Schema.Attribute.Required &
      Schema.Attribute.Unique &
      Schema.Attribute.SetMinMaxLength<{
        minLength: 3;
      }>;
  };
}

declare module '@strapi/strapi' {
  export namespace Public {
    export interface ContentTypeSchemas {
      'admin::api-token': AdminApiToken;
      'admin::api-token-permission': AdminApiTokenPermission;
      'admin::audit-log': AdminAuditLog;
      'admin::permission': AdminPermission;
      'admin::role': AdminRole;
      'admin::session': AdminSession;
      'admin::transfer-token': AdminTransferToken;
      'admin::transfer-token-permission': AdminTransferTokenPermission;
      'admin::user': AdminUser;
      'api::application.application': ApiApplicationApplication;
      'api::csrm-ai-run.csrm-ai-run': ApiCsrmAiRunCsrmAiRun;
      'api::csrm-assessment-request.csrm-assessment-request': ApiCsrmAssessmentRequestCsrmAssessmentRequest;
      'api::csrm-assessment-round.csrm-assessment-round': ApiCsrmAssessmentRoundCsrmAssessmentRound;
      'api::csrm-assessment.csrm-assessment': ApiCsrmAssessmentCsrmAssessment;
      'api::csrm-business-unit.csrm-business-unit': ApiCsrmBusinessUnitCsrmBusinessUnit;
      'api::csrm-configuration-change.csrm-configuration-change': ApiCsrmConfigurationChangeCsrmConfigurationChange;
      'api::csrm-configuration-setting.csrm-configuration-setting': ApiCsrmConfigurationSettingCsrmConfigurationSetting;
      'api::csrm-contest-point.csrm-contest-entry': ApiCsrmContestPointCsrmContestEntry;
      'api::csrm-contest-point.csrm-contest-point': ApiCsrmContestPointCsrmContestPoint;
      'api::csrm-control-implementation.csrm-control-implementation': ApiCsrmControlImplementationCsrmControlImplementation;
      'api::csrm-control.csrm-control': ApiCsrmControlCsrmControl;
      'api::csrm-division.csrm-division': ApiCsrmDivisionCsrmDivision;
      'api::csrm-information-asset.csrm-information-asset': ApiCsrmInformationAssetCsrmInformationAsset;
      'api::csrm-information-system.csrm-information-system': ApiCsrmInformationSystemCsrmInformationSystem;
      'api::csrm-notification.csrm-notification': ApiCsrmNotificationCsrmNotification;
      'api::csrm-question.csrm-question': ApiCsrmQuestionCsrmQuestion;
      'api::csrm-questionnaire.csrm-questionnaire': ApiCsrmQuestionnaireCsrmQuestionnaire;
      'api::csrm-reminder-delivery.csrm-reminder-delivery': ApiCsrmReminderDeliveryCsrmReminderDelivery;
      'api::csrm-request-attachment.csrm-request-attachment': ApiCsrmRequestAttachmentCsrmRequestAttachment;
      'api::csrm-request-note.csrm-request-note': ApiCsrmRequestNoteCsrmRequestNote;
      'api::csrm-request-note.csrm-request-note-read-state': ApiCsrmRequestNoteCsrmRequestNoteReadState;
      'api::csrm-response-item.csrm-response-item': ApiCsrmResponseItemCsrmResponseItem;
      'api::csrm-risk-decision.csrm-risk-decision': ApiCsrmRiskDecisionCsrmRiskDecision;
      'api::csrm-risk-history-event.csrm-risk-history-event': ApiCsrmRiskHistoryEventCsrmRiskHistoryEvent;
      'api::csrm-risk-type.csrm-risk-type': ApiCsrmRiskTypeCsrmRiskType;
      'api::csrm-risk.csrm-risk': ApiCsrmRiskCsrmRisk;
      'api::csrm-round-response.csrm-round-response': ApiCsrmRoundResponseCsrmRoundResponse;
      'api::csrm-saved-view.csrm-saved-view': ApiCsrmSavedViewCsrmSavedView;
      'api::csrm-stage-transition.csrm-stage-transition': ApiCsrmStageTransitionCsrmStageTransition;
      'api::csrm-treatment-evidence.csrm-treatment-evidence': ApiCsrmTreatmentEvidenceCsrmTreatmentEvidence;
      'api::function-api.function-api': ApiFunctionApiFunctionApi;
      'api::function.function': ApiFunctionFunction;
      'api::idambox-job.idambox-job': ApiIdamboxJobIdamboxJob;
      'api::idambox-user.idambox-user': ApiIdamboxUserIdamboxUser;
      'api::identity-source.identity-source': ApiIdentitySourceIdentitySource;
      'api::lms-academic-period.lms-academic-period': ApiLmsAcademicPeriodLmsAcademicPeriod;
      'api::lms-announcement.lms-announcement': ApiLmsAnnouncementLmsAnnouncement;
      'api::lms-attendance.lms-attendance': ApiLmsAttendanceLmsAttendance;
      'api::lms-campus.lms-campus': ApiLmsCampusLmsCampus;
      'api::lms-class-recording.lms-class-recording': ApiLmsClassRecordingLmsClassRecording;
      'api::lms-class.lms-class': ApiLmsClassLmsClass;
      'api::lms-criterion.lms-criterion': ApiLmsCriterionLmsCriterion;
      'api::lms-enrolment.lms-enrolment': ApiLmsEnrolmentLmsEnrolment;
      'api::lms-event-log.lms-event-log': ApiLmsEventLogLmsEventLog;
      'api::lms-exam-attempt-token.lms-exam-attempt-token': ApiLmsExamAttemptTokenLmsExamAttemptToken;
      'api::lms-family-enrolment.lms-family-enrolment': ApiLmsFamilyEnrolmentLmsFamilyEnrolment;
      'api::lms-guardian-link.lms-guardian-link': ApiLmsGuardianLinkLmsGuardianLink;
      'api::lms-homework-video.lms-homework-video': ApiLmsHomeworkVideoLmsHomeworkVideo;
      'api::lms-import-preview.lms-import-preview': ApiLmsImportPreviewLmsImportPreview;
      'api::lms-knowledge-point.lms-knowledge-point': ApiLmsKnowledgePointLmsKnowledgePoint;
      'api::lms-learner-consent.lms-learner-consent': ApiLmsLearnerConsentLmsLearnerConsent;
      'api::lms-learner-profile.lms-learner-profile': ApiLmsLearnerProfileLmsLearnerProfile;
      'api::lms-level.lms-level': ApiLmsLevelLmsLevel;
      'api::lms-material.lms-material': ApiLmsMaterialLmsMaterial;
      'api::lms-module.lms-module': ApiLmsModuleLmsModule;
      'api::lms-online-test-answer.lms-online-test-answer': ApiLmsOnlineTestAnswerLmsOnlineTestAnswer;
      'api::lms-online-test-assignment.lms-online-test-assignment': ApiLmsOnlineTestAssignmentLmsOnlineTestAssignment;
      'api::lms-online-test-attempt.lms-online-test-attempt': ApiLmsOnlineTestAttemptLmsOnlineTestAttempt;
      'api::lms-online-test-passage.lms-online-test-passage': ApiLmsOnlineTestPassageLmsOnlineTestPassage;
      'api::lms-online-test-question.lms-online-test-question': ApiLmsOnlineTestQuestionLmsOnlineTestQuestion;
      'api::lms-online-test.lms-online-test': ApiLmsOnlineTestLmsOnlineTest;
      'api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket': ApiLmsPublicRateLimitBucketLmsPublicRateLimitBucket;
      'api::lms-question-attempt.lms-question-attempt': ApiLmsQuestionAttemptLmsQuestionAttempt;
      'api::lms-question-set-item.lms-question-set-item': ApiLmsQuestionSetItemLmsQuestionSetItem;
      'api::lms-question-set.lms-question-set': ApiLmsQuestionSetLmsQuestionSet;
      'api::lms-session.lms-session': ApiLmsSessionLmsSession;
      'api::lms-strand.lms-strand': ApiLmsStrandLmsStrand;
      'api::lms-subject-level.lms-subject-level': ApiLmsSubjectLevelLmsSubjectLevel;
      'api::lms-subject.lms-subject': ApiLmsSubjectLmsSubject;
      'api::lms-writing-ai-settings.lms-writing-ai-settings': ApiLmsWritingAiSettingsLmsWritingAiSettings;
      'api::lms-writing-homework.lms-writing-homework': ApiLmsWritingHomeworkLmsWritingHomework;
      'api::lms-writing-submission.lms-writing-submission': ApiLmsWritingSubmissionLmsWritingSubmission;
      'api::role.role': ApiRoleRole;
      'plugin::content-releases.release': PluginContentReleasesRelease;
      'plugin::content-releases.release-action': PluginContentReleasesReleaseAction;
      'plugin::i18n.locale': PluginI18NLocale;
      'plugin::review-workflows.workflow': PluginReviewWorkflowsWorkflow;
      'plugin::review-workflows.workflow-stage': PluginReviewWorkflowsWorkflowStage;
      'plugin::upload.file': PluginUploadFile;
      'plugin::upload.folder': PluginUploadFolder;
      'plugin::users-permissions.permission': PluginUsersPermissionsPermission;
      'plugin::users-permissions.role': PluginUsersPermissionsRole;
      'plugin::users-permissions.user': PluginUsersPermissionsUser;
    }
  }
}
