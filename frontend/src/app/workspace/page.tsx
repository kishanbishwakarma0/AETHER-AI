"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001";

interface DocumentItem {
  id: string;
  filename: string;
  page_count: number;
  chunk_count: number;
  created_at?: string;
}

interface CitationItem {
  doc_id?: string;
  filename: string;
  page_number: number;
  similarity: number;
  content: string;
}

interface TraceStep {
  agent: string;
  timestamp: string;
  detail: string;
  status?: "active" | "done";
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: CitationItem[];
  latencyMs?: number;
  isStreaming?: boolean;
}

interface MemoryItem {
  id: string;
  category: string;
  content: string;
  confidence: number;
}

const QUICK_PROMPTS = [
  "Summarize the core profile, skills & key highlights",
  "Extract all technical projects, tools & architecture details",
  "List education, certifications & measurable achievements",
  "Identify strengths, gaps & key takeaways from the documents",
];
const CHAT_STORAGE_KEY = "aether_workspace_messages_v1";

function renderFormattedText(text: string) {
  const lines = text.split("\n");
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={idx} className="h-2.5" />;
    }

    // Horizontal rule (--- or ***)
    if (/^[-*_]{3,}$/.test(trimmed)) {
      return <hr key={idx} className="my-3 border-slate-800/90" />;
    }

    // Markdown headings (###, ##, #)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      return (
        <h3
          key={idx}
          className="mt-3 mb-1 font-mono text-xs font-bold tracking-wider text-cyan-300 uppercase"
        >
          {headingMatch[2].replace(/\*\*/g, "")}
        </h3>
      );
    }

    // Bullet points (-, *, +, •)
    const isBullet = /^[-*+•]\s+/.test(trimmed);
    const cleanLine = isBullet ? trimmed.replace(/^[-*+•]\s+/, "") : line;

    // Inline bold (**text**) and inline code (`code`)
    const parts = cleanLine.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, pIdx) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={pIdx} className="font-semibold text-emerald-300">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={pIdx}
            className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-xs text-cyan-300 border border-slate-700/70"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <span key={pIdx}>{part}</span>;
    });

    if (trimmed.startsWith("[Synthesized via")) {
      return (
        <div
          key={idx}
          className="mt-3 inline-flex items-center gap-2 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          {trimmed.replace(/^\[|\]$/g, "")}
        </div>
      );
    }

    if (isBullet) {
      return (
        <div key={idx} className="flex items-start gap-2.5 pl-1 my-1">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400/80" />
          <p className="text-sm leading-relaxed text-slate-200">{parts}</p>
        </div>
      );
    }

    return (
      <p key={idx} className="text-sm leading-relaxed text-slate-200">
        {parts}
      </p>
    );
  });
}

