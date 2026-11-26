import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookCheck,
  ChevronDown,
  ClipboardCheck,
  FileSearch,
  Home,
  LayoutDashboard,
  LogOut,
  Moon,
  PhoneCall,
  Plug,
  Search,
  Settings,
  Shield,
  Sun,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { apiJson } from '../auth/apiClient';
import type { ProjectCallRecord, ReviewBatchRecord } from '../types/auth';
import type { CallAnalysisRecord, FlagStatus, SubagentKey } from '../types/qa';
import { computeBatchSummary, generateDeterministicWaveform } from '../utils/qaEngine';
import { AcousticPipeline3D } from './AcousticPipeline3D';
import { AdminIdentityView } from './AdminIdentityView';
import { AuditLogView } from './AuditLogView';
import { BatchUploadModal } from './BatchUploadModal';
import { CallsBoardView } from './CallsBoardView';
import { ConnectorsView } from './ConnectorsView';
import { PerformanceSummaryView } from './PerformanceSummaryView';
import { PriorityFlagsView } from './PriorityFlagsView';
import { SpecsGoldenSetsView } from './SpecsGoldenSetsView';

export type ShellSection =
  | 'overview'
  | 'calls'
  | 'reviews'
  | 'specs'
  | 'analytics'
  | 'connectors'
  | 'audit'
  | 'admin';

function toLegacyCallRecord(c: ProjectCallRecord): CallAnalysisRecord {
  const subs = (c.payload?.subagents || {}) as Record<string, any>;
  return {
    id: c.id,
    batchId: c.batch_id,
    fileName: c.file_name,
    analyzedAt: c.analyzed_at,
    durationSec: c.duration_sec,
    channel: (c.channel as CallAnalysisRecord['channel']) || 'Inbound Voice',
    csaName: c.csa_name,
    csaId: c.csa_id,
    customerName: c.customer_name,
    customerTier: (c.customer_tier as CallAnalysisRecord['customerTier']) || 'Standard',
    audioSummary: c.payload?.audioSummary || c.verdict,
    transcript: (c.payload?.transcript || []).map((t) => ({
      timestamp: t.timestamp,
      speaker: t.speaker === 'CSA' ? 'CSA' : 'Customer',
      text: t.text,
      emotion: (t.emotion as CallAnalysisRecord['transcript'][number]['emotion']) || 'neutral',
    })),
    subagents: {
      abuse: subs.abuse || {
        severity: c.abuse_flag ? 'moderate' : 'none',
        score: c.abuse_score,
        detectedBy: c.abuse_flag ? 'Customer' : 'None',
        categories: [],
        evidenceQuotes: [],
        complianceBreach: c.abuse_flag,
        summary: c.verdict,
      },
      sentiment: subs.sentiment || {
        overallPolarity: c.customer_end_score >= 0 ? 'positive' : 'negative',
        customerStartScore: c.customer_start_score,
        customerEndScore: c.customer_end_score,
        csaComposureScore: c.csa_score,
        trajectory: [
          { phase: 'Opening', customerScore: c.customer_start_score, csaScore: 80 },
          { phase: 'Closing', customerScore: c.customer_end_score, csaScore: c.csa_score },
        ],
        keyTriggers: [],
        summary: '',
      },
      product: subs.product || {
        productArea: 'General Servicing',
        accuracyScore: c.csa_score,
        knowledgeGaps: [],
        productIssuesRaised: [],
        verifiedFacts: [],
        recommendedKbArticles: [],
        summary: '',
      },
      customerSupporter: subs.customerSupporter || {
        resolutionStatus: c.flag_status === 'resolved' ? 'resolved' : 'escalated',
        churnRisk: c.priority === 'critical' ? 'critical' : 'low',
        unmetNeeds: [],
        recommendedFollowUp: '',
        outreachDraft: '',
        summary: '',
      },
      csaSupporter: subs.csaSupporter || {
        empathyScore: c.csa_score,
        sopAdherenceScore: c.csa_score,
        deEscalationRating: c.csa_score,
        strengths: [],
        missedOpportunities: [],
        coachingDrills: [],
        summary: '',
      },
    },
    csaReview: {
      overallScore: c.csa_score,
      grade: c.csa_score >= 90 ? 'A' : c.csa_score >= 80 ? 'B' : c.csa_score >= 70 ? 'C' : 'D',
      verdict: c.verdict,
      commendations: [],
      actionItems: [],
      compliancePassed: !c.abuse_flag,
    },
    userReview: {
      satisfactionIndex: c.satisfaction_index,
      accountHealth: c.priority === 'critical' ? 'critical' : 'healthy',
      experienceSummary: c.verdict,
      keyFrictionPoints: [],
      nextBestAction: '',
    },
    priority: c.priority,
    priorityReasons: c.abuse_flag ? ['Abuse / Hostility Trigger'] : [],
    flagStatus: c.flag_status,
    assignedReviewer: c.assigned_reviewer_name || 'Unassigned',
    waveform: c.payload?.waveform || generateDeterministicWaveform(c.id, 0.5),
    source: 'seeded',
  };
}

