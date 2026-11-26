import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { CallAnalysisRecord, FlagStatus } from '../types/qa';
import { filterCalls, formatDuration } from '../utils/qaEngine';

interface PriorityFlagsViewProps {
  calls: CallAnalysisRecord[];
  onUpdateFlagStatus: (callId: string, status: FlagStatus) => void;
  onAssignReviewer: (callId: string, reviewer: string) => void;
  onInspectCall: (callId: string) => void;
}

const REVIEWERS = [
  'Ananya Sen (QA Lead)',
  'Kabir Malhotra (Tech QA)',
  'Riya Chatterjee (Compliance)',
  'David Chen (Support Ops)',
];

export const PriorityFlagsView: React.FC<PriorityFlagsViewProps> = ({
  calls,
  onUpdateFlagStatus,
  onAssignReviewer,
  onInspectCall,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'flagged' | 'critical' | 'high'>('flagged');
  const [statusFilter, setStatusFilter] = useState<'all' | FlagStatus>('all');

  const flaggedCalls = useMemo(
    () => filterCalls(calls, { priority: severityFilter, flagStatus: statusFilter }),
    [calls, severityFilter, statusFilter]
  );

  return (
    <section aria-label="High-Priority Escalation Queue" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#11191A] dark:text-[#F3F2EC]">
            High-Priority Escalation Queue
          </h2>
          <p className="mt-1 text-sm text-[#54676A] dark:text-[#96A6A9]">
            Cases automatically surfaced by Abuse, Compliance, Churn Risk, or Technical Accuracy subagents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Severity Segmented Buttons */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9EFEA] dark:bg-[#101E15] border border-[#17311E]/10 dark:border-white/8" role="group" aria-label="Filter flags by severity">
            {(
              [
                { id: 'flagged', label: 'All Flagged' },
                { id: 'critical', label: 'Critical' },
                { id: 'high', label: 'High' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSeverityFilter(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  severityFilter === opt.id
                    ? 'bg-white dark:bg-[#22282C] text-[#11191A] dark:text-[#F3F2EC]'
                    : 'text-[#54676A] dark:text-[#8E9EA1] hover:text-[#11191A] dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Resolution Status Segmented Buttons */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9EFEA] dark:bg-[#101E15] border border-[#17311E]/10 dark:border-white/8" role="group" aria-label="Filter flags by resolution status">
            {(
              [
                { id: 'all', label: 'All States' },
                { id: 'open', label: 'Open' },
                { id: 'reviewing', label: 'Reviewing' },
                { id: 'resolved', label: 'Resolved' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusFilter === opt.id
                    ? 'bg-white dark:bg-[#22282C] text-[#11191A] dark:text-[#F3F2EC]'
                    : 'text-[#54676A] dark:text-[#8E9EA1] hover:text-[#11191A] dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {flaggedCalls.length === 0 ? (
        <div className="rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-10 text-center">
          <p className="text-sm font-medium text-[#11191A] dark:text-[#F3F2EC]">
            No priority flags match the current filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSeverityFilter('flagged');
              setStatusFilter('all');
            }}
            className="mt-3 px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#17311E]/10 dark:border-white/8 text-xs font-semibold text-[#54676A] dark:text-[#8E9EA1]">
                  <th className="py-3.5 px-5">Call & Account</th>
                  <th className="py-3.5 px-4">Priority & Triggers</th>
                  <th className="py-3.5 px-4 text-right">CSA / User</th>
                  <th className="py-3.5 px-4">Reviewer</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17311E]/8 dark:divide-white/8 text-sm">
                {flaggedCalls.map((call) => (
                  <tr
                    key={call.id}
                    className="hover:bg-[#FAF9F5] dark:hover:bg-[#171B1E] transition-colors"
                  >
                    <td className="py-4 px-5 align-top">
                      <div className="font-mono text-xs font-semibold text-[#17311E] dark:text-[#D1F470]">
                        {call.id} · {formatDuration(call.durationSec)}
                      </div>
                      <div className="mt-0.5 font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                        {call.customerName}
                      </div>
                      <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">
                        CSA: {call.csaName} · {call.customerTier}
                      </div>
                    </td>

                    <td className="py-4 px-4 align-top max-w-sm">
                      <div
                        className={`text-xs font-semibold ${
                          call.priority === 'critical'
                            ? 'text-[#DC2626] dark:text-[#F87171]'
                            : 'text-[#B45309] dark:text-[#FBBF24]'
                        }`}
                      >
                        {call.priority === 'critical' ? 'Critical Escalation' : 'High Priority Flag'}
                      </div>
                      <div className="mt-1 text-xs text-[#45595C] dark:text-[#A5B4B7] leading-relaxed">
                        {call.priorityReasons.join(' · ')}
                      </div>
                    </td>

                    <td className="py-4 px-4 align-top text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      <div className="font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                        CSA {call.csaReview.overallScore}/100 ({call.csaReview.grade})
                      </div>
                      <div className="text-[#54676A] dark:text-[#8E9EA1] mt-0.5">
                        User {call.userReview.satisfactionIndex}/100
                      </div>
                    </td>

                    <td className="py-4 px-4 align-top">
                      <select
                        aria-label={`Assign reviewer for ${call.id}`}
                        value={call.assignedReviewer}
                        onChange={(e) => onAssignReviewer(call.id, e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0D1012] border border-[#17311E]/12 dark:border-white/10 text-[#11191A] dark:text-[#F3F2EC]"
                      >
                        {REVIEWERS.map((rev) => (
                          <option key={rev} value={rev}>
                            {rev}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="py-4 px-4 align-top">
                      <select
                        aria-label={`Update flag status for ${call.id}`}
                        value={call.flagStatus}
                        onChange={(e) => onUpdateFlagStatus(call.id, e.target.value as FlagStatus)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#F4F7F4] dark:bg-[#0D1012] border border-[#17311E]/12 dark:border-white/10 text-[#11191A] dark:text-[#F3F2EC]"
                      >
                        <option value="open">Open</option>
                        <option value="reviewing">Reviewing</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </td>

                    <td className="py-4 px-5 align-top text-right">
                      <button
                        type="button"
                        onClick={() => onInspectCall(call.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E] hover:opacity-90 transition-opacity"
                      >
                        Review
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
