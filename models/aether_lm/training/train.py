from __future__ import annotations

import argparse
import json
import math
import time
from dataclasses import asdict
from pathlib import Path

import numpy as np
import torch
from tokenizers import Tokenizer
from torch.utils.data import DataLoader, Dataset

from models.aether_lm.architecture.model import AetherLM, AetherLMConfig


class TokenChunkDataset(Dataset):
    def __init__(self, token_ids: np.ndarray, seq_len: int) -> None:
        self.tokens = token_ids
        self.seq_len = seq_len
        self.n_chunks = max(0, (len(token_ids) - 1) // seq_len)

    def __len__(self) -> int:
        return self.n_chunks

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, torch.Tensor]:
        start = idx * self.seq_len
        chunk = self.tokens[start : start + self.seq_len + 1].astype(np.int64)
        x = torch.from_numpy(chunk[:-1])
        y = torch.from_numpy(chunk[1:])
        return x, y


def get_lr(step: int, warmup_steps: int, max_steps: int, max_lr: float, min_lr: float) -> float:
    if step < warmup_steps:
        return max_lr * (step + 1) / max(1, warmup_steps)
    if step >= max_steps:
        return min_lr
    progress = (step - warmup_steps) / max(1, max_steps - warmup_steps)
    coeff = 0.5 * (1.0 + math.cos(math.pi * progress))
    return min_lr + coeff * (max_lr - min_lr)


@torch.no_grad()
def evaluate(model: AetherLM, val_loader: DataLoader, device: torch.device, max_batches: int = 50) -> dict[str, float]:
    model.eval()
    losses = []
    for i, (x, y) in enumerate(val_loader):
        if i >= max_batches:
            break
        x, y = x.to(device), y.to(device)
        _, loss, _ = model(x, targets=y)
        if loss is not None:
            losses.append(loss.item())
    mean_loss = float(np.mean(losses)) if losses else float("nan")
    perplexity = math.exp(min(mean_loss, 20.0)) if not math.isnan(mean_loss) else float("nan")
    model.train()
    return {"val_loss": round(mean_loss, 4), "val_perplexity": round(perplexity, 2)}


def main() -> None:
    parser = argparse.ArgumentParser(description="Train AETHER-LM")
    parser.add_argument("--data", required=True, help="Path to training corpus .txt file")
    parser.add_argument("--tokenizer", required=True, help="Path to aether_tokenizer.json")
    parser.add_argument("--out-dir", default="experiments/results/aether_lm_run1")
    parser.add_argument("--seq-len", type=int, default=512)
    parser.add_argument("--dim", type=int, default=512)
    parser.add_argument("--layers", type=int, default=8)
    parser.add_argument("--heads", type=int, default=8)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--max-steps", type=int, default=2000)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--eval-interval", type=int, default=200)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    dtype = torch.bfloat16 if (device.type == "cuda" and torch.cuda.is_bf16_supported()) else torch.float32
    print(f"[AETHER-LM] Device: {device} | Precision: {dtype}")

    tokenizer = Tokenizer.from_file(args.tokenizer)
    raw_text = Path(args.data).read_text(encoding="utf-8")
    encoded_ids = np.array(tokenizer.encode(raw_text).ids, dtype=np.uint16)
    print(f"[AETHER-LM] Encoded corpus tokens: {len(encoded_ids):,}")

    split_idx = int(0.9 * len(encoded_ids))
    train_ds = TokenChunkDataset(encoded_ids[:split_idx], seq_len=args.seq_len)
    val_ds = TokenChunkDataset(encoded_ids[split_idx:], seq_len=args.seq_len)

    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, drop_last=True)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False)

    config = AetherLMConfig(
        vocab_size=tokenizer.get_vocab_size(),
        max_seq_len=args.seq_len,
        dim=args.dim,
        n_layers=args.layers,
        n_heads=args.heads,
    )
    model = AetherLM(config).to(device)
    print(f"[AETHER-LM] Total parameters: {model.parameter_count():,}")

    # Separate weight decay for 2D weights vs 1D norms/embeddings
    decay_params = [p for p in model.parameters() if p.requires_grad and p.dim() >= 2]
    nodecay_params = [p for p in model.parameters() if p.requires_grad and p.dim() < 2]
    optimizer = torch.optim.AdamW(
        [
            {"params": decay_params, "weight_decay": 0.1},
            {"params": nodecay_params, "weight_decay": 0.0},
        ],
        lr=args.lr,
        betas=(0.9, 0.95),
    )

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "config.json").write_text(json.dumps(asdict(config), indent=2), encoding="utf-8")

    metrics_log = []
    best_val_loss = float("inf")
    step = 0
    t0 = time.time()
    train_iter = iter(train_loader)

    while step < args.max_steps:
        try:
            x, y = next(train_iter)
        except StopIteration:
            train_iter = iter(train_loader)
            x, y = next(train_iter)

        lr = get_lr(step, warmup_steps=min(100, args.max_steps // 10), max_steps=args.max_steps, max_lr=args.lr, min_lr=args.lr * 0.1)
        for group in optimizer.param_groups:
            group["lr"] = lr

        x, y = x.to(device), y.to(device)
        optimizer.zero_grad(set_to_none=True)

        with torch.autocast(device_type=device.type, dtype=dtype, enabled=(dtype != torch.float32)):
            _, loss, _ = model(x, targets=y)

        assert loss is not None
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()

        if step % 25 == 0:
            elapsed = time.time() - t0
            print(f"step {step:04d}/{args.max_steps} | train_loss {loss.item():.4f} | lr {lr:.2e} | {elapsed:.1f}s")

        if step > 0 and (step % args.eval_interval == 0 or step == args.max_steps - 1):
            eval_stats = evaluate(model, val_loader, device)
            record = {"step": step, "train_loss": round(loss.item(), 4), **eval_stats}
            metrics_log.append(record)
            print(f"  [EVAL] step {step:04d} | val_loss {eval_stats['val_loss']} | ppl {eval_stats['val_perplexity']}")

            (out_dir / "metrics.json").write_text(json.dumps(metrics_log, indent=2), encoding="utf-8")

            if eval_stats["val_loss"] < best_val_loss:
                best_val_loss = eval_stats["val_loss"]
                torch.save(
                    {"step": step, "config": asdict(config), "model_state_dict": model.state_dict()},
                    out_dir / "best_checkpoint.pt",
                )

        step += 1

    print(f"[AETHER-LM] Training complete. Artifacts saved to {out_dir}")


if __name__ == "__main__":
    main()