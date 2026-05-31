import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { toAssetUrl } from "@/lib/asset";
import type { ImageFile } from "@/types/image";
import type { ProcessedOutput } from "@/types/operationRecord";

interface BottomThumbnailTabsProps {
  originals: ImageFile[];
  outputs: ProcessedOutput[];
  selectedFileId: string | null;
  onSelectOriginal: (fileId: string) => void;
}

export function BottomThumbnailTabs({
  originals,
  outputs,
  selectedFileId,
  onSelectOriginal,
}: BottomThumbnailTabsProps) {
  if (originals.length === 0) {
    return null;
  }

  return (
    <div className="shrink-0 border-t bg-background">
      <Tabs defaultValue="originals" className="flex flex-col">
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
        </div>
        <TabsContent value="originals" className="m-0 max-h-28 overflow-x-auto p-0">
          <div className="flex gap-2 px-3 py-2">
            {originals.map((file) => (
              <button
                key={file.id}
                type="button"
                title={file.name}
                onClick={() => onSelectOriginal(file.id)}
                className={cn(
                  "size-16 shrink-0 overflow-hidden rounded-md border-2 bg-muted transition-colors",
                  selectedFileId === file.id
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
                <button
                  key={output.id}
                  type="button"
                  title={`${output.displayName}.jpg`}
                  onClick={() => onSelectOriginal(output.originalFileId)}
                  className={cn(
                    "flex w-20 shrink-0 flex-col gap-1 rounded-md border-2 bg-muted/50 p-1 text-left transition-colors",
                    selectedFileId === output.originalFileId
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
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
