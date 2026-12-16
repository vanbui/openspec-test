import type { Control, InfoAsset, InfoSystem, Person, Persona, RiskType } from './types';

/* Invented people. Any resemblance to real people is accidental. */
export const people: Person[] = [
  { id: 'p-priya', name: 'Priya Nair', initials: 'PN', title: 'Product owner, Customer portal', businessUnit: 'Customer Operations', role: 'requestor' },
  { id: 'p-sam', name: 'Sam Okafor', initials: 'SO', title: 'Security analyst', businessUnit: 'Cyber Security', role: 'analyst' },
  { id: 'p-elena', name: 'Elena Marsh', initials: 'EM', title: 'Payroll manager', businessUnit: 'Finance', role: 'requestor' },
  { id: 'p-tom', name: 'Tom Reyes', initials: 'TR', title: 'Chief operating officer', businessUnit: 'Executive', role: 'requestor' },
  { id: 'p-mia', name: 'Mia Chen', initials: 'MC', title: 'Security analyst', businessUnit: 'Cyber Security', role: 'analyst' },
  { id: 'p-daniel', name: 'Daniel Ortiz', initials: 'DO', title: 'Platform lead', businessUnit: 'Corporate IT', role: 'requestor' },
  { id: 'p-grace', name: 'Grace Liu', initials: 'GL', title: 'HR systems lead', businessUnit: 'People and Culture', role: 'requestor' },
  { id: 'p-ahmed', name: 'Ahmed Siddiqui', initials: 'AS', title: 'Network engineering manager', businessUnit: 'Grid Operations', role: 'requestor' },
  { id: 'p-hannah', name: 'Hannah Brooks', initials: 'HB', title: 'Procurement lead', businessUnit: 'Finance', role: 'requestor' },
];

export const personas: Persona[] = [
  {
    key: 'requestor',
    personId: 'p-priya',
    label: 'Requestor',
    summary: 'Raises requests, answers questionnaires, reads released assessments.',
  },
  {
    key: 'owner',
    personId: 'p-elena',
    label: 'Risk owner',
    summary: 'A Requestor named on risks: accepts or treats them and tracks treatments.',
  },
  {
    key: 'executive',
    personId: 'p-tom',
    label: 'Executive approver',
    summary: 'Approves decisions on High risks and decides Critical ones.',
  },
  {
    key: 'analyst',
    personId: 'p-sam',
    label: 'Security analyst',
    summary: 'Triages requests, curates questionnaires and assessments, releases them.',
  },
];

export const riskTypes: RiskType[] = [
  { id: 'rt-access', name: 'Unauthorised access', category: 'Confidentiality', description: 'Access to systems or data by people or services without approval.' },
  { id: 'rt-leak', name: 'Data leakage', category: 'Confidentiality', description: 'Sensitive data leaves its approved boundary, by accident or on purpose.' },
  { id: 'rt-third', name: 'Third-party compromise', category: 'Supply chain', description: 'A supplier, vendor or service provider is compromised and that reaches us.' },
  { id: 'rt-outage', name: 'Service disruption', category: 'Availability', description: 'A business service is unavailable or degraded beyond its tolerance.' },
  { id: 'rt-fraud', name: 'Payment fraud', category: 'Integrity', description: 'Payments are diverted, altered or initiated without authority.' },
  { id: 'rt-privacy', name: 'Privacy breach', category: 'Compliance', description: 'Personal information is handled in a way the privacy principles do not allow.' },
  { id: 'rt-malware', name: 'Malware and ransomware', category: 'Integrity', description: 'Malicious code runs on an endpoint, server or service.' },
  { id: 'rt-config', name: 'Misconfiguration', category: 'Integrity', description: 'A setting leaves a system more exposed than its design intends.' },
  { id: 'rt-insider', name: 'Insider misuse', category: 'Confidentiality', description: 'Someone with legitimate access uses it outside their role.' },
  { id: 'rt-reg', name: 'Regulatory non-compliance', category: 'Compliance', description: 'An obligation under law, licence or code is not met.' },
];

