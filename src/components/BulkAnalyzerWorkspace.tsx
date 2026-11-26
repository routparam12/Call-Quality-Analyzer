import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Pause,
  Play,
  Search,
  Volume2,
} from 'lucide-react';
import type { CallAnalysisRecord, FlagStatus, PriorityLevel, SubagentKey } from '../types/qa';
import { filterCalls, formatDuration } from '../utils/qaEngine';

interface BulkAnalyzerWorkspaceProps {
  calls: CallAnalysisRecord[];
  selectedCallId: string;
  onSelectCall: (id: string) => void;
  activeSubagent: SubagentKey;
  onSelectSubagent: (key: SubagentKey) => void;
  onUpdateFlagStatus: (callId: string, status: FlagStatus) => void;
  onOpenUploadModal: () => void;
}

const SUBAGENT_TABS: Array<{ key: SubagentKey; label: string; accent: string }> = [
  { key: 'abuse', label: 'Abuse Analysis', accent: '#F05252' },
  { key: 'sentiment', label: 'Sentiment Analysis', accent: '#F59E0B' },
  { key: 'product', label: 'Product Specialist', accent: '#2AA1A8' },
  { key: 'customerSupporter', label: 'Customer Supporter', accent: '#34D399' },
  { key: 'csaSupporter', label: 'CSA Supporter', accent: '#D1F470' },
];

function priorityLabelText(p: PriorityLevel): string {
  switch (p) {
    case 'critical':
      return 'Critical Priority';
    case 'high':
      return 'High Priority';
    case 'medium':
      return 'Medium Priority';
    default:
      return 'Nominal';
  }
}

function priorityColorClass(p: PriorityLevel): string {
  switch (p) {
    case 'critical':
      return 'text-[#C81E1E] dark:text-[#F87171]';
    case 'high':
      return 'text-[#B45309] dark:text-[#FBBF24]';
    case 'medium':
      return 'text-[#0369A1] dark:text-[#38BDF8]';
    default:
      return 'text-[#15803D] dark:text-[#34D399]';
  }
}

