import type { Rating } from '@/components/ui/badge';

/*
  Mock domain model. Field names follow the JDL (docs/references/idambox-datamodel.jdl)
  where the mock needs them; labels follow CONTEXT.md (e.g. "Released" for APPROVED).
  Every record in the seed is invented.
*/

/** The two real roles. Risk owner and executive approver are parts a Requestor plays on a record. */
export type Role = 'requestor' | 'analyst';

export type PersonaKey = 'requestor' | 'owner' | 'executive' | 'analyst';

export type Person = {
  id: string;
  name: string;
  initials: string;
  title: string;
  businessUnit: string;
  role: Role;
};

export type Persona = {
  key: PersonaKey;
  personId: string;
  label: string;
  summary: string;
};

export type RequestStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'QUESTIONNAIRE_IN_PROGRESS'
  | 'RISK_ASSESSMENT_DRAFTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'CLOSED';

export type AssessmentType = 'BAU' | 'PROJECT' | 'OTHER';
export type Criticality = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
export type DataClass = 'PUBLIC' | 'INTERNAL' | 'RESTRICTED' | 'CRITICAL_INFRASTRUCTURE_SENSITIVE';

export type Note = { id: string; authorId: string; at: string; body: string; aiInput?: boolean };
export type FileRef = { id: string; name: string; size: number; addedBy: string; at: string; aiInput?: boolean };

export type AssessmentRequest = {
  id: string;
  number: string;
  title: string;
  description: string;
  assessmentType: AssessmentType;
  division: string;
  businessUnit: string;
  businessPurpose: string;
  businessCriticality: Criticality;
  thirdPartyInvolvement: boolean;
  thirdPartyDetails: string;
  regulatoryRequirements: string;
  systemIds: string[];
  assetIds: string[];
  requestorId: string;
  analystId: string | null;
  createdAt: string;
  updatedAt: string;
  submittedDate: string | null;
  dueDate: string | null;
  status: RequestStatus;
  notes: Note[];
  files: FileRef[];
  questionnaireId: string | null;
  assessmentId: string | null;
  /** Analyst asked the requestor for more information */
  infoRequested?: string | null;
  /** AI job running for this request (questionnaire or draft) */
  generating?: 'questionnaire' | 'assessment' | null;
};

export type AnswerType = 'TEXT' | 'LONG_TEXT' | 'BOOLEAN' | 'SINGLE_SELECT' | 'MULTI_SELECT' | 'DATE';

export type Question = {
  id: string;
  section: string;
  text: string;
  help?: string;
  answerType: AnswerType;
  options?: string[];
  required: boolean;
  /** Show only when another question has this answer */
  showIf?: { questionId: string; equals: string };
  answer?: string | string[] | null;
  /** AI proposed this question; an analyst must confirm, edit or reject it before release */
  proposal?: 'add' | 'change' | null;
  reviewComment?: string;
};

export type QuestionnaireStatus = 'DRAFTING' | 'RELEASED' | 'SUBMITTED' | 'REVIEWED';

export type Questionnaire = {
  id: string;
  number: string;
  title: string;
  requestId: string;
  status: QuestionnaireStatus;
  generatedDate: string;
  releasedDate: string | null;
  submittedDate: string | null;
  dueDate: string | null;
  questions: Question[];
  revertReason?: string | null;
};

export type AssessmentStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'CLOSED';
export type AssessmentStage = 'DRAFTING' | 'RESPONSE_ROUND' | 'ACCEPTANCE_ROUND' | 'RELEASED';

export type Effectiveness = 'EFFECTIVE' | 'PARTIALLY_EFFECTIVE' | 'INEFFECTIVE' | 'NOT_ASSESSED';

export type HistoryItem = { at: string; actorId: string; text: string };

export type Assessment = {
  id: string;
  number: string;
  requestId: string;
  status: AssessmentStatus;
  stage: AssessmentStage;
  round: number;
  generatedDate: string;
  approvalDate: string | null;
  nextReviewDate: string | null;
  summary: string;
  overallRating: Rating | null;
  overallControlEffectiveness: Effectiveness;
  recommendationsSummary: string;
  reviewed: boolean;
  history: HistoryItem[];
};

