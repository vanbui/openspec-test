import { TODAY } from './format';
import { assets, controls, people, riskTypes, systems } from './seed-reference';
import type {
  ActivityItem,
  Assessment,
  AssessmentRequest,
  DB,
  Level,
  Notification,
  Question,
  Questionnaire,
  Risk,
} from './types';

/* ISO timestamp n days from the mock's fixed "today", at a given hour */
const d = (n: number, h = 10, m = 0) => {
  const x = new Date(TODAY);
  x.setDate(x.getDate() + n);
  x.setHours(h, m, 0, 0);
  return x.toISOString();
};

/* ---------- Requests ---------- */

type ReqSeed = Partial<AssessmentRequest> &
  Pick<AssessmentRequest, 'id' | 'number' | 'title' | 'status' | 'requestorId'>;

function req(r: ReqSeed): AssessmentRequest {
  return {
    description: '',
    assessmentType: 'PROJECT',
    division: 'Technology',
    businessUnit: 'Corporate IT',
    businessPurpose: '',
    businessCriticality: 'MODERATE',
    thirdPartyInvolvement: false,
    thirdPartyDetails: '',
    regulatoryRequirements: '',
    systemIds: [],
    assetIds: [],
    analystId: null,
    createdAt: d(-30),
    updatedAt: d(-2),
    submittedDate: null,
    dueDate: null,
    notes: [],
    files: [],
    questionnaireId: null,
    assessmentId: null,
    infoRequested: null,
    generating: null,
    ...r,
  };
}

const requests: AssessmentRequest[] = [
  req({
    id: 'r-148', number: 'REQ-0148', title: 'Customer portal: SMS one-time passcodes', status: 'DRAFT', requestorId: 'p-priya',
    description: 'Add SMS one-time passcodes as a second factor at sign-in and before changing payment details.',
    division: 'Customer', businessUnit: 'Customer Operations', businessPurpose: 'Reduce account takeover on the customer portal.',
    businessCriticality: 'HIGH', thirdPartyInvolvement: true, thirdPartyDetails: 'SMS gateway provider to be selected.',
    systemIds: ['s-portal'], assetIds: ['a-customer'], createdAt: d(-1, 15, 20), updatedAt: d(-1, 15, 42), dueDate: d(40),
  }),
  req({
    id: 'r-150', number: 'REQ-0150', title: 'Supplier invoice OCR service', status: 'SUBMITTED', requestorId: 'p-hannah',
    description: 'Pilot a SaaS service that reads supplier invoices and proposes accounts-payable entries.',
    division: 'Finance', businessUnit: 'Procurement', businessPurpose: 'Cut manual invoice keying by two-thirds.',
    assessmentType: 'PROJECT', businessCriticality: 'MODERATE', thirdPartyInvolvement: true,
    thirdPartyDetails: 'Provider hosts in Singapore; data leaves Australia.', regulatoryRequirements: 'Privacy Act; record-keeping for tax invoices.',
    systemIds: ['s-ocr'], assetIds: ['a-invoices'], createdAt: d(-3), submittedDate: d(-1, 9, 10), updatedAt: d(-1, 9, 10), dueDate: d(21),
  }),
  req({
    id: 'r-147', number: 'REQ-0147', title: 'Vendor remote access for the meter data platform', status: 'SUBMITTED', requestorId: 'p-priya',
    description: 'Let the platform vendor connect remotely to patch and support the meter data platform.',
    division: 'Operations', businessUnit: 'Metering', businessPurpose: 'Vendor support without a site visit for each patch.',
    assessmentType: 'BAU', businessCriticality: 'HIGH', thirdPartyInvolvement: true, thirdPartyDetails: 'Platform vendor support staff, two locations.',
    systemIds: ['s-meter'], assetIds: ['a-meter'], createdAt: d(-6), submittedDate: d(-4, 11), updatedAt: d(-4, 11), dueDate: d(10),
    notes: [{ id: 'n-1', authorId: 'p-priya', at: d(-4, 11, 5), body: 'The vendor needs access before the January patch window.' }],
  }),
  req({
    id: 'r-146', number: 'REQ-0146', title: 'Contractor onboarding portal', status: 'SUBMITTED', requestorId: 'p-grace', analystId: 'p-sam',
    description: 'SaaS portal for contractor onboarding, inductions and timesheets.', division: 'Corporate', businessUnit: 'People and Culture',
    businessPurpose: 'One place for contractor paperwork; replaces email and spreadsheets.', businessCriticality: 'MODERATE',
    thirdPartyInvolvement: true, thirdPartyDetails: 'SaaS provider hosted in Sydney.', systemIds: ['s-contractor'], assetIds: ['a-employee'],
    createdAt: d(-9), submittedDate: d(-7, 14), updatedAt: d(0, 8, 40), dueDate: d(14), questionnaireId: 'q-146',
    files: [{ id: 'f-1', name: 'Contractor portal - solution overview.pdf', size: 1_284_000, addedBy: 'p-grace', at: d(-7, 14), aiInput: true }],
  }),
  req({
    id: 'r-144', number: 'REQ-0144', title: 'Customer portal: payment page redesign', status: 'QUESTIONNAIRE_IN_PROGRESS', requestorId: 'p-priya', analystId: 'p-sam',
    description: 'Replace the embedded payment form with the gateway’s hosted fields and add saved cards.', division: 'Customer',
    businessUnit: 'Customer Operations', businessPurpose: 'Lower card-data scope and raise payment completion.', businessCriticality: 'HIGH',
    thirdPartyInvolvement: true, thirdPartyDetails: 'Payment gateway (existing provider).', regulatoryRequirements: 'PCI DSS v4.0',
    systemIds: ['s-portal'], assetIds: ['a-customer', 'a-cards'], createdAt: d(-15), submittedDate: d(-13), updatedAt: d(-2, 16), dueDate: d(6),
    questionnaireId: 'q-144',
    notes: [
      { id: 'n-2', authorId: 'p-sam', at: d(-5, 10), body: 'Questionnaire released. Section 3 covers saved cards; skip it if saved cards are out of scope.' },
      { id: 'n-3', authorId: 'p-priya', at: d(-2, 16), body: 'Saved cards are in scope. I will finish the questionnaire this week.' },
    ],
  }),
  req({
    id: 'r-141', number: 'REQ-0141', title: 'Field crew app offline mode', status: 'QUESTIONNAIRE_IN_PROGRESS', requestorId: 'p-daniel', analystId: 'p-sam',
    description: 'Cache jobs, forms and asset photos on the device so crews can work without coverage.', division: 'Operations',
    businessUnit: 'Field Services', businessPurpose: 'Crews lose about 40 minutes a day waiting for coverage.', businessCriticality: 'MODERATE',
    systemIds: ['s-field'], assetIds: [], createdAt: d(-20), submittedDate: d(-18), updatedAt: d(-1, 13), dueDate: d(3), questionnaireId: 'q-141',
  }),
  req({
    id: 'r-138', number: 'REQ-0138', title: 'Payroll move to CloudPay SaaS', status: 'RISK_ASSESSMENT_DRAFTED', requestorId: 'p-elena', analystId: 'p-sam',
    description: 'Move payroll processing from the on-premises system to CloudPay.', division: 'Finance', businessUnit: 'Payroll',
    businessPurpose: 'The on-premises payroll system reaches end of support in June.', businessCriticality: 'CRITICAL', assessmentType: 'PROJECT',
    thirdPartyInvolvement: true, thirdPartyDetails: 'CloudPay (SaaS), implementation partner.', regulatoryRequirements: 'Privacy Act; Fair Work record keeping.',
    systemIds: ['s-cloudpay'], assetIds: ['a-payroll', 'a-employee'], createdAt: d(-34), submittedDate: d(-32), updatedAt: d(0, 9, 5), dueDate: d(12),
    questionnaireId: 'q-138', assessmentId: 'as-138',
    files: [
      { id: 'f-2', name: 'CloudPay SOC 2 Type II bridge letter.pdf', size: 402_000, addedBy: 'p-elena', at: d(-30), aiInput: true },
      { id: 'f-3', name: 'Payroll data flows.xlsx', size: 88_000, addedBy: 'p-sam', at: d(-12) },
    ],
  }),
  req({
    id: 'r-135', number: 'REQ-0135', title: 'HR data warehouse consolidation', status: 'UNDER_REVIEW', requestorId: 'p-grace', analystId: 'p-sam',
    description: 'Combine three HR reporting stores into one warehouse with row-level security.', division: 'Corporate',
    businessUnit: 'People and Culture', businessPurpose: 'One source for workforce reporting.', businessCriticality: 'HIGH',
    systemIds: ['s-hrdw', 's-cloudpay'], assetIds: ['a-employee', 'a-payroll'], createdAt: d(-52), submittedDate: d(-50), updatedAt: d(-1, 17), dueDate: d(-2),
    questionnaireId: 'q-135', assessmentId: 'as-135',
  }),
  req({
    id: 'r-129', number: 'REQ-0129', title: 'Grid telemetry gateway replacement', status: 'CLOSED', requestorId: 'p-ahmed', analystId: 'p-mia',
    description: 'Replace the end-of-life telemetry gateway with a redundant pair.', division: 'Operations', businessUnit: 'Grid Operations',
    businessPurpose: 'The current gateway is out of support.', businessCriticality: 'CRITICAL', regulatoryRequirements: 'AESCSF; SOCI Act.',
    systemIds: ['s-telemetry'], assetIds: ['a-telemetry'], createdAt: d(-120), submittedDate: d(-118), updatedAt: d(-60), dueDate: d(-70),
    questionnaireId: 'q-129', assessmentId: 'as-129',
  }),
  req({
    id: 'r-122', number: 'REQ-0122', title: 'Customer portal: chat assistant pilot', status: 'CLOSED', requestorId: 'p-priya', analystId: 'p-sam',
    description: 'Pilot a chat assistant that answers billing questions on the portal.', division: 'Customer', businessUnit: 'Customer Operations',
    businessPurpose: 'Deflect simple billing calls.', businessCriticality: 'MODERATE', thirdPartyInvolvement: true, thirdPartyDetails: 'Chat platform provider.',
    systemIds: ['s-portal'], assetIds: ['a-customer'], createdAt: d(-140), submittedDate: d(-138), updatedAt: d(-88), dueDate: d(-95),
    questionnaireId: 'q-122', assessmentId: 'as-122',
  }),
  req({
    id: 'r-117', number: 'REQ-0117', title: 'Finance reporting cloud move', status: 'CLOSED', requestorId: 'p-hannah', analystId: 'p-mia',
    description: 'Move finance reporting to the cloud analytics platform.', division: 'Finance', businessUnit: 'Financial Control',
    businessPurpose: 'Retire the reporting servers.', businessCriticality: 'MODERATE', systemIds: ['s-finrep'], assetIds: ['a-fin'],
    createdAt: d(-200), submittedDate: d(-198), updatedAt: d(-150), dueDate: d(-160), questionnaireId: 'q-117', assessmentId: 'as-117',
  }),
  req({
    id: 'r-109', number: 'REQ-0109', title: 'Badge access system upgrade', status: 'CLOSED', requestorId: 'p-daniel', analystId: 'p-sam',
    description: 'Upgrade the badge access controllers and management server.', division: 'Corporate', businessUnit: 'Property',
    businessPurpose: 'Controllers are end of life.', businessCriticality: 'HIGH', systemIds: ['s-badge'], assetIds: ['a-badge'],
    createdAt: d(-260), submittedDate: d(-258), updatedAt: d(-200), dueDate: d(-215), questionnaireId: 'q-109', assessmentId: 'as-109',
  }),
];