export const controls: Control[] = [
  { id: 'c-01', number: 'CTL-001', name: 'Multi-factor authentication for remote access', description: 'Remote and privileged access requires a phishing-resistant second factor.', controlType: 'PREVENTIVE', framework: 'Essential Eight', frameworkVersion: '2023', controlReference: 'MFA · ML2' },
  { id: 'c-02', number: 'CTL-002', name: 'Application control on workstations', description: 'Only approved executables, scripts and installers run on user workstations.', controlType: 'PREVENTIVE', framework: 'Essential Eight', frameworkVersion: '2023', controlReference: 'App control · ML2' },
  { id: 'c-03', number: 'CTL-003', name: 'Patch internet-facing services within 48 hours', description: 'Critical vulnerabilities in internet-facing services are patched or mitigated within two days.', controlType: 'CORRECTIVE', framework: 'Essential Eight', frameworkVersion: '2023', controlReference: 'Patch apps · ML2' },
  { id: 'c-04', number: 'CTL-004', name: 'Daily backups with offline copy', description: 'Backups run daily, one copy is offline, and restores are tested each quarter.', controlType: 'CORRECTIVE', framework: 'Essential Eight', frameworkVersion: '2023', controlReference: 'Backups · ML2' },
  { id: 'c-05', number: 'CTL-005', name: 'Privileged access reviewed quarterly', description: 'Owners confirm every privileged account each quarter; unconfirmed accounts are disabled.', controlType: 'DETECTIVE', framework: 'ISO/IEC 27001', frameworkVersion: '2022', controlReference: 'A.5.18' },
  { id: 'c-06', number: 'CTL-006', name: 'Supplier security assessment', description: 'Suppliers handling Restricted data pass a security assessment before contract and yearly after.', controlType: 'PREVENTIVE', framework: 'ISO/IEC 27001', frameworkVersion: '2022', controlReference: 'A.5.19' },
  { id: 'c-07', number: 'CTL-007', name: 'Encryption of data at rest', description: 'Restricted data is encrypted at rest with keys held in the managed key service.', controlType: 'PREVENTIVE', framework: 'ISO/IEC 27001', frameworkVersion: '2022', controlReference: 'A.8.24' },
  { id: 'c-08', number: 'CTL-008', name: 'Security event logging and alerting', description: 'Authentication, admin and data-access events reach the SIEM within five minutes.', controlType: 'DETECTIVE', framework: 'NIST CSF', frameworkVersion: '2.0', controlReference: 'DE.CM-01' },
  { id: 'c-09', number: 'CTL-009', name: 'Segregation of duties for payment changes', description: 'Changes to payee bank details need a second person to approve.', controlType: 'PREVENTIVE', framework: 'Internal', frameworkVersion: '2026', controlReference: 'FIN-04' },
  { id: 'c-10', number: 'CTL-010', name: 'Network segmentation of operational technology', description: 'OT networks reach corporate IT only through an inspected conduit.', controlType: 'PREVENTIVE', framework: 'AESCSF', frameworkVersion: '2', controlReference: 'ARCH-1' },
  { id: 'c-11', number: 'CTL-011', name: 'Incident response runbook tested', description: 'The cyber incident runbook is exercised twice a year with the service owner.', controlType: 'CORRECTIVE', framework: 'NIST CSF', frameworkVersion: '2.0', controlReference: 'RS.MA-01' },
  { id: 'c-12', number: 'CTL-012', name: 'Data loss prevention on email and web', description: 'Outbound email and uploads are inspected for Restricted data patterns.', controlType: 'DETECTIVE', framework: 'ISO/IEC 27001', frameworkVersion: '2022', controlReference: 'A.8.12' },
  { id: 'c-13', number: 'CTL-013', name: 'Secure software development checks', description: 'Code is scanned for vulnerabilities and secrets before every release.', controlType: 'PREVENTIVE', framework: 'ISO/IEC 27001', frameworkVersion: '2022', controlReference: 'A.8.28' },
  { id: 'c-14', number: 'CTL-014', name: 'Vendor remote access through a brokered session', description: 'Vendors connect only through a recorded, time-boxed session broker.', controlType: 'PREVENTIVE', framework: 'AESCSF', frameworkVersion: '2', controlReference: 'ACCESS-2' },
  { id: 'c-15', number: 'CTL-015', name: 'Privacy impact assessment', description: 'New uses of personal information complete a privacy impact assessment.', controlType: 'PREVENTIVE', framework: 'Internal', frameworkVersion: '2026', controlReference: 'PRIV-01' },
  { id: 'c-16', number: 'CTL-016', name: 'Rate limiting and bot protection', description: 'Public endpoints limit request rates and challenge automated traffic.', controlType: 'PREVENTIVE', framework: 'NIST CSF', frameworkVersion: '2.0', controlReference: 'PR.PS-01' },
];

