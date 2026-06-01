use std::f32::consts::PI;
use std::io::Cursor;
use std::path::Path;

use image::codecs::jpeg::JpegEncoder;
use image::imageops;
use image::{DynamicImage, ExtendedColorType, ImageFormat, Rgb};
use imageproc::geometric_transformations::{rotate_about_center, Interpolation};

use crate::models::EditOperation;
use crate::services::open_oriented;

pub fn apply_pipeline(
    source_path: &str,
    operations: &[EditOperation],
    output_path: &Path,
) -> Result<(u32, u32, u64), String> {
    if operations.is_empty() {
        return Err("no operations to apply".into());
    }

    let mut image = open_oriented(source_path)?;
    let mut jpeg_quality: Option<u8> = None;

    for op in operations {
        image = match op {
            EditOperation::Crop {
                left,
                top,
                width,
                height,
            } => apply_crop(image, *left, *top, *width, *height)?,
            EditOperation::Rotate { angle } => apply_rotate(image, *angle),
            EditOperation::Convert { .. } => image,
            EditOperation::Compress {
                quality,
                width,
                height,
            } => {
                jpeg_quality = Some(*quality);
                if width.is_some() || height.is_some() {
                    let (target_width, target_height) =
                        compute_target_size(image.width(), image.height(), *width, *height);
                    if target_width != image.width() || target_height != image.height() {
                        image.resize_exact(
                            target_width,
                            target_height,
                            image::imageops::FilterType::Triangle,
                        )
                    } else {
                        image
                    }
                } else {
                    image
                }
            }
            other => {
                return Err(format!("operation not implemented yet: {other:?}"));
            }
        };
    }

    let output_format = resolve_output_format(operations);
    save_image(
        &image,
        output_path,
        &output_format,
        jpeg_quality.unwrap_or(85),
    )?;

    let size = std::fs::metadata(output_path).map_err(|e| e.to_string())?.len();
    Ok((image.width(), image.height(), size))
}

pub fn resolve_output_format(operations: &[EditOperation]) -> String {
    for op in operations.iter().rev() {
        if let EditOperation::Convert { format } = op {
            if let Ok(normalized) = normalize_format(format) {
                return normalized.to_string();
            }
        }
    }
    "jpeg".to_string()
}

pub fn format_file_extension(format: &str) -> &str {
    match format {
        "jpeg" => "jpg",
        other => other,
    }
}

pub fn normalize_format(format: &str) -> Result<&'static str, String> {
    match format.trim().to_ascii_lowercase().as_str() {
        "jpg" | "jpeg" => Ok("jpeg"),
        "png" => Ok("png"),
        "webp" => Ok("webp"),
        "gif" => Ok("gif"),
        "bmp" => Ok("bmp"),
        other => Err(format!("unsupported format: {other}")),
    }
}

fn apply_crop(
    image: DynamicImage,
    left: u32,
    top: u32,
    width: u32,
    height: u32,
) -> Result<DynamicImage, String> {
    let img_w = image.width();
    let img_h = image.height();

    if width == 0 || height == 0 {
        return Err("crop size must be greater than zero".into());
    }
    if left >= img_w || top >= img_h {
        return Err("crop origin is outside the image".into());
    }
    if left.saturating_add(width) > img_w || top.saturating_add(height) > img_h {
        return Err("crop region exceeds image bounds".into());
    }

    let rgb = image.to_rgb8();
    let cropped = imageops::crop_imm(&rgb, left, top, width, height).to_image();
    Ok(DynamicImage::ImageRgb8(cropped))
}

fn apply_rotate(image: DynamicImage, angle_deg: i32) -> DynamicImage {
    let normalized = angle_deg.rem_euclid(360);
    if normalized == 0 {
        return image;
    }

    match normalized {
        90 => image.rotate90(),
        180 => image.rotate180(),
        270 => image.rotate270(),
        _ => {
            let rgb = image.to_rgb8();
            let radians = (normalized as f32) * PI / 180.0;
            let rotated = rotate_about_center(
                &rgb,
                radians,
                Interpolation::Bilinear,
                Rgb([255, 255, 255]),
            );
            DynamicImage::ImageRgb8(rotated)
        }
    }
}

pub fn compute_target_size(
    current_width: u32,
    current_height: u32,
    width: Option<u32>,
    height: Option<u32>,
) -> (u32, u32) {
    match (width, height) {
        (Some(w), Some(h)) => (w.max(1), h.max(1)),
        (Some(w), None) => {
            let target_height =
                (current_height as f64 * w as f64 / current_width as f64).round() as u32;
            (w.max(1), target_height.max(1))
        }
        (None, Some(h)) => {
            let target_width =
                (current_width as f64 * h as f64 / current_height as f64).round() as u32;
            (target_width.max(1), h.max(1))
        }
        (None, None) => (current_width, current_height),
    }
}

fn save_image(
    image: &DynamicImage,
    output_path: &Path,
    format: &str,
    jpeg_quality: u8,
) -> Result<(), String> {
    match format {
        "jpeg" => save_as_jpeg(image, output_path, jpeg_quality),
        "png" => image
            .save_with_format(output_path, ImageFormat::Png)
            .map_err(|e| e.to_string()),
        "webp" => image
            .save_with_format(output_path, ImageFormat::WebP)
            .map_err(|e| e.to_string()),
        "gif" => image
            .save_with_format(output_path, ImageFormat::Gif)
            .map_err(|e| e.to_string()),
        "bmp" => image
            .save_with_format(output_path, ImageFormat::Bmp)
            .map_err(|e| e.to_string()),
        other => Err(format!("unsupported output format: {other}")),
    }
}

fn save_as_jpeg(image: &DynamicImage, output_path: &Path, quality: u8) -> Result<(), String> {
    let rgb = image.to_rgb8();
    let (width, height) = rgb.dimensions();
    let mut buffer = Cursor::new(Vec::new());

    JpegEncoder::new_with_quality(&mut buffer, quality.clamp(1, 100))
        .encode(rgb.as_raw(), width, height, ExtendedColorType::Rgb8)
        .map_err(|e| e.to_string())?;

    std::fs::write(output_path, buffer.into_inner()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::{compute_target_size, normalize_format, resolve_output_format};
    use crate::models::EditOperation;

    #[test]
    fn keeps_aspect_ratio_when_only_width_is_set() {
        let (width, height) = compute_target_size(4000, 3000, Some(2000), None);
        assert_eq!(width, 2000);
        assert_eq!(height, 1500);
    }

    #[test]
    fn keeps_aspect_ratio_when_only_height_is_set() {
        let (width, height) = compute_target_size(4000, 3000, None, Some(1500));
        assert_eq!(width, 2000);
        assert_eq!(height, 1500);
    }

    #[test]
    fn resolve_format_from_last_convert() {
        let ops = vec![
            EditOperation::Compress {
                quality: 80,
                width: None,
                height: None,
            },
            EditOperation::Convert {
                format: "png".into(),
            },
        ];
        assert_eq!(resolve_output_format(&ops), "png");
    }

    #[test]
    fn normalize_jpg_alias() {
        assert_eq!(normalize_format("jpg").unwrap(), "jpeg");
    }
}