/* ---------- Questionnaires ---------- */

function questionsBase(prefix: string, answered: boolean): Question[] {
  const a = <T,>(v: T) => (answered ? v : null);
  return [
    { id: `${prefix}-1`, section: 'Data and privacy', text: 'What personal information will the change collect, store or process?', help: 'List categories, not records. For example: names, contact details, bank details.', answerType: 'LONG_TEXT', required: true, answer: a('Names, contact details and account history for customers.') },
    { id: `${prefix}-2`, section: 'Data and privacy', text: 'Where will the data be stored?', answerType: 'SINGLE_SELECT', options: ['Australia only', 'Australia and overseas', 'Overseas only', 'Not sure yet'], required: true, answer: a('Australia only') },
    { id: `${prefix}-3`, section: 'Data and privacy', text: 'Has a privacy impact assessment been completed?', answerType: 'BOOLEAN', required: true, answer: a('Yes') },
    { id: `${prefix}-4`, section: 'Access', text: 'Who will have administrative access?', help: 'Roles, not names.', answerType: 'LONG_TEXT', required: true, answer: a('Two platform engineers and the provider’s support team through a brokered session.') },
    { id: `${prefix}-5`, section: 'Access', text: 'Which sign-in methods will people use?', answerType: 'MULTI_SELECT', options: ['Corporate single sign-on', 'Local accounts', 'Multi-factor authentication', 'Shared accounts'], required: true, answer: a(['Corporate single sign-on', 'Multi-factor authentication']) },
    { id: `${prefix}-6`, section: 'Resilience', text: 'What is the longest outage the business can tolerate?', answerType: 'SINGLE_SELECT', options: ['Under 1 hour', '1 to 4 hours', '4 to 24 hours', 'More than a day'], required: true, answer: a('4 to 24 hours') },
    { id: `${prefix}-7`, section: 'Resilience', text: 'When do you plan to go live?', answerType: 'DATE', required: false, answer: a(d(45).slice(0, 10)) },
  ];
}

const q144: Question[] = [
  { id: 'q144-1', section: 'Card data', text: 'Will card numbers ever pass through our servers?', help: 'With hosted fields the gateway collects the card number directly.', answerType: 'SINGLE_SELECT', options: ['No, hosted fields only', 'Yes, briefly in memory', 'Yes, and we store them', 'Not sure'], required: true, answer: 'No, hosted fields only' },
  { id: 'q144-2', section: 'Card data', text: 'Which PCI DSS self-assessment questionnaire applies today?', answerType: 'SINGLE_SELECT', options: ['SAQ A', 'SAQ A-EP', 'SAQ D', 'Not sure'], required: true, answer: 'SAQ A-EP' },
  { id: 'q144-3', section: 'Card data', text: 'Describe how the payment page is protected from script injection.', help: 'For example: content security policy, script integrity checks, change monitoring.', answerType: 'LONG_TEXT', required: true, answer: null },
  { id: 'q144-4', section: 'Saved cards', text: 'Will customers be able to save cards for later?', answerType: 'BOOLEAN', required: true, answer: 'Yes' },
  { id: 'q144-5', section: 'Saved cards', text: 'Where are saved-card tokens stored?', answerType: 'SINGLE_SELECT', options: ['Gateway token vault', 'Our database', 'Both'], required: true, showIf: { questionId: 'q144-4', equals: 'Yes' }, answer: null },
  { id: 'q144-6', section: 'Saved cards', text: 'How does a customer remove a saved card?', answerType: 'LONG_TEXT', required: true, showIf: { questionId: 'q144-4', equals: 'Yes' }, answer: null },
  { id: 'q144-7', section: 'Change and testing', text: 'Which environments will test the new page before go-live?', answerType: 'MULTI_SELECT', options: ['Development', 'Test', 'Pre-production', 'Production pilot'], required: true, answer: ['Test', 'Pre-production'] },
  { id: 'q144-8', section: 'Change and testing', text: 'Planned go-live date', answerType: 'DATE', required: false, answer: null },
];

const q146: Question[] = [
  { id: 'q146-1', section: 'Data and privacy', text: 'What contractor information will the portal hold?', help: 'Categories, not records.', answerType: 'LONG_TEXT', required: true },
  { id: 'q146-2', section: 'Data and privacy', text: 'Will the portal hold identity documents such as licences or passports?', answerType: 'BOOLEAN', required: true, proposal: 'add' },
  { id: 'q146-3', section: 'Data and privacy', text: 'How long are identity documents kept after a contractor leaves?', answerType: 'SINGLE_SELECT', options: ['Deleted at exit', 'Up to 1 year', 'Up to 7 years', 'Not decided'], required: true, showIf: { questionId: 'q146-2', equals: 'Yes' }, proposal: 'add' },
  { id: 'q146-4', section: 'Access', text: 'How will contractors sign in?', answerType: 'SINGLE_SELECT', options: ['Provider accounts with MFA', 'Corporate single sign-on', 'Email link only'], required: true },
  { id: 'q146-5', section: 'Access', text: 'Who approves a contractor’s access to company systems?', answerType: 'LONG_TEXT', required: true, proposal: 'change' },
  { id: 'q146-6', section: 'Supplier', text: 'Has the provider completed our supplier security assessment?', answerType: 'BOOLEAN', required: true },
  { id: 'q146-7', section: 'Supplier', text: 'Which certifications does the provider hold?', answerType: 'MULTI_SELECT', options: ['ISO/IEC 27001', 'SOC 2 Type II', 'IRAP', 'None'], required: false, proposal: 'add' },
];

