import React, { useMemo, useState } from "react";

import { Column, TableView } from "./TableView";
import { Checkbox } from "./Checkbox";
import { ModelDownloadStatus } from "./ModelDownloadStatus";
import { useSharedState } from "../contexts/SharedStateContext";
import { useChat } from "../contexts/ChatContext";
import { clippyApi } from "../clippyApi";
import { MODEL_CATALOG } from "../../catalog";
import {
  CatalogFamily,
  CatalogQuant,
  catalogModelId,
  estimateMemoryBytes,
  formatBytes,
  getMemoryFit,
  HuggingFaceOption,
  ManagedModel,
  MEMORY_FIT_LABELS,
  NgramTable,
} from "../../models";
import { isModelDownloading } from "../../helpers/model-helpers";

type ListRow =
  | { kind: "family"; key: string; family: CatalogFamily }
  | { kind: "model"; key: string; model: ManagedModel };

export const SettingsModel: React.FC = () => {
  const { models, settings, system } = useSharedState();
  const { isModelLoaded, loadedModelName } = useChat();
  const [selectedKey, setSelectedKey] = useState<string>(() => {
    const selected = settings.selectedModel
      ? models[settings.selectedModel]
      : undefined;
    return selected?.familyId
      ? `family:${selected.familyId}`
      : selected
        ? `model:${selected.id}`
        : `family:${MODEL_CATALOG[0].id}`;
  });
  const [tableKey, setTableKey] = useState(0);

  const rows: ListRow[] = useMemo(
    () => [
      ...MODEL_CATALOG.map((family) => ({
        kind: "family" as const,
        key: `family:${family.id}`,
        family,
      })),
      ...Object.values(models || {})
        .filter((model) => model.source !== "catalog")
        .sort((left, right) => left.name.localeCompare(right.name))
        .map((model) => ({
          kind: "model" as const,
          key: `model:${model.id}`,
          model,
        })),
    ],
    [models],
  );

  const familyModels = (familyId: string) =>
    Object.values(models || {}).filter((model) => model.familyId === familyId);

  const columns: Array<Column> = [
    { key: "status", header: "Status", width: 65 },
    { key: "name", header: "Name" },
    { key: "company", header: "Company" },
    { key: "downloaded", header: "Downloaded" },
  ];

  const statusFor = (ids: string[]) =>
    isModelLoaded && loadedModelName && ids.includes(loadedModelName)
      ? "Loaded"
      : settings.selectedModel && ids.includes(settings.selectedModel)
        ? "Selected"
        : "";

  const data = rows.map((row) => {
    if (row.kind === "family") {
      const entries = familyModels(row.family.id);
      const downloaded = entries.filter((model) => model.downloaded);
      return {
        status: statusFor(entries.map((model) => model.id)),
        name: row.family.name,
        company: row.family.company,
        downloaded: downloaded.length
          ? downloaded.map((model) => model.quant).join(", ")
          : entries.some(isModelDownloading)
            ? "Downloading…"
            : "No",
      };
    }
    return {
      status: statusFor([row.model.id]),
      name: row.model.name,
      company:
        row.model.company || (row.model.source === "file" ? "Local file" : ""),
      downloaded: row.model.downloaded
        ? "Yes"
        : isModelDownloading(row.model)
          ? "Downloading…"
          : "No",
    };
  });

  const selectedIndex = Math.max(
    0,
    rows.findIndex((row) => row.key === selectedKey),
  );
  const selectedRow = rows[selectedIndex];

  const selectModelRow = (id: string) => {
    const model = models[id];
    setSelectedKey(
      model?.familyId ? `family:${model.familyId}` : `model:${id}`,
    );
    setTableKey((key) => key + 1);
  };

  return (
    <div>
      <p>
        Pick a model and the size (quant) to download. Bigger quants are smarter
        but slower and need more memory. Every model in the list uses
        speculative decoding (MTP or DSpark) to answer faster. Models are kept
        in the shared Hugging Face cache, so <code>llama-server -hf</code> can
        use them too.
      </p>

      <AddModel onAdded={selectModelRow} />

      <TableView
        key={tableKey}
        columns={columns}
        data={data}
        onRowSelect={(index) => setSelectedKey(rows[index].key)}
        initialSelectedIndex={selectedIndex}
      />

      {selectedRow?.kind === "family" && (
        <FamilyDetails
          key={selectedRow.family.id}
          family={selectedRow.family}
          totalMemory={system?.totalMemory || 0}
        />
      )}
      {selectedRow?.kind === "model" && (
        <ModelDetails
          key={selectedRow.model.id}
          model={models[selectedRow.model.id]}
          totalMemory={system?.totalMemory || 0}
        />
      )}
    </div>
  );
};

