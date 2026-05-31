import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { generatePreview } from "@/lib/tauri";
import { formatFileSize, toAssetUrl } from "@/lib/asset";
import { buildProcessedDisplayName } from "@/lib/naming";
import { useImageStore } from "@/stores/imageStore";
import type { EditOperation, ImageFile } from "@/types/image";

interface PreviewState {
  url: string | null;
  width: number;
  height: number;
  size: number;
  loading: boolean;
  error: string | null;
}

const initialState: PreviewState = {
  url: null,
  width: 0,
  height: 0,
  size: 0,
  loading: false,
  error: null,
};

export function useImagePreview(file: ImageFile | null) {
  const previewTrigger = useImageStore((s) => s.previewTrigger);
  const pendingPreviewNotifyFileId = useImageStore((s) => s.pendingPreviewNotifyFileId);
  const setPreviewPath = useImageStore((s) => s.setPreviewPath);
  const setPreviewLoading = useImageStore((s) => s.setPreviewLoading);
  const setPendingPreviewNotify = useImageStore((s) => s.setPendingPreviewNotify);
  const [state, setState] = useState<PreviewState>(initialState);
  const lastProcessedTriggerRef = useRef(0);

  const runPreview = useCallback(
    async (
      targetFile: ImageFile,
      operations: EditOperation[],
      options: { notify: boolean },
    ) => {
      const toastId = `preview-${targetFile.id}`;

      setState((prev) => ({
        ...prev,
        loading: true,
        error: null,
      }));
      setPreviewLoading(targetFile.id, true);

      if (options.notify) {
        toast.loading("正在生成压缩预览...", { id: toastId });
      }

      try {
        const result = await generatePreview(targetFile.path, operations);

        setPreviewPath(targetFile.id, result.previewPath);
        setState({
          url: toAssetUrl(result.previewPath),
          width: result.width,
          height: result.height,
          size: result.size,
          loading: false,
          error: null,
        });
        setPreviewLoading(targetFile.id, false);

        if (options.notify) {
          setPendingPreviewNotify(null);
          if (operations.some((op) => op.type === "compress")) {
            const snapshot = useImageStore.getState();
            const recordId = snapshot.selectedRecordId;
            if (recordId) {
              const performedAt = Date.now();
              snapshot.appendProcessedOutput({
                recordId,
                originalFileId: targetFile.id,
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
          toast.success(
            `压缩完成 · ${result.width}×${result.height} · ${formatFileSize(result.size)}`,
            { id: toastId },
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "预览加载失败";

        setState({
          url: null,
          width: targetFile.width,
          height: targetFile.height,
          size: targetFile.size,
          loading: false,
          error: message,
        });
        setPreviewLoading(targetFile.id, false);

        if (options.notify) {
          setPendingPreviewNotify(null);
          toast.error(message, { id: toastId });
        }
      }
    },
    [setPreviewLoading, setPreviewPath, setPendingPreviewNotify],
  );

  // 切换图片：仅加载原图，不执行任何编辑操作
  useEffect(() => {
    if (!file) {
      setState(initialState);
      return;
    }

    lastProcessedTriggerRef.current = useImageStore.getState().previewTrigger;
    void runPreview(file, [], { notify: false });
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
    const shouldNotify = pendingPreviewNotifyFileId === file.id;

    void runPreview(file, appliedOperations, { notify: shouldNotify });
  }, [file, previewTrigger, pendingPreviewNotifyFileId, runPreview]);

  return state;
}