export const systems: InfoSystem[] = [
  { id: 's-portal', name: 'Customer portal', description: 'Web and mobile self-service for account, billing and payments.', systemType: 'Web application', environment: 'PRODUCTION', deploymentModel: 'CLOUD', businessCriticality: 'HIGH', internetFacing: true, hostingLocation: 'Sydney cloud region', lifecycleState: 'CHANGED' },
  { id: 's-cloudpay', name: 'CloudPay payroll', description: 'Payroll processing and payslips, moving from on-premises to a SaaS provider.', systemType: 'SaaS application', environment: 'PRODUCTION', deploymentModel: 'SAAS', businessCriticality: 'CRITICAL', internetFacing: true, hostingLocation: 'Provider, Melbourne', lifecycleState: 'NEW' },
  { id: 's-meter', name: 'Meter data platform', description: 'Collects and validates interval meter readings.', systemType: 'Data platform', environment: 'PRODUCTION', deploymentModel: 'ON_PREM', businessCriticality: 'HIGH', internetFacing: false, hostingLocation: 'Primary data centre', lifecycleState: 'EXISTING' },
  { id: 's-field', name: 'Field crew app', description: 'Mobile app for job dispatch, safety checks and asset photos.', systemType: 'Mobile application', environment: 'PRODUCTION', deploymentModel: 'CLOUD', businessCriticality: 'MODERATE', internetFacing: true, hostingLocation: 'Sydney cloud region', lifecycleState: 'CHANGED' },
  { id: 's-hrdw', name: 'HR data warehouse', description: 'Consolidated people data for reporting and workforce planning.', systemType: 'Data warehouse', environment: 'PRODUCTION', deploymentModel: 'CLOUD', businessCriticality: 'HIGH', internetFacing: false, hostingLocation: 'Sydney cloud region', lifecycleState: 'NEW' },
  { id: 's-telemetry', name: 'Grid telemetry gateway', description: 'Brokers telemetry between substations and the control centre.', systemType: 'OT gateway', environment: 'PRODUCTION', deploymentModel: 'ON_PREM', businessCriticality: 'CRITICAL', internetFacing: false, hostingLocation: 'Control centre', lifecycleState: 'CHANGED' },
  { id: 's-finrep', name: 'Finance reporting', description: 'Management and statutory reporting.', systemType: 'Analytics', environment: 'PRODUCTION', deploymentModel: 'CLOUD', businessCriticality: 'MODERATE', internetFacing: false, hostingLocation: 'Sydney cloud region', lifecycleState: 'EXISTING' },
  { id: 's-badge', name: 'Badge access system', description: 'Physical access control for sites and depots.', systemType: 'Physical security', environment: 'PRODUCTION', deploymentModel: 'ON_PREM', businessCriticality: 'HIGH', internetFacing: false, hostingLocation: 'Primary data centre', lifecycleState: 'EXISTING' },
  { id: 's-contractor', name: 'Contractor portal', description: 'Onboarding, induction and timesheets for contractors.', systemType: 'Web application', environment: 'PRODUCTION', deploymentModel: 'SAAS', businessCriticality: 'MODERATE', internetFacing: true, hostingLocation: 'Provider, Sydney', lifecycleState: 'NEW' },
  { id: 's-ocr', name: 'Supplier invoice OCR', description: 'Reads supplier invoices and proposes accounts-payable entries.', systemType: 'SaaS application', environment: 'NON_PRODUCTION', deploymentModel: 'SAAS', businessCriticality: 'MODERATE', internetFacing: true, hostingLocation: 'Provider, Singapore', lifecycleState: 'NEW' },
];

export const assets: InfoAsset[] = [
  { id: 'a-customer', name: 'Customer account records', description: 'Names, addresses, contact details and account history.', type: 'Database', location: 'Customer portal', dataClassification: 'RESTRICTED', containsPersonalData: true, containsCreditCardData: false },
  { id: 'a-cards', name: 'Card payment tokens', description: 'Tokens that stand in for card numbers held by the payment gateway.', type: 'Token vault', location: 'Payment gateway', dataClassification: 'RESTRICTED', containsPersonalData: false, containsCreditCardData: true },
  { id: 'a-payroll', name: 'Payroll records', description: 'Pay rates, bank accounts, tax file numbers and leave balances.', type: 'Database', location: 'CloudPay payroll', dataClassification: 'RESTRICTED', containsPersonalData: true, containsCreditCardData: false },
  { id: 'a-meter', name: 'Meter readings', description: 'Interval consumption data per national meter identifier.', type: 'Time series', location: 'Meter data platform', dataClassification: 'INTERNAL', containsPersonalData: true, containsCreditCardData: false },
  { id: 'a-telemetry', name: 'Grid telemetry', description: 'Live substation measurements and control signals.', type: 'Stream', location: 'Grid telemetry gateway', dataClassification: 'CRITICAL_INFRASTRUCTURE_SENSITIVE', containsPersonalData: false, containsCreditCardData: false },
  { id: 'a-employee', name: 'Employee records', description: 'Employment history, performance and diversity data.', type: 'Database', location: 'HR data warehouse', dataClassification: 'RESTRICTED', containsPersonalData: true, containsCreditCardData: false },
  { id: 'a-fin', name: 'Financial statements', description: 'Draft and final management accounts.', type: 'Documents', location: 'Finance reporting', dataClassification: 'INTERNAL', containsPersonalData: false, containsCreditCardData: false },
  { id: 'a-badge', name: 'Site access logs', description: 'Badge events by person, door and time.', type: 'Log store', location: 'Badge access system', dataClassification: 'INTERNAL', containsPersonalData: true, containsCreditCardData: false },
  { id: 'a-invoices', name: 'Supplier invoices', description: 'Invoices with supplier bank details and amounts.', type: 'Documents', location: 'Supplier invoice OCR', dataClassification: 'RESTRICTED', containsPersonalData: false, containsCreditCardData: false },
];
