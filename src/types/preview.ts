/** 主预览区：当前查看原图某张，或查看某条操作后结果 */
export type PreviewSelection =
  | { kind: "file"; fileId: string }
  | { kind: "output"; outputId: string };
