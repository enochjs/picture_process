use std::f32::consts::PI;
use std::io::Cursor;
use std::path::Path;

use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, ExtendedColorType, Rgb};
use imageproc::geometric_transformations::{rotate_about_center, Interpolation};

use crate::models::EditOperation;

pub fn apply_pipeline(
    source_path: &str,
    operations: &[EditOperation],
    output_path: &Path,
) -> Result<(u32, u32, u64), String> {
    if operations.is_empty() {
        return Err("no operations to apply".into());
    }

    let mut image = image::open(source_path).map_err(|e| e.to_string())?;
    let mut jpeg_quality: Option<u8> = None;

    for op in operations {
        image = match op {
            EditOperation::Rotate { angle } => apply_rotate(image, *angle),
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

    let quality = jpeg_quality.unwrap_or(85);
    save_as_jpeg(&image, output_path, quality)?;

    let size = std::fs::metadata(output_path).map_err(|e| e.to_string())?.len();
    Ok((image.width(), image.height(), size))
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
    use super::compute_target_size;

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
}
