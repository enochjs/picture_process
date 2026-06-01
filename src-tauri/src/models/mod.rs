use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageFile {
    pub id: String,
    pub path: String,
    pub name: String,
    pub size: u64,
    pub width: u32,
    pub height: u32,
    pub format: String,
    pub thumbnail_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum EditOperation {
    Crop {
        left: u32,
        top: u32,
        width: u32,
        height: u32,
    },
    Rotate {
        angle: i32,
    },
    Flip {
        horizontal: bool,
        vertical: bool,
    },
    Resize {
        width: Option<u32>,
        height: Option<u32>,
        fit: String,
    },
    Compress {
        quality: u8,
        width: Option<u32>,
        height: Option<u32>,
    },
    Convert {
        format: String,
    },
    Watermark {
        mode: String,
    },
    Exif {
        mode: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportOptions {
    pub output_dir: String,
    pub naming: String,
    pub custom_suffix: Option<String>,
    pub overwrite: bool,
    pub apply_to_all: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub input_path: String,
    pub output_path: String,
    pub success: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewResult {
    pub preview_path: String,
    /// Intrinsic width of the preview file shown in the UI (may be scaled down).
    pub width: u32,
    /// Intrinsic height of the preview file shown in the UI (may be scaled down).
    pub height: u32,
    /// Full-resolution width used for crop/export coordinates.
    pub source_width: u32,
    /// Full-resolution height used for crop/export coordinates.
    pub source_height: u32,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportItem {
    pub path: String,
    pub operations: Vec<EditOperation>,
    pub output_name: String,
}
