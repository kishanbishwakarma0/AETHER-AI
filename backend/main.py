from __future__ import annotations

import asyncio
import io
import json
import os
import re
import time
from contextlib import asynccontextmanager
from typing import AsyncGenerator

import psycopg
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pgvector.psycopg import register_vector
from pydantic import BaseModel, Field
from pypdf import PdfReader

from models.aether_embed.embedder import AetherEmbedder
from models.aether_lm.inference import AetherLMGenerator

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgre@localhost:5433/aether_db",
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    AetherEmbedder.get_instance()
    AetherLMGenerator.get_instance()
    yield


app = FastAPI(
    title="AETHER AI Sovereign Intelligence API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------


class MemoryCreate(BaseModel):
    category: str = Field(default="general", max_length=64)
    content: str = Field(..., min_length=3, max_length=2000)
    source: str | None = Field(default="operator")
    confidence: float = Field(default=0.95, ge=0.0, le=1.0)


class ChatRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4000)
    use_rag: bool = True
    use_memory: bool = True
    top_k: int = Field(default=5, ge=1, le=20)
    confidence_threshold: float = Field(default=0.35, ge=0.0, le=1.0)


class BenchmarkRequest(BaseModel):
    queries: list[str] = Field(
        default_factory=lambda: [
            "What is the architecture of Internet of Things?",
            "Explain wireless sensor networks and Zigbee protocol",
            "What are the main challenges in IoT security and privacy?",
            "How does MQTT differ from HTTP in constrained devices?",
            "What is the capital city of Mars in 1850?",
        ]
    )
    top_k: int = Field(default=5, ge=1, le=20)
    confidence_threshold: float = Field(default=0.45, ge=0.0, le=1.0)


# ---------------------------------------------------------------------------
# Text Chunking Helper
# ---------------------------------------------------------------------------


def chunk_text(text: str, chunk_size: int = 850, overlap: int = 150) -> list[str]:
    cleaned = re.sub(r"\s+", " ", text).strip()
    if len(cleaned) < 100:
        return []

    chunks: list[str] = []
    start = 0
    length = len(cleaned)

    while start < length:
        end = min(start + chunk_size, length)
        if end < length:
            period_idx = cleaned.rfind(". ", start + int(chunk_size * 0.6), end)
            if period_idx != -1:
                end = period_idx + 1

        piece = cleaned[start:end].strip()
        if len(piece) >= 100:
            chunks.append(piece)

        if end >= length:
            break
        start = max(end - overlap, start + 1)

    return chunks


# ---------------------------------------------------------------------------
# Core System Routes
# ---------------------------------------------------------------------------


