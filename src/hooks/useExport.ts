import { useCallback, useState } from "react";
import { toast } from "sonner";
import { resolveExportTargets } from "@/lib/exportTargets";
import { getRecordOutputs } from "@/lib/operationSteps";
import { exportBatch, pickOutputDirectory } from "@/lib/tauri";
import { useImageStore } from "@/stores/imageStore";

export function useExport() {
  const [isExporting, setIsExporting] = useState(false);

  const exportImages = useCallback(async () => {
    const snapshot = useImageStore.getState();
    const recordId = snapshot.selectedRecordId;
    if (!recordId) {
      toast.error("请先选择一条操作记录");
      return;
    }

    const record = snapshot.records.find((r) => r.id === recordId);
    if (!record || record.files.length === 0) {
      toast.error("当前批次没有可导出的图片");
      return;
    }

    const targets = resolveExportTargets({
      files: record.files,
      outputs: getRecordOutputs(record),
      batchCheckedOriginalIds: snapshot.batchCheckedOriginalIds,
      batchCheckedOutputIds: snapshot.batchCheckedOutputIds,
      previewSelection: snapshot.previewSelection,
      editStates: snapshot.editStates,
    });

    if (targets.length === 0) {
      toast.error("没有可导出的图片");
      return;
    }

    const outputDir = await pickOutputDirectory();
    if (!outputDir) {
      return;
    }

    setIsExporting(true);
    const toastId = toast.loading(
      targets.length > 1
        ? `正在导出 ${targets.length} 张图片...`
        : "正在导出图片...",
    );

    try {
      const results = await exportBatch(
        targets.map((target) => ({
          path: target.sourcePath,
          operations: target.operations,
          outputName: target.outputName,
        })),
        {
          outputDir,
          naming: "original",
          overwrite: false,
          applyToAll: false,
        },
      );

      const succeeded = results.filter((r) => r.success).length;
      const failed = results.filter((r) => !r.success);

      if (failed.length === 0) {
        toast.success(
          targets.length > 1 ? `已导出 ${succeeded} 张图片` : "导出完成",
          { id: toastId },
        );
      } else if (succeeded > 0) {
        toast.warning(`已导出 ${succeeded} 张，${failed.length} 张失败`, {
          id: toastId,
        });
      } else {
        toast.error(failed[0]?.error ?? "导出失败", { id: toastId });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "导出失败";
      toast.error(message, { id: toastId });
    } finally {
      setIsExporting(false);
    }
  }, []);

  return { exportImages, isExporting };
}
