import type { ImageFile } from "@/types/image";

/** 单次确认操作产生的一批结果（对应底部一个操作 Tab） */
export interface OperationStep {
  id: string;
  /** 批次内全局序号：1、2、3… */
  stepNumber: number;
  /** 同操作类型下的序号，如第 1 次压缩 → 1 */
  operationIndex: number;
  /** 如「压缩1[原始](2)」「压缩2[压缩1](1)」 */
  label: string;
  /** 操作类型，如「压缩」 */
  operationName: string;
  /** 来源步骤 id；来自原始图时为 null */
  sourceStepId: string | null;
  performedAt: number;
  outputs: ProcessedOutput[];
}

export interface ProcessedOutput {
  id: string;
  operationStepId: string;
  originalFileId: string;
  /** 来自某条操作后结果时记录其 id；来自原始图为 null */
  sourceOutputId: string | null;
  /** 如「压缩」 */
  operationName: string;
  /** 操作名_原图主名_yyyyMMddHHmmss */
  displayName: string;
  previewPath: string;
  performedAt: number;
  /** 输出格式，如 jpeg、png（旧数据可从 previewPath 推断） */
  format?: string;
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
  operationSteps: OperationStep[];
}
