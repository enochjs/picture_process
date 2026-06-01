/** 与 AppShell / CompressEditor 约定：操作后结果在编辑器中的虚拟 file.id 前缀 */
export const OUTPUT_EDIT_PREFIX = "output-edit:";

export function toOutputEditSourceId(outputId: string): string {
  return `${OUTPUT_EDIT_PREFIX}${outputId}`;
}

export function isOutputEditSourceId(id: string): boolean {
  return id.startsWith(OUTPUT_EDIT_PREFIX);
}

export function parseOutputEditSourceId(id: string): string | null {
  if (!isOutputEditSourceId(id)) {
    return null;
  }
  return id.slice(OUTPUT_EDIT_PREFIX.length);
}
