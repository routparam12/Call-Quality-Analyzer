import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Columns3,
  Download,
  FileAudio,
  Kanban,
  List,
  Lock,
  Play,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { apiFetch, apiJson } from '../auth/apiClient';
import type {
  ProjectCallRecord,
  ReviewBatchRecord,
  WorkflowStage,
} from '../types/auth';

const KANBAN_STAGES: WorkflowStage[] = [
  'Uploaded',
  'Transcribing',
  'Analyzed',
  'Auto-cleared',
  'Needs review',
  'In review',
  'Done',
];

type ColumnKey =
  | 'call'
  | 'agent'
  | 'sentiment'
  | 'abuse'
  | 'score'
  | 'stage'
  | 'reviewer'
  | 'tier';

const ALL_COLUMNS: Array<{ key: ColumnKey; label: string }> = [
  { key: 'call', label: 'Call & Customer' },
  { key: 'agent', label: 'Agent (CSA)' },
  { key: 'sentiment', label: 'Cust. Sentiment' },
  { key: 'abuse', label: 'Abuse Flag' },
  { key: 'score', label: 'QA Score' },
  { key: 'stage', label: 'Stage' },
  { key: 'reviewer', label: 'Reviewer' },
  { key: 'tier', label: 'Tier' },
];

interface CallsBoardViewProps {
  projectId: string;
  projectName: string;
  calls: ProjectCallRecord[];
  reviewBatches: ReviewBatchRecord[];
  searchQuery: string;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onOpenNewJobModal: () => void;
  onSwitchToAnalytics: () => void;
}

