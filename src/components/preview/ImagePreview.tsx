import { Loader2 } from "lucide-react";
import { useImagePreview } from "@/hooks/useImagePreview";
import { useImageStore } from "@/stores/imageStore";
import type { ImageFile } from "@/types/image";

interface ImagePreviewProps {
  file: ImageFile | null;
}

export function ImagePreview({ file }: ImagePreviewProps) {
  const preview = useImagePreview(file);
  const isLoading = useImageStore((s) =>
    file ? (s.previewLoadingByFileId[file.id] ?? preview.loading) : false,
  );

  if (!file) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center bg-muted/30 text-sm text-muted-foreground">
        请选择一张图片
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-muted/30">
      <div className="relative min-h-0 w-full flex-1 overflow-hidden">
        {isLoading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/60 backdrop-blur-[1px]">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">正在处理图片...</p>
          </div>
        )}

        {preview.error ? (
          <div className="flex size-full items-center justify-center p-6 text-center text-sm text-destructive">
            <div>
              <p>{preview.error}</p>
              <p className="mt-2 text-muted-foreground">{file.name}</p>
            </div>
          </div>
        ) : preview.url ? (
          <img
            src={preview.url}
            alt={file.name}
            className="size-full object-contain object-center p-4 select-none"
            draggable={false}
          />
        ) : null}
      </div>

      <div className="shrink-0 border-t px-4 py-2 text-center text-sm text-muted-foreground">
        {file.name}
        {preview.width > 0 && preview.height > 0
          ? ` · ${preview.width}×${preview.height}`
          : ` · ${file.width}×${file.height}`}
        {preview.size > 0 ? ` · ${formatPreviewSize(preview.size)}` : ""}
      </div>
    </div>
  );
}

function formatPreviewSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
