import type { ImageFile } from "@/types/image";

export interface ProcessedOutput {
  id: string;
  originalFileId: string;
  /** 如「压缩」 */
  operationName: string;
  /** 操作名_原图主名_yyyyMMddHHmmss */
  displayName: string;
  previewPath: string;
  performedAt: number;
  /** 生成结果时的像素与体积（旧数据可能缺省） */
  width?: number;
  height?: number;
  size?: number;
}

export interface OperationRecord {
  id: string;
  /** 用户可改，默认时间戳批次名 */
  name: string;
  createdAt: number;
  files: ImageFile[];
  outputs: ProcessedOutput[];
}
