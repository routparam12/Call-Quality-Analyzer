import 'dotenv/config';
import { spawn, type ChildProcess } from 'child_process';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import type { CallAnalysisRecord } from './src/types/qa';
import {
  computeLetterGrade,
  evaluatePriority,
  generateDeterministicWaveform,
} from './src/utils/qaEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your key in Settings > Secrets to run live Gemini audio transcription and multi-subagent analysis.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const CALL_ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    audioSummary: { type: Type.STRING },
    transcript: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          timestamp: { type: Type.STRING },
          speaker: { type: Type.STRING },
          text: { type: Type.STRING },
          emotion: { type: Type.STRING },
        },
        required: ['timestamp', 'speaker', 'text', 'emotion'],
      },
    },
    subagents: {
      type: Type.OBJECT,
      properties: {
        abuse: {
          type: Type.OBJECT,
          properties: {
            severity: { type: Type.STRING },
            score: { type: Type.NUMBER },
            detectedBy: { type: Type.STRING },
            categories: { type: Type.ARRAY, items: { type: Type.STRING } },
            evidenceQuotes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timestamp: { type: Type.STRING },
                  speaker: { type: Type.STRING },
                  quote: { type: Type.STRING },
                },
                required: ['timestamp', 'speaker', 'quote'],
              },
            },
            complianceBreach: { type: Type.BOOLEAN },
            summary: { type: Type.STRING },
          },
          required: ['severity', 'score', 'detectedBy', 'categories', 'evidenceQuotes', 'complianceBreach', 'summary'],
        },
        sentiment: {
          type: Type.OBJECT,
          properties: {
            overallPolarity: { type: Type.STRING },
            customerStartScore: { type: Type.NUMBER },
            customerEndScore: { type: Type.NUMBER },
            csaComposureScore: { type: Type.NUMBER },
            trajectory: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  phase: { type: Type.STRING },
                  customerScore: { type: Type.NUMBER },
                  csaScore: { type: Type.NUMBER },
                },
                required: ['phase', 'customerScore', 'csaScore'],
              },
            },
            keyTriggers: { type: Type.ARRAY, items: { type: Type.STRING } },
            summary: { type: Type.STRING },
          },
          required: [
            'overallPolarity',
            'customerStartScore',
            'customerEndScore',
            'csaComposureScore',
            'trajectory',
            'keyTriggers',
            'summary',
          ],
        },
        product: {
          type: Type.OBJECT,
          properties: {
            productArea: { type: Type.STRING },
            accuracyScore: { type: Type.NUMBER },
            knowledgeGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
            productIssuesRaised: { type: Type.ARRAY, items: { type: Type.STRING } },
            verifiedFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedKbArticles: { type: Type.ARRAY, items: { type: Type.STRING } },
            summary: { type: Type.STRING },
          },
          required: [
            'productArea',
            'accuracyScore',
            'knowledgeGaps',
            'productIssuesRaised',
            'verifiedFacts',
            'recommendedKbArticles',
            'summary',
          ],
        },
        customerSupporter: {
          type: Type.OBJECT,
          properties: {
            resolutionStatus: { type: Type.STRING },
            churnRisk: { type: Type.STRING },
            unmetNeeds: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedFollowUp: { type: Type.STRING },
            outreachDraft: { type: Type.STRING },
            summary: { type: Type.STRING },
          },
          required: [
            'resolutionStatus',
            'churnRisk',
            'unmetNeeds',
            'recommendedFollowUp',
            'outreachDraft',
            'summary',
          ],
        },
        csaSupporter: {
          type: Type.OBJECT,
          properties: {
            empathyScore: { type: Type.NUMBER },
            sopAdherenceScore: { type: Type.NUMBER },
            deEscalationRating: { type: Type.NUMBER },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            missedOpportunities: { type: Type.ARRAY, items: { type: Type.STRING } },
            coachingDrills: { type: Type.ARRAY, items: { type: Type.STRING } },
            summary: { type: Type.STRING },
          },
          required: [
            'empathyScore',
            'sopAdherenceScore',
            'deEscalationRating',
            'strengths',
            'missedOpportunities',
            'coachingDrills',
            'summary',
          ],
        },
      },
      required: ['abuse', 'sentiment', 'product', 'customerSupporter', 'csaSupporter'],
    },
    csaReview: {
      type: Type.OBJECT,
      properties: {
        overallScore: { type: Type.NUMBER },
        verdict: { type: Type.STRING },
        commendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
        compliancePassed: { type: Type.BOOLEAN },
      },
      required: ['overallScore', 'verdict', 'commendations', 'actionItems', 'compliancePassed'],
    },
    userReview: {
      type: Type.OBJECT,
      properties: {
        satisfactionIndex: { type: Type.NUMBER },
        accountHealth: { type: Type.STRING },
        experienceSummary: { type: Type.STRING },
        keyFrictionPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
        nextBestAction: { type: Type.STRING },
      },
      required: ['satisfactionIndex', 'accountHealth', 'experienceSummary', 'keyFrictionPoints', 'nextBestAction'],
    },
  },
  required: ['audioSummary', 'transcript', 'subagents', 'csaReview', 'userReview'],
};

