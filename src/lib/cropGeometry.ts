export interface CropRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ImageLayout {
  scale: number;
  offsetX: number;
  offsetY: number;
  displayWidth: number;
  displayHeight: number;
}

export const MIN_CROP_SIZE = 8;

export function fullImageCropRect(imageWidth: number, imageHeight: number): CropRect {
  return { left: 0, top: 0, width: imageWidth, height: imageHeight };
}

export function clampCropRect(
  rect: CropRect,
  imageWidth: number,
  imageHeight: number,
): CropRect {
  const width = Math.max(
    MIN_CROP_SIZE,
    Math.min(rect.width, imageWidth),
  );
  const height = Math.max(
    MIN_CROP_SIZE,
    Math.min(rect.height, imageHeight),
  );
  const left = Math.max(0, Math.min(rect.left, imageWidth - width));
  const top = Math.max(0, Math.min(rect.top, imageHeight - height));
  return { left, top, width, height };
}

export function cropRectsEqual(a: CropRect | undefined, b: CropRect): boolean {
  if (!a) {
    return false;
  }
  return (
    a.left === b.left &&
    a.top === b.top &&
    a.width === b.width &&
    a.height === b.height
  );
}

export function computeImageLayout(
  containerWidth: number,
  containerHeight: number,
  imageWidth: number,
  imageHeight: number,
  padding = 16,
): ImageLayout {
  const innerWidth = Math.max(0, containerWidth - padding * 2);
  const innerHeight = Math.max(0, containerHeight - padding * 2);
  const scale =
    imageWidth > 0 && imageHeight > 0
      ? Math.min(innerWidth / imageWidth, innerHeight / imageHeight)
      : 1;
  const displayWidth = imageWidth * scale;
  const displayHeight = imageHeight * scale;
  const offsetX = padding + (innerWidth - displayWidth) / 2;
  const offsetY = padding + (innerHeight - displayHeight) / 2;

  return {
    scale,
    offsetX,
    offsetY,
    displayWidth,
    displayHeight,
  };
}

export function imageRectToScreen(
  rect: CropRect,
  layout: ImageLayout,
): { left: number; top: number; width: number; height: number } {
  return {
    left: layout.offsetX + rect.left * layout.scale,
    top: layout.offsetY + rect.top * layout.scale,
    width: rect.width * layout.scale,
    height: rect.height * layout.scale,
  };
}

export function screenPointToImage(
  screenX: number,
  screenY: number,
  layout: ImageLayout,
  imageWidth: number,
  imageHeight: number,
): { x: number; y: number } {
  const x = (screenX - layout.offsetX) / layout.scale;
  const y = (screenY - layout.offsetY) / layout.scale;
  return {
    x: Math.max(0, Math.min(x, imageWidth)),
    y: Math.max(0, Math.min(y, imageHeight)),
  };
}

export function sourceRectToDisplayRect(
  rect: CropRect,
  sourceWidth: number,
  sourceHeight: number,
  displayWidth: number,
  displayHeight: number,
): CropRect {
  const scaleX = displayWidth / sourceWidth;
  const scaleY = displayHeight / sourceHeight;
  return {
    left: rect.left * scaleX,
    top: rect.top * scaleY,
    width: rect.width * scaleX,
    height: rect.height * scaleY,
  };
}

export function displayPointToSourcePoint(
  displayX: number,
  displayY: number,
  displayWidth: number,
  displayHeight: number,
  sourceWidth: number,
  sourceHeight: number,
): { x: number; y: number } {
  const scaleX = sourceWidth / displayWidth;
  const scaleY = sourceHeight / displayHeight;
  return {
    x: Math.max(0, Math.min(displayX * scaleX, sourceWidth)),
    y: Math.max(0, Math.min(displayY * scaleY, sourceHeight)),
  };
}

export function screenPointToSource(
  screenX: number,
  screenY: number,
  layout: ImageLayout,
  displayWidth: number,
  displayHeight: number,
  sourceWidth: number,
  sourceHeight: number,
): { x: number; y: number } {
  const displayPoint = screenPointToImage(
    screenX,
    screenY,
    layout,
    displayWidth,
    displayHeight,
  );
  return displayPointToSourcePoint(
    displayPoint.x,
    displayPoint.y,
    displayWidth,
    displayHeight,
    sourceWidth,
    sourceHeight,
  );
}

export type CropCorner = "nw" | "ne" | "sw" | "se";
export type CropEdge = "n" | "s" | "e" | "w";
export type CropHandle = CropCorner | CropEdge;

function normalizeCropBounds(
  left: number,
  top: number,
  right: number,
  bottom: number,
  imageWidth: number,
  imageHeight: number,
): CropRect {
  if (left > right) {
    [left, right] = [right, left];
  }
  if (top > bottom) {
    [top, bottom] = [bottom, top];
  }

  return clampCropRect(
    {
      left,
      top,
      width: right - left,
      height: bottom - top,
    },
    imageWidth,
    imageHeight,
  );
}

export function resizeCropByCorner(
  rect: CropRect,
  corner: CropCorner,
  pointer: { x: number; y: number },
  imageWidth: number,
  imageHeight: number,
): CropRect {
  let left = rect.left;
  let top = rect.top;
  let right = rect.left + rect.width;
  let bottom = rect.top + rect.height;

  switch (corner) {
    case "nw":
      left = pointer.x;
      top = pointer.y;
      break;
    case "ne":
      right = pointer.x;
      top = pointer.y;
      break;
    case "sw":
      left = pointer.x;
      bottom = pointer.y;
      break;
    case "se":
      right = pointer.x;
      bottom = pointer.y;
      break;
  }

  return normalizeCropBounds(left, top, right, bottom, imageWidth, imageHeight);
}

export function resizeCropByEdge(
  rect: CropRect,
  edge: CropEdge,
  pointer: { x: number; y: number },
  imageWidth: number,
  imageHeight: number,
): CropRect {
  let left = rect.left;
  let top = rect.top;
  let right = rect.left + rect.width;
  let bottom = rect.top + rect.height;

  switch (edge) {
    case "n":
      top = pointer.y;
      break;
    case "s":
      bottom = pointer.y;
      break;
    case "w":
      left = pointer.x;
      break;
    case "e":
      right = pointer.x;
      break;
  }

  return normalizeCropBounds(left, top, right, bottom, imageWidth, imageHeight);
}

export function resizeCropByHandle(
  rect: CropRect,
  handle: CropHandle,
  pointer: { x: number; y: number },
  imageWidth: number,
  imageHeight: number,
): CropRect {
  if (handle === "n" || handle === "s" || handle === "e" || handle === "w") {
    return resizeCropByEdge(rect, handle, pointer, imageWidth, imageHeight);
  }
  return resizeCropByCorner(rect, handle, pointer, imageWidth, imageHeight);
}