export const BulkAnalyzerWorkspace: React.FC<BulkAnalyzerWorkspaceProps> = ({
  calls,
  selectedCallId,
  onSelectCall,
  activeSubagent,
  onSelectSubagent,
  onUpdateFlagStatus,
  onOpenUploadModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'flagged' | 'critical' | 'normal'>('all');
  const [transcriptExpanded, setTranscriptExpanded] = useState(false);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [playProgress, setPlayProgress] = useState(0);
  const audioTimerRef = useRef<number | null>(null);

  const filteredCalls = useMemo(
    () => filterCalls(calls, { priority: priorityFilter, query: searchQuery }),
    [calls, priorityFilter, searchQuery]
  );

  const selectedCall = useMemo(
    () => calls.find((c) => c.id === selectedCallId) ?? calls[0],
    [calls, selectedCallId]
  );

  const togglePlayPreview = () => {
    if (isPlayingAudio) {
      if (audioTimerRef.current) window.clearInterval(audioTimerRef.current);
      setIsPlayingAudio(false);
      return;
    }

    // Play subtle Web Audio acoustic cadence chime + sweep waveform cursor
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(510, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
      setTimeout(() => ctx.close(), 260);
    } catch {
      // AudioContext unavailable in restricted headless mode; progress bar still runs cleanly
    }

    setIsPlayingAudio(true);
    let step = playProgress >= 1 ? 0 : playProgress;
    audioTimerRef.current = window.setInterval(() => {
      step += 0.04;
      if (step >= 1) {
        setPlayProgress(0);
        setIsPlayingAudio(false);
        if (audioTimerRef.current) window.clearInterval(audioTimerRef.current);
      } else {
        setPlayProgress(step);
      }
    }, 180);
  };

  const handleCopyDraft = () => {
    if (!selectedCall) return;
    navigator.clipboard?.writeText(selectedCall.subagents.customerSupporter.outreachDraft).catch(() => {});
    setCopiedDraft(true);
    setTimeout(() => setCopiedDraft(false), 1800);
  };

  if (!selectedCall) {
    return (
      <div className="rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-12 text-center">
        <h3 className="text-lg font-semibold text-[#11191A] dark:text-[#F3F2EC]">No analyzed call batches yet</h3>
        <p className="mt-2 text-sm text-[#4F6265] dark:text-[#96A6A9]">
          Upload a bulk audio folder or paste a support transcript to launch the 5-subagent QA pipeline.
        </p>
        <button
          type="button"
          onClick={onOpenUploadModal}
          className="mt-5 px-4 py-2 rounded-lg text-sm font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
        >
          Analyze First Call Batch
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT RAIL: Bulk Call Queue */}
      <aside
        aria-label="Bulk call queue"
        className="lg:col-span-4 rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] overflow-hidden"
      >
        <div className="p-4 border-b border-[#17311E]/10 dark:border-white/8 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#11191A] dark:text-[#F3F2EC]">Bulk Call Queue</h3>
              <p className="text-xs text-[#54676A] dark:text-[#8E9EA1] tabular-nums">
                {filteredCalls.length} of {calls.length} recordings shown
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenUploadModal}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E] hover:opacity-90 transition-opacity"
            >
              Add Audio
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#637578] dark:text-[#7E8F92] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Filter calls by CSA, customer, product area, or call ID"
              placeholder="Search CSA, customer, product..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[#F4F7F4] dark:bg-[#0D1012] border border-[#17311E]/12 dark:border-white/10 text-[#11191A] dark:text-[#F3F2EC] placeholder:text-[#6B7E81] focus:outline-none focus:ring-2 focus:ring-[#17311E] dark:focus:ring-[#D1F470]"
            />
          </div>

          {/* Functional Segmented Filter Buttons */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#F4F7F4] dark:bg-[#0D1012]" role="group" aria-label="Filter queue by priority">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'flagged', label: 'Flagged' },
                { id: 'critical', label: 'Critical' },
                { id: 'normal', label: 'Nominal' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPriorityFilter(tab.id)}
                className={`py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  priorityFilter === tab.id
                    ? 'bg-white dark:bg-[#1E2428] text-[#11191A] dark:text-[#F3F2EC] shadow-xs'
                    : 'text-[#55696C] dark:text-[#8E9EA1] hover:text-[#11191A] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Queue List */}
        <div className="divide-y divide-[#17311E]/8 dark:divide-white/8 max-h-[680px] overflow-y-auto">
          {filteredCalls.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-[#54676A] dark:text-[#8E9EA1]">No call recordings match this filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPriorityFilter('all');
                }}
                className="mt-3 text-xs font-semibold text-[#17311E] dark:text-[#D1F470] underline underline-offset-4"
              >
                Reset queue filters
              </button>
            </div>
          ) : (
            filteredCalls.map((call) => {
              const isSelected = call.id === selectedCall.id;
              return (
                <button
                  key={call.id}
                  type="button"
                  onClick={() => {
                    onSelectCall(call.id);
                    setPlayProgress(0);
                    setIsPlayingAudio(false);
                  }}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected
                      ? 'bg-[#EEF3F2] dark:bg-[#192225]'
                      : 'hover:bg-[#FAF9F5] dark:hover:bg-[#171B1E]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#17311E] dark:text-[#D1F470]">
                      {call.id}
                    </span>
                    <span className={`text-xs font-semibold ${priorityColorClass(call.priority)}`}>
                      {priorityLabelText(call.priority)}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#11191A] dark:text-[#F3F2EC] truncate">
                    {call.customerName}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-[#54676A] dark:text-[#8E9EA1] flex-wrap">
                    <span>CSA: {call.csaName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDuration(call.durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">CSA {call.csaReview.overallScore}</span>
                    <span aria-hidden="true">/</span>
                    <span className="font-mono tabular-nums">User {call.userReview.satisfactionIndex}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* RIGHT WORKSPACE: Deep-Dive Multi-Subagent + Dual Review Inspector */}
      <div className="lg:col-span-8 space-y-6">
        {/* Call Header & Acoustic Waveform Strip */}
        <section className="rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#54676A] dark:text-[#8E9EA1]">
                <span className="font-mono font-semibold text-[#17311E] dark:text-[#D1F470]">{selectedCall.id}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono truncate max-w-[260px]">{selectedCall.fileName}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedCall.channel}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedCall.analyzedAt}</span>
              </div>
              <h3 className="text-xl font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                {selectedCall.customerName}
              </h3>
              <div className="text-xs text-[#54676A] dark:text-[#96A6A9]">
                Handled by <strong className="font-semibold text-[#11191A] dark:text-[#F3F2EC]">{selectedCall.csaName}</strong> ({selectedCall.csaId})
                <span aria-hidden="true"> · </span>
                Tier: {selectedCall.customerTier}
                <span aria-hidden="true"> · </span>
                Reviewer: {selectedCall.assignedReviewer}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="flag-status-select" className="sr-only">
                Escalation status
              </label>
              <select
                id="flag-status-select"
                value={selectedCall.flagStatus}
                onChange={(e) => onUpdateFlagStatus(selectedCall.id, e.target.value as FlagStatus)}
                className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#F4F7F4] dark:bg-[#0D1012] border border-[#17311E]/14 dark:border-white/12 text-[#11191A] dark:text-[#F3F2EC]"
              >
                <option value="open">Flag: Open</option>
                <option value="reviewing">Flag: Under Review</option>
                <option value="resolved">Flag: Resolved</option>
              </select>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[#344649] dark:text-[#C5D0D2]">
            {selectedCall.audioSummary}
          </p>

          {/* Priority Escalation Banner when flagged */}
          {(selectedCall.priority === 'critical' || selectedCall.priority === 'high') && (
            <div className="mt-4 rounded-xl px-4 py-3 bg-[#FEF2F2] dark:bg-[#231416] border border-[#FECACA] dark:border-[#F05252]/30 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] dark:text-[#F87171] shrink-0 mt-0.5" />
              <div className="text-xs text-[#7F1D1D] dark:text-[#FCA5A5]">
                <span className="font-semibold">{priorityLabelText(selectedCall.priority)}: </span>
                {selectedCall.priorityReasons.join(' · ')}
              </div>
            </div>
          )}

          {/* Synchronized Waveform Audio Strip */}
          <div className="mt-5 pt-4 border-t border-[#17311E]/8 dark:border-white/8 flex items-center gap-4">
            <button
              type="button"
              onClick={togglePlayPreview}
              aria-label={isPlayingAudio ? 'Pause call audio preview' : 'Play call audio preview'}
              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E] hover:opacity-90 transition-opacity"
            >
              {isPlayingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <div className="flex-1 flex items-center gap-[3px] h-10" aria-label="Call acoustic waveform">
              {selectedCall.waveform.map((amp, idx) => {
                const pct = idx / selectedCall.waveform.length;
                const played = pct <= playProgress;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Jump waveform to ${Math.round(pct * 100)}%`}
                    onClick={() => setPlayProgress(pct)}
                    className="flex-1 h-full flex items-center justify-center group"
                  >
                    <span
                      className={`w-full rounded-xs transition-colors ${
                        played
                          ? 'bg-[#17311E] dark:bg-[#D1F470]'
                          : 'bg-[#17311E]/22 dark:bg-white/18 group-hover:bg-[#17311E]/45 dark:group-hover:bg-white/35'
                      }`}
                      style={{ height: `${Math.max(18, Math.round(amp * 100))}%` }}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#54676A] dark:text-[#8E9EA1] shrink-0">
              <Volume2 className="w-3.5 h-3.5" />
              <span>{formatDuration(Math.round(selectedCall.durationSec * playProgress))}</span>
              <span>/</span>
              <span>{formatDuration(selectedCall.durationSec)}</span>
            </div>
          </div>
        </section>

        {/* 5-SUBAGENT ORCHESTRATOR PANEL */}
        <section className="rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] overflow-hidden">
          <div className="px-6 pt-5 pb-3 border-b border-[#17311E]/10 dark:border-white/8">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                Multi-Subagent Diagnostic Findings
              </h3>
              <span className="text-xs text-[#54676A] dark:text-[#8E9EA1]">
                Synced with 3D acoustic pods
              </span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Subagent reports">
              {SUBAGENT_TABS.map((tab) => {
                const active = activeSubagent === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectSubagent(tab.key)}
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]'
                        : 'bg-[#F4F7F4] dark:bg-[#0D1012] text-[#45595C] dark:text-[#9CAEB1] hover:text-[#11191A] dark:hover:text-white'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: tab.accent }}
                    />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-6" role="tabpanel">
            {activeSubagent === 'abuse' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-[#17311E]/8 dark:border-white/8">
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Severity</div>
                    <div className="mt-1 text-base font-semibold capitalize text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.abuse.severity}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Risk Index</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.abuse.score}/100
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Origin</div>
                    <div className="mt-1 text-base font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.abuse.detectedBy}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Compliance</div>
                    <div
                      className={`mt-1 text-base font-semibold ${
                        selectedCall.subagents.abuse.complianceBreach
                          ? 'text-[#DC2626] dark:text-[#F87171]'
                          : 'text-[#15803D] dark:text-[#34D399]'
                      }`}
                    >
                      {selectedCall.subagents.abuse.complianceBreach ? 'Breach Flagged' : 'Passed'}
                    </div>
                  </div>
                </div>

                <p className="text-sm text-[#344649] dark:text-[#C5D0D2] leading-relaxed">
                  {selectedCall.subagents.abuse.summary}
                </p>

                {selectedCall.subagents.abuse.categories.length > 0 && (
                  <div className="text-xs text-[#54676A] dark:text-[#96A6A9]">
                    <span className="font-semibold text-[#11191A] dark:text-[#F3F2EC]">Detected Signals: </span>
                    {selectedCall.subagents.abuse.categories.join(' · ')}
                  </div>
                )}

                {selectedCall.subagents.abuse.evidenceQuotes.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <div className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC]">Timestamped Evidence</div>
                    {selectedCall.subagents.abuse.evidenceQuotes.map((item, i) => (
                      <div
                        key={i}
                        className="rounded-lg p-3 bg-[#FAF9F5] dark:bg-[#0D1012] border border-[#17311E]/10 dark:border-white/8 text-xs"
                      >
                        <div className="font-mono text-[#54676A] dark:text-[#8E9EA1] mb-1">
                          [{item.timestamp}] {item.speaker}
                        </div>
                        <div className="text-[#11191A] dark:text-[#F3F2EC]">“{item.quote}”</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeSubagent === 'sentiment' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-[#17311E]/8 dark:border-white/8">
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Polarity</div>
                    <div className="mt-1 text-base font-semibold capitalize text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.sentiment.overallPolarity}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Customer Opening</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.sentiment.customerStartScore > 0 ? '+' : ''}
                      {selectedCall.subagents.sentiment.customerStartScore}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Customer Closing</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.sentiment.customerEndScore > 0 ? '+' : ''}
                      {selectedCall.subagents.sentiment.customerEndScore}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">CSA Composure</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.sentiment.csaComposureScore}/100
                    </div>
                  </div>
                </div>

                {/* Sentiment Phase Trajectory Bars */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                    Emotional Shift Across Call Phases
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedCall.subagents.sentiment.trajectory.map((pt, idx) => {
                      const normalizedCust = Math.round((pt.customerScore + 100) / 2);
                      return (
                        <div
                          key={idx}
                          className="rounded-lg p-3 bg-[#FAF9F5] dark:bg-[#0D1012] border border-[#17311E]/10 dark:border-white/8"
                        >
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-semibold text-[#11191A] dark:text-[#F3F2EC]">{pt.phase}</span>
                            <span className="font-mono tabular-nums text-[#54676A] dark:text-[#8E9EA1]">
                              Cust {pt.customerScore > 0 ? '+' : ''}{pt.customerScore} · CSA {pt.csaScore}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#17311E]/10 dark:bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#F59E0B]"
                              style={{ width: `${Math.max(6, normalizedCust)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="text-sm text-[#344649] dark:text-[#C5D0D2] leading-relaxed">
                  {selectedCall.subagents.sentiment.summary}
                </p>

                {selectedCall.subagents.sentiment.keyTriggers.length > 0 && (
                  <ul className="space-y-1.5 text-xs text-[#45595C] dark:text-[#A5B4B7] list-disc pl-4">
                    {selectedCall.subagents.sentiment.keyTriggers.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {activeSubagent === 'product' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-4 border-b border-[#17311E]/8 dark:border-white/8">
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Product Area</div>
                    <div className="mt-1 text-base font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.product.productArea}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Technical Accuracy</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.product.accuracyScore}%
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">KB References</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.product.recommendedKbArticles.length} linked
                    </div>
                  </div>
                </div>

                <p className="text-sm text-[#344649] dark:text-[#C5D0D2] leading-relaxed">
                  {selectedCall.subagents.product.summary}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1.5">
                      Knowledge Gaps & Policy Errors
                    </div>
                    {selectedCall.subagents.product.knowledgeGaps.length === 0 ? (
                      <p className="text-xs text-[#15803D] dark:text-[#34D399]">No accuracy gaps detected.</p>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-[#45595C] dark:text-[#A5B4B7] list-disc pl-4">
                        {selectedCall.subagents.product.knowledgeGaps.map((g, i) => (
                          <li key={i}>{g}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1.5">
                      Recommended Knowledge Base Articles
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#17311E] dark:text-[#D1F470] list-disc pl-4">
                      {selectedCall.subagents.product.recommendedKbArticles.map((kb, i) => (
                        <li key={i}>{kb}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {activeSubagent === 'customerSupporter' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-4 border-b border-[#17311E]/8 dark:border-white/8">
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Resolution State</div>
                    <div className="mt-1 text-base font-semibold capitalize text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.customerSupporter.resolutionStatus}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Churn Risk</div>
                    <div className="mt-1 text-base font-semibold capitalize text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.customerSupporter.churnRisk}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Unmet Needs</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.customerSupporter.unmetNeeds.length}
                    </div>
                  </div>
                </div>

                <p className="text-sm text-[#344649] dark:text-[#C5D0D2] leading-relaxed">
                  {selectedCall.subagents.customerSupporter.summary}
                </p>

                <div className="text-xs text-[#344649] dark:text-[#C5D0D2]">
                  <span className="font-semibold text-[#11191A] dark:text-[#F3F2EC]">Recommended Follow-Up: </span>
                  {selectedCall.subagents.customerSupporter.recommendedFollowUp}
                </div>

                <div className="rounded-xl p-4 bg-[#FAF9F5] dark:bg-[#0D1012] border border-[#17311E]/10 dark:border-white/8">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                      Proactive Customer Outreach Draft
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyDraft}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#17311E] dark:text-[#D1F470] hover:underline"
                    >
                      {copiedDraft ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedDraft ? 'Copied' : 'Copy Draft'}
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-[#344649] dark:text-[#C5D0D2]">
                    {selectedCall.subagents.customerSupporter.outreachDraft}
                  </p>
                </div>
              </div>
            )}

            {activeSubagent === 'csaSupporter' && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-4 pb-4 border-b border-[#17311E]/8 dark:border-white/8">
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Empathy</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.csaSupporter.empathyScore}/100
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">SOP Adherence</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.csaSupporter.sopAdherenceScore}/100
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">De-Escalation</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#11191A] dark:text-[#F3F2EC]">
                      {selectedCall.subagents.csaSupporter.deEscalationRating}/100
                    </div>
                  </div>
                </div>

                <p className="text-sm text-[#344649] dark:text-[#C5D0D2] leading-relaxed">
                  {selectedCall.subagents.csaSupporter.summary}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1.5">Agent Strengths</div>
                    <ul className="space-y-1.5 text-xs text-[#45595C] dark:text-[#A5B4B7] list-disc pl-4">
                      {selectedCall.subagents.csaSupporter.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1.5">
                      Targeted Coaching Drills
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#45595C] dark:text-[#A5B4B7] list-disc pl-4">
                      {selectedCall.subagents.csaSupporter.coachingDrills.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* SEPARATE DUAL REVIEWS: CSA Review & User Review Side-by-Side */}
        <section aria-label="Separate CSA and Customer Reviews" className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* CSA Review */}
          <div className="rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#17311E]/8 dark:border-white/8">
                <div>
                  <div className="text-xs font-medium text-[#54676A] dark:text-[#8E9EA1]">Separate Agent Evaluation</div>
                  <h4 className="text-lg font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                    CSA Review · {selectedCall.csaName}
                  </h4>
                </div>
                <div className="text-right">
                  <div className="font-mono text-2xl font-bold tabular-nums text-[#17311E] dark:text-[#D1F470]">
                    {selectedCall.csaReview.overallScore}
                    <span className="text-xs font-normal text-[#54676A] dark:text-[#8E9EA1]">/100</span>
                  </div>
                  <div className="text-xs font-semibold text-[#54676A] dark:text-[#96A6A9]">
                    Grade {selectedCall.csaReview.grade} · {selectedCall.csaReview.compliancePassed ? 'Compliance Pass' : 'Compliance Fail'}
                  </div>
                </div>
              </div>

              <p className="mt-4 text-sm text-[#344649] dark:text-[#C5D0D2] leading-relaxed">
                {selectedCall.csaReview.verdict}
              </p>

              <div className="mt-4 space-y-3">
                <div>
                  <div className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1">Commendations</div>
                  <ul className="space-y-1 text-xs text-[#45595C] dark:text-[#A5B4B7] list-disc pl-4">
                    {selectedCall.csaReview.commendations.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1">Coaching Action Items</div>
                  <ul className="space-y-1 text-xs text-[#45595C] dark:text-[#A5B4B7] list-disc pl-4">
                    {selectedCall.csaReview.actionItems.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* User / Customer Review */}
          <div className="rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#17311E]/8 dark:border-white/8">
                <div>
                  <div className="text-xs font-medium text-[#54676A] dark:text-[#8E9EA1]">Separate Customer Evaluation</div>
                  <h4 className="text-lg font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                    User Review · {selectedCall.customerName.split(' (')[0]}
                  </h4>
                </div>
                <div className="text-right">
                  <div className="font-mono text-2xl font-bold tabular-nums text-[#17311E] dark:text-[#34D399]">
                    {selectedCall.userReview.satisfactionIndex}
                    <span className="text-xs font-normal text-[#54676A] dark:text-[#8E9EA1]">/100</span>
                  </div>
                  <div className="text-xs font-semibold capitalize text-[#54676A] dark:text-[#96A6A9]">
                    Account Health: {selectedCall.userReview.accountHealth}
                  </div>
                </div>
              </div>

              <p className="mt-4 text-sm text-[#344649] dark:text-[#C5D0D2] leading-relaxed">
                {selectedCall.userReview.experienceSummary}
              </p>

              <div className="mt-4 space-y-3">
                <div>
                  <div className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1">Key Friction Points</div>
                  <ul className="space-y-1 text-xs text-[#45595C] dark:text-[#A5B4B7] list-disc pl-4">
                    {selectedCall.userReview.keyFrictionPoints.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#11191A] dark:text-[#F3F2EC] mb-1">Next Best Action</div>
                  <p className="text-xs text-[#344649] dark:text-[#C5D0D2]">
                    {selectedCall.userReview.nextBestAction}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Collapsible Diarized Transcript */}
        <section className="rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] overflow-hidden">
          <button
            type="button"
            onClick={() => setTranscriptExpanded((v) => !v)}
            aria-expanded={transcriptExpanded}
            className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-[#FAF9F5] dark:hover:bg-[#171B1E] transition-colors"
          >
            <div>
              <h4 className="text-sm font-semibold text-[#11191A] dark:text-[#F3F2EC]">
                Diarized Call Transcript
              </h4>
              <p className="text-xs text-[#54676A] dark:text-[#8E9EA1] tabular-nums">
                {selectedCall.transcript.length} speaker segments timestamped
              </p>
            </div>
            {transcriptExpanded ? (
              <ChevronUp className="w-4 h-4 text-[#54676A]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#54676A]" />
            )}
          </button>

          {transcriptExpanded && (
            <div className="px-6 pb-5 pt-2 border-t border-[#17311E]/8 dark:border-white/8 space-y-3">
              {selectedCall.transcript.map((seg, i) => (
                <div key={i} className="grid grid-cols-12 gap-3 text-xs">
                  <div className="col-span-3 sm:col-span-2 font-mono tabular-nums text-[#54676A] dark:text-[#8E9EA1]">
                    {seg.timestamp} · {seg.speaker}
                  </div>
                  <div className="col-span-9 sm:col-span-10 text-[#11191A] dark:text-[#E5E8E7] leading-relaxed">
                    {seg.text}
                    {seg.emotion && (
                      <span className="ml-2 text-[11px] text-[#54676A] dark:text-[#8E9EA1]">
                        ({seg.emotion})
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
