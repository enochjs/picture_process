import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatFileSize } from "@/lib/asset";
import {
  clampCropRect,
  cropRectsEqual,
  fullImageCropRect,
} from "@/lib/cropGeometry";
import { resolveEditTargetContext } from "@/lib/editTargets";
import { buildProcessedDisplayName } from "@/lib/naming";
import { generatePreview } from "@/lib/tauri";
import {
  isOutputEditSourceId,
  toOutputEditSourceId,
} from "@/lib/outputEditSource";
import { getRecordOutputs, resolveSourceStepIdForOutputs } from "@/lib/operationSteps";
import { useImageStore } from "@/stores/imageStore";
import {
  getCropOperation,
  type CropOperation,
  type ImageFile,
} from "@/types/image";
import type { ProcessedOutput } from "@/types/operationRecord";

interface CropEditorProps {
  file: ImageFile;
}

function buildCropOperation(rect: {
  left: number;
  top: number;
  width: number;
  height: number;
}): CropOperation {
  return {
    type: "crop",
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
}

function isFullImageCrop(
  rect: { left: number; top: number; width: number; height: number },
  imageWidth: number,
  imageHeight: number,
): boolean {
  return (
    rect.left <= 0 &&
    rect.top <= 0 &&
    Math.round(rect.width) >= imageWidth &&
    Math.round(rect.height) >= imageHeight
  );
}

async function confirmOutputCrop(input: {
  targets: ProcessedOutput[];
  recordId: string;
  operation: CropOperation;
  record: ReturnType<typeof useImageStore.getState>["records"][number] | undefined;
  fallbackOutputId: string;
  bumpPreviewRefresh: () => void;
}) {
  const { targets, recordId, operation, record, fallbackOutputId, bumpPreviewRefresh } = input;

  const loadingKeys = targets.map((output) => toOutputEditSourceId(output.id));
  const tid = toast.loading(
    targets.length > 1
      ? `正在裁剪 ${targets.length} 张图片...`
      : "正在裁剪操作结果...",
  );

  for (const key of loadingKeys) {
    useImageStore.getState().setPreviewLoading(key, true);
  }

  let lastWidth = 0;
  let lastHeight = 0;
  let lastSize = 0;

  try {
    const stepItems: Array<{
      originalFileId: string;
      sourceOutputId: string | null;
      displayName: string;
      previewPath: string;
      width: number;
      height: number;
      size: number;
    }> = [];

    for (const output of targets) {
      const result = await generatePreview(output.previewPath, [operation]);
      lastWidth = result.width;
      lastHeight = result.height;
      lastSize = result.size;

      const performedAt = Date.now();
      stepItems.push({
        originalFileId: output.originalFileId,
        sourceOutputId: output.id,
        displayName: buildProcessedDisplayName(
          "裁剪",
          output.displayName,
          new Date(performedAt),
        ),
        previewPath: result.previewPath,
        width: result.width,
        height: result.height,
        size: result.size,
      });
    }

    const sourceStepId = record
      ? resolveSourceStepIdForOutputs(record, targets, fallbackOutputId)
      : null;

    const stepId = useImageStore.getState().appendOperationStep({
      recordId,
      operationName: "裁剪",
      sourceStepId,
      items: stepItems,
    });

    if (stepId) {
      const newStep = useImageStore
        .getState()
        .records.find((entry) => entry.id === recordId)
        ?.operationSteps.find((step) => step.id === stepId);
      const firstOutput = newStep?.outputs[0];
      if (firstOutput) {
        useImageStore.getState().selectOutputPreview(firstOutput.id);
      }
    }

    bumpPreviewRefresh();
    useImageStore.getState().clearBatchChecks();

    if (targets.length > 1) {
      toast.success(`已为 ${targets.length} 张图片完成裁剪`, { id: tid });
    } else {
      toast.success(
        `裁剪完成 · ${lastWidth}×${lastHeight} · ${formatFileSize(lastSize)}`,
        { id: tid },
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "裁剪处理失败";
    toast.error(message, { id: tid });
    throw err;
  } finally {
    for (const key of loadingKeys) {
      useImageStore.getState().setPreviewLoading(key, false);
    }
  }
}

export function CropEditor({ file }: CropEditorProps) {
  const mergeCropIntoEditStates = useImageStore((state) => state.mergeCropIntoEditStates);
  const bumpPreviewRefresh = useImageStore((state) => state.bumpPreviewRefresh);
  const setCropOverlay = useImageStore((state) => state.setCropOverlay);
  const clearCropOverlay = useImageStore((state) => state.clearCropOverlay);
  const cropOverlay = useImageStore((state) => state.cropOverlay);
  const previewLoadingByFileId = useImageStore((state) => state.previewLoadingByFileId);
  const batchCheckedOriginalIds = useImageStore((state) => state.batchCheckedOriginalIds);
  const batchCheckedOutputIds = useImageStore((state) => state.batchCheckedOutputIds);
  const previewSelection = useImageStore((state) => state.previewSelection);
  const selectedRecordId = useImageStore((state) => state.selectedRecordId);
  const records = useImageStore((state) => state.records);
  const editState = useImageStore((state) =>
    isOutputEditSourceId(file.id) ? undefined : state.editStates[file.id],
  );
  const appliedCrop = getCropOperation(editState?.appliedOperations ?? []);
  const draftCrop = editState?.draftCrop;

  useEffect(() => {
    const source = draftCrop ?? appliedCrop;
    const initial = source
      ? {
          left: source.left,
          top: source.top,
          width: source.width,
          height: source.height,
        }
      : fullImageCropRect(file.width, file.height);

    const rect = clampCropRect(initial, file.width, file.height);
    setCropOverlay({
      targetKey: file.id,
      imageWidth: file.width,
      imageHeight: file.height,
      ...rect,
    });

    return () => {
      clearCropOverlay();
    };
  }, [
    appliedCrop,
    clearCropOverlay,
    draftCrop,
    file.height,
    file.id,
    file.width,
    setCropOverlay,
  ]);

  const pendingOperation = cropOverlay
    ? buildCropOperation(cropOverlay)
    : null;

  const hasPendingChanges = useMemo(() => {
    if (!pendingOperation || !cropOverlay) {
      return false;
    }
    if (
      isFullImageCrop(
        cropOverlay,
        cropOverlay.imageWidth,
        cropOverlay.imageHeight,
      )
    ) {
      return false;
    }
    const appliedRect = appliedCrop
      ? {
          left: appliedCrop.left,
          top: appliedCrop.top,
          width: appliedCrop.width,
          height: appliedCrop.height,
        }
      : undefined;
    return !cropRectsEqual(appliedRect, cropOverlay);
  }, [appliedCrop, cropOverlay, pendingOperation]);

  const recordFiles = useMemo(() => {
    if (!selectedRecordId) {
      return [];
    }
    return records.find((record) => record.id === selectedRecordId)?.files ?? [];
  }, [records, selectedRecordId]);

  const recordOutputs = useMemo(() => {
    if (!selectedRecordId) {
      return [];
    }
    const record = records.find((entry) => entry.id === selectedRecordId);
    return record ? getRecordOutputs(record) : [];
  }, [records, selectedRecordId]);

  const editContext = useMemo(
    () =>
      resolveEditTargetContext({
        recordFiles,
        recordOutputs,
        batchCheckedOriginalIds,
        batchCheckedOutputIds,
        previewSelection,
        editorFileId: file.id,
      }),
    [
      recordFiles,
      recordOutputs,
      batchCheckedOriginalIds,
      batchCheckedOutputIds,
      previewSelection,
      file.id,
    ],
  );

  const resolvedTargetIds = useMemo(() => {
    if (editContext.kind === "original") {
      return editContext.targetIds;
    }
    return editContext.targets.map((output) => toOutputEditSourceId(output.id));
  }, [editContext]);

  const [confirmBusy, setConfirmBusy] = useState(false);
  const isBusy =
    confirmBusy ||
    resolvedTargetIds.some((id) => previewLoadingByFileId[id] ?? false);

  const handleConfirm = async () => {
    if (!pendingOperation || !cropOverlay) {
      return;
    }

    if (editContext.kind === "output") {
      const outputTargets = editContext.targets;
      const recordId = selectedRecordId;
      if (!recordId) {
        toast.error("未选择批次");
        return;
      }
      if (outputTargets.length === 0) {
        toast.error("找不到该操作结果");
        return;
      }

      setConfirmBusy(true);
      try {
        const record = records.find((entry) => entry.id === recordId);
        await confirmOutputCrop({
          targets: outputTargets,
          recordId,
          operation: pendingOperation,
          record,
          fallbackOutputId: outputTargets[0]?.id ?? "",
          bumpPreviewRefresh,
        });
      } finally {
        setConfirmBusy(false);
      }
      return;
    }

    const targetIds = editContext.targetIds;
    mergeCropIntoEditStates(targetIds, pendingOperation);

    const tid = toast.loading(
      targetIds.length > 1
        ? `正在裁剪 ${targetIds.length} 张图片...`
        : "正在生成裁剪预览...",
    );

    setConfirmBusy(true);
    for (const id of targetIds) {
      useImageStore.getState().setPreviewLoading(id, true);
    }

    let lastWidth = 0;
    let lastHeight = 0;
    let lastSize = 0;

    try {
      const recordId = useImageStore.getState().selectedRecordId;
      const stepItems: Array<{
        originalFileId: string;
        sourceOutputId: string | null;
        displayName: string;
        previewPath: string;
        width: number;
        height: number;
        size: number;
      }> = [];

      for (const id of targetIds) {
        const targetFile = recordFiles.find((item) => item.id === id);
        if (!targetFile) {
          continue;
        }

        const appliedAfterMerge =
          useImageStore.getState().editStates[id]?.appliedOperations ?? [pendingOperation];

        const result = await generatePreview(targetFile.path, appliedAfterMerge);
        lastWidth = result.width;
        lastHeight = result.height;
        lastSize = result.size;

        useImageStore.getState().setPreviewPath(id, result.previewPath);

        const performedAt = Date.now();
        stepItems.push({
          originalFileId: id,
          sourceOutputId: null,
          displayName: buildProcessedDisplayName(
            "裁剪",
            targetFile.name,
            new Date(performedAt),
          ),
          previewPath: result.previewPath,
          width: result.width,
          height: result.height,
          size: result.size,
        });
      }

      if (recordId && stepItems.length > 0) {
        const stepId = useImageStore.getState().appendOperationStep({
          recordId,
          operationName: "裁剪",
          sourceStepId: null,
          items: stepItems,
        });

        if (stepId) {
          const newStep = useImageStore
            .getState()
            .records.find((entry) => entry.id === recordId)
            ?.operationSteps.find((step) => step.id === stepId);
          const firstOutput = newStep?.outputs[0];
          if (firstOutput) {
            useImageStore.getState().selectOutputPreview(firstOutput.id);
          }
        }
      }

      bumpPreviewRefresh();

      if (targetIds.length > 1) {
        toast.success(`已为 ${targetIds.length} 张图片完成裁剪`, { id: tid });
      } else {
        toast.success(
          `裁剪完成 · ${lastWidth}×${lastHeight} · ${formatFileSize(lastSize)}`,
          { id: tid },
        );
      }

      useImageStore.getState().clearBatchChecks();
    } catch (err) {
      const message = err instanceof Error ? err.message : "裁剪处理失败";
      toast.error(message, { id: tid });
    } finally {
      setConfirmBusy(false);
      for (const id of targetIds) {
        useImageStore.getState().setPreviewLoading(id, false);
      }
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
        <p>
          原图尺寸：{file.width} × {file.height}
        </p>
        {cropOverlay ? (
          <p className="mt-1 text-foreground/90">
            裁剪区域：{Math.round(cropOverlay.width)} × {Math.round(cropOverlay.height)}
            （起点 {Math.round(cropOverlay.left)}, {Math.round(cropOverlay.top)}）
          </p>
        ) : null}
        <p className="mt-2">在预览区拖拽四角调整裁剪框，点击「确定」后生效</p>
        <p className="mt-2">
          勾选原图时优先裁剪原图；勾选 1 张以勾选为准，≥2 张批量；未勾选时用当前预览。
        </p>
        {editContext.kind === "output" ? (
          <p className="mt-2 text-foreground/90">
            当前为操作后结果：确认后将写入新的操作 Tab，不会加入「原始」列表。
          </p>
        ) : null}
      </div>

      <Button
        size="sm"
        className="w-full"
        onClick={() => void handleConfirm()}
        disabled={!hasPendingChanges || isBusy}
      >
        {isBusy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Check className="size-4" />
        )}
        {isBusy ? "处理中..." : "确定"}
      </Button>
    </div>
  );
}
