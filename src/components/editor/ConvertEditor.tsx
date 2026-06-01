import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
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
  formatDisplayLabel,
  getConvertOperation,
  normalizeImageFormat,
  TARGET_IMAGE_FORMATS,
  type ConvertOperation,
  type ImageFile,
  type TargetImageFormat,
} from "@/types/image";
import type { ProcessedOutput } from "@/types/operationRecord";

interface ConvertEditorProps {
  file: ImageFile;
}

function buildConvertOperation(format: TargetImageFormat): ConvertOperation {
  return { type: "convert", format };
}

function convertEqual(
  a: ConvertOperation | undefined,
  b: ConvertOperation,
): boolean {
  if (!a) {
    return false;
  }
  return normalizeImageFormat(a.format) === normalizeImageFormat(b.format);
}

function getInitialFormat(
  draftConvert: ConvertOperation | undefined,
  appliedConvert: ConvertOperation | undefined,
  fileFormat: string,
): TargetImageFormat {
  const source = draftConvert ?? appliedConvert;
  if (source) {
    return normalizeImageFormat(source.format) ?? "jpeg";
  }
  return normalizeImageFormat(fileFormat) ?? "jpeg";
}

async function confirmOutputConvert(input: {
  targets: ProcessedOutput[];
  recordId: string;
  operation: ConvertOperation;
  record: ReturnType<typeof useImageStore.getState>["records"][number] | undefined;
  fallbackOutputId: string;
  bumpPreviewRefresh: () => void;
}) {
  const { targets, recordId, operation, record, fallbackOutputId, bumpPreviewRefresh } = input;
  const loadingKeys = targets.map((output) => toOutputEditSourceId(output.id));
  const tid = toast.loading(
    targets.length > 1
      ? `正在转换 ${targets.length} 张图片...`
      : "正在转换格式...",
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
      format: string;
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
          "格式",
          output.displayName,
          new Date(performedAt),
        ),
        previewPath: result.previewPath,
        format: operation.format,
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
      operationName: "格式",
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
      toast.success(`已为 ${targets.length} 张图片转换格式`, { id: tid });
    } else {
      toast.success(
        `格式转换完成 · ${formatDisplayLabel(operation.format)} · ${lastWidth}×${lastHeight} · ${formatFileSize(lastSize)}`,
        { id: tid },
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "格式转换失败";
    toast.error(message, { id: tid });
    throw err;
  } finally {
    for (const key of loadingKeys) {
      useImageStore.getState().setPreviewLoading(key, false);
    }
  }
}

export function ConvertEditor({ file }: ConvertEditorProps) {
  const mergeConvertIntoEditStates = useImageStore((s) => s.mergeConvertIntoEditStates);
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
  const appliedConvert = getConvertOperation(editState?.appliedOperations ?? []);
  const draftConvert = editState?.draftConvert;

  const [targetFormat, setTargetFormat] = useState<TargetImageFormat>(() =>
    getInitialFormat(draftConvert, appliedConvert, file.format),
  );

  useEffect(() => {
    setTargetFormat(getInitialFormat(draftConvert, appliedConvert, file.format));
  }, [file.id, draftConvert, appliedConvert, file.format]);

  const pendingOperation = buildConvertOperation(targetFormat);
  const currentSourceFormat = normalizeImageFormat(file.format);

  const hasPendingChanges =
    !convertEqual(appliedConvert, pendingOperation) &&
    (!currentSourceFormat || currentSourceFormat !== targetFormat);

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
    if (!hasPendingChanges) {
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
        await confirmOutputConvert({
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
    mergeConvertIntoEditStates(targetIds, pendingOperation);

    const tid = toast.loading(
      targetIds.length > 1
        ? `正在转换 ${targetIds.length} 张图片...`
        : "正在生成格式预览...",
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
        format: string;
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
            "格式",
            targetFile.name,
            new Date(performedAt),
          ),
          previewPath: result.previewPath,
          format: targetFormat,
          width: result.width,
          height: result.height,
          size: result.size,
        });
      }

      if (recordId && stepItems.length > 0) {
        const stepId = useImageStore.getState().appendOperationStep({
          recordId,
          operationName: "格式",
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
        toast.success(`已为 ${targetIds.length} 张图片转换格式`, { id: tid });
      } else {
        toast.success(
          `格式转换完成 · ${formatDisplayLabel(targetFormat)} · ${lastWidth}×${lastHeight} · ${formatFileSize(lastSize)}`,
          { id: tid },
        );
      }

      useImageStore.getState().clearBatchChecks();
    } catch (err) {
      const message = err instanceof Error ? err.message : "格式转换失败";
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
        <Label htmlFor="convert-format">目标格式</Label>
        <select
          id="convert-format"
          value={targetFormat}
          onChange={(event) => {
            const next = normalizeImageFormat(event.target.value);
            if (next) {
              setTargetFormat(next);
            }
          }}
          className={cn(
            "flex h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm shadow-xs outline-none transition-colors",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        >
          {TARGET_IMAGE_FORMATS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
        <p>
          当前格式：{formatDisplayLabel(file.format)}
          {currentSourceFormat ? "" : `（${file.format}）`}
        </p>
        <p className="mt-1">目标格式：{formatDisplayLabel(targetFormat)}</p>
        {!hasPendingChanges && currentSourceFormat === targetFormat ? (
          <p className="mt-1 text-foreground/80">已是目标格式，无需转换</p>
        ) : null}
        <p className="mt-2">选择格式后需点击「确定」才会更新预览</p>
        <p className="mt-2">
          勾选原图时优先转换原图；勾选 1 张以勾选为准，≥2 张批量；未勾选时用当前预览。
        </p>
        {editContext.kind === "output" ? (
          <p className="mt-2 text-foreground/90">
            当前为操作后结果：点击「确定」将直接转换并写入新的操作 Tab，不会加入「原始」列表。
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
