import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  Bot,
  CheckCircle2,
  Lock,
  LogIn,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import heroQaSpecialist from '../assets/hero-qa-specialist.jpg';
import type { CallAnalysisRecord, FlagStatus, SubagentKey } from '../types/qa';
import { SEED_CALLS } from '../data/seedCalls';
import { computeBatchSummary } from '../utils/qaEngine';
import { useAuth } from '../auth/AuthContext';
import { AcousticPipeline3D } from './AcousticPipeline3D';
import { BulkAnalyzerWorkspace } from './BulkAnalyzerWorkspace';
import { PriorityFlagsView } from './PriorityFlagsView';
import { PerformanceSummaryView } from './PerformanceSummaryView';
import { NeotodPipelineExplainer } from './NeotodPipelineExplainer';
import { BatchUploadModal } from './BatchUploadModal';

type WorkspaceSection = 'analyzer' | 'flags' | 'summaries';

interface LandingPageProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onGoToSignIn: (prefillEmail?: string) => void;
  onGoToWorkspace: () => void;
}

const HERO_DIALOGUE_SCENARIOS = [
  {
    initials: 'VN',
    speaker: 'Vikram · Cards Enterprise',
    customerText: "My corporate card was double-billed ₹1,42,000 overnight and our Flex amendment wasn't checked.",
    qaScore: 'QA 72/100',
    agentText: 'Detected SOP-402 disconnect risk & billing gap. Routed CALL-8491 to Priority Review Batch 1.',
    checks: [
      'Masked PII card & account numbers',
      'Emitted CSA coaching & customer health reviews',
    ],
  },
  {
    initials: 'AS',
    speaker: 'Ananya · Retail Cards India',
    customerText: 'I requested a travel block update before my flight, yet my card still declined at the terminal.',
    qaScore: 'QA 94/100',
    agentText: 'Verified instant Reg-E hold and travel whitelist sync. Auto-cleared with zero compliance drift.',
    checks: [
      'Confirmed KYC & zero-liability disclosure',
      'Synced coaching summary to Cards Support queue',
    ],
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  isDark,
  onToggleTheme,
  onGoToSignIn,
  onGoToWorkspace,
}) => {
  const { user } = useAuth();
  const [calls, setCalls] = useState<CallAnalysisRecord[]>(SEED_CALLS);
  const [selectedCallId, setSelectedCallId] = useState<string>(SEED_CALLS[0].id);
  const [activeSubagent, setActiveSubagent] = useState<SubagentKey>('abuse');
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('analyzer');
  const [uploadModalOpen, setUploadModalOpen] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [heroEmail, setHeroEmail] = useState<string>('');
  const [scenarioIndex, setScenarioIndex] = useState<number>(0);
  const [typedCustLen, setTypedCustLen] = useState<number>(0);
  const [typedAgentLen, setTypedAgentLen] = useState<number>(0);
  const [checksVisible, setChecksVisible] = useState<number>(0);

  const activeScenario = HERO_DIALOGUE_SCENARIOS[scenarioIndex];

  useEffect(() => {
    setTypedCustLen(0);
    setTypedAgentLen(0);
    setChecksVisible(0);

    const custLen = activeScenario.customerText.length;
    const agentLen = activeScenario.agentText.length;
    let c = 0;
    let a = 0;
    let pauseTicks = 0;

    const timer = window.setInterval(() => {
      if (c < custLen) {
        c += 2;
        setTypedCustLen(Math.min(c, custLen));
        return;
      }
      if (a < agentLen) {
        a += 2;
        setTypedAgentLen(Math.min(a, agentLen));
        return;
      }
      pauseTicks += 1;
      if (pauseTicks === 6) setChecksVisible(1);
      if (pauseTicks === 14) setChecksVisible(2);
      if (pauseTicks >= 110) {
        setScenarioIndex((prev) => (prev + 1) % HERO_DIALOGUE_SCENARIOS.length);
      }
    }, 32);

    return () => window.clearInterval(timer);
  }, [scenarioIndex, activeScenario]);

  const summary = useMemo(() => computeBatchSummary(calls), [calls]);
  const selectedCall = useMemo(
    () => calls.find((c) => c.id === selectedCallId) ?? calls[0],
    [calls, selectedCallId]
  );

  const handleCallAnalyzed = (newRecord: CallAnalysisRecord) => {
    setCalls((prev) => [newRecord, ...prev]);
    setSelectedCallId(newRecord.id);
    setActiveSection('analyzer');
    if (newRecord.subagents.abuse.score >= 45 || newRecord.subagents.abuse.complianceBreach) {
      setActiveSubagent('abuse');
    } else {
      setActiveSubagent('sentiment');
    }
  };

  const handleUpdateFlagStatus = (callId: string, status: FlagStatus) => {
    setCalls((prev) =>
      prev.map((call) => (call.id === callId ? { ...call, flagStatus: status } : call))
    );
  };

  const handleAssignReviewer = (callId: string, reviewer: string) => {
    setCalls((prev) =>
      prev.map((call) => (call.id === callId ? { ...call, assignedReviewer: reviewer } : call))
    );
  };

  const scrollToSection = (sectionId: string, tab?: WorkspaceSection) => {
    if (tab) setActiveSection(tab);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (user) {
      onGoToWorkspace();
    } else {
      onGoToSignIn(heroEmail.trim() || undefined);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#11191A] dark:bg-[#0B0C0E] dark:text-[#F3F2EC] transition-colors">
      {/* ZENDESK-INSPIRED CLEAN HEADER */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0B0C0E]/95 backdrop-blur-md border-b border-[#11191A]/8 dark:border-white/10">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('overview');
            }}
            className="font-display text-xl font-bold tracking-tight text-[#11191A] dark:text-[#F3F2EC] whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span>KoralQA</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#11191A]/80 dark:text-[#CBD5D7]"
          >
            <a
              href="#overview"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('overview');
              }}
              className="hover:text-[#03363D] dark:hover:text-[#D1F470] transition-colors whitespace-nowrap shrink-0"
            >
              Platform
            </a>
            <a
              href="#workspace"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('workspace', 'analyzer');
              }}
              className="hover:text-[#03363D] dark:hover:text-[#D1F470] transition-colors whitespace-nowrap shrink-0"
            >
              Live Demo
            </a>
            <a
              href="#workspace"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('workspace', 'flags');
              }}
              className="hover:text-[#03363D] dark:hover:text-[#D1F470] transition-colors whitespace-nowrap shrink-0"
            >
              Priority Flags
            </a>
            <a
              href="#explainer"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('explainer');
              }}
              className="hover:text-[#03363D] dark:hover:text-[#D1F470] transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#orchestrator-3d"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('orchestrator-3d');
              }}
              className="hover:text-[#03363D] dark:hover:text-[#D1F470] transition-colors whitespace-nowrap shrink-0"
            >
              3D Stage
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-[#11191A]/12 dark:border-white/15 text-[#425254] dark:text-[#CBD5D7] hover:text-[#11191A] dark:hover:text-[#D1F470] transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={onGoToWorkspace}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 bg-[#D1F470] text-[#11191A] hover:brightness-95 transition-all"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Open Workspace ({user.full_name.split(' ')[0]})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onGoToSignIn()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 bg-[#D1F470] text-[#11191A] hover:brightness-95 transition-all"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => scrollToSection('workspace', 'analyzer')}
              className="hidden sm:inline-flex items-center px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border border-[#11191A]/20 dark:border-white/20 text-[#11191A] dark:text-[#F3F2EC] hover:border-[#11191A] dark:hover:border-[#D1F470] transition-colors"
            >
              View demo
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-14">
        {/* ZENDESK-STYLE FULL-BLEED ROUNDED HERO BANNER WITH HALF-IN/HALF-OUT FLOATING CARDS */}
        <section id="overview" className="space-y-10 scroll-mt-20">
          <div className="relative lg:mb-20">
            <div className="relative rounded-3xl overflow-hidden min-h-[540px] lg:min-h-[580px] flex flex-col justify-center bg-[#23190B] shadow-sm">
              <img
                src={heroQaSpecialist}
                alt="Indian support quality analyst wearing headphones reviewing call analytics"
                className="absolute inset-0 w-full h-full object-cover object-right"
              />
              {/* Warm bronze-to-clear gradient scrim ensuring crisp white font readability on the left */}
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(28, 20, 9, 0.94) 0%, rgba(44, 31, 13, 0.82) 44%, rgba(44, 31, 13, 0.18) 72%, rgba(44, 31, 13, 0.04) 100%)',
                }}
              />

              <div className="relative z-10 w-full px-7 sm:px-14 py-12 lg:py-16">
                {/* Left Hero Copy (Always crisp white font colors over dark warm backdrop) */}
                <div className="max-w-xl space-y-5 text-white">
                  <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-white/90">
                    AI-POWERED VOICE QUALITY PLATFORM
                  </div>

                  <h1 className="font-display text-[clamp(2.5rem,4.6vw,4.1rem)] leading-[1.03] font-semibold tracking-tight text-white max-w-[13ch]">
                    Audit for better outcomes
                  </h1>

                  <p className="text-base sm:text-[17px] leading-relaxed text-white/90 max-w-[46ch]">
                    Go beyond random call sampling to protect compliance and elevate agent coaching with five specialist AI subagents. Built for regulated QA teams.
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-white/95 pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#D1F470]" />
                      Admin-provisioned RBAC
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#D1F470]" />
                      PII redacted by default
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#D1F470]" />
                      Append-only audit trail
                    </span>
                  </div>

                  {/* Inline white input + lime CTA bar mirroring Zendesk screenshot */}
                  <form
                    onSubmit={handleHeroSubmit}
                    className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-lg"
                  >
                    {!user && (
                      <input
                        type="email"
                        value={heroEmail}
                        onChange={(e) => setHeroEmail(e.target.value)}
                        placeholder="name@company.com"
                        aria-label="Work email"
                        className="flex-1 px-4 py-3 rounded-xl text-sm bg-white text-[#11191A] placeholder:text-[#5C6B6E] focus:outline-none focus:ring-2 focus:ring-[#D1F470]"
                      />
                    )}
                    <button
                      type="submit"
                      className="px-6 py-3 rounded-xl text-sm font-semibold whitespace-nowrap bg-[#D1F470] text-[#11191A] hover:brightness-95 transition-all cursor-pointer"
                    >
                      {user ? 'Enter QA Workspace' : 'Sign In to Workspace'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadModalOpen(true)}
                      className="px-4 py-3 rounded-xl text-xs font-semibold whitespace-nowrap bg-white/14 text-white border border-white/25 hover:bg-white/22 transition-colors cursor-pointer"
                    >
                      Try Sandbox Batch
                    </button>
                  </form>

                  <div className="pt-1 flex items-center gap-4 text-xs text-white/80">
                    <span>Active Sandbox: BATCH-2026-11-25A · {summary.totalCalls} calls</span>
                    <button
                      type="button"
                      onClick={() => scrollToSection('orchestrator-3d')}
                      className="inline-flex items-center gap-1 font-semibold text-[#D1F470] hover:underline"
                    >
                      <span>3D Topology</span>
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Half-In / Half-Out Live-Typing Dialogue Cards straddling the bottom-right edge */}
            <div className="mt-4 lg:mt-0 lg:absolute lg:-bottom-12 lg:right-8 z-30 flex flex-col sm:flex-row items-stretch sm:items-end justify-end gap-3 pointer-events-none">
              <div className="w-full sm:w-[250px] rounded-2xl bg-white/98 text-[#11191A] p-3.5 shadow-xl ring-1 ring-black/8 dark:ring-white/15 pointer-events-auto">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#11191A]">
                  <span className="w-5 h-5 rounded-full bg-[#03363D] text-white flex items-center justify-center text-[10px]">
                    {activeScenario.initials}
                  </span>
                  <span>{activeScenario.speaker}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#374547] min-h-[44px]">
                  {activeScenario.customerText.slice(0, typedCustLen)}
                  {typedCustLen < activeScenario.customerText.length && (
                    <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-[#03363D] animate-pulse" />
                  )}
                </p>
              </div>

              <div
                className={`w-full sm:w-[295px] rounded-2xl bg-white text-[#11191A] p-3.5 shadow-2xl ring-1 ring-black/10 dark:ring-white/15 space-y-2 pointer-events-auto transition-opacity duration-300 ${
                  typedCustLen >= activeScenario.customerText.length ? 'opacity-100' : 'opacity-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#11191A]">
                    <Sparkles className="w-3.5 h-3.5 text-[#03363D]" />
                    KoralQA Subagents
                  </span>
                  <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-[#D1F470] text-[#11191A]">
                    {activeScenario.qaScore}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#374547] min-h-[40px]">
                  {activeScenario.agentText.slice(0, typedAgentLen)}
                  {typedCustLen >= activeScenario.customerText.length &&
                    typedAgentLen < activeScenario.agentText.length && (
                      <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-[#03363D] animate-pulse" />
                    )}
                </p>
                <div className="space-y-1 pt-0.5 text-[11px] font-medium text-[#1F2D2F]">
                  {activeScenario.checks.map((chk, idx) => (
                    <div
                      key={chk}
                      className={`flex items-center gap-2 transition-all duration-300 ${
                        checksVisible > idx ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                      <span>{chk}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Zendesk-Inspired Deep Forest Split Feature Banner */}
          <div className="rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 border border-[#17311E]/15 dark:border-white/10 shadow-sm">
            {/* Left Editorial Spotlight */}
            <div className="lg:col-span-5 bg-gradient-to-br from-[#23472C] via-[#1C3A24] to-[#132919] text-white p-8 sm:p-12 flex flex-col justify-between gap-8">
              <div className="space-y-4">
                <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D1F470]">
                  KoralQA Platform
                </div>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.08] text-white">
                  Five specialist agents,{' '}
                  <span className="font-normal text-white/80">one audit record</span>
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-white/80 max-w-[38ch]">
                  Every support recording is analyzed in parallel across compliance, sentiment, product accuracy, customer risk, and agent coaching—inside your own RBAC-controlled workspace.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => (user ? onGoToWorkspace() : onGoToSignIn())}
                  className="px-6 py-3 rounded-xl text-sm font-semibold bg-[#D1F470] text-[#11191A] hover:brightness-95 transition-all cursor-pointer"
                >
                  {user ? 'Open Workspace' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('workspace', 'analyzer')}
                  className="px-5 py-3 rounded-xl text-sm font-semibold border border-white/25 text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Explore sandbox
                </button>
              </div>
            </div>

            {/* Right Deep Forest Capabilities List */}
            <div className="lg:col-span-7 bg-[#17311E] text-white p-8 sm:p-12 space-y-8">
              <div className="flex flex-col sm:flex-row items-start gap-5">
                <div className="w-24 h-20 rounded-2xl bg-[#254A2E] border border-white/10 shrink-0 flex items-center justify-center">
                  <Bot className="w-8 h-8 text-[#D1F470]" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-display text-lg font-semibold text-white">
                    Self-auditing AI subagents, for every voice channel
                  </h3>
                  <p className="text-sm leading-relaxed text-white/78">
                    Five specialist subagents evaluate abuse, sentiment trajectory, product accuracy, churn signals, and SOP adherence simultaneously—emitting independent CSA and Customer reviews.
                  </p>
                  <button
                    type="button"
                    onClick={() => scrollToSection('workspace', 'analyzer')}
                    className="text-xs font-semibold text-white underline underline-offset-4 hover:text-[#D1F470] cursor-pointer"
                  >
                    Explore AI subagents
                  </button>
                </div>
              </div>

              <div className="border-t border-white/10 pt-8 flex flex-col sm:flex-row items-start gap-5">
                <div className="w-24 h-20 rounded-2xl bg-[#254A2E] border border-white/10 shrink-0 flex items-center justify-center">
                  <Lock className="w-8 h-8 text-[#D1F470]" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-display text-lg font-semibold text-white">
                    A role-scoped copilot for every QA lead, reviewer &amp; auditor
                  </h3>
                  <p className="text-sm leading-relaxed text-white/78">
                    Enforce server-side permissions across projects, redact PII transcripts by default, gate raw audio playback behind audited <code className="font-mono text-[#D1F470]">audio:play</code>, and log every verdict override.
                  </p>
                  <button
                    type="button"
                    onClick={() => scrollToSection('explainer')}
                    className="text-xs font-semibold text-white underline underline-offset-4 hover:text-[#D1F470] cursor-pointer"
                  >
                    Explore architecture &amp; audit trail
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Unified 4-Column Operational KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#17311E]/10 dark:border-white/10 bg-[#F4F7F4] dark:bg-[#112217] px-6 py-5">
              <div className="text-xs font-medium text-[#3B4F41] dark:text-[#9DB5A3]">
                Analyzed Recordings
              </div>
              <div className="mt-1.5 font-display text-3xl font-bold tabular-nums text-[#11191A] dark:text-white">
                {summary.totalCalls}
              </div>
              <div className="mt-1 text-xs text-[#546B5A] dark:text-[#86A08D]">5 subagents per call</div>
            </div>

            <div className="rounded-2xl border border-[#17311E]/10 dark:border-white/10 bg-[#F4F7F4] dark:bg-[#112217] px-6 py-5">
              <div className="text-xs font-medium text-[#3B4F41] dark:text-[#9DB5A3]">
                Open Priority Flags
              </div>
              <div className="mt-1.5 font-display text-3xl font-bold tabular-nums text-[#C81E1E] dark:text-[#F87171]">
                {summary.openFlagsCount}
              </div>
              <div className="mt-1 text-xs text-[#546B5A] dark:text-[#86A08D]">
                {summary.criticalCount} critical escalations
              </div>
            </div>

            <div className="rounded-2xl border border-[#17311E]/10 dark:border-white/10 bg-[#F4F7F4] dark:bg-[#112217] px-6 py-5">
              <div className="text-xs font-medium text-[#3B4F41] dark:text-[#9DB5A3]">
                Average CSA QA Score
              </div>
              <div className="mt-1.5 font-display text-3xl font-bold tabular-nums text-[#17311E] dark:text-[#D1F470]">
                {summary.avgCsaScore}/100
              </div>
              <div className="mt-1 text-xs text-[#546B5A] dark:text-[#86A08D]">
                Product accuracy {summary.avgProductAccuracy}%
              </div>
            </div>

            <div className="rounded-2xl border border-[#17311E]/10 dark:border-white/10 bg-[#F4F7F4] dark:bg-[#112217] px-6 py-5">
              <div className="text-xs font-medium text-[#3B4F41] dark:text-[#9DB5A3]">
                Customer Satisfaction Index
              </div>
              <div className="mt-1.5 font-display text-3xl font-bold tabular-nums text-[#15803D] dark:text-[#34D399]">
                {summary.avgUserSatisfaction}/100
              </div>
              <div className="mt-1 text-xs text-[#546B5A] dark:text-[#86A08D]">
                {summary.resolutionRate}% first-call resolution
              </div>
            </div>
          </div>
        </section>

        {/* UNIFIED INTERACTIVE SANDBOX SECTION */}
        <section
          id="workspace"
          className="scroll-mt-20 rounded-3xl border border-[#17311E]/10 dark:border-white/10 bg-[#F4F7F4]/80 dark:bg-[#101E15] p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#17311E]/10 dark:border-white/10 pb-5">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#17311E] dark:text-[#D1F470]">
                Interactive Quality Sandbox
              </div>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#11191A] dark:text-white">
                Inspect live call evaluations, priority queues &amp; scorecards
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#0B140E] border border-[#17311E]/10 dark:border-white/10" role="tablist">
              {(
                [
                  { id: 'analyzer', label: `Bulk Call Analyzer (${calls.length})` },
                  { id: 'flags', label: `Priority Flags (${summary.openFlagsCount} Open)` },
                  { id: 'summaries', label: 'Performance Summaries' },
                ] as const
              ).map((tab) => {
                const active = activeSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveSection(tab.id)}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#11191A]'
                        : 'text-[#3B4F41] dark:text-[#9DB5A3] hover:text-[#11191A] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {activeSection === 'analyzer' && (
            <BulkAnalyzerWorkspace
              calls={calls}
              selectedCallId={selectedCall.id}
              onSelectCall={(id) => setSelectedCallId(id)}
              activeSubagent={activeSubagent}
              onSelectSubagent={(key) => setActiveSubagent(key)}
              onUpdateFlagStatus={handleUpdateFlagStatus}
              onOpenUploadModal={() => setUploadModalOpen(true)}
            />
          )}

          {activeSection === 'flags' && (
            <PriorityFlagsView
              calls={calls}
              onUpdateFlagStatus={handleUpdateFlagStatus}
              onAssignReviewer={handleAssignReviewer}
              onInspectCall={(id) => {
                setSelectedCallId(id);
                setActiveSection('analyzer');
              }}
            />
          )}

          {activeSection === 'summaries' && (
            <PerformanceSummaryView calls={calls} summary={summary} />
          )}
        </section>

        <NeotodPipelineExplainer onLaunchAnalyzer={() => setUploadModalOpen(true)} />

        {/* Dedicated Full-Width 3D Acoustic Orchestrator Showcase at the end of the page */}
        <section
          id="orchestrator-3d"
          aria-label="Interactive 3D Acoustic Orchestrator"
          className="scroll-mt-20 rounded-3xl border border-[#17311E]/10 dark:border-white/10 bg-[#F4F7F4] dark:bg-[#101E15] p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#17311E] dark:text-[#D1F470]">
                Interactive 3D Subagent Topology
              </div>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#11191A] dark:text-white">
                Explore the 5-subagent acoustic orchestrator in 3D
              </h2>
              <p className="mt-1.5 text-sm sm:text-base text-[#3B4F41] dark:text-[#9DB5A3]">
                Inspect how the central intake hub fans out audio energy across Abuse, Sentiment, Product, Customer, and CSA Coach pods. Use Exploded View or click any pod to focus.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {calls.slice(0, 4).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCallId(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-colors ${
                    selectedCall.id === c.id
                      ? 'bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#11191A]'
                      : 'bg-white dark:bg-[#0B140E] border border-[#17311E]/12 dark:border-white/12 text-[#3B4F41] dark:text-[#9DB5A3]'
                  }`}
                >
                  {c.id}
                </button>
              ))}
            </div>
          </div>

          <AcousticPipeline3D
            selectedCall={selectedCall}
            activeSubagent={activeSubagent}
            onSelectSubagent={(key) => setActiveSubagent(key)}
            isAnalyzing={isAnalyzing}
            isDark={isDark}
          />
        </section>
      </main>

      <footer className="mt-16 bg-[#17311E] text-white border-t border-white/10 py-10">
        <div className="max-w-[1360px] mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-white/75">
          <div className="font-display font-bold text-base text-white flex items-center gap-2">
            <span>KoralQA</span>
            <span className="px-2 py-0.5 rounded bg-[#D1F470] text-[#11191A] font-mono text-[10px] font-semibold">
              ENTERPRISE
            </span>
          </div>
          <div>
            Agentic Bulk Call Quality Workflow · Role-Scoped RBAC + Append-Only Audit + Web Console
          </div>
          <div>© 2026 KoralQA Quality Systems</div>
        </div>
      </footer>

      <BatchUploadModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onCallAnalyzed={handleCallAnalyzed}
        onAnalyzingStateChange={setIsAnalyzing}
      />
    </div>
  );
};
