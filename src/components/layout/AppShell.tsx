import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { formatFileSize } from "@/lib/asset";
import { useFileImport } from "@/hooks/useFileImport";
import { useDragDrop } from "@/hooks/useDragDrop";
import { generatePreview } from "@/lib/tauri";
import { Toolbar } from "@/components/layout/Toolbar";
import { OperationRecordSidebar } from "@/components/layout/OperationRecordSidebar";
import { FileDropZone } from "@/components/dropzone/FileDropZone";
import { ImagePreview } from "@/components/preview/ImagePreview";
import { BottomThumbnailTabs } from "@/components/preview/BottomThumbnailTabs";
import { EditorPanel } from "@/components/editor/EditorPanel";
import { useExport } from "@/hooks/useExport";
import { resolveExportTargets } from "@/lib/exportTargets";
import {
  imageFormatFromExtension,
  processedOutputExtension,
  processedOutputFileName,
} from "@/lib/outputFile";
import { findStepByOutputId } from "@/lib/operationSteps";
import { toOutputEditSourceId } from "@/lib/outputEditSource";
import {
  useCurrentRecordFiles,
  useCurrentRecordOperationSteps,
  useCurrentRecordOutputs,
  useImageStore,
} from "@/stores/imageStore";
import type { ImageFile } from "@/types/image";

