"""Align approved script words against dry recordings using the lab's offline Whisper."""

import contextlib
import json
import os
import re
import sys

os.environ.update(
    HF_HUB_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1",
    HF_HUB_DISABLE_IMPLICIT_TOKEN="1",
    TOKENIZERS_PARALLELISM="false",
)


def align(path, text):
    # A pause belongs to neither the punctuation nor a new spoken word.
    # Align lexical tokens and group word pieces back into the script's spaces.
    words = [re.sub(r"[^\w'-]", "", word) for word in text.replace("’", "'").split()]
    if not all(words):
        return []
    tokens = tokenizer.encode(" " + " ".join(words))
    mel, frames = model._prepare_audio(path)
    if frames > N_FRAMES or len(tokens) + 4 > model.dims.n_text_ctx:
        return []
    pieces = find_alignment(model, tokenizer, tokens, mel[:N_FRAMES].astype(model.dtype), frames)
    ends = []
    for piece in pieces:
        if piece.word.startswith(" ") or not ends:
            ends.append(float(piece.end))
        else:
            ends[-1] = float(piece.end)
    return ends


with contextlib.redirect_stdout(sys.stderr):
    from mlx_audio.stt import load
    from mlx_audio.stt.models.whisper.audio import N_FRAMES
    from mlx_audio.stt.models.whisper.timing import find_alignment

    model = load(sys.argv[1])
    tokenizer = model.get_tokenizer(language="en")
    results = [align(path, text) for path, text in json.loads(sys.argv[2])]

print(json.dumps(results))
