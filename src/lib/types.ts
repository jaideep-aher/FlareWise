export type EventType =
  | "symptom"
  | "symptom_change"
  | "medication"
  | "trigger"
  | "negation"
  | "question"
  | "context";

export type Confidence = "high" | "medium" | "low";

export type HealthEvent = {
  id: string;
  date: string;
  type: EventType;
  name: string;
  severity?: number | null;
  dose?: string | null;
  change?: string | null;
  context?: string | null;
  confidence: Confidence;
  sourceQuote: string;
};

export type ReliabilityIssue = {
  type:
    | "unsupported_claim"
    | "missed_detail"
    | "negation_error"
    | "temporal_error"
    | "safety_concern"
    | "medical_advice";
  claim: string;
  problem: string;
  sourceQuote?: string | null;
};

export type SafetyFlag = {
  level: "routine" | "doctor_discussion" | "urgent_warning" | "emergency";
  term: string;
  message: string;
};

export type PatternFinding = {
  title: string;
  evidence: string;
  caution: string;
};

export type DoctorBrief = {
  mainConcerns: string[];
  medicationChanges: string[];
  questions: string[];
  uncertainties: string[];
};

export type ReliabilityReport = {
  score: number;
  supportedClaims: number;
  unsupportedClaims: number;
  missedDetails: number;
  negationErrors: number;
  temporalErrors: number;
  urgentRiskTerms: number;
  issues: ReliabilityIssue[];
};

export type TriageScore = {
  score: number;
  level: "Routine" | "Soon" | "Priority" | "Emergency";
  urgencyLevel: 1 | 2 | 3 | 4 | 5;
  timeframe: string;
  action: string;
  reasons: string[];
  redFlags: string[];
};

export type TransformerResult = {
  modelName: string;
  modelId: string;
  topDomain: string;
  domainConfidence: number;
  domainLabels: Array<{ label: string; score: number }>;
  accuracy: number;
  macroF1: number;
};

export type MethodOpinion = {
  method: string;
  kind: "rules" | "classical" | "transformer";
  verdict: string;
  detail: string;
};

export type AgreementReport = {
  opinions: MethodOpinion[];
  agree: boolean;
  note: string;
};

export type AnalysisResult = {
  events: HealthEvent[];
  weeklySummary: string;
  doctorBrief: DoctorBrief;
  patterns: PatternFinding[];
  reliability: ReliabilityReport;
  triage: TriageScore;
  agreement?: AgreementReport;
  transformer?: TransformerResult | null;
  safetyFlags: SafetyFlag[];
  missingInformation: string[];
  transferLearningNote: string;
  localModel?: LocalModelResult;
};

export type LocalModelResult = {
  modelName: string;
  modelType: string;
  task: string;
  sourceDataset: string;
  sourceUrl: string;
  topDomain: string;
  confidence: number;
  topPredictions: Array<{ domain: string; confidence: number }>;
  priority: string;
  priorityConfidence: number;
  priorityPredictions: Array<{ priority: string; confidence: number }>;
  testAccuracy: number;
  priorityTestAccuracy: number;
  trainingRows: number;
  testRows: number;
  coverage: {
    totalTokens: number;
    inVocabTokens: number;
    sufficient: boolean;
  };
  signalSentences?: number;
  ambiguityGap?: number;
  sentenceEvidence?: Array<{
    sentence: string;
    topDomain: string;
    confidence: number;
    matchedTerms: number;
  }>;
  domainMix?: Array<{
    domain: string;
    share: number;
    sentenceCount: number;
  }>;
  mixedDomainSignal?: boolean;
  coverageSignals?: Array<{
    id: string;
    title: string;
    question: string;
    presentConfidence: number;
    missingConfidence: number;
    status: "present" | "missing" | "unclear";
  }>;
  suggestedQuestions?: string[];
  coverageModelName?: string;
  coverageModelType?: string;
};

export type Demographics = {
  name: string;
  age: string;
  sex: string;
  primaryCare: string;
  allergies: string;
  currentMedications: string;
};

export type JourneyCheckIn = {
  id: string;
  dayLabel: string;
  symptomLoad: number;
  energy: number;
  sleepHours: number;
  sideEffects: string;
  note: string;
};

export type CareJourneyState = {
  visitDate: string;
  clinicianTakeaways: string;
  medicationChanges: string;
  followUpQuestions: string;
  nextSteps: string;
  watchFors: string;
  reminders: string[];
  checkIns: JourneyCheckIn[];
};

export type SampleCase = {
  id: string;
  shortLabel: string;
  title: string;
  summary: string;
  tags: string[];
  demographics: Demographics;
  answers: Record<string, string>;
  analysis: AnalysisResult;
  journey: CareJourneyState;
};

export type StressTestResult = {
  testType: string;
  extractionF1: number;
  hallucinationRate: number;
  negationAccuracy: number;
  temporalAccuracy: number;
  notes: string;
};

export type StressTestResponse = {
  results: StressTestResult[];
  takeaway: string;
};
