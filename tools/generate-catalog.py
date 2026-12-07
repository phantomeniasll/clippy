#!/usr/bin/env python3
"""Regenerates src/catalog.ts from the Hugging Face API.

Every file is pinned to its repository's current commit with its size and
sha256, so downloads are reproducible and verified. Edit the families and
quants below, then run `python3 tools/generate-catalog.py` and format
src/catalog.ts with prettier.
"""
import json
import os
import urllib.request

OUTPUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "catalog.ts")


def fetch_repo(repo):
    api = "https://huggingface.co/api/models"
    sha = json.load(urllib.request.urlopen(f"{api}/{repo}"))["sha"]
    tree = json.load(urllib.request.urlopen(f"{api}/{repo}/tree/{sha}?recursive=true"))
    files = {
        f["path"]: {"size": f.get("size", 0), "oid": (f.get("lfs") or {}).get("oid") or f.get("oid")}
        for f in tree
        if f["type"] == "file"
    }
    return {"sha": sha, "files": files}

REPOS = {
 "QWEN4": "unsloth/Qwen4-35B-A3B-GGUF", "QWEN38": "unsloth/Qwen3.8-27B-GGUF", "QWEN36": "unsloth/Qwen3.6-35B-A3B-MTP-GGUF",
 "GEMMA4_26B": "unsloth/gemma-4-26B-A4B-it-GGUF", "GEMMA4_26B_QAT": "unsloth/gemma-4-26B-A4B-it-qat-GGUF",
 "GEMMA4_12B": "unsloth/gemma-4-12b-it-GGUF", "GEMMA4_12B_QAT": "unsloth/gemma-4-12B-it-qat-GGUF",
 "GEMMA4_E4B": "unsloth/gemma-4-E4B-it-GGUF", "GEMMA4_E4B_QAT": "unsloth/gemma-4-E4B-it-qat-GGUF",
 "GEMMA4_E2B": "unsloth/gemma-4-E2B-it-GGUF", "GEMMA4_E2B_QAT": "unsloth/gemma-4-E2B-it-qat-GGUF",
 "INKLING2": "unsloth/Inkling-2-Mini-GGUF",
}
d = {repo: fetch_repo(repo) for repo in REPOS.values()}
def f(key, path):
    meta = d[REPOS[key]]["files"][path]
    assert meta["size"] > 0 and len(meta["oid"]) == 64, path
    return f'f({key}, "{path}", {meta["size"]}, "{meta["oid"]}")'
def q(id, key, paths, drafter=None, label=None, note=None):
    parts = [f'id: "{id}"']
    if label: parts.append(f'label: "{label}"')
    parts.append("files: [" + ", ".join(f(key, p) for p in paths) + "]")
    if drafter: parts.append("drafter: " + f(drafter[0], drafter[1]))
    if note: parts.append(f'note: "{note}"')
    return "      { " + ", ".join(parts) + " },"
def single(key, prefix, ids, drafter=None, folder=""):
    return [q(i, key, [f"{folder}{prefix}-{i}.gguf"], drafter) for i in ids]

out = []
out.append("// Generated from the Hugging Face API at the pinned revisions below.\n// Regenerate rather than hand-editing sizes or hashes.\n")
out.append('import type { CatalogFamily, HfFile } from "./models";\n')
for k, r in REPOS.items():
    out.append(f'const {k} = {{ repo: "{r}", revision: "{d[r]["sha"]}" }};')
out.append('''
function f(
  source: { repo: string; revision: string },
  path: string,
  size: number,
  sha256: string,
): HfFile {
  return { ...source, path, size, sha256 };
}
''')
fams = []
def family(head, quants, extra=""):
    fams.append("  {\n" + head + "    quants: [\n" + "\n".join(quants) + "\n    ],\n" + extra + "  },")