const questionnaires: Questionnaire[] = [
  { id: 'q-146', number: 'QST-0146', title: 'Contractor onboarding portal', requestId: 'r-146', status: 'DRAFTING', generatedDate: d(0, 8, 40), releasedDate: null, submittedDate: null, dueDate: null, questions: q146 },
  { id: 'q-144', number: 'QST-0144', title: 'Payment page redesign', requestId: 'r-144', status: 'RELEASED', generatedDate: d(-6), releasedDate: d(-5, 10), submittedDate: null, dueDate: d(2), questions: q144 },
  { id: 'q-141', number: 'QST-0141', title: 'Field crew app offline mode', requestId: 'r-141', status: 'SUBMITTED', generatedDate: d(-12), releasedDate: d(-11), submittedDate: d(-1, 13), dueDate: d(-4), questions: questionsBase('q141', true) },
  { id: 'q-138', number: 'QST-0138', title: 'Payroll move to CloudPay SaaS', requestId: 'r-138', status: 'REVIEWED', generatedDate: d(-28), releasedDate: d(-27), submittedDate: d(-20), dueDate: d(-21), questions: questionsBase('q138', true) },
  { id: 'q-135', number: 'QST-0135', title: 'HR data warehouse consolidation', requestId: 'r-135', status: 'REVIEWED', generatedDate: d(-46), releasedDate: d(-45), submittedDate: d(-38), dueDate: d(-38), questions: questionsBase('q135', true) },
  { id: 'q-129', number: 'QST-0129', title: 'Grid telemetry gateway replacement', requestId: 'r-129', status: 'REVIEWED', generatedDate: d(-114), releasedDate: d(-113), submittedDate: d(-104), dueDate: d(-104), questions: questionsBase('q129', true) },
  { id: 'q-122', number: 'QST-0122', title: 'Chat assistant pilot', requestId: 'r-122', status: 'REVIEWED', generatedDate: d(-134), releasedDate: d(-133), submittedDate: d(-125), dueDate: d(-126), questions: questionsBase('q122', true) },
  { id: 'q-117', number: 'QST-0117', title: 'Finance reporting cloud move', requestId: 'r-117', status: 'REVIEWED', generatedDate: d(-194), releasedDate: d(-193), submittedDate: d(-185), dueDate: d(-186), questions: questionsBase('q117', true) },
  { id: 'q-109', number: 'QST-0109', title: 'Badge access system upgrade', requestId: 'r-109', status: 'REVIEWED', generatedDate: d(-254), releasedDate: d(-253), submittedDate: d(-245), dueDate: d(-246), questions: questionsBase('q109', true) },
];

/* ---------- Assessments ---------- */

const assessments: Assessment[] = [
  {
    id: 'as-138', number: 'RA-0138', requestId: 'r-138', status: 'IN_REVIEW', stage: 'DRAFTING', round: 0, generatedDate: d(-8),
    approvalDate: null, nextReviewDate: null, overallRating: 'High', overallControlEffectiveness: 'PARTIALLY_EFFECTIVE', reviewed: false,
    summary: 'Moving payroll to CloudPay concentrates bank details and tax file numbers with one provider. The provider’s controls are mature, but the integration and our own administration of the tenant carry most of the residual risk.',
    recommendationsSummary: 'Enforce single sign-on with MFA for all administrators, require dual approval for bank-detail changes, and keep an offline payroll file for the first three pay runs.',
    history: [
      { at: d(-8, 11), actorId: 'p-sam', text: 'Generated an assessment draft with AI from the questionnaire and two files' },
      { at: d(-6, 14), actorId: 'p-sam', text: 'Confirmed 3 AI-proposed risks and edited 2' },
    ],
  },
  {
    id: 'as-135', number: 'RA-0135', requestId: 'r-135', status: 'IN_REVIEW', stage: 'ACCEPTANCE_ROUND', round: 1, generatedDate: d(-30),
    approvalDate: null, nextReviewDate: null, overallRating: 'High', overallControlEffectiveness: 'PARTIALLY_EFFECTIVE', reviewed: true,
    summary: 'Consolidation reduces the number of stores holding employee data, but the new warehouse becomes a single, attractive target. Row-level security is designed but not yet tested at scale.',
    recommendationsSummary: 'Test row-level security with real role mappings before go-live, mask tax file numbers in reporting views, and log every export.',
    history: [
      { at: d(-30, 9), actorId: 'p-sam', text: 'Generated an assessment draft with AI' },
      { at: d(-12, 15), actorId: 'p-sam', text: 'Closed response round 1 and decided 4 proposals' },
      { at: d(-3, 10), actorId: 'p-sam', text: 'Marked the assessment reviewed' },
      { at: d(-3, 10, 5), actorId: 'p-sam', text: 'Submitted the final assessment: acceptance round 1 opened' },
    ],
  },
  {
    id: 'as-129', number: 'RA-0129', requestId: 'r-129', status: 'APPROVED', stage: 'RELEASED', round: 1, generatedDate: d(-100),
    approvalDate: d(-60), nextReviewDate: d(305), overallRating: 'Critical', overallControlEffectiveness: 'PARTIALLY_EFFECTIVE', reviewed: true,
    summary: 'The replacement gateway removes an unsupported platform from the control centre. Until segmentation is complete, a compromise of corporate IT could reach telemetry.',
    recommendationsSummary: 'Finish OT segmentation, move vendor access to the session broker, and exercise the incident runbook with grid operations.',
    history: [{ at: d(-60, 16), actorId: 'p-mia', text: 'Released the assessment and closed the request' }],
  },
  {
    id: 'as-122', number: 'RA-0122', requestId: 'r-122', status: 'APPROVED', stage: 'RELEASED', round: 1, generatedDate: d(-118),
    approvalDate: d(-88), nextReviewDate: d(277), overallRating: 'Moderate', overallControlEffectiveness: 'EFFECTIVE', reviewed: true,
    summary: 'The chat assistant answers from public billing content only and cannot see account data. The main exposure is wrong answers and prompt manipulation.',
    recommendationsSummary: 'Keep the assistant away from account data, review transcripts weekly during the pilot, and show a clear hand-off to a person.',
    history: [{ at: d(-88, 11), actorId: 'p-sam', text: 'Released the assessment and closed the request' }],
  },
  {
    id: 'as-117', number: 'RA-0117', requestId: 'r-117', status: 'APPROVED', stage: 'RELEASED', round: 0, generatedDate: d(-180),
    approvalDate: d(-150), nextReviewDate: d(215), overallRating: 'Moderate', overallControlEffectiveness: 'EFFECTIVE', reviewed: true,
    summary: 'Reporting moves to a managed platform with stronger logging than the servers it replaces.',
    recommendationsSummary: 'Restrict exports of draft statements and keep the legacy servers read-only for 90 days.',
    history: [{ at: d(-150, 11), actorId: 'p-mia', text: 'Released the assessment and closed the request' }],
  },
  {
    id: 'as-109', number: 'RA-0109', requestId: 'r-109', status: 'APPROVED', stage: 'RELEASED', round: 0, generatedDate: d(-240),
    approvalDate: d(-200), nextReviewDate: d(165), overallRating: 'High', overallControlEffectiveness: 'PARTIALLY_EFFECTIVE', reviewed: true,
    summary: 'New controllers support encrypted badges, but legacy badges stay valid until the re-badging programme finishes.',
    recommendationsSummary: 'Finish re-badging, disable legacy badge formats, and send access logs to the SIEM.',
    history: [{ at: d(-200, 11), actorId: 'p-sam', text: 'Released the assessment and closed the request' }],
  },
];

