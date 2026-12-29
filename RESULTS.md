# Community results

How fast and how energy-efficient local models are on real PCs, measured by WattLlama.

**Add yours:** open your WattLlama page, scroll to **Share your result**, pick a model and click
**Open a GitHub issue**. The form is filled in for you; nothing is sent until you submit it.
A maintainer adds the row here.

- **Wh / 1k tok** = whole-PC energy while the model generated, per 1,000 generated tokens
  (GPU, CPU and RAM measured; rest of the PC and PSU loss estimated, see the README). Lower is better.
- **tok/s** = generated tokens per second of busy time, averaged over everything measured
  (real use, not a synthetic benchmark), so prompt length and agent pauses are in it.
- Rows with fewer than 10,000 tokens are marked *(short)*.

| GPU | CPU | RAM | Model | Quant | Engine | GPU limit | tok/s | Wh / 1k tok | Tokens | WattLlama |
|---|---|---|---|---|---|---|---|---|---|---|
| NVIDIA GeForce RTX 4070 | Intel Core i7-9700K | 48 GB | Qwen3.6-35B-A3B-MTP | UD-Q4_K_M | llama.cpp | 200 W | 17.0 | 2.28 | 65,282 | 0.5.0 |

**Notes**

- RTX 4070 (12 GB), Qwen3.6-35B-A3B: the author's PC, everyday agent use from 18 October to
  12 November 2026. The model is larger than the card, so part of it runs from system RAM. Long prompts
  are included in the 17.0 tok/s; counting only the time spent generating, it was 45.7 tok/s.

**Most wanted**, because nobody has confirmed the numbers there yet: AMD Radeon
([#2](https://github.com/depthark/wattllama/issues/2)), Intel Arc
([#3](https://github.com/depthark/wattllama/issues/3)), AMD Ryzen CPU power
([#4](https://github.com/depthark/wattllama/issues/4)) and Linux on a real machine
([#5](https://github.com/depthark/wattllama/issues/5)). Any other card is just as welcome.

Sorted by GPU, then model. Numbers from different prompts and context sizes are not a lab
comparison, but with enough rows they show what to expect from a card.
