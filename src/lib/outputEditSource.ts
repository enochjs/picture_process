/** 与 AppShell / CompressEditor 约定：虚拟「操作后图源」在写入原图列表前的 file.id 前缀 */
export const OUTPUT_EDIT_PREFIX = "output-edit:";

export function isOutputEditSourceId(id: string): boolean {
  return id.startsWith(OUTPUT_EDIT_PREFIX);
}

export function parseOutputEditSourceId(id: string): string | null {
  if (!isOutputEditSourceId(id)) {
    return null;
  }
  return id.slice(OUTPUT_EDIT_PREFIX.length);
}
