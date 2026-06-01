export interface ImageFile {
  id: string;
  path: string;
  name: string;
  size: number;
  width: number;
  height: number;
  format: string;
  thumbnailPath?: string;
}

export type EditOperation =
  | {
      type: "compress";
      quality: number;
      width?: number;
      height?: number;
    }
  | {
      type: "crop";
      left: number;
      top: number;
      width: number;
      height: number;
    }
  | {
      type: "rotate";
      angle: number;
    }
  | {
      type: "flip";
      horizontal: boolean;
      vertical: boolean;
    }
  | {
      type: "resize";
      width?: number;
      height?: number;
      fit: string;
    }
  | {
      type: "convert";
      format: string;
    }
  | {
      type: "watermark";
      mode: string;
    }
  | {
      type: "exif";
      mode: string;
    };

export interface ImageEditState {
  fileId: string;
  /** 已确认的操作，用于预览（仅手动确定后）与导出 */
  appliedOperations: EditOperation[];
  /** 表单草稿，切换图片时恢复，不触发预览 */
  draftCompress?: CompressOperation;
  draftRotate?: RotateOperation;
  draftConvert?: ConvertOperation;
  draftCrop?: CropOperation;
  previewPath?: string;
}

export type CompressOperation = Extract<EditOperation, { type: "compress" }>;
export type RotateOperation = Extract<EditOperation, { type: "rotate" }>;
export type ConvertOperation = Extract<EditOperation, { type: "convert" }>;
export type CropOperation = Extract<EditOperation, { type: "crop" }>;

export const TARGET_IMAGE_FORMATS = [
  { value: "jpeg", label: "JPEG (.jpg)" },
  { value: "png", label: "PNG (.png)" },
  { value: "webp", label: "WebP (.webp)" },
  { value: "gif", label: "GIF (.gif)" },
  { value: "bmp", label: "BMP (.bmp)" },
] as const;

export type TargetImageFormat = (typeof TARGET_IMAGE_FORMATS)[number]["value"];

export function normalizeImageFormat(format: string): TargetImageFormat | null {
  const normalized = format.trim().toLowerCase().replace(/^\./, "");
  const key = normalized === "jpg" ? "jpeg" : normalized;
  return TARGET_IMAGE_FORMATS.some((item) => item.value === key)
    ? (key as TargetImageFormat)
    : null;
}

export function formatToFileExtension(format: string): string {
  const normalized = normalizeImageFormat(format);
  if (!normalized) {
    return "jpg";
  }
  return normalized === "jpeg" ? "jpg" : normalized;
}

export function formatDisplayLabel(format: string): string {
  const normalized = normalizeImageFormat(format);
  const found = TARGET_IMAGE_FORMATS.find((item) => item.value === normalized);
  return found?.label ?? format.toUpperCase();
}

export function normalizeRotateAngle(angle: number): number {
  const normalized = angle % 360;
  return normalized < 0 ? normalized + 360 : normalized;
}

export function parseRotateAngleInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  return parsed;
}

export function computeTargetSize(
  originalWidth: number,
  originalHeight: number,
  width?: number,
  height?: number,
): { width: number; height: number } {
  if (width && height) {
    return { width, height };
  }
  if (width) {
    return {
      width,
      height: Math.max(1, Math.round((originalHeight * width) / originalWidth)),
    };
  }
  if (height) {
    return {
      width: Math.max(1, Math.round((originalWidth * height) / originalHeight)),
      height,
    };
  }
  return { width: originalWidth, height: originalHeight };
}

export function parseOptionalDimension(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }

  return parsed;
}

export function getCompressOperation(
  operations: EditOperation[],
): CompressOperation | undefined {
  return operations.find(
    (operation): operation is CompressOperation => operation.type === "compress",
  );
}

export function getRotateOperation(
  operations: EditOperation[],
): RotateOperation | undefined {
  return operations.find(
    (operation): operation is RotateOperation => operation.type === "rotate",
  );
}

export function getConvertOperation(
  operations: EditOperation[],
): ConvertOperation | undefined {
  return operations.find(
    (operation): operation is ConvertOperation => operation.type === "convert",
  );
}

export function getCropOperation(
  operations: EditOperation[],
): CropOperation | undefined {
  return operations.find(
    (operation): operation is CropOperation => operation.type === "crop",
  );
}
