use std::path::Path;

use image::ImageFormat;

use crate::models::ImageFile;
use crate::services::open_oriented;

const THUMBNAIL_SIZE: u32 = 150;
pub const PREVIEW_MAX_DIMENSION: u32 = 1920;

pub fn import_image_file(path: &str, thumbnail_output: &Path) -> Result<ImageFile, String> {
    let file_path = Path::new(path);
    if !file_path.exists() {
        return Err(format!("file not found: {path}"));
    }

    let metadata = std::fs::metadata(path).map_err(|e| e.to_string())?;
    let format = detect_format(path)?;
    let image = open_oriented(path)?;
    let width = image.width();
    let height = image.height();

    if !thumbnail_output.exists() {
        let thumbnail = image.thumbnail(THUMBNAIL_SIZE, THUMBNAIL_SIZE);
        thumbnail
            .save_with_format(thumbnail_output, ImageFormat::Jpeg)
            .map_err(|e| e.to_string())?;
    }

    Ok(ImageFile {
        id: uuid::Uuid::new_v4().to_string(),
        path: path.to_string(),
        name: file_path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("unknown")
            .to_string(),
        size: metadata.len(),
        width,
        height,
        format,
        thumbnail_path: Some(thumbnail_output.to_string_lossy().to_string()),
    })
}

pub fn detect_format(path: &str) -> Result<String, String> {
    Path::new(path)
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| match ext.to_ascii_lowercase().as_str() {
            "jpg" | "jpeg" => "jpeg".to_string(),
            "png" => "png".to_string(),
            "webp" => "webp".to_string(),
            "gif" => "gif".to_string(),
            "tif" | "tiff" => "tiff".to_string(),
            "avif" => "avif".to_string(),
            "bmp" => "bmp".to_string(),
            other => other.to_string(),
        })
        .ok_or_else(|| format!("unsupported file extension: {path}"))
}

pub fn create_thumbnail(source_path: &str, output_path: &Path) -> Result<(), String> {
    let image = open_oriented(source_path)?;
    let thumbnail = image.thumbnail(THUMBNAIL_SIZE, THUMBNAIL_SIZE);
    thumbnail
        .save_with_format(output_path, ImageFormat::Jpeg)
        .map_err(|e| e.to_string())
}

/// Returns (display_width, display_height, source_width, source_height, file_size).
pub fn create_preview(
    source_path: &str,
    output_path: &Path,
) -> Result<(u32, u32, u32, u32, u64), String> {
    let source_image = open_oriented(source_path)?;
    let source_width = source_image.width();
    let source_height = source_image.height();

    if output_path.exists() {
        let (width, height) = image::image_dimensions(output_path).map_err(|e| e.to_string())?;
        let size = std::fs::metadata(output_path).map_err(|e| e.to_string())?.len();
        return Ok((width, height, source_width, source_height, size));
    }

    let (target_width, target_height) =
        fit_max_dimension(source_width, source_height, PREVIEW_MAX_DIMENSION);

    let preview = if source_width == target_width && source_height == target_height {
        source_image
    } else {
        source_image.resize_exact(
            target_width,
            target_height,
            image::imageops::FilterType::Triangle,
        )
    };

    preview
        .save_with_format(output_path, ImageFormat::Jpeg)
        .map_err(|e| e.to_string())?;

    Ok((
        target_width,
        target_height,
        source_width,
        source_height,
        std::fs::metadata(output_path)
            .map_err(|e| e.to_string())?
            .len(),
    ))
}

fn fit_max_dimension(width: u32, height: u32, max: u32) -> (u32, u32) {
    if width <= max && height <= max {
        return (width, height);
    }

    let ratio = max as f32 / width.max(height) as f32;
    (
        (width as f32 * ratio).round().max(1.0) as u32,
        (height as f32 * ratio).round().max(1.0) as u32,
    )
}
