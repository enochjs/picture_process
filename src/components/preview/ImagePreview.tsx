import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useImagePreview } from "@/hooks/useImagePreview";
import { useImageStore } from "@/stores/imageStore";
import { formatFileSize, toAssetUrl } from "@/lib/asset";
import { processedOutputFileName } from "@/lib/outputFile";
import { toOutputEditSourceId } from "@/lib/outputEditSource";
import { generatePreview } from "@/lib/tauri";
import { CropOverlay } from "@/components/preview/CropOverlay";
import type { ImageFile } from "@/types/image";
import type { ProcessedOutput } from "@/types/operationRecord";

interface ImagePreviewProps {
  /** 查看「原始」列表中的某张时传入；查看操作后结果时为 null */
  originalFile: ImageFile | null;
  /** 查看某条操作后结果时传入；查看原图时为 null */
  outputPreview: ProcessedOutput | null;
}

interface PreviewDimensions {
  displayWidth: number;
  displayHeight: number;
  sourceWidth: number;
  sourceHeight: number;
}

export function ImagePreview({ originalFile, outputPreview }: ImagePreviewProps) {
  const fileForHook = outputPreview ? null : originalFile;
  const preview = useImagePreview(fileForHook);
  const activeEditTab = useImageStore((state) => state.activeEditTab);
  const cropOverlay = useImageStore((state) => state.cropOverlay);
  const isLoading = useImageStore((s) =>
    originalFile && !outputPreview
      ? (s.previewLoadingByFileId[originalFile.id] ?? preview.loading)
      : false,
  );

  const [outputPreviewDims, setOutputPreviewDims] = useState<PreviewDimensions | null>(
    null,
  );

  useEffect(() => {
    if (!outputPreview) {
      setOutputPreviewDims(null);
      return;
    }

    let cancelled = false;
    void generatePreview(outputPreview.previewPath, []).then((result) => {
      if (cancelled) {
        return;
      }
      setOutputPreviewDims({
        displayWidth: result.width,
        displayHeight: result.height,
        sourceWidth: result.sourceWidth,
        sourceHeight: result.sourceHeight,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [outputPreview?.id, outputPreview?.previewPath]);

  const outputTargetKey = outputPreview
    ? toOutputEditSourceId(outputPreview.id)
    : null;
  const cropTargetKey = outputPreview ? outputTargetKey : originalFile?.id ?? null;

  const cropDimensions: PreviewDimensions | null = outputPreview
    ? outputPreviewDims
    : preview.width > 0 && preview.height > 0
      ? {
          displayWidth: preview.width,
          displayHeight: preview.height,
          sourceWidth: preview.sourceWidth || originalFile?.width || 0,
          sourceHeight: preview.sourceHeight || originalFile?.height || 0,
        }
      : originalFile
        ? {
            displayWidth: originalFile.width,
            displayHeight: originalFile.height,
            sourceWidth: originalFile.width,
            sourceHeight: originalFile.height,
          }
        : null;

  const showCropOverlay =
    activeEditTab === "crop" &&
    cropOverlay !== null &&
    cropTargetKey !== null &&
    cropOverlay.targetKey === cropTargetKey &&
    cropDimensions !== null &&
    cropDimensions.displayWidth > 0 &&
    cropDimensions.displayHeight > 0 &&
    cropDimensions.sourceWidth > 0 &&
    cropDimensions.sourceHeight > 0;

  if (outputPreview) {
    const w = outputPreview.width;
    const h = outputPreview.height;
    const size = outputPreview.size;

    return (
      <div className="flex min-h-0 flex-1 flex-col bg-muted/30">
        <div className="relative min-h-0 w-full flex-1 overflow-hidden">
          <img
            src={toAssetUrl(outputPreview.previewPath)}
            alt=""
            className="size-full object-contain object-center p-4 select-none"
            draggable={false}
          />
          {showCropOverlay && cropDimensions ? (
            <CropOverlay
              displayWidth={cropDimensions.displayWidth}
              displayHeight={cropDimensions.displayHeight}
              sourceWidth={cropDimensions.sourceWidth}
              sourceHeight={cropDimensions.sourceHeight}
            />
          ) : null}
        </div>

        <div className="shrink-0 border-t px-4 py-2 text-center text-sm text-muted-foreground">
          {processedOutputFileName(outputPreview)}
          {w != null && h != null ? ` · ${w}×${h}` : ""}
          {size != null && size > 0 ? ` · ${formatFileSize(size)}` : ""}
          <span className="mt-1 block text-xs text-muted-foreground/90">
            操作后预览 · 再次压缩将写入新的操作 Tab
          </span>
        </div>
      </div>
    );
  }

  if (!originalFile) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center bg-muted/30 text-sm text-muted-foreground">
        请选择一张图片
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-muted/30">
      <div className="relative min-h-0 w-full flex-1 overflow-hidden">
        {isLoading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/60 backdrop-blur-[1px]">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">正在处理图片...</p>
          </div>
        )}

        {preview.error ? (
          <div className="flex size-full items-center justify-center p-6 text-center text-sm text-destructive">
            <div>
              <p>{preview.error}</p>
              <p className="mt-2 text-muted-foreground">{originalFile.name}</p>
            </div>
          </div>
        ) : preview.url ? (
          <>
            <img
              src={preview.url}
              alt={originalFile.name}
              className="size-full object-contain object-center p-4 select-none"
              draggable={false}
            />
            {showCropOverlay && cropDimensions ? (
              <CropOverlay
                displayWidth={cropDimensions.displayWidth}
                displayHeight={cropDimensions.displayHeight}
                sourceWidth={cropDimensions.sourceWidth}
                sourceHeight={cropDimensions.sourceHeight}
              />
            ) : null}
          </>
        ) : null}
      </div>

      <div className="shrink-0 border-t px-4 py-2 text-center text-sm text-muted-foreground">
        {originalFile.name}
        {` · ${originalFile.width}×${originalFile.height}`}
        {` · ${formatFileSize(originalFile.size)}`}
      </div>
    </div>
  );
}