export const CallsBoardView: React.FC<CallsBoardViewProps> = ({
  projectId,
  projectName,
  calls,
  reviewBatches,
  searchQuery,
  loading,
  onRefresh,
  onOpenNewJobModal,
  onSwitchToAnalytics,
}) => {
  const { can } = useAuth();
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [showReviewPanel, setShowReviewPanel] = useState(true);
  const [visibleCols, setVisibleCols] = useState<Record<ColumnKey, boolean>>({
    call: true,
    agent: true,
    sentiment: true,
    abuse: true,
    score: true,
    stage: true,
    reviewer: true,
    tier: false,
  });

  const [selectedCall, setSelectedCall] = useState<ProjectCallRecord | null>(null);
  const [unredactedTranscript, setUnredactedTranscript] = useState<
    Array<{ timestamp: string; speaker: string; text: string; emotion?: string }> | null
  >(null);
  const [audioStatusMsg, setAudioStatusMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Override form state
  const [overrideVerdict, setOverrideVerdict] = useState('');
  const [overrideScore, setOverrideScore] = useState<string>('');
  const [overrideStage, setOverrideStage] = useState<WorkflowStage>('Done');
  const [overrideReason, setOverrideReason] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);

  // New Review Batch modal state
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [newBatchName, setNewBatchName] = useState('');
  const [newBatchStart, setNewBatchStart] = useState('2026-11-26');
  const [newBatchEnd, setNewBatchEnd] = useState('2026-12-03');

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return calls;
    return calls.filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.csa_name.toLowerCase().includes(q) ||
        c.customer_name.toLowerCase().includes(q) ||
        c.verdict.toLowerCase().includes(q) ||
        c.workflow_stage.toLowerCase().includes(q)
    );
  }, [calls, searchQuery]);

  const toggleColumn = (key: ColumnKey) => {
    setVisibleCols((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const openInspector = (call: ProjectCallRecord) => {
    setSelectedCall(call);
    setUnredactedTranscript(null);
    setAudioStatusMsg(null);
    setActionError(null);
    setOverrideVerdict(call.verdict);
    setOverrideScore(String(call.csa_score));
    setOverrideStage(call.workflow_stage === 'Needs review' ? 'Done' : call.workflow_stage);
    setOverrideReason('');
  };

  const handlePlayAudio = async () => {
    if (!selectedCall) return;
    setActionError(null);
    setAudioStatusMsg(null);
    try {
      const data = await apiJson<{
        audio_authorized: boolean;
        unredacted_transcript: Array<{ timestamp: string; speaker: string; text: string; emotion?: string }>;
      }>(`/api/projects/${projectId}/calls/${selectedCall.id}/audio-play`, {
        method: 'POST',
      });
      setUnredactedTranscript(data.unredacted_transcript);
      setAudioStatusMsg('Audio playback authorized & logged in audit trail. Unredacted PII transcript unlocked.');
      // Subtle WebAudio playback cue
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.setValueAtTime(380, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.16);
        gain.gain.setValueAtTime(0.04, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
        setTimeout(() => ctx.close(), 260);
      } catch {
        // ignore audio context errors
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Audio playback denied.');
    }
  };

  const handleOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCall) return;
    setActionError(null);
    setSavingOverride(true);
    try {
      const res = await apiJson<{ call: ProjectCallRecord }>(
        `/api/projects/${projectId}/calls/${selectedCall.id}/override`,
        {
          method: 'POST',
          body: JSON.stringify({
            verdict: overrideVerdict,
            flag_status: overrideStage === 'Done' || overrideStage === 'Auto-cleared' ? 'resolved' : 'reviewing',
            workflow_stage: overrideStage,
            csa_score: overrideScore ? Number(overrideScore) : null,
            reason: overrideReason,
          }),
        }
      );
      setSelectedCall(res.call);
      setOverrideReason('');
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to override verdict.');
    } finally {
      setSavingOverride(false);
    }
  };

  const handleStageChange = async (callId: string, stage: WorkflowStage, batchId?: string | null) => {
    setActionError(null);
    try {
      const res = await apiJson<{ call: ProjectCallRecord }>(
        `/api/projects/${projectId}/calls/${callId}/stage`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            workflow_stage: stage,
            review_batch_id: batchId === undefined ? undefined : batchId,
          }),
        }
      );
      if (selectedCall?.id === callId) {
        setSelectedCall(res.call);
      }
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update stage.');
    }
  };

  const handleExportCsv = async () => {
    setActionError(null);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/calls/export`, {
        method: 'POST',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Export denied.');
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `koralqa-${projectId}-calls.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBatchName.trim()) return;
    try {
      await apiJson(`/api/projects/${projectId}/review-batches`, {
        method: 'POST',
        body: JSON.stringify({
          name: newBatchName.trim(),
          start_date: newBatchStart,
          end_date: newBatchEnd,
          reviewer_ids: [],
        }),
      });
      setNewBatchName('');
      setBatchModalOpen(false);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create review batch.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Azure DevOps-inspired View Tabs & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#17311E]/10 dark:border-white/10">
        <div className="flex items-center gap-5">
          <button
            type="button"
            className="pb-2 -mb-3.5 text-xs font-semibold border-b-2 border-[#17311E] dark:border-[#D1F470] text-[#17311E] dark:text-[#D1F470]"
          >
            Calls ({filteredCalls.length})
          </button>
          <button
            type="button"
            onClick={onSwitchToAnalytics}
            className="pb-2 -mb-3.5 text-xs font-medium text-[#54676A] dark:text-[#9CAEB1] hover:text-[#11191A] dark:hover:text-white"
          >
            Analytics
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 relative">
          {can('calls:upload', projectId) && (
            <button
              type="button"
              onClick={onOpenNewJobModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E] hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              New Evaluation Job
            </button>
          )}

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'table' ? 'board' : 'table'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#101E15] hover:border-[#17311E] dark:hover:border-[#D1F470]"
          >
            {viewMode === 'table' ? (
              <>
                <Kanban className="w-3.5 h-3.5" />
                View as Board
              </>
            ) : (
              <>
                <List className="w-3.5 h-3.5" />
                View as Table
              </>
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowColumnMenu((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#101E15] hover:border-[#17311E] dark:hover:border-[#D1F470]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Column Options
            </button>
            {showColumnMenu && (
              <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#181C20] shadow-lg p-3 z-30 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#54676A] dark:text-[#8E9EA1] pb-1 border-b border-[#17311E]/10 dark:border-white/10">
                  Visible Columns
                </div>
                {ALL_COLUMNS.map((col) => (
                  <label
                    key={col.key}
                    className="flex items-center gap-2 text-xs py-1 cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={visibleCols[col.key]}
                      onChange={() => toggleColumn(col.key)}
                      className="rounded accent-[#17311E] dark:accent-[#D1F470]"
                    />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {can('exports:create', projectId) && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#101E15] hover:border-[#17311E] dark:hover:border-[#D1F470]"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowReviewPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
              showReviewPanel
                ? 'border-[#17311E] bg-[#17311E]/8 dark:border-[#D1F470] dark:bg-[#D1F470]/12 text-[#17311E] dark:text-[#D1F470]'
                : 'border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#101E15]'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            Review Queue
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Split Layout: Main Calls Table/Board + Right Review Queue Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={showReviewPanel ? 'xl:col-span-9' : 'xl:col-span-12'}>
          {loading ? (
            <div className="rounded-xl border border-[#17311E]/10 dark:border-white/10 bg-white dark:bg-[#101E15] p-12 text-center text-xs text-[#54676A] dark:text-[#8E9EA1]">
              Loading project calls...
            </div>
          ) : filteredCalls.length === 0 ? (
            /* Empty state mirrored from Azure DevOps screenshot */
            <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] px-6 py-16 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#17311E]/8 dark:bg-[#D1F470]/12 flex items-center justify-center text-[#17311E] dark:text-[#D1F470]">
                <FileAudio className="w-7 h-7" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="font-display text-xl font-semibold">
                  Upload your first batch of calls
                </h3>
                <p className="text-xs text-[#54676A] dark:text-[#9CAEB1]">
                  {projectName} currently has no evaluated calls matching your filter. Use New Evaluation Job to ingest audio recordings or connect a storage source.
                </p>
              </div>
              {can('calls:upload', projectId) ? (
                <button
                  type="button"
                  onClick={onOpenNewJobModal}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E] hover:opacity-90"
                >
                  <Plus className="w-4 h-4" />
                  New Evaluation Job
                </button>
              ) : (
                <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">
                  Ask a QA Lead in {projectName} to upload an evaluation batch.
                </div>
              )}
            </div>
          ) : viewMode === 'table' ? (
            <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#17311E]/10 dark:border-white/8 text-[11px] font-semibold uppercase tracking-wider text-[#54676A] dark:text-[#8E9EA1] bg-[#F4F7F4] dark:bg-[#0F1214]">
                      {visibleCols.call && <th className="py-3 px-4">Call</th>}
                      {visibleCols.agent && <th className="py-3 px-4">Agent</th>}
                      {visibleCols.sentiment && <th className="py-3 px-4">Cust. Sent</th>}
                      {visibleCols.abuse && <th className="py-3 px-4">Abuse</th>}
                      {visibleCols.score && <th className="py-3 px-4">Score</th>}
                      {visibleCols.stage && <th className="py-3 px-4">Stage</th>}
                      {visibleCols.reviewer && <th className="py-3 px-4">Reviewer</th>}
                      {visibleCols.tier && <th className="py-3 px-4">Tier</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#17311E]/8 dark:divide-white/8 text-xs">
                    {filteredCalls.map((call) => (
                      <tr
                        key={call.id}
                        onClick={() => openInspector(call)}
                        className="hover:bg-[#F4F7F4]/70 dark:hover:bg-white/4 cursor-pointer transition-colors"
                      >
                        {visibleCols.call && (
                          <td className="py-3 px-4">
                            <div className="font-mono font-semibold text-[#17311E] dark:text-[#D1F470]">
                              {call.id}
                            </div>
                            <div className="text-[11px] text-[#54676A] dark:text-[#8E9EA1]">
                              {call.customer_name}
                            </div>
                          </td>
                        )}
                        {visibleCols.agent && (
                          <td className="py-3 px-4 whitespace-nowrap">{call.csa_name}</td>
                        )}
                        {visibleCols.sentiment && (
                          <td className="py-3 px-4 font-mono whitespace-nowrap">
                            {call.customer_start_score > 0 ? `+${call.customer_start_score}` : call.customer_start_score}
                            {' → '}
                            <span
                              className={
                                call.customer_end_score >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                              }
                            >
                              {call.customer_end_score > 0 ? `+${call.customer_end_score}` : call.customer_end_score}
                            </span>
                          </td>
                        )}
                        {visibleCols.abuse && (
                          <td className="py-3 px-4">
                            {call.abuse_flag ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/12 text-red-700 dark:text-red-300">
                                <AlertTriangle className="w-3 h-3" />1
                              </span>
                            ) : (
                              <span className="font-mono text-[#54676A] dark:text-[#8E9EA1]">0</span>
                            )}
                          </td>
                        )}
                        {visibleCols.score && (
                          <td className="py-3 px-4 font-mono font-semibold tabular-nums">
                            {call.csa_score}
                          </td>
                        )}
                        {visibleCols.stage && (
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                call.workflow_stage === 'Needs review'
                                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                  : call.workflow_stage === 'Done' || call.workflow_stage === 'Auto-cleared'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              }`}
                            >
                              {call.workflow_stage}
                            </span>
                          </td>
                        )}
                        {visibleCols.reviewer && (
                          <td className="py-3 px-4 text-[#54676A] dark:text-[#9CAEB1] whitespace-nowrap">
                            {call.assigned_reviewer_name || '—'}
                          </td>
                        )}
                        {visibleCols.tier && (
                          <td className="py-3 px-4 whitespace-nowrap">{call.customer_tier}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Kanban Board View */
            <div className="flex gap-3 overflow-x-auto pb-3">
              {KANBAN_STAGES.map((stage) => {
                const stageCalls = filteredCalls.filter((c) => c.workflow_stage === stage);
                return (
                  <div
                    key={stage}
                    className="min-w-[230px] w-[230px] shrink-0 rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-[#F4F7F4] dark:bg-[#111417] p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{stage}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#17311E]/10 dark:bg-white/10 font-mono text-[11px]">
                        {stageCalls.length}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {stageCalls.map((call) => (
                        <div
                          key={call.id}
                          onClick={() => openInspector(call)}
                          className="rounded-lg border border-[#17311E]/10 dark:border-white/10 bg-white dark:bg-[#181C20] p-2.5 space-y-1.5 cursor-pointer hover:border-[#17311E] dark:hover:border-[#D1F470] transition-colors"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[11px] font-bold text-[#17311E] dark:text-[#D1F470]">
                              {call.id}
                            </span>
                            <span className="font-mono text-[11px] font-semibold">
                              {call.csa_score}/100
                            </span>
                          </div>
                          <div className="text-xs font-medium truncate">{call.customer_name}</div>
                          <div className="text-[11px] text-[#54676A] dark:text-[#8E9EA1] truncate">
                            CSA: {call.csa_name}
                          </div>
                          {call.abuse_flag && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-500/12 text-red-700 dark:text-red-300">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Abuse Flag
                            </span>
                          )}
                        </div>
                      ))}
                      {stageCalls.length === 0 && (
                        <div className="py-4 text-center text-[11px] text-[#54676A]/70 dark:text-[#8E9EA1]/60">
                          Empty
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Review Queue Panel (mirrors Azure DevOps Planning panel) */}
        {showReviewPanel && (
          <aside className="xl:col-span-3 rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Review queue</h3>
                <p className="text-[11px] text-[#54676A] dark:text-[#8E9EA1]">
                  Assign flagged calls to QA review batches
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReviewPanel(false)}
                className="p-1 text-[#54676A] hover:text-[#11191A] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {reviewBatches.map((batch) => (
                <div
                  key={batch.id}
                  className="rounded-lg border border-[#17311E]/10 dark:border-white/10 bg-[#F4F7F4] dark:bg-[#0B140E] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#17311E] dark:text-[#D1F470]">
                      {batch.name}
                    </span>
                    <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-[#17311E]/10 dark:bg-white/10">
                      {batch.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#54676A] dark:text-[#8E9EA1]">
                    <Calendar className="w-3 h-3" />
                    <span>
                      {batch.start_date} – {batch.end_date}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-1">
                    <span className="inline-flex items-center gap-1 text-[#54676A] dark:text-[#8E9EA1]">
                      <Users className="w-3 h-3" />
                      reviewers: {batch.reviewer_ids.length || 1}
                    </span>
                    <span className="font-mono font-semibold">{batch.call_count} calls</span>
                  </div>
                </div>
              ))}
              {reviewBatches.length === 0 && (
                <div className="text-xs text-[#54676A] dark:text-[#8E9EA1] py-2">
                  No active review batches yet.
                </div>
              )}
            </div>

            {can('reviews:assign', projectId) && (
              <button
                type="button"
                onClick={() => setBatchModalOpen(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold border border-dashed border-[#17311E]/25 dark:border-white/20 hover:border-[#17311E] dark:hover:border-[#D1F470] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                New Review Batch
              </button>
            )}
          </aside>
        )}
      </div>

      {/* New Review Batch Modal */}
      {batchModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateBatch}
            className="max-w-sm w-full rounded-2xl border border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#101E15] p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold">New Review Batch</h3>
            <div>
              <label className="block text-xs font-medium mb-1">Batch Name</label>
              <input
                type="text"
                required
                value={newBatchName}
                onChange={(e) => setNewBatchName(e.target.value)}
                placeholder="e.g., Batch 3 — Dispute Escalations"
                className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Start Date</label>
                <input
                  type="date"
                  value={newBatchStart}
                  onChange={(e) => setNewBatchStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Due Date</label>
                <input
                  type="date"
                  value={newBatchEnd}
                  onChange={(e) => setNewBatchEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#17311E]/15 dark:border-white/15"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
              >
                Create Batch
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Call Inspector Drawer (PII-Redacted Transcript + Audio Play Audit + Verdict Override) */}
      {selectedCall && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="w-full max-w-2xl h-full overflow-y-auto bg-white dark:bg-[#101E15] border-l border-[#17311E]/15 dark:border-white/15 p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#17311E]/10 dark:border-white/10">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#17311E] dark:text-[#D1F470]">
                    {selectedCall.id}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#17311E]/10 dark:bg-white/10">
                    {selectedCall.workflow_stage}
                  </span>
                  {selectedCall.pii_redacted && !unredactedTranscript && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                      <Lock className="w-3 h-3" />
                      PII Redacted
                    </span>
                  )}
                </div>
                <h3 className="mt-1 font-display text-lg font-bold">
                  {selectedCall.customer_name} · CSA {selectedCall.csa_name}
                </h3>
                <p className="text-xs text-[#54676A] dark:text-[#8E9EA1]">
                  {selectedCall.file_name} · {selectedCall.channel} · Score {selectedCall.csa_score}/100
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                className="p-1.5 rounded-lg border border-[#17311E]/15 dark:border-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionError && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {actionError}
              </div>
            )}
            {audioStatusMsg && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                {audioStatusMsg}
              </div>
            )}

            {/* Audio Play Control (Gated by audio:play & audited on server) */}
            <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-[#F4F7F4] dark:bg-[#0B140E] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold">Call Recording & Unredacted PII Access</div>
                <div className="text-[11px] text-[#54676A] dark:text-[#8E9EA1]">
                  Every playback requires <code className="font-mono">audio:play</code> and writes an immutable audit log entry.
                </div>
              </div>
              {can('audio:play', projectId) ? (
                <button
                  type="button"
                  onClick={handlePlayAudio}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E] hover:opacity-90"
                >
                  <Play className="w-3.5 h-3.5" />
                  Play Audio (Audited)
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium bg-amber-500/12 text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Restricted (lacks audio:play)
                </span>
              )}
            </div>

            {/* Transcript */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#54676A] dark:text-[#8E9EA1]">
                  {unredactedTranscript ? 'Unredacted Transcript (Audited Session)' : 'Redacted Transcript (Default)'}
                </h4>
              </div>
              <div className="space-y-2 rounded-xl border border-[#17311E]/10 dark:border-white/10 p-4 bg-[#F4F7F4]/60 dark:bg-[#0B140E]/60">
                {(unredactedTranscript ?? selectedCall.payload?.transcript ?? []).map((seg, idx) => (
                  <div key={idx} className="text-xs leading-relaxed">
                    <span className="font-mono text-[11px] text-[#54676A] dark:text-[#8E9EA1] mr-2">
                      [{seg.timestamp}]
                    </span>
                    <span
                      className={`font-semibold mr-2 ${
                        seg.speaker === 'CSA'
                          ? 'text-[#17311E] dark:text-[#D1F470]'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {seg.speaker}:
                    </span>
                    <span>{seg.text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Stage & Review Batch Assignment */}
            {can('reviews:submit', projectId) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#17311E]/12 dark:border-white/10 p-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#54676A] dark:text-[#8E9EA1] mb-1">
                    Kanban Stage
                  </label>
                  <select
                    value={selectedCall.workflow_stage}
                    onChange={(e) =>
                      handleStageChange(selectedCall.id, e.target.value as WorkflowStage)
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                  >
                    {KANBAN_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#54676A] dark:text-[#8E9EA1] mb-1">
                    Review Batch
                  </label>
                  <select
                    value={selectedCall.review_batch_id || ''}
                    onChange={(e) =>
                      handleStageChange(
                        selectedCall.id,
                        selectedCall.workflow_stage,
                        e.target.value || ''
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                  >
                    <option value="">Unassigned</option>
                    {reviewBatches.map((rb) => (
                      <option key={rb.id} value={rb.id}>
                        {rb.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Verdict Override Form (Gated by calls:override) */}
            {can('calls:override', projectId) ? (
              <form
                onSubmit={handleOverrideSubmit}
                className="rounded-xl border border-[#17311E]/12 dark:border-white/10 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold">QA Verdict & Score Override</h4>
                  {selectedCall.overridden_by && (
                    <span className="text-[11px] text-[#54676A] dark:text-[#8E9EA1]">
                      Last overridden by {selectedCall.overridden_by}
                    </span>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Verdict</label>
                  <textarea
                    rows={2}
                    required
                    value={overrideVerdict}
                    onChange={(e) => setOverrideVerdict(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Override QA Score (0–100)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={overrideScore}
                      onChange={(e) => setOverrideScore(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Target Stage</label>
                    <select
                      value={overrideStage}
                      onChange={(e) => setOverrideStage(e.target.value as WorkflowStage)}
                      className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                    >
                      {KANBAN_STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Audit Reason (required)</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Document regulatory or coaching rationale..."
                    className="w-full px-3 py-2 rounded-lg text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingOverride}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {savingOverride ? 'Recording Override...' : 'Submit Audited Override'}
                </button>
              </form>
            ) : (
              <div className="rounded-xl border border-[#17311E]/10 dark:border-white/10 p-4 text-xs text-[#54676A] dark:text-[#8E9EA1]">
                Read-only view: your role on {projectName} does not include verdict override permissions.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