/* ---------- Risks ---------- */

let riskNo = 300;
function risk(r: Partial<Risk> & Pick<Risk, 'id' | 'assessmentId' | 'title' | 'riskTypeId'> & { iL: Level; iC: Level; rL: Level; rC: Level }): Risk {
  const { iL, iC, rL, rC, ...rest } = r;
  riskNo += 1;
  return {
    number: `RSK-${riskNo}`,
    riskStatement: '',
    riskCause: '',
    potentialImpact: '',
    systemId: null,
    assetId: null,
    inherentL: iL,
    inherentC: iC,
    residualL: rL,
    residualC: rC,
    residualRationale: '',
    velocity: 'MODERATE',
    ownerId: null,
    executiveId: null,
    identifiedDate: d(-20),
    targetDate: null,
    closureDate: null,
    treatmentAction: null,
    decision: null,
    executiveDecision: null,
    reviewDate: null,
    treatmentPlan: '',
    treatmentOwnerId: null,
    treatmentResolveDate: null,
    treatmentStatus: null,
    progressNotes: [],
    controls: [],
    contestPoints: [],
    aiProposed: false,
    withdrawn: false,
    history: [],
    ...rest,
  };
}

const risks: Risk[] = [
  // RA-0138: drafting, with AI proposals still to confirm
  risk({ id: 'k-1', assessmentId: 'as-138', title: 'Tenant administrators without MFA', riskTypeId: 'rt-access', systemId: 's-cloudpay', assetId: 'a-payroll', iL: 4, iC: 5, rL: 3, rC: 5,
    riskStatement: 'An attacker who phishes a CloudPay administrator could change pay rates or bank details for every employee.',
    riskCause: 'CloudPay local admin accounts are allowed during migration.', potentialImpact: 'Payroll fraud and loss of employee trust.',
    residualRationale: 'SSO is planned but not enforced until cut-over.', ownerId: 'p-elena', executiveId: 'p-tom', treatmentAction: 'TREAT',
    treatmentPlan: 'Enforce single sign-on with MFA for all administrators before cut-over; remove local accounts.', treatmentOwnerId: 'p-daniel', treatmentResolveDate: d(20),
    controls: [{ controlId: 'c-01', status: 'PLANNED', effectiveness: 'NOT_ASSESSED', dueDate: d(20) }, { controlId: 'c-05', status: 'EXISTING', effectiveness: 'PARTIALLY_EFFECTIVE' }],
    history: [{ at: d(-6, 14), actorId: 'p-sam', text: 'Confirmed the AI-proposed risk and raised residual consequence to Severe' }] }),
  risk({ id: 'k-2', assessmentId: 'as-138', title: 'Bank details changed without a second approver', riskTypeId: 'rt-fraud', systemId: 's-cloudpay', assetId: 'a-payroll', iL: 3, iC: 4, rL: 2, rC: 4,
    riskStatement: 'A single payroll officer can change an employee’s bank account, so a social-engineering request could divert pay.',
    ownerId: 'p-elena', treatmentAction: 'TREAT', treatmentPlan: 'Configure dual approval for bank-detail changes in CloudPay.', treatmentOwnerId: 'p-elena', treatmentResolveDate: d(30),
    controls: [{ controlId: 'c-09', status: 'PLANNED', effectiveness: 'NOT_ASSESSED', dueDate: d(30) }] }),
  risk({ id: 'k-3', assessmentId: 'as-138', title: 'Payroll data held offshore by a sub-processor', riskTypeId: 'rt-privacy', systemId: 's-cloudpay', assetId: 'a-payroll', iL: 3, iC: 3, rL: 2, rC: 3,
    riskStatement: 'CloudPay’s support sub-processor can view payroll records from overseas.', aiProposed: true, ownerId: 'p-elena', treatmentAction: 'ACCEPT' }),
  risk({ id: 'k-4', assessmentId: 'as-138', title: 'Integration credentials stored in scripts', riskTypeId: 'rt-config', systemId: 's-cloudpay', iL: 3, iC: 4, rL: 3, rC: 4,
    riskStatement: 'The nightly HR feed authenticates with a password kept in a script on a shared server.', aiProposed: true }),
  risk({ id: 'k-5', assessmentId: 'as-138', title: 'No offline fallback for the first pay runs', riskTypeId: 'rt-outage', systemId: 's-cloudpay', iL: 2, iC: 4, rL: 2, rC: 3,
    riskStatement: 'If CloudPay is unavailable on pay day there is no tested way to pay staff.', ownerId: 'p-elena', treatmentAction: 'TREAT',
    treatmentPlan: 'Keep an offline payroll file and a manual bank upload procedure for the first three pay runs.' }),

  // RA-0135: acceptance round open, decisions waiting for Elena and Tom
  risk({ id: 'k-6', assessmentId: 'as-135', title: 'Row-level security misses edge-case roles', riskTypeId: 'rt-access', systemId: 's-hrdw', assetId: 'a-employee', iL: 4, iC: 4, rL: 3, rC: 4,
    riskStatement: 'Managers with acting arrangements could see records outside their reporting line.',
    riskCause: 'Acting and delegated roles are mapped by hand and the security rules were written for substantive roles only.',
    potentialImpact: 'Pay, performance and medical notes are seen by people with no need to know, and a notifiable privacy breach follows.', ownerId: 'p-elena', executiveId: 'p-tom', treatmentAction: 'TREAT',
    treatmentPlan: 'Test row-level security against every acting and delegated role mapping before go-live.', treatmentOwnerId: 'p-daniel', treatmentResolveDate: d(25),
    residualRationale: 'Design reviewed; testing not yet done.',
    controls: [{ controlId: 'c-05', status: 'EXISTING', effectiveness: 'PARTIALLY_EFFECTIVE' }, { controlId: 'c-08', status: 'PLANNED', effectiveness: 'NOT_ASSESSED', dueDate: d(25) }],
    contestPoints: [{ id: 'cp-1', raisedBy: 'p-elena', at: d(-1, 15), field: 'Treatment resolve date', reason: 'Testing needs the January role refresh. 25 days is not realistic; suggest end of February.', status: 'OPEN' }] }),
  risk({ id: 'k-7', assessmentId: 'as-135', title: 'Tax file numbers visible in reporting views', riskTypeId: 'rt-privacy', systemId: 's-hrdw', assetId: 'a-payroll', iL: 3, iC: 4, rL: 2, rC: 3,
    riskStatement: 'Analysts building reports can read unmasked tax file numbers.',
    riskCause: 'Reporting views were copied from the source tables without masking.',
    potentialImpact: 'Tax file numbers are exposed to about forty report authors, in breach of the TFN rule.', ownerId: 'p-elena', treatmentAction: 'TREAT',
    treatmentPlan: 'Mask tax file numbers in all reporting views.', treatmentOwnerId: 'p-grace', treatmentResolveDate: d(14) }),
  risk({ id: 'k-8', assessmentId: 'as-135', title: 'Bulk export of employee data', riskTypeId: 'rt-leak', systemId: 's-hrdw', assetId: 'a-employee', iL: 5, iC: 5, rL: 4, rC: 5, velocity: 'HIGH',
    riskStatement: 'Any report author can export the full employee table to a spreadsheet.',
    riskCause: 'Export is on by default for every workspace and nothing records who exports what.',
    potentialImpact: 'One lost laptop or one mistaken email discloses the records of every employee.', ownerId: 'p-grace', executiveId: 'p-tom', treatmentAction: 'TREAT',
    treatmentPlan: 'Limit exports to aggregated views and log every export to the SIEM.', treatmentOwnerId: 'p-daniel', treatmentResolveDate: d(35),
    controls: [{ controlId: 'c-12', status: 'PLANNED', effectiveness: 'NOT_ASSESSED', dueDate: d(35) }] }),
  risk({ id: 'k-9', assessmentId: 'as-135', title: 'Stale accounts from the retired stores', riskTypeId: 'rt-access', systemId: 's-hrdw', iL: 2, iC: 3, rL: 1, rC: 3,
    riskStatement: 'Service accounts from the three retired stores may keep access to the new warehouse.', ownerId: 'p-elena', treatmentAction: 'ACCEPT',
    decision: { by: 'p-elena', at: d(-1, 16), action: 'ACCEPT', rationale: 'Accounts are disabled at decommissioning, already scheduled for February.' } }),

  // RA-0129: released, treatments tracked
  risk({ id: 'k-10', assessmentId: 'as-129', title: 'Flat network between corporate IT and OT', riskTypeId: 'rt-access', systemId: 's-telemetry', assetId: 'a-telemetry', iL: 4, iC: 5, rL: 4, rC: 5, velocity: 'VERY_HIGH',
    riskStatement: 'A compromised corporate workstation could reach the telemetry gateway.', ownerId: 'p-ahmed', executiveId: 'p-tom', treatmentAction: 'TREAT',
    decision: { by: 'p-tom', at: d(-61), action: 'TREAT', rationale: 'Segmentation is funded in this financial year.' },
    executiveDecision: { by: 'p-tom', at: d(-61), approved: true, rationale: 'Critical: decided by the executive approver.' },
    treatmentPlan: 'Put an inspected conduit between corporate IT and OT; remove direct routes.', treatmentOwnerId: 'p-ahmed', treatmentResolveDate: d(-9), treatmentStatus: 'OVERDUE',
    progressNotes: [
      { id: 'pn-1', authorId: 'p-ahmed', at: d(-30), body: 'Firewall pair delivered and racked.' },
      { id: 'pn-2', authorId: 'p-ahmed', at: d(-12), body: 'Rule base drafted; change window moved to January by grid operations.' },
    ],
    controls: [{ controlId: 'c-10', status: 'PLANNED', effectiveness: 'NOT_ASSESSED', dueDate: d(-9) }, { controlId: 'c-08', status: 'EXISTING', effectiveness: 'PARTIALLY_EFFECTIVE' }] }),
  risk({ id: 'k-11', assessmentId: 'as-129', title: 'Vendor connects with a shared VPN account', riskTypeId: 'rt-third', systemId: 's-telemetry', iL: 3, iC: 5, rL: 2, rC: 5,
    riskStatement: 'The gateway vendor uses a shared VPN account, so actions cannot be traced to a person.', ownerId: 'p-ahmed', executiveId: 'p-tom', treatmentAction: 'TREAT',
    decision: { by: 'p-ahmed', at: d(-61), action: 'TREAT', rationale: 'Move to the session broker.' },
    executiveDecision: { by: 'p-tom', at: d(-61), approved: true, rationale: 'Approved.' },
    treatmentPlan: 'Move the vendor to brokered, recorded sessions with named accounts.', treatmentOwnerId: 'p-ahmed', treatmentResolveDate: d(9), treatmentStatus: 'IN_PROGRESS',
    progressNotes: [{ id: 'pn-3', authorId: 'p-ahmed', at: d(-6), body: 'Broker licences bought; vendor accounts requested.' }],
    controls: [{ controlId: 'c-14', status: 'PLANNED', effectiveness: 'NOT_ASSESSED', dueDate: d(9) }] }),
  risk({ id: 'k-12', assessmentId: 'as-129', title: 'Runbook untested for telemetry loss', riskTypeId: 'rt-outage', systemId: 's-telemetry', iL: 2, iC: 4, rL: 2, rC: 3,
    riskStatement: 'Operators have not rehearsed losing telemetry from a region.', ownerId: 'p-ahmed', treatmentAction: 'TREAT',
    decision: { by: 'p-ahmed', at: d(-61), action: 'TREAT', rationale: 'Exercise scheduled.' },
    treatmentPlan: 'Run a tabletop exercise with grid operations.', treatmentOwnerId: 'p-ahmed', treatmentResolveDate: d(-20), treatmentStatus: 'COMPLETE',
    controls: [{ controlId: 'c-11', status: 'IMPLEMENTED', effectiveness: 'EFFECTIVE' }] }),

  // RA-0122: released
  risk({ id: 'k-13', assessmentId: 'as-122', title: 'Assistant gives wrong billing advice', riskTypeId: 'rt-reg', systemId: 's-portal', iL: 3, iC: 2, rL: 2, rC: 2,
    riskStatement: 'Customers could act on an incorrect answer about concessions or payment plans.', ownerId: 'p-priya', treatmentAction: 'ACCEPT',
    decision: { by: 'p-priya', at: d(-89), action: 'ACCEPT', rationale: 'Answers come from approved content and every chat offers a person.' }, reviewDate: d(4) }),
  risk({ id: 'k-14', assessmentId: 'as-122', title: 'Prompt manipulation reveals internal notes', riskTypeId: 'rt-leak', systemId: 's-portal', iL: 3, iC: 3, rL: 2, rC: 3,
    riskStatement: 'A crafted question could make the assistant repeat internal guidance not meant for customers.', ownerId: 'p-priya', treatmentAction: 'TREAT',
    decision: { by: 'p-priya', at: d(-89), action: 'TREAT', rationale: 'Remove internal notes from the source content.' },
    treatmentPlan: 'Strip internal notes from the knowledge base and add an output filter.', treatmentOwnerId: 'p-priya', treatmentResolveDate: d(5), treatmentStatus: 'IN_PROGRESS',
    progressNotes: [{ id: 'pn-4', authorId: 'p-priya', at: d(-10), body: 'Knowledge base cleaned; output filter in test.' }] }),

  // RA-0117: released
  risk({ id: 'k-15', assessmentId: 'as-117', title: 'Draft statements exported before sign-off', riskTypeId: 'rt-leak', systemId: 's-finrep', assetId: 'a-fin', iL: 2, iC: 4, rL: 2, rC: 3,
    riskStatement: 'Draft results could leak before market announcement.', ownerId: 'p-hannah', treatmentAction: 'TREAT',
    decision: { by: 'p-hannah', at: d(-151), action: 'TREAT', rationale: 'Restrict exports.' },
    treatmentPlan: 'Restrict exports of draft statements to the financial controller.', treatmentOwnerId: 'p-hannah', treatmentResolveDate: d(-120), treatmentStatus: 'COMPLETE',
    controls: [{ controlId: 'c-12', status: 'IMPLEMENTED', effectiveness: 'EFFECTIVE' }] }),
  risk({ id: 'k-16', assessmentId: 'as-117', title: 'Legacy servers left online', riskTypeId: 'rt-config', systemId: 's-finrep', iL: 2, iC: 2, rL: 1, rC: 2,
    riskStatement: 'Unpatched legacy reporting servers stay reachable after the move.', ownerId: 'p-hannah', treatmentAction: 'ACCEPT',
    decision: { by: 'p-hannah', at: d(-151), action: 'ACCEPT', rationale: 'Read-only for 90 days, then switched off.' }, reviewDate: d(-3) }),

  // RA-0109: released
  risk({ id: 'k-17', assessmentId: 'as-109', title: 'Legacy badges can be cloned', riskTypeId: 'rt-access', systemId: 's-badge', iL: 3, iC: 4, rL: 3, rC: 3,
    riskStatement: 'Legacy proximity badges can be copied with cheap readers.', ownerId: 'p-daniel', executiveId: 'p-tom', treatmentAction: 'TREAT',
    decision: { by: 'p-daniel', at: d(-201), action: 'TREAT', rationale: 'Re-badging funded.' },
    treatmentPlan: 'Finish re-badging and disable legacy formats.', treatmentOwnerId: 'p-daniel', treatmentResolveDate: d(-14), treatmentStatus: 'OVERDUE',
    progressNotes: [{ id: 'pn-5', authorId: 'p-daniel', at: d(-40), body: 'Four of six depots re-badged.' }] }),
  risk({ id: 'k-18', assessmentId: 'as-109', title: 'Access logs not monitored', riskTypeId: 'rt-insider', systemId: 's-badge', assetId: 'a-badge', iL: 3, iC: 2, rL: 2, rC: 2,
    riskStatement: 'Out-of-hours access to depots is not reviewed.', ownerId: 'p-daniel', treatmentAction: 'TREAT',
    decision: { by: 'p-daniel', at: d(-201), action: 'TREAT', rationale: 'Send logs to the SIEM.' },
    treatmentPlan: 'Send badge logs to the SIEM and alert on out-of-hours entry.', treatmentOwnerId: 'p-daniel', treatmentResolveDate: d(12), treatmentStatus: 'NOT_STARTED' }),
];

