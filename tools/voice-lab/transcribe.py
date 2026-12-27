"""Check a local take with the installed English Whisper snapshot."""

import contextlib
import json
import os
import sys

os.environ.update(
    HF_HUB_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1",
    HF_HUB_DISABLE_IMPLICIT_TOKEN="1",
    TOKENIZERS_PARALLELISM="false",
)

with contextlib.redirect_stdout(sys.stderr):
    from mlx_audio.stt import load

    model = load(sys.argv[1])
    result = model.generate(sys.argv[2], language="en", temperature=0.0, verbose=False)

print(json.dumps(result.text.strip()))
