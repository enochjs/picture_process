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
  const previewLoadingByFileId = useImageStore((s) => s.previewLoadingByFileId);
  const batchCheckedIds = useImageStore((s) => s.batchCheckedIds);
  const selectedRecordId = useImageStore((s) => s.selectedRecordId);
  const records = useImageStore((s) => s.records);
  const editState = useImageStore((s) => s.editStates[file.id]);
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
    const inRecord = recordFiles.filter((f) => batchCheckedIds[f.id]);
    return inRecord.length >= 2 ? inRecord.map((f) => f.id) : [file.id];
  }, [recordFiles, batchCheckedIds, file.id]);

  const isBusy = resolvedTargetIds.some((id) => previewLoadingByFileId[id] ?? false);

  const handleConfirm = async () => {
    if (!pendingOperation) {
      return;
    }

    const inRecord = recordFiles.filter((f) => batchCheckedIds[f.id]);
    const targetIds = inRecord.length >= 2 ? inRecord.map((f) => f.id) : [file.id];

    mergeCompressIntoEditStates(targetIds, pendingOperation);

    const tid = toast.loading(
      targetIds.length > 1
        ? `正在处理 ${targetIds.length} 张图片...`
        : "正在生成压缩预览...",
    );

    for (const id of targetIds) {
      useImageStore.getState().setPreviewLoading(id, true);
    }

    let lastWidth = 0;
    let lastHeight = 0;
    let lastSize = 0;

    try {
      const recordId = useImageStore.getState().selectedRecordId;

      for (const id of targetIds) {
        const targetFile = recordFiles.find((f) => f.id === id);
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
          });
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
    } catch (err) {
      const message = err instanceof Error ? err.message : "压缩处理失败";
      toast.error(message, { id: tid });
    } finally {
      for (const id of targetIds) {
        useImageStore.getState().setPreviewLoading(id, false);
      }
    }
  };

  const handleReset = () => {
    setQuality(DEFAULT_QUALITY);
    setWidthInput("");
    setHeightInput("");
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
          底部缩略图勾选 ≥2 张时，「确定」将按当前规则批量处理勾选的原图；否则仅处理当前预览图。
        </p>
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
