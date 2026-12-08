# Clippy

> **Downstream edition:** This is a fun, mostly AI-driven weekend project and a
> Linux- and NixOS-focused fork maintained by
> [@phantomeniasll](https://github.com/phantomeniasll). The original project is
> [felixrieseberg/clippy](https://github.com/felixrieseberg/clippy). Upstream
> authorship and licensing are preserved.

![Clippy chat with streaming reasoning in the Windows 95-style interface](docs/screenshots/clippy-chat.png)

[Clippy](https://felixrieseberg.github.io/clippy/) let's you run a variety of large language models (LLMs) locally on your computer while sticking with a user interface of the 1990s. Through llama.cpp, it supports models in the popular GGUF format, which is to say most publicly available models. It comes with one-click installation support for Qwen4, Qwen3.8, Qwen3.6, Gemma 4 and Inkling 2, each in several quantizations.

It's a love letter and homage to the late, great Clippy, the assistant from Microsoft Office 1997. The character was designed by illustrator Kevan Atteberry, who created more than 15 potential characters for Microsoft's Office Assistants. This app is not affiliated, approved, or supported by Microsoft. Consider it software art. If you don't like it, consider it software satire.

## Changes in This Fork

- Every model runs on an external `llama-server` (llama.cpp). The bundled
  `node-llama-cpp`/`@electron/llm` engine was removed; it lagged far behind
  llama.cpp and could not load current models.
- A curated catalog with one row per model and a quant picker: Qwen4 35B-A3B,
  Qwen3.8 27B, Qwen3.6 35B-A3B, Gemma 4 26B-A4B / 12B / E4B / E2B and Inkling 2
  Mini. Every entry uses speculative decoding (embedded MTP, an MTP drafter,
  or DSpark), and every quant shows its download size and whether it fits the
  machine's memory. Files are pinned to a Hugging Face commit and verified by
  sha256 (`tools/generate-catalog.py` regenerates the list).
- Downloads go to the standard Hugging Face cache
  (`~/.cache/huggingface/hub`, honoring `HF_HUB_CACHE`/`HF_HOME`), so
  `llama-server -hf …` and `huggingface-cli` share them. Interrupted downloads
  resume; split GGUFs and drafters download together.
- Paste any Hugging Face link, `owner/repository` or `owner/repository:quant`
  to pick a quant from that repository, including split GGUFs. MTP drafters in
  the repository are attached automatically.
- Local GGUF import reads the file header to detect the architecture, the
  embedded MTP head and split parts, and picks up drafters next to the file.
- Plain-language load errors (out of memory, unsupported architecture, GPU
  crash, missing file) with the llama-server log and a **Retry on CPU** button.
  A crashed llama-server restarts automatically, and long chats are trimmed to
  the configurable context size.
- Clippy reopens where you left it.
- Streaming answers, collapsible reasoning output, generated/thinking token
  counts, and measured token throughput.
- Explicit model load/unload controls so downloaded models do not consume
  RAM or VRAM merely because Clippy starts.
- Qwen reasoning presets (off, low, medium, `xhigh`) with Qwen's recommended
  thinking/non-thinking samplers and retained multi-turn reasoning.
- A Windows 95-style **New Chat** action and an answer-ready badge on Clippy.
- Linux helper-window behavior: no regular taskbar entry and optional
  always-on-top Clippy/chat windows.

Clippy runs `CLIPPY_LLAMA_SERVER`, or `llama-server` from `PATH`. The
companion [clippy-nix](https://github.com/phantomeniasll/clippy-nix) flake
supplies a ROCm-enabled llama.cpp (also exported as its own `llama-cpp`
package) and the Electron runtime. It builds the HIP backend for the Radeon
860M (`gfx1152`) using ROCm's compatible `gfx1151` kernels and unified system
memory. The fork is tested and packaged on x86_64 Linux; the inherited
upstream build workflow still covers the other desktop targets.

Useful environment overrides: `CLIPPY_FIT_TARGET` (MiB of memory left free
when fitting GPU layers, default 4096), `CLIPPY_QWEN38_DEVICE=cpu`,
`CLIPPY_QWEN38_MTP_DRAFT_TOKENS`, and `CLIPPY_QWEN4_GPU_LAYERS`.

Qwen4 follows Unsloth's guide: the n-gram table stays on the CPU and is read
from disk on demand (`--lazy-mode on`), with every other layer on the GPU and
MTP at draft depth 2. With unified memory on ROCm, llama.cpp's HIP graphs
replay stale data from the managed compute buffer (Qwen4 repeats the previous
token, MTP aborts on garbage token ids), so Clippy runs Qwen4 with
`GGML_CUDA_DISABLE_GRAPHS=1`; the Nix llama.cpp also carries a patch that
disables graphs in that mode. Measured with UD-Q2_K_XL on a Radeon 860M: about
8-11 tokens/s, with or without graphs.

## Features

- Simple, familiar, and classic chat interface. Send messages to your models, get a response.
- Batteries included: pick a model and a size, and Clippy downloads and runs it with llama.cpp.
- Custom models, prompts, and parameters: Load your own downloaded models and play with the settings.
- Offline, local, free: Everything runs on your computer. Clippy only goes online to download models you choose and to check for updates (which you can disable).

## Non-Features

Countless little chat apps for local LLMs exist out there. Many of them are likely better - and that's okay. This project isn't trying to be your best chat bot. I'd like you to enjoy a weird mix of nostalgia for 1990s technology paired with one the most magical technologies we can run on our computers in 2025.

## Downloading More Models

Clippy supports (thanks to Llama.cpp) most GGUF models. You can find GGUF models in plenty of online sources - I tend to go with models quantized by [TheBloke](https://huggingface.co/thebloke) or [Unsloth](https://huggingface.co/unsloth).

Open **Settings → Model**, select a model and choose a quant. Under **Add
another model**, paste a Hugging Face repository name such as
`unsloth/Qwen4-35B-A3B-GGUF`, its URL, or a direct GGUF link, then click
**Find quants**. You can narrow the result with llama.cpp-style syntax, for
example `unsloth/Qwen4-35B-A3B-GGUF:UD-Q3_K_XL`. To use a GGUF that is already
on disk, click **Load GGUF from file…**.

The selected model can be loaded explicitly after its download completes.
Clippy does not load models automatically at startup, so merely selecting one
does not consume RAM or VRAM.

## Development

The normal upstream development commands still apply:

```sh
npm ci
npm start
```

Set `CLIPPY_LLAMA_SERVER` to a recent `llama-server` (b13045 or newer for
Qwen4) or put one on `PATH` before starting the app. NixOS development is reproducible through the
companion package:

```sh
nix build github:phantomeniasll/clippy-nix \
  --override-input clippy-src path:$PWD
```

Please report fork-specific issues in this fork. Changes that are useful
without the Linux/Nix integration should remain suitable for sending upstream
as focused pull requests.

## Acknowledgements

Thanks to:

- I am so grateful to Microsoft - not only for everything they've done for Electron, but also for giving us one of the most iconic characters and designs of computing history.
- [Kevan Atteberry](https://www.kevanatteberry.com/) for Clippy
- [Jordan Scales (@jdan)](https://github.com/jdan) for the Windows 98 design
- [Pooya Parsa (@pi0)](https://github.com/pi0) for being the (as far as I know) person to extract the length of each frame from the Clippy spritesheet.
- [llama.cpp](https://github.com/ggml-org/llama.cpp) for running the models
- [Unsloth](https://huggingface.co/unsloth) for the quantized GGUFs
