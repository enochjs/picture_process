import type { PreviewSelection } from "@/types/preview";
import type { ImageEditState } from "@/types/image";
import type { OperationRecord } from "@/types/operationRecord";
import { getRecordOutputs } from "@/lib/operationSteps";

export const IMAGE_STORE_PERSIST_KEY = "picture-process-image-store";

export interface PersistedImageSession {
  records: OperationRecord[];
  selectedRecordId: string | null;
  previewSelection: PreviewSelection | null;
  expandedRecordIds: Record<string, boolean>;
  editStates: Record<string, ImageEditState>;
}

export function pickPersistedSession(state: PersistedImageSession): PersistedImageSession {
  return {
    records: state.records,
    selectedRecordId: state.selectedRecordId,
    previewSelection: state.previewSelection,
    expandedRecordIds: state.expandedRecordIds,
    editStates: state.editStates,
  };
}

export function serializePersistedSession(session: PersistedImageSession): string {
  return JSON.stringify(session);
}

export function parsePersistedSession(raw: string): PersistedImageSession | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedImageSession>;
    return sanitizePersistedSession(parsed);
  } catch {
    return null;
  }
}

export function sanitizePersistedSession(
  persisted: Partial<PersistedImageSession>,
): PersistedImageSession {
  const records = Array.isArray(persisted.records) ? persisted.records : [];

  if (records.length === 0) {
    return {
      records: [],
      selectedRecordId: null,
      previewSelection: null,
      expandedRecordIds: {},
      editStates: {},
    };
  }

  const fileIds = new Set(records.flatMap((record) => record.files.map((f) => f.id)));
  const outputIds = new Set(
    records.flatMap((record) => getRecordOutputs(record).map((output) => output.id)),
  );

  let selectedRecordId = persisted.selectedRecordId ?? null;
  if (!selectedRecordId || !records.some((record) => record.id === selectedRecordId)) {
    selectedRecordId = records[0]?.id ?? null;
  }

  const selectedRecord = records.find((record) => record.id === selectedRecordId);

  let previewSelection = persisted.previewSelection ?? null;
  if (previewSelection?.kind === "file" && !fileIds.has(previewSelection.fileId)) {
    previewSelection = selectedRecord?.files[0]
      ? { kind: "file", fileId: selectedRecord.files[0].id }
      : null;
  }
  if (previewSelection?.kind === "output" && !outputIds.has(previewSelection.outputId)) {
    previewSelection = selectedRecord?.files[0]
      ? { kind: "file", fileId: selectedRecord.files[0].id }
      : null;
  }

  const editStates = Object.fromEntries(
    Object.entries(persisted.editStates ?? {}).filter(([fileId]) => fileIds.has(fileId)),
  );

  return {
    records,
    selectedRecordId,
    previewSelection,
    expandedRecordIds: persisted.expandedRecordIds ?? {},
    editStates,
  };
}
