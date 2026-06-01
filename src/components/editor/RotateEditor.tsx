import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatFileSize } from "@/lib/asset";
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
  getRotateOperation,
  normalizeRotateAngle,
  parseRotateAngleInput,
  type ImageFile,
  type RotateOperation,
} from "@/types/image";
import type { ProcessedOutput } from "@/types/operationRecord";

const QUICK_ANGLES = [90, 180, 270] as const;

interface RotateEditorProps {
  file: ImageFile;
}

function buildRotateOperation(angle: number): RotateOperation {
  return { type: "rotate", angle };
}

function rotateEqual(
  a: RotateOperation | undefined,
  b: RotateOperation,
): boolean {
  if (!a) {
    return false;
  }
  return normalizeRotateAngle(a.angle) === normalizeRotateAngle(b.angle);
}

function getInitialAngle(
  draftRotate: RotateOperation | undefined,
  appliedRotate: RotateOperation | undefined,
): string {
  const source = draftRotate ?? appliedRotate;
  return source !== undefined ? String(source.angle) : "0";
}

async function confirmOutputRotate(input: {
  targets: ProcessedOutput[];
  recordId: string;
  operation: RotateOperation;
  record: ReturnType<typeof useImageStore.getState>["records"][number] | undefined;
  fallbackOutputId: string;
  bumpPreviewRefresh: () => void;
}) {
  const { targets, recordId, operation, record, fallbackOutputId, bumpPreviewRefresh } = input;

  const loadingKeys = targets.map((output) => toOutputEditSourceId(output.id));
  const tid = toast.loading(
    targets.length > 1
      ? `正在旋转 ${targets.length} 张图片...`
      : "正在旋转操作结果...",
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
          "旋转",
          `${output.displayName}.jpg`,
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
      operationName: "旋转",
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
      toast.success(`已为 ${targets.length} 张图片应用旋转`, { id: tid });
    } else {
      toast.success(
        `旋转完成 · ${lastWidth}×${lastHeight} · ${formatFileSize(lastSize)}`,
        { id: tid },
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "旋转处理失败";
    toast.error(message, { id: tid });
    throw err;
  } finally {
    for (const key of loadingKeys) {
      useImageStore.getState().setPreviewLoading(key, false);
    }
  }
}

export function RotateEditor({ file }: RotateEditorProps) {
  const mergeRotateIntoEditStates = useImageStore((s) => s.mergeRotateIntoEditStates);
  const bumpPreviewRefresh = useImageStore((s) => s.bumpPreviewRefresh);
  const previewLoadingByFileId = useImageStore((s) => s.previewLoadingByFileId);
  const batchCheckedOriginalIds = useImageStore((s) => s.batchCheckedOriginalIds);
  const batchCheckedOutputIds = useImageStore((s) => s.batchCheckedOutputIds);
  const previewSelection = useImageStore((s) => s.previewSelection);
  const selectedRecordId = useImageStore((s) => s.selectedRecordId);
  const records = useImageStore((s) => s.records);
  const editState = useImageStore((s) =>
    isOutputEditSourceId(file.id) ? undefined : s.editStates[file.id],
  );
  const appliedRotate = getRotateOperation(editState?.appliedOperations ?? []);
  const draftRotate = editState?.draftRotate;

  const [angleInput, setAngleInput] = useState(() =>
    getInitialAngle(draftRotate, appliedRotate),
  );

  useEffect(() => {
    setAngleInput(getInitialAngle(draftRotate, appliedRotate));
  }, [file.id, draftRotate, appliedRotate]);

  const parsedAngle = parseRotateAngleInput(angleInput);
  const hasInvalidInput = angleInput.trim() !== "" && parsedAngle === null;
  const pendingOperation =
    parsedAngle !== null ? buildRotateOperation(parsedAngle) : null;
  const effectiveAngle =
    pendingOperation !== null ? normalizeRotateAngle(pendingOperation.angle) : null;

  const hasPendingChanges =
    pendingOperation !== null &&
    effectiveAngle !== 0 &&
    !rotateEqual(appliedRotate, pendingOperation);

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
    if (!pendingOperation || effectiveAngle === 0) {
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
        await confirmOutputRotate({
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
    mergeRotateIntoEditStates(targetIds, pendingOperation);

    const tid = toast.loading(
      targetIds.length > 1
        ? `正在旋转 ${targetIds.length} 张图片...`
        : "正在生成旋转预览...",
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
            "旋转",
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
          operationName: "旋转",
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
        toast.success(`已为 ${targetIds.length} 张图片应用旋转`, { id: tid });
      } else {
        toast.success(
          `旋转完成 · ${lastWidth}×${lastHeight} · ${formatFileSize(lastSize)}`,
          { id: tid },
        );
      }

      useImageStore.getState().clearBatchChecks();
    } catch (err) {
      const message = err instanceof Error ? err.message : "旋转处理失败";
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
      <div className="space-y-2">
        <Label htmlFor="rotate-angle">旋转角度（度）</Label>
        <Input
          id="rotate-angle"
          type="number"
          step={1}
          placeholder="0"
          value={angleInput}
          onChange={(event) => setAngleInput(event.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {QUICK_ANGLES.map((angle) => (
            <Button
              key={angle}
              type="button"
              variant="outline"
              size="sm"
              className="h-7 flex-1 min-w-[4.5rem] text-xs"
              onClick={() => setAngleInput(String(angle))}
            >
              {angle}°
            </Button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
        <p>
          原始尺寸：{file.width} × {file.height}
        </p>
        {hasInvalidInput ? (
          <p className="mt-1 text-destructive">请输入有效的角度数值</p>
        ) : effectiveAngle !== null ? (
          <p className="mt-1">
            顺时针旋转 {effectiveAngle}°
            {parsedAngle !== null && parsedAngle !== effectiveAngle
              ? `（${parsedAngle}° 等效）`
              : ""}
          </p>
        ) : (
          <p className="mt-1">请输入旋转角度</p>
        )}
        <p className="mt-2">调整参数后需点击「确定」才会更新预览</p>
        <p className="mt-2">
          勾选原图时优先旋转原图；勾选 1 张以勾选为准，≥2 张批量；未勾选时用当前预览。
        </p>
        {editContext.kind === "output" ? (
          <p className="mt-2 text-foreground/90">
            当前为操作后结果：点击「确定」将直接旋转并写入新的操作 Tab，不会加入「原始」列表。
          </p>
        ) : null}
      </div>

      <Button
        size="sm"
        className="w-full"
        onClick={() => void handleConfirm()}
        disabled={!hasPendingChanges || hasInvalidInput || isBusy}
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
