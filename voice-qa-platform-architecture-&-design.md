# Voice QA Platform: Architecture &amp; Design

---

## 🏗️ **High-Level Architecture**

---

## 📁 **Folder Structure**

```text
voice_qa_platform/
│
├── app/
│   │
│   ├── api/
│   │   ├── v1/
│   │   │   ├── calls.py
│   │   │   ├── dashboard.py
│   │   │   └── knowledge.py
│   │   ├── dependencies.py
│   │   └── router.py
│   │
│   ├── core/
│   │   ├── config.py
│   │   ├── logging.py
│   │   ├── security.py
│   │   └── constants.py
│   │
│   ├── ingestion/
│   │   ├── adapters/
│   │   │   ├── azure_blob.py
│   │   │   ├── s3.py
│   │   │   └── webhook.py
│   │   ├── models.py
│   │   └── service.py
│   │
│   ├── speech/
│   │   ├── providers/
│   │   │   ├── deepgram.py
│   │   │   ├── whisper.py
│   │   │   └── base.py
│   │   ├── transcriber.py
│   │   ├── diarization.py
│   │   ├── vad.py
│   │   └── models.py
│   │
│   ├── conversation/
│   │   ├── models.py
│   │   ├── segmenter.py
│   │   └── intent.py
│   │
│   ├── agents/
│   │   ├── base_agent.py
│   │   ├── policy/
│   │   │   ├── agent.py
│   │   │   ├── prompt.py
│   │   │   └── schemas.py
│   │   ├── fact_check/
│   │   │   ├── agent.py
│   │   │   ├── prompt.py
│   │   │   └── schemas.py
│   │   ├── sentiment/
│   │   │   ├── agent.py
│   │   │   ├── prompt.py
│   │   │   └── schemas.py
│   │   ├── compliance/
│   │   │   ├── agent.py
│   │   │   ├── prompt.py
│   │   │   └── schemas.py
│   │   ├── hallucination/
│   │   │   ├── agent.py
│   │   │   ├── prompt.py
│   │   │   └── schemas.py
│   │   └── summary/
│   │       ├── agent.py
│   │       ├── prompt.py
│   │       └── schemas.py
│   │
│   ├── evaluation/
│   │   ├── scoring.py
│   │   ├── thresholds.py
│   │   └── routing.py
│   │
│   ├── knowledge/
│   │   ├── vector_store.py
│   │   ├── embeddings.py
│   │   ├── retriever.py
│   │   └── policy_loader.py
│   │
│   ├── analytics/
│   │   ├── kpis.py
│   │   ├── metrics.py
│   │   └── aggregations.py
│   │
│   ├── dashboard/
│   │   ├── api.py
│   │   ├── schemas.py
│   │   └── charts.py
│   │
│   ├── workers/
│   │   ├── speech_worker.py
│   │   ├── agent_worker.py
│   │   └── evaluation_worker.py
│   │
│   ├── integrations/
│   │   ├── storage/
│   │   │   ├── azure_blob.py
│   │   │   └── s3.py
│   │   ├── crm/
│   │   └── telephony/
│   │
│   ├── storage/
│   │   ├── postgres/
│   │   │   ├── models.py
│   │   │   └── repository.py
│   │   ├── redis/
│   │   │   └── cache.py
│   │   └── blob/
│   │       └── storage.py
│   │
│   └── shared/
│       ├── exceptions.py
│       ├── utils.py
│       ├── schemas.py
│       ├── enums.py
│       └── interfaces.py
│
├── tests/
│   ├── unit/
│   │   ├── api/
│   │   ├── ingestion/
│   │   ├── speech/
│   │   ├── conversation/
│   │   ├── agents/
│   │   ├── evaluation/
│   │   ├── knowledge/
│   │   ├── analytics/
│   │   ├── dashboard/
│   │   ├── workers/
│   │   └── integrations/
│   │
│   ├── integration/
│   └── e2e/
│
├── docker/
│   ├── app.Dockerfile
│   ├── worker.Dockerfile
│   └── nginx.Dockerfile
│
├── docs/
│   ├── architecture.md
│   ├── api.md
│   └── diagrams/
│
├── scripts/
│   ├── deploy.sh
│   ├── seed_db.py
│   └── generate_migrations.py
│
├── migrations/
│
├── docker-compose.yml
├── docker-compose.prod.yml
├── pyproject.toml
├── README.md
└── .env.example
```

---

## 🔌 **Provider Interfaces**

### **Speech-to-Text Provider**

```python
from abc import ABC, abstractmethod
from typing import Optional
from app.speech.models import AudioSegment

class SpeechToTextProvider(ABC):
    @abstractmethod
    async def transcribe(
        self,
        audio: bytes,
        language: Optional[str] = None,
    ) -> list[AudioSegment]:
        """Transcribe audio into text segments."""
        pass

    @abstractmethod
    async def diarize(
        self,
        audio: bytes,
        num_speakers: int,
    ) -> list[dict]:
        """Identify speaker turns in audio."""
        pass
```