@app.get("/")
def root() -> dict:
    return {
        "platform": "AETHER AI",
        "status": "online",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health")
def health_check() -> dict:
    db_ok = False
    try:
        with psycopg.connect(DATABASE_URL) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1;")
                db_ok = cur.fetchone()[0] == 1
    except Exception:
        db_ok = False

    lm_gen = AetherLMGenerator.get_instance()
    return {
        "status": "healthy" if db_ok else "degraded",
        "database": "connected" if db_ok else "unreachable",
        "embedder": "BAAI/bge-small-en-v1.5 (384d)",
        "aether_lm_checkpoint": "loaded" if lm_gen.ready else "extractive_fallback",
    }


# ---------------------------------------------------------------------------
# Knowledge Engine (Document Ingestion & Listing)
# ---------------------------------------------------------------------------


@app.get("/api/documents")
def list_documents() -> list[dict]:
    with psycopg.connect(DATABASE_URL) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT d.id::text, d.filename, d.mime_type, d.page_count,
                       COUNT(c.id) AS chunk_count, d.created_at
                FROM documents d
                LEFT JOIN chunks c ON c.document_id = d.id
                GROUP BY d.id
                ORDER BY d.created_at DESC;
                """
            )
            rows = cur.fetchall()

    return [
        {
            "id": r[0],
            "filename": r[1],
            "mime_type": r[2],
            "page_count": r[3],
            "chunk_count": r[4],
            "created_at": r[5].isoformat() if r[5] else "",
        }
        for r in rows
    ]


@app.post("/api/documents/upload")
async def upload_document(file: UploadFile = File(...)) -> dict:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    filename = file.filename
    mime_type = file.content_type or "application/octet-stream"
    ext = os.path.splitext(filename)[1].lower()

    page_chunks: list[tuple[int, str]] = []
    page_count = 1

    if ext == ".pdf":
        reader = PdfReader(io.BytesIO(raw_bytes))
        page_count = len(reader.pages)
        for page_idx, page in enumerate(reader.pages, start=1):
            page_text = page.extract_text() or ""
            for ch in chunk_text(page_text):
                page_chunks.append((page_idx, ch))
    elif ext in {".txt", ".md", ".csv"}:
        decoded = raw_bytes.decode("utf-8", errors="ignore")
        for ch in chunk_text(decoded):
            page_chunks.append((1, ch))
    else:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload .pdf, .txt, .md, or .csv.",
        )

    if not page_chunks:
        raise HTTPException(
            status_code=422,
            detail="No substantial text paragraphs (>=100 chars) could be extracted.",
        )

    embedder = AetherEmbedder.get_instance()
    texts = [item[1] for item in page_chunks]
    vectors = embedder.encode(texts)

    with psycopg.connect(DATABASE_URL) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id FROM documents WHERE filename = %s LIMIT 1;",
                (filename,),
            )
            if cur.fetchone():
                raise HTTPException(
                    status_code=409,
                    detail=f"'{filename}' is already indexed in your Knowledge Base.",
                )

            cur.execute(
                """
                INSERT INTO documents (filename, mime_type, page_count)
                VALUES (%s, %s, %s)
                RETURNING id::text;
                """,
                (filename, mime_type, page_count),
            )
            doc_id = cur.fetchone()[0]

            records = [
                (doc_id, idx, page_num, content, vec)
                for idx, ((page_num, content), vec) in enumerate(zip(page_chunks, vectors))
            ]
            cur.executemany(
                """
                INSERT INTO chunks (document_id, chunk_index, page_number, content, embedding)
                VALUES (%s, %s, %s, %s, %s::vector);
                """,
                records,
            )
        conn.commit()

    return {
        "id": doc_id,
        "filename": filename,
        "page_count": page_count,
        "chunk_count": len(page_chunks),
    }

@app.delete("/api/documents/{document_id}")
def delete_document(document_id: str) -> dict:
    with psycopg.connect(DATABASE_URL) as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM chunks WHERE document_id = %s::uuid;", (document_id,))
            cur.execute(
                "DELETE FROM documents WHERE id = %s::uuid RETURNING id::text;",
                (document_id,),
            )
            deleted = cur.fetchone()
        conn.commit()

    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"deleted": deleted[0]}

# ---------------------------------------------------------------------------
# Persistent Memory Graph
# ---------------------------------------------------------------------------


@app.get("/api/memories")
def list_memories() -> list[dict]:
    with psycopg.connect(DATABASE_URL) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id::text, category, content, source, confidence
                FROM memories
                ORDER BY updated_at DESC, created_at DESC
                LIMIT 50;
                """
            )
            rows = cur.fetchall()

    return [
        {
            "id": r[0],
            "category": r[1],
            "content": r[2],
            "source": r[3],
            "confidence": float(r[4]),
        }
        for r in rows
    ]


