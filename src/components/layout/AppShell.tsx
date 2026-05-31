import { cn } from "@/lib/utils";
import { formatFileSize } from "@/lib/asset";
import { useFileImport } from "@/hooks/useFileImport";
import { useDragDrop } from "@/hooks/useDragDrop";
import { Toolbar } from "@/components/layout/Toolbar";
import { OperationRecordSidebar } from "@/components/layout/OperationRecordSidebar";
import { FileDropZone } from "@/components/dropzone/FileDropZone";
import { ImagePreview } from "@/components/preview/ImagePreview";
import { BottomThumbnailTabs } from "@/components/preview/BottomThumbnailTabs";
import { EditorPanel } from "@/components/editor/EditorPanel";
import {
  useCurrentRecordFiles,
  useCurrentRecordOutputs,
  useImageStore,
} from "@/stores/imageStore";

export function AppShell() {
  const files = useCurrentRecordFiles();
  const outputs = useCurrentRecordOutputs();
  const records = useImageStore((s) => s.records);
  const selectedId = useImageStore((s) => s.selectedId);
  const selectFile = useImageStore((s) => s.selectFile);
  const batchCheckedIds = useImageStore((s) => s.batchCheckedIds);
  const toggleBatchCheck = useImageStore((s) => s.toggleBatchCheck);
  const selectedFile = files.find((f) => f.id === selectedId) ?? null;
  const totalImages = records.reduce((sum, record) => sum + record.files.length, 0);

  const { importFromPaths, pickFiles, isImporting, error, clearError } =
    useFileImport();
  const { isDragging } = useDragDrop(importFromPaths);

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
        isImporting={isImporting}
      />

      <div className="flex min-h-0 flex-1">
        <OperationRecordSidebar />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {files.length === 0 ? (
            <FileDropZone isDragging={isDragging} />
          ) : (
            <>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <ImagePreview file={selectedFile} />
              </div>
              <BottomThumbnailTabs
                originals={files}
                outputs={outputs}
                selectedFileId={selectedId}
                batchCheckedIds={batchCheckedIds}
                onSelectOriginal={selectFile}
                onToggleBatchCheck={toggleBatchCheck}
              />
            </>
          )}
        </main>
        <EditorPanel file={selectedFile} disabled={!selectedFile} />
      </div>

      <footer className="flex h-7 shrink-0 items-center border-t px-4 text-xs text-muted-foreground">
        {error ? (
          <button type="button" className="text-destructive" onClick={clearError}>
            {error}（点击关闭）
          </button>
        ) : selectedFile ? (
          `${selectedFile.width}×${selectedFile.height} · ${selectedFile.format.toUpperCase()} · ${formatFileSize(selectedFile.size)}`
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
