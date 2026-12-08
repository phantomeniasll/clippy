import { app } from "electron";
import { execFile } from "child_process";
import { Versions } from "../../types/interfaces";
import { getLlamaServerExecutable } from "../llama-server";

let llamaCppVersion: Promise<string> | undefined;

/**
 * Get the versions of the application
 *
 * @returns {Versions} The versions of the application
 */
export async function getVersions(): Promise<Versions> {
  const versions = {
    ...process.versions,
    clippy: app.getVersion(),
    llamaCpp: await getLlamaCppVersion(),
  } as Versions;

  return versions;
}

function getLlamaCppVersion(): Promise<string> {
  llamaCppVersion ??= new Promise((resolve) => {
    execFile(
      getLlamaServerExecutable(),
      ["--version"],
      { timeout: 10_000 },
      (error, stdout, stderr) => {
        const match = `${stdout}\n${stderr}`.match(/build (\d+)/);
        resolve(match ? `b${match[1]}` : error ? "unavailable" : "unknown");
      },
    );
  });
  return llamaCppVersion;
}
