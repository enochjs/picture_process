import { useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { toAssetUrl } from "@/lib/asset";
import { processedOutputFileName } from "@/lib/outputFile";
import type { ImageFile } from "@/types/image";
import type { OperationStep, ProcessedOutput } from "@/types/operationRecord";

interface BottomThumbnailTabsProps {
  originals: ImageFile[];
  operationSteps: OperationStep[];
  selectedOriginalFileId: string | null;
  selectedOutputId: string | null;
  batchCheckedOriginalIds: Record<string, boolean>;
  batchCheckedOutputIds: Record<string, boolean>;
  onSelectOriginal: (fileId: string) => void;
  onSelectOutput: (outputId: string) => void;
  onToggleBatchCheckOriginal: (fileId: string) => void;
  onToggleBatchCheckOutput: (outputId: string) => void;
  onToggleSelectAllBatchOriginals: (fileIds: string[]) => void;
  onToggleSelectAllBatchOutputs: (outputIds: string[]) => void;
  onDeleteOriginals: (fileIds: string[]) => void;
  onDeleteOutputs: (outputIds: string[]) => void;
}

function stepTabValue(stepId: string): string {
  return `step-${stepId}`;
}

function imageAspectRatio(width?: number, height?: number): string {
  if (width != null && height != null && width > 0 && height > 0) {
    return `${width} / ${height}`;
  }
  return "1 / 1";
}

export function BottomThumbnailTabs({
  originals,
  operationSteps,
  selectedOriginalFileId,
  selectedOutputId,
  batchCheckedOriginalIds,
  batchCheckedOutputIds,
  onSelectOriginal,
  onSelectOutput,
  onToggleBatchCheckOriginal,
  onToggleBatchCheckOutput,
  onToggleSelectAllBatchOriginals,
  onToggleSelectAllBatchOutputs,
  onDeleteOriginals,
  onDeleteOutputs,
}: BottomThumbnailTabsProps) {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const originalIds = useMemo(() => originals.map((f) => f.id), [originals]);

  const activeStep = useMemo(() => {
    if (!selectedOutputId) {
      return null;
    }
    return operationSteps.find((step) =>
      step.outputs.some((output) => output.id === selectedOutputId),
    );
  }, [operationSteps, selectedOutputId]);

  const [activeTab, setActiveTab] = useState<string>("originals");

  useEffect(() => {
    if (selectedOutputId && activeStep) {
      setActiveTab(stepTabValue(activeStep.id));
      return;
    }
    if (selectedOriginalFileId && !selectedOutputId) {
      setActiveTab("originals");
    }
  }, [selectedOutputId, selectedOriginalFileId, activeStep]);

  const activeStepOutputs = useMemo(() => {
    if (activeTab === "originals") {
      return [];
    }
    const stepId = activeTab.startsWith("step-") ? activeTab.slice(5) : null;
    return operationSteps.find((step) => step.id === stepId)?.outputs ?? [];
  }, [activeTab, operationSteps]);

  const activeOutputIds = useMemo(
    () => activeStepOutputs.map((output) => output.id),
    [activeStepOutputs],
  );

  const selectedOriginalIds = useMemo(
    () => originalIds.filter((id) => batchCheckedOriginalIds[id]),
    [originalIds, batchCheckedOriginalIds],
  );
  const selectedActiveOutputIds = useMemo(
    () => activeOutputIds.filter((id) => batchCheckedOutputIds[id]),
    [activeOutputIds, batchCheckedOutputIds],
  );

  const allOriginalsSelected =
    originalIds.length > 0 && originalIds.every((id) => batchCheckedOriginalIds[id]);
  const someOriginalsSelected =
    !allOriginalsSelected && originalIds.some((id) => batchCheckedOriginalIds[id]);

  const allOutputsSelected =
    activeOutputIds.length > 0 &&
    activeOutputIds.every((id) => batchCheckedOutputIds[id]);
  const someOutputsSelected =
    !allOutputsSelected && activeOutputIds.some((id) => batchCheckedOutputIds[id]);

  if (originals.length === 0 && operationSteps.length === 0) {
    return null;
  }

  const isOriginalsTab = activeTab === "originals";
  const selectAllDisabled = isOriginalsTab
    ? originalIds.length === 0
    : activeOutputIds.length === 0;
  const allSelected = isOriginalsTab ? allOriginalsSelected : allOutputsSelected;
  const someSelected = isOriginalsTab ? someOriginalsSelected : someOutputsSelected;
  const selectedCount = isOriginalsTab
    ? originalIds.filter((id) => batchCheckedOriginalIds[id]).length
    : activeOutputIds.filter((id) => batchCheckedOutputIds[id]).length;
  const totalCount = isOriginalsTab ? originalIds.length : activeOutputIds.length;

  const handleToggleSelectAll = () => {
    if (isOriginalsTab) {
      onToggleSelectAllBatchOriginals(originalIds);
    } else {
      onToggleSelectAllBatchOutputs(activeOutputIds);
    }
  };

  const deleteDisabled = selectedCount === 0;

  const confirmDelete = () => {
    if (isOriginalsTab) {
      onDeleteOriginals(selectedOriginalIds);
    } else {
      onDeleteOutputs(selectedActiveOutputIds);
    }
    setDeleteDialogOpen(false);
  };

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab);

    if (nextTab === "originals") {
      const first = originals[0];
      if (first) {
        onSelectOriginal(first.id);
      }
      return;
    }

    const stepId = nextTab.startsWith("step-") ? nextTab.slice(5) : null;
    const firstOutput = operationSteps.find((step) => step.id === stepId)?.outputs[0];
    if (firstOutput) {
      onSelectOutput(firstOutput.id);
    }
  };

  return (
    <div className="shrink-0 border-t bg-background">
      <Tabs value={activeTab} onValueChange={handleTabChange} className="flex flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b px-3 py-1.5">
          <span className="text-[10px] text-muted-foreground">缩略图</span>
          <TabsList className="h-8 max-w-full flex-wrap bg-muted/60">
            <TabsTrigger value="originals" className="text-xs px-3">
              原始 ({originals.length})
            </TabsTrigger>
            {operationSteps.map((step) => (
              <TabsTrigger
                key={step.id}
                value={stepTabValue(step.id)}
                className="max-w-40 truncate text-xs px-3"
                title={step.label}
              >
                {step.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="ml-auto flex items-center gap-2">
            {!selectAllDisabled && (someSelected || allSelected) ? (
              <span className="text-[10px] text-muted-foreground">
                已选 {selectedCount} / {totalCount}
              </span>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 gap-1 px-1.5 text-[10px] text-muted-foreground"
              disabled={selectAllDisabled}
              onClick={handleToggleSelectAll}
              aria-label={isOriginalsTab ? "全选原图" : "全选当前操作结果"}
            >
              <Checkbox
                checked={allSelected}
                indeterminate={someSelected}
                disabled={selectAllDisabled}
                tabIndex={-1}
                aria-hidden
                className="pointer-events-none"
              />
              {allSelected ? "取消全选" : "全选"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 gap-1 px-1.5 text-[10px] text-destructive hover:bg-destructive/10 hover:text-destructive disabled:text-muted-foreground"
              disabled={deleteDisabled}
              onClick={() => setDeleteDialogOpen(true)}
            >
              <Trash2 className="size-3" />
              删除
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
                    "h-16 shrink-0 overflow-hidden rounded-md border-2 bg-muted transition-colors",
                    selectedOriginalFileId === file.id && !selectedOutputId
                      ? "border-primary ring-1 ring-primary/30"
                      : "border-transparent hover:border-muted-foreground/30",
                  )}
                  style={{ aspectRatio: imageAspectRatio(file.width, file.height) }}
                >
                  {file.thumbnailPath ? (
                    <img
                      src={toAssetUrl(file.thumbnailPath)}
                      alt=""
                      className="size-full object-contain"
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
        {operationSteps.map((step) => (
          <TabsContent
            key={step.id}
            value={stepTabValue(step.id)}
            className="m-0 max-h-36 overflow-x-auto p-0"
          >
            <div className="flex gap-2 px-3 py-2">
              {step.outputs.length === 0 ? (
                <p className="w-full py-3 text-center text-xs text-muted-foreground">
                  该操作暂无结果
                </p>
              ) : (
                step.outputs.map((output) => (
                  <OutputThumbnail
                    key={output.id}
                    output={output}
                    selected={selectedOutputId === output.id}
                    checked={Boolean(batchCheckedOutputIds[output.id])}
                    onSelect={() => onSelectOutput(output.id)}
                    onToggleCheck={() => onToggleBatchCheckOutput(output.id)}
                  />
                ))
              )}
            </div>
          </TabsContent>
        ))}
      </Tabs>
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2 />
            </AlertDialogMedia>
            <AlertDialogTitle>
              {isOriginalsTab ? "删除已选原图？" : "删除已选操作结果？"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isOriginalsTab
                ? `将删除已选的 ${selectedCount} 张原图。操作 Tab 中的结果需单独删除。此操作不可撤销。`
                : `将删除当前 Tab 下已选的 ${selectedCount} 条操作结果。此操作不可撤销。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function OutputThumbnail({
  output,
  selected,
  checked,
  onSelect,
  onToggleCheck,
}: {
  output: ProcessedOutput;
  selected: boolean;
  checked: boolean;
  onSelect: () => void;
  onToggleCheck: () => void;
}) {
  return (
    <div className="relative shrink-0">
      <div
        className="absolute left-0.5 top-0.5 z-10 rounded bg-background/90 p-0.5 shadow-sm"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <Checkbox
          checked={checked}
          onCheckedChange={onToggleCheck}
          aria-label={`多选操作结果 ${output.displayName}`}
        />
      </div>
      <button
        type="button"
        title={processedOutputFileName(output)}
        onClick={onSelect}
        className={cn(
          "flex max-w-32 flex-col gap-1 rounded-md border-2 bg-muted/50 p-1 text-left transition-colors",
          selected
            ? "border-primary ring-1 ring-primary/30"
            : "border-transparent hover:border-muted-foreground/30",
        )}
      >
        <div
          className="h-16 shrink-0 overflow-hidden rounded bg-muted"
          style={{ aspectRatio: imageAspectRatio(output.width, output.height) }}
        >
          <img
            src={toAssetUrl(output.previewPath)}
            alt=""
            className="size-full object-contain"
          />
        </div>
        <span className="line-clamp-2 text-[9px] leading-tight text-muted-foreground">
          {output.displayName}
        </span>
      </button>
    </div>
  );
}
