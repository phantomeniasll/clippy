import { app } from "electron";

import { ClippyDebugInfo } from "../types/interfaces";
import { getVersions } from "./helpers/getVersions";
import { getHubCacheDir } from "./hf-cache";
import {
  getLlamaServerExecutable,
  getLlamaServerManager,
} from "./llama-server";

/**
 * Collects what is useful for a bug report about loading models.
 *
 * @returns {Promise<ClippyDebugInfo>} The debug information
 */
export async function getClippyDebugInfo(): Promise<ClippyDebugInfo> {
  const versions = await getVersions();
  return {
    platform: process.platform,
    arch: process.arch,
    versions: { ...process.versions, llamaCpp: versions.llamaCpp },
    llamaServer: getLlamaServerExecutable(),
    hubCache: getHubCacheDir(),
    lastLlamaServerError: getLlamaServerManager().getLastError(),
    gpu: await app.getGPUInfo("basic"),
  };
}
