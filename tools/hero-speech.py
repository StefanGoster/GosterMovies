"""Offline, request-scoped voice worker. Stdout is reserved for the local pipe.

All programs and the model already exist on the owner's PC. There is no
downloader, remote fallback, input device or sound output in this worker.
"""
import base64
import json
import os
from pathlib import Path
import random
import subprocess
import sys

pipe = sys.stdout
sys.stdout = sys.stderr


def reply(**payload):
    pipe.write(json.dumps(payload, ensure_ascii=True, separators=(",", ":")) + "\n")
    pipe.flush()


def main():
    setup = json.loads(sys.stdin.buffer.readline(16384))
    work = Path.cwd()
    collection = Path(setup["collection"])
    engine = collection / "Engine"
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
                      HF_HUB_DISABLE_TELEMETRY="1", DO_NOT_TRACK="1", TOKENIZERS_PARALLELISM="false",
                      NUMBA_CACHE_DIR=str(work / "numba"), HF_HOME=str(work / "hf"),
                      TORCH_HOME=str(work / "torch"), OPENBLAS_NUM_THREADS="1",
                      OMP_NUM_THREADS="4", MKL_NUM_THREADS="4")
    sys.path[:0] = [setup["torch"], str(engine / "packages")]
    import torch
    import torchaudio  # Bind the matching CUDA build before loading the voice collection.

    if not torch.cuda.is_available():
        raise RuntimeError("No voice accelerator")
    sys.path[:0] = [setup["wheel"], str(engine / "packages")]
    import numpy as np
    from faster_qwen3_tts import FasterQwen3TTS

    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    spec = json.loads((collection / "voices.json").read_text(encoding="utf-8-sig"))["hero"]
    if spec["speaker"].lower() != "ryan":
        raise ValueError("Unexpected speaker")
    model = FasterQwen3TTS.from_pretrained(
        str(engine / "model"), max_seq_len=512, device="cuda:0", dtype=torch.bfloat16,
        attn_implementation="sdpa", local_files_only=True)
    model.warmup(prefill_len=82)
    reply(ready=True)

    def finish(samples, hz):
        # Keep the trim, low cut and limiter of the existing character voice.
        y = np.asarray(samples, np.float32).flatten()
        if hz != 24000 or not np.isfinite(y).all() or len(y) > hz * 30:
            raise ValueError("Unexpected take")
        ix = np.flatnonzero(np.abs(y) > .009)
        if not len(ix):
            raise ValueError("Silent take")
        y = y[max(0, int(ix[0] - hz * .092)):min(len(y), int(ix[-1] + hz * .207))]
        y = np.pad(y, (round(hz * .08), round(hz * .25)))
        finish_filter = ("highpass=f=62,volume=%f,alimiter=level=false:limit=0.85:"
                         "attack=4:release=90:latency=1" % (.77 / max(abs(y).max(), .02)))
        proc = subprocess.run(
            [setup["filter"], "-v", "error", "-nostdin", "-f", "f32le", "-ar", str(hz),
             "-ac", "1", "-i", "pipe:0", "-af", finish_filter, "-c:a", "pcm_s16le",
             "-f", "s16le", "pipe:1"], check=True, capture_output=True,
            input=y.tobytes(), timeout=12, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return base64.b64encode(proc.stdout).decode("ascii")

    for raw in sys.stdin.buffer:
        try:
            text = json.loads(raw)["line"]
            if not (isinstance(text, str) and 0 < len(text) <= 290):
                raise ValueError("Unexpected length")
            seed = int(spec["seed"])
            torch.manual_seed(seed)
            random.seed(seed)
            np.random.seed(seed)
            with torch.inference_mode():
                waves, rate = model.generate_custom_voice(
                    text=text, speaker=spec["speaker"], language=spec["language"],
                    instruct=spec["guide"], non_streaming_mode=True, temperature=.785,
                    top_p=.91, top_k=42, repetition_penalty=1.065,
                    max_new_tokens=min(354, max(85, round(len(text) * 1.72))))
            reply(pcm=finish(waves[0], rate))
        except Exception:
            reply(error=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        reply(error=True)
        sys.exit(1)
