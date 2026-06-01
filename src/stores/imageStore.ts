import { create } from "zustand";
import {
  normalizeImageFormat,
  type CompressOperation,
  type ConvertOperation,
  type CropOperation,
  type ImageEditState,
  type ImageFile,
  type RotateOperation,
} from "@/types/image";
import type { OperationRecord, OperationStep, ProcessedOutput } from "@/types/operationRecord";
import { defaultRecordName } from "@/lib/naming";
import type { CropRect } from "@/lib/cropGeometry";
import { extensionFromPath } from "@/lib/outputFile";
import {
  buildNextOperationStepMeta,
  getRecordOutputs,
  isRecordNonEmpty,
} from "@/lib/operationSteps";
import type { PreviewSelection } from "@/types/preview";

export type { PreviewSelection } from "@/types/preview";

export interface CropOverlayState extends CropRect {
  targetKey: string;
  imageWidth: number;
  imageHeight: number;
}

interface ImageStore {
  records: OperationRecord[];
  selectedRecordId: string | null;
  previewSelection: PreviewSelection | null;
  expandedRecordIds: Record<string, boolean>;
  editStates: Record<string, ImageEditState>;
  previewTrigger: number;
  previewLoadingByFileId: Record<string, boolean>;
  /** 底部「原始」Tab 多选：按原图 fileId */
  batchCheckedOriginalIds: Record<string, boolean>;
  /** 底部「操作后」Tab 多选：按 output.id，与原始 Tab 互不联动 */
  batchCheckedOutputIds: Record<string, boolean>;
  activeEditTab: string;
  cropOverlay: CropOverlayState | null;

  createRecordWithFiles: (files: ImageFile[]) => void;
  removeFile: (id: string) => void;
  removeFiles: (ids: string[]) => void;
  removeOutputs: (outputIds: string[]) => void;
  selectRecord: (recordId: string | null) => void;
  selectOriginalFile: (fileId: string) => void;
  selectOutputPreview: (outputId: string) => void;
  renameRecord: (recordId: string, name: string) => void;
  removeRecord: (recordId: string) => void;
  setRecordExpanded: (recordId: string, expanded: boolean) => void;
  appendOperationStep: (payload: {
    recordId: string;
    operationName: string;
    sourceStepId: string | null;
    items: Array<{
      originalFileId: string;
      sourceOutputId: string | null;
      displayName: string;
      previewPath: string;
      format?: string;
      width?: number;
      height?: number;
      size?: number;
    }>;
  }) => string | null;
  mergeCompressIntoEditStates: (fileIds: string[], op: CompressOperation) => void;
  mergeRotateIntoEditStates: (fileIds: string[], op: RotateOperation) => void;
  mergeConvertIntoEditStates: (fileIds: string[], op: ConvertOperation) => void;
  mergeCropIntoEditStates: (fileIds: string[], op: CropOperation) => void;
  setActiveEditTab: (tab: string) => void;
  setCropOverlay: (overlay: CropOverlayState | null) => void;
  updateCropRect: (rect: CropRect) => void;
  clearCropOverlay: () => void;
  bumpPreviewRefresh: () => void;
  toggleBatchCheckOriginal: (fileId: string) => void;
  toggleBatchCheckOutput: (outputId: string) => void;
  toggleSelectAllBatchOriginals: (fileIds: string[]) => void;
  toggleSelectAllBatchOutputs: (outputIds: string[]) => void;
  /** 操作成功后清空底部「原始 / 操作后」批量勾选 */
  clearBatchChecks: () => void;
  resetCompress: (fileId: string) => void;
  setDraftCompress: (fileId: string, op: CompressOperation | undefined) => void;
  clearOperations: (fileId: string) => void;
  setPreviewPath: (fileId: string, previewPath: string) => void;
  updateFileDimensions: (fileId: string, width: number, height: number) => void;
  setPreviewLoading: (fileId: string, loading: boolean) => void;
}

function newId(): string {
  return crypto.randomUUID();
}

export const useImageStore = create<ImageStore>((set, get) => ({
  records: [],
  selectedRecordId: null,
  previewSelection: null,
  expandedRecordIds: {},
  editStates: {},
  previewTrigger: 0,
  previewLoadingByFileId: {},
  batchCheckedOriginalIds: {},
  batchCheckedOutputIds: {},
  activeEditTab: "compress",
  cropOverlay: null,

  createRecordWithFiles: (files) => {
    if (files.length === 0) {
      return;
    }

    const createdAt = Date.now();
    const recordId = newId();
    const editStates = { ...get().editStates };
    for (const file of files) {
      editStates[file.id] = { fileId: file.id, appliedOperations: [] };
    }

    set((state) => ({
      records: [
        {
          id: recordId,
          name: defaultRecordName(createdAt),
          createdAt,
          files,
          operationSteps: [],
        },
        ...state.records,
      ],
      selectedRecordId: recordId,
      previewSelection: files[0]
        ? { kind: "file" as const, fileId: files[0].id }
        : null,
      batchCheckedOriginalIds: {},
      batchCheckedOutputIds: {},
      expandedRecordIds: {
        ...state.expandedRecordIds,
        [recordId]: true,
      },
      editStates,
    }));
  },

  removeFile: (id) => get().removeFiles([id]),

  removeFiles: (ids) =>
    set((state) => {
      if (ids.length === 0) {
        return state;
      }

      const idSet = new Set(ids);
      const editStates = Object.fromEntries(
        Object.entries(state.editStates).filter(([fileId]) => !idSet.has(fileId)),
      );
      const previewLoadingByFileId = Object.fromEntries(
        Object.entries(state.previewLoadingByFileId).filter(
          ([fileId]) => !idSet.has(fileId),
        ),
      );
      const batchCheckedOriginalIds = Object.fromEntries(
        Object.entries(state.batchCheckedOriginalIds).filter(
          ([fileId]) => !idSet.has(fileId),
        ),
      );
      const records = state.records.map((record) => ({
        ...record,
        files: record.files.filter((file) => !idSet.has(file.id)),
      }));

      let previewSelection = state.previewSelection;
      let selectedRecordId = state.selectedRecordId;

      if (
        previewSelection?.kind === "file" &&
        idSet.has(previewSelection.fileId)
      ) {
        const current = records.find((record) => record.id === selectedRecordId);
        const nextFile = current?.files[0];
        if (nextFile) {
          previewSelection = { kind: "file", fileId: nextFile.id };
        } else {
          const firstOutput = current ? getRecordOutputs(current)[0] : undefined;
          previewSelection = firstOutput
            ? { kind: "output", outputId: firstOutput.id }
            : null;
        }
      }

      const nonEmpty = records.filter(isRecordNonEmpty);
      if (
        selectedRecordId &&
        !nonEmpty.some((record) => record.id === selectedRecordId)
      ) {
        selectedRecordId = nonEmpty[0]?.id ?? null;
        const firstRecord = nonEmpty[0];
        const firstFile = firstRecord?.files[0];
        const firstOutput = firstRecord ? getRecordOutputs(firstRecord)[0] : undefined;
        previewSelection = firstFile
          ? { kind: "file", fileId: firstFile.id }
          : firstOutput
            ? { kind: "output", outputId: firstOutput.id }
            : null;
      }

      if (previewSelection?.kind === "output" && selectedRecordId) {
        const record = nonEmpty.find((entry) => entry.id === selectedRecordId);
        const outputId = previewSelection.outputId;
        const still = record
          ? getRecordOutputs(record).some((output) => output.id === outputId)
          : false;
        if (!still) {
          const fallback = record?.files[0];
          previewSelection = fallback ? { kind: "file", fileId: fallback.id } : null;
        }
      }

      const aliveOutputIds = new Set(
        nonEmpty.flatMap((record) => getRecordOutputs(record).map((output) => output.id)),
      );
      const batchCheckedOutputIds = Object.fromEntries(
        Object.entries(state.batchCheckedOutputIds).filter(([outputId]) =>
          aliveOutputIds.has(outputId),
        ),
      );

      return {
        records: nonEmpty,
        editStates,
        previewLoadingByFileId,
        batchCheckedOriginalIds,
        batchCheckedOutputIds,
        previewSelection,
        selectedRecordId,
      };
    }),

  removeOutputs: (outputIds) =>
    set((state) => {
      if (outputIds.length === 0) {
        return state;
      }

      const outputIdSet = new Set(outputIds);
      const records = state.records.map((record) => ({
        ...record,
        operationSteps: record.operationSteps
          .map((step) => ({
            ...step,
            outputs: step.outputs.filter((output) => !outputIdSet.has(output.id)),
          }))
          .filter((step) => step.outputs.length > 0),
      }));

      let previewSelection = state.previewSelection;
      if (
        previewSelection?.kind === "output" &&
        outputIdSet.has(previewSelection.outputId)
      ) {
        const record = records.find((entry) => entry.id === state.selectedRecordId);
        const nextFile = record?.files[0];
        previewSelection = nextFile ? { kind: "file", fileId: nextFile.id } : null;
      }

      const aliveOutputIds = new Set(
        records.flatMap((record) => getRecordOutputs(record).map((output) => output.id)),
      );
      const batchCheckedOutputIds = Object.fromEntries(
        Object.entries(state.batchCheckedOutputIds).filter(([id]) =>
          aliveOutputIds.has(id),
        ),
      );

      return {
        records,
        previewSelection,
        batchCheckedOutputIds,
      };
    }),

  selectRecord: (recordId) =>
    set((state) => {
      if (!recordId) {
        return {
          selectedRecordId: null,
          previewSelection: null,
          batchCheckedOriginalIds: {},
          batchCheckedOutputIds: {},
        };
      }

      const record = state.records.find((r) => r.id === recordId);
      const first = record?.files[0];
      return {
        selectedRecordId: recordId,
        previewSelection: first ? { kind: "file" as const, fileId: first.id } : null,
        batchCheckedOriginalIds: {},
        batchCheckedOutputIds: {},
        expandedRecordIds: {
          ...state.expandedRecordIds,
          [recordId]: true,
        },
      };
    }),

  selectOriginalFile: (fileId) => set({ previewSelection: { kind: "file", fileId } }),

  selectOutputPreview: (outputId) =>
    set({ previewSelection: { kind: "output", outputId } }),

  renameRecord: (recordId, name) =>
    set((state) => ({
      records: state.records.map((record) =>
        record.id === recordId ? { ...record, name: name.trim() || record.name } : record,
      ),
    })),

  removeRecord: (recordId) =>
    set((state) => {
      const record = state.records.find((entry) => entry.id === recordId);
      if (!record) {
        return state;
      }

      const fileIds = new Set(record.files.map((file) => file.id));
      const outputIds = new Set(getRecordOutputs(record).map((output) => output.id));

      const editStates = Object.fromEntries(
        Object.entries(state.editStates).filter(([fileId]) => !fileIds.has(fileId)),
      );
      const previewLoadingByFileId = Object.fromEntries(
        Object.entries(state.previewLoadingByFileId).filter(
          ([fileId]) => !fileIds.has(fileId),
        ),
      );
      const batchCheckedOriginalIds = Object.fromEntries(
        Object.entries(state.batchCheckedOriginalIds).filter(
          ([fileId]) => !fileIds.has(fileId),
        ),
      );
      const batchCheckedOutputIds = Object.fromEntries(
        Object.entries(state.batchCheckedOutputIds).filter(
          ([outputId]) => !outputIds.has(outputId),
        ),
      );
      const { [recordId]: _, ...expandedRecordIds } = state.expandedRecordIds;
      const records = state.records.filter((entry) => entry.id !== recordId);

      const wasSelected = state.selectedRecordId === recordId;
      let selectedRecordId = state.selectedRecordId;
      let previewSelection = state.previewSelection;

      if (wasSelected) {
        selectedRecordId = records[0]?.id ?? null;
        const first = records[0]?.files[0];
        previewSelection = first ? { kind: "file", fileId: first.id } : null;
      } else if (previewSelection) {
        if (
          previewSelection.kind === "file" &&
          fileIds.has(previewSelection.fileId)
        ) {
          const current = records.find((entry) => entry.id === selectedRecordId);
          const nextFile = current?.files[0];
          previewSelection = nextFile ? { kind: "file", fileId: nextFile.id } : null;
        } else if (
          previewSelection.kind === "output" &&
          outputIds.has(previewSelection.outputId)
        ) {
          const current = records.find((entry) => entry.id === selectedRecordId);
          const nextFile = current?.files[0];
          previewSelection = nextFile ? { kind: "file", fileId: nextFile.id } : null;
        }
      }

      return {
        records,
        editStates,
        previewLoadingByFileId,
        batchCheckedOriginalIds: wasSelected ? {} : batchCheckedOriginalIds,
        batchCheckedOutputIds: wasSelected ? {} : batchCheckedOutputIds,
        expandedRecordIds,
        selectedRecordId,
        previewSelection,
      };
    }),

  setRecordExpanded: (recordId, expanded) =>
    set((state) => ({
      expandedRecordIds: { ...state.expandedRecordIds, [recordId]: expanded },
    })),

  appendOperationStep: ({
    recordId,
    operationName,
    sourceStepId,
    items,
  }) => {
    if (items.length === 0) {
      return null;
    }

    const performedAt = Date.now();
    const record = get().records.find((entry) => entry.id === recordId);
    if (!record) {
      return null;
    }

    const stepId = newId();
    const stepMeta = buildNextOperationStepMeta(
      record,
      sourceStepId,
      operationName,
      performedAt,
      items.length,
    );

    const outputs: ProcessedOutput[] = items.map((item) => ({
      id: newId(),
      operationStepId: stepId,
      originalFileId: item.originalFileId,
      sourceOutputId: item.sourceOutputId,
      operationName,
      displayName: item.displayName,
      previewPath: item.previewPath,
      performedAt,
      format:
        item.format ??
        normalizeImageFormat(extensionFromPath(item.previewPath)) ??
        "jpeg",
      ...(item.width !== undefined ? { width: item.width } : {}),
      ...(item.height !== undefined ? { height: item.height } : {}),
      ...(item.size !== undefined ? { size: item.size } : {}),
    }));

    const step: OperationStep = {
      id: stepId,
      ...stepMeta,
      outputs,
    };

    set((state) => ({
      records: state.records.map((entry) =>
        entry.id === recordId
          ? { ...entry, operationSteps: [...entry.operationSteps, step] }
          : entry,
      ),
    }));

    return stepId;
  },

  mergeCompressIntoEditStates: (fileIds, op) =>
    set((state) => {
      const nextEditStates = { ...state.editStates };
      for (const fileId of fileIds) {
        const current = nextEditStates[fileId] ?? {
          fileId,
          appliedOperations: [],
        };
        nextEditStates[fileId] = {
          ...current,
          appliedOperations: [
            ...current.appliedOperations.filter((item) => item.type !== "compress"),
            op,
          ],
          draftCompress: op,
        };
      }
      return { editStates: nextEditStates };
    }),

  mergeRotateIntoEditStates: (fileIds, op) =>
    set((state) => {
      const nextEditStates = { ...state.editStates };
      for (const fileId of fileIds) {
        const current = nextEditStates[fileId] ?? {
          fileId,
          appliedOperations: [],
        };
        nextEditStates[fileId] = {
          ...current,
          appliedOperations: [
            ...current.appliedOperations.filter((item) => item.type !== "rotate"),
            op,
          ],
          draftRotate: op,
        };
      }
      return { editStates: nextEditStates };
    }),

  mergeConvertIntoEditStates: (fileIds, op) =>
    set((state) => {
      const nextEditStates = { ...state.editStates };
      for (const fileId of fileIds) {
        const current = nextEditStates[fileId] ?? {
          fileId,
          appliedOperations: [],
        };
        nextEditStates[fileId] = {
          ...current,
          appliedOperations: [
            ...current.appliedOperations.filter((item) => item.type !== "convert"),
            op,
          ],
          draftConvert: op,
        };
      }
      return { editStates: nextEditStates };
    }),

  mergeCropIntoEditStates: (fileIds, op) =>
    set((state) => {
      const nextEditStates = { ...state.editStates };
      for (const fileId of fileIds) {
        const current = nextEditStates[fileId] ?? {
          fileId,
          appliedOperations: [],
        };
        nextEditStates[fileId] = {
          ...current,
          appliedOperations: [
            ...current.appliedOperations.filter((item) => item.type !== "crop"),
            op,
          ],
          draftCrop: op,
        };
      }
      return { editStates: nextEditStates };
    }),

  setActiveEditTab: (tab) =>
    set((state) => ({
      activeEditTab: tab,
      cropOverlay: tab === "crop" ? state.cropOverlay : null,
    })),

  setCropOverlay: (overlay) => set({ cropOverlay: overlay }),

  updateCropRect: (rect) =>
    set((state) => {
      if (!state.cropOverlay) {
        return state;
      }
      return {
        cropOverlay: {
          ...state.cropOverlay,
          ...rect,
        },
      };
    }),

  clearCropOverlay: () => set({ cropOverlay: null }),

  bumpPreviewRefresh: () =>
    set((state) => ({ previewTrigger: state.previewTrigger + 1 })),

  toggleBatchCheckOriginal: (fileId) =>
    set((state) => ({
      batchCheckedOriginalIds: {
        ...state.batchCheckedOriginalIds,
        [fileId]: !state.batchCheckedOriginalIds[fileId],
      },
    })),

  toggleBatchCheckOutput: (outputId) =>
    set((state) => ({
      batchCheckedOutputIds: {
        ...state.batchCheckedOutputIds,
        [outputId]: !state.batchCheckedOutputIds[outputId],
      },
    })),

  toggleSelectAllBatchOriginals: (fileIds) =>
    set((state) => {
      if (fileIds.length === 0) {
        return state;
      }
      const allSelected = fileIds.every((id) => state.batchCheckedOriginalIds[id]);
      const next = { ...state.batchCheckedOriginalIds };
      if (allSelected) {
        for (const id of fileIds) {
          delete next[id];
        }
      } else {
        for (const id of fileIds) {
          next[id] = true;
        }
      }
      return { batchCheckedOriginalIds: next };
    }),

  toggleSelectAllBatchOutputs: (outputIds) =>
    set((state) => {
      if (outputIds.length === 0) {
        return state;
      }
      const allSelected = outputIds.every((id) => state.batchCheckedOutputIds[id]);
      const next = { ...state.batchCheckedOutputIds };
      if (allSelected) {
        for (const id of outputIds) {
          delete next[id];
        }
      } else {
        for (const id of outputIds) {
          next[id] = true;
        }
      }
      return { batchCheckedOutputIds: next };
    }),

  clearBatchChecks: () =>
    set({ batchCheckedOriginalIds: {}, batchCheckedOutputIds: {} }),

  resetCompress: (fileId) =>
    set((state) => {
      const current = state.editStates[fileId];
      if (!current) {
        return state;
      }

      return {
        previewTrigger: state.previewTrigger + 1,
        editStates: {
          ...state.editStates,
          [fileId]: {
            ...current,
            appliedOperations: current.appliedOperations.filter(
              (item) => item.type !== "compress",
            ),
            draftCompress: undefined,
          },
        },
      };
    }),

  setDraftCompress: (fileId, op) =>
    set((state) => {
      const current = state.editStates[fileId] ?? {
        fileId,
        appliedOperations: [],
      };

      return {
        editStates: {
          ...state.editStates,
          [fileId]: {
            ...current,
            draftCompress: op,
          },
        },
      };
    }),

  clearOperations: (fileId) =>
    set((state) => ({
      previewTrigger: state.previewTrigger + 1,
      editStates: {
        ...state.editStates,
        [fileId]: { fileId, appliedOperations: [] },
      },
    })),

  setPreviewPath: (fileId, previewPath) =>
    set((state) => {
      const current = state.editStates[fileId] ?? {
        fileId,
        appliedOperations: [],
      };
      return {
        editStates: {
          ...state.editStates,
          [fileId]: {
            ...current,
            previewPath,
          },
        },
      };
    }),

  updateFileDimensions: (fileId, width, height) =>
    set((state) => ({
      records: state.records.map((record) => ({
        ...record,
        files: record.files.map((file) =>
          file.id === fileId ? { ...file, width, height } : file,
        ),
      })),
    })),

  setPreviewLoading: (fileId, loading) =>
    set((state) => ({
      previewLoadingByFileId: {
        ...state.previewLoadingByFileId,
        [fileId]: loading,
      },
    })),
}));

export function useCurrentRecordFiles(): ImageFile[] {
  const records = useImageStore((s) => s.records);
  const selectedRecordId = useImageStore((s) => s.selectedRecordId);
  return (
    records.find((record) => record.id === selectedRecordId)?.files ?? []
  );
}

export function useCurrentRecordOutputs(): ProcessedOutput[] {
  const records = useImageStore((s) => s.records);
  const selectedRecordId = useImageStore((s) => s.selectedRecordId);
  const record = records.find((entry) => entry.id === selectedRecordId);
  return record ? getRecordOutputs(record) : [];
}

export function useCurrentRecordOperationSteps(): OperationStep[] {
  const records = useImageStore((s) => s.records);
  const selectedRecordId = useImageStore((s) => s.selectedRecordId);
  return (
    records.find((record) => record.id === selectedRecordId)?.operationSteps ?? []
  );
}
