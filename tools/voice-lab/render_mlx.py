"""Render one pre-installed MLX voice in an isolated process, without hub access."""

import contextlib
import json
import os
import resource
import sys
import time
import wave
from pathlib import Path


def render(job):
    directory = Path(job["dir"])
    os.environ.update(
        HF_HOME=str(directory / ".offline"),
        HF_HUB_OFFLINE="1",
        HF_HUB_DISABLE_TELEMETRY="1",
        HF_HUB_DISABLE_IMPLICIT_TOKEN="1",
        TOKENIZERS_PARALLELISM="false",
    )
    start = time.perf_counter()
    import mlx.core as mx
    import numpy as np
    from audiotsm import wsola
    from audiotsm.io.array import ArrayReader, ArrayWriter
    from mlx_audio.tts.utils import load_model

    mx.random.seed(123)
    model = load_model(directory)
    options = {"temperature": 0.65}
    if job["model"] == "qwen3":
        options.update(voice=job["voice"], lang_code="english")
    elif job["model"] == "qwen3-base":
        reference = job["reference"]
        if not model.speech_tokenizer.has_encoder:
            raise ValueError("This Base model cannot encode a voice reference")
        mx.random.seed(50 * reference["seed"] + reference["take"] - 1)
        options.update(
            ref_audio=job["referenceFile"],
            ref_text=reference["speech"],
            lang_code="english",
            temperature=0.85,
            max_tokens=640,
        )
    elif job["model"].startswith(("qwen3-design", "qwen3-custom")):
        performance = job["performance"]
        # Preserve the original sampler for the first five takes, then use a
        # separate range of seeds for each additional block of five.
        index = performance["take"] - 1
        mx.random.seed(5 * performance["seed"] + index % 5 + 500_000_000 * (index // 5))
        direction = performance["direction"]
        if job["model"].startswith("qwen3-design"):
            direction = performance["description"] + "\n" + direction
        else:
            options["voice"] = job["voice"]
        options.update(
            instruct=direction, lang_code="english", temperature=0.85, max_tokens=640
        )
    elif job["model"] == "chatterbox":
        # Use the packaged speaker and reset generation at sentence boundaries.
        options.update(split_pattern=r"(?<=[.!?])\s+")
    else:
        raise ValueError("Unsupported MLX model")

    loaded = time.perf_counter()
    parts = []
    for part in model.generate(text=job["speech"], verbose=False, **options):
        rate = part.sample_rate
        parts.append(np.asarray(part.audio.astype(mx.float32)).flatten())
    if not parts:
        raise ValueError("The synthesizer returned no audio")
    samples = np.concatenate(parts)
    # Both engines ignore speed. Stretch in the time domain to preserve pitch.
    if job["pace"] != 1:
        writer = ArrayWriter(1)
        padded = np.pad(samples, (0, 2048))
        wsola(1, speed=job["pace"]).run(ArrayReader(padded[None, :]), writer)
        samples = writer.data[0, : round(len(samples) / job["pace"])]
    elapsed = time.perf_counter() - loaded
    if not samples.size or not np.isfinite(samples).all() or not np.any(samples):
        raise ValueError("Invalid or silent take")

    # Match the ONNX renderer's RMS target, peak ceiling and waveform buckets.
    samples = samples * min(
        0.9 / np.max(np.abs(samples)), 0.075 / np.sqrt(np.mean(samples**2))
    )
    peaks = np.zeros(112, dtype=int)
    indices = np.arange(len(samples)) * len(peaks) // len(samples)
    np.maximum.at(peaks, indices, np.rint(np.abs(samples) * 100).astype(int))
    with wave.open(job["output"], "wb") as out:
        out.setparams((1, 2, rate, 0, "NONE", ""))
        out.writeframes(np.rint(samples * 32767).astype("<i2").tobytes())

    return {
        "sampleRate": rate,
        "duration": len(samples) / rate,
        "peaks": peaks.tolist(),
        "loadMs": round((loaded - start) * 1000),
        "generateMs": round(elapsed * 1000),
        "peakKiB": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024,
        "metalPeakBytes": mx.get_peak_memory(),
    }


if __name__ == "__main__":
    # MLX Audio prints status to stdout. Only emit the result on the JSON pipe.
    with contextlib.redirect_stdout(sys.stderr):
        result = render(json.load(sys.stdin))
    print(json.dumps(result))
