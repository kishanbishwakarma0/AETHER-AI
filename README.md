---
title: Aether Ai Backend
emoji: ⚡
colorFrom: indigo
colorTo: blue
sdk: gradio
sdk_version: "5.23.0"
python_version: "3.11"
app_file: app.py
pinned: false
---

# ÆTHER AI — Sovereign Private Intelligence Ecosystem

> **Air-gapped, full-stack Retrieval-Augmented Generation (RAG) and Multi-Agent Research Platform** built with **FastAPI**, **PostgreSQL 17 (`pgvector`)**, **Local Ollama (`llama3.2:3b`)**, and **Next.js (WebGL / GLSL Spatial UI)**.

---

## Key Capabilities

- **Sovereign Local Inference:** Runs locally via **Ollama (`llama3.2:3b`)** with an extractive fallback path—keeping sensitive PDFs, resumes, and research documents on local hardware without external API egress.
- **Hybrid Vector + Lexical Retrieval (RRF):** Fuses **384-dimensional dense embeddings (`BAAI/bge-small-en-v1.5`)** in PostgreSQL `pgvector` with full-text lexical ranking via **Reciprocal Rank Fusion ($k = 60$)**.
- **Multi-Agent Orchestration & Evidence Gate:** Decomposes queries across **Planner → Researcher → Evidence Verifier** stages, enforcing a configurable similarity confidence threshold to block out-of-domain hallucinations.
- **Deduplicated Persistent Memory Graph:** Extracts, categorizes (`project`, `fact`, `preference`, `entity`), and deduplicates long-term user/project context in PostgreSQL.
- **Spatial Command Deck UI:**
  - **Portal (`/`):** Interactive GLSL raymarched core (`LusionStage`), Lenis smooth scrolling, magnetic cursor, and live kernel telemetry probes.
  - **Workspace (`/workspace`):** Real-time SSE token streaming, document-scoped filtering, collapsible citations with similarity bars, quick prompt chips, and `.md` session export.
  - **Research & Benchmark Lab (`/research` & `/benchmarks`):** Live multi-query evaluation suite measuring retrieval latency, cosine similarity, RRF scores, and hallucination gate pass rates.

---

## System Architecture

```mermaid
flowchart LR
    UI["Next.js Sovereign UI\n(/, /workspace, /research)"] -->|SSE Stream / REST| API["FastAPI Orchestrator\n(:8001)"]
    API --> Planner["Planner & Researcher Agents"]
    Planner --> PG[("PostgreSQL 17 + pgvector\n(:5433 / aether_db)")]
    PG -->|Top-K Chunks + Memories| Verifier["Evidence Confidence Gate"]
    Verifier -->|Grounded Context| LLM["Local Ollama Runtime\n(llama3.2:3b · :11434)"]
    LLM -->|Citation-Locked Stream| UI