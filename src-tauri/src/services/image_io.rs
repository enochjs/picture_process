use std::path::Path;

use image::ImageFormat;

use crate::models::ImageFile;

const THUMBNAIL_SIZE: u32 = 150;
pub const PREVIEW_MAX_DIMENSION: u32 = 1920;

pub fn read_image_file(path: &str) -> Result<ImageFile, String> {
    let file_path = Path::new(path);
    if !file_path.exists() {
        return Err(format!("file not found: {path}"));
    }

    let metadata = std::fs::metadata(path).map_err(|e| e.to_string())?;
    let (width, height) = image::image_dimensions(path).map_err(|e| e.to_string())?;
    let format = detect_format(path)?;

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
        thumbnail_path: None,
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
    let image = image::open(source_path).map_err(|e| e.to_string())?;
    let thumbnail = image.thumbnail(THUMBNAIL_SIZE, THUMBNAIL_SIZE);
    thumbnail
        .save_with_format(output_path, ImageFormat::Jpeg)
        .map_err(|e| e.to_string())
}

pub fn create_preview(source_path: &str, output_path: &Path) -> Result<(u32, u32, u64), String> {
    if output_path.exists() {
        let (width, height) = image::image_dimensions(output_path).map_err(|e| e.to_string())?;
        let size = std::fs::metadata(output_path).map_err(|e| e.to_string())?.len();
        return Ok((width, height, size));
    }

    let image = image::open(source_path).map_err(|e| e.to_string())?;
    let (target_width, target_height) =
        fit_max_dimension(image.width(), image.height(), PREVIEW_MAX_DIMENSION);

    let preview = if image.width() == target_width && image.height() == target_height {
        image
    } else {
        image.resize_exact(
            target_width,
            target_height,
            image::imageops::FilterType::Triangle,
        )
    };

    preview
        .save_with_format(output_path, ImageFormat::Jpeg)
        .map_err(|e| e.to_string())?;

    Ok((target_width, target_height, std::fs::metadata(output_path).map_err(|e| e.to_string())?.len()))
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
