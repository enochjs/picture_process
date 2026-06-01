import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { formatFileSize } from "@/lib/asset";
import { buildProcessedDisplayName } from "@/lib/naming";
import { generatePreview } from "@/lib/tauri";
import {
  isOutputEditSourceId,
  parseOutputEditSourceId,
  toOutputEditSourceId,
} from "@/lib/outputEditSource";
import { getRecordOutputs, resolveSourceStepIdForOutputs } from "@/lib/operationSteps";
import { useImageStore, type PreviewSelection } from "@/stores/imageStore";
import {
  computeTargetSize,
  getCompressOperation,
  parseOptionalDimension,
  type CompressOperation,
  type ImageFile,
} from "@/types/image";
import type { ProcessedOutput } from "@/types/operationRecord";

function resolveOriginalCompressTargetIds(
  recordFiles: ImageFile[],
  batchCheckedOriginalIds: Record<string, boolean>,
  previewFileId: string,
): string[] {
  const checked = recordFiles.filter((f) => batchCheckedOriginalIds[f.id]);
  if (checked.length >= 2) {
    return checked.map((f) => f.id);
  }
  if (checked.length === 1) {
    return [checked[0]!.id];
  }
  return [previewFileId];
}

type CompressContext =
  | { kind: "original"; targetIds: string[] }
  | { kind: "output"; targets: ProcessedOutput[] };

/** 勾选原图优先于预览中的操作后结果 */
function resolveCompressContext(input: {
  recordFiles: ImageFile[];
  recordOutputs: ProcessedOutput[];
  batchCheckedOriginalIds: Record<string, boolean>;
  batchCheckedOutputIds: Record<string, boolean>;
  previewSelection: PreviewSelection | null;
  editorFileId: string;
}): CompressContext {
  const {
    recordFiles,
    recordOutputs,
    batchCheckedOriginalIds,
    batchCheckedOutputIds,
    previewSelection,
    editorFileId,
  } = input;

  const checkedOriginals = recordFiles.filter((f) => batchCheckedOriginalIds[f.id]);
  if (checkedOriginals.length > 0) {
    return {
      kind: "original",
      targetIds: resolveOriginalCompressTargetIds(
        recordFiles,
        batchCheckedOriginalIds,
        previewSelection?.kind === "file" ? previewSelection.fileId : recordFiles[0]?.id ?? editorFileId,
      ),
    };
  }

  const checkedOutputs = recordOutputs.filter((o) => batchCheckedOutputIds[o.id]);
  if (checkedOutputs.length > 0) {
    return {
      kind: "output",
      targets:
        checkedOutputs.length >= 2 ? checkedOutputs : [checkedOutputs[0]!],
    };
  }

  if (previewSelection?.kind === "file") {
    return { kind: "original", targetIds: [previewSelection.fileId] };
  }

  if (previewSelection?.kind === "output") {
    const output = recordOutputs.find((o) => o.id === previewSelection.outputId);
    return { kind: "output", targets: output ? [output] : [] };
  }

  if (!isOutputEditSourceId(editorFileId)) {
    return { kind: "original", targetIds: [editorFileId] };
  }

  const outputId = parseOutputEditSourceId(editorFileId);
  const output = recordOutputs.find((o) => o.id === outputId);
  return { kind: "output", targets: output ? [output] : [] };
}

interface CompressEditorProps {
  file: ImageFile;
}

const DEFAULT_QUALITY = 85;

function buildOperation(
  quality: number,
  parsedWidth?: number,
  parsedHeight?: number,
): CompressOperation {
  return {
    type: "compress",
    quality,
    ...(parsedWidth ? { width: parsedWidth } : {}),
    ...(parsedHeight ? { height: parsedHeight } : {}),
  };
}

function operationsEqual(a: CompressOperation | undefined, b: CompressOperation): boolean {
  if (!a) {
    return false;
  }

  return (
    a.quality === b.quality &&
    a.width === b.width &&
    a.height === b.height
  );
}

function getInitialFormState(
  draftCompress: CompressOperation | undefined,
  appliedCompress: CompressOperation | undefined,
) {
  const source = draftCompress ?? appliedCompress;

  return {
    quality: source?.quality ?? DEFAULT_QUALITY,
    widthInput: source?.width?.toString() ?? "",
    heightInput: source?.height?.toString() ?? "",
  };
}