qwen4 = []
for i in ["UD-IQ2_M","UD-Q2_K_XL","UD-IQ3_XXS","UD-Q3_K_XL","UD-IQ4_XS","UD-Q4_K_M","UD-Q4_K_XL","UD-Q5_K_M"]:
    qwen4.append(q(i, "QWEN4", [f"{i}/Qwen4-35B-A3B-{i}-00001-of-00002.gguf", f"{i}/Qwen4-35B-A3B-{i}-00002-of-00002.gguf"]))
tables = []
for tid, bundled in [("IQ4_NL", ["UD-IQ2_M","UD-Q2_K_XL","UD-IQ3_XXS","UD-Q3_K_XL","UD-IQ4_XS","UD-Q4_K_M","UD-Q4_K_XL"]), ("Q5_1", ["UD-Q5_K_M"]), ("Q8_0", [])]:
    tables.append(f'      {{ id: "{tid}", file: {f("QWEN4", f"engram/Qwen4-35B-A3B-engram-{tid}.gguf_file")}, bundledWith: {json.dumps(bundled)} }},')
family('''    id: "qwen4-35b-a3b",
    name: "Qwen4 35B-A3B",
    company: "Qwen",
    homepage: "https://huggingface.co/Qwen/Qwen4-35B-A3B",
    description:
      "Qwen4's 35B mixture-of-experts model with 3B active parameters, a 20B n-gram table and a built-in multi-token prediction head. The n-gram table stays memory-mapped on the CPU, so a quant needs much less RAM than its download size.",
    preset: "qwen4",
    speculative: "mtp",
    draftTokens: 3,
    defaultQuant: "UD-Q3_K_XL",
''', qwen4, "    ngramTables: [\n" + "\n".join(tables) + "\n    ],\n")

family('''    id: "qwen3.8-27b",
    name: "Qwen3.8 27B",
    company: "Qwen",
    homepage: "https://huggingface.co/Qwen/Qwen3.8-27B",
    description:
      "Qwen3.8's dense 27B model with embedded multi-token prediction and strong tool calling. Dense models read every weight per token, so smaller quants are noticeably faster on an APU.",
    preset: "qwen3.8",
    speculative: "mtp",
    draftTokens: 2,
    defaultQuant: "UD-Q4_K_M",
''', single("QWEN38", "Qwen3.8-27B", ["UD-Q2_K_XL","UD-IQ3_XXS","UD-Q3_K_XL","UD-IQ4_XS","UD-Q4_K_M","UD-Q4_K_XL","UD-Q5_K_M","UD-Q6_K"]))

family('''    id: "qwen3.6-35b-a3b",
    name: "Qwen3.6 35B-A3B",
    company: "Qwen",
    homepage: "https://huggingface.co/Qwen/Qwen3.6-35B-A3B",
    description:
      "Qwen3.6's 35B mixture-of-experts model with about 3B parameters active per token. Unsloth's MTP builds include the multi-token prediction head.",
    preset: "qwen3.6",
    speculative: "mtp",
    draftTokens: 2,
    defaultQuant: "UD-Q4_K_M",
''', single("QWEN36", "Qwen3.6-35B-A3B", ["UD-IQ2_M","UD-Q2_K_XL","UD-IQ3_XXS","UD-Q3_K_XL","UD-IQ4_XS","UD-Q4_K_M","UD-Q4_K_XL","MXFP4_MOE","UD-Q5_K_M"]))

def gemma(fid, name, key, qatkey, prefix, mtp, qatprefix, qatmtp, ids, default, desc, home="https://ai.google.dev/gemma/docs/core"):
    quants = single(key, prefix, ids, (key, mtp))
    quants.append(q("QAT-UD-Q4_K_XL", qatkey, [f"{qatprefix}-qat-UD-Q4_K_XL.gguf"], (qatkey, qatmtp), label="QAT UD-Q4_K_XL", note="Quantization-aware trained: near-lossless at 4 bits."))
    family(f'''    id: "{fid}",
    name: "{name}",
    company: "Google",
    homepage: "{home}",
    description:
      "{desc}",
    preset: "gemma4",
    speculative: "mtp",
    draftTokens: 4,
    defaultQuant: "{default}",
''', quants)

