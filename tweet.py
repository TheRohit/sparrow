"""Generate tweets with poseljacob/Inkling-2-Mini-tweet-v5 via Tinker.

Usage:
    export TINKER_API_KEY=...
    uv run tweet.py "your rough 8-18 word spark here" [-n 3] [-t 0.72]
"""

from __future__ import annotations

import argparse
import asyncio

import tinker
from tinker import types
from tinker_cookbook import renderers
from tinker_cookbook.tokenizer_utils import get_tokenizer

CKPT = "tinker://480f3ca7-0631-533b-9ae8-adc357c500ed:train:0/sampler_weights/unbiased_writer_v5-rest-final"
FAMILY = "thinkingmachines/Inkling-2-Mini"

# Verbatim from train_writer_v5.py (WRITER_V5_SYSTEM)
SYSTEM = (
    "Turn a short rough spark into a tweet that sounds completely like a real person typing on X. "
    "Keep it sharp, direct, and natural — never like a marketer, AI assistant, or LinkedIn post. "
    "Stay faithful to the actual point and facts in the spark without inventing numbers, models, URLs, or @handles. "
    "Hard rules: no 'not X, it's Y' antithesis, no 'The #1 reason...', 'What if you...', 'Why? Because...', "
    "'Here's how...', 'Fix:', em-dashes, or hashtags. Output only the tweet."
)


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("spark")
    ap.add_argument("-n", "--num", type=int, default=1)
    ap.add_argument("-t", "--temperature", type=float, default=0.72)
    a = ap.parse_args()

    renderer = renderers.get_renderer("tml_v0", get_tokenizer(FAMILY), model_name=FAMILY)
    sampler = await tinker.ServiceClient().create_sampling_client(model_path=CKPT)

    prompt = renderer.build_generation_prompt(
        [{"role": "system", "content": SYSTEM}, {"role": "user", "content": a.spark}],
        effort=0.0,
    )
    resp = await sampler.sample(
        prompt=prompt,
        num_samples=a.num,
        sampling_params=types.SamplingParams(
            max_tokens=240, temperature=a.temperature, stop=renderer.get_stop_sequences()
        ),
    )
    for i, seq in enumerate(resp.sequences, 1):
        msg, _ = renderer.parse_response(seq.tokens)
        text = renderers.get_text_content(msg).strip()
        print(f"[{i}] {text}\n" if a.num > 1 else text)


if __name__ == "__main__":
    asyncio.run(main())
