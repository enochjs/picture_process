import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { formatFileSize } from "@/lib/asset";
import { buildProcessedDisplayName } from "@/lib/naming";
import { generatePreview, importFiles } from "@/lib/tauri";
import { isOutputEditSourceId, parseOutputEditSourceId } from "@/lib/outputEditSource";
import { useImageStore } from "@/stores/imageStore";
import {
  computeTargetSize,
  getCompressOperation,
  parseOptionalDimension,
  type CompressOperation,
  type ImageFile,
} from "@/types/image";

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
  const addPromotedOriginal = useImageStore((s) => s.addPromotedOriginal);
  const previewLoadingByFileId = useImageStore((s) => s.previewLoadingByFileId);
  const batchCheckedOriginalIds = useImageStore((s) => s.batchCheckedOriginalIds);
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

  const resolvedTargetIds = useMemo(() => {
    if (isOutputEditSourceId(file.id)) {
      return [file.id];
    }
    const inRecord = recordFiles.filter((f) => batchCheckedOriginalIds[f.id]);
    return inRecord.length >= 2 ? inRecord.map((f) => f.id) : [file.id];
  }, [recordFiles, batchCheckedOriginalIds, file.id]);

  const [confirmBusy, setConfirmBusy] = useState(false);
  const isBusy =
    confirmBusy ||
    resolvedTargetIds.some((id) => previewLoadingByFileId[id] ?? false);

  const handleConfirm = async () => {
    if (!pendingOperation) {
      return;
    }

    let recordFilesForLoop = recordFiles;
    let targetIds: string[];

    const fromOutputId = parseOutputEditSourceId(file.id);
    if (fromOutputId) {
      const recordId = selectedRecordId;
      if (!recordId) {
        toast.error("未选择批次");
        return;
      }

      const output = records
        .find((r) => r.id === recordId)
        ?.outputs.find((o) => o.id === fromOutputId);

      if (!output) {
        toast.error("找不到该操作结果");
        return;
      }

      let newFile: ImageFile;
      try {
        const imported = await importFiles([output.previewPath]);
        if (imported.length === 0) {
          toast.error("无法将该图加入原始列表");
          return;
        }
        newFile = { ...imported[0], name: `${output.displayName}.jpg` };
      } catch (e) {
        const message = e instanceof Error ? e.message : "导入操作结果失败";
        toast.error(message);
        return;
      }

      addPromotedOriginal(recordId, newFile, { select: false });
      recordFilesForLoop =
        useImageStore.getState().records.find((r) => r.id === recordId)?.files ?? [];
      targetIds = [newFile.id];
    } else {
      const inRecord = recordFiles.filter((f) => batchCheckedOriginalIds[f.id]);
      targetIds = inRecord.length >= 2 ? inRecord.map((f) => f.id) : [file.id];
      recordFilesForLoop = recordFiles;
    }

    mergeCompressIntoEditStates(targetIds, pendingOperation);

    const tid = toast.loading(
      targetIds.length > 1
        ? `正在处理 ${targetIds.length} 张图片...`
        : fromOutputId
          ? "正在加入原始图并压缩..."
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

        if (recordId) {
          const performedAt = Date.now();
          useImageStore.getState().appendProcessedOutput({
            recordId,
            originalFileId: id,
            operationName: "压缩",
            displayName: buildProcessedDisplayName(
              "压缩",
              targetFile.name,
              new Date(performedAt),
            ),
            previewPath: result.previewPath,
            performedAt,
            width: result.width,
            height: result.height,
            size: result.size,
          });
        }
      }

      bumpPreviewRefresh();

      if (fromOutputId && targetIds.length === 1) {
        useImageStore.getState().selectOriginalFile(targetIds[0]!);
      }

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
          「原始」Tab 勾选 ≥2 张时，「确定」将批量处理这些原图；「操作后」Tab 的勾选独立、不参与批量压缩。
        </p>
        {isOutputEditSourceId(file.id) ? (
          <p className="mt-2 text-foreground/90">
            当前为操作后结果：点击「确定」会先将其加入「原始」列表，再按当前参数压缩。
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
