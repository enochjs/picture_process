import { create } from "zustand";
import type {
  CompressOperation,
  ImageEditState,
  ImageFile,
} from "@/types/image";
import type { OperationRecord, ProcessedOutput } from "@/types/operationRecord";
import { defaultRecordName } from "@/lib/naming";

interface ImageStore {
  records: OperationRecord[];
  selectedRecordId: string | null;
  /** 当前记录中选中的原图 id */
  selectedId: string | null;
  expandedRecordIds: Record<string, boolean>;
  editStates: Record<string, ImageEditState>;
  previewTrigger: number;
  previewLoadingByFileId: Record<string, boolean>;
  /** 底部缩略图多选：按原图 fileId 勾选 */
  batchCheckedIds: Record<string, boolean>;

  createRecordWithFiles: (files: ImageFile[]) => void;
  removeFile: (id: string) => void;
  selectRecord: (recordId: string | null) => void;
  selectFile: (id: string | null) => void;
  renameRecord: (recordId: string, name: string) => void;
  setRecordExpanded: (recordId: string, expanded: boolean) => void;
  appendProcessedOutput: (payload: {
    recordId: string;
    originalFileId: string;
    operationName: string;
    displayName: string;
    previewPath: string;
    performedAt: number;
  }) => void;
  mergeCompressIntoEditStates: (fileIds: string[], op: CompressOperation) => void;
  bumpPreviewRefresh: () => void;
  toggleBatchCheck: (fileId: string) => void;
  resetCompress: (fileId: string) => void;
  setDraftCompress: (fileId: string, op: CompressOperation | undefined) => void;
  clearOperations: (fileId: string) => void;
  setPreviewPath: (fileId: string, previewPath: string) => void;
  setPreviewLoading: (fileId: string, loading: boolean) => void;
}

function newId(): string {
  return crypto.randomUUID();
}

export const useImageStore = create<ImageStore>((set, get) => ({
  records: [],
  selectedRecordId: null,
  selectedId: null,
  expandedRecordIds: {},
  editStates: {},
  previewTrigger: 0,
  previewLoadingByFileId: {},
  batchCheckedIds: {},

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
          outputs: [],
        },
        ...state.records,
      ],
      selectedRecordId: recordId,
      selectedId: files[0]?.id ?? null,
      batchCheckedIds: {},
      expandedRecordIds: {
        ...state.expandedRecordIds,
        [recordId]: true,
      },
      editStates,
    }));
  },

  removeFile: (id) =>
    set((state) => {
      const { [id]: _, ...restEditStates } = state.editStates;
      const { [id]: __, ...restPreviewLoading } = state.previewLoadingByFileId;
      const { [id]: ___, ...restBatch } = state.batchCheckedIds;
      const records = state.records.map((record) => ({
        ...record,
        files: record.files.filter((f) => f.id !== id),
        outputs: record.outputs.filter((o) => o.originalFileId !== id),
      }));

      let selectedId = state.selectedId;
      let selectedRecordId = state.selectedRecordId;

      if (selectedId === id) {
        const current = records.find((r) => r.id === selectedRecordId);
        selectedId = current?.files[0]?.id ?? null;
      }

      const nonEmpty = records.filter((r) => r.files.length > 0);
      if (
        selectedRecordId &&
        !nonEmpty.some((r) => r.id === selectedRecordId)
      ) {
        selectedRecordId = nonEmpty[0]?.id ?? null;
        const first = nonEmpty[0]?.files[0];
        selectedId = first?.id ?? null;
      }

      return {
        records: nonEmpty,
        editStates: restEditStates,
        previewLoadingByFileId: restPreviewLoading,
        batchCheckedIds: restBatch,
        selectedId,
        selectedRecordId,
      };
    }),

  selectRecord: (recordId) =>
    set((state) => {
      if (!recordId) {
        return {
          selectedRecordId: null,
          selectedId: null,
          batchCheckedIds: {},
        };
      }

      const record = state.records.find((r) => r.id === recordId);
      return {
        selectedRecordId: recordId,
        selectedId: record?.files[0]?.id ?? null,
        batchCheckedIds: {},
        expandedRecordIds: {
          ...state.expandedRecordIds,
          [recordId]: true,
        },
      };
    }),

  selectFile: (id) => set({ selectedId: id }),

  renameRecord: (recordId, name) =>
    set((state) => ({
      records: state.records.map((record) =>
        record.id === recordId ? { ...record, name: name.trim() || record.name } : record,
      ),
    })),

  setRecordExpanded: (recordId, expanded) =>
    set((state) => ({
      expandedRecordIds: { ...state.expandedRecordIds, [recordId]: expanded },
    })),

  appendProcessedOutput: ({
    recordId,
    originalFileId,
    operationName,
    displayName,
    previewPath,
    performedAt,
  }) => {
    const output: ProcessedOutput = {
      id: newId(),
      originalFileId,
      operationName,
      displayName,
      previewPath,
      performedAt,
    };

    set((state) => ({
      records: state.records.map((record) =>
        record.id === recordId
          ? { ...record, outputs: [...record.outputs, output] }
          : record,
      ),
    }));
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

  bumpPreviewRefresh: () =>
    set((state) => ({ previewTrigger: state.previewTrigger + 1 })),

  toggleBatchCheck: (fileId) =>
    set((state) => ({
      batchCheckedIds: {
        ...state.batchCheckedIds,
        [fileId]: !state.batchCheckedIds[fileId],
      },
    })),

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

export function useCurrentRecordOutputs() {
  const records = useImageStore((s) => s.records);
  const selectedRecordId = useImageStore((s) => s.selectedRecordId);
  return (
    records.find((record) => record.id === selectedRecordId)?.outputs ?? []
  );
}
