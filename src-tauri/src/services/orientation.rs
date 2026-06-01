use std::io::BufReader;

use image::DynamicImage;

/// Reads EXIF orientation tag (1–8). Returns 1 if missing or unsupported.
pub fn read_exif_orientation(path: &str) -> u32 {
    let file = match std::fs::File::open(path) {
        Ok(file) => file,
        Err(_) => return 1,
    };

    let mut reader = BufReader::new(file);
    let exif = match exif::Reader::new().read_from_container(&mut reader) {
        Ok(exif) => exif,
        Err(_) => return 1,
    };

    exif.get_field(exif::Tag::Orientation, exif::In::PRIMARY)
        .and_then(|field| field.value.get_uint(0))
        .map(|value| value.clamp(1, 8))
        .unwrap_or(1)
}

/// Applies EXIF orientation so pixel layout matches what users see in viewers.
pub fn apply_exif_orientation(image: DynamicImage, orientation: u32) -> DynamicImage {
    match orientation {
        2 => image.fliph(),
        3 => image.rotate180(),
        4 => image.flipv(),
        5 => image.rotate90().fliph(),
        6 => image.rotate90(),
        7 => image.rotate270().fliph(),
        8 => image.rotate270(),
        _ => image,
    }
}

pub fn open_oriented(path: &str) -> Result<DynamicImage, String> {
    let image = image::open(path).map_err(|e| e.to_string())?;
    let orientation = read_exif_orientation(path);
    Ok(apply_exif_orientation(image, orientation))
}
