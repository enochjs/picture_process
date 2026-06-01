import { useCallback, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Pencil, Trash2 } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { toAssetUrl } from "@/lib/asset";
import { useImageStore, type PreviewSelection } from "@/stores/imageStore";
import type { ImageFile } from "@/types/image";
import type { OperationRecord, ProcessedOutput } from "@/types/operationRecord";

function formatRecordTime(createdAt: number): string {
  const d = new Date(createdAt);
  return d.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function OperationRecordSidebar() {
  const records = useImageStore((s) => s.records);
  const selectedRecordId = useImageStore((s) => s.selectedRecordId);
  const previewSelection = useImageStore((s) => s.previewSelection);
  const expandedRecordIds = useImageStore((s) => s.expandedRecordIds);
  const selectRecord = useImageStore((s) => s.selectRecord);
  const selectOriginalFile = useImageStore((s) => s.selectOriginalFile);
  const selectOutputPreview = useImageStore((s) => s.selectOutputPreview);
  const renameRecord = useImageStore((s) => s.renameRecord);
  const removeRecord = useImageStore((s) => s.removeRecord);
  const setRecordExpanded = useImageStore((s) => s.setRecordExpanded);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<OperationRecord | null>(null);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);

  const sortedRecords = useMemo(
    () => [...records].sort((a, b) => b.createdAt - a.createdAt),
    [records],
  );

  const startRename = useCallback((record: OperationRecord) => {
    setEditingId(record.id);
    setEditValue(record.name);
  }, []);

  const commitRename = useCallback(() => {
    if (editingId) {
      renameRecord(editingId, editValue);
    }
    setEditingId(null);
  }, [editingId, editValue, renameRecord]);

  const openDeleteDialog = useCallback((record: OperationRecord) => {
    setDeleteTarget(record);
    setDeleteStep(1);
  }, []);

  const closeDeleteDialog = useCallback(() => {
    setDeleteTarget(null);
    setDeleteStep(1);
  }, []);

  const confirmDelete = useCallback(() => {
    if (!deleteTarget) {
      return;
    }
    if (editingId === deleteTarget.id) {
      setEditingId(null);
    }
    removeRecord(deleteTarget.id);
    closeDeleteDialog();
  }, [closeDeleteDialog, deleteTarget, editingId, removeRecord]);

  const toggleExpand = useCallback(
    (recordId: string) => {
      const next = !(expandedRecordIds[recordId] ?? false);
      setRecordExpanded(recordId, next);
    },
    [expandedRecordIds, setRecordExpanded],
  );

  if (records.length === 0) {
    return (
      <>
        <aside className="flex w-64 shrink-0 flex-col border-r">
          <div className="border-b px-3 py-2">
            <p className="text-xs font-medium text-muted-foreground">操作记录</p>
          </div>
          <div className="flex flex-1 items-center justify-center p-4 text-center text-xs text-muted-foreground">
            导入图片后将在此生成批次记录
          </div>
        </aside>
        <DeleteRecordDialog
          record={deleteTarget}
          step={deleteStep}
          onStepChange={setDeleteStep}
          onClose={closeDeleteDialog}
          onConfirm={confirmDelete}
        />
      </>
    );
  }

  return (
    <>
    <aside className="flex w-64 shrink-0 flex-col border-r">
      <div className="border-b px-3 py-2">
        <p className="text-xs font-medium text-muted-foreground">操作记录</p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">
          可改名 · 可删除 · 展开查看原图与结果
        </p>
      </div>
      <ScrollArea className="flex-1">
        <div className="flex flex-col gap-1 p-2">
          {sortedRecords.map((record) => {
            const expanded = expandedRecordIds[record.id] ?? false;
            const selected = selectedRecordId === record.id;

            return (
              <div
                key={record.id}
                className={cn(
                  "rounded-lg border bg-card text-card-foreground transition-colors",
                  selected && "border-primary ring-1 ring-primary/20",
                )}
              >
                <div className="flex items-start gap-1 p-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0"
                    onClick={() => toggleExpand(record.id)}
                    aria-expanded={expanded}
                  >
                    {expanded ? (
                      <ChevronDown className="size-4" />
                    ) : (
                      <ChevronRight className="size-4" />
                    )}
                  </Button>
                  <div className="min-w-0 flex-1">
                    <div className="w-full">
                      <button
                        type="button"
                        className="w-full text-left"
                        onClick={() => selectRecord(record.id)}
                      >
                        {editingId === record.id ? (
                          <Input
                            className="h-7 text-xs"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={commitRename}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                commitRename();
                              }
                              if (e.key === "Escape") {
                                setEditingId(null);
                              }
                            }}
                            autoFocus
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <div className="flex items-center gap-1">
                            <span className="truncate text-sm font-medium">
                              {record.name}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-6 shrink-0 opacity-60 hover:opacity-100"
                              onClick={(e) => {
                                e.stopPropagation();
                                startRename(record);
                              }}
                              aria-label="重命名批次"
                            >
                              <Pencil className="size-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-6 shrink-0 text-destructive opacity-60 hover:bg-destructive/10 hover:text-destructive hover:opacity-100"
                              onClick={(e) => {
                                e.stopPropagation();
                                openDeleteDialog(record);
                              }}
                              aria-label="删除批次"
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        )}
                        <p className="text-[10px] text-muted-foreground">
                          {formatRecordTime(record.createdAt)} · {record.files.length} 张
                        </p>
                      </button>
                    </div>
                  </div>
                </div>

                {expanded && (
                  <RecordExpandedBody
                    record={record}
                    previewSelection={selected ? previewSelection : null}
                    onPickOriginal={(file) => {
                      selectRecord(record.id);
                      selectOriginalFile(file.id);
                    }}
                    onPickOutput={(output) => {
                      selectRecord(record.id);
                      selectOutputPreview(output.id);
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </aside>
    <DeleteRecordDialog
      record={deleteTarget}
      step={deleteStep}
      onStepChange={setDeleteStep}
      onClose={closeDeleteDialog}
      onConfirm={confirmDelete}
    />
    </>
  );
}

function DeleteRecordDialog({
  record,
  step,
  onStepChange,
  onClose,
  onConfirm,
}: {
  record: OperationRecord | null;
  step: 1 | 2;
  onStepChange: (step: 1 | 2) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const operationCount = record?.operationSteps.length ?? 0;

  return (
    <AlertDialog
      open={record !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <AlertDialogContent>
        {step === 1 ? (
          <>
            <AlertDialogHeader>
              <AlertDialogMedia className="bg-destructive/10 text-destructive">
                <Trash2 />
              </AlertDialogMedia>
              <AlertDialogTitle>删除批次？</AlertDialogTitle>
              <AlertDialogDescription>
                将删除批次「{record?.name}」，包含 {record?.files.length ?? 0} 张原图
                {operationCount > 0 ? `及 ${operationCount} 次操作结果` : ""}。此操作不可撤销。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => onStepChange(2)}
              >
                继续删除
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogMedia className="bg-destructive/10 text-destructive">
                <Trash2 />
              </AlertDialogMedia>
              <AlertDialogTitle>再次确认删除</AlertDialogTitle>
              <AlertDialogDescription>
                请再次确认删除批次「{record?.name}」。删除后无法恢复。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button type="button" variant="outline" onClick={() => onStepChange(1)}>
                返回
              </Button>
              <AlertDialogAction variant="destructive" onClick={onConfirm}>
                确认删除
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RecordExpandedBody({
  record,
  previewSelection,
  onPickOriginal,
  onPickOutput,
}: {
  record: OperationRecord;
  previewSelection: PreviewSelection | null;
  onPickOriginal: (file: ImageFile) => void;
  onPickOutput: (output: ProcessedOutput) => void;
}) {
  return (
    <div className="space-y-3 border-t px-2 pb-3 pt-1">
      <section>
        <p className="mb-1.5 px-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          原始图片
        </p>
        <div className="grid grid-cols-3 gap-1">
          {record.files.map((file) => (
            <button
              key={file.id}
              type="button"
              title={file.name}
              onClick={() => onPickOriginal(file)}
              className={cn(
                "aspect-square overflow-hidden rounded border bg-muted transition-colors hover:opacity-90",
                previewSelection?.kind === "file" &&
                  previewSelection.fileId === file.id &&
                  "ring-2 ring-primary",
              )}
            >
              {file.thumbnailPath ? (
                <img
                  src={toAssetUrl(file.thumbnailPath)}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                <div className="flex size-full items-center justify-center text-[8px] text-muted-foreground">
                  {file.format.slice(0, 3)}
                </div>
              )}
            </button>
          ))}
        </div>
      </section>

      <section>
        <p className="mb-1.5 px-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          操作后
        </p>
        {record.operationSteps.length === 0 ? (
          <p className="px-1 text-[10px] text-muted-foreground">暂无（确认编辑后出现）</p>
        ) : (
          <div className="flex flex-col gap-3">
            {record.operationSteps.map((step) => (
              <div key={step.id}>
                <p className="mb-1 px-1 text-[10px] font-medium text-foreground/80">
                  {step.label}
                </p>
                <div className="flex flex-col gap-2">
                  {step.outputs.map((output) => (
                    <button
                      key={output.id}
                      type="button"
                      onClick={() => onPickOutput(output)}
                      className={cn(
                        "flex gap-2 rounded border bg-background p-1.5 text-left transition-colors hover:bg-accent",
                        previewSelection?.kind === "output" &&
                          previewSelection.outputId === output.id &&
                          "ring-2 ring-primary",
                      )}
                    >
                      <div className="size-12 shrink-0 overflow-hidden rounded bg-muted">
                        <img
                          src={toAssetUrl(output.previewPath)}
                          alt=""
                          className="size-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="break-all text-[10px] leading-tight text-muted-foreground">
                          {output.displayName}.jpg
                        </p>
                        <p className="mt-0.5 text-[9px] text-muted-foreground/80">
                          {new Date(output.performedAt).toLocaleString("zh-CN")}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
