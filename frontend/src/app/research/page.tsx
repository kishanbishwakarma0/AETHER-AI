"use client";

import React, { useState } from "react";
import Link from "next/link";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8001";

interface BenchmarkRow {
  query: string;
  latency_ms: number;
  top_similarity: number;
  top_rrf: number;
  grounded: boolean;
  top_source: string;
  snippet: string;
}

interface BenchmarkResponse {
  corpus: {
    documents: number;
    chunks: number;
    embedding_dim: number;
    index_type: string;
  };
  summary: {
    queries_evaluated: number;
    avg_latency_ms: number;
    p95_latency_ms: number;
    mean_top_similarity: number;
    grounded_pass_rate: number;
  };
  results: BenchmarkRow[];
}

const PRESET_SUITES: Record<string, { label: string; queries: string[] }> = {
  resume: {
    label: "RESUME & PROFILE AUDIT",
    queries: [
      "What is the candidate's full name, CGPA, and university?",
      "List all programming languages, frameworks, and technical skills",
      "Describe the CNN Room Blueprint to 3D Model Generator project",
      "What certifications and hackathon achievements are listed?",
      "What is the quantum teleportation protocol on Neptune?",
    ],
  },
  iot: {
    label: "IOT & SYSTEMS CORPUS",
    queries: [
      "What is the architecture of Internet of Things?",
      "Explain wireless sensor networks and Zigbee protocol",
      "What are the main challenges in IoT security and privacy?",
      "How does MQTT differ from HTTP in constrained devices?",
      "What is the capital city of Mars in 1850?",
    ],
  },
  adversarial: {
    label: "HALLUCINATION GATE STRESS",
    queries: [
      "Summarize the primary technical experience in the indexed documents",
      "What is the secret launch code for Project Apollo 99?",
      "Extract contact email and GitHub profile handle",
      "Who won the 2099 intergalactic chess championship?",
    ],
  },
};

