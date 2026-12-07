// Generated from the Hugging Face API at the pinned revisions below.
// Regenerate rather than hand-editing sizes or hashes.

import type { CatalogFamily, HfFile } from "./models";

const QWEN4 = {
  repo: "unsloth/Qwen4-35B-A3B-GGUF",
  revision: "400b9113d44de8dfb8541a690aebbeaf8f597d3b",
};
const QWEN38 = {
  repo: "unsloth/Qwen3.8-27B-GGUF",
  revision: "4af51b3542f775b0a8e4b310bfb3f17e01c306c9",
};
const QWEN36 = {
  repo: "unsloth/Qwen3.6-35B-A3B-MTP-GGUF",
  revision: "5bc3e238d916f48a861bac2f8a1990a0e9b7e98d",
};
const GEMMA4_26B = {
  repo: "unsloth/gemma-4-26B-A4B-it-GGUF",
  revision: "c099eb48e663fd284577b04978a94ffccb261841",
};
const GEMMA4_26B_QAT = {
  repo: "unsloth/gemma-4-26B-A4B-it-qat-GGUF",
  revision: "7b92b5b28818151e8669af2e45e88d6086f490dd",
};
const GEMMA4_12B = {
  repo: "unsloth/gemma-4-12b-it-GGUF",
  revision: "fc034cfff751157913579611efad8462ac1be606",
};
const GEMMA4_12B_QAT = {
  repo: "unsloth/gemma-4-12B-it-qat-GGUF",
  revision: "980b060c40a8539ac159e0501a3e0f66a6365af3",
};
const GEMMA4_E4B = {
  repo: "unsloth/gemma-4-E4B-it-GGUF",
  revision: "bfc15c382204943c3a8fff0c750b94ae2364d7a3",
};
const GEMMA4_E4B_QAT = {
  repo: "unsloth/gemma-4-E4B-it-qat-GGUF",
  revision: "8c5a9e4fd5482e2be20fe0bf013b4c262a8f4265",
};
const GEMMA4_E2B = {
  repo: "unsloth/gemma-4-E2B-it-GGUF",
  revision: "0314792d7f1f7e229411f620751375812bb9faf2",
};
const GEMMA4_E2B_QAT = {
  repo: "unsloth/gemma-4-E2B-it-qat-GGUF",
  revision: "66a399f68ddd113b06dff02fca9523e55465d11d",
};
const INKLING2 = {
  repo: "unsloth/Inkling-2-Mini-GGUF",
  revision: "8078d149286eec7193795413b9e0643da6d11fa1",
};

function f(
  source: { repo: string; revision: string },
  path: string,
  size: number,
  sha256: string,
): HfFile {
  return { ...source, path, size, sha256 };
}

