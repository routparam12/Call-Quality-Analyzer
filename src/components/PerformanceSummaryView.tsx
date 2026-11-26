import React, { useState } from 'react';
import { AlertCircle, Download, FileText, Loader2 } from 'lucide-react';
import type { BatchPerformanceSummary, CallAnalysisRecord } from '../types/qa';
import { buildCsvExport } from '../utils/qaEngine';

interface PerformanceSummaryViewProps {
  calls: CallAnalysisRecord[];
  summary: BatchPerformanceSummary;
}

export const PerformanceSummaryView: React.FC<PerformanceSummaryViewProps> = ({
  calls,
  summary,
}) => {
  const [executiveDigest, setExecutiveDigest] = useState<string>('');
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);

  const handleExportCsv = () => {
    const csv = buildCsvExport(calls);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `koralqa_batch_summary_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleGenerateBrief = async () => {
    setDigestError(null);
    setDigestLoading(true);
    try {
      const flagged = calls
        .filter((c) => c.priority === 'critical' || c.priority === 'high')
        .map((c) => ({
          id: c.id,
          csaName: c.csaName,
          customerName: c.customerName,
          priority: c.priority,
          reasons: c.priorityReasons,
          productArea: c.subagents.product.productArea,
        }));

      const res = await fetch('/api/batch-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ summary, flaggedCalls: flagged }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to generate executive brief.');
      }
      setExecutiveDigest(data.digest || '');
    } catch (err) {
      setDigestError(err instanceof Error ? err.message : 'Unable to generate executive brief.');
    } finally {
      setDigestLoading(false);
    }
  };

  const totalSentiment = Math.max(1, summary.totalCalls);

  return (
    <section aria-label="Performance Summaries" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#11191A] dark:text-[#F3F2EC]">
            Quality Performance Summaries
          </h2>
          <p className="mt-1 text-sm text-[#54676A] dark:text-[#96A6A9]">
            Aggregated CSA benchmarks, product knowledge accuracy, and sentiment shifts across {summary.totalCalls} analyzed calls.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap bg-white dark:bg-[#101E15] border border-[#17311E]/14 dark:border-white/12 text-[#11191A] dark:text-[#F3F2EC] hover:border-[#17311E] dark:hover:border-[#D1F470] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV Report
          </button>
          <button
            type="button"
            onClick={handleGenerateBrief}
            disabled={digestLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E] hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {digestLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
            {digestLoading ? 'Generating Brief...' : 'Generate Executive Brief'}
          </button>
        </div>
      </div>

      {/* Live Gemini Executive Brief Panel */}
      {digestError && (
        <div role="alert" className="rounded-xl p-4 bg-[#FEF2F2] dark:bg-[#231416] border border-[#FECACA] dark:border-[#F05252]/30 text-xs text-[#991B1B] dark:text-[#FCA5A5] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{digestError}</span>
        </div>
      )}

      {executiveDigest && (
        <div className="rounded-2xl border border-[#17311E]/15 dark:border-[#D1F470]/30 bg-white dark:bg-[#101E15] p-6">
          <div className="text-xs font-semibold text-[#17311E] dark:text-[#D1F470] mb-2">
            Generated Executive Quality Briefing
          </div>
          <div className="text-sm leading-relaxed text-[#253538] dark:text-[#DCE3E4] whitespace-pre-line">
            {executiveDigest}
          </div>
        </div>
      )}

      {/* 5-Column Summary Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: 'Avg CSA QA Score', value: `${summary.avgCsaScore}/100`, detail: 'Rubric weighted' },
          { label: 'User Satisfaction', value: `${summary.avgUserSatisfaction}/100`, detail: 'Separate customer index' },
          { label: 'Product Accuracy', value: `${summary.avgProductAccuracy}%`, detail: 'KB alignment check' },
          { label: 'Resolution Rate', value: `${summary.resolutionRate}%`, detail: 'First-contact closed' },
          { label: 'Abuse Incidents', value: `${summary.abuseIncidentCount}`, detail: 'Moderate or severe' },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-4"
          >
            <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">{metric.label}</div>
            <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
              {metric.value}
            </div>
            <div className="mt-1 text-[11px] text-[#667A7D] dark:text-[#7D8E91]">{metric.detail}</div>
          </div>
        ))}
      </div>

      {/* Leaderboard + Product & Sentiment Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* CSA Leaderboard Table */}
        <div className="lg:col-span-7 rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#17311E]/10 dark:border-white/8">
            <h3 className="text-base font-semibold text-[#11191A] dark:text-[#F3F2EC]">
              CSA Quality Leaderboard
            </h3>
            <p className="text-xs text-[#54676A] dark:text-[#8E9EA1]">
              Ranked by composite QA score across analyzed call recordings
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#17311E]/8 dark:border-white/8 text-xs font-semibold text-[#54676A] dark:text-[#8E9EA1]">
                  <th className="py-3 px-6">Agent</th>
                  <th className="py-3 px-4 text-right">Calls</th>
                  <th className="py-3 px-4 text-right">Avg QA</th>
                  <th className="py-3 px-4 text-right">Empathy</th>
                  <th className="py-3 px-6 text-right">Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17311E]/8 dark:divide-white/8 text-sm">
                {summary.csaLeaderboard.map((row) => (
                  <tr key={row.csaId} className="hover:bg-[#FAF9F5] dark:hover:bg-[#171B1E] transition-colors">
                    <td className="py-3.5 px-6">
                      <div className="font-semibold text-[#11191A] dark:text-[#F3F2EC]">{row.csaName}</div>
                      <div className="font-mono text-xs text-[#54676A] dark:text-[#8E9EA1]">{row.csaId}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#344649] dark:text-[#C5D0D2]">
                      {row.callsHandled}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#17311E] dark:text-[#D1F470]">
                      {row.avgScore}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#344649] dark:text-[#C5D0D2]">
                      {row.avgEmpathy}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono tabular-nums">
                      <span
                        className={
                          row.flagsTriggered > 0
                            ? 'font-semibold text-[#DC2626] dark:text-[#F87171]'
                            : 'text-[#15803D] dark:text-[#34D399]'
                        }
                      >
                        {row.flagsTriggered}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Product Accuracy & Sentiment Distribution */}
        <div className="lg:col-span-5 rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-6 flex flex-col justify-between space-y-6">
          <div>
            <h3 className="text-base font-semibold text-[#11191A] dark:text-[#F3F2EC]">
              Product Specialist Accuracy by Area
            </h3>
            <div className="mt-4 space-y-3.5">
              {summary.topProductThemes.map((theme) => (
                <div key={theme.area}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[#11191A] dark:text-[#F3F2EC] truncate pr-2">
                      {theme.area}
                    </span>
                    <span className="font-mono tabular-nums text-[#54676A] dark:text-[#8E9EA1] shrink-0">
                      {theme.avgAccuracy}% · {theme.count} call{theme.count > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#17311E]/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${theme.avgAccuracy}%`,
                        backgroundColor: theme.avgAccuracy < 65 ? '#F05252' : '#2AA1A8',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-5 border-t border-[#17311E]/8 dark:border-white/8">
            <h3 className="text-base font-semibold text-[#11191A] dark:text-[#F3F2EC]">
              Batch Sentiment Distribution
            </h3>
            <div className="mt-3 h-3 rounded-full overflow-hidden flex bg-[#17311E]/10 dark:bg-white/10">
              <div
                style={{ width: `${(summary.sentimentBreakdown.positive / totalSentiment) * 100}%` }}
                className="bg-[#34D399]"
                title="Positive"
              />
              <div
                style={{ width: `${(summary.sentimentBreakdown.neutral / totalSentiment) * 100}%` }}
                className="bg-[#94A3B8]"
                title="Neutral"
              />
              <div
                style={{ width: `${(summary.sentimentBreakdown.mixed / totalSentiment) * 100}%` }}
                className="bg-[#F59E0B]"
                title="Mixed"
              />
              <div
                style={{ width: `${(summary.sentimentBreakdown.negative / totalSentiment) * 100}%` }}
                className="bg-[#F05252]"
                title="Negative"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
              <div className="text-[#15803D] dark:text-[#34D399]">
                Positive: {summary.sentimentBreakdown.positive}
              </div>
              <div className="text-[#54676A] dark:text-[#94A3B8]">
                Neutral: {summary.sentimentBreakdown.neutral}
              </div>
              <div className="text-[#B45309] dark:text-[#FBBF24]">
                Mixed: {summary.sentimentBreakdown.mixed}
              </div>
              <div className="text-[#DC2626] dark:text-[#F87171]">
                Negative: {summary.sentimentBreakdown.negative}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
