export interface DebugState {
  openDevToolsOnStart?: boolean;
  enableDragDebug?: boolean;
}

export const EMPTY_DEBUG_STATE: DebugState = {
  openDevToolsOnStart: false,
  enableDragDebug: false,
};