export const WorkspaceShell: React.FC<{
  isDark: boolean;
  onToggleTheme: () => void;
  onBackToLanding: () => void;
}> = ({ isDark, onToggleTheme, onBackToLanding }) => {
  const { user, activeProject, setActiveProjectId, can, logout, refreshProfile } = useAuth();
  const [section, setSection] = useState<ShellSection>('calls');
  const [railExpanded, setRailExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);

  const [calls, setCalls] = useState<ProjectCallRecord[]>([]);
  const [reviewBatches, setReviewBatches] = useState<ReviewBatchRecord[]>([]);
  const [loadingCalls, setLoadingCalls] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [activeSubagent, setActiveSubagent] = useState<SubagentKey>('abuse');

  // MFA Modal state
  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaUri, setMfaUri] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaMsg, setMfaMsg] = useState<string | null>(null);

  const projectId = activeProject?.project_id || '';

  const loadProjectData = useCallback(async () => {
    if (!projectId) return;
    setLoadingCalls(true);
    try {
      const [callsRes, batchesRes] = await Promise.all([
        apiJson<{ calls: ProjectCallRecord[] }>(`/api/projects/${projectId}/calls`),
        apiJson<{ batches: ReviewBatchRecord[] }>(`/api/projects/${projectId}/review-batches`),
      ]);
      setCalls(callsRes.calls);
      setReviewBatches(batchesRes.batches);
    } catch {
      setCalls([]);
      setReviewBatches([]);
    } finally {
      setLoadingCalls(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProjectData();
  }, [loadProjectData]);

  const legacyCalls = useMemo(() => calls.map(toLegacyCallRecord), [calls]);
  const summary = useMemo(() => computeBatchSummary(legacyCalls), [legacyCalls]);

  const navItems = useMemo(() => {
    const items: Array<{ id: ShellSection; label: string; icon: React.ReactNode; visible: boolean }> = [
      { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" />, visible: true },
      { id: 'calls', label: 'Calls', icon: <PhoneCall className="w-4 h-4" />, visible: can('calls:read', projectId) || Boolean(projectId) },
      {
        id: 'reviews',
        label: 'Reviews',
        icon: <ClipboardCheck className="w-4 h-4" />,
        visible: can('reviews:submit', projectId) || can('reviews:assign', projectId) || can('reviews:history', projectId),
      },
      { id: 'specs', label: 'Specs & Golden Sets', icon: <BookCheck className="w-4 h-4" />, visible: can('specs:read', projectId) },
      { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" />, visible: can('analytics:read', projectId) },
      {
        id: 'connectors',
        label: 'Connectors',
        icon: <Plug className="w-4 h-4" />,
        visible: can('connectors:read', projectId) || can('connectors:manage', projectId),
      },
      { id: 'audit', label: 'Audit Logs', icon: <FileSearch className="w-4 h-4" />, visible: can('audit:read') },
      { id: 'admin', label: 'Admin', icon: <Settings className="w-4 h-4" />, visible: can('users:read') },
    ];
    return items.filter((item) => item.visible);
  }, [can, projectId]);

  const activeNavLabel =
    navItems.find((i) => i.id === section)?.label || 'Calls';

  const handleCallAnalyzed = async (record: CallAnalysisRecord) => {
    if (!projectId) return;
    try {
      await apiJson(`/api/projects/${projectId}/calls`, {
        method: 'POST',
        body: JSON.stringify({
          id: record.id,
          batch_id: record.batchId,
          file_name: record.fileName,
          analyzed_at: record.analyzedAt,
          duration_sec: record.durationSec,
          channel: record.channel,
          csa_name: record.csaName,
          csa_id: record.csaId,
          customer_name: record.customerName,
          customer_tier: record.customerTier,
          workflow_stage: record.priority === 'critical' || record.priority === 'high' ? 'Needs review' : 'Auto-cleared',
          priority: record.priority,
          flag_status: record.flagStatus,
          customer_start_score: record.subagents.sentiment.customerStartScore,
          customer_end_score: record.subagents.sentiment.customerEndScore,
          abuse_flag: record.subagents.abuse.score >= 40 || record.subagents.abuse.complianceBreach,
          abuse_score: record.subagents.abuse.score,
          csa_score: record.csaReview.overallScore,
          satisfaction_index: record.userReview.satisfactionIndex,
          verdict: record.csaReview.verdict,
          payload: {
            audioSummary: record.audioSummary,
            transcript: record.transcript,
            waveform: record.waveform,
            subagents: record.subagents,
          },
        }),
      });
      await loadProjectData();
      setSection('calls');
    } catch {
      // handled gracefully
    }
  };

  const handleFlagUpdate = async (callId: string, status: FlagStatus) => {
    if (!projectId) return;
    try {
      await apiJson(`/api/projects/${projectId}/calls/${callId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({
          workflow_stage: status === 'resolved' ? 'Done' : status === 'reviewing' ? 'In review' : 'Needs review',
          flag_status: status,
        }),
      });
      await loadProjectData();
    } catch {
      // ignore if permission denied
    }
  };

  const handleAssignReviewer = async (callId: string, reviewer: string) => {
    if (!projectId) return;
    try {
      await apiJson(`/api/projects/${projectId}/calls/${callId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({
          workflow_stage: 'In review',
          assigned_reviewer_name: reviewer,
        }),
      });
      await loadProjectData();
    } catch {
      // ignore
    }
  };

  const openMfaSetup = async () => {
    setMfaMsg(null);
    setMfaCode('');
    setMfaModalOpen(true);
    try {
      const res = await apiJson<{ secret: string; provisioning_uri: string }>('/api/auth/mfa/setup', {
        method: 'POST',
      });
      setMfaSecret(res.secret);
      setMfaUri(res.provisioning_uri);
    } catch (err) {
      setMfaMsg(err instanceof Error ? err.message : 'Unable to start MFA setup.');
    }
  };

  const verifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaMsg(null);
    try {
      await apiJson('/api/auth/mfa/verify', {
        method: 'POST',
        body: JSON.stringify({ code: mfaCode }),
      });
      await refreshProfile();
      setMfaMsg('TOTP MFA enabled for your account.');
    } catch (err) {
      setMfaMsg(err instanceof Error ? err.message : 'Invalid TOTP code.');
    }
  };

  if (!user) return null;

  return (
    <div className="min-h-screen flex bg-[#F4F7F4] text-[#11191A] dark:bg-[#0B140E] dark:text-[#F3F2EC]">
      {/* Left Azure DevOps-style Icon Rail */}
      <aside
        className={`${
          railExpanded ? 'w-52' : 'w-14'
        } shrink-0 border-r border-[#17311E]/12 dark:border-white/10 bg-[#E9EFEA]/70 dark:bg-[#101316] flex flex-col justify-between transition-all duration-150`}
      >
        <div className="py-3 space-y-1">
          <button
            type="button"
            onClick={() => setRailExpanded((v) => !v)}
            title="Toggle sidebar"
            className="w-full px-3.5 py-2 flex items-center gap-3 text-xs font-bold text-[#17311E] dark:text-[#D1F470]"
          >
            <Shield className="w-5 h-5 shrink-0" />
            {railExpanded && <span className="truncate font-display text-sm">KoralQA</span>}
          </button>

          <div className="pt-2 space-y-0.5 px-1.5">
            {navItems
              .filter((item) => item.id !== 'admin')
              .map((item) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    title={item.label}
                    className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#1E2429] text-[#17311E] dark:text-[#D1F470] shadow-xs'
                        : 'text-[#54676A] dark:text-[#9CAEB1] hover:bg-white/60 dark:hover:bg-white/6'
                    }`}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    {railExpanded && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
          </div>
        </div>

        <div className="py-3 px-1.5 space-y-1 border-t border-[#17311E]/10 dark:border-white/10">
          {can('users:read') && (
            <button
              type="button"
              onClick={() => setSection('admin')}
              title="Organization Admin"
              className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                section === 'admin'
                  ? 'bg-white dark:bg-[#1E2429] text-[#17311E] dark:text-[#D1F470]'
                  : 'text-[#54676A] dark:text-[#9CAEB1] hover:bg-white/60 dark:hover:bg-white/6'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              {railExpanded && <span className="truncate">Admin</span>}
            </button>
          )}
          <button
            type="button"
            onClick={onBackToLanding}
            title="Public Landing Page"
            className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium text-[#54676A] dark:text-[#9CAEB1] hover:bg-white/60 dark:hover:bg-white/6"
          >
            <Home className="w-4 h-4 shrink-0" />
            {railExpanded && <span className="truncate">Landing Page</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Breadcrumb + Search + User Menu */}
        <header className="h-13 px-5 border-b border-[#17311E]/10 dark:border-white/10 bg-white/80 dark:bg-[#101E15]/90 backdrop-blur-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#54676A] dark:text-[#9CAEB1] min-w-0">
            <span className="font-semibold text-[#11191A] dark:text-[#F3F2EC] truncate">
              {user.org_name}
            </span>
            <span>/</span>
            <span className="truncate">{activeProject?.project_name || 'Organization'}</span>
            <span>/</span>
            <span className="font-semibold text-[#17311E] dark:text-[#D1F470] truncate">
              {activeNavLabel}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden sm:block">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#54676A]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search calls, CSA, ID..."
                className="w-56 pl-8 pr-3 py-1.5 rounded-md text-xs bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/12 dark:border-white/12 focus:outline-none focus:border-[#17311E] dark:focus:border-[#D1F470]"
              />
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="p-1.5 rounded-md border border-[#17311E]/12 dark:border-white/12 text-[#54676A] dark:text-[#9CAEB1]"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((o) => !o)}
                className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#17311E]/10 dark:bg-white/10 text-xs font-semibold"
              >
                <span className="w-5 h-5 rounded-full bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E] flex items-center justify-center text-[10px]">
                  {user.full_name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <span className="hidden md:inline max-w-[120px] truncate">{user.full_name}</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl border border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#181C20] shadow-xl p-3 z-50 space-y-2.5 text-xs">
                  <div className="pb-2 border-b border-[#17311E]/10 dark:border-white/10">
                    <div className="font-semibold">{user.full_name}</div>
                    <div className="font-mono text-[11px] text-[#54676A] dark:text-[#8E9EA1]">
                      {user.email}
                    </div>
                    {activeProject && (
                      <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#17311E]/10 dark:bg-[#D1F470]/15 text-[#17311E] dark:text-[#D1F470] text-[10px] font-semibold">
                        {activeProject.project_name}: {activeProject.role_name}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      openMfaSetup();
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#F4F7F4] dark:hover:bg-white/6"
                  >
                    {user.mfa_enabled ? 'TOTP MFA Enabled (Reconfigure)' : 'Enable TOTP MFA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onBackToLanding();
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#F4F7F4] dark:hover:bg-white/6"
                  >
                    View Public Landing Page
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setUserMenuOpen(false);
                      await logout();
                    }}
                    className="w-full flex items-center gap-2 text-left px-2.5 py-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-500/10"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Project Switcher Sub-Header */}
        <div className="px-6 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => setProjectMenuOpen((v) => !v)}
              className="inline-flex items-center gap-2 text-base font-display font-bold hover:text-[#17311E] dark:hover:text-[#D1F470]"
            >
              <span>{activeProject?.project_name || 'No Project Assigned'}</span>
              <ChevronDown className="w-4 h-4" />
            </button>
            {activeProject && (
              <span className="ml-3 text-[11px] font-mono px-2 py-0.5 rounded bg-[#17311E]/8 dark:bg-white/8 text-[#54676A] dark:text-[#9CAEB1]">
                Role: {activeProject.role_name}
              </span>
            )}

            {projectMenuOpen && user.projects.length > 0 && (
              <div className="absolute left-0 mt-1.5 w-64 rounded-xl border border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#181C20] shadow-lg p-2 z-40 space-y-1">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#54676A] dark:text-[#8E9EA1]">
                  Switch Project Scope
                </div>
                {user.projects.map((p) => (
                  <button
                    key={p.project_id}
                    type="button"
                    onClick={() => {
                      setActiveProjectId(p.project_id);
                      setProjectMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between ${
                      p.project_id === projectId
                        ? 'bg-[#17311E]/10 dark:bg-[#D1F470]/15 font-semibold'
                        : 'hover:bg-[#F4F7F4] dark:hover:bg-white/6'
                    }`}
                  >
                    <span>{p.project_name}</span>
                    <span className="text-[10px] font-mono text-[#54676A] dark:text-[#8E9EA1]">
                      {p.role_name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Workspace Section Body */}
        <main className="flex-1 px-6 py-4">
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] px-4 py-3.5">
                  <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Project Calls</div>
                  <div className="mt-1 font-mono text-2xl font-bold">{calls.length}</div>
                </div>
                <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] px-4 py-3.5">
                  <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Needs Review</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                    {calls.filter((c) => c.workflow_stage === 'Needs review').length}
                  </div>
                </div>
                <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] px-4 py-3.5">
                  <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Avg CSA Score</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#17311E] dark:text-[#D1F470]">
                    {summary.avgCsaScore}/100
                  </div>
                </div>
                <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] px-4 py-3.5">
                  <div className="text-xs text-[#54676A] dark:text-[#8E9EA1]">Abuse Flags</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-red-600 dark:text-red-400">
                    {calls.filter((c) => c.abuse_flag).length}
                  </div>
                </div>
              </div>

              {legacyCalls.length > 0 ? (
                <AcousticPipeline3D
                  selectedCall={legacyCalls[0]}
                  activeSubagent={activeSubagent}
                  onSelectSubagent={setActiveSubagent}
                  isAnalyzing={isAnalyzing}
                  isDark={isDark}
                />
              ) : (
                <div className="rounded-xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-10 text-center text-xs text-[#54676A]">
                  No calls in {activeProject?.project_name || 'this project'} yet. Switch to the Calls tab to upload your first batch.
                </div>
              )}
            </div>
          )}

          {section === 'calls' && activeProject && (
            <CallsBoardView
              projectId={projectId}
              projectName={activeProject.project_name}
              calls={calls}
              reviewBatches={reviewBatches}
              searchQuery={searchQuery}
              loading={loadingCalls}
              onRefresh={loadProjectData}
              onOpenNewJobModal={() => setUploadModalOpen(true)}
              onSwitchToAnalytics={() => setSection('analytics')}
            />
          )}

          {section === 'reviews' && (
            <PriorityFlagsView
              calls={legacyCalls}
              onUpdateFlagStatus={handleFlagUpdate}
              onAssignReviewer={handleAssignReviewer}
              onInspectCall={() => setSection('calls')}
            />
          )}

          {section === 'specs' && activeProject && (
            <SpecsGoldenSetsView
              projectId={projectId}
              projectName={activeProject.project_name}
            />
          )}

          {section === 'analytics' && (
            <PerformanceSummaryView calls={legacyCalls} summary={summary} />
          )}

          {section === 'connectors' && activeProject && (
            <ConnectorsView
              projectId={projectId}
              projectName={activeProject.project_name}
            />
          )}

          {section === 'audit' && <AuditLogView projectId={projectId} />}

          {section === 'admin' && <AdminIdentityView />}
        </main>
      </div>

      {/* Bulk Upload Modal (Saves to active project via /api/projects/{id}/calls) */}
      <BatchUploadModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onCallAnalyzed={handleCallAnalyzed}
        onAnalyzingStateChange={setIsAnalyzing}
      />

      {/* TOTP MFA Setup Modal */}
      {mfaModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={verifyMfa}
            className="max-w-sm w-full rounded-2xl border border-[#17311E]/15 dark:border-white/15 bg-white dark:bg-[#101E15] p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold">Configure TOTP MFA</h3>
            <p className="text-xs text-[#54676A] dark:text-[#9CAEB1]">
              Add this secret key to Google Authenticator, 1Password, or Microsoft Authenticator, then enter the 6-digit code.
            </p>
            {mfaSecret && (
              <div className="p-3 rounded-lg bg-[#F4F7F4] dark:bg-[#0B140E] font-mono text-xs break-all select-all">
                <div>Secret: {mfaSecret}</div>
                <div className="mt-1 text-[10px] text-[#54676A] truncate" title={mfaUri}>
                  URI: {mfaUri}
                </div>
              </div>
            )}
            <input
              type="text"
              required
              inputMode="numeric"
              maxLength={8}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder="Enter 6-digit TOTP code"
              className="w-full px-3 py-2 rounded-lg text-sm font-mono bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
            />
            {mfaMsg && <div className="text-xs font-medium text-[#17311E] dark:text-[#D1F470]">{mfaMsg}</div>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMfaModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs border border-[#17311E]/15 dark:border-white/15"
              >
                Close
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
              >
                Verify & Enable
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
