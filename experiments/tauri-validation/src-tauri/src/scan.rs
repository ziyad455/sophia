//! Classical row-projection experiment, not a production detector.
use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Band {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}
pub fn detect(
    gray: &[u8],
    width: u32,
    height: u32,
    generation: &AtomicU64,
    job: u64,
) -> Result<Vec<Band>, String> {
    if width == 0
        || height == 0
        || width > 4096
        || height > 8192
        || gray.len() != width as usize * height as usize
    {
        return Err("invalid or oversized raster".into());
    }
    let mut bands = Vec::new();
    let mut start = None;
    let mut last = 0;
    let mut left = width;
    let mut right = 0;
    for y in 0..height {
        if generation.load(Ordering::Relaxed) != job {
            return Err("cancelled".into());
        }
        let row = &gray[(y * width) as usize..((y + 1) * width) as usize];
        let ink: Vec<usize> = row
            .iter()
            .enumerate()
            .filter_map(|(x, v)| if *v < 150 { Some(x) } else { None })
            .collect();
        if ink.len() >= ((width / 100).max(2) as usize) {
            if start.is_none() {
                start = Some(y);
            }
            last = y;
            if let (Some(a), Some(b)) = (ink.first(), ink.last()) {
                left = left.min(*a as u32);
                right = right.max(*b as u32);
            }
        } else if let Some(s) = start {
            if y - last > 2 {
                if last > s {
                    bands.push(Band {
                        x: left,
                        y: s,
                        width: right - left + 1,
                        height: last - s + 1,
                    });
                }
                start = None;
                left = width;
                right = 0;
            }
        }
    }
    if let Some(s) = start {
        if last > s {
            bands.push(Band {
                x: left,
                y: s,
                width: right - left + 1,
                height: last - s + 1,
            });
        }
    }
    Ok(bands)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn detects_two_line_bands_without_ocr() {
        let mut image = vec![255; 200 * 100];
        for y in (10..20).chain(40..50) {
            for x in 20..180 {
                image[y * 200 + x] = 0;
            }
        }
        let g = AtomicU64::new(1);
        let b = detect(&image, 200, 100, &g, 1).unwrap();
        assert_eq!(b.len(), 2);
        assert_eq!(b[0].x, 20);
        assert_eq!(b[1].y, 40);
    }
    #[test]
    fn cancellation_is_explicit() {
        assert_eq!(
            detect(&[255; 100], 10, 10, &AtomicU64::new(2), 1).unwrap_err(),
            "cancelled"
        );
    }
    #[test]
    fn rejects_unbounded_input() {
        assert!(detect(&[], 50000, 50000, &AtomicU64::new(1), 1).is_err());
    }
}
