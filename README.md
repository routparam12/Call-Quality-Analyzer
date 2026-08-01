# Call-Quality-Analyzer

### 1. Phase 1: The "Minimal Viable Intelligence" (MVP)
For the first version, focus on **Post-Call Analysis**. Don't try to solve real-time streaming immediately, as it adds 10x the complexity.

*   **Ingestion:** Simple S3/Blob "Watcher." When a `.wav` file is dropped, the process starts.
*   **Audio Processing:** Use a unified API like **Deepgram** or **Whisper**. It handles STT + Diarization (Who spoke when) + PII Redaction in one go.
*   **The "Brain" (Single Agent):** Instead of 5 separate agents, start with **one "Super-Agent"** using a high-context model (like GPT-4o or Claude 3.5 Sonnet). 
    *   *Prompt:* "Analyze this transcript. Check for: 1. Compliance errors 2. Fact accuracy 3. Customer sentiment. Output a JSON with a Score (0-100)."
*   **Output:** A simple Postgres table and a basic React dashboard.

---

### 2. Deep Dive into the "Reasoning Layer" (The Agents)
Since the VP mentioned "replacing the Quality Checker," your agents need to do more than summarize. They need **"Standard Operating Procedures" (SOPs)**.

*   **Compliance Agent:** It doesn't just "guess." You must feed it the bank's specific legal scripts. It checks if the agent said the "Mandatory Disclosure" (e.g., "This call is recorded for quality purposes").
*   **Fact Check Agent (The RAG):** This is the most critical for a bank. If the CS agent says "The interest rate is 4%," the Fact Check agent queries the **Knowledge Service** (Vector DB) to see if 4% was actually the rate on that specific date for that specific product.
*   **Root Cause Agent:** This answers the VP's question: *"If not satisfied, why?"* This agent looks for the **"Turning Point"** in the transcript where the sentiment shifted from Neutral to Negative.

---

### 3. The "Voice-Native" Advantage
To make this truly "Voice Native" (and not just "Text Analysis"), you need to capture **Acoustic Metadata** in the Metadata Service:
*   **Crosstalk/Interruption:** If the AI agent and Customer talk at the same time, it’s a sign of a bad UI/UX.
*   **Silence/Latency:** Long silences (Dead air) usually indicate the agent is struggling with the internal tools.
*   **Volume/Pitch:** High pitch usually correlates with customer agitation.

---

### 4. Technical Requirements for Banking (The "Must-Haves")
Because this is for **JPMorgan**, certain things are non-negotiable:

1.  **Data Sovereignty:** You will likely need to deploy this in their **Private VPC (Virtual Private Cloud)**. Using an open-weight model like **Llama 3.1** or **Mistral** hosted on **vLLM** (an inference engine) is often preferred over sending data to OpenAI's public API.
2.  **Auditability (The "Why"):** If the AI flags a call as "Critical," a human supervisor will ask "Why did the AI say that?" Your Reasoning Layer must provide **"Citations"** (e.g., *"Flagged as Critical because at [02:15] the agent promised a fee waiver which violates Policy 4.2"*).
3.  **Human-in-the-loop (HITL):** Your structure includes a "Human Review UI." This is vital. The AI "proposes" a score, and the Human Quality Checker "approves" or "corrects" it. This feedback is used to **Fine-tune** the models for better accuracy next time.

---

### 5. Suggested Structure for Development (Folder/Repo)
If you start coding this today, organize it like this:

```text
/project-root
│
├── /ingestion          # S3/Blob Listeners, Kafka Producers
├── /audio-engine       # STT, Diarization, PII Redaction logic
├── /knowledge-base     # RAG (Vector DB connection, PDF Parsing)
├── /agents             # Individual LLM Prompts (Compliance, Sentiment, etc.)
│   ├── compliance.py
│   ├── fact_checker.py
│   └── summarizer.py
├── /scoring-engine     # Logic to combine Agent outputs into one "Call Health Score"
├── /api                # FastAPI to serve the Dashboard
└── /frontend           # React/Next.js Dashboard
```

### 6. The "AI-to-AI" monitoring scenario
If the bank's CS agent is an AI, your system acts as a **"Supervisor AI."**
*   **The AI Agent** is optimized for **Speed and Helpfulness.**
*   **Your Quality AI** is optimized for **Accuracy and Risk.**
*   **Why?** Because even the best AI agents drift. Your tool ensures that the bank's AI isn't "hallucinating" or being "too friendly" (e.g., agreeing to things it shouldn't).

                          Enterprise Connectors
          (S3 | Azure Blob | Kafka | APIs | CRM)

                              │
                              ▼
                    Ingestion & Event Gateway
                              │
                         Kafka / Pulsar
                              │
      ┌───────────────────────┼────────────────────────┐
      ▼                       ▼                        ▼
 Audio Processing      Transcript Service      Metadata Service
 (STT, Diarization,    (Normalization,         (Call IDs, users,
  PII Redaction)        Segmentation)           timestamps)
      │                       │                        │
      └───────────────────────┼────────────────────────┘
                              ▼
                     Knowledge Service
           (Hybrid Search + Cache + Reranking)
                              │
                              ▼
                    AI Reasoning Layer
   Intent | Compliance | Fact Check | Summary |
   Sentiment | Risk | Fraud | Root Cause
                              │
                              ▼
                   Evaluation & Confidence
        (Hallucination, Score, HITL Routing)
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
     Dashboard API      Human Review UI      Alerts
                              │
                              ▼
                  Data Warehouse & Audit Log