export default function ResearchBenchmarkPage() {
  const [activePreset, setActivePreset] = useState<string>("resume");
  const [queryText, setQueryText] = useState(
    PRESET_SUITES.resume.queries.join("\n")
  );
  const [topK, setTopK] = useState(5);
  const [threshold, setThreshold] = useState(0.35);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<BenchmarkResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedRow, setExpandedRow] = useState<number | null>(0);

  const selectPreset = (key: string) => {
    setActivePreset(key);
    setQueryText(PRESET_SUITES[key].queries.join("\n"));
  };

  const runBenchmark = async () => {
    setLoading(true);
    setError(null);
    const queries = queryText
      .split("\n")
      .map((q) => q.trim())
      .filter(Boolean);

    try {
      const res = await fetch(`${API_BASE}/api/research/benchmark`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          queries,
          top_k: topK,
          confidence_threshold: threshold,
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: BenchmarkResponse = await res.json();
      setReport(data);
      setExpandedRow(0);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Benchmark failed (${err.message}). Verify FastAPI is running on ${API_BASE}.`
          : "Benchmark failed."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleExportReport = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aether-benchmark-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative min-h-screen bg-[#030208] text-[#F4F7FB] selection:bg-[#00FFA3] selection:text-[#030208]">
      {/* Ambient Cyber Grid */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.12]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(0,255,163,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,255,163,0.12) 1px, transparent 1px)",
          backgroundSize: "38px 38px",
        }}
      />

      {/* Top Header */}
      <header className="relative z-10 flex items-center justify-between border-b border-white/10 bg-[#030208]/90 px-6 py-4 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="font-mono text-xs tracking-[0.22em] text-[#8E9BAE] uppercase transition-colors hover:text-[#00FFA3]"
          >
            ← Portal
          </Link>
          <span className="h-4 w-[1px] bg-white/10" />
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-[#00FFA3] animate-pulse" />
            <span className="font-display text-sm font-semibold tracking-[0.24em] uppercase">
              AETHER // RESEARCH &amp; BENCHMARK LAB
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {report && (
            <button
              onClick={handleExportReport}
              className="border border-white/15 bg-white/[0.03] px-3.5 py-1.5 font-mono text-[11px] tracking-[0.2em] text-[#8E9BAE] uppercase transition hover:border-[#00FFA3] hover:text-[#00FFA3]"
            >
              ↓ Export JSON
            </button>
          )}
          <Link
            href="/workspace"
            className="border border-[#00FFA3]/50 bg-[#00FFA3]/10 px-4 py-1.5 font-mono text-[11px] tracking-[0.2em] text-[#00FFA3] uppercase transition-colors hover:bg-[#00FFA3] hover:text-[#030208]"
          >
            Workspace ↗
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-8 p-6 lg:p-10">
        {/* Title & Architecture Overview */}
        <section className="border border-white/10 bg-[#070512]/85 p-6 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] tracking-[0.24em] text-[#00FFA3] uppercase">
              01 // Hybrid Retrieval &amp; Hallucination Guardrail Telemetry
            </p>
            <span className="border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 px-2.5 py-0.5 font-mono text-[10px] tracking-[0.2em] text-[#8B5CF6] uppercase">
              PGVECTOR HNSW + GIN RRF (K=60)
            </span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-wide text-[#F4F7FB]">
            Live pgvector RRF Evaluation Suite
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#8E9BAE]">
            Measure real-time dense cosine similarity (
            <code className="text-[#00FFA3]">BAAI/bge-small-en-v1.5</code>, 384-d) fused
            with PostgreSQL lexical ranking via Reciprocal Rank Fusion (
            <code className="text-[#8B5CF6]">k=60</code>). Out-of-domain queries below the
            confidence gate are automatically blocked to prevent hallucinated synthesis.
          </p>
        </section>

        {/* Benchmark Controls */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 border border-white/10 bg-[#070512]/85 p-6 backdrop-blur-md lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block font-mono text-[11px] tracking-[0.22em] text-[#8E9BAE] uppercase">
                Evaluation Query Suite (One Per Line)
              </label>

              {/* Preset Suite Switcher */}
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(PRESET_SUITES).map(([key, suite]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => selectPreset(key)}
                    className={`border px-2.5 py-1 font-mono text-[10px] tracking-[0.16em] uppercase transition ${
                      activePreset === key
                        ? "border-[#00FFA3] bg-[#00FFA3]/15 text-[#00FFA3]"
                        : "border-white/10 bg-white/[0.02] text-[#8E9BAE] hover:border-white/30"
                    }`}
                  >
                    {suite.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={6}
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              className="w-full border border-white/15 bg-black/60 p-3.5 font-mono text-xs leading-relaxed text-[#F4F7FB] focus:border-[#00FFA3] focus:outline-none"
            />
          </div>

          <div className="flex flex-col justify-between border border-white/10 bg-[#070512]/85 p-6 backdrop-blur-md lg:col-span-4">
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between font-mono text-[11px] tracking-[0.2em] uppercase">
                  <span className="text-[#8E9BAE]">Retrieval Top-K</span>
                  <span className="text-[#00FFA3]">{topK} CHUNKS</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={15}
                  value={topK}
                  onChange={(e) => setTopK(Number(e.target.value))}
                  className="mt-2 w-full accent-[#00FFA3]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between font-mono text-[11px] tracking-[0.2em] uppercase">
                  <span className="text-[#8E9BAE]">Confidence Gate</span>
                  <span className="text-[#FF4D6D]">{threshold.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.05}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="mt-2 w-full accent-[#FF4D6D]"
                />
                <p className="mt-1.5 font-mono text-[10px] text-[#8E9BAE]">
                  Queries below {threshold.toFixed(2)} trigger abstention guard.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={runBenchmark}
              className="mt-6 w-full bg-[#00FFA3] py-3 font-mono text-xs font-semibold tracking-[0.22em] text-[#030208] uppercase transition-all hover:brightness-110 disabled:opacity-40"
            >
              {loading ? "Running Evaluation..." : "Execute Benchmark →"}
            </button>
          </div>
        </section>

        {error && (
          <div className="border border-[#FF4D6D]/50 bg-[#FF4D6D]/10 p-4 font-mono text-xs text-[#FF4D6D]">
            {error}
          </div>
        )}

        {/* Metrics Summary Cards */}
        {report && (
          <>
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="border border-white/10 bg-[#0B081C]/90 p-5">
                <span className="font-mono text-[10px] tracking-[0.2em] text-[#8E9BAE] uppercase">
                  Indexed Corpus
                </span>
                <div className="mt-2 font-display text-2xl font-semibold text-[#F4F7FB]">
                  {report.corpus.chunks.toLocaleString()}{" "}
                  <span className="font-mono text-xs text-[#00FFA3]">CHUNKS</span>
                </div>
                <p className="mt-1 font-mono text-[10px] text-[#8E9BAE]">
                  {report.corpus.documents} Docs · {report.corpus.embedding_dim}d ·{" "}
                  {report.corpus.index_type}
                </p>
              </div>

              <div className="border border-white/10 bg-[#0B081C]/90 p-5">
                <span className="font-mono text-[10px] tracking-[0.2em] text-[#8E9BAE] uppercase">
                  Mean Retrieval Latency
                </span>
                <div className="mt-2 font-display text-2xl font-semibold text-[#00FFA3]">
                  {report.summary.avg_latency_ms}{" "}
                  <span className="font-mono text-xs">ms</span>
                </div>
                <p className="mt-1 font-mono text-[10px] text-[#8E9BAE]">
                  P95: {report.summary.p95_latency_ms} ms
                </p>
              </div>

              <div className="border border-white/10 bg-[#0B081C]/90 p-5">
                <span className="font-mono text-[10px] tracking-[0.2em] text-[#8E9BAE] uppercase">
                  Mean Cosine Sim
                </span>
                <div className="mt-2 font-display text-2xl font-semibold text-[#8B5CF6]">
                  {report.summary.mean_top_similarity.toFixed(3)}
                </div>
                <p className="mt-1 font-mono text-[10px] text-[#8E9BAE]">
                  RRF Hybrid Fusion
                </p>
              </div>

              <div className="border border-white/10 bg-[#0B081C]/90 p-5">
                <span className="font-mono text-[10px] tracking-[0.2em] text-[#8E9BAE] uppercase">
                  Grounded Pass Rate
                </span>
                <div className="mt-2 font-display text-2xl font-semibold text-[#F4F7FB]">
                  {report.summary.grounded_pass_rate}%
                </div>
                <p className="mt-1 font-mono text-[10px] text-[#8E9BAE]">
                  Gate ≥ {threshold.toFixed(2)} ({report.summary.queries_evaluated} queries)
                </p>
              </div>
            </section>

            {/* Detailed Evaluation Table */}
            <section className="overflow-hidden border border-white/10 bg-[#070512]/90">
              <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
                <span className="font-mono text-[11px] tracking-[0.22em] text-[#00FFA3] uppercase">
                  02 // Per-Query Telemetry Breakdown (Click Row to Inspect Chunk)
                </span>
                <span className="font-mono text-[10px] text-[#8E9BAE]">
                  {report.results.length} EVALUATED
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-white/[0.02] font-mono text-[10px] tracking-[0.18em] text-[#8E9BAE] uppercase">
                    <tr>
                      <th className="px-6 py-3.5">Evaluation Query</th>
                      <th className="px-4 py-3.5">Latency</th>
                      <th className="px-4 py-3.5">Cosine Sim</th>
                      <th className="px-4 py-3.5">RRF Score</th>
                      <th className="px-4 py-3.5">Gate Status</th>
                      <th className="px-6 py-3.5">Top Evidence Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {report.results.map((row, idx) => {
                      const isExpanded = expandedRow === idx;
                      const simPct = Math.min(
                        100,
                        Math.max(0, Math.round(row.top_similarity * 100))
                      );
                      return (
                        <React.Fragment key={idx}>
                          <tr
                            onClick={() =>
                              setExpandedRow(isExpanded ? null : idx)
                            }
                            className="cursor-pointer transition-colors hover:bg-white/[0.03]"
                          >
                            <td className="max-w-xs px-6 py-4 font-medium text-[#F4F7FB]">
                              <div>{row.query}</div>
                              <p className="mt-1 line-clamp-1 font-normal text-[11px] text-[#8E9BAE]">
                                {row.snippet}
                              </p>
                            </td>
                            <td className="px-4 py-4 font-mono text-[#00FFA3]">
                              {row.latency_ms} ms
                            </td>
                            <td className="px-4 py-4 font-mono">
                              <div className="flex items-center gap-2">
                                <span>{row.top_similarity.toFixed(3)}</span>
                                <div className="h-1.5 w-12 overflow-hidden bg-white/10">
                                  <div
                                    className={`h-full ${
                                      row.grounded
                                        ? "bg-[#00FFA3]"
                                        : "bg-[#FF4D6D]"
                                    }`}
                                    style={{ width: `${simPct}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-4 font-mono text-[#8B5CF6]">
                              {row.top_rrf.toFixed(4)}
                            </td>
                            <td className="px-4 py-4 font-mono">
                              <span
                                className={`border px-2 py-0.5 text-[10px] uppercase ${
                                  row.grounded
                                    ? "border-[#00FFA3]/40 bg-[#00FFA3]/10 text-[#00FFA3]"
                                    : "border-[#FF4D6D]/40 bg-[#FF4D6D]/10 text-[#FF4D6D]"
                                }`}
                              >
                                {row.grounded ? "Grounded" : "Blocked"}
                              </span>
                            </td>
                            <td className="px-6 py-4 font-mono text-[11px] text-[#8E9BAE]">
                              {row.top_source}
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-black/50">
                              <td colSpan={6} className="px-6 py-4">
                                <div className="border-l-2 border-[#00FFA3]/60 pl-4 font-mono text-[11px]">
                                  <div className="text-[#00FFA3]">
                                    RETRIEVED EVIDENCE SNIPPET // {row.top_source}
                                  </div>
                                  <p className="mt-1.5 font-sans text-xs leading-relaxed text-[#F4F7FB]/90">
                                    {row.snippet}
                                  </p>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}