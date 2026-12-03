"""Build src/lib/h200k.bin and src/test/h200k.cases.json from Tinker's own Inkling tokenizer.

The writer must see exactly the tokens it was trained on, and the only copy of the tokenizer is a native
Python module that cannot run in a Worker. This exports its vocabulary plus the tables the backtracking
BPE in src/lib/h200k.ts needs, and records the native output for a test corpus so the port stays honest.

    cd ..  # repo root, where .venv has tinker-cookbook installed
    .venv/bin/python -I web/scripts/build-h200k.py
"""

from __future__ import annotations

import glob
import json
import random
import struct
from pathlib import Path

from tinker_cookbook import renderers
from tinker_cookbook.tokenizer_utils import get_tokenizer
from tml_renderers.tokenizers import H200kBaseChatTokenizer

WEB = Path(__file__).resolve().parent.parent
FAMILY = "thinkingmachines/Inkling-2-Mini"
NONE = 0xFFFFFFFF
# Verbatim from train_writer_v5.py (WRITER_V5_SYSTEM); src/lib/writer.ts must match it.
SYSTEM = (
    "Turn a short rough spark into a tweet that sounds completely like a real person typing on X. "
    "Keep it sharp, direct, and natural — never like a marketer, AI assistant, or LinkedIn post. "
    "Stay faithful to the actual point and facts in the spark without inventing numbers, models, URLs, or @handles. "
    "Hard rules: no 'not X, it's Y' antithesis, no 'The #1 reason...', 'What if you...', 'Why? Because...', "
    "'Here's how...', 'Fix:', em-dashes, or hashtags. Output only the tweet."
)

native = H200kBaseChatTokenizer()

tokens: list[bytes] = []
while not native.is_special_token(len(tokens)):
    tokens.append(native.decode_bytes([len(tokens)]))
n = len(tokens)
ids = {b: i for i, b in enumerate(tokens)}
assert len(ids) == n
specials = {native.decode_special(i): i for i in range(n, n + 200) if native.is_special_token(i)}


def longest_prefix(buf: bytes, limit: int) -> int:
    for size in range(min(limit, len(buf)), 0, -1):
        if (found := ids.get(buf[:size])) is not None:
            return found
    return NONE


next_prefix = [longest_prefix(t, len(t) - 1) for t in tokens]
left: list[int] = []
right: list[int] = []
pairs: dict[tuple[int, int], int] = {}


def valid_pair(t1: int, t2: int) -> bool:
    limit = 1 << 40
    while True:
        combined = pairs.get((t1, t2))
        if combined is not None and combined < limit:
            return False
        if t1 > t2:
            limit = t1
            t1 = right[t1]
            if t1 == limit:
                limit = t2 + 1
                t2 = left[t2]
                if t2 + 1 == limit:
                    return True
        else:
            limit = t2 + 1
            t2 = left[t2]
            if t2 + 1 == limit:
                limit = t1
                t1 = right[t1]
                if t1 == limit:
                    return True


for i, token in enumerate(tokens):
    a = next_prefix[i]
    while a != NONE:
        b = ids.get(token[len(tokens[a]) :])
        if b is not None and a < i and b < i and valid_pair(a, b):
            pairs[(a, b)] = i
            left.append(a)
            right.append(b)
            break
        a = next_prefix[a]
    else:
        left.append(i)
        right.append(i)


assert max(map(len, tokens)) < 256
# Per token: its length, the length of the left half BPE merged it from (0 if never merged) and the
# length of its longest shorter prefix that is also a token (0 if none). The Worker rebuilds the rest.
blob = (
    struct.pack("<2I", n, sum(map(len, tokens)))
    + bytes(len(t) for t in tokens)
    + bytes(0 if left[i] == i else len(tokens[left[i]]) for i in range(n))
    + bytes(0 if next_prefix[i] == NONE else len(tokens[next_prefix[i]]) for i in range(n))
    + b"".join(tokens)
)
(WEB / "src/lib/h200k.bin").write_bytes(blob)

rng = random.Random(7)
corpus = [
    "shipped the new onboarding flow, signups up 30% in a week",
    "tried the new agent product, burnt $5 in 4 messages — ok 😅🔥",
    "???. ?.... ///= !!!. ...? --. :::.",
    "👨‍👩‍👧‍👦 🇮🇳 日本語のテキストと中文和한국어 مرحبا بالعالم हिन्दी",
    "I'M SHOUTING. don't. You'll they've WE'D it'ſ IT'Ś K'ʟʟ",
    "﻿bom\u0085nel nbsp ls　ideographic ​zwsp \t\r\n\x0b\x0c",
    "  leading   spaces\t\ttabs\r\nCRLF\n\n\n   ",
    "x" * 400,
    "",
]
punct = "?.!,-:;*_=+#/\\()[]{}<>'\"~`^|&%$@—…"
mixed = "aZ09 ,.!?'\"-—\n\t😀éß中ॐ$%#@_/\\\u0085﻿ "
corpus += ["".join(rng.choice(punct + "a b\n") for _ in range(rng.randint(1, 30))) for _ in range(600)]
corpus += ["".join(rng.choice(mixed) for _ in range(rng.randint(1, 120))) for _ in range(600)]
for path in sorted(glob.glob(str(WEB / "src/lib/*.ts"))):
    corpus += [p for p in Path(path).read_text().split("\n\n") if p.strip()][:20]

renderer = renderers.get_renderer("tml_v0", get_tokenizer(FAMILY), model_name=FAMILY)
sparks = ["shipped the new onboarding flow, signups up 30% in a week", "café 😅 — “quotes” & ‘more’\nnew line"]
prompts = [
    {
        "spark": spark,
        "ids": renderer.build_generation_prompt(
            [{"role": "system", "content": SYSTEM}, {"role": "user", "content": spark}], effort=0.0
        ).to_ints(),
    }
    for spark in sparks
]

cases = {
    "specials": {k: specials[k] for k in ("message_system", "message_model", "content_text", "end_message", "content_model_end_sampling")},
    "stop": renderer.get_stop_sequences(),
    "encode": [{"text": text, "ids": native.encode_ordinary(text)} for text in corpus],
    "prompts": prompts,
}
(WEB / "src/test/h200k.cases.json").write_text(json.dumps(cases, ensure_ascii=False))
print(f"{n} tokens, {len(blob):,} bytes, {len(cases['encode'])} cases")
