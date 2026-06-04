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

type PreviewCacheEntry = Omit<PreviewState, "loading" | "error">;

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

function previewCacheKey(fileId: string, operations: EditOperation[]): string {
  return operations.length === 0
    ? `${fileId}:original`
    : `${fileId}:${JSON.stringify(operations)}`;
}

function fitMaxDimension(width: number, height: number, max: number): {
  width: number;
  height: number;
} {
  if (width <= max && height <= max) {
    return { width, height };
  }
  const ratio = max / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

function fallbackOriginalPreview(file: ImageFile): PreviewCacheEntry | null {
  const editState = useImageStore.getState().editStates[file.id];
  if (!editState?.previewPath) {
    return null;
  }

  const display = fitMaxDimension(file.width, file.height, 1920);
  return {
    url: toAssetUrl(editState.previewPath),
    width: display.width,
    height: display.height,
    sourceWidth: file.width,
    sourceHeight: file.height,
    size: file.size,
  };
}

function fallbackThumbnailPreview(file: ImageFile): PreviewCacheEntry | null {
  if (!file.thumbnailPath) {
    return null;
  }

  const display = fitMaxDimension(file.width, file.height, 1920);
  return {
    url: toAssetUrl(file.thumbnailPath),
    width: display.width,
    height: display.height,
    sourceWidth: file.width,
    sourceHeight: file.height,
    size: file.size,
  };
}

export function useImagePreview(file: ImageFile | null) {
  const previewTrigger = useImageStore((s) => s.previewTrigger);
  const setPreviewPath = useImageStore((s) => s.setPreviewPath);
  const setPreviewLoading = useImageStore((s) => s.setPreviewLoading);
  const updateFileDimensions = useImageStore((s) => s.updateFileDimensions);
  const [state, setState] = useState<PreviewState>(initialState);
  const lastProcessedTriggerRef = useRef(0);
  const previewCacheRef = useRef(new Map<string, PreviewCacheEntry>());

  const runPreview = useCallback(
    async (
      targetFile: ImageFile,
      operations: EditOperation[],
      options?: { showLoading?: boolean; forceRefresh?: boolean },
    ) => {
      const showLoading = options?.showLoading ?? true;
      const forceRefresh = options?.forceRefresh ?? false;
      const cacheKey = previewCacheKey(targetFile.id, operations);
      const cached = previewCacheRef.current.get(cacheKey);

      if (!forceRefresh && cached?.url) {
        setState({
          ...cached,
          loading: false,
          error: null,
        });
        return;
      }

      if (showLoading) {
        setState((prev) => ({
          ...prev,
          url: null,
          loading: true,
          error: null,
        }));
        setPreviewLoading(targetFile.id, true);
      }

      try {
        const result = await generatePreview(targetFile.path, operations);
        const entry: PreviewCacheEntry = {
          url: toAssetUrl(result.previewPath),
          width: result.width,
          height: result.height,
          sourceWidth: result.sourceWidth,
          sourceHeight: result.sourceHeight,
          size: result.size,
        };

        previewCacheRef.current.set(cacheKey, entry);
        setPreviewPath(targetFile.id, result.previewPath);

        if (
          operations.length === 0 &&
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
          ...entry,
          loading: false,
          error: null,
        });
        if (showLoading) {
          setPreviewLoading(targetFile.id, false);
        }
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
        if (showLoading) {
          setPreviewLoading(targetFile.id, false);
        }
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

    const cacheKey = previewCacheKey(file.id, []);
    const cached = previewCacheRef.current.get(cacheKey);
    if (cached?.url) {
      setState({
        ...cached,
        loading: false,
        error: null,
      });
      return;
    }

    const fallback =
      fallbackOriginalPreview(file) ?? fallbackThumbnailPreview(file);
    if (fallback) {
      setState({
        ...fallback,
        loading: false,
        error: null,
      });
      void runPreview(file, [], { showLoading: false, forceRefresh: true });
      return;
    }

    void runPreview(file, [], { showLoading: true });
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

    void runPreview(file, appliedOperations, { showLoading: true });
  }, [file, previewTrigger, runPreview]);

  return state;
}
