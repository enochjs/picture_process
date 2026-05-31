---
name: picture-process-manual-confirm
description: >-
  Picture Process 图片编辑交互规范：切换图片不执行编辑操作；所有图片修改（压缩、裁剪、旋转等）
  必须用户点击「确定」后才应用到预览与导出。在本项目实现或修改编辑功能时使用。
---

# Picture Process 手动确定规范

## 核心规则

1. **切换图片时不执行任何图片编辑操作**
   - 切换文件时预览仅加载原图（`generatePreview(path, [])`）
   - 不因 `appliedOperations`、表单草稿或历史设置触发压缩/裁剪等处理

2. **所有图片类修改必须手动点击「确定」后才生效**
   - 表单调整（滑块、输入框等）只更新本地 draft 状态
   - 仅「确定」按钮将设置写入 `appliedOperations` 并触发预览
   - 「重置」清除已确认设置并恢复原始预览

3. **禁止自动应用**
   - 禁止 debounce 自动预览
   - 禁止在 `useEffect` 中监听表单字段变化后直接调用 Rust 图像处理
   - 禁止在切换 tab、切换文件、组件 mount 时自动执行编辑 pipeline

## 状态模型

```typescript
interface ImageEditState {
  fileId: string;
  appliedOperations: EditOperation[];  // 已确认，用于预览与导出
  draftCompress?: CompressOperation;   // 表单草稿，不触发预览
  previewPath?: string;
}
```

- **draft**：编辑器表单状态，切换图片时可恢复，不触发后端
- **applied**：用户点击「确定」后写入，导出时使用
- **previewSelection**：`{ kind: 'file', fileId }` 查看某张原图；`{ kind: 'output', outputId }` 查看某条操作后结果（主预览区直接展示该 `previewPath` 图，不走 `useImagePreview` 管线）
- **previewTrigger**：全局递增计数，仅在「确定」「重置」时 +1，驱动手动预览

## 预览触发

| 场景 | 行为 |
|------|------|
| 切换图片 | 原图预览，`operations = []` |
| 点击「确定」 | 压缩：`mergeCompressIntoEditStates` 后逐张 `generatePreview`，再 `bumpPreviewRefresh()`；`previewTrigger++` 刷新当前预览 |
| 点击「重置」 | 清空 compress，`previewTrigger++`，原图预览 |
| 切换回已编辑过的图片 | 仍只显示原图，直到再次点击「确定」 |

## 新编辑功能 checklist

实现裁剪、旋转、镜像、格式转换等时：

- [ ] 编辑器组件：表单 local state + 「确定」「重置」按钮
- [ ] Store：`mergeCompressIntoEditStates` / `resetCompress` 等，写入 `appliedOperations`
- [ ] 不新增「表单变化 → 自动 preview」逻辑
- [ ] Rust pipeline：仅通过 `generate_preview` 的 `appliedOperations` 执行
- [ ] 切换图片：`useImagePreview` 中 file.id 变化时只请求原图

## 批量与操作记录（UI）

1. **每次导入**生成一条 `OperationRecord`（一批原图），默认名称 `批次 yyyy-MM-dd HH:mm:ss`，用户可改名。
2. **左侧**为操作记录列表；展开后分两块：**原始图片**、**操作后**（缩略图与说明）。
3. **底部 Tab**：点击「原始」→ `selectOriginalFile`；点击「操作后」某条 → `selectOutputPreview`。**「原始」与「操作后」的复选框分两套状态**（`batchCheckedOriginalIds` / `batchCheckedOutputIds`），互不联动；压缩批量仅看「原始」Tab 勾选。
4. **对操作后二次压缩**：虚拟 id 前缀见 `src/lib/outputEditSource.ts`；「确定」时 `importFiles` + `addPromotedOriginal(..., { select: false })` 写入原图列表后再压缩，完成后 `selectOriginalFile` 切到新图。压缩成功后调用 `clearBatchChecks()` 清空底部批量勾选。
5. **操作后命名**：`操作名_原图主文件名_yyyyMMddHHmmss`（见 `src/lib/naming.ts`），确认压缩成功后会追加到 `outputs`（可带 `width`/`height`/`size`）。

## 参考实现

- Store：`src/stores/imageStore.ts`（`previewSelection`、`batchCheckedOriginalIds` / `batchCheckedOutputIds` 互不联动、`mergeCompressIntoEditStates` 等）
- 预览：`src/hooks/useImagePreview.ts`（file 切换 vs previewTrigger 分离）
- 压缩 UI：`src/components/editor/CompressEditor.tsx`
- 操作记录侧栏：`src/components/layout/OperationRecordSidebar.tsx`
- 底部缩略：`src/components/preview/BottomThumbnailTabs.tsx`
