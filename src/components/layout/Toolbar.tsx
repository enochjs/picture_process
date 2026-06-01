import { FolderOpen, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ToolbarProps {
  recordCount: number;
  totalImages: number;
  currentBatchSize: number;
  onImport?: () => void;
  onExport?: () => void;
  isImporting?: boolean;
  isExporting?: boolean;
  canExport?: boolean;
}

export function Toolbar({
  recordCount,
  totalImages,
  currentBatchSize,
  onImport,
  onExport,
  isImporting = false,
  isExporting = false,
  canExport = false,
}: ToolbarProps) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
      <h1 className="text-sm font-semibold">Picture Process</h1>
      <div className="ml-auto flex items-center gap-2">
        <span className="hidden text-xs text-muted-foreground sm:inline">
          {recordCount} 条记录 · 共 {totalImages} 张
          {currentBatchSize > 0 ? ` · 本批 ${currentBatchSize} 张` : ""}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={onImport}
          disabled={isImporting}
        >
          {isImporting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Upload className="size-4" />
          )}
          导入
        </Button>
        <Button
          size="sm"
          onClick={onExport}
          disabled={!canExport || isExporting}
        >
          {isExporting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <FolderOpen className="size-4" />
          )}
          {isExporting ? "导出中..." : "导出"}
        </Button>
      </div>
    </header>
  );
}
