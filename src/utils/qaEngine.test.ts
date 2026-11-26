import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCsvExport,
  computeBatchSummary,
  computeLetterGrade,
  evaluatePriority,
  filterCalls,
  formatDuration,
  generateDeterministicWaveform,
  validateAnalyzeInput,
} from './qaEngine';
import { SEED_CALLS } from '../data/seedCalls';

test('computeLetterGrade maps numeric thresholds accurately', () => {
  assert.equal(computeLetterGrade(95), 'A');
  assert.equal(computeLetterGrade(84), 'B');
  assert.equal(computeLetterGrade(72), 'C');
  assert.equal(computeLetterGrade(61), 'D');
  assert.equal(computeLetterGrade(48), 'F');
});

test('evaluatePriority flags severe abuse and compliance breaches as critical', () => {
  const result = evaluatePriority({
    abuse: { severity: 'severe', complianceBreach: true, score: 88 },
    sentiment: { customerEndScore: -75, overallPolarity: 'negative' },
    product: { accuracyScore: 80 },
    customerSupporter: { churnRisk: 'high', resolutionStatus: 'unresolved' },
    csaScore: 68,
  });

  assert.equal(result.priority, 'critical');
  assert.ok(result.reasons.some((r) => r.includes('Severe verbal abuse')));
  assert.ok(result.reasons.some((r) => r.includes('compliance breach')));
});

test('evaluatePriority marks clean resolved high-scoring calls as normal', () => {
  const result = evaluatePriority({
    abuse: { severity: 'none', complianceBreach: false, score: 0 },
    sentiment: { customerEndScore: 82, overallPolarity: 'positive' },
    product: { accuracyScore: 96 },
    customerSupporter: { churnRisk: 'low', resolutionStatus: 'resolved' },
    csaScore: 94,
  });

  assert.equal(result.priority, 'normal');
  assert.deepEqual(result.reasons, ['Standard QA threshold met']);
});

test('computeBatchSummary aggregates leaderboard, counts, and averages across seed calls', () => {
  const summary = computeBatchSummary(SEED_CALLS);
  assert.equal(summary.totalCalls, SEED_CALLS.length);
  assert.ok(summary.criticalCount >= 1);
  assert.ok(summary.highPriorityCount >= summary.criticalCount);
  assert.ok(summary.csaLeaderboard.length > 0);
  assert.ok(summary.csaLeaderboard[0].avgScore >= summary.csaLeaderboard[summary.csaLeaderboard.length - 1].avgScore);
  const sentimentTotal =
    summary.sentimentBreakdown.positive +
    summary.sentimentBreakdown.neutral +
    summary.sentimentBreakdown.mixed +
    summary.sentimentBreakdown.negative;
  assert.equal(sentimentTotal, SEED_CALLS.length);
});

test('filterCalls supports flagged filter, query search, and status filtering', () => {
  const flagged = filterCalls(SEED_CALLS, { priority: 'flagged' });
  assert.ok(flagged.length > 0);
  assert.ok(flagged.every((c) => c.priority === 'critical' || c.priority === 'high'));

  const searchHit = filterCalls(SEED_CALLS, { query: 'SSO' });
  assert.ok(searchHit.length >= 1);

  const emptySearch = filterCalls(SEED_CALLS, { query: 'nonexistent-keyword-xyz' });
  assert.equal(emptySearch.length, 0);
});

test('validateAnalyzeInput enforces required CSA, customer, and audio/transcript fields', () => {
  assert.ok(
    validateAnalyzeInput({ hasAudioFile: false, transcript: '', csaName: '', customerName: 'Acme' })?.includes('CSA')
  );
  assert.ok(
    validateAnalyzeInput({ hasAudioFile: false, transcript: 'short', csaName: 'Maya', customerName: 'Acme' })?.includes(
      'audio'
    )
  );
  assert.equal(
    validateAnalyzeInput({ hasAudioFile: true, transcript: '', csaName: 'Maya', customerName: 'Acme' }),
    null
  );
});

test('generateDeterministicWaveform and formatDuration produce consistent output', () => {
  const w1 = generateDeterministicWaveform('call-101', 0.8, 36);
  const w2 = generateDeterministicWaveform('call-101', 0.8, 36);
  assert.deepEqual(w1, w2);
  assert.equal(w1.length, 36);
  assert.equal(formatDuration(185), '03:05');
});

test('buildCsvExport outputs valid CSV header and row count', () => {
  const csv = buildCsvExport(SEED_CALLS);
  const lines = csv.split('\n');
  assert.equal(lines.length, SEED_CALLS.length + 1);
  assert.ok(lines[0].includes('"Call ID"'));
  assert.ok(lines[1].includes(SEED_CALLS[0].id));
});
