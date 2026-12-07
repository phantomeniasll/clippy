import React from "react";

import { formatBytes, ManagedModel } from "../../models";
import { Progress } from "./Progress";

/** Progress line and bar for a model download, or its last error. */
export const ModelDownloadStatus: React.FC<{ model?: ManagedModel }> = ({
  model,
}) => {
  const download = model?.download;
  if (!model || !download) return null;

  if (download.state === "error") {
    return (
      <p style={{ color: "#a00000" }}>
        Download stopped: {download.error}
        {model.partialBytes
          ? " Already downloaded data is kept; select Resume to continue."
          : ""}
      </p>
    );
  }

  const percent = download.totalBytes
    ? (download.receivedBytes / download.totalBytes) * 100
    : 0;
  return (
    <div>
      <p>
        Downloading {download.label ? `${download.label} of ` : ""}
        {model.name}… {formatBytes(download.receivedBytes)} of{" "}
        {formatBytes(download.totalBytes)}
        {download.bytesPerSecond > 0
          ? ` (${formatBytes(download.bytesPerSecond)}/s)`
          : ""}
      </p>
      <Progress progress={percent} />
    </div>
  );
};