export function AppShell() {
  const files = useCurrentRecordFiles();
  const outputs = useCurrentRecordOutputs();
  const operationSteps = useCurrentRecordOperationSteps();
  const records = useImageStore((s) => s.records);
  const previewSelection = useImageStore((s) => s.previewSelection);
  const selectOriginalFile = useImageStore((s) => s.selectOriginalFile);
  const selectOutputPreview = useImageStore((s) => s.selectOutputPreview);
  const batchCheckedOriginalIds = useImageStore((s) => s.batchCheckedOriginalIds);
  const batchCheckedOutputIds = useImageStore((s) => s.batchCheckedOutputIds);
  const toggleBatchCheckOriginal = useImageStore((s) => s.toggleBatchCheckOriginal);
  const toggleBatchCheckOutput = useImageStore((s) => s.toggleBatchCheckOutput);
  const toggleSelectAllBatchOriginals = useImageStore((s) => s.toggleSelectAllBatchOriginals);
  const toggleSelectAllBatchOutputs = useImageStore((s) => s.toggleSelectAllBatchOutputs);
  const removeFiles = useImageStore((s) => s.removeFiles);
  const removeOutputs = useImageStore((s) => s.removeOutputs);
  const editStates = useImageStore((s) => s.editStates);
  const selectedRecordId = useImageStore((s) => s.selectedRecordId);

  const selectedOriginalFileId =
    previewSelection?.kind === "file" ? previewSelection.fileId : null;
  const selectedOutputId =
    previewSelection?.kind === "output" ? previewSelection.outputId : null;

  const selectedOriginalFile =
    files.find((f) => f.id === selectedOriginalFileId) ?? null;
  const selectedOutput = outputs.find((o) => o.id === selectedOutputId) ?? null;

  const selectedOutputStep = useMemo(() => {
    if (!selectedRecordId || !selectedOutput) {
      return null;
    }
    const record = records.find((entry) => entry.id === selectedRecordId);
    return record ? findStepByOutputId(record, selectedOutput.id) : null;
  }, [records, selectedRecordId, selectedOutput]);

  const [outputEditorMeta, setOutputEditorMeta] = useState<{
    w: number;
    h: number;
    s: number;
  } | null>(null);

  useEffect(() => {
    if (!selectedOutput) {
      setOutputEditorMeta(null);
      return;
    }

    if (selectedOutput.width != null && selectedOutput.height != null) {
      setOutputEditorMeta({
        w: selectedOutput.width,
        h: selectedOutput.height,
        s: selectedOutput.size ?? 0,
      });
      return;
    }

    let cancelled = false;
    void generatePreview(selectedOutput.previewPath, []).then((r) => {
      if (!cancelled) {
        setOutputEditorMeta({ w: r.width, h: r.height, s: r.size });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    selectedOutput?.id,
    selectedOutput?.previewPath,
    selectedOutput?.width,
    selectedOutput?.height,
  ]);

  const editorFile: ImageFile | null = useMemo(() => {
    if (previewSelection?.kind === "file") {
      return files.find((f) => f.id === previewSelection.fileId) ?? null;
    }
    if (previewSelection?.kind === "output" && selectedOutput && outputEditorMeta) {
      const ext = processedOutputExtension(selectedOutput);
      return {
        id: toOutputEditSourceId(selectedOutput.id),
        path: selectedOutput.previewPath,
        name: processedOutputFileName(selectedOutput),
        width: outputEditorMeta.w,
        height: outputEditorMeta.h,
        size: outputEditorMeta.s,
        format: imageFormatFromExtension(ext),
      };
    }
    return null;
  }, [previewSelection, files, selectedOutput, outputEditorMeta]);

  const totalImages = records.reduce((sum, record) => sum + record.files.length, 0);

  const { importFromPaths, pickFiles, isImporting, error, clearError } =
    useFileImport();
  const { isDragging } = useDragDrop(importFromPaths);
  const { exportImages, isExporting } = useExport();

  const hasBatchContent = files.length > 0 || operationSteps.length > 0;

  const canExport = useMemo(() => {
    if (!selectedRecordId || !hasBatchContent) {
      return false;
    }
    return (
      resolveExportTargets({
        files,
        outputs,
        batchCheckedOriginalIds,
        batchCheckedOutputIds,
        previewSelection,
        editStates,
      }).length > 0
    );
  }, [
    selectedRecordId,
    hasBatchContent,
    files,
    outputs,
    batchCheckedOriginalIds,
    batchCheckedOutputIds,
    previewSelection,
    editStates,
  ]);

  return (
    <div className="relative flex h-screen flex-col overflow-hidden">
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-50 border-2 border-dashed border-primary bg-primary/10" />
      )}

      <Toolbar
        recordCount={records.length}
        totalImages={totalImages}
        currentBatchSize={files.length}
        onImport={pickFiles}
        onExport={() => void exportImages()}
        isImporting={isImporting}
        isExporting={isExporting}
        canExport={canExport}
      />

      <div className="flex min-h-0 flex-1">
        <OperationRecordSidebar />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {!hasBatchContent ? (
            <FileDropZone isDragging={isDragging} />
          ) : (
            <>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <ImagePreview
                  originalFile={selectedOriginalFile}
                  outputPreview={selectedOutput}
                />
              </div>
              <BottomThumbnailTabs
                originals={files}
                operationSteps={operationSteps}
                selectedOriginalFileId={selectedOriginalFileId}
                selectedOutputId={selectedOutputId}
                batchCheckedOriginalIds={batchCheckedOriginalIds}
                batchCheckedOutputIds={batchCheckedOutputIds}
                onSelectOriginal={selectOriginalFile}
                onSelectOutput={selectOutputPreview}
                onToggleBatchCheckOriginal={toggleBatchCheckOriginal}
                onToggleBatchCheckOutput={toggleBatchCheckOutput}
                onToggleSelectAllBatchOriginals={toggleSelectAllBatchOriginals}
                onToggleSelectAllBatchOutputs={toggleSelectAllBatchOutputs}
                onDeleteOriginals={removeFiles}
                onDeleteOutputs={removeOutputs}
              />
            </>
          )}
        </main>
        <EditorPanel file={editorFile} disabled={!editorFile} />
      </div>

      <footer className="flex h-7 shrink-0 items-center border-t px-4 text-xs text-muted-foreground">
        {error ? (
          <button type="button" className="text-destructive" onClick={clearError}>
            {error}（点击关闭）
          </button>
        ) : selectedOutput ? (
          <>
            {processedOutputFileName(selectedOutput)}
            {selectedOutput.width != null && selectedOutput.height != null
              ? ` · ${selectedOutput.width}×${selectedOutput.height}`
              : outputEditorMeta
                ? ` · ${outputEditorMeta.w}×${outputEditorMeta.h}`
                : ""}
            {selectedOutput.size != null && selectedOutput.size > 0
              ? ` · ${formatFileSize(selectedOutput.size)}`
              : outputEditorMeta && outputEditorMeta.s > 0
                ? ` · ${formatFileSize(outputEditorMeta.s)}`
                : ""}
            {" · "}
            {selectedOutputStep ? `${selectedOutputStep.label} · ` : ""}
            操作后预览
          </>
        ) : selectedOriginalFile ? (
          `${selectedOriginalFile.width}×${selectedOriginalFile.height} · ${selectedOriginalFile.format.toUpperCase()} · ${formatFileSize(selectedOriginalFile.size)}`
        ) : (
          "拖拽图片到窗口中开始 · 每次导入为一组批量操作"
        )}
      </footer>

      {isImporting && (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 top-12 z-40 h-0.5",
            "animate-pulse bg-primary",
          )}
        />
      )}
    </div>
  );
}
