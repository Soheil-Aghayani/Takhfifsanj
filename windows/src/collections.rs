use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

static WRITE: Mutex<()> = Mutex::new(());

fn file() -> std::io::Result<PathBuf> {
    let root = std::env::var_os("LOCALAPPDATA").ok_or(std::io::ErrorKind::NotFound)?;
    Ok(PathBuf::from(root)
        .join("Takhfifsanj")
        .join("collections.json"))
}
pub fn read() -> std::io::Result<Vec<Value>> {
    match fs::read(file()?) {
        Ok(data) => serde_json::from_slice(&data).map_err(std::io::Error::other),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(error) => Err(error),
    }
}
pub fn save(item: Value) -> std::io::Result<()> {
    let _guard = WRITE.lock().unwrap();
    let mut items = read()?;
    items.retain(|row| {
        row["group"] != item["group"]
            || row["title"] != item["title"]
            || row["variantId"] != item["variantId"]
    });
    items.insert(0, item);
    write(&items)
}
pub fn delete(item: &Value) -> std::io::Result<()> {
    let _guard = WRITE.lock().unwrap();
    let mut items = read()?;
    items.retain(|row| row != item);
    write(&items)
}
fn write(items: &[Value]) -> std::io::Result<()> {
    let file = file()?;
    fs::create_dir_all(file.parent().unwrap())?;
    let temp = file.with_extension("tmp");
    fs::write(
        &temp,
        serde_json::to_vec(items).map_err(std::io::Error::other)?,
    )?;
    fs::rename(temp, file)
}
pub fn signature(bytes: &[u8]) -> Option<Vec<u8>> {
    if bytes.len() > 8_000_000 {
        return None;
    }
    let mut reader = image::ImageReader::new(std::io::Cursor::new(bytes))
        .with_guessed_format()
        .ok()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(4096);
    limits.max_image_height = Some(4096);
    limits.max_alloc = Some(80_000_000);
    reader.limits(limits);
    Some(
        reader
            .decode()
            .ok()?
            .resize_exact(16, 16, image::imageops::FilterType::Triangle)
            .into_rgb8()
            .into_raw(),
    )
}
pub fn from_file(path: &Path) -> Option<Vec<u8>> {
    if fs::metadata(path).ok()?.len() > 8_000_000 {
        return None;
    }
    signature(&fs::read(path).ok()?)
}
pub fn distance(row: &Value, query: &[u8]) -> Option<u32> {
    let signature = row["signature"].as_array()?;
    if signature.len() != query.len() {
        return None;
    }
    signature.iter().zip(query).try_fold(0, |sum, (a, b)| {
        let a = u8::try_from(a.as_u64()?).ok()?;
        Some(sum + a.abs_diff(*b) as u32)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn same_image_ranks_before_different_image() {
        let first = signature(include_bytes!("../../extension/icons/icon128.png")).unwrap();
        let other = serde_json::json!({"signature": first.iter().map(|n| 255-u32::from(*n)).collect::<Vec<_>>()});
        assert_eq!(
            distance(&serde_json::json!({"signature": first}), &first),
            Some(0)
        );
        assert!(distance(&other, &first).unwrap() > 0);
        assert!(signature(b"invalid image").is_none());
    }
}