export const MODEL_CATALOG: CatalogFamily[] = [
  {
    id: "qwen4-35b-a3b",
    name: "Qwen4 35B-A3B",
    company: "Qwen",
    homepage: "https://huggingface.co/Qwen/Qwen4-35B-A3B",
    description:
      "Qwen4's 35B mixture-of-experts model with 3B active parameters, a 20B n-gram table and a built-in multi-token prediction head. The n-gram table stays memory-mapped on the CPU, so a quant needs much less RAM than its download size.",
    preset: "qwen4",
    speculative: "mtp",
    draftTokens: 3,
    defaultQuant: "UD-Q3_K_XL",
    quants: [
      {
        id: "UD-IQ2_M",
        files: [
          f(
            QWEN4,
            "UD-IQ2_M/Qwen4-35B-A3B-UD-IQ2_M-00001-of-00002.gguf",
            15092736096,
            "8d1e8959bfc6d8311ddb67caf71b3334fccff0d74550abccf89b92babd1327cd",
          ),
          f(
            QWEN4,
            "UD-IQ2_M/Qwen4-35B-A3B-UD-IQ2_M-00002-of-00002.gguf",
            11520258240,
            "419b93856e79a6f2338160d98d3b6b75042c57786af92c3010405b7b808dc4b4",
          ),
        ],
      },
      {
        id: "UD-Q2_K_XL",
        files: [
          f(
            QWEN4,
            "UD-Q2_K_XL/Qwen4-35B-A3B-UD-Q2_K_XL-00001-of-00002.gguf",
            16161538144,
            "f24fad17c2c44302e95b501338790ab60b71da283e91460c4222a420cf01d406",
          ),
          f(
            QWEN4,
            "UD-Q2_K_XL/Qwen4-35B-A3B-UD-Q2_K_XL-00002-of-00002.gguf",
            11520258240,
            "419b93856e79a6f2338160d98d3b6b75042c57786af92c3010405b7b808dc4b4",
          ),
        ],
      },
      {
        id: "UD-IQ3_XXS",
        files: [
          f(
            QWEN4,
            "UD-IQ3_XXS/Qwen4-35B-A3B-UD-IQ3_XXS-00001-of-00002.gguf",
            17214963808,
            "baf836c679dd4613b4a91948a70e9aa7ca7ce4f5195083f9e46b60b6c0cd9f30",
          ),
          f(
            QWEN4,
            "UD-IQ3_XXS/Qwen4-35B-A3B-UD-IQ3_XXS-00002-of-00002.gguf",
            11520258240,
            "419b93856e79a6f2338160d98d3b6b75042c57786af92c3010405b7b808dc4b4",
          ),
        ],
      },
      {
        id: "UD-Q3_K_XL",
        files: [
          f(
            QWEN4,
            "UD-Q3_K_XL/Qwen4-35B-A3B-UD-Q3_K_XL-00001-of-00002.gguf",
            19360743520,
            "8f74f0d5a9dda914c5dc2046249002d529cdbb84155559514921779d68b61810",
          ),
          f(
            QWEN4,
            "UD-Q3_K_XL/Qwen4-35B-A3B-UD-Q3_K_XL-00002-of-00002.gguf",
            11520258240,
            "419b93856e79a6f2338160d98d3b6b75042c57786af92c3010405b7b808dc4b4",
          ),
        ],
      },
      {
        id: "UD-IQ4_XS",
        files: [
          f(
            QWEN4,
            "UD-IQ4_XS/Qwen4-35B-A3B-UD-IQ4_XS-00001-of-00002.gguf",
            20516282464,
            "9ac1d6d207656af457571f7acd06896f0af1a71c40cd14ea1c99d2c1d2bd1832",
          ),
          f(
            QWEN4,
            "UD-IQ4_XS/Qwen4-35B-A3B-UD-IQ4_XS-00002-of-00002.gguf",
            11520258240,
            "419b93856e79a6f2338160d98d3b6b75042c57786af92c3010405b7b808dc4b4",
          ),
        ],
      },
      {
        id: "UD-Q4_K_M",
        files: [
          f(
            QWEN4,
            "UD-Q4_K_M/Qwen4-35B-A3B-UD-Q4_K_M-00001-of-00002.gguf",
            23664328800,
            "d37d19099ff3c2eebc58c0bea9e0919fb4a1a4697d61e6081660762489b5f433",
          ),
          f(
            QWEN4,
            "UD-Q4_K_M/Qwen4-35B-A3B-UD-Q4_K_M-00002-of-00002.gguf",
            11520258240,
            "419b93856e79a6f2338160d98d3b6b75042c57786af92c3010405b7b808dc4b4",
          ),
        ],
      },
      {
        id: "UD-Q4_K_XL",
        files: [
          f(
            QWEN4,
            "UD-Q4_K_XL/Qwen4-35B-A3B-UD-Q4_K_XL-00001-of-00002.gguf",
            24719106144,
            "df7f699db92f4950ec820c89925eb40d912ea6a4c3f0388610b37ffe8a9421e6",
          ),
          f(
            QWEN4,
            "UD-Q4_K_XL/Qwen4-35B-A3B-UD-Q4_K_XL-00002-of-00002.gguf",
            11520258240,
            "419b93856e79a6f2338160d98d3b6b75042c57786af92c3010405b7b808dc4b4",
          ),
        ],
      },
      {
        id: "UD-Q5_K_M",
        files: [
          f(
            QWEN4,
            "UD-Q5_K_M/Qwen4-35B-A3B-UD-Q5_K_M-00001-of-00002.gguf",
            27017822816,
            "c771c1adb2327a9948a272853e727b2e416a2e8f05b1f2dd4dfc73a9cb05db5d",
          ),
          f(
            QWEN4,
            "UD-Q5_K_M/Qwen4-35B-A3B-UD-Q5_K_M-00002-of-00002.gguf",
            15360344256,
            "936673997e4764f046df6db5b59875c26b2b7cd0dfeb4e369458b02bb9c2f25e",
          ),
        ],
      },
    ],
    ngramTables: [
      {
        id: "IQ4_NL",
        file: f(
          QWEN4,
          "engram/Qwen4-35B-A3B-engram-IQ4_NL.gguf_file",
          11520258240,
          "da740466adc6ca45106b7bb1612a6f47be3c0079364be382c299aa001287ba2b",
        ),
        bundledWith: [
          "UD-IQ2_M",
          "UD-Q2_K_XL",
          "UD-IQ3_XXS",
          "UD-Q3_K_XL",
          "UD-IQ4_XS",
          "UD-Q4_K_M",
          "UD-Q4_K_XL",
        ],
      },
      {
        id: "Q5_1",
        file: f(
          QWEN4,
          "engram/Qwen4-35B-A3B-engram-Q5_1.gguf_file",
          15360344256,
          "00cb6246372f4365b26eeda2fbda9c73f3a4292477e856be90e61aaf5759d0ae",
        ),
        bundledWith: ["UD-Q5_K_M"],
      },
      {
        id: "Q8_0",
        file: f(
          QWEN4,
          "engram/Qwen4-35B-A3B-engram-Q8_0.gguf_file",
          21760487616,
          "0d6fdae2bf06db3dc0275cc307f147b2b4f74d0c1406f22713a6ee45ce4e31ec",
        ),
        bundledWith: [],
      },
    ],
  },
  {
    id: "qwen3.8-27b",
    name: "Qwen3.8 27B",
    company: "Qwen",
    homepage: "https://huggingface.co/Qwen/Qwen3.8-27B",
    description:
      "Qwen3.8's dense 27B model with embedded multi-token prediction and strong tool calling. Dense models read every weight per token, so smaller quants are noticeably faster on an APU.",
    preset: "qwen3.8",
    speculative: "mtp",
    draftTokens: 2,
    defaultQuant: "UD-Q4_K_M",
    quants: [
      {
        id: "UD-Q2_K_XL",
        files: [
          f(
            QWEN38,
            "Qwen3.8-27B-UD-Q2_K_XL.gguf",
            9948666784,
            "18f1187f38e7994b05c08cb45c674b90b7f17523687c83a4614fe493f7ea739d",
          ),
        ],
      },
      {
        id: "UD-IQ3_XXS",
        files: [
          f(
            QWEN38,
            "Qwen3.8-27B-UD-IQ3_XXS.gguf",
            10934860704,
            "c0b7c3038681ed2e3040456c1dd45f9858b6c2290bed172c70388a94874f3eee",
          ),
        ],
      },
      {
        id: "UD-Q3_K_XL",
        files: [
          f(
            QWEN38,
            "Qwen3.8-27B-UD-Q3_K_XL.gguf",
            13146393504,
            "7b20f0679da6f5c6ec7971e241630f44fe1e123e5c99bfea90c433268b355723",
          ),
        ],
      },
      {
        id: "UD-IQ4_XS",
        files: [
          f(
            QWEN38,
            "Qwen3.8-27B-UD-IQ4_XS.gguf",
            14352911264,
            "4b194b34ecec99fdfb74caef84445ccd01c987de87d96ae8ca50dc434b4b0a38",
          ),
        ],
      },
      {
        id: "UD-Q4_K_M",
        files: [
          f(
            QWEN38,
            "Qwen3.8-27B-UD-Q4_K_M.gguf",
            16564259744,
            "1bce504dfecd84153666928a41d8a66706f0158d3a317bc5196b72819d7dc529",
          ),
        ],
      },
      {
        id: "UD-Q4_K_XL",
        files: [
          f(
            QWEN38,
            "Qwen3.8-27B-UD-Q4_K_XL.gguf",
            17659407264,
            "2a5f3565f39cf885103da591182c1266da64745737b42b452fd3e675369f1211",
          ),
        ],
      },
      {
        id: "UD-Q5_K_M",
        files: [
          f(
            QWEN38,
            "Qwen3.8-27B-UD-Q5_K_M.gguf",
            19870878624,
            "e2771d4c10c6b77141552ea7a21631067271f17baf918f46a3cba78495f92e1e",
          ),
        ],
      },
      {
        id: "UD-Q6_K",
        files: [
          f(
            QWEN38,
            "Qwen3.8-27B-UD-Q6_K.gguf",
            21980441504,
            "6cac55f876015d6d4b94b1656d23f79f424ac9b583652aedf0633dba116576a8",
          ),
        ],
      },
    ],
  },
  {
    id: "qwen3.6-35b-a3b",
    name: "Qwen3.6 35B-A3B",
    company: "Qwen",
    homepage: "https://huggingface.co/Qwen/Qwen3.6-35B-A3B",
    description:
      "Qwen3.6's 35B mixture-of-experts model with about 3B parameters active per token. Unsloth's MTP builds include the multi-token prediction head.",
    preset: "qwen3.6",
    speculative: "mtp",
    draftTokens: 2,
    defaultQuant: "UD-Q4_K_M",
    quants: [
      {
        id: "UD-IQ2_M",
        files: [
          f(
            QWEN36,
            "Qwen3.6-35B-A3B-UD-IQ2_M.gguf",
            11882969376,
            "b989da14b63b29bd469cb1fab5bd16b422ab921787569b4b2bb4fd61e26129b8",
          ),
        ],
      },
      {
        id: "UD-Q2_K_XL",
        files: [
          f(
            QWEN36,
            "Qwen3.6-35B-A3B-UD-Q2_K_XL.gguf",
            12574128416,
            "ed7cda7e38985b4fcff76475865135039641d2bfbac3c169df15ca770f37fb0c",
          ),
        ],
      },
      {
        id: "UD-IQ3_XXS",
        files: [
          f(
            QWEN36,
            "Qwen3.6-35B-A3B-UD-IQ3_XXS.gguf",
            14069266720,
            "36f9ec0e4c775f6efd3a61c1ea76f0875128469c3d012e3d9e2495a90e7a7150",
          ),
        ],
      },
      {
        id: "UD-Q3_K_XL",
        files: [
          f(
            QWEN36,
            "Qwen3.6-35B-A3B-UD-Q3_K_XL.gguf",
            17227569440,
            "3fba9ab57290b34726837521335bf9268397174f3dd662880e2d0c5264d17b81",
          ),
        ],
      },
      {
        id: "UD-IQ4_XS",
        files: [
          f(
            QWEN36,
            "Qwen3.6-35B-A3B-UD-IQ4_XS.gguf",
            18209036576,
            "df27a780435b7b45c2597536112ea3cb091f8544c3d0c3318d9f4258b31f7adf",
          ),
        ],
      },
      {
        id: "UD-Q4_K_M",
        files: [
          f(
            QWEN36,
            "Qwen3.6-35B-A3B-UD-Q4_K_M.gguf",
            22663387424,
            "0b21525e972670ed59e1812e170b27c26355381f0656ecc4e25617ece7dac58b",
          ),
        ],
      },
      {
        id: "UD-Q4_K_XL",
        files: [
          f(
            QWEN36,
            "Qwen3.6-35B-A3B-UD-Q4_K_XL.gguf",
            22853663008,
            "55983c5a75a1ab969824077b3bb3de4146e82a9234072b48ad4e8f92ad3fe9f1",
          ),
        ],
      },
      {
        id: "MXFP4_MOE",
        files: [
          f(
            QWEN36,
            "Qwen3.6-35B-A3B-MXFP4_MOE.gguf",
            22182574368,
            "e1a4925d2ea132576daa9cb980b1102b970d919d896936b7b6e681ef5bc3d3f6",
          ),
        ],
      },
      {
        id: "UD-Q5_K_M",
        files: [
          f(
            QWEN36,
            "Qwen3.6-35B-A3B-UD-Q5_K_M.gguf",
            27087812896,
            "8ca8224c5519b50f286b9739f9ab1c2bc0759e02cfb6cbf48a09f0759eb2d319",
          ),
        ],
      },
    ],
  },
  {
    id: "gemma-4-26b-a4b",
    name: "Gemma 4 26B-A4B",
    company: "Google",
    homepage: "https://ai.google.dev/gemma/docs/core",
    description:
      "Gemma 4's 26B mixture-of-experts model with about 4B parameters active per token, paired with its Q8 MTP drafter.",
    preset: "gemma4",
    speculative: "mtp",
    draftTokens: 4,
    defaultQuant: "UD-Q4_K_M",
    quants: [
      {
        id: "UD-IQ2_M",
        files: [
          f(
            GEMMA4_26B,
            "gemma-4-26B-A4B-it-UD-IQ2_M.gguf",
            10014755296,
            "3fe245f4436ab44c103291222e81c514e53ca382871b555df24fea11e36b3c3a",
          ),
        ],
        drafter: f(
          GEMMA4_26B,
          "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
          461766816,
          "6326fb9f5e487aa8dcdd313a091e3c67724cb2a666ec3b7d2895b5b26d93ed1b",
        ),
      },
      {
        id: "UD-Q2_K_XL",
        files: [
          f(
            GEMMA4_26B,
            "gemma-4-26B-A4B-it-UD-Q2_K_XL.gguf",
            10546934240,
            "2a1d26dfe6ea00a467940a5728316af6edb366bbdba950d65b85d232392fb658",
          ),
        ],
        drafter: f(
          GEMMA4_26B,
          "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
          461766816,
          "6326fb9f5e487aa8dcdd313a091e3c67724cb2a666ec3b7d2895b5b26d93ed1b",
        ),
      },
      {
        id: "UD-IQ3_XXS",
        files: [
          f(
            GEMMA4_26B,
            "gemma-4-26B-A4B-it-UD-IQ3_XXS.gguf",
            11416548832,
            "3b7aec683e176e1d957d007e0fb590611d82aec4db358d99b7f9714b6bc7bfc2",
          ),
        ],
        drafter: f(
          GEMMA4_26B,
          "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
          461766816,
          "6326fb9f5e487aa8dcdd313a091e3c67724cb2a666ec3b7d2895b5b26d93ed1b",
        ),
      },
      {
        id: "UD-Q3_K_XL",
        files: [
          f(
            GEMMA4_26B,
            "gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf",
            12907280096,
            "90a918830420e6a36e01c0d219e563f1d0ca7f223dffd90ad4e02ef4f3253fde",
          ),
        ],
        drafter: f(
          GEMMA4_26B,
          "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
          461766816,
          "6326fb9f5e487aa8dcdd313a091e3c67724cb2a666ec3b7d2895b5b26d93ed1b",
        ),
      },
      {
        id: "UD-IQ4_XS",
        files: [
          f(
            GEMMA4_26B,
            "gemma-4-26B-A4B-it-UD-IQ4_XS.gguf",
            13597177568,
            "babd1e389d386352f71600765d37390f7dc993fbfad6725caccf996ffe34aecf",
          ),
        ],
        drafter: f(
          GEMMA4_26B,
          "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
          461766816,
          "6326fb9f5e487aa8dcdd313a091e3c67724cb2a666ec3b7d2895b5b26d93ed1b",
        ),
      },
      {
        id: "UD-Q4_K_M",
        files: [
          f(
            GEMMA4_26B,
            "gemma-4-26B-A4B-it-UD-Q4_K_M.gguf",
            16947541728,
            "f2c28b3dc4776931ac6f879e11f203dec637ea0f14267a86ec8f6165f63f293f",
          ),
        ],
        drafter: f(
          GEMMA4_26B,
          "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
          461766816,
          "6326fb9f5e487aa8dcdd313a091e3c67724cb2a666ec3b7d2895b5b26d93ed1b",
        ),
      },
      {
        id: "UD-Q4_K_XL",
        files: [
          f(
            GEMMA4_26B,
            "gemma-4-26B-A4B-it-UD-Q4_K_XL.gguf",
            17010980576,
            "ef728c8e0c337fd1067b947af006e38a9ef2419e56feced4fd29b4bf0636e30c",
          ),
        ],
        drafter: f(
          GEMMA4_26B,
          "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
          461766816,
          "6326fb9f5e487aa8dcdd313a091e3c67724cb2a666ec3b7d2895b5b26d93ed1b",
        ),
      },
      {
        id: "MXFP4_MOE",
        files: [
          f(
            GEMMA4_26B,
            "gemma-4-26B-A4B-it-MXFP4_MOE.gguf",
            16551048928,
            "a8908250f2a72a5824382d488158f12b65effa24e6c6b1244e5b4818ac0a1459",
          ),
        ],
        drafter: f(
          GEMMA4_26B,
          "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
          461766816,
          "6326fb9f5e487aa8dcdd313a091e3c67724cb2a666ec3b7d2895b5b26d93ed1b",
        ),
      },
      {
        id: "UD-Q5_K_M",
        files: [
          f(
            GEMMA4_26B,
            "gemma-4-26B-A4B-it-UD-Q5_K_M.gguf",
            21150365408,
            "769d386a69d43782321c1bad04d41d29a2e84b2c06e6a277cd99fd6265ec0e80",
          ),
        ],
        drafter: f(
          GEMMA4_26B,
          "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
          461766816,
          "6326fb9f5e487aa8dcdd313a091e3c67724cb2a666ec3b7d2895b5b26d93ed1b",
        ),
      },
      {
        id: "QAT-UD-Q4_K_XL",
        label: "QAT UD-Q4_K_XL",
        files: [
          f(
            GEMMA4_26B_QAT,
            "gemma-4-26B-A4B-it-qat-UD-Q4_K_XL.gguf",
            14249047104,
            "a7c5bc715f5ff8e99a3e8901ce7d2b42b402c669bf24f7c5250747633d0f5891",
          ),
        ],
        drafter: f(
          GEMMA4_26B_QAT,
          "MTP/mtp-gemma-4-26B-A4B-it-Q8_0.gguf",
          461785600,
          "75f58e20c32281d1adc086c0569d53f147e8d81a7b8493cf4a73a028415f67af",
        ),
        note: "Quantization-aware trained: near-lossless at 4 bits.",
      },
    ],
  },
  {
    id: "gemma-4-12b",
    name: "Gemma 4 12B",
    company: "Google",
    homepage: "https://ai.google.dev/gemma/docs/core",
    description:
      "Gemma 4's dense 12B model, paired with its Q8 MTP drafter. A good balance of quality and speed on a laptop.",
    preset: "gemma4",
    speculative: "mtp",
    draftTokens: 4,
    defaultQuant: "UD-Q4_K_XL",
    quants: [
      {
        id: "UD-Q3_K_XL",
        files: [
          f(
            GEMMA4_12B,
            "gemma-4-12b-it-UD-Q3_K_XL.gguf",
            6022684480,
            "30adc491834f9e57625331b5ae2a51d59a817458d6d9406eca4fd71ff88b9295",
          ),
        ],
        drafter: f(
          GEMMA4_12B,
          "MTP/mtp-gemma-4-12b-it-Q8_0.gguf",
          465109248,
          "145db9094bc0f85f1701e255a2ed216dcc9800fc8bc8631ad00905b456bd451b",
        ),
      },
      {
        id: "Q4_K_M",
        files: [
          f(
            GEMMA4_12B,
            "gemma-4-12b-it-Q4_K_M.gguf",
            7121861440,
            "0a270ec9fe6b34f4a0d33992b6135117b484ebc4766ab76b51d4ae8c457e4c42",
          ),
        ],
        drafter: f(
          GEMMA4_12B,
          "MTP/mtp-gemma-4-12b-it-Q8_0.gguf",
          465109248,
          "145db9094bc0f85f1701e255a2ed216dcc9800fc8bc8631ad00905b456bd451b",
        ),
      },
      {
        id: "UD-Q4_K_XL",
        files: [
          f(
            GEMMA4_12B,
            "gemma-4-12b-it-UD-Q4_K_XL.gguf",
            7366423360,
            "90fd944d227e9d9b68e7e2c7d5b57b79d4c66ed521b0919fbbd932cf834f6f8e",
          ),
        ],
        drafter: f(
          GEMMA4_12B,
          "MTP/mtp-gemma-4-12b-it-Q8_0.gguf",
          465109248,
          "145db9094bc0f85f1701e255a2ed216dcc9800fc8bc8631ad00905b456bd451b",
        ),
      },
      {
        id: "UD-Q5_K_XL",
        files: [
          f(
            GEMMA4_12B,
            "gemma-4-12b-it-UD-Q5_K_XL.gguf",
            8606021440,
            "d9d55dbb17c73cf274cc1e701a1564a5b35ec03ffde474e7c6c93c3562d8d825",
          ),
        ],
        drafter: f(
          GEMMA4_12B,
          "MTP/mtp-gemma-4-12b-it-Q8_0.gguf",
          465109248,
          "145db9094bc0f85f1701e255a2ed216dcc9800fc8bc8631ad00905b456bd451b",
        ),
      },
      {
        id: "Q6_K",
        files: [
          f(
            GEMMA4_12B,
            "gemma-4-12b-it-Q6_K.gguf",
            9786022720,
            "6f394336500bb5409bd68c31aa9d75097b5e6104f6cf30c82a09a7b64df41faf",
          ),
        ],
        drafter: f(
          GEMMA4_12B,
          "MTP/mtp-gemma-4-12b-it-Q8_0.gguf",
          465109248,
          "145db9094bc0f85f1701e255a2ed216dcc9800fc8bc8631ad00905b456bd451b",
        ),
      },
      {
        id: "Q8_0",
        files: [
          f(
            GEMMA4_12B,
            "gemma-4-12b-it-Q8_0.gguf",
            12669647680,
            "f20e7ff1be28c283eeeb18fc895733791c56a5851d5cd3fe9691b7f7d12afa72",
          ),
        ],
        drafter: f(
          GEMMA4_12B,
          "MTP/mtp-gemma-4-12b-it-Q8_0.gguf",
          465109248,
          "145db9094bc0f85f1701e255a2ed216dcc9800fc8bc8631ad00905b456bd451b",
        ),
      },
      {
        id: "QAT-UD-Q4_K_XL",
        label: "QAT UD-Q4_K_XL",
        files: [
          f(
            GEMMA4_12B_QAT,
            "gemma-4-12B-it-qat-UD-Q4_K_XL.gguf",
            6716356800,
            "90fd44e29e0d7cffeb0fd00dc73cfdab9ed0b0e95306ecf7821ea634c940c370",
          ),
        ],
        drafter: f(
          GEMMA4_12B_QAT,
          "MTP/mtp-gemma-4-12B-it-Q8_0.gguf",
          465127936,
          "f58dff98ecf17079c364b1205954ba85763a00ad076c5595040db0a828eaec1b",
        ),
        note: "Quantization-aware trained: near-lossless at 4 bits.",
      },
    ],
  },
  {
    id: "gemma-4-e4b",
    name: "Gemma 4 E4B",
    company: "Google",
    homepage: "https://ai.google.dev/gemma/docs/core",
    description:
      "Gemma 4's efficient 4B-effective model for fast everyday chat, paired with its Q8 MTP drafter.",
    preset: "gemma4",
    speculative: "mtp",
    draftTokens: 4,
    defaultQuant: "UD-Q4_K_XL",
    quants: [
      {
        id: "UD-Q3_K_XL",
        files: [
          f(
            GEMMA4_E4B,
            "gemma-4-E4B-it-UD-Q3_K_XL.gguf",
            4588440704,
            "7558880ee42b79ab732481bd7250e85c41d9ef044b22634b8a912eb184224009",
          ),
        ],
        drafter: f(
          GEMMA4_E4B,
          "MTP/mtp-gemma-4-E4B-it-Q8_0.gguf",
          98653248,
          "b6a723115efa510d3b3215db1e26790dae84cd08c2134a764f3d194f1f0c3376",
        ),
      },
      {
        id: "Q4_K_M",
        files: [
          f(
            GEMMA4_E4B,
            "gemma-4-E4B-it-Q4_K_M.gguf",
            4977171584,
            "85a896a047553e842f25297ee5b031d64ff30147d9c4af17b1e4b394cd1fab87",
          ),
        ],
        drafter: f(
          GEMMA4_E4B,
          "MTP/mtp-gemma-4-E4B-it-Q8_0.gguf",
          98653248,
          "b6a723115efa510d3b3215db1e26790dae84cd08c2134a764f3d194f1f0c3376",
        ),
      },
      {
        id: "UD-Q4_K_XL",
        files: [
          f(
            GEMMA4_E4B,
            "gemma-4-E4B-it-UD-Q4_K_XL.gguf",
            5126306944,
            "3cf61de12daa015ee0f7b68e7b7c541405bf220e1e942bad8b47cab827d7df80",
          ),
        ],
        drafter: f(
          GEMMA4_E4B,
          "MTP/mtp-gemma-4-E4B-it-Q8_0.gguf",
          98653248,
          "b6a723115efa510d3b3215db1e26790dae84cd08c2134a764f3d194f1f0c3376",
        ),
      },
      {
        id: "UD-Q5_K_XL",
        files: [
          f(
            GEMMA4_E4B,
            "gemma-4-E4B-it-UD-Q5_K_XL.gguf",
            6656154752,
            "9940a3eedd3dca186b09b1586006dafb1cc408c3fc53e73c313e48c0e3267825",
          ),
        ],
        drafter: f(
          GEMMA4_E4B,
          "MTP/mtp-gemma-4-E4B-it-Q8_0.gguf",
          98653248,
          "b6a723115efa510d3b3215db1e26790dae84cd08c2134a764f3d194f1f0c3376",
        ),
      },
      {
        id: "Q8_0",
        files: [
          f(
            GEMMA4_E4B,
            "gemma-4-E4B-it-Q8_0.gguf",
            8192953472,
            "f8854aa4480df62585a279e7ca0a881554fc18a41c59c4f62642d16a2ae47012",
          ),
        ],
        drafter: f(
          GEMMA4_E4B,
          "MTP/mtp-gemma-4-E4B-it-Q8_0.gguf",
          98653248,
          "b6a723115efa510d3b3215db1e26790dae84cd08c2134a764f3d194f1f0c3376",
        ),
      },
      {
        id: "QAT-UD-Q4_K_XL",
        label: "QAT UD-Q4_K_XL",
        files: [
          f(
            GEMMA4_E4B_QAT,
            "gemma-4-E4B-it-qat-UD-Q4_K_XL.gguf",
            4215695776,
            "df0fd4ee07072c607c29a0a1cb4f98918426cca12f45a2776bdd6ee6d09a4de3",
          ),
        ],
        drafter: f(
          GEMMA4_E4B_QAT,
          "MTP/mtp-gemma-4-E4B-it-Q8_0.gguf",
          98671936,
          "c566f6885963c83a0d868f9656287ed5d4f12a2b8f0c86a20524f89a96169ed2",
        ),
        note: "Quantization-aware trained: near-lossless at 4 bits.",
      },
    ],
  },
  {
    id: "gemma-4-e2b",
    name: "Gemma 4 E2B",
    company: "Google",
    homepage: "https://ai.google.dev/gemma/docs/core",
    description:
      "Gemma 4's smallest model. Quick to download and light on memory, paired with its Q8 MTP drafter.",
    preset: "gemma4",
    speculative: "mtp",
    draftTokens: 4,
    defaultQuant: "UD-Q4_K_XL",
    quants: [
      {
        id: "UD-Q4_K_XL",
        files: [
          f(
            GEMMA4_E2B,
            "gemma-4-E2B-it-UD-Q4_K_XL.gguf",
            3184496736,
            "b52f438017efaec5debf1c0d8be690571e212a07c312f1102bbce927258cfc32",
          ),
        ],
        drafter: f(
          GEMMA4_E2B,
          "MTP/mtp-gemma-4-E2B-it-Q8_0.gguf",
          97817664,
          "9eba819938efccfd6044f8af84e3bbfddc639a2bcf32ebc36420e6a649191919",
        ),
      },
      {
        id: "UD-Q5_K_XL",
        files: [
          f(
            GEMMA4_E2B,
            "gemma-4-E2B-it-UD-Q5_K_XL.gguf",
            4294176864,
            "47c7dd43f7223dd4cf8bfa5fe73b4eaaa9e91f286d7b29e7a60e9b747e7a2b63",
          ),
        ],
        drafter: f(
          GEMMA4_E2B,
          "MTP/mtp-gemma-4-E2B-it-Q8_0.gguf",
          97817664,
          "9eba819938efccfd6044f8af84e3bbfddc639a2bcf32ebc36420e6a649191919",
        ),
      },
      {
        id: "Q8_0",
        files: [
          f(
            GEMMA4_E2B,
            "gemma-4-E2B-it-Q8_0.gguf",
            5048352864,
            "605d3c2647d7c58c1e4b5375ccb5702acf94c2611b4c8d4877812f8fdd32d053",
          ),
        ],
        drafter: f(
          GEMMA4_E2B,
          "MTP/mtp-gemma-4-E2B-it-Q8_0.gguf",
          97817664,
          "9eba819938efccfd6044f8af84e3bbfddc639a2bcf32ebc36420e6a649191919",
        ),
      },
      {
        id: "QAT-UD-Q4_K_XL",
        label: "QAT UD-Q4_K_XL",
        files: [
          f(
            GEMMA4_E2B_QAT,
            "gemma-4-E2B-it-qat-UD-Q4_K_XL.gguf",
            2620370976,
            "e531007218dfab990486a5de7676a6932d6ea8dea233d1f698d7c21cf8a16889",
          ),
        ],
        drafter: f(
          GEMMA4_E2B_QAT,
          "MTP/mtp-gemma-4-E2B-it-Q8_0.gguf",
          97836352,
          "6d1d359ac7a5411a046236a1a687f207ebad50475d484235b95946ef329360cc",
        ),
        note: "Quantization-aware trained: near-lossless at 4 bits.",
      },
    ],
  },
  {
    id: "inkling-2-mini",
    name: "Inkling 2 Mini",
    company: "Thinking Machines Lab",
    homepage: "https://huggingface.co/unsloth/Inkling-2-Mini-GGUF",
    description:
      "Inkling 2 Mini, a 26B looped mixture-of-experts model, paired with Unsloth's Q8 DSpark drafter for speculative decoding.",
    preset: "inkling2",
    speculative: "dspark",
    draftTokens: 5,
    defaultQuant: "UD-Q4_K_M",
    quants: [
      {
        id: "UD-Q2_K_XL",
        files: [
          f(
            INKLING2,
            "Inkling-2-Mini-UD-Q2_K_XL.gguf",
            9138716608,
            "b42841608ea380ddde5a3f1125081357128a3c71b80d006246de4e31292fc6c1",
          ),
        ],
        drafter: f(
          INKLING2,
          "dspark-Inkling-2-Mini-Q8_0.gguf",
          503889952,
          "3da00cf7c31bbe5662b3c0d373ecf782d74d32ef43990acc158ce60c2add72e0",
        ),
      },
      {
        id: "UD-IQ3_XXS",
        files: [
          f(
            INKLING2,
            "Inkling-2-Mini-UD-IQ3_XXS.gguf",
            11663310784,
            "fd9ccedae17c1bb89744612fbb46730b5275f2a342133d0419776bd1ae311657",
          ),
        ],
        drafter: f(
          INKLING2,
          "dspark-Inkling-2-Mini-Q8_0.gguf",
          503889952,
          "3da00cf7c31bbe5662b3c0d373ecf782d74d32ef43990acc158ce60c2add72e0",
        ),
      },
      {
        id: "UD-Q3_K_XL",
        files: [
          f(
            INKLING2,
            "Inkling-2-Mini-UD-Q3_K_XL.gguf",
            13631779296,
            "e2d03e8c92ac21cff0e3309b95f40dfd27d1825184f0d2bc09db249797273639",
          ),
        ],
        drafter: f(
          INKLING2,
          "dspark-Inkling-2-Mini-Q8_0.gguf",
          503889952,
          "3da00cf7c31bbe5662b3c0d373ecf782d74d32ef43990acc158ce60c2add72e0",
        ),
      },
      {
        id: "UD-IQ4_XS",
        files: [
          f(
            INKLING2,
            "Inkling-2-Mini-UD-IQ4_XS.gguf",
            15733756512,
            "374970bf6f151fc50da49419751c3e77b82e373a3b9445ded617bd386cd12163",
          ),
        ],
        drafter: f(
          INKLING2,
          "dspark-Inkling-2-Mini-Q8_0.gguf",
          503889952,
          "3da00cf7c31bbe5662b3c0d373ecf782d74d32ef43990acc158ce60c2add72e0",
        ),
      },
      {
        id: "UD-Q4_K_M",
        files: [
          f(
            INKLING2,
            "Inkling-2-Mini-UD-Q4_K_M.gguf",
            16610544608,
            "78fcedcf93c5d1bfe83e225513b71392bb52259be0eaa5f8899c856a2e5834ae",
          ),
        ],
        drafter: f(
          INKLING2,
          "dspark-Inkling-2-Mini-Q8_0.gguf",
          503889952,
          "3da00cf7c31bbe5662b3c0d373ecf782d74d32ef43990acc158ce60c2add72e0",
        ),
      },
      {
        id: "UD-Q4_K_XL",
        files: [
          f(
            INKLING2,
            "Inkling-2-Mini-UD-Q4_K_XL.gguf",
            17629760736,
            "e64276656f072e9b2197a61723667cbdb71da66a716ffd966e572c21088f3cd3",
          ),
        ],
        drafter: f(
          INKLING2,
          "dspark-Inkling-2-Mini-Q8_0.gguf",
          503889952,
          "3da00cf7c31bbe5662b3c0d373ecf782d74d32ef43990acc158ce60c2add72e0",
        ),
      },
    ],
  },
];
