export type SubagentKey =
  | 'abuse'
  | 'sentiment'
  | 'product'
  | 'customerSupporter'
  | 'csaSupporter';

export type PriorityLevel = 'critical' | 'high' | 'medium' | 'normal';

export type FlagStatus = 'open' | 'reviewing' | 'resolved';

export type AbuseSeverity = 'none' | 'low' | 'moderate' | 'severe';

export interface TranscriptSegment {
  timestamp: string;
  speaker: 'CSA' | 'Customer';
  text: string;
  emotion?: 'calm' | 'frustrated' | 'angry' | 'relieved' | 'neutral' | 'empathetic';
}

export interface AbuseAnalysisReport {
  severity: AbuseSeverity;
  score: number; // 0 (clean) to 100 (severe abuse)
  detectedBy: 'Customer' | 'CSA' | 'Both' | 'None';
  categories: string[];
  evidenceQuotes: Array<{ timestamp: string; speaker: 'CSA' | 'Customer'; quote: string }>;
  complianceBreach: boolean;
  summary: string;
}

export interface SentimentAnalysisReport {
  overallPolarity: 'positive' | 'neutral' | 'mixed' | 'negative';
  customerStartScore: number; // -100 to 100
  customerEndScore: number; // -100 to 100
  csaComposureScore: number; // 0 to 100
  trajectory: Array<{ phase: string; customerScore: number; csaScore: number }>;
  keyTriggers: string[];
  summary: string;
}

export interface ProductSpecialistReport {
  productArea: string;
  accuracyScore: number; // 0 to 100
  knowledgeGaps: string[];
  productIssuesRaised: string[];
  verifiedFacts: string[];
  recommendedKbArticles: string[];
  summary: string;
}

export interface CustomerSupporterReport {
  resolutionStatus: 'resolved' | 'partial' | 'unresolved' | 'escalated';
  churnRisk: 'low' | 'medium' | 'high' | 'critical';
  unmetNeeds: string[];
  recommendedFollowUp: string;
  outreachDraft: string;
  summary: string;
}

export interface CsaSupporterReport {
  empathyScore: number; // 0 to 100
  sopAdherenceScore: number; // 0 to 100
  deEscalationRating: number; // 0 to 100
  strengths: string[];
  missedOpportunities: string[];
  coachingDrills: string[];
  summary: string;
}

export interface CsaReview {
  overallScore: number; // 0 to 100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  verdict: string;
  commendations: string[];
  actionItems: string[];
  compliancePassed: boolean;
}

export interface UserReview {
  satisfactionIndex: number; // 0 to 100
  accountHealth: 'healthy' | 'watch' | 'at-risk' | 'critical';
  experienceSummary: string;
  keyFrictionPoints: string[];
  nextBestAction: string;
}

export interface CallAnalysisRecord {
  id: string;
  batchId: string;
  fileName: string;
  analyzedAt: string;
  durationSec: number;
  channel: 'Inbound Voice' | 'Escalation Line' | 'Enterprise Support';
  csaName: string;
  csaId: string;
  customerName: string;
  customerTier: 'Enterprise' | 'Growth' | 'Standard';
  audioSummary: string;
  transcript: TranscriptSegment[];
  subagents: {
    abuse: AbuseAnalysisReport;
    sentiment: SentimentAnalysisReport;
    product: ProductSpecialistReport;
    customerSupporter: CustomerSupporterReport;
    csaSupporter: CsaSupporterReport;
  };
  csaReview: CsaReview;
  userReview: UserReview;
  priority: PriorityLevel;
  priorityReasons: string[];
  flagStatus: FlagStatus;
  assignedReviewer: string;
  waveform: number[]; // 36 normalized values 0..1 for audio + 3D visualization
  source: 'seeded' | 'live-gemini';
}

export interface BatchPerformanceSummary {
  totalCalls: number;
  criticalCount: number;
  highPriorityCount: number;
  openFlagsCount: number;
  avgCsaScore: number;
  avgUserSatisfaction: number;
  avgProductAccuracy: number;
  abuseIncidentCount: number;
  resolutionRate: number;
  csaLeaderboard: Array<{
    csaId: string;
    csaName: string;
    callsHandled: number;
    avgScore: number;
    avgEmpathy: number;
    flagsTriggered: number;
  }>;
  topProductThemes: Array<{ area: string; count: number; avgAccuracy: number }>;
  sentimentBreakdown: {
    positive: number;
    neutral: number;
    mixed: number;
    negative: number;
  };
}
