# AETHER AI — Sovereign Private Intelligence Ecosystem

**Repository:** `kishanbishwakarma0/AETHER-AI`  
**Developer:** Kishan Bishwakarma  
**Live Website:** https://aether-kishan.vercel.app  
**Visibility:** Public

##  Repository Structure

```text
AETHER-AI/
│
├── backend/                 # Backend API and AI orchestration
│
├── frontend/                # Next.js frontend application
│
├── infrastructure/
│   └── database/             # Database schema and configurations
│
├── models/                   # AI/ML model implementations
│
├── tests/                    # Automated testing suite
│
├── .gitignore
├── README.md
├── app.py                    # Hugging Face Spaces entry point
├── pytest.ini                # Pytest configuration
└── requirements.txt          # Python dependencies
```

##  Project Overview

AETHER AI is a **Sovereign Private Intelligence Ecosystem** — an AI-powered workspace designed to provide private knowledge management, intelligent research, persistent memory, and multi-agent reasoning.

It combines Retrieval-Augmented Generation (RAG), hybrid search, vector databases, persistent memory, and multi-agent orchestration into a unified AI platform.

### Key Technologies

- **Backend:** Python, FastAPI
- **Frontend:** Next.js, WebGL, GLSL
- **Database:** PostgreSQL 17, Supabase, pgvector
- **Local LLM:** Ollama (Llama 3.2:3B)
- **Cloud LLM:** Groq
- **Embeddings:** BAAI/bge-small-en-v1.5
- **Deployment:** Vercel, Hugging Face Spaces

##  Core Capabilities

### 1. Sovereign Local Inference
- Local AI inference using Ollama.
- Keeps sensitive documents on local hardware during local inference.
- Extractive fallback when the local model is unavailable.
- Optional cloud inference through Groq.

### 2. Hybrid Vector + Lexical Retrieval
- 384-dimensional dense embeddings.
- PostgreSQL pgvector for semantic similarity search.
- Full-text lexical retrieval.
- Reciprocal Rank Fusion (RRF) with k = 60.
- Improved retrieval relevance through hybrid ranking.

### 3. Multi-Agent Orchestration
Three-stage research pipeline:

- **Planner:** Breaks complex queries into smaller tasks.
- **Researcher:** Retrieves relevant information and evidence.
- **Evidence Verifier:** Evaluates retrieved evidence and applies confidence thresholds.

### 4. Persistent Memory Graph
- Long-term contextual memory.
- Project, fact, preference, and entity categorization.
- Memory deduplication.
- Persistent storage using PostgreSQL.

### 5. Spatial Command Deck UI

The frontend includes:

| Section | Function |
|---|---|
| Portal (`/`) | Interactive GLSL raymarched core and system telemetry |
| Workspace (`/workspace`) | AI chat, document-scoped RAG, streaming responses and citations |
| Research (`/research`) | Multi-query research and evidence retrieval |
| Benchmarks (`/benchmarks`) | Retrieval performance and evaluation metrics |

### 6. Research & Benchmarking
- Retrieval latency measurement.
- Cosine similarity evaluation.
- RRF ranking analysis.
- Hallucination gate pass-rate measurement.
- Multi-query evaluation suite.

##  System Architecture

```text
                USER
                  |
                  v
          NEXT.JS FRONTEND
                  |
                  v
             FASTAPI
                  |
          AI ORCHESTRATION
                  |
        +---------+---------+
        |         |         |
        v         v         v
      PLANNER  RETRIEVER  MEMORY
        |         |         |
        |     +---+----+    |
        |     |        |    |
        |     v        v    |
        |  VECTOR   LEXICAL  |
        |  SEARCH   SEARCH   |
        |     |        |    |
        |     +---+----+     |
        |         |          |
        |        RRF         |
        |         |          |
        v         v          v
     RESEARCHER  EVIDENCE   POSTGRESQL
        |       VERIFIER   + PGVECTOR
        |
        v
    LLM INFERENCE
        |
     +--+--+
     |     |
     v     v
   OLLAMA  GROQ
     |     |
     +--+--+
        |
        v
   FINAL RESPONSE
        |
        v
   USER WORKSPACE
```

##  Deployment

- **Frontend:** Vercel
- **Backend:** Hugging Face Spaces
- **Database:** Supabase PostgreSQL with pgvector

**Live Application:** https://aether-kishan.vercel.app

##  Project Vision

AETHER AI aims to move beyond traditional AI chatbots by combining private knowledge retrieval, persistent contextual memory, multi-agent research, and intelligent reasoning in one integrated platform.

The long-term vision is to build a personal intelligence system that understands context, learns from accumulated knowledge, and assists with complex research and productivity workflows.

---

**Built by Kishan Bishwakarma**  
*Engineering a more intelligent, private, and autonomous digital future.*
