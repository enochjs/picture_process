import { useCallback, useEffect, useRef, useState } from "react";
import { generatePreview } from "@/lib/tauri";
import { toAssetUrl } from "@/lib/asset";
import { useImageStore } from "@/stores/imageStore";
import type { EditOperation, ImageFile } from "@/types/image";

interface PreviewState {
  url: string | null;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  size: number;
  loading: boolean;
  error: string | null;
}

const initialState: PreviewState = {
  url: null,
  width: 0,
  height: 0,
  sourceWidth: 0,
  sourceHeight: 0,
  size: 0,
  loading: false,
  error: null,
};

export function useImagePreview(file: ImageFile | null) {
  const previewTrigger = useImageStore((s) => s.previewTrigger);
  const setPreviewPath = useImageStore((s) => s.setPreviewPath);
  const setPreviewLoading = useImageStore((s) => s.setPreviewLoading);
  const updateFileDimensions = useImageStore((s) => s.updateFileDimensions);
  const [state, setState] = useState<PreviewState>(initialState);
  const lastProcessedTriggerRef = useRef(0);

  const runPreview = useCallback(
    async (targetFile: ImageFile, operations: EditOperation[]) => {
      setState((prev) => ({
        ...prev,
        loading: true,
        error: null,
      }));
      setPreviewLoading(targetFile.id, true);

      try {
        const result = await generatePreview(targetFile.path, operations);

        setPreviewPath(targetFile.id, result.previewPath);
        if (
          result.sourceWidth > 0 &&
          result.sourceHeight > 0 &&
          (result.sourceWidth !== targetFile.width ||
            result.sourceHeight !== targetFile.height)
        ) {
          updateFileDimensions(
            targetFile.id,
            result.sourceWidth,
            result.sourceHeight,
          );
        }
        setState({
          url: toAssetUrl(result.previewPath),
          width: result.width,
          height: result.height,
          sourceWidth: result.sourceWidth,
          sourceHeight: result.sourceHeight,
          size: result.size,
          loading: false,
          error: null,
        });
        setPreviewLoading(targetFile.id, false);
      } catch (err) {
        const message = err instanceof Error ? err.message : "预览加载失败";

        setState({
          url: null,
          width: targetFile.width,
          height: targetFile.height,
          sourceWidth: targetFile.width,
          sourceHeight: targetFile.height,
          size: targetFile.size,
          loading: false,
          error: message,
        });
        setPreviewLoading(targetFile.id, false);
      }
    },
    [setPreviewLoading, setPreviewPath, updateFileDimensions],
  );

  // 切换图片：仅加载原图，不执行任何编辑操作
  useEffect(() => {
    if (!file) {
      setState(initialState);
      return;
    }

    lastProcessedTriggerRef.current = useImageStore.getState().previewTrigger;
    void runPreview(file, []);
  }, [file?.id, runPreview]);

  // 手动确定 / 重置：通过 previewTrigger 触发
  useEffect(() => {
    if (!file) {
      return;
    }

    if (previewTrigger === lastProcessedTriggerRef.current) {
      return;
    }

    lastProcessedTriggerRef.current = previewTrigger;

    const appliedOperations =
      useImageStore.getState().editStates[file.id]?.appliedOperations ?? [];

    void runPreview(file, appliedOperations);
  }, [file, previewTrigger, runPreview]);

  return state;
}
