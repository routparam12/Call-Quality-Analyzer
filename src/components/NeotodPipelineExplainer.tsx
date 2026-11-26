import React, { useEffect, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';

interface PipelineStep {
  index: string;
  id: string;
  title: string;
  layer: string;
  headline: string;
  description: string;
  metrics: string;
  payloadTitle: string;
  payloadJson: string;
}

const PIPELINE_STEPS: PipelineStep[] = [
  {
    index: '01',
    id: 'ingest',
    title: 'Bulk Audio Ingest',
    layer: 'Rust Worker · backend/rust',
    headline: 'Zero-copy multi-file audio intake and acoustic framing',
    description:
      'Quality teams drop hundreds of call recordings at once. The Rust Axum worker streams raw audio buffers, computes RMS voice-activity windows, trims dead silence, and dispatches normalized chunks with sub-millisecond memory overhead.',
    metrics: 'Axum multipart stream · 30s VAD framing · Parallel batch IDs',
    payloadTitle: 'Rust Ingest Output',
    payloadJson: `{
  "batch_id": "BATCH-2026-11-25A",
  "queued_files": 48,
  "vad_chunks": 312,
  "silence_trimmed_pct": 21.4,
  "dispatch_target": "python-orchestrator:8000"
}`,
  },
  {
    index: '02',
    id: 'transcribe',
    title: 'Diarized Transcription',
    layer: 'Gemini 3.5 Transcribe',
    headline: 'Speaker-separated transcripts with emotional timestamps',
    description:
      'Every chunked call is transcribed verbatim with millisecond-aligned timestamps separating Customer Support Agent (CSA) turns from Customer turns so downstream subagents can attribute every quote accurately.',
    metrics: 'Dual-speaker diarization · Verbatim evidence anchors',
    payloadTitle: 'Diarized Turn Stream',
    payloadJson: `{
  "call_id": "CALL-8491",
  "segments": [
    { "ts": "00:19", "speaker": "Customer", "emotion": "angry" },
    { "ts": "00:44", "speaker": "CSA", "emotion": "frustrated" },
    { "ts": "02:35", "speaker": "CSA", "policy_flag": "SOP-402" }
  ]
}`,
  },
  {
    index: '03',
    id: 'fanout',
    title: '5-Subagent Parallel Fan-Out',
    layer: 'Python Async Orchestrator · backend/python',
    headline: 'Five specialist agents audit the same call simultaneously',
    description:
      'Instead of one vague prompt, the Python orchestrator fans out asynchronously across Abuse Analysis, Sentiment Analysis, Product Specialist, Customer Supporter, and CSA Supporter—each bound to a strict JSON rubric.',
    metrics: 'asyncio.gather · 5 specialized rubrics · Strict JSON schema',
    payloadTitle: 'Concurrent Subagent Matrix',
    payloadJson: `{
  "abuse_agent": {
    "severity": "severe",
    "compliance_breach": true
  },
  "sentiment_agent": {
    "start": -78, "end": -92, "composure": 41
  },
  "product_agent": {
    "area": "Enterprise Billing", "accuracy": 48
  },
  "customer_supporter": { "churn_risk": "critical" },
  "csa_supporter": { "empathy": 38, "sop": 44 }
}`,
  },
  {
    index: '04',
    id: 'dual-review',
    title: 'Separate CSA & User Reviews',
    layer: 'Dual Synthesizer',
    headline: 'Decoupled agent coaching and customer account health',
    description:
      'Agent evaluation and customer experience are never blended into a single blurry score. KoralQA emits an independent CSA Review (grade, compliance check, coaching drills) alongside a dedicated User Review (satisfaction index, friction points, next-best action).',
    metrics: 'Independent CSA rubric · Independent Customer health card',
    payloadTitle: 'Decoupled Dual Output',
    payloadJson: `{
  "csa_review": {
    "score": 46,
    "grade": "F",
    "compliance_passed": false,
    "action": "SOP-402 disconnect refresher"
  },
  "user_review": {
    "satisfaction_index": 14,
    "account_health": "critical",
    "next_action": "$14.2K credit hold + Director call"
  }
}`,
  },
  {
    index: '05',
    id: 'flagging',
    title: 'Priority Escalation Gate',
    layer: 'Deterministic Risk Engine',
    headline: 'High-priority cases surface automatically before churn happens',
    description:
      'A deterministic policy engine evaluates abuse scores, compliance breaches, critical churn signals, and technical inaccuracy thresholds—routing Critical and High cases directly into the QA Lead escalation queue with assigned owners.',
    metrics: 'Zero manual sampling · Instant SLA routing · Audit trail',
    payloadTitle: 'Escalation Trigger Record',
    payloadJson: `{
  "priority": "critical",
  "assigned_reviewer": "Ananya Sen (QA Lead)",
  "triggers": [
    "Severe verbal abuse or harassment detected",
    "Regulatory or script compliance breach",
    "Critical enterprise churn risk"
  ]
}`,
  },
  {
    index: '06',
    id: 'summary',
    title: 'Executive Performance Summaries',
    layer: 'Batch Intelligence Layer',
    headline: 'Turn thousands of minutes of voice into team coaching priorities',
    description:
      'Every analyzed batch automatically updates the CSA Quality Leaderboard, Product Specialist accuracy gaps, sentiment distributions, one-click CSV exports, and executive quality briefings ready for leadership reviews.',
    metrics: 'Live CSA leaderboard · CSV exports · Executive brief synthesis',
    payloadTitle: 'Batch Intelligence Output',
    payloadJson: `{
  "batch_calls": 6,
  "avg_csa_score": 73,
  "open_critical_flags": 2,
  "top_coaching_gap": "SOP-402 & API v3 Webhook DLQ",
  "export_ready": ["CSV", "Executive Brief"]
}`,
  },
];

const ARCHITECTURE_CODE_TABS: Record<'rust' | 'python' | 'frontend', { label: string; path: string; code: string }> = {
  rust: {
    label: 'Rust Audio Worker',
    path: 'backend/rust/src/main.rs',
    code: `async fn ingest_bulk_audio(
    mut multipart: Multipart,
) -> Result<Json<BatchIngestResponse>, StatusCode> {
    let batch_id = new_batch_id();
    let mut chunks = Vec::new();
    while let Some(field) = multipart.next_field().await? {
        let bytes = field.bytes().await?;
        let rms = compute_rms_envelope(&bytes);
        chunks.push(ChunkMetadata::new(0, 30_000, rms));
    }
    Ok(Json(BatchIngestResponse { batch_id, chunks }))
}`,
  },
  python: {
    label: 'Python Subagent Orchestrator',
    path: 'backend/python/orchestrator.py',
    code: `@app.post("/v1/orchestrate")
async def orchestrate_call(payload: CallPayload):
    # Parallel fan-out across all 5 specialist subagents
    results = await asyncio.gather(
        *(run_subagent(spec, payload) for spec in SUBAGENTS)
    )
    return {
        "call_id": payload.call_id,
        "subagents": {r["agent"]: r for r in results},
        "dual_reviews": ["csa_review", "user_review"],
    }`,
  },
  frontend: {
    label: 'Live Web Orchestrator',
    path: 'server.ts + src/utils/qaEngine.ts',
    code: `// 1. Audio upload -> Gemini 3.5 Transcribe
// 2. 5 Subagents + Dual Reviews -> Gemini 4 Hydrogen
const { priority, reasons } = evaluatePriority({
  abuse, sentiment, product, customerSupporter, csaScore,
});
// Synced live to Queue, Flags, Summaries & 3D Stage`,
  },
};

export const NeotodPipelineExplainer: React.FC<{ onLaunchAnalyzer: () => void }> = ({
  onLaunchAnalyzer,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [codeTab, setCodeTab] = useState<'rust' | 'python' | 'frontend'>('rust');

  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % PIPELINE_STEPS.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [isAutoPlaying]);

  const current = PIPELINE_STEPS[activeIndex];

  return (
    <section
      id="explainer"
      aria-label="Interactive Agentic Workflow Explainer"
      className="scroll-mt-20 rounded-3xl bg-[#17311E] text-[#F3F5F2] border border-[#17311E]/20 dark:border-white/10 overflow-hidden shadow-sm"
    >
      {/* Top Editorial Header */}
      <div className="px-6 sm:px-10 pt-10 pb-8 border-b border-white/12 flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D1F470]">
            How KoralQA Works
          </div>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            From raw bulk audio to priority escalations in six stages
          </h2>
          <p className="mt-3 text-sm sm:text-base text-white/80 leading-relaxed">
            Step through the exact lifecycle of every uploaded call batch—from Rust audio framing to Python multi-subagent fan-out and decoupled CSA &amp; Customer reviews.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsAutoPlaying((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap bg-white/10 hover:bg-white/16 text-white border border-white/15 transition-colors"
          >
            {isAutoPlaying ? <Pause className="w-3.5 h-3.5 text-[#D1F470]" /> : <Play className="w-3.5 h-3.5 text-[#D1F470]" />}
            {isAutoPlaying ? 'Pause Walkthrough' : 'Auto-Play Stages'}
          </button>
          <button
            type="button"
            onClick={onLaunchAnalyzer}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap bg-[#D1F470] text-[#11191A] hover:brightness-95 transition-all"
          >
            Run Live Batch
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Step Scrubber Rail */}
      <div
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-b border-white/12"
        role="tablist"
        aria-label="Workflow architecture stages"
      >
        {PIPELINE_STEPS.map((step, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveIndex(idx);
                setIsAutoPlaying(false);
              }}
              className={`text-left px-5 py-4 border-r border-white/10 last:border-r-0 transition-colors relative ${
                active ? 'bg-[#102416]' : 'hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    active ? 'text-[#D1F470]' : 'text-white/55'
                  }`}
                >
                  {step.index}
                </span>
                {active && <span className="text-[10px] font-mono text-[#D1F470]">ACTIVE</span>}
              </div>
              <div
                className={`mt-1.5 text-xs font-semibold truncate ${
                  active ? 'text-white' : 'text-white/75'
                }`}
              >
                {step.title}
              </div>
              {active && (
                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#D1F470]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Main Split Stage: Narrative + Live Interactive Flow Schematic */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Stage Narrative + Payload */}
        <div className="lg:col-span-5 p-6 sm:p-10 border-b lg:border-b-0 lg:border-r border-white/12 flex flex-col justify-between gap-6">
          <div>
            <div className="text-xs font-mono text-[#D1F470]">
              Stage {current.index} · {current.layer}
            </div>
            <h3 className="mt-2.5 font-display text-2xl font-semibold text-white leading-snug">
              {current.headline}
            </h3>
            <p className="mt-3 text-sm text-white/80 leading-relaxed">
              {current.description}
            </p>
            <div className="mt-4 pt-4 border-t border-white/12 text-xs text-white/65">
              {current.metrics}
            </div>
          </div>

          {/* Live Stage JSON Output */}
          <div className="rounded-xl bg-[#0F2115] border border-white/12 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-white/70">
              <span>{current.payloadTitle}</span>
              <span className="text-[#D1F470]">JSON</span>
            </div>
            <pre className="p-4 text-xs font-mono leading-relaxed text-[#E3EFE6] overflow-x-auto">
              <code>{current.payloadJson}</code>
            </pre>
          </div>
        </div>

        {/* Right: Animated Architectural Flow Canvas */}
        <div className="lg:col-span-7 p-6 sm:p-10 bg-[#122718] flex flex-col justify-between gap-8">
          <div className="rounded-2xl border border-white/12 bg-[#0E1E13] p-5 sm:p-6">
            <div className="flex items-center justify-between text-xs text-white/70 mb-5">
              <span>Live Pipeline Topology</span>
              <span className="font-mono text-[#D1F470] tabular-nums">
                Step {activeIndex + 1} / {PIPELINE_STEPS.length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setActiveIndex(0)}
                  className={`w-full text-left rounded-xl p-3.5 border transition-all ${
                    activeIndex === 0
                      ? 'border-[#D1F470] bg-[#1A3823]'
                      : 'border-white/12 bg-[#142A1B] hover:border-white/25'
                  }`}
                >
                  <div className="text-[11px] font-mono text-white/65">01 · Rust Worker</div>
                  <div className="mt-1 text-xs font-semibold text-white">Bulk Audio Ingest</div>
                  <div className="mt-1 text-[11px] text-white/65">VAD chunking &amp; framing</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveIndex(1)}
                  className={`w-full text-left rounded-xl p-3.5 border transition-all ${
                    activeIndex === 1
                      ? 'border-[#D1F470] bg-[#1A3823]'
                      : 'border-white/12 bg-[#142A1B] hover:border-white/25'
                  }`}
                >
                  <div className="text-[11px] font-mono text-white/65">02 · Transcribe</div>
                  <div className="mt-1 text-xs font-semibold text-white">Speaker Diarization</div>
                  <div className="mt-1 text-[11px] text-white/65">CSA vs Customer turns</div>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveIndex(2)}
                className={`w-full text-left rounded-xl p-3.5 border transition-all ${
                  activeIndex === 2
                    ? 'border-[#D1F470] bg-[#1A3823]'
                    : 'border-white/12 bg-[#142A1B] hover:border-white/25'
                }`}
              >
                <div className="text-[11px] font-mono text-[#D1F470] mb-2">
                  03 · Python Fan-Out
                </div>
                <div className="space-y-1.5">
                  {[
                    { name: 'Abuse Analysis', color: '#F05252' },
                    { name: 'Sentiment Analysis', color: '#F59E0B' },
                    { name: 'Product Specialist', color: '#2AA1A8' },
                    { name: 'Customer Supporter', color: '#34D399' },
                    { name: 'CSA Supporter', color: '#D1F470' },
                  ].map((agent) => (
                    <div
                      key={agent.name}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-black/25 border border-white/10 text-[11px]"
                    >
                      <span className="flex items-center gap-2 text-white/90">
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 rounded-xs shrink-0"
                          style={{ backgroundColor: agent.color }}
                        />
                        {agent.name}
                      </span>
                      <span className="font-mono text-[10px] text-white/60">async</span>
                    </div>
                  ))}
                </div>
              </button>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setActiveIndex(3)}
                  className={`w-full text-left rounded-xl p-3 border transition-all ${
                    activeIndex === 3
                      ? 'border-[#D1F470] bg-[#1A3823]'
                      : 'border-white/12 bg-[#142A1B] hover:border-white/25'
                  }`}
                >
                  <div className="text-[11px] font-mono text-white/65">04 · Dual Reviews</div>
                  <div className="mt-0.5 text-xs font-semibold text-white">CSA + User Separate</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveIndex(4)}
                  className={`w-full text-left rounded-xl p-3 border transition-all ${
                    activeIndex === 4
                      ? 'border-[#F05252] bg-[#311819]'
                      : 'border-white/12 bg-[#142A1B] hover:border-white/25'
                  }`}
                >
                  <div className="text-[11px] font-mono text-[#FCA5A5]">05 · Priority Gate</div>
                  <div className="mt-0.5 text-xs font-semibold text-white">High-Risk Escalation</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveIndex(5)}
                  className={`w-full text-left rounded-xl p-3 border transition-all ${
                    activeIndex === 5
                      ? 'border-[#D1F470] bg-[#1A3823]'
                      : 'border-white/12 bg-[#142A1B] hover:border-white/25'
                  }`}
                >
                  <div className="text-[11px] font-mono text-white/65">06 · Executive Output</div>
                  <div className="mt-0.5 text-xs font-semibold text-white">Performance Summaries</div>
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/12 bg-[#0E1E13] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1" role="tablist" aria-label="Backend folder blueprint">
                {(['rust', 'python', 'frontend'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={codeTab === key}
                    onClick={() => setCodeTab(key)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                      codeTab === key
                        ? 'bg-[#D1F470] text-[#11191A]'
                        : 'text-white/75 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    {ARCHITECTURE_CODE_TABS[key].label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[11px] text-white/65">
                {ARCHITECTURE_CODE_TABS[codeTab].path}
              </span>
            </div>
            <pre className="p-4 text-xs font-mono leading-relaxed text-[#E3EFE6] overflow-x-auto">
              <code>{ARCHITECTURE_CODE_TABS[codeTab].code}</code>
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
};