@app.post("/api/memories")
def create_memory(item: MemoryCreate) -> dict:
    embedder = AetherEmbedder.get_instance()
    vec = embedder.encode_query(item.content)

    with psycopg.connect(DATABASE_URL) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            # Semantic deduplication check (cosine similarity > 0.92)
            cur.execute(
                """
                SELECT id::text, 1 - (embedding <=> %s::vector) AS sim
                FROM memories
                ORDER BY embedding <=> %s::vector
                LIMIT 1;
                """,
                (vec, vec),
            )
            existing = cur.fetchone()
            if existing and float(existing[1]) > 0.92:
                cur.execute(
                    """
                    UPDATE memories
                    SET content = %s, category = %s, confidence = %s, updated_at = NOW()
                    WHERE id = %s::uuid
                    RETURNING id::text;
                    """,
                    (item.content, item.category, item.confidence, existing[0]),
                )
                mem_id = cur.fetchone()[0]
            else:
                cur.execute(
                    """
                    INSERT INTO memories (category, content, source, confidence, embedding)
                    VALUES (%s, %s, %s, %s, %s::vector)
                    RETURNING id::text;
                    """,
                    (item.category, item.content, item.source, item.confidence, vec),
                )
                mem_id = cur.fetchone()[0]
        conn.commit()

    return {"id": mem_id, "status": "stored"}


@app.delete("/api/memories/{memory_id}")
def delete_memory(memory_id: str) -> dict:
    with psycopg.connect(DATABASE_URL) as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM memories WHERE id = %s::uuid;", (memory_id,))
        conn.commit()
    return {"deleted": memory_id}


# ---------------------------------------------------------------------------
# Hybrid Retrieval & SSE Streaming Multi-Agent Chat
# ---------------------------------------------------------------------------


def retrieve_hybrid_chunks(query: str, top_k: int) -> list[dict]:
    embedder = AetherEmbedder.get_instance()
    q_vec = embedder.encode_query(query)

    with psycopg.connect(DATABASE_URL) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute(
                """
                WITH dense AS (
                    SELECT id, document_id, page_number, content,
                           1 - (embedding <=> %s::vector) AS cosine_sim,
                           ROW_NUMBER() OVER (ORDER BY embedding <=> %s::vector) AS r_dense
                    FROM chunks
                    ORDER BY embedding <=> %s::vector
                    LIMIT 25
                ),
                lexical AS (
                    SELECT id,
                           ROW_NUMBER() OVER (
                               ORDER BY ts_rank_cd(to_tsvector('english', content), plainto_tsquery('english', %s)) DESC
                           ) AS r_lex
                    FROM chunks
                    WHERE to_tsvector('english', content) @@ plainto_tsquery('english', %s)
                    LIMIT 25
                )
                SELECT d.id::text, d.document_id::text, doc.filename, d.page_number,
                       d.content, d.cosine_sim,
                       (1.0 / (60 + d.r_dense)) + COALESCE(1.0 / (60 + l.r_lex), 0.0) AS rrf_score
                FROM dense d
                JOIN documents doc ON doc.id = d.document_id
                LEFT JOIN lexical l ON l.id = d.id
                ORDER BY rrf_score DESC
                LIMIT %s;
                """,
                (q_vec, q_vec, q_vec, query, query, top_k),
            )
            rows = cur.fetchall()

    return [
        {
            "chunk_id": r[0],
            "document_id": r[1],
            "filename": r[2],
            "page": r[3],
            "content": r[4],
            "similarity": round(float(r[5]), 4),
            "rrf_score": round(float(r[6]), 5),
        }
        for r in rows
    ]


