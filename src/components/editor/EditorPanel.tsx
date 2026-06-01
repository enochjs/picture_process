import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { CompressEditor } from "@/components/editor/CompressEditor";
import { ConvertEditor } from "@/components/editor/ConvertEditor";
import { CropEditor } from "@/components/editor/CropEditor";
import { RotateEditor } from "@/components/editor/RotateEditor";
import { useImageStore } from "@/stores/imageStore";
import type { ImageFile } from "@/types/image";

interface EditorPanelProps {
  file: ImageFile | null;
  disabled?: boolean;
}

const EDIT_TABS = [
  { value: "crop", label: "裁剪" },
  { value: "rotate", label: "旋转" },
  { value: "flip", label: "镜像" },
  { value: "resize", label: "尺寸" },
  { value: "compress", label: "压缩" },
  { value: "convert", label: "格式" },
  { value: "watermark", label: "水印" },
  { value: "exif", label: "EXIF" },
] as const;

export function EditorPanel({ file, disabled }: EditorPanelProps) {
  const activeEditTab = useImageStore((state) => state.activeEditTab);
  const setActiveEditTab = useImageStore((state) => state.setActiveEditTab);

  return (
    <aside className="flex w-72 shrink-0 flex-col border-l">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <p className="text-xs font-medium text-muted-foreground">编辑</p>
        {file && <Badge variant="secondary">{file.format.toUpperCase()}</Badge>}
      </div>
      <Tabs
        value={activeEditTab}
        className="flex min-h-0 flex-1 flex-col"
        onValueChange={setActiveEditTab}
      >
        <TabsList className="mx-2 mt-2 grid h-auto w-auto grid-cols-4 gap-1 bg-transparent p-0">
          {EDIT_TABS.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              disabled={disabled}
              className="h-8 px-2 text-xs data-[state=active]:bg-accent"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {EDIT_TABS.map((tab) => (
          <TabsContent
            key={tab.value}
            value={tab.value}
            className="flex-1 overflow-auto px-3 pb-4 pt-[50px] data-[state=inactive]:hidden"
          >
            {tab.value === "crop" && file ? (
              <CropEditor file={file} />
            ) : tab.value === "compress" && file ? (
              <CompressEditor file={file} />
            ) : tab.value === "rotate" && file ? (
              <RotateEditor file={file} />
            ) : tab.value === "convert" && file ? (
              <ConvertEditor file={file} />
            ) : (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                {tab.label} 功能待实现
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </aside>
  );
}