const FamilyDetails: React.FC<{
  family: CatalogFamily;
  totalMemory: number;
}> = ({ family, totalMemory }) => {
  const { models, settings } = useSharedState();
  const [quantId, setQuantId] = useState(() => {
    const selected = settings.selectedModel
      ? models[settings.selectedModel]
      : undefined;
    if (selected?.familyId === family.id && selected.quant) {
      return selected.quant;
    }
    const downloaded = Object.values(models).find(
      (model) => model.familyId === family.id && model.downloaded,
    );
    return downloaded?.quant || family.defaultQuant;
  });
  const quant =
    family.quants.find((item) => item.id === quantId) || family.quants[0];
  const [ngramTableId, setNgramTableId] = useState("");
  const table = family.ngramTables?.find(
    (item) => item.id === ngramTableId && !item.bundledWith.includes(quant.id),
  );
  const id = catalogModelId(family.id, quant.id, table?.id);

  const quantFiles = (item: CatalogQuant, override?: NgramTable) =>
    override ? item.files.slice(0, 1) : item.files;
  const quantSize = (item: CatalogQuant, override?: NgramTable) =>
    [...quantFiles(item, override), item.drafter, override?.file]
      .filter(Boolean)
      .reduce((total, file) => total + (file?.size || 0), 0);
  const quantMemory = (item: CatalogQuant, override?: NgramTable) =>
    estimateMemoryBytes(quantFiles(item, override), {
      drafter: item.drafter,
      preset: family.preset,
      ngramTable: override?.file,
    });

  const required = quantMemory(quant, table);
  const fit = getMemoryFit(required, totalMemory);
  const bundledTable = family.ngramTables?.find((item) =>
    item.bundledWith.includes(quant.id),
  );

  const quantRepo = quant.files[0].repo;

  return (
    <fieldset style={{ marginTop: 15 }}>
      <legend>{family.name}</legend>
      <p>{family.description}</p>
      <p>
        <a href={family.homepage} target="_blank" rel="noopener noreferrer">
          Model homepage
        </a>
      </p>
      <p>
        GGUF quants by {formatPublisher(quantRepo)} from{" "}
        <a
          href={`https://huggingface.co/${quantRepo}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {quantRepo}
        </a>
        . <code>UD-</code> quants are Unsloth Dynamic: sensitive layers stay at
        higher precision, so they beat plain quants of the same size.
        {quant.id.startsWith("QAT") &&
          " QAT builds come from quantization-aware training and lose almost nothing at 4 bits."}
      </p>

      <div className="field-row-stacked">
        <label htmlFor="quant">Quant (download size, memory fit)</label>
        <select
          id="quant"
          value={quant.id}
          onChange={(event) => setQuantId(event.target.value)}
        >
          {family.quants.map((item) => {
            const entry = models[catalogModelId(family.id, item.id)];
            const itemFit = getMemoryFit(quantMemory(item), totalMemory);
            return (
              <option key={item.id} value={item.id}>
                {item.label || item.id} — {formatBytes(quantSize(item))} —{" "}
                {MEMORY_FIT_LABELS[itemFit]}
                {item.id === family.defaultQuant ? " — recommended" : ""}
                {entry?.downloaded ? " — ✓ downloaded" : ""}
              </option>
            );
          })}
        </select>
      </div>

      {family.ngramTables && (
        <div className="field-row-stacked" style={{ marginTop: 8 }}>
          <label htmlFor="ngramTable">N-gram table precision</label>
          <select
            id="ngramTable"
            value={table?.id || ""}
            onChange={(event) => setNgramTableId(event.target.value)}
          >
            <option value="">
              Bundled with this quant
              {bundledTable ? ` (${bundledTable.id})` : ""}
            </option>
            {family.ngramTables
              .filter((item) => !item.bundledWith.includes(quant.id))
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id} — {formatBytes(item.file.size)} instead of the
                  bundled table
                </option>
              ))}
          </select>
        </div>
      )}

      <p style={{ marginTop: 8 }}>
        Needs about {formatBytes(required)} of{" "}
        {formatBytes(totalMemory) || "your"} memory: {MEMORY_FIT_LABELS[fit]}.
        {fit === "tight" &&
          " Close other large apps before loading, or pick a smaller quant."}
        {fit === "too-big" &&
          " Loading will probably fail or swap heavily. Pick a smaller quant."}
        {quant.note ? ` ${quant.note}` : ""}
      </p>
      {family.preset === "qwen4" && (
        <p>
          On AMD (ROCm) GPUs, Clippy currently runs Qwen4 without MTP even if
          the box below is ticked: llama.cpp b13045 crashes the GPU in
          Qwen4&apos;s MTP path. Without MTP it still decodes at about 100
          tokens/s on a Radeon 860M.
        </p>
      )}

      <ModelActions
        id={id}
        model={models[id]}
        speculative={family.speculative}
        onEnsure={() =>
          clippyApi.ensureCatalogModel(family.id, quant.id, table?.id)
        }
      />
    </fieldset>
  );
};

const ModelDetails: React.FC<{
  model?: ManagedModel;
  totalMemory: number;
}> = ({ model, totalMemory }) => {
  if (!model) return null;
  const fit = getMemoryFit(model.size + 1.5e9, totalMemory);

  return (
    <fieldset style={{ marginTop: 15 }}>
      <legend>{model.name}</legend>
      {model.description && <p>{model.description}</p>}
      <p>
        {formatBytes(model.size)} — {MEMORY_FIT_LABELS[fit]}
        {model.architecture ? ` — architecture ${model.architecture}` : ""}
        {model.speculative
          ? ` — ${model.speculative === "dspark" ? "DSpark" : "MTP"} available`
          : " — no MTP head found"}
      </p>
      {model.homepage && (
        <p>
          <a href={model.homepage} target="_blank" rel="noopener noreferrer">
            Visit Homepage
          </a>
        </p>
      )}
      <ModelActions
        id={model.id}
        model={model}
        speculative={model.speculative}
        onEnsure={async () => model.id}
      />
    </fieldset>
  );
};

const ModelActions: React.FC<{
  id: string;
  model?: ManagedModel;
  speculative?: "mtp" | "dspark";
  onEnsure: () => Promise<string>;
}> = ({ id, model, speculative, onEnsure }) => {
  const { settings, models } = useSharedState();
  const {
    isModelLoaded,
    isModelLoading,
    loadedModelName,
    loadModel,
    unloadModel,
  } = useChat();
  const [error, setError] = useState<string>();

  const isDownloading = isModelDownloading(model);
  const isDefaultModel = settings.selectedModel === id;
  const isLoadedModel = isModelLoaded && loadedModelName === id;

  const run = async (action: () => Promise<unknown>) => {
    setError(undefined);
    try {
      await action();
    } catch (actionError) {
      setError(getErrorMessage(actionError));
    }
  };

  const handleDownload = () =>
    run(async () => clippyApi.downloadModel(await onEnsure()));

  const handleMakeDefault = () =>
    run(async () => {
      if (loadedModelName && loadedModelName !== id) await unloadModel();
      await clippyApi.setState("settings.selectedModel", id);
    });

  const handleDelete = () =>
    run(async () => {
      const usesFiles =
        loadedModelName &&
        (loadedModelName === id ||
          (model?.files || []).some((file) =>
            models[loadedModelName]?.files.some(
              (other) => other.sha256 === file.sha256,
            ),
          ));
      if (usesFiles) await unloadModel();
      if (model?.source === "file") {
        await clippyApi.removeModel(id);
      } else {
        await clippyApi.deleteModel(id);
      }
    });

  const handleSpeculative = (enabled: boolean) =>
    run(async () => clippyApi.setModelSpeculative(await onEnsure(), enabled));

  const partial = model?.partialBytes || 0;
  const downloadLabel =
    partial > 0
      ? `Resume download (${formatBytes(partial)} of ${formatBytes(model?.size || 0)})`
      : "Download";

  return (
    <div>
      {speculative && (
        <Checkbox
          id={`speculative-${id}`}
          label={`Speculative decoding (${speculative === "dspark" ? "DSpark drafter" : "MTP"}) for faster answers`}
          checked={model ? model.speculativeEnabled : settings.useMtp !== false}
          onChange={(checked) => void handleSpeculative(checked)}
        />
      )}
      {isLoadedModel && (
        <p style={{ fontSize: "0.9em" }}>
          Changes to speculative decoding apply the next time the model loads.
        </p>
      )}

      <div
        style={{ marginTop: 10, display: "flex", gap: 10, flexWrap: "wrap" }}
      >
        {!model?.downloaded ? (
          isDownloading ? (
            <button onClick={() => void clippyApi.cancelModelDownload(id)}>
              Pause download
            </button>
          ) : (
            <button onClick={() => void handleDownload()}>
              {downloadLabel}
            </button>
          )
        ) : (
          <>
            <button
              disabled={isDefaultModel}
              onClick={() => void handleMakeDefault()}
            >
              {isDefaultModel
                ? "Clippy uses this model"
                : "Make Clippy use this model"}
            </button>
            {(isDefaultModel || isLoadedModel) && (
              <button
                disabled={isModelLoading}
                onClick={() =>
                  void run(() => (isLoadedModel ? unloadModel() : loadModel()))
                }
              >
                {isModelLoading
                  ? "Loading..."
                  : isLoadedModel
                    ? "Unload Model"
                    : "Load Model"}
              </button>
            )}
          </>
        )}
        {(model?.downloaded || partial > 0 || model?.source === "file") && (
          <button disabled={isDownloading} onClick={() => void handleDelete()}>
            {model?.source === "file"
              ? "Remove from list"
              : model?.downloaded
                ? "Delete Model"
                : "Delete partial download"}
          </button>
        )}
      </div>
      {error && <p style={{ color: "#a00000" }}>{error}</p>}
      <div style={{ marginTop: 10 }}>
        <ModelDownloadStatus model={model} />
      </div>
    </div>
  );
};

const AddModel: React.FC<{ onAdded: (id: string) => void }> = ({ onAdded }) => {
  const { system } = useSharedState();
  const [source, setSource] = useState("");
  const [options, setOptions] = useState<HuggingFaceOption[]>([]);
  const [selectedOption, setSelectedOption] = useState(0);
  const [isResolving, setIsResolving] = useState(false);
  const [error, setError] = useState<string>();

  const handleResolve = async () => {
    setIsResolving(true);
    setError(undefined);
    setOptions([]);
    try {
      const resolved = await clippyApi.resolveHuggingFaceSource(source);
      setOptions(resolved);
      setSelectedOption(0);
    } catch (resolveError) {
      setError(getErrorMessage(resolveError));
    } finally {
      setIsResolving(false);
    }
  };

  const handleDownload = async () => {
    const option = options[selectedOption];
    if (!option) return;
    setError(undefined);
    try {
      const id = await clippyApi.addModelFromHuggingFace(option);
      setOptions([]);
      setSource("");
      onAdded(id);
    } catch (addError) {
      setError(getErrorMessage(addError));
    }
  };

  const handleAddLocalFile = async () => {
    setError(undefined);
    try {
      const id = await clippyApi.addModelFromFile();
      if (id) onAdded(id);
    } catch (addError) {
      setError(getErrorMessage(addError));
    }
  };

  return (
    <fieldset style={{ marginBottom: 15 }}>
      <legend>Add a model that is not in the list</legend>
      <div className="field-row-stacked">
        <label htmlFor="huggingFaceSource">
          Paste a Hugging Face link or repository name here:
        </label>
        <input
          id="huggingFaceSource"
          type="text"
          placeholder="e.g. unsloth/Qwen4-35B-A3B-GGUF"
          value={source}
          onChange={(event) => setSource(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && source.trim()) void handleResolve();
          }}
        />
      </div>
      <button
        disabled={isResolving || !source.trim()}
        onClick={() => void handleResolve()}
        style={{ marginTop: 8 }}
      >
        {isResolving ? "Looking up files..." : "Find quants"}
      </button>

      {options.length > 0 && (
        <div className="field-row-stacked" style={{ marginTop: 8 }}>
          <label htmlFor="huggingFaceFile">Quant (download size, fit)</label>
          <select
            id="huggingFaceFile"
            value={selectedOption}
            onChange={(event) => setSelectedOption(Number(event.target.value))}
          >
            {options.map((option, index) => (
              <option key={option.key} value={index}>
                {option.label} — {formatBytes(option.size)} —{" "}
                {
                  MEMORY_FIT_LABELS[
                    getMemoryFit(
                      estimateMemoryBytes(option.files, {
                        drafter: option.drafter,
                      }),
                      system?.totalMemory || 0,
                    )
                  ]
                }
              </option>
            ))}
          </select>
          {options[selectedOption]?.drafter && (
            <p>
              Also downloads the drafter{" "}
              <code>{options[selectedOption].drafter?.path}</code> for MTP.
            </p>
          )}
          <button
            onClick={() => void handleDownload()}
            style={{ marginTop: 8 }}
          >
            Download
          </button>
        </div>
      )}

      <p style={{ marginTop: 12 }}>
        Or use a GGUF that is already on your disk. Split models (…-00001-of-…)
        and drafters in the same folder are picked up automatically.
      </p>
      <button onClick={() => void handleAddLocalFile()}>
        Load GGUF from file…
      </button>
      {error && <p style={{ color: "#a00000" }}>{error}</p>}
    </fieldset>
  );
};

function formatPublisher(repo: string): string {
  const owner = repo.split("/")[0];
  return owner === "unsloth"
    ? "Unsloth"
    : owner.charAt(0).toUpperCase() + owner.slice(1);
}

function getErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    "",
  );
}