def retrieve_relevant_memories(query: str, limit: int = 3) -> list[dict]:
    embedder = AetherEmbedder.get_instance()
    q_vec = embedder.encode_query(query)

    with psycopg.connect(DATABASE_URL) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id::text, category, content, confidence,
                       1 - (embedding <=> %s::vector) AS sim
                FROM memories
                ORDER BY embedding <=> %s::vector
                LIMIT %s;
                """,
                (q_vec, q_vec, limit),
            )
            rows = cur.fetchall()

    return [
        {
            "id": r[0],
            "category": r[1],
            "content": r[2],
            "confidence": float(r[3]),
        }
        for r in rows
        if float(r[4]) >= 0.40
    ]


def sse_pack(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@app.post("/api/chat/stream")
async def stream_chat(req: ChatRequest) -> StreamingResponse:
    async def event_generator() -> AsyncGenerator[str, None]:
        # 1. Planner Agent
        yield sse_pack(
            "agent",
            {
                "agent": "Planner",
                "status": "Decomposing objective & routing retrieval tools",
            },
        )
        await asyncio.sleep(0.08)

        # Auto-capture explicit memory instructions
        memory_saved = False
        lower_q = req.query.strip().lower()
        if req.use_memory and (
            lower_q.startswith("remember ")
            or lower_q.startswith("remember that ")
            or lower_q.startswith("note that ")
        ):
            fact = re.sub(r"^(remember that|remember|note that)\s+", "", req.query.strip(), flags=re.I)
            if len(fact) >= 4:
                create_memory(MemoryCreate(category="operator_note", content=fact, confidence=0.98))
                memory_saved = True
                yield sse_pack("memory_updated", {"saved": fact})

        # 2. Researcher Agent (Hybrid RAG + Memory Graph)
        citations: list[dict] = []
        memories: list[dict] = []

        if req.use_rag:
            citations = retrieve_hybrid_chunks(req.query, req.top_k)
        if req.use_memory:
            memories = retrieve_relevant_memories(req.query, limit=3)

        yield sse_pack(
            "agent",
            {
                "agent": "Researcher",
                "status": f"Retrieved {len(citations)} hybrid pgvector chunks & {len(memories)} memories",
            },
        )
        if citations:
            yield sse_pack("citations", {"items": citations})
        if memories:
            yield sse_pack("memory", {"items": memories})

        await asyncio.sleep(0.08)

        # 3. Verifier Agent (Confidence Gate)
        top_sim = citations[0]["similarity"] if citations else 0.0
        grounded = top_sim >= req.confidence_threshold

        yield sse_pack(
            "agent",
            {
                "agent": "Verifier",
                "status": f"Evidence confidence={top_sim:.2f} (threshold={req.confidence_threshold:.2f})",
            },
        )
        await asyncio.sleep(0.06)

        # 4. Synthesis Engine (AETHER-LM Checkpoint or Grounded Synthesis)
        if memory_saved and not grounded:
            synthesis = "Fact committed to your persistent Memory Graph with semantic deduplication."
        elif req.use_rag and grounded and citations:
            lm_gen = AetherLMGenerator.get_instance()
            lm_text = lm_gen.generate_grounded(req.query, [c["content"] for c in citations])

            if lm_text:
                synthesis = (
                    f"{lm_text}\n\n"
                    f"[Synthesized via AETHER-LM across {len(citations)} verified pgvector sources]"
                )
            else:
                excerpts = "\n\n".join(
                    f"• [{c['filename']}, p.{c['page']}] {c['content'].strip()}"
                    for c in citations[:3]
                )
                mem_prefix = ""
                if memories:
                    mem_notes = "; ".join(m["content"] for m in memories)
                    mem_prefix = f"Active Memory Context: {mem_notes}\n\n"

                synthesis = (
                    f"{mem_prefix}Grounded findings from your private knowledge base:\n\n"
                    f"{excerpts}"
                )
        elif memories:
            mem_lines = "\n".join(f"• [{m['category']}] {m['content']}" for m in memories)
            synthesis = f"Retrieved from your persistent Memory Graph:\n\n{mem_lines}"
        else:
            synthesis = (
                f"Insufficient grounded evidence in your private Knowledge Base "
                f"(max similarity {top_sim:.2f} < threshold {req.confidence_threshold:.2f}). "
                f"Upload relevant domain documents or lower the confidence threshold to proceed."
            )

        # Stream tokens cleanly
        words = synthesis.split(" ")
        for i, word in enumerate(words):
            token = word if i == 0 else f" {word}"
            yield sse_pack("token", {"text": token})
            await asyncio.sleep(0.015)

        yield sse_pack("done", {"grounded": grounded})

    return StreamingResponse(event_generator(), media_type="text/event-stream")


# ---------------------------------------------------------------------------
# Research & Evaluation Benchmark Suite
# ---------------------------------------------------------------------------


@app.post("/api/research/benchmark")
def run_research_benchmark(req: BenchmarkRequest) -> dict:
    embedder = AetherEmbedder.get_instance()
    results = []
    latencies_ms = []
    similarities = []
    grounded_count = 0

    with psycopg.connect(DATABASE_URL) as conn:
        register_vector(conn)
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM documents;")
            doc_count = cur.fetchone()[0]
            cur.execute("SELECT COUNT(*) FROM chunks;")
            chunk_count = cur.fetchone()[0]

            for q in req.queries:
                q_clean = q.strip()
                if not q_clean:
                    continue

                t0 = time.perf_counter()
                q_vec = embedder.encode_query(q_clean)

                cur.execute(
                    """
                    WITH dense AS (
                        SELECT id, document_id, page_number, content,
                               1 - (embedding <=> %s::vector) AS cosine_sim,
                               ROW_NUMBER() OVER (ORDER BY embedding <=> %s::vector) AS r_dense
                        FROM chunks
                        ORDER BY embedding <=> %s::vector
                        LIMIT 20
                    ),
                    lexical AS (
                        SELECT id,
                               ROW_NUMBER() OVER (
                                   ORDER BY ts_rank_cd(to_tsvector('english', content), plainto_tsquery('english', %s)) DESC
                               ) AS r_lex
                        FROM chunks
                        WHERE to_tsvector('english', content) @@ plainto_tsquery('english', %s)
                        LIMIT 20
                    )
                    SELECT d.id, doc.filename, d.page_number, d.content, d.cosine_sim,
                           (1.0 / (60 + d.r_dense)) + COALESCE(1.0 / (60 + l.r_lex), 0.0) AS rrf_score
                    FROM dense d
                    JOIN documents doc ON doc.id = d.document_id
                    LEFT JOIN lexical l ON l.id = d.id
                    ORDER BY rrf_score DESC
                    LIMIT %s;
                    """,
                    (q_vec, q_vec, q_vec, q_clean, q_clean, req.top_k),
                )
                rows = cur.fetchall()
                elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
                latencies_ms.append(elapsed_ms)

                top_sim = round(float(rows[0][4]), 4) if rows else 0.0
                top_rrf = round(float(rows[0][5]), 5) if rows else 0.0
                passed = top_sim >= req.confidence_threshold
                if passed:
                    grounded_count += 1
                similarities.append(top_sim)

                results.append(
                    {
                        "query": q_clean,
                        "latency_ms": elapsed_ms,
                        "top_similarity": top_sim,
                        "top_rrf": top_rrf,
                        "grounded": passed,
                        "top_source": f"{rows[0][1]} (p.{rows[0][2]})" if rows else "None",
                        "snippet": rows[0][3][:180] if rows else "",
                    }
                )

    total = len(results)
    return {
        "corpus": {
            "documents": doc_count,
            "chunks": chunk_count,
            "embedding_dim": embedder.dim,
            "index_type": "pgvector HNSW + PostgreSQL GIN tsvector (RRF k=60)",
        },
        "summary": {
            "queries_evaluated": total,
            "avg_latency_ms": round(sum(latencies_ms) / total, 2) if total else 0.0,
            "p95_latency_ms": round(sorted(latencies_ms)[int(0.95 * (total - 1))], 2) if total else 0.0,
            "mean_top_similarity": round(sum(similarities) / total, 4) if total else 0.0,
            "grounded_pass_rate": round((grounded_count / total) * 100, 1) if total else 0.0,
        },
        "results": results,
    }