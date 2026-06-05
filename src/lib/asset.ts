import { convertFileSrc } from "@tauri-apps/api/core";

export function toAssetUrl(path: string): string {
  return convertFileSrc(path);
}

export const IMAGE_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "tif",
  "tiff",
  "avif",
  "bmp",
] as const;

export const IMPORT_EXTENSIONS = [...IMAGE_EXTENSIONS, "pdf"] as const;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
