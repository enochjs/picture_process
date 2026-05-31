import { ImagePlus } from "lucide-react";
import { cn } from "@/lib/utils";

interface FileDropZoneProps {
  isDragging?: boolean;
}

export function FileDropZone({ isDragging = false }: FileDropZoneProps) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-8">
      <div
        className={cn(
          "flex max-w-md flex-col items-center gap-4 rounded-xl border border-dashed p-12 text-center transition-colors",
          isDragging && "border-primary bg-primary/5",
        )}
      >
        <div className="rounded-full bg-muted p-4">
          <ImagePlus className="size-8 text-muted-foreground" />
        </div>
        <div>
          <p className="font-medium">
            {isDragging ? "松开以导入图片" : "拖拽图片到此处"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            支持 JPEG、PNG、WebP、GIF、TIFF、AVIF
          </p>
        </div>
      </div>
    </div>
  );
}