export type Level = 1 | 2 | 3 | 4 | 5;

export type TreatmentStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'OVERDUE' | 'COMPLETE';

export type ControlLink = {
  controlId: string;
  status: 'EXISTING' | 'PLANNED' | 'IMPLEMENTED' | 'RETIRED';
  effectiveness: Effectiveness;
  dueDate?: string | null;
};

export type ContestPoint = {
  id: string;
  raisedBy: string;
  at: string;
  field: string;
  reason: string;
  status: 'OPEN' | 'ANSWERED' | 'RESOLVED' | 'WITHDRAWN';
  reply?: string;
};

export type Risk = {
  id: string;
  number: string;
  assessmentId: string;
  title: string;
  riskStatement: string;
  riskCause: string;
  potentialImpact: string;
  riskTypeId: string;
  systemId: string | null;
  assetId: string | null;
  inherentL: Level;
  inherentC: Level;
  residualL: Level;
  residualC: Level;
  residualRationale: string;
  velocity: 'LOW' | 'MODERATE' | 'HIGH' | 'VERY_HIGH';
  ownerId: string | null;
  executiveId: string | null;
  identifiedDate: string;
  targetDate: string | null;
  closureDate: string | null;
  /** The analyst's recommendation until a decision is recorded */
  treatmentAction: 'ACCEPT' | 'TREAT' | null;
  decision: { by: string; at: string; action: 'ACCEPT' | 'TREAT'; rationale: string } | null;
  executiveDecision: { by: string; at: string; approved: boolean; rationale: string } | null;
  reviewDate: string | null;
  treatmentPlan: string;
  treatmentOwnerId: string | null;
  treatmentResolveDate: string | null;
  treatmentStatus: TreatmentStatus | null;
  progressNotes: Note[];
  controls: ControlLink[];
  contestPoints: ContestPoint[];
  /** AI proposed this risk; the analyst has not confirmed it yet */
  aiProposed: boolean;
  withdrawn: boolean;
  history: HistoryItem[];
};

export type RiskType = { id: string; name: string; description: string; category: string };
export type Control = {
  id: string;
  number: string;
  name: string;
  description: string;
  controlType: 'PREVENTIVE' | 'DETECTIVE' | 'CORRECTIVE' | 'COMPENSATING';
  framework: string;
  frameworkVersion: string;
  controlReference: string;
};
export type InfoSystem = {
  id: string;
  name: string;
  description: string;
  systemType: string;
  environment: 'PRODUCTION' | 'NON_PRODUCTION';
  deploymentModel: 'ON_PREM' | 'CLOUD' | 'SAAS';
  businessCriticality: Criticality;
  internetFacing: boolean;
  hostingLocation: string;
  lifecycleState: 'NEW' | 'CHANGED' | 'EXISTING' | 'DECOMMISSIONING';
};
export type InfoAsset = {
  id: string;
  name: string;
  description: string;
  type: string;
  location: string;
  dataClassification: DataClass;
  containsPersonalData: boolean;
  containsCreditCardData: boolean;
};

export type NotificationKind =
  | 'questionnaire'
  | 'note'
  | 'released'
  | 'decision'
  | 'assigned'
  | 'reminder'
  | 'returned'
  | 'submitted';

export type Notification = {
  id: string;
  personId: string;
  at: string;
  kind: NotificationKind;
  text: string;
  href: string;
  read: boolean;
};

export type ActivityItem = { id: string; at: string; actorId: string; text: string; href: string };

export type DB = {
  people: Person[];
  requests: AssessmentRequest[];
  questionnaires: Questionnaire[];
  assessments: Assessment[];
  risks: Risk[];
  riskTypes: RiskType[];
  controls: Control[];
  systems: InfoSystem[];
  assets: InfoAsset[];
  notifications: Notification[];
  activity: ActivityItem[];
  seq: number;
};