### **LLM Provider**

```python
from abc import ABC, abstractmethod
from typing import Optional

class LLMProvider(ABC):
    @abstractmethod
    async def generate(
        self,
        prompt: str,
        system_message: Optional[str] = None,
        temperature: float = 0.7,
    ) -> str:
        """Generate text from a prompt."""
        pass

    @abstractmethod
    async def chat(
        self,
        messages: list[dict],
        temperature: float = 0.7,
    ) -> str:
        """Chat completion with history."""
        pass
```

### **Vector Store Provider**

```python
from abc import ABC, abstractmethod

class VectorStoreProvider(ABC):
    @abstractmethod
    async def upsert(
        self,
        collection: str,
        documents: list[dict],
    ) -> list[str]:
        """Upsert documents into a collection."""
        pass

    @abstractmethod
    async def search(
        self,
        collection: str,
        query: str,
        top_k: int = 5,
    ) -> list[dict]:
        """Search for similar documents."""
        pass
```

### **Blob Storage Provider**

```python
from abc import ABC, abstractmethod

class BlobStorageProvider(ABC):
    @abstractmethod
    async def download(self, url: str) -> bytes:
        """Download a file from blob storage."""
        pass

    @abstractmethod
    async def upload(self, path: str, data: bytes) -> str:
        """Upload a file to blob storage."""
        pass
```

---

## 🗃️ **Database Schema**

### **PostgreSQL Tables**


| **Table**       | **Purpose**                      | **Key Fields**                                                                |
| --------------- | -------------------------------- | ----------------------------------------------------------------------------- |
| `calls`         | Metadata for each call           | `id`, `customer_id`, `agent_id`, `start_time`, `end_time`, `status`, `source` |
| `call_segments` | Structured conversation segments | `id`, `call_id`, `speaker`, `timestamp`, `text`, `emotion`, `intent`          |
| `scores`        | Evaluation results               | `id`, `call_id`, `agent_type`, `score`, `details`, `confidence`               |
| `final_scores`  | Aggregated call health score     | `id`, `call_id`, `total_score`, `category`, `needs_review`, `reviewed_by`     |
| `policies`      | Bank policies for RAG            | `id`, `title`, `content`, `embedding`, `metadata`                             |
| `users`         | System users (QA team, admins)   | `id`, `name`, `role`, `email`                                                 |
| `audit_logs`    | Track all system actions         | `id`, `user_id`, `action`, `timestamp`, `metadata`                            |


### **Redis Keys**


| **Key**             | **Purpose**                      | **TTL**  |
| ------------------- | -------------------------------- | -------- |
| `call:{id}:status`  | Real-time call processing status | 1 hour   |
| `user:{id}:session` | User session data                | 24 hours |
| `cache:policy:{id}` | Cached policy embeddings         | 1 day    |


### **Vector DB Collections**


| **Collection**     | **Purpose**                         | **Fields**                                        |
| ------------------ | ----------------------------------- | ------------------------------------------------- |
| `policies`         | Bank policies for RAG               | `id`, `title`, `content`, `embedding`, `metadata` |
| `faqs`             | Frequently asked questions          | `id`, `question`, `answer`, `embedding`           |
| `call_transcripts` | Historical transcripts for analysis | `call_id`, `text`, `embedding`, `timestamp`       |


### **Blob Storage Buckets**


| **Bucket**        | **Purpose**                      | **File Types**  |
| ----------------- | -------------------------------- | --------------- |
| `audio-raw`       | Original call recordings         | `.wav`, `.mp3`  |
| `audio-processed` | Noise-reduced/standardized audio | `.wav` (16kHz)  |
| `transcripts`     | STT outputs                      | `.json`, `.txt` |
| `exports`         | Reports and dashboards           | `.csv`, `.pdf`  |


---

## 📡 **Kafka Events**

### **Event Models**

```python
from pydantic import BaseModel
from datetime import datetime
from typing import Literal, Optional, List
from app.conversation.models import ConversationSegment

# Ingestion Events
class AudioReceivedEvent(BaseModel):
    call_id: str
    audio_url: str
    source: str
    timestamp: datetime
    metadata: dict

class AudioProcessedEvent(BaseModel):
    call_id: str
    processed_audio_url: str
    status: Literal["SUCCESS", "FAILED"]
    error: Optional[str] = None

# Speech Events
class TranscriptReadyEvent(BaseModel):
    call_id: str
    transcript: str
    segments: List[ConversationSegment]
    language: str
    confidence: float

# Agent Events
class AgentResultEvent(BaseModel):
    call_id: str
    agent_type: Literal["policy", "fact_check", "sentiment", "compliance", "hallucination"]
    score: float
    details: dict
    confidence: float

# Evaluation Events
class EvaluationCompleteEvent(BaseModel):
    call_id: str
    total_score: float
    category: Literal["CRITICAL", "MINOR", "FINE"]
    agent_scores: dict
    needs_review: bool
    notes: Optional[str] = None

# Dashboard Events
class DashboardUpdateEvent(BaseModel):
    call_id: str
    metrics: dict
    kpis: dict
```

### **Kafka Topics**


| **Topic**             | **Producer**      | **Consumer**         | **Event Type**            |
| --------------------- | ----------------- | -------------------- | ------------------------- |
| `audio-received`      | Ingestion Service | Speech Worker        | `AudioReceivedEvent`      |
| `audio-processed`     | Speech Worker     | Conversation Service | `AudioProcessedEvent`     |
| `transcript-ready`    | Speech Worker     | Agent Worker         | `TranscriptReadyEvent`    |
| `agent-results`       | Agent Worker      | Evaluation Worker    | `AgentResultEvent`        |
| `evaluation-complete` | Evaluation Worker | Dashboard Worker     | `EvaluationCompleteEvent` |
| `dashboard-updates`   | Evaluation Worker | Dashboard API        | `DashboardUpdateEvent`    |


---

## 🚀 **Development Roadmap**


| **Phase**            | **Sprint** | **Goal**                                         | **Tasks**                                                                         | **Deliverables**                                            |
| -------------------- | ---------- | ------------------------------------------------ | --------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **1. MVP**           | 1          | Set up project skeleton and core infrastructure. | - Finalize folder structure. - Set up FastAPI + Docker. - Define Pydantic models. | `voice_qa_platform/` repo with `app/`, `tests/`, `docker/`. |
|                      | 2          | Implement Ingestion + Speech modules.            | - Add `ingestion/` (Azure Blob/S3 adapters). - Add `speech/` (Deepgram provider). | Working `/calls/upload` endpoint.                           |
|                      | 3          | Add Conversation + Basic Agent (Summary).        | - Implement `conversation/` segmenter. - Add `agents/summary/`.                   | Transcripts are generated and summarized.                   |
| **2. AI Evaluation** | 4          | Add Policy and Fact Check Agents.                | - Implement `agents/policy/` and `agents/fact_check/`. - Integrate with LLM.      | Agents produce scores for calls.                            |
|                      | 5          | Add Sentiment and Compliance Agents.             | - Implement `agents/sentiment/` and `agents/compliance/`.                         | Full agent suite with individual scores.                    |
| **3. Knowledge**     | 6          | Set up Vector DB + RAG.                          | - Add `knowledge/` (Milvus/Pinecone). - Implement policy loading.                 | Agents can query bank policies.                             |
|                      | 7          | Integrate Knowledge with Agents.                 | - Update agents to use `KnowledgeService`. - Add caching for policies.            | Agents use RAG for fact-checking.                           |
| **4. Streaming**     | 8          | Add Kafka for async processing.                  | - Set up Kafka locally. - Implement `workers/` (speech, agent, evaluation).       | Real-time processing pipeline.                              |
|                      | 9          | Add WebSocket for live calls.                    | - Implement `/calls/stream` endpoint. - Add WebSocket handler.                    | Live call analysis.                                         |
| **5. Enterprise**    | 10         | Add 3rd-party integrations (S3, Genesys).        | - Implement `integrations/storage/` and `integrations/telephony/`.                | Connect to JPMorgan’s data sources.                         |
|                      | 11         | Deploy to Kubernetes.                            | - Dockerize all services. - Set up Helm charts. - Deploy to EKS/AKS.              | Production-ready deployment.                                |


---

## 🎯 **Next Steps**

1. **Validate Architecture**: Confirm the high-level design and module responsibilities.
2. **Finalize Folder Structure**: Approve or adjust the proposed directory layout.
3. **Define Core Interfaces**: Review and refine the provider interfaces (STT, LLM, Vector Store).
4. **Draft Database Schema**: Ensure all required fields and relationships are captured.
5. **Prioritize First Module**: Decide whether to start with **Ingestion**, **Speech**, or **API**.

---

## 💡 **Key Design Principles**

1. **Decoupling**: Modules communicate via **events (Kafka)** and **interfaces**, not direct calls.
2. **Scalability**: Use **Kubernetes** for orchestration and **Kafka** for event-driven processing.
3. **Flexibility**: Abstract providers (STT, LLM, Vector DB) to allow **easy swapping** of vendors.
4. **Compliance**: Ensure **data residency** (on-premises/private cloud) and **audit trails** for all actions.
5. **Observability**: Implement **logging (Loki)**, **metrics (Prometheus)**, and **tracing** from day one.