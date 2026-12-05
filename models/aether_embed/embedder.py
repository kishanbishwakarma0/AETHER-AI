from __future__ import annotations

import threading
from typing import Sequence
import numpy as np
from sentence_transformers import SentenceTransformer


class AetherEmbedder:
    _instance: "AetherEmbedder | None" = None
    _lock = threading.Lock()

    def __init__(self, model_name: str = "BAAI/bge-small-en-v1.5") -> None:
        self.model_name = model_name
        try:
            self.model = SentenceTransformer(
                model_name,
                device="cpu",
                local_files_only=True,
            )
        except Exception:
            self.model = SentenceTransformer(model_name, device="cpu")
        self.dim = 384

    @classmethod
    def get_instance(cls) -> "AetherEmbedder":
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = cls()
        return cls._instance

    def encode(self, texts: Sequence[str]) -> list[list[float]]:
        if not texts:
            return []
        vectors = self.model.encode(
            list(texts),
            normalize_embeddings=True,
            convert_to_numpy=True,
            show_progress_bar=False,
        )
        return np.asarray(vectors, dtype=np.float32).tolist()

    def encode_query(self, query: str) -> list[float]:
        return self.encode([query])[0]