export function CompressEditor({ file }: CompressEditorProps) {
  const mergeCompressIntoEditStates = useImageStore((s) => s.mergeCompressIntoEditStates);
  const bumpPreviewRefresh = useImageStore((s) => s.bumpPreviewRefresh);
  const resetCompress = useImageStore((s) => s.resetCompress);
  const setDraftCompress = useImageStore((s) => s.setDraftCompress);
  const previewLoadingByFileId = useImageStore((s) => s.previewLoadingByFileId);
  const batchCheckedOriginalIds = useImageStore((s) => s.batchCheckedOriginalIds);
  const batchCheckedOutputIds = useImageStore((s) => s.batchCheckedOutputIds);
  const previewSelection = useImageStore((s) => s.previewSelection);
  const selectedRecordId = useImageStore((s) => s.selectedRecordId);
  const records = useImageStore((s) => s.records);
  const editState = useImageStore((s) =>
    isOutputEditSourceId(file.id) ? undefined : s.editStates[file.id],
  );
  const appliedCompress = getCompressOperation(editState?.appliedOperations ?? []);
  const draftCompress = editState?.draftCompress;

  const [quality, setQuality] = useState(
    () => getInitialFormState(draftCompress, appliedCompress).quality,
  );
  const [widthInput, setWidthInput] = useState(
    () => getInitialFormState(draftCompress, appliedCompress).widthInput,
  );
  const [heightInput, setHeightInput] = useState(
    () => getInitialFormState(draftCompress, appliedCompress).heightInput,
  );

  useEffect(() => {
    const next = getInitialFormState(draftCompress, appliedCompress);
    setQuality(next.quality);
    setWidthInput(next.widthInput);
    setHeightInput(next.heightInput);
  }, [file.id, draftCompress, appliedCompress]);

  const parsedWidth = parseOptionalDimension(widthInput);
  const parsedHeight = parseOptionalDimension(heightInput);
  const hasInvalidInput =
    (widthInput.trim() !== "" && parsedWidth === undefined) ||
    (heightInput.trim() !== "" && parsedHeight === undefined);

  const pendingOperation = useMemo(() => {
    if (hasInvalidInput) {
      return null;
    }

    return buildOperation(quality, parsedWidth, parsedHeight);
  }, [quality, parsedWidth, parsedHeight, hasInvalidInput]);

  const hasPendingChanges =
    pendingOperation !== null &&
    !operationsEqual(appliedCompress, pendingOperation);

  const targetSize = useMemo(() => {
    if (hasInvalidInput || (!parsedWidth && !parsedHeight)) {
      return null;
    }

    return computeTargetSize(file.width, file.height, parsedWidth, parsedHeight);
  }, [file.width, file.height, parsedWidth, parsedHeight, hasInvalidInput]);

  const recordFiles = useMemo(() => {
    if (!selectedRecordId) {
      return [];
    }
    return records.find((r) => r.id === selectedRecordId)?.files ?? [];
  }, [records, selectedRecordId]);

  const recordOutputs = useMemo(() => {
    if (!selectedRecordId) {
      return [];
    }
    const record = records.find((r) => r.id === selectedRecordId);
    return record ? getRecordOutputs(record) : [];
  }, [records, selectedRecordId]);

  const compressContext = useMemo(
    () =>
      resolveCompressContext({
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
    if (compressContext.kind === "original") {
      return compressContext.targetIds;
    }
    return compressContext.targets.map((output) => toOutputEditSourceId(output.id));
  }, [compressContext]);

  const [confirmBusy, setConfirmBusy] = useState(false);
  const isBusy =
    confirmBusy ||
    resolvedTargetIds.some((id) => previewLoadingByFileId[id] ?? false);

  const handleConfirm = async () => {
    if (!pendingOperation) {
      return;
    }

    if (compressContext.kind === "output") {
      const outputTargets = compressContext.targets;
      const recordId = selectedRecordId;
      if (!recordId) {
        toast.error("未选择批次");
        return;
      }

      if (outputTargets.length === 0) {
        toast.error("找不到该操作结果");
        return;
      }

      const fallbackOutputId = outputTargets[0]?.id ?? "";

      const loadingKeys = outputTargets.map((output) => toOutputEditSourceId(output.id));
      const tid = toast.loading(
        outputTargets.length > 1
          ? `正在处理 ${outputTargets.length} 张图片...`
          : "正在压缩操作结果...",
      );

      setConfirmBusy(true);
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

        for (const output of outputTargets) {
          const result = await generatePreview(output.previewPath, [pendingOperation]);
          lastWidth = result.width;
          lastHeight = result.height;
          lastSize = result.size;

          const performedAt = Date.now();
          stepItems.push({
            originalFileId: output.originalFileId,
            sourceOutputId: output.id,
            displayName: buildProcessedDisplayName(
              "压缩",
              `${output.displayName}.jpg`,
              new Date(performedAt),
            ),
            previewPath: result.previewPath,
            width: result.width,
            height: result.height,
            size: result.size,
          });
        }

        const record = useImageStore
          .getState()
          .records.find((entry) => entry.id === recordId);
        const sourceStepId = record
          ? resolveSourceStepIdForOutputs(
              record,
              outputTargets,
              fallbackOutputId,
            )
          : null;

        const stepId = useImageStore.getState().appendOperationStep({
          recordId,
          operationName: "压缩",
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

        if (outputTargets.length > 1) {
          toast.success(`已为 ${outputTargets.length} 张图片应用压缩`, { id: tid });
        } else {
          toast.success(
            `压缩完成 · ${lastWidth}×${lastHeight} · ${formatFileSize(lastSize)}`,
            { id: tid },
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "压缩处理失败";
        toast.error(message, { id: tid });
      } finally {
        setConfirmBusy(false);
        for (const key of loadingKeys) {
          useImageStore.getState().setPreviewLoading(key, false);
        }
      }
      return;
    }

    const targetIds = compressContext.targetIds;
    const recordFilesForLoop = recordFiles;

    mergeCompressIntoEditStates(targetIds, pendingOperation);

    const tid = toast.loading(
      targetIds.length > 1
        ? `正在处理 ${targetIds.length} 张图片...`
        : "正在生成压缩预览...",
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
        const targetFile = recordFilesForLoop.find((f) => f.id === id);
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
            "压缩",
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
          operationName: "压缩",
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
        toast.success(`已为 ${targetIds.length} 张图片应用压缩`, { id: tid });
      } else {
        toast.success(
          `压缩完成 · ${lastWidth}×${lastHeight} · ${formatFileSize(lastSize)}`,
          { id: tid },
        );
      }

      useImageStore.getState().clearBatchChecks();
    } catch (err) {
      const message = err instanceof Error ? err.message : "压缩处理失败";
      toast.error(message, { id: tid });
    } finally {
      setConfirmBusy(false);
      for (const id of targetIds) {
        useImageStore.getState().setPreviewLoading(id, false);
      }
    }
  };

  const handleReset = () => {
    setQuality(DEFAULT_QUALITY);
    setWidthInput("");
    setHeightInput("");
    if (isOutputEditSourceId(file.id)) {
      return;
    }
    setDraftCompress(file.id, undefined);
    resetCompress(file.id);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="compress-width">宽度</Label>
          <Input
            id="compress-width"
            type="number"
            min={1}
            placeholder={String(file.width)}
            value={widthInput}
            onChange={(event) => setWidthInput(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="compress-height">高度</Label>
          <Input
            id="compress-height"
            type="number"
            min={1}
            placeholder={String(file.height)}
            value={heightInput}
            onChange={(event) => setHeightInput(event.target.value)}
          />
        </div>
      </div>

      <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
        <p>
          原始尺寸：{file.width} × {file.height}
        </p>
        {hasInvalidInput ? (
          <p className="mt-1 text-destructive">请输入有效的宽高数值</p>
        ) : targetSize ? (
          <p className="mt-1">
            输出尺寸：{targetSize.width} × {targetSize.height}
            {!parsedWidth || !parsedHeight ? "（按比例计算）" : ""}
          </p>
        ) : (
          <p className="mt-1">未设置宽高时，仅按质量重新编码</p>
        )}
        <p className="mt-2">调整参数后需点击「确定」才会更新预览</p>
        <p className="mt-2">
          勾选原图时优先压缩原图（即使预览在操作后）；勾选 1 张以勾选为准，≥2 张批量；未勾选时用当前预览。
        </p>
        {compressContext.kind === "output" ? (
          <p className="mt-2 text-foreground/90">
            当前为操作后结果：点击「确定」将直接压缩并写入新的操作 Tab（如
            压缩2[压缩1](1)），不会加入「原始」列表。
          </p>
        ) : null}
      </div>

      <div className="space-y-4 rounded-lg border bg-background p-4">
        <div className="flex items-center justify-between">
          <Label htmlFor="compress-quality">压缩质量</Label>
          <span className="text-xs text-muted-foreground">{quality}</span>
        </div>
        <div className="px-1 py-3">
          <Slider
            id="compress-quality"
            min={1}
            max={100}
            step={1}
            value={[quality]}
            onValueChange={(value) => {
              const next = Array.isArray(value) ? value[0] : value;
              setQuality(next ?? DEFAULT_QUALITY);
            }}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          数值越低，文件越小，画质损失越多
        </p>
      </div>

      <div className="flex flex-col gap-2">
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
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={handleReset}
          disabled={isBusy}
        >
          <RotateCcw className="size-4" />
          重置
        </Button>
      </div>
    </div>
  );
}
