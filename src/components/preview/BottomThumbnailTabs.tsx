import { useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { toAssetUrl } from "@/lib/asset";
import type { ImageFile } from "@/types/image";
import type { ProcessedOutput } from "@/types/operationRecord";

interface BottomThumbnailTabsProps {
  originals: ImageFile[];
  outputs: ProcessedOutput[];
  selectedOriginalFileId: string | null;
  selectedOutputId: string | null;
  batchCheckedOriginalIds: Record<string, boolean>;
  batchCheckedOutputIds: Record<string, boolean>;
  onSelectOriginal: (fileId: string) => void;
  onSelectOutput: (outputId: string) => void;
  onToggleBatchCheckOriginal: (fileId: string) => void;
  onToggleBatchCheckOutput: (outputId: string) => void;
  onToggleSelectAllOriginals: (fileIds: string[]) => void;
  onToggleSelectAllOutputs: (outputIds: string[]) => void;
}

export function BottomThumbnailTabs({
  originals,
  outputs,
  selectedOriginalFileId,
  selectedOutputId,
  batchCheckedOriginalIds,
  batchCheckedOutputIds,
  onSelectOriginal,
  onSelectOutput,
  onToggleBatchCheckOriginal,
  onToggleBatchCheckOutput,
  onToggleSelectAllOriginals,
  onToggleSelectAllOutputs,
}: BottomThumbnailTabsProps) {
  const originalIds = useMemo(() => originals.map((f) => f.id), [originals]);
  const outputIds = useMemo(() => outputs.map((o) => o.id), [outputs]);

  const allOriginalsSelected =
    originalIds.length > 0 && originalIds.every((id) => batchCheckedOriginalIds[id]);
  const someOriginalsSelected =
    !allOriginalsSelected && originalIds.some((id) => batchCheckedOriginalIds[id]);

  const allOutputsSelected =
    outputIds.length > 0 && outputIds.every((id) => batchCheckedOutputIds[id]);
  const someOutputsSelected =
    !allOutputsSelected && outputIds.some((id) => batchCheckedOutputIds[id]);

  const [activeTab, setActiveTab] = useState<"originals" | "outputs">("originals");

  if (originals.length === 0) {
    return null;
  }

  const isOriginalsTab = activeTab === "originals";
  const selectAllDisabled = isOriginalsTab
    ? originalIds.length === 0
    : outputIds.length === 0;
  const allSelected = isOriginalsTab ? allOriginalsSelected : allOutputsSelected;
  const someSelected = isOriginalsTab ? someOriginalsSelected : someOutputsSelected;
  const selectedCount = isOriginalsTab
    ? originalIds.filter((id) => batchCheckedOriginalIds[id]).length
    : outputIds.filter((id) => batchCheckedOutputIds[id]).length;
  const totalCount = isOriginalsTab ? originalIds.length : outputIds.length;

  const handleToggleSelectAll = () => {
    if (isOriginalsTab) {
      onToggleSelectAllOriginals(originalIds);
    } else {
      onToggleSelectAllOutputs(outputIds);
    }
  };

  return (
    <div className="shrink-0 border-t bg-background">
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as "originals" | "outputs")}
        className="flex flex-col"
      >
        <div className="flex flex-wrap items-center gap-2 border-b px-3 py-1.5">
          <span className="text-[10px] text-muted-foreground">缩略图</span>
          <TabsList className="h-8 bg-muted/60">
            <TabsTrigger value="originals" className="text-xs px-3">
              原始 ({originals.length})
            </TabsTrigger>
            <TabsTrigger value="outputs" className="text-xs px-3">
              操作后 ({outputs.length})
            </TabsTrigger>
          </TabsList>
          <div className="ml-auto flex items-center gap-2">
            {!selectAllDisabled && (someSelected || allSelected) ? (
              <span className="text-[10px] text-muted-foreground">
                已选 {selectedCount} / {totalCount}
              </span>
            ) : null}
            <Checkbox
              checked={allSelected}
              indeterminate={someSelected}
              disabled={selectAllDisabled}
              onCheckedChange={handleToggleSelectAll}
              aria-label={isOriginalsTab ? "全选原图" : "全选操作结果"}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 text-[10px] text-muted-foreground"
              disabled={selectAllDisabled}
              onClick={handleToggleSelectAll}
            >
              {allSelected ? "取消全选" : "全选"}
            </Button>
          </div>
        </div>
        <TabsContent value="originals" className="m-0 max-h-28 overflow-x-auto p-0">
          <div className="flex gap-2 px-3 py-2">
            {originals.map((file) => (
              <div key={file.id} className="relative shrink-0">
                <div
                  className="absolute left-0.5 top-0.5 z-10 rounded bg-background/90 p-0.5 shadow-sm"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Checkbox
                    checked={Boolean(batchCheckedOriginalIds[file.id])}
                    onCheckedChange={() => onToggleBatchCheckOriginal(file.id)}
                    aria-label={`多选原图 ${file.name}`}
                  />
                </div>
                <button
                  type="button"
                  title={file.name}
                  onClick={() => onSelectOriginal(file.id)}
                  className={cn(
                    "size-16 overflow-hidden rounded-md border-2 bg-muted transition-colors",
                    selectedOriginalFileId === file.id && !selectedOutputId
                      ? "border-primary ring-1 ring-primary/30"
                      : "border-transparent hover:border-muted-foreground/30",
                  )}
                >
                  {file.thumbnailPath ? (
                    <img
                      src={toAssetUrl(file.thumbnailPath)}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-[10px] text-muted-foreground">
                      {file.format.slice(0, 3)}
                    </div>
                  )}
                </button>
              </div>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="outputs" className="m-0 max-h-36 overflow-x-auto p-0">
          <div className="flex gap-2 px-3 py-2">
            {outputs.length === 0 ? (
              <p className="w-full py-3 text-center text-xs text-muted-foreground">
                确认压缩等操作后将显示在此
              </p>
            ) : (
              outputs.map((output) => (
                <div key={output.id} className="relative w-20 shrink-0">
                  <div
                    className="absolute left-0.5 top-0.5 z-10 rounded bg-background/90 p-0.5 shadow-sm"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Checkbox
                      checked={Boolean(batchCheckedOutputIds[output.id])}
                      onCheckedChange={() => onToggleBatchCheckOutput(output.id)}
                      aria-label={`多选操作结果 ${output.displayName}`}
                    />
                  </div>
                  <button
                    type="button"
                    title={`${output.displayName}.jpg`}
                    onClick={() => onSelectOutput(output.id)}
                    className={cn(
                      "flex w-full flex-col gap-1 rounded-md border-2 bg-muted/50 p-1 text-left transition-colors",
                      selectedOutputId === output.id
                        ? "border-primary ring-1 ring-primary/30"
                        : "border-transparent hover:border-muted-foreground/30",
                    )}
                  >
                    <div className="aspect-square w-full overflow-hidden rounded bg-muted">
                      <img
                        src={toAssetUrl(output.previewPath)}
                        alt=""
                        className="size-full object-cover"
                      />
                    </div>
                    <span className="line-clamp-2 text-[9px] leading-tight text-muted-foreground">
                      {output.displayName}
                    </span>
                  </button>
                </div>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