/* ---------- Notifications and activity ---------- */

const notifications: Notification[] = [
  { id: 'nt-1', personId: 'p-priya', at: d(-5, 10), kind: 'questionnaire', text: 'QST-0144 is ready for you to answer. Due 7 Dec.', href: '/app/questionnaires/q-144', read: false },
  { id: 'nt-2', personId: 'p-priya', at: d(-88, 11), kind: 'released', text: 'RA-0122 has been released. Read the assessment.', href: '/app/assessments/as-122', read: true },
  { id: 'nt-3', personId: 'p-priya', at: d(-1, 9), kind: 'reminder', text: 'Treatment on RSK-314 is due in 5 days.', href: '/app/my-risks/k-14', read: false },
  { id: 'nt-4', personId: 'p-elena', at: d(-3, 10, 5), kind: 'decision', text: 'RA-0135 needs your decision on 3 risks.', href: '/app/assessments/as-135', read: false },
  { id: 'nt-5', personId: 'p-tom', at: d(-3, 10, 5), kind: 'decision', text: 'RA-0135 needs your approval on 2 High risks.', href: '/app/assessments/as-135', read: false },
  { id: 'nt-6', personId: 'p-sam', at: d(-1, 13), kind: 'submitted', text: 'QST-0141 has been submitted by Daniel Ortiz.', href: '/app/review/questionnaires/q-141', read: false },
  { id: 'nt-7', personId: 'p-sam', at: d(-1, 15), kind: 'returned', text: 'Elena Marsh raised a contest point on RSK-306.', href: '/app/review/assessments/as-135', read: false },
  { id: 'nt-8', personId: 'p-sam', at: d(0, 8, 41), kind: 'assigned', text: 'The questionnaire for REQ-0146 is ready to review.', href: '/app/review/questionnaires/q-146', read: true },
  { id: 'nt-9', personId: 'p-tom', at: d(-9, 7), kind: 'reminder', text: 'Treatment on RSK-310 is overdue.', href: '/app/my-risks/k-10', read: true },
];