gemma("gemma-4-26b-a4b", "Gemma 4 26B-A4B", "GEMMA4_26B", "GEMMA4_26B_QAT", "gemma-4-26B-A4B-it", "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf", "gemma-4-26B-A4B-it", "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
      ["UD-IQ2_M","UD-Q2_K_XL","UD-IQ3_XXS","UD-Q3_K_XL","UD-IQ4_XS","UD-Q4_K_M","UD-Q4_K_XL","MXFP4_MOE","UD-Q5_K_M"], "UD-Q4_K_M",
      "Gemma 4's 26B mixture-of-experts model with about 4B parameters active per token, paired with its Q8 MTP drafter.")
gemma("gemma-4-12b", "Gemma 4 12B", "GEMMA4_12B", "GEMMA4_12B_QAT", "gemma-4-12b-it", "MTP/mtp-gemma-4-12b-it-Q8_0.gguf", "gemma-4-12B-it", "MTP/mtp-gemma-4-12B-it-Q8_0.gguf",
      ["UD-Q3_K_XL","Q4_K_M","UD-Q4_K_XL","UD-Q5_K_XL","Q6_K","Q8_0"], "UD-Q4_K_XL",
      "Gemma 4's dense 12B model, paired with its Q8 MTP drafter. A good balance of quality and speed on a laptop.")
gemma("gemma-4-e4b", "Gemma 4 E4B", "GEMMA4_E4B", "GEMMA4_E4B_QAT", "gemma-4-E4B-it", "MTP/mtp-gemma-4-E4B-it-Q8_0.gguf", "gemma-4-E4B-it", "MTP/mtp-gemma-4-E4B-it-Q8_0.gguf",
      ["UD-Q3_K_XL","Q4_K_M","UD-Q4_K_XL","UD-Q5_K_XL","Q8_0"], "UD-Q4_K_XL",
      "Gemma 4's efficient 4B-effective model for fast everyday chat, paired with its Q8 MTP drafter.")
gemma("gemma-4-e2b", "Gemma 4 E2B", "GEMMA4_E2B", "GEMMA4_E2B_QAT", "gemma-4-E2B-it", "MTP/mtp-gemma-4-E2B-it-Q8_0.gguf", "gemma-4-E2B-it", "MTP/mtp-gemma-4-E2B-it-Q8_0.gguf",
      ["UD-Q4_K_XL","UD-Q5_K_XL","Q8_0"], "UD-Q4_K_XL",
      "Gemma 4's smallest model. Quick to download and light on memory, paired with its Q8 MTP drafter.")

family('''    id: "inkling-2-mini",
    name: "Inkling 2 Mini",
    company: "Thinking Machines Lab",
    homepage: "https://huggingface.co/unsloth/Inkling-2-Mini-GGUF",
    description:
      "Inkling 2 Mini, a 26B looped mixture-of-experts model, paired with Unsloth's Q8 DSpark drafter for speculative decoding.",
    preset: "inkling2",
    speculative: "dspark",
    draftTokens: 5,
    defaultQuant: "UD-Q4_K_M",
''', single("INKLING2", "Inkling-2-Mini", ["UD-Q2_K_XL","UD-IQ3_XXS","UD-Q3_K_XL","UD-IQ4_XS","UD-Q4_K_M","UD-Q4_K_XL"], ("INKLING2", "dspark-Inkling-2-Mini-Q8_0.gguf")))

out.append("export const MODEL_CATALOG: CatalogFamily[] = [\n" + "\n".join(fams) + "\n];\n")
open(OUTPUT, "w").write("\n".join(out) + "\n")
print(f"wrote {OUTPUT}")
