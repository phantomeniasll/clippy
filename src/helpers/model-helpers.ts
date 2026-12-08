import { ManagedModel, ModelState } from "../models";

export function isModelDownloading(model?: ManagedModel) {
  return model?.download?.state === "progressing";
}

export function isModelReady(model?: ManagedModel) {
  return Boolean(model?.downloaded);
}

export function areAnyModelsReadyOrDownloading(models: ModelState) {
  return Object.values(models).some((model) => {
    return model.downloaded || isModelDownloading(model);
  });
}
