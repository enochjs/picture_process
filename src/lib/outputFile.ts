import {
  formatToFileExtension,
  normalizeImageFormat,
  type EditOperation,
} from "@/types/image";
import type { ProcessedOutput } from "@/types/operationRecord";

/** 从路径解析扩展名（不含点），默认 jpg */
export function extensionFromPath(path: string): string {
  const base = path.split(/[/\\]/).pop() ?? path;
  const dot = base.lastIndexOf(".");
  if (dot <= 0) {
    return "jpg";
  }
  const ext = base.slice(dot + 1).toLowerCase();
  return ext === "jpeg" ? "jpg" : ext;
}

/** 根据已确认操作推断导出扩展名（以最后一次格式转换为准） */
export function resolveExtensionFromOperations(operations: EditOperation[]): string {
  for (let i = operations.length - 1; i >= 0; i--) {
    const op = operations[i];
    if (op.type === "convert") {
      return formatToFileExtension(op.format);
    }
  }
  return "jpg";
}

export function processedOutputExtension(output: ProcessedOutput): string {
  if (output.format) {
    return formatToFileExtension(output.format);
  }
  return extensionFromPath(output.previewPath);
}

export function processedOutputFileName(output: ProcessedOutput): string {
  return `${output.displayName}.${processedOutputExtension(output)}`;
}

export function imageFormatFromExtension(ext: string): string {
  return normalizeImageFormat(ext) ?? ext;
}
