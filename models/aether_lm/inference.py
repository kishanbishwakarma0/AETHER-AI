from __future__ import annotations

import json
import os
import threading
import urllib.request
from pathlib import Path
import torch
from tokenizers import Tokenizer

try:
    from models.aether_lm.architecture.model import AetherConfig, AetherForCausalLM
except ImportError:
    AetherConfig = None  # type: ignore
    AetherForCausalLM = None  # type: ignore


class AetherLMGenerator:
    _instance: "AetherLMGenerator | None" = None
    _lock = threading.Lock()

    def __init__(
        self,
        checkpoint_path: str = "models/aether_lm/checkpoints/aether_lm_latest.pt",
        tokenizer_path: str = "models/aether_lm/tokenizer/aether_bpe.json",
        ollama_url: str | None = None,
        ollama_model: str | None = None,
    ) -> None:
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = None
        self.tokenizer: Tokenizer | None = None
        self.ready = False
        self.ollama_url = ollama_url or os.getenv("OLLAMA_URL", "http://127.0.0.1:11434/api/generate")
        self.ollama_model = ollama_model or os.getenv("OLLAMA_MODEL", "llama3.2:3b")

        ckpt_file = Path(checkpoint_path)
        tok_file = Path(tokenizer_path)

        if ckpt_file.exists() and tok_file.exists() and AetherConfig is not None and AetherForCausalLM is not None:
            try:
                self.tokenizer = Tokenizer.from_file(str(tok_file))
                payload = torch.load(str(ckpt_file), map_location=self.device)
                cfg_dict = payload.get("config", {})
                config = (
                    AetherConfig(**cfg_dict)
                    if cfg_dict
                    else AetherConfig(vocab_size=self.tokenizer.get_vocab_size())
                )
                self.model = AetherForCausalLM(config).to(self.device)
                state_dict = payload.get("model_state_dict", payload)
                self.model.load_state_dict(state_dict, strict=False)
                self.model.eval()
                self.ready = True
            except Exception as exc:
                print(f"[AETHER-LM] Checkpoint load skipped ({exc}); using Ollama/fallback.")

    @classmethod
    def get_instance(cls) -> "AetherLMGenerator":
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = cls()
        return cls._instance

    def _build_system_instruction(self) -> str:
        return (
            "You are AETHER AI, a sovereign private document intelligence assistant. "
            "Answer the user's question strictly using ONLY the provided context sources. "
            "Use clean Markdown formatting (bold key terms and bullet points where helpful). "
            "If the user asks for an analytical review (such as writing style, structure, or originality), "
            "evaluate the text objectively based solely on the provided sources and note if external "
            "verification tools are outside local scope. Never invent facts."
        )

    def _generate_via_ollama(self, query: str, contexts: list[str]) -> str | None:
        joined_ctx = "\n\n".join(
            f"[Source {i + 1}]: {c.strip()[:700]}" for i, c in enumerate(contexts[:4])
        )
        prompt = f"Context:\n{joined_ctx}\n\nQuestion: {query}\nAnswer:"

        payload = json.dumps(
            {
                "model": self.ollama_model,
                "system": self._build_system_instruction(),
                "prompt": prompt,
                "stream": False,
                "options": {"temperature": 0.2, "num_predict": 420},
            }
        ).encode("utf-8")

        req = urllib.request.Request(
            self.ollama_url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                answer = data.get("response", "").strip()
                return answer if len(answer) >= 15 else None
        except Exception:
            return None

    def _generate_via_cloud_fallback(self, query: str, contexts: list[str]) -> str | None:
        api_key = os.getenv("GROQ_API_KEY", "").strip()
        if not api_key:
            return None

        joined_ctx = "\n\n".join(
            f"[Source {i + 1}]: {c.strip()[:700]}" for i, c in enumerate(contexts[:4])
        )
        payload = json.dumps(
            {
                "model": os.getenv("GROQ_MODEL", "llama-3.1-8b-instant"),
                "messages": [
                    {"role": "system", "content": self._build_system_instruction()},
                    {"role": "user", "content": f"Context:\n{joined_ctx}\n\nQuestion: {query}\nAnswer:"},
                ],
                "temperature": 0.2,
                "max_tokens": 420,
            }
        ).encode("utf-8")

        req = urllib.request.Request(
            "https://api.groq.com/openai/v1/chat/completions",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                answer = data["choices"][0]["message"]["content"].strip()
                return answer if len(answer) >= 15 else None
        except Exception:
            return None

    @torch.inference_mode()
    def generate_grounded(self, query: str, contexts: list[str], max_new_tokens: int = 96) -> str | None:
        if self.ready and self.model is not None and self.tokenizer is not None:
            joined_ctx = "\n".join(c[:320] for c in contexts[:3])
            prompt = f"Context:\n{joined_ctx}\n\nQuestion: {query}\nAnswer:"
            encoded = self.tokenizer.encode(prompt)
            input_ids = encoded.ids
            if input_ids:
                max_ctx = getattr(self.model.config, "max_seq_len", 512)
                input_ids = input_ids[-(max_ctx - max_new_tokens) :]
                idx = torch.tensor([input_ids], dtype=torch.long, device=self.device)
                generated = self.model.generate(
                    idx,
                    max_new_tokens=max_new_tokens,
                    temperature=0.7,
                    top_k=40,
                )
                new_tokens = generated[0, len(input_ids) :].tolist()
                text = self.tokenizer.decode(new_tokens).strip()
                if len(text) >= 12:
                    return text

        return self._generate_via_ollama(query, contexts) or self._generate_via_cloud_fallback(query, contexts)