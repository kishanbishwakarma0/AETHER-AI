import argparse
import json
from pathlib import Path
from tokenizers import Tokenizer, decoders, models, pre_tokenizers, processors, trainers


SPECIAL_TOKENS = [
    "<|pad|>",
    "<|bos|>",
    "<|eos|>",
    "<|unk|>",
    "<|system|>",
    "<|user|>",
    "<|assistant|>",
]


def train_bpe_tokenizer(
    input_files: list[str],
    output_dir: str,
    vocab_size: int = 16384,
    min_frequency: int = 2,
) -> Path:
    out_path = Path(output_dir)
    out_path.mkdir(parents=True, exist_ok=True)

    tokenizer = Tokenizer(models.BPE(unk_token="<|unk|>"))
    tokenizer.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
    tokenizer.decoder = decoders.ByteLevel()

    trainer = trainers.BpeTrainer(
        vocab_size=vocab_size,
        min_frequency=min_frequency,
        special_tokens=SPECIAL_TOKENS,
        initial_alphabet=pre_tokenizers.ByteLevel.alphabet(),
    )

    tokenizer.train(files=input_files, trainer=trainer)

    bos_id = tokenizer.token_to_id("<|bos|>")
    eos_id = tokenizer.token_to_id("<|eos|>")

    tokenizer.post_processor = processors.TemplateProcessing(
        single="<|bos|> $A <|eos|>",
        pair="<|bos|> $A <|eos|> $B:1 <|eos|>:1",
        special_tokens=[
            ("<|bos|>", bos_id),
            ("<|eos|>", eos_id),
        ],
    )

    tokenizer_file = out_path / "aether_tokenizer.json"
    tokenizer.save(str(tokenizer_file))

    meta = {
        "vocab_size": tokenizer.get_vocab_size(),
        "special_tokens": {tok: tokenizer.token_to_id(tok) for tok in SPECIAL_TOKENS},
    }
    (out_path / "tokenizer_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    print(f"[AETHER-Tokenizer] Saved {tokenizer.get_vocab_size()} tokens -> {tokenizer_file}")
    return tokenizer_file


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train custom AETHER-LM BPE Tokenizer")
    parser.add_argument("--files", nargs="+", required=True, help="Paths to plain text training files")
    parser.add_argument("--out", default="models/aether_lm/tokenizer/artifacts", help="Output directory")
    parser.add_argument("--vocab-size", type=int, default=16384)
    args = parser.parse_args()

    train_bpe_tokenizer(input_files=args.files, output_dir=args.out, vocab_size=args.vocab_size)