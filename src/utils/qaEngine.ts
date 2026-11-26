import type {
  AbuseAnalysisReport,
  BatchPerformanceSummary,
  CallAnalysisRecord,
  CsaReview,
  CustomerSupporterReport,
  PriorityLevel,
  ProductSpecialistReport,
  SentimentAnalysisReport,
} from '../types/qa';

export function computeLetterGrade(score: number): CsaReview['grade'] {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

export function evaluatePriority(input: {
  abuse: Pick<AbuseAnalysisReport, 'severity' | 'complianceBreach' | 'score'>;
  sentiment: Pick<SentimentAnalysisReport, 'customerEndScore' | 'overallPolarity'>;
  product: Pick<ProductSpecialistReport, 'accuracyScore'>;
  customerSupporter: Pick<CustomerSupporterReport, 'churnRisk' | 'resolutionStatus'>;
  csaScore: number;
}): { priority: PriorityLevel; reasons: string[] } {
  const reasons: string[] = [];
  let levelRank = 0; // 0 normal, 1 medium, 2 high, 3 critical

  if (input.abuse.severity === 'severe' || input.abuse.score >= 75) {
    levelRank = Math.max(levelRank, 3);
    reasons.push('Severe verbal abuse or harassment detected');
  } else if (input.abuse.severity === 'moderate' || input.abuse.score >= 45) {
    levelRank = Math.max(levelRank, 2);
    reasons.push('Moderate abusive language flagged');
  }

  if (input.abuse.complianceBreach) {
    levelRank = Math.max(levelRank, 3);
    reasons.push('Regulatory or script compliance breach');
  }

  if (input.customerSupporter.churnRisk === 'critical') {
    levelRank = Math.max(levelRank, 3);
    reasons.push('Critical enterprise churn risk');
  } else if (input.customerSupporter.churnRisk === 'high') {
    levelRank = Math.max(levelRank, 2);
    reasons.push('High customer churn risk');
  }

  if (input.csaScore < 60) {
    levelRank = Math.max(levelRank, 2);
    reasons.push(`CSA QA score critically low (${input.csaScore}/100)`);
  } else if (input.csaScore < 75) {
    levelRank = Math.max(levelRank, 1);
    reasons.push(`CSA QA score below target (${input.csaScore}/100)`);
  }

  if (input.product.accuracyScore < 65) {
    levelRank = Math.max(levelRank, 2);
    reasons.push(`Product guidance inaccuracy (${input.product.accuracyScore}%)`);
  }

  if (input.sentiment.customerEndScore <= -50 && input.customerSupporter.resolutionStatus !== 'resolved') {
    levelRank = Math.max(levelRank, 2);
    reasons.push('Unresolved call ended in deep negative sentiment');
  } else if (input.customerSupporter.resolutionStatus === 'escalated') {
    levelRank = Math.max(levelRank, 1);
    reasons.push('Call requires Tier-2 supervisor escalation');
  }

  const map: PriorityLevel[] = ['normal', 'medium', 'high', 'critical'];
  return {
    priority: map[levelRank],
    reasons: reasons.length > 0 ? reasons : ['Standard QA threshold met'],
  };
}

export function computeBatchSummary(calls: CallAnalysisRecord[]): BatchPerformanceSummary {
  if (calls.length === 0) {
    return {
      totalCalls: 0,
      criticalCount: 0,
      highPriorityCount: 0,
      openFlagsCount: 0,
      avgCsaScore: 0,
      avgUserSatisfaction: 0,
      avgProductAccuracy: 0,
      abuseIncidentCount: 0,
      resolutionRate: 0,
      csaLeaderboard: [],
      topProductThemes: [],
      sentimentBreakdown: { positive: 0, neutral: 0, mixed: 0, negative: 0 },
    };
  }

  let criticalCount = 0;
  let highPriorityCount = 0;
  let openFlagsCount = 0;
  let totalCsa = 0;
  let totalUserSat = 0;
  let totalProdAcc = 0;
  let abuseIncidentCount = 0;
  let resolvedCount = 0;

  const sentimentBreakdown = { positive: 0, neutral: 0, mixed: 0, negative: 0 };
  const csaMap = new Map<
    string,
    { csaId: string; csaName: string; calls: number; scoreSum: number; empathySum: number; flags: number }
  >();
  const productMap = new Map<string, { area: string; count: number; accSum: number }>();

  for (const call of calls) {
    if (call.priority === 'critical') criticalCount += 1;
    if (call.priority === 'critical' || call.priority === 'high') highPriorityCount += 1;
    if ((call.priority === 'critical' || call.priority === 'high') && call.flagStatus !== 'resolved') {
      openFlagsCount += 1;
    }

    totalCsa += call.csaReview.overallScore;
    totalUserSat += call.userReview.satisfactionIndex;
    totalProdAcc += call.subagents.product.accuracyScore;

    if (call.subagents.abuse.severity === 'moderate' || call.subagents.abuse.severity === 'severe') {
      abuseIncidentCount += 1;
    }
    if (call.subagents.customerSupporter.resolutionStatus === 'resolved') {
      resolvedCount += 1;
    }

    sentimentBreakdown[call.subagents.sentiment.overallPolarity] += 1;

    const existingCsa = csaMap.get(call.csaId) ?? {
      csaId: call.csaId,
      csaName: call.csaName,
      calls: 0,
      scoreSum: 0,
      empathySum: 0,
      flags: 0,
    };
    existingCsa.calls += 1;
    existingCsa.scoreSum += call.csaReview.overallScore;
    existingCsa.empathySum += call.subagents.csaSupporter.empathyScore;
    if (call.priority === 'critical' || call.priority === 'high') {
      existingCsa.flags += 1;
    }
    csaMap.set(call.csaId, existingCsa);

    const area = call.subagents.product.productArea || 'General Support';
    const existingArea = productMap.get(area) ?? { area, count: 0, accSum: 0 };
    existingArea.count += 1;
    existingArea.accSum += call.subagents.product.accuracyScore;
    productMap.set(area, existingArea);
  }

  const csaLeaderboard = Array.from(csaMap.values())
    .map((entry) => ({
      csaId: entry.csaId,
      csaName: entry.csaName,
      callsHandled: entry.calls,
      avgScore: Math.round(entry.scoreSum / entry.calls),
      avgEmpathy: Math.round(entry.empathySum / entry.calls),
      flagsTriggered: entry.flags,
    }))
    .sort((a, b) => b.avgScore - a.avgScore);

  const topProductThemes = Array.from(productMap.values())
    .map((entry) => ({
      area: entry.area,
      count: entry.count,
      avgAccuracy: Math.round(entry.accSum / entry.count),
    }))
    .sort((a, b) => b.count - a.count);

  const n = calls.length;
  return {
    totalCalls: n,
    criticalCount,
    highPriorityCount,
    openFlagsCount,
    avgCsaScore: Math.round(totalCsa / n),
    avgUserSatisfaction: Math.round(totalUserSat / n),
    avgProductAccuracy: Math.round(totalProdAcc / n),
    abuseIncidentCount,
    resolutionRate: Math.round((resolvedCount / n) * 100),
    csaLeaderboard,
    topProductThemes,
    sentimentBreakdown,
  };
}

export function filterCalls(
  calls: CallAnalysisRecord[],
  options: {
    priority?: PriorityLevel | 'all' | 'flagged';
    query?: string;
    flagStatus?: 'all' | 'open' | 'reviewing' | 'resolved';
  }
): CallAnalysisRecord[] {
  const q = (options.query ?? '').trim().toLowerCase();

  return calls.filter((call) => {
    if (options.priority && options.priority !== 'all') {
      if (options.priority === 'flagged') {
        if (call.priority !== 'critical' && call.priority !== 'high') return false;
      } else if (call.priority !== options.priority) {
        return false;
      }
    }

    if (options.flagStatus && options.flagStatus !== 'all') {
      if (call.flagStatus !== options.flagStatus) return false;
    }

    if (q) {
      const haystack = [
        call.id,
        call.fileName,
        call.csaName,
        call.customerName,
        call.subagents.product.productArea,
        call.audioSummary,
        ...call.priorityReasons,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export function generateDeterministicWaveform(seedText: string, intensity = 0.65, count = 36): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    hash ^= i * 2654435761;
    hash = Math.imul(hash, 1597334677);
    const pseudo = ((hash >>> 0) % 1000) / 1000;
    const envelope = Math.sin((i / (count - 1)) * Math.PI) * 0.45 + 0.55;
    const val = Math.min(1, Math.max(0.14, (0.22 + pseudo * 0.78) * envelope * (0.6 + intensity * 0.45)));
    bars.push(Number(val.toFixed(3)));
  }
  return bars;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function validateAnalyzeInput(input: {
  hasAudioFile: boolean;
  transcript: string;
  csaName: string;
  customerName: string;
}): string | null {
  if (!input.csaName.trim()) {
    return 'Please enter the Customer Support Agent (CSA) name.';
  }
  if (!input.customerName.trim()) {
    return 'Please enter the Customer name or account identifier.';
  }
  if (!input.hasAudioFile && input.transcript.trim().length < 25) {
    return 'Attach an audio call recording or paste a call transcript (at least 25 characters).';
  }
  return null;
}

export function buildCsvExport(calls: CallAnalysisRecord[]): string {
  const header = [
    'Call ID',
    'File Name',
    'CSA Name',
    'Customer',
    'Priority',
    'Flag Status',
    'CSA Score',
    'CSA Grade',
    'User Satisfaction',
    'Abuse Severity',
    'Sentiment',
    'Product Area',
    'Product Accuracy',
    'Resolution',
    'Churn Risk',
    'Priority Reasons',
  ];

  const escapeCell = (val: string | number) => {
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = calls.map((c) => [
    c.id,
    c.fileName,
    c.csaName,
    c.customerName,
    c.priority,
    c.flagStatus,
    c.csaReview.overallScore,
    c.csaReview.grade,
    c.userReview.satisfactionIndex,
    c.subagents.abuse.severity,
    c.subagents.sentiment.overallPolarity,
    c.subagents.product.productArea,
    c.subagents.product.accuracyScore,
    c.subagents.customerSupporter.resolutionStatus,
    c.subagents.customerSupporter.churnRisk,
    c.priorityReasons.join(' | '),
  ]);

  return [header, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
}