const activity: ActivityItem[] = [
  { id: 'ac-1', at: d(0, 8, 40), actorId: 'p-sam', text: 'generated a questionnaire for REQ-0146', href: '/app/review/questionnaires/q-146' },
  { id: 'ac-2', at: d(-1, 16), actorId: 'p-elena', text: 'accepted RSK-309 on RA-0135', href: '/app/review/assessments/as-135' },
  { id: 'ac-3', at: d(-1, 15), actorId: 'p-elena', text: 'raised a contest point on RSK-306', href: '/app/review/assessments/as-135' },
  { id: 'ac-4', at: d(-1, 13), actorId: 'p-daniel', text: 'submitted QST-0141', href: '/app/review/questionnaires/q-141' },
  { id: 'ac-5', at: d(-1, 9, 10), actorId: 'p-hannah', text: 'submitted REQ-0150', href: '/app/review/requests/r-150' },
  { id: 'ac-6', at: d(-3, 10, 5), actorId: 'p-sam', text: 'opened acceptance round 1 on RA-0135', href: '/app/review/assessments/as-135' },
  { id: 'ac-7', at: d(-4, 11), actorId: 'p-priya', text: 'submitted REQ-0147', href: '/app/review/requests/r-147' },
];

export function createSeed(): DB {
  return {
    people,
    requests,
    questionnaires,
    assessments,
    risks,
    riskTypes,
    controls,
    systems,
    assets,
    notifications,
    activity,
    seq: 500,
  };
}

export { d as daysFromTodayIso };