export default function AetherWorkspacePage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [ragEnabled, setRagEnabled] = useState(true);
  const [memoryEnabled, setMemoryEnabled] = useState(true);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "AETHER Sovereign Intelligence online. Upload private documents on the left to ground responses with hybrid **pgvector** retrieval, or query your persistent memory graph locally via **llama3.2:3b**.",
    },
  ]);
  const [queryInput, setQueryInput] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>({});

  // Static initial timestamp to prevent Next.js prerender / hydration mismatch
  const [traces, setTraces] = useState<TraceStep[]>([
    {
      agent: "System",
      timestamp: "ONLINE",
      detail: "Sovereign local runtime & pgvector index ready",
      status: "done",
    },
  ]);

  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [newMemoryText, setNewMemoryText] = useState("");
  const [newMemoryCategory, setNewMemoryCategory] = useState("project");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const fetchDocuments = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/documents`);
      if (res.ok) {
        const data = await res.json();
        setDocuments(Array.isArray(data) ? data : data.documents || []);
      }
    } catch (err) {
      console.error("Failed to fetch documents:", err);
    }
  }, []);

  const fetchMemories = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/memories`);
      if (res.ok) {
        const data = await res.json();
        setMemories(Array.isArray(data) ? data : data.memories || []);
      }
    } catch (err) {
      console.error("Failed to fetch memories:", err);
    }
  }, []);

  useEffect(() => {
    setTraces([
      {
        agent: "System",
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        detail: "Sovereign local runtime & pgvector index ready",
        status: "done",
      },
    ]);
    fetchDocuments();
    fetchMemories();
  }, [fetchDocuments, fetchMemories]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // Ignore invalid localStorage state
    }
  }, []);

  useEffect(() => {
    if (isRunning) return;
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, isRunning]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        textareaRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleFileUpload = async (file: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${API_BASE}/api/documents/upload`, {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        await fetchDocuments();
        setTraces((prev) => [
          ...prev,
          {
            agent: "Ingestor",
            timestamp: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            }),
            detail: `Indexed ${file.name} into pgvector store`,
            status: "done",
          },
        ]);
      }
    } catch (err) {
      console.error("Upload failed:", err);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = async (e: React.MouseEvent, docId: string) => {
    e.stopPropagation();
    try {
      const res = await fetch(`${API_BASE}/api/documents/${docId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        if (selectedDocId === docId) setSelectedDocId(null);
        await fetchDocuments();
      }
    } catch (err) {
      console.error("Delete document failed:", err);
    }
  };

  const handleSaveMemory = async () => {
    const trimmed = newMemoryText.trim();
    if (!trimmed) return;
    try {
      const res = await fetch(`${API_BASE}/api/memories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: newMemoryCategory,
          content: trimmed,
          confidence: 0.98,
        }),
      });
      if (res.ok) {
        setNewMemoryText("");
        await fetchMemories();
      }
    } catch (err) {
      console.error("Failed to save memory:", err);
    }
  };

  const handleDeleteMemory = async (memId: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/memories/${memId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await fetchMemories();
      }
    } catch (err) {
      console.error("Failed to delete memory:", err);
    }
  };

  const handleExecuteQuery = async (overrideQuery?: string) => {
    const activeQuery = (overrideQuery ?? queryInput).trim();
    if (!activeQuery || isRunning) return;

    const userMsgId = `user-${Date.now()}`;
    const assistantMsgId = `asst-${Date.now() + 1}`;
    const startTime = performance.now();

    setQueryInput("");
    setIsRunning(true);

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: activeQuery },
      { id: assistantMsgId, role: "assistant", content: "", citations: [], isStreaming: true },
    ]);

    const nowStr = () =>
      new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

    setTraces([]);

    try {
      const response = await fetch(`${API_BASE}/api/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: activeQuery,
          use_rag: ragEnabled,
          use_memory: memoryEnabled,
          doc_id: selectedDocId,
        }),
      });

      if (!response.body) throw new Error("No stream body returned");

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let accumulatedText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const rawEvent of events) {
          const line = rawEvent.split("\n").find((l) => l.startsWith("data:"));
          if (!line) continue;

          const jsonStr = line.replace(/^data:\s*/, "").trim();
          if (!jsonStr || jsonStr === "[DONE]") continue;

          try {
            const payload = JSON.parse(jsonStr);
            const evtType = (payload.type || payload.event || "").toLowerCase();

            // 1. Agent Trace Events
            if (evtType === "trace" || (payload.agent && !payload.content && !payload.token && !payload.text)) {
              const agentName = payload.agent || "Agent";
              const fallbackByAgent: Record<string, string> = {
                Planner: "Decomposing objective & routing retrieval tools",
                Researcher: "Retrieved hybrid pgvector chunks & persistent memories",
                Verifier: "Audited evidence confidence against threshold gate",
              };
              const stepText =
                payload.detail ||
                payload.description ||
                payload.message ||
                payload.summary ||
                payload.output ||
                payload.data?.detail ||
                payload.data?.message ||
                fallbackByAgent[agentName] ||
                "Step completed";

              setTraces((prev) => {
                const updated = prev.map((t) => ({ ...t, status: "done" as const }));
                const last = updated[updated.length - 1];
                if (last && last.agent === agentName && last.detail === stepText) {
                  return updated.map((t, i) =>
                    i === updated.length - 1 ? { ...t, status: "active" as const } : t
                  );
                }
                return [
                  ...updated,
                  {
                    agent: agentName,
                    timestamp: nowStr(),
                    detail: stepText,
                    status: "active",
                  },
                ];
              });
            }
            // 2. Citations / Retrieved Sources Events
            else if (
              evtType === "citations" ||
              evtType === "sources" ||
              Array.isArray(payload.citations) ||
              Array.isArray(payload.sources)
            ) {
              const rawList = payload.citations || payload.sources || payload.data || [];
              if (Array.isArray(rawList)) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId ? { ...m, citations: rawList } : m
                  )
                );
              }
            }
            // 3. Final Done / Complete Event (if full answer is sent at the end)
            else if (evtType === "done" || evtType === "final" || evtType === "complete") {
              const finalAnswer =
                payload.answer || payload.response || payload.text || payload.content;
              if (typeof finalAnswer === "string" && finalAnswer.trim()) {
                accumulatedText = finalAnswer;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId ? { ...m, content: accumulatedText } : m
                  )
                );
              }
            }
            // 4. Streaming Token / Chunk Events
            else {
              const chunk =
                payload.delta ??
                payload.token ??
                payload.text ??
                payload.chunk ??
                payload.content ??
                (typeof payload.data === "string" ? payload.data : "");
              if (chunk) {
                accumulatedText += chunk;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId ? { ...m, content: accumulatedText } : m
                  )
                );
              }
            }
          } catch {
            // Ignore malformed partial SSE chunk
          }
        }
      }

      const elapsed = Math.round(performance.now() - startTime);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: accumulatedText || "No grounded response generated.",
                isStreaming: false,
                latencyMs: elapsed,
              }
            : m
        )
      );
      setTraces((prev) => prev.map((t) => ({ ...t, status: "done" })));
    } catch (err) {
      console.error("Stream error:", err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content:
                  "Connection error with AETHER local backend (`http://localhost:8001`). Ensure FastAPI & Ollama services are active.",
                isStreaming: false,
              }
            : m
        )
      );
      setTraces((prev) => prev.map((t) => ({ ...t, status: "done" })));
    } finally {
      setIsRunning(false);
    }
  };

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleExportSession = () => {
    const md = messages
      .map((m) => `### ${m.role === "user" ? "OPERATOR" : "AETHER // SYNTHESIS"}\n\n${m.content}`)
      .join("\n\n---\n\n");
    const blob = new Blob([`# AETHER Sovereign Research Session\n\n${md}`], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aether-session-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearChat = () => {
    localStorage.removeItem(CHAT_STORAGE_KEY);
    setMessages([
      {
        id: `reset-${Date.now()}`,
        role: "assistant",
        content: "Workspace buffer cleared. Ready for next sovereign research query.",
      },
    ]);
  };

  const handleToggleVoice = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognitionAPI =
      typeof window !== "undefined" &&
      ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

    if (!SpeechRecognitionAPI) {
      alert("Voice input is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = "en-IN";
    recognition.interimResults = true;
    recognition.continuous = false;

    const baseText = queryInput.trim();

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event: any) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setQueryInput(baseText ? `${baseText} ${transcript}` : transcript);
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      textareaRef.current?.focus();
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const selectedDoc = documents.find((d) => d.id === selectedDocId);

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#06080D] text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Ambient Cyber Grid & Radial Glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(16,185,129,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.14) 1px, transparent 1px)",
          backgroundSize: "36px 36px",
        }}
      />
      <div className="pointer-events-none absolute -top-40 left-1/3 h-80 w-96 rounded-full bg-emerald-500/10 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 h-72 w-96 rounded-full bg-cyan-500/10 blur-[120px]" />

      {/* Top Sovereign Command Bar */}
      <header className="relative z-10 flex h-14 shrink-0 items-center justify-between border-b border-slate-800/80 bg-[#080B12]/90 px-4 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-1 font-mono text-xs text-slate-400 transition hover:border-emerald-500/40 hover:text-emerald-300"
          >
            <span>←</span>
            <span>PORTAL</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            <h1 className="font-mono text-sm font-semibold tracking-[0.2em] text-slate-100">
              AETHER WORKSPACE
            </h1>
            <span className="hidden rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] tracking-wider text-cyan-300 md:inline-block">
              OLLAMA · LLAMA3.2:3B
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportSession}
            title="Export session to Markdown"
            className="hidden rounded-md border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 font-mono text-[11px] text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-300 sm:inline-flex items-center gap-1.5"
          >
            <span>↓ EXPORT .MD</span>
          </button>

          <button
            onClick={handleClearChat}
            title="Clear conversation"
            className="hidden rounded-md border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 font-mono text-[11px] text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300 sm:inline-flex"
          >
            CLEAR
          </button>

          <Link
            href="/benchmarks"
            className="rounded-md border border-slate-800 bg-slate-900/80 px-3 py-1.5 font-mono text-[11px] tracking-wider text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
          >
            BENCHMARKS
          </Link>

          <button
            onClick={() => setRagEnabled((v) => !v)}
            className={`rounded-md border px-3 py-1.5 font-mono text-[11px] tracking-wider transition ${
              ragEnabled
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.15)]"
                : "border-slate-800 bg-slate-900/60 text-slate-500"
            }`}
          >
            RAG: {ragEnabled ? "ON" : "OFF"}
          </button>

          <button
            onClick={() => setMemoryEnabled((v) => !v)}
            className={`rounded-md border px-3 py-1.5 font-mono text-[11px] tracking-wider transition ${
              memoryEnabled
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.15)]"
                : "border-slate-800 bg-slate-900/60 text-slate-500"
            }`}
          >
            MEMORY: {memoryEnabled ? "ON" : "OFF"}
          </button>
        </div>
      </header>

      {/* Main 3-Column Sovereign Grid */}
      <main className="relative z-10 grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
        {/* LEFT COLUMN: 01 // KNOWLEDGE BASE */}
        <aside className="flex flex-col border-b border-slate-800/80 bg-[#080B12]/70 p-4 backdrop-blur-sm lg:col-span-3 lg:border-b-0 lg:border-r overflow-y-auto">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-emerald-400">
              01 // KNOWLEDGE BASE
            </span>
            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-400 border border-slate-800">
              {documents.length} DOCS
            </span>
          </div>

          {/* Drag & Drop Upload Box */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFileUpload(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`group mb-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-3.5 text-center transition ${
              dragActive
                ? "border-emerald-400 bg-emerald-500/15"
                : "border-slate-700/80 bg-slate-900/40 hover:border-emerald-500/50 hover:bg-emerald-500/5"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.csv,.md"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
                e.target.value = "";
              }}
            />
            <span className="font-mono text-xs font-medium text-emerald-300 group-hover:text-emerald-200">
              {uploading ? "INGESTING & EMBEDDING..." : "+ INGEST PDF / TXT / CSV"}
            </span>
            <span className="mt-1 font-mono text-[10px] text-slate-500">
              Click or drag file · Local pgvector index
            </span>
          </div>

          {/* Scope Filter Pill */}
          {documents.length > 0 && (
            <div className="mb-2.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
              <span>
                SCOPE:{" "}
                <strong className="text-cyan-300">
                  {selectedDoc ? selectedDoc.filename : "ALL DOCUMENTS"}
                </strong>
              </span>
              {selectedDocId && (
                <button
                  onClick={() => setSelectedDocId(null)}
                  className="text-emerald-400 hover:underline"
                >
                  RESET
                </button>
              )}
            </div>
          )}

          {/* Document Cards */}
          <div className="space-y-2.5">
            {documents.length === 0 ? (
              <div className="rounded-lg border border-slate-800/80 bg-slate-900/30 p-4 text-center font-mono text-xs text-slate-500">
                No documents indexed yet. Upload a PDF to activate grounded retrieval.
              </div>
            ) : (
              documents.map((doc) => {
                const isSelected = selectedDocId === doc.id;
                return (
                  <div
                    key={doc.id}
                    onClick={() =>
                      setSelectedDocId((prev) => (prev === doc.id ? null : doc.id))
                    }
                    className={`group cursor-pointer rounded-lg border p-3 transition ${
                      isSelected
                        ? "border-emerald-500/60 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.1)]"
                        : "border-slate-800/90 bg-[#0B0F19]/90 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-xs font-semibold text-slate-100">
                          {doc.filename}
                        </p>
                      </div>
                      <button
                        onClick={(e) => handleDeleteDocument(e, doc.id)}
                        title="Delete document from knowledge base"
                        className="rounded px-1.5 py-0.5 font-mono text-xs text-slate-500 transition hover:bg-rose-500/20 hover:text-rose-400"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between font-mono text-[10px]">
                      <span className="text-slate-400">{doc.page_count} PAGES</span>
                      <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300 border border-emerald-500/20">
                        {doc.chunk_count} CHUNKS
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* CENTER COLUMN: SYNTHESIS STREAM & COMMAND DECK */}
        <section className="flex flex-col overflow-hidden lg:col-span-6">
          {/* Messages Feed */}
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] rounded-xl border border-emerald-500/35 bg-gradient-to-br from-emerald-950/70 to-slate-900/90 px-4 py-3 shadow-lg">
                      <div className="mb-1 flex items-center justify-between gap-4 font-mono text-[10px] tracking-wider text-emerald-400">
                        <span>OPERATOR</span>
                        {selectedDoc && (
                          <span className="text-cyan-300">@{selectedDoc.filename}</span>
                        )}
                      </div>
                      <p className="text-sm text-slate-100">{msg.content}</p>
                    </div>
                  </div>
                );
              }

              const isCitationOpen = expandedCitations[msg.id] ?? true;

              return (
                <div
                  key={msg.id}
                  className="rounded-xl border border-slate-800/90 bg-[#0A0E17]/95 p-4 shadow-[0_8px_30px_rgba(0,0,0,0.45)] backdrop-blur-md"
                >
                  {/* Card Header */}
                  <div className="mb-3 flex items-center justify-between border-b border-slate-800/70 pb-2">
                    <div className="flex items-center gap-2 font-mono text-[11px] tracking-wider text-emerald-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      <span>AETHER // SYNTHESIS</span>
                      {msg.latencyMs !== undefined && (
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400 border border-slate-800">
                          {(msg.latencyMs / 1000).toFixed(2)}s
                        </span>
                      )}
                    </div>

                    {msg.content && !msg.isStreaming && (
                      <button
                        onClick={() => handleCopyMessage(msg.id, msg.content)}
                        className="rounded border border-slate-800 bg-slate-900/80 px-2 py-0.5 font-mono text-[10px] text-slate-400 transition hover:border-emerald-500/40 hover:text-emerald-300"
                      >
                        {copiedId === msg.id ? "✓ COPIED" : "COPY"}
                      </button>
                    )}
                  </div>

                  {/* Synthesized Content */}
                  <div className="space-y-1.5">
                    {msg.content ? (
                      renderFormattedText(msg.content)
                    ) : (
                      <div className="flex items-center gap-2.5 py-2 font-mono text-xs text-emerald-300">
                        <span className="inline-block h-2 w-2 animate-ping rounded-full bg-emerald-400" />
                        <span>Synthesizing grounded response via local AETHER-LM...</span>
                      </div>
                    )}
                  </div>

                  {/* Grounded Citations Accordion */}
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="mt-4 border-t border-slate-800/80 pt-3">
                      <button
                        onClick={() =>
                          setExpandedCitations((prev) => ({
                            ...prev,
                            [msg.id]: !isCitationOpen,
                          }))
                        }
                        className="flex w-full items-center justify-between font-mono text-[11px] tracking-wider text-cyan-400 hover:text-cyan-300"
                      >
                        <span>GROUNDED CITATIONS ({msg.citations.length})</span>
                        <span>{isCitationOpen ? "▾ HIDE" : "▸ SHOW"}</span>
                      </button>

                      {isCitationOpen && (
                        <div className="mt-2.5 space-y-2">
                          {msg.citations.map((cit, idx) => {
                            const simPct = Math.min(100, Math.max(0, Math.round(cit.similarity * 100)));
                            return (
                              <div
                                key={idx}
                                className="rounded-lg border border-slate-800/90 bg-[#070A11] p-2.5 transition hover:border-cyan-500/30"
                              >
                                <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                                  <span className="font-semibold text-cyan-300">
                                    [{cit.filename} · p.{cit.page_number}]
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                                      <div
                                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                                        style={{ width: `${simPct}%` }}
                                      />
                                    </div>
                                    <span className="text-emerald-300">
                                      SIM: {cit.similarity.toFixed(2)}
                                    </span>
                                  </div>
                                </div>
                                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-400">
                                  {cit.content}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          {/* Bottom Command Input Deck */}
          <div className="border-t border-slate-800/80 bg-[#080B12]/90 p-3.5 backdrop-blur-md">
            {/* Suggested Prompt Chips */}
            <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {QUICK_PROMPTS.map((prompt, i) => (
                <button
                  key={i}
                  disabled={isRunning}
                  onClick={() => handleExecuteQuery(prompt)}
                  className="shrink-0 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 font-mono text-[10px] text-slate-300 transition hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-200 disabled:opacity-40"
                >
                  ⚡ {prompt}
                </button>
              ))}
            </div>

            <div className="flex items-end gap-2.5 rounded-xl border border-slate-700/80 bg-[#0B101B] p-2 shadow-inner focus-within:border-emerald-500/60 focus-within:shadow-[0_0_20px_rgba(16,185,129,0.12)]">
              <textarea
                ref={textareaRef}
                rows={1}
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleExecuteQuery();
                  }
                }}
                placeholder="Query private documents, trigger multi-agent research, or press Ctrl+K..."
                className="max-h-28 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleToggleVoice}
                disabled={isRunning}
                title={isListening ? "Stop voice capture" : "Speak query"}
                className={`shrink-0 rounded-lg border px-3 py-2 font-mono text-xs font-medium tracking-wider transition ${
                  isListening
                    ? "border-rose-500 bg-rose-500/20 text-rose-300 shadow-[0_0_18px_rgba(244,63,94,0.35)] animate-pulse"
                    : "border-slate-700 bg-slate-900/90 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
                } disabled:opacity-40`}
              >
                {isListening ? "● REC" : "🎙 MIC"}
              </button>
              <button
                onClick={() => handleExecuteQuery()}
                disabled={isRunning || !queryInput.trim()}
                className="shrink-0 rounded-lg bg-emerald-500 px-4 py-2 font-mono text-xs font-semibold tracking-wider text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                {isRunning ? "RUNNING..." : "EXECUTE →"}
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: 02 // AGENT ORCHESTRATION & 03 // MEMORY GRAPH */}
        <aside className="flex flex-col justify-between border-t border-slate-800/80 bg-[#080B12]/70 p-4 backdrop-blur-sm lg:col-span-3 lg:border-l lg:border-t-0 overflow-y-auto">
          {/* 02 // Agent Orchestration */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-emerald-400">
                02 // AGENT ORCHESTRATION
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                {isRunning ? "ACTIVE" : "IDLE"}
              </span>
            </div>

            <div className="relative space-y-3 pl-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-[1px] before:bg-gradient-to-b before:from-emerald-500/70 before:via-cyan-500/50 before:to-slate-800">
              {traces.map((step, index) => (
                <div
                  key={index}
                  className="relative rounded-lg border border-slate-800/90 bg-[#0B0F19]/90 p-2.5"
                >
                  <span
                    className={`absolute -left-[15px] top-3.5 h-2.5 w-2.5 rounded-full border-2 border-[#080B12] ${
                      step.status === "active"
                        ? "bg-emerald-400 animate-ping"
                        : "bg-emerald-400"
                    }`}
                  />
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold text-emerald-300">{step.agent}</span>
                    <span className="text-[10px] text-slate-500">{step.timestamp}</span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] leading-snug text-slate-300">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 03 // Memory Graph */}
          <div className="mt-6 border-t border-slate-800/80 pt-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-emerald-400">
                03 // MEMORY GRAPH
              </span>
              <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-400 border border-slate-800">
                {memories.length} ITEMS
              </span>
            </div>

            {/* Stored Memories List */}
            <div className="mb-3 max-h-40 space-y-2 overflow-y-auto pr-1">
              {memories.map((mem) => (
                <div
                  key={mem.id}
                  className="group flex items-start justify-between gap-2 rounded-md border border-slate-800/80 bg-[#0B0F19]/80 p-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="inline-block rounded bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-cyan-300 border border-cyan-500/20">
                      {mem.category}
                    </span>
                    <p className="mt-1 text-[11px] leading-snug text-slate-300">
                      {mem.content}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteMemory(mem.id)}
                    title="Delete memory"
                    className="font-mono text-[11px] text-slate-500 opacity-70 transition hover:text-rose-400 group-hover:opacity-100"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            {/* Store Persistent Fact Controls */}
            <div className="space-y-2 rounded-lg border border-slate-800/90 bg-[#0B0F19] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <select
                  value={newMemoryCategory}
                  onChange={(e) => setNewMemoryCategory(e.target.value)}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[10px] uppercase text-cyan-300 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="project">PROJECT</option>
                  <option value="fact">FACT</option>
                  <option value="preference">PREFERENCE</option>
                  <option value="entity">ENTITY</option>
                </select>
                <span className="font-mono text-[9px] text-slate-500">PERSISTENT GRAPH</span>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newMemoryText}
                  onChange={(e) => setNewMemoryText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveMemory();
                  }}
                  placeholder="Store persistent fact..."
                  className="min-w-0 flex-1 rounded border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none"
                />
                <button
                  onClick={handleSaveMemory}
                  className="shrink-0 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 font-mono text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/25"
                >
                  + SAVE
                </button>
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}