function clampScore(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function normalizeSeverity(val: unknown): 'none' | 'low' | 'moderate' | 'severe' {
  const s = String(val ?? '').toLowerCase();
  if (s === 'severe' || s === 'moderate' || s === 'low' || s === 'none') return s;
  return 'none';
}

function normalizePolarity(val: unknown): 'positive' | 'neutral' | 'mixed' | 'negative' {
  const s = String(val ?? '').toLowerCase();
  if (s === 'positive' || s === 'neutral' || s === 'mixed' || s === 'negative') return s;
  return 'neutral';
}

function normalizeResolution(val: unknown): 'resolved' | 'partial' | 'unresolved' | 'escalated' {
  const s = String(val ?? '').toLowerCase();
  if (s === 'resolved' || s === 'partial' || s === 'unresolved' || s === 'escalated') return s;
  return 'partial';
}

function normalizeChurnRisk(val: unknown): 'low' | 'medium' | 'high' | 'critical' {
  const s = String(val ?? '').toLowerCase();
  if (s === 'low' || s === 'medium' || s === 'high' || s === 'critical') return s;
  return 'medium';
}

function normalizeHealth(val: unknown): 'healthy' | 'watch' | 'at-risk' | 'critical' {
  const s = String(val ?? '').toLowerCase();
  if (s === 'healthy' || s === 'watch' || s === 'at-risk' || s === 'critical') return s;
  return 'watch';
}

const PYTHON_API_URL = process.env.PYTHON_API_URL || 'http://127.0.0.1:8000';

function resolvePythonExecutable(): string {
  const winVenv = path.resolve(__dirname, 'venv', 'Scripts', 'python.exe');
  if (fs.existsSync(winVenv)) return winVenv;
  const nixVenv = path.resolve(__dirname, 'venv', 'bin', 'python');
  if (fs.existsSync(nixVenv)) return nixVenv;
  return process.platform === 'win32' ? 'python' : 'python3';
}

async function ensurePythonBackend(): Promise<ChildProcess | null> {
  if (process.env.AUTO_START_PYTHON_API === 'false') {
    return null;
  }
  try {
    const probe = await fetch(`${PYTHON_API_URL}/api/health`);
    if (probe.ok) {
      return null;
    }
  } catch {
    // Not running yet; start FastAPI sidecar
  }

  const pyExe = resolvePythonExecutable();
  const backendDir = path.resolve(__dirname, 'backend', 'python');
  const child = spawn(
    pyExe,
    ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000'],
    {
      cwd: backendDir,
      stdio: 'inherit',
      env: { ...process.env },
    }
  );

  // Give FastAPI up to 5 seconds to bind
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 250));
    try {
      const res = await fetch(`${PYTHON_API_URL}/api/health`);
      if (res.ok) {
        console.log(`KoralQA Python FastAPI auth/RBAC backend ready at ${PYTHON_API_URL}`);
        break;
      }
    } catch {
      // keep waiting
    }
  }
  return child;
}

async function readRawBody(req: express.Request): Promise<Buffer | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

async function startServer() {
  const pyChild = await ensurePythonBackend();
  const cleanup = () => {
    if (pyChild && !pyChild.killed) {
      pyChild.kill();
    }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(0);
  });

  const app = express();

  // Proxy enterprise auth, identity, audit, and project-scoped RBAC routes to FastAPI
  app.use(
    ['/api/auth', '/api/identity', '/api/audit-logs', '/api/projects'],
    async (req, res) => {
      try {
        const targetUrl = `${PYTHON_API_URL}${req.originalUrl}`;
        const rawBody = await readRawBody(req);
        const forwardHeaders: Record<string, string> = {};
        for (const [k, v] of Object.entries(req.headers)) {
          if (!v) continue;
          const lower = k.toLowerCase();
          if (lower === 'host' || lower === 'content-length' || lower === 'connection') continue;
          forwardHeaders[k] = Array.isArray(v) ? v.join(', ') : v;
        }
        if (!forwardHeaders['x-forwarded-for'] && req.ip) {
          forwardHeaders['x-forwarded-for'] = req.ip;
        }

        const upstream = await fetch(targetUrl, {
          method: req.method,
          headers: forwardHeaders,
          body: rawBody ? new Uint8Array(rawBody) : undefined,
        });

        res.status(upstream.status);
        const setCookies = upstream.headers.getSetCookie?.() ?? [];
        if (setCookies.length > 0) {
          res.setHeader('set-cookie', setCookies);
        }
        upstream.headers.forEach((value, key) => {
          const lower = key.toLowerCase();
          if (lower === 'set-cookie' || lower === 'content-encoding' || lower === 'transfer-encoding') {
            return;
          }
          res.setHeader(key, value);
        });
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.send(buf);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Auth backend unreachable';
        res.status(502).json({ detail: `FastAPI auth backend error: ${message}` });
      }
    }
  );

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'koralqa-orchestrator' });
  });

  app.post('/api/analyze-call', upload.single('audio'), async (req, res) => {
    try {
      const csaName = String(req.body?.csaName ?? '').trim();
      const customerName = String(req.body?.customerName ?? '').trim();
      const channel = (String(req.body?.channel ?? 'Inbound Voice') as CallAnalysisRecord['channel']);
      const customerTier = (String(req.body?.customerTier ?? 'Enterprise') as CallAnalysisRecord['customerTier']);
      let transcriptText = String(req.body?.transcript ?? '').trim();
      const file = req.file;
      const fileName = file?.originalname || String(req.body?.fileName || `call_${Date.now()}.wav`);

      if (!csaName || !customerName) {
        res.status(400).json({ error: 'CSA name and Customer name are required.' });
        return;
      }

      if (!file && transcriptText.length < 25) {
        res.status(400).json({
          error: 'Upload an audio recording or provide a transcript of at least 25 characters.',
        });
        return;
      }

      const ai = createGeminiClient();

      // Step 1: If an audio file was uploaded, transcribe it using gemini-3.5-transcribe
      if (file) {
        const mimeType = file.mimetype || 'audio/wav';
        const base64Audio = file.buffer.toString('base64');
        const transcribeResponse = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64Audio,
                },
              },
              {
                text: 'Transcribe this customer support phone call verbatim with timestamps [MM:SS] and speaker labels (CSA vs Customer).',
              },
            ],
          },
        });
        const transcribed = (transcribeResponse.text ?? '').trim();
        if (!transcribed && !transcriptText) {
          res.status(422).json({ error: 'Audio transcription returned empty text. Check the audio file and try again.' });
          return;
        }
        transcriptText = transcribed || transcriptText;
      }

      // Step 2: Run the 5-Subagent Orchestrator + Dual Review Synthesizer using gemini-4-hydrogen
      const orchestrationPrompt = `You are KoralQA, an enterprise Quality Assurance multi-subagent orchestrator.
Analyze the following customer support call between CSA "${csaName}" and Customer "${customerName}" (${customerTier} tier, channel: ${channel}).

Run ALL FIVE specialized subagents rigorously and generate TWO SEPARATE reviews (csaReview for the agent, userReview for the customer):
1. Abuse Analysis Subagent: detect verbal abuse, profanity, harassment, threats, or SOP compliance breaches. severity must be one of "none", "low", "moderate", "severe". detectedBy must be one of "Customer", "CSA", "Both", "None".
2. Sentiment Analysis Subagent: overallPolarity must be "positive", "neutral", "mixed", or "negative". customerStartScore and customerEndScore from -100 to 100. csaComposureScore from 0 to 100. Include 3-4 trajectory phases.
3. Product Specialist Subagent: evaluate technical/policy accuracy (0-100), product area, knowledge gaps, product issues raised, verified facts, and recommended KB articles.
4. Customer Supporter Subagent: resolutionStatus ("resolved", "partial", "unresolved", "escalated"), churnRisk ("low", "medium", "high", "critical"), unmet needs, recommended follow-up, and empathetic outreachDraft.
5. CSA Supporter Subagent: empathyScore, sopAdherenceScore, deEscalationRating (0-100), strengths, missedOpportunities, and coachingDrills.
6. Separate Reviews:
   - csaReview: overallScore (0-100), verdict, commendations, actionItems, compliancePassed.
   - userReview: satisfactionIndex (0-100), accountHealth ("healthy", "watch", "at-risk", "critical"), experienceSummary, keyFrictionPoints, nextBestAction.

CALL TRANSCRIPT:
${transcriptText}`;

      const analysisResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: orchestrationPrompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: CALL_ANALYSIS_SCHEMA,
        },
      });

      const rawText = (analysisResponse.text ?? '').trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty orchestration payload.');
      }

      const parsed = JSON.parse(rawText);
      const csaScore = clampScore(parsed.csaReview?.overallScore, 0, 100, 75);
      const abuseSeverity = normalizeSeverity(parsed.subagents?.abuse?.severity);
      const abuseScore = clampScore(parsed.subagents?.abuse?.score, 0, 100, 0);
      const complianceBreach = Boolean(parsed.subagents?.abuse?.complianceBreach);
      const overallPolarity = normalizePolarity(parsed.subagents?.sentiment?.overallPolarity);
      const customerStartScore = clampScore(parsed.subagents?.sentiment?.customerStartScore, -100, 100, 0);
      const customerEndScore = clampScore(parsed.subagents?.sentiment?.customerEndScore, -100, 100, 0);
      const csaComposureScore = clampScore(parsed.subagents?.sentiment?.csaComposureScore, 0, 100, 80);
      const productAccuracy = clampScore(parsed.subagents?.product?.accuracyScore, 0, 100, 80);
      const resolutionStatus = normalizeResolution(parsed.subagents?.customerSupporter?.resolutionStatus);
      const churnRisk = normalizeChurnRisk(parsed.subagents?.customerSupporter?.churnRisk);

      const { priority, reasons } = evaluatePriority({
        abuse: { severity: abuseSeverity, complianceBreach, score: abuseScore },
        sentiment: { customerEndScore, overallPolarity },
        product: { accuracyScore: productAccuracy },
        customerSupporter: { churnRisk, resolutionStatus },
        csaScore,
      });

      const callId = `CALL-${Math.floor(8500 + Math.random() * 1400)}`;
      const csaId = `CSA-${Math.abs(
        csaName.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
      ) % 900 + 100}`;

      const record: CallAnalysisRecord = {
        id: callId,
        batchId: 'BATCH-LIVE-GEMINI',
        fileName,
        analyzedAt: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
        durationSec: Math.max(90, Math.min(900, Math.round(transcriptText.split(/\s+/).length * 1.4))),
        channel,
        csaName,
        csaId,
        customerName,
        customerTier,
        audioSummary: String(parsed.audioSummary || 'Automated multi-subagent QA review completed.'),
        transcript: Array.isArray(parsed.transcript) && parsed.transcript.length > 0
          ? parsed.transcript.map((seg: Record<string, unknown>) => ({
              timestamp: String(seg.timestamp || '00:00'),
              speaker: String(seg.speaker).toLowerCase().includes('csa') || String(seg.speaker).toLowerCase().includes('agent')
                ? 'CSA'
                : 'Customer',
              text: String(seg.text || ''),
              emotion: (['calm', 'frustrated', 'angry', 'relieved', 'neutral', 'empathetic'].includes(
                String(seg.emotion || '').toLowerCase()
              )
                ? String(seg.emotion).toLowerCase()
                : 'neutral') as CallAnalysisRecord['transcript'][number]['emotion'],
            }))
          : [{ timestamp: '00:00', speaker: 'Customer', text: transcriptText, emotion: 'neutral' }],
        subagents: {
          abuse: {
            severity: abuseSeverity,
            score: abuseScore,
            detectedBy: (['Customer', 'CSA', 'Both', 'None'].includes(String(parsed.subagents?.abuse?.detectedBy))
              ? parsed.subagents.abuse.detectedBy
              : 'None'),
            categories: Array.isArray(parsed.subagents?.abuse?.categories) ? parsed.subagents.abuse.categories : [],
            evidenceQuotes: Array.isArray(parsed.subagents?.abuse?.evidenceQuotes)
              ? parsed.subagents.abuse.evidenceQuotes.map((q: Record<string, unknown>) => ({
                  timestamp: String(q.timestamp || '00:00'),
                  speaker: String(q.speaker).toLowerCase().includes('csa') ? 'CSA' : 'Customer',
                  quote: String(q.quote || ''),
                }))
              : [],
            complianceBreach,
            summary: String(parsed.subagents?.abuse?.summary || 'No abuse issues identified.'),
          },
          sentiment: {
            overallPolarity,
            customerStartScore,
            customerEndScore,
            csaComposureScore,
            trajectory: Array.isArray(parsed.subagents?.sentiment?.trajectory)
              ? parsed.subagents.sentiment.trajectory.map((t: Record<string, unknown>) => ({
                  phase: String(t.phase || 'Segment'),
                  customerScore: clampScore(t.customerScore, -100, 100, 0),
                  csaScore: clampScore(t.csaScore, 0, 100, 80),
                }))
              : [
                  { phase: 'Opening', customerScore: customerStartScore, csaScore: csaComposureScore },
                  { phase: 'Closing', customerScore: customerEndScore, csaScore: csaComposureScore },
                ],
            keyTriggers: Array.isArray(parsed.subagents?.sentiment?.keyTriggers)
              ? parsed.subagents.sentiment.keyTriggers
              : [],
            summary: String(parsed.subagents?.sentiment?.summary || ''),
          },
          product: {
            productArea: String(parsed.subagents?.product?.productArea || 'General Platform'),
            accuracyScore: productAccuracy,
            knowledgeGaps: Array.isArray(parsed.subagents?.product?.knowledgeGaps)
              ? parsed.subagents.product.knowledgeGaps
              : [],
            productIssuesRaised: Array.isArray(parsed.subagents?.product?.productIssuesRaised)
              ? parsed.subagents.product.productIssuesRaised
              : [],
            verifiedFacts: Array.isArray(parsed.subagents?.product?.verifiedFacts)
              ? parsed.subagents.product.verifiedFacts
              : [],
            recommendedKbArticles: Array.isArray(parsed.subagents?.product?.recommendedKbArticles)
              ? parsed.subagents.product.recommendedKbArticles
              : [],
            summary: String(parsed.subagents?.product?.summary || ''),
          },
          customerSupporter: {
            resolutionStatus,
            churnRisk,
            unmetNeeds: Array.isArray(parsed.subagents?.customerSupporter?.unmetNeeds)
              ? parsed.subagents.customerSupporter.unmetNeeds
              : [],
            recommendedFollowUp: String(parsed.subagents?.customerSupporter?.recommendedFollowUp || ''),
            outreachDraft: String(parsed.subagents?.customerSupporter?.outreachDraft || ''),
            summary: String(parsed.subagents?.customerSupporter?.summary || ''),
          },
          csaSupporter: {
            empathyScore: clampScore(parsed.subagents?.csaSupporter?.empathyScore, 0, 100, 75),
            sopAdherenceScore: clampScore(parsed.subagents?.csaSupporter?.sopAdherenceScore, 0, 100, 75),
            deEscalationRating: clampScore(parsed.subagents?.csaSupporter?.deEscalationRating, 0, 100, 75),
            strengths: Array.isArray(parsed.subagents?.csaSupporter?.strengths)
              ? parsed.subagents.csaSupporter.strengths
              : [],
            missedOpportunities: Array.isArray(parsed.subagents?.csaSupporter?.missedOpportunities)
              ? parsed.subagents.csaSupporter.missedOpportunities
              : [],
            coachingDrills: Array.isArray(parsed.subagents?.csaSupporter?.coachingDrills)
              ? parsed.subagents.csaSupporter.coachingDrills
              : [],
            summary: String(parsed.subagents?.csaSupporter?.summary || ''),
          },
        },
        csaReview: {
          overallScore: csaScore,
          grade: computeLetterGrade(csaScore),
          verdict: String(parsed.csaReview?.verdict || 'QA review generated.'),
          commendations: Array.isArray(parsed.csaReview?.commendations) ? parsed.csaReview.commendations : [],
          actionItems: Array.isArray(parsed.csaReview?.actionItems) ? parsed.csaReview.actionItems : [],
          compliancePassed: Boolean(parsed.csaReview?.compliancePassed ?? !complianceBreach),
        },
        userReview: {
          satisfactionIndex: clampScore(parsed.userReview?.satisfactionIndex, 0, 100, 65),
          accountHealth: normalizeHealth(parsed.userReview?.accountHealth),
          experienceSummary: String(parsed.userReview?.experienceSummary || ''),
          keyFrictionPoints: Array.isArray(parsed.userReview?.keyFrictionPoints)
            ? parsed.userReview.keyFrictionPoints
            : [],
          nextBestAction: String(parsed.userReview?.nextBestAction || ''),
        },
        priority,
        priorityReasons: reasons,
        flagStatus: priority === 'critical' || priority === 'high' ? 'open' : 'resolved',
        assignedReviewer: priority === 'critical' ? 'Ananya Sen (QA Lead)' : 'Kabir Malhotra (Tech QA)',
        waveform: generateDeterministicWaveform(callId + fileName, Math.max(0.45, abuseScore / 100)),
        source: 'live-gemini',
      };

      res.json({ call: record });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to analyze call recording.';
      console.error('Error in /api/analyze-call:', error);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/batch-summary', async (req, res) => {
    try {
      const summaryStats = req.body?.summary;
      const topFlagged = req.body?.flaggedCalls;
      if (!summaryStats) {
        res.status(400).json({ error: 'Batch summary payload is required.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are a VP of Support Quality Operations. Write a crisp, concrete 3-section executive QA performance brief (Executive Pulse, Immediate Risk Interventions, Coaching & Product Priorities) based strictly on these analyzed batch metrics and flagged calls. Keep it under 220 words, plain prose with clear headings, no buzzwords.

METRICS:
${JSON.stringify(summaryStats, null, 2)}

FLAGGED CALLS:
${JSON.stringify(topFlagged ?? [], null, 2)}`,
      });

      res.json({ digest: (response.text ?? '').trim() });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate executive brief.';
      console.error('Error in /api/batch-summary:', error);
      res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'));
  if (isProd) {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist/index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`KoralQA full-stack server running at http://0.0.0.0:${port}`);
  });
}

startServer();
