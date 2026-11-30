use std::cmp::Ordering;
use std::fs::{self, File};
use std::io::BufReader;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use image::{DynamicImage, GenericImageView, ImageReader, RgbaImage};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};

/// 全部支持的图片扩展名（小写）
pub const SUPPORTED_EXTENSIONS: &[&str] = &[
    "jpg", "jpeg", "png", "webp", "avif", "gif", "bmp", "ico", "tif", "tiff", "tga", "qoi", "hdr",
    "exr", "svg", "psd", "pnm", "ppm", "pgm", "pbm", "ff",
];

/// 可直接零解码流式传递给 WebView2 原生渲染的高效格式
pub const DIRECT_STREAM_EXTENSIONS: &[&str] = &[
    "jpg", "jpeg", "png", "webp", "avif", "gif", "bmp", "ico", "svg",
];

/// 目录下单个图片条目（轻量元数据）
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderItem {
    pub path: String,
    pub file_name: String,
    pub extension: String,
    pub index: usize,
}

/// EXIF 元数据与色彩直方图
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageExifInfo {
    pub camera_make: Option<String>,
    pub camera_model: Option<String>,
    pub lens_model: Option<String>,
    pub focal_length: Option<String>,
    pub aperture: Option<String>,
    pub exposure_time: Option<String>,
    pub iso: Option<String>,
    pub date_taken: Option<String>,
    pub software: Option<String>,
    pub color_space: Option<String>,
    pub bit_depth: Option<String>,
    pub dpi: Option<String>,
    pub luma_histogram: Vec<u8>,
    pub r_histogram: Vec<u8>,
    pub g_histogram: Vec<u8>,
    pub b_histogram: Vec<u8>,
}

/// 快速文件头探针结果
#[derive(Debug, Clone)]
pub struct ProbeMeta {
    pub width: u32,
    pub height: u32,
    pub file_size: u64,
    pub modified_ms: u64,
    pub extension: String,
    pub format_label: String,
    pub is_animated: bool,
    pub is_vector: bool,
    pub has_alpha: bool,
}

/// 判断路径是否属于支持的图片格式
pub fn is_supported_image(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| SUPPORTED_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

/// 判断是否可以直接零解码流式传给 WebView2
pub fn is_direct_stream_ext(ext: &str) -> bool {
    DIRECT_STREAM_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str())
}

/// 获取浏览器对应的标准 MIME 类型
pub fn mime_for_ext(ext: &str) -> &'static str {
    match ext.to_ascii_lowercase().as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "svg" => "image/svg+xml",
        _ => "image/png",
    }
}

/// 获取人类友好的格式展示名称
pub fn format_label_for_ext(ext: &str) -> String {
    match ext.to_ascii_lowercase().as_str() {
        "jpg" | "jpeg" => "JPEG".into(),
        "tif" | "tiff" => "TIFF".into(),
        other => other.to_ascii_uppercase(),
    }
}

/// 自然排序比较器（如 img2.jpg < img10.jpg，忽略大小写）
pub fn natural_cmp(a: &str, b: &str) -> Ordering {
    let mut ai = a.chars().peekable();
    let mut bi = b.chars().peekable();

    loop {
        match (ai.peek(), bi.peek()) {
            (None, None) => return Ordering::Equal,
            (None, Some(_)) => return Ordering::Less,
            (Some(_), None) => return Ordering::Greater,
            (Some(&ac), Some(&bc)) if ac.is_ascii_digit() && bc.is_ascii_digit() => {
                let mut an = String::new();
                while let Some(&c) = ai.peek() {
                    if c.is_ascii_digit() {
                        an.push(c);
                        ai.next();
                    } else {
                        break;
                    }
                }
                let mut bn = String::new();
                while let Some(&c) = bi.peek() {
                    if c.is_ascii_digit() {
                        bn.push(c);
                        bi.next();
                    } else {
                        break;
                    }
                }
                // 先按数值大小比较，数值相等再比前导零长度
                let a_trim = an.trim_start_matches('0');
                let b_trim = bn.trim_start_matches('0');
                let ord = a_trim
                    .len()
                    .cmp(&b_trim.len())
                    .then_with(|| a_trim.cmp(b_trim))
                    .then_with(|| an.len().cmp(&bn.len()));
                if ord != Ordering::Equal {
                    return ord;
                }
            }
            (Some(_), Some(_)) => {
                let ac = ai.next().unwrap().to_ascii_lowercase();
                let bc = bi.next().unwrap().to_ascii_lowercase();
                let ord = ac.cmp(&bc);
                if ord != Ordering::Equal {
                    return ord;
                }
            }
        }
    }
}

/// 扫描目标目录内的所有支持图片，并按文件名自然排序
pub fn scan_directory_images(dir: &Path) -> Result<Vec<FolderItem>, String> {
    let entries = fs::read_dir(dir).map_err(|e| format!("读取目录失败: {e}"))?;
    let mut paths: Vec<PathBuf> = Vec::new();
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_file() && is_supported_image(&p) {
            paths.push(p);
        }
    }

    paths.sort_by(|a, b| {
        let an = a.file_name().and_then(|s| s.to_str()).unwrap_or("");
        let bn = b.file_name().and_then(|s| s.to_str()).unwrap_or("");
        natural_cmp(an, bn)
    });

    Ok(paths
        .into_iter()
        .enumerate()
        .map(|(index, p)| {
            let file_name = p
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("unknown")
                .to_string();
            let extension = p
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            FolderItem {
                path: p.to_string_lossy().to_string(),
                file_name,
                extension,
                index,
            }
        })
        .collect())
}

/// 读取图片 EXIF Orientation 标记（1..8）
pub fn read_exif_orientation(path: &Path) -> u32 {
    let Ok(file) = File::open(path) else {
        return 1;
    };
    let mut reader = BufReader::new(file);
    let Ok(exif_data) = exif::Reader::new().read_from_container(&mut reader) else {
        return 1;
    };
    exif_data
        .get_field(exif::Tag::Orientation, exif::In::PRIMARY)
        .and_then(|f| f.value.get_uint(0))
        .unwrap_or(1)
}

/// 根据 EXIF Orientation 自动校正像素方向
pub fn apply_exif_orientation(img: DynamicImage, orientation: u32) -> DynamicImage {
    match orientation {
        2 => img.fliph(),
        3 => img.rotate180(),
        4 => img.flipv(),
        5 => img.rotate90().fliph(),
        6 => img.rotate90(),
        7 => img.rotate270().fliph(),
        8 => img.rotate270(),
        _ => img,
    }
}

/// 快速探测图片尺寸与基础属性（仅解析文件头，极低内存与毫秒级耗时）
pub fn probe_image_meta(path: &Path) -> Result<ProbeMeta, String> {
    let meta = fs::metadata(path).map_err(|e| format!("无法读取文件属性: {e}"))?;
    let file_size = meta.len();
    let modified_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    let extension = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let format_label = format_label_for_ext(&extension);

    let is_vector = extension == "svg";
    let has_alpha = matches!(
        extension.as_str(),
        "png" | "webp" | "avif" | "gif" | "ico" | "svg" | "tif" | "tiff" | "tga" | "psd" | "qoi" | "exr"
    );

    let mut is_animated = false;
    let (mut width, mut height) = if extension == "svg" {
        let bytes = fs::read(path).map_err(|e| format!("读取 SVG 失败: {e}"))?;
        let opt = resvg::usvg::Options::default();
        let tree =
            resvg::usvg::Tree::from_data(&bytes, &opt).map_err(|e| format!("解析 SVG 失败: {e}"))?;
        let sz = tree.size().to_int_size();
        (sz.width().max(1), sz.height().max(1))
    } else if extension == "psd" {
        // 直接解析 PSD 26 字节文件头读取宽高（偏移 14=Height, 18=Width，大端 u32）
        let mut head = [0u8; 26];
        let mut f = File::open(path).map_err(|e| format!("打开 PSD 失败: {e}"))?;
        use std::io::Read;
        f.read_exact(&mut head)
            .map_err(|e| format!("PSD 文件头不完整: {e}"))?;
        if &head[0..4] != b"8BPS" {
            return Err("无效的 PSD 文件头".into());
        }
        let h = u32::from_be_bytes([head[14], head[15], head[16], head[17]]);
        let w = u32::from_be_bytes([head[18], head[19], head[20], head[21]]);
        (w.max(1), h.max(1))
    } else if extension == "avif" {
        // 对 AVIF 尝试从 ISOBMFF ispe box 中极速读取宽高，避免整帧解码
        let bytes = fs::read(path).map_err(|e| format!("读取 AVIF 失败: {e}"))?;
        parse_avif_dimensions(&bytes).unwrap_or((1920, 1080))
    } else {
        if extension == "gif" {
            is_animated = true;
        } else if extension == "webp" {
            // 读取前 64 字节探测是否含 ANIM chunk
            if let Ok(mut f) = File::open(path) {
                use std::io::Read;
                let mut buf = [0u8; 64];
                if let Ok(n) = f.read(&mut buf) {
                    is_animated = buf[..n].windows(4).any(|w| w == b"ANIM");
                }
            }
        }

        let reader = ImageReader::open(path)
            .map_err(|e| format!("打开图片失败: {e}"))?
            .with_guessed_format()
            .map_err(|e| format!("识别图像格式失败: {e}"))?;

        match reader.into_dimensions() {
            Ok(dims) => dims,
            Err(_) => {
                let decoded = decode_image(path)?;
                decoded.dimensions()
            }
        }
    };

    // 针对带 EXIF 旋转标记（5/6/7/8）的相机照片交换探针宽高，与前端渲染保持一致
    if matches!(extension.as_str(), "jpg" | "jpeg" | "tif" | "tiff" | "webp") {
        let orient = read_exif_orientation(path);
        if matches!(orient, 5 | 6 | 7 | 8) {
            std::mem::swap(&mut width, &mut height);
        }
    }

    Ok(ProbeMeta {
        width: width.max(1),
        height: height.max(1),
        file_size,
        modified_ms,
        extension,
        format_label,
        is_animated,
        is_vector,
        has_alpha,
    })
}

/// 从 AVIF / HEIF 容器的 `ispe` box 中轻量解析图像宽高
fn parse_avif_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    let pos = bytes.windows(4).position(|w| w == b"ispe")?;
    // ispe box 结构: [4B type="ispe"][1B version][3B flags][4B width][4B height]
    if pos + 16 > bytes.len() {
        return None;
    }
    let w = u32::from_be_bytes([
        bytes[pos + 8],
        bytes[pos + 9],
        bytes[pos + 10],
        bytes[pos + 11],
    ]);
    let h = u32::from_be_bytes([
        bytes[pos + 12],
        bytes[pos + 13],
        bytes[pos + 14],
        bytes[pos + 15],
    ]);
    if w > 0 && h > 0 && w <= 65536 && h <= 65536 {
        Some((w, h))
    } else {
        None
    }
}

/// 完整解码图像为 DynamicImage（支持全部普通格式、SVG 矢量光栅化、PSD 合成图与 EXIF 自动回正）
pub fn decode_image(path: &Path) -> Result<DynamicImage, String> {
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    if ext == "svg" {
        return decode_svg(path, 2048);
    }

    if ext == "psd" {
        let bytes = fs::read(path).map_err(|e| format!("读取 PSD 失败: {e}"))?;
        let psd_doc = psd::Psd::from_bytes(&bytes).map_err(|e| format!("解析 PSD 失败: {e}"))?;
        let w = psd_doc.width();
        let h = psd_doc.height();
        let rgba = psd_doc.rgba();
        let img = RgbaImage::from_raw(w, h, rgba).ok_or("PSD 像素缓冲区尺寸不匹配")?;
        return Ok(DynamicImage::ImageRgba8(img));
    }

    let reader = ImageReader::open(path)
        .map_err(|e| format!("打开图片失败: {e}"))?
        .with_guessed_format()
        .map_err(|e| format!("无法识别图片格式: {e}"))?;

    let mut img = reader
        .decode()
        .map_err(|e| format!("解码图片失败 ({ext}): {e}"))?;

    if matches!(ext.as_str(), "jpg" | "jpeg" | "tif" | "tiff" | "webp") {
        let orient = read_exif_orientation(path);
        if orient != 1 {
            img = apply_exif_orientation(img, orient);
        }
    }

    Ok(img)
}

/// 使用 resvg 将 SVG 矢量图精准光栅化为 RGBA 位图
pub fn decode_svg(path: &Path, max_edge: u32) -> Result<DynamicImage, String> {
    let bytes = fs::read(path).map_err(|e| format!("读取 SVG 失败: {e}"))?;
    let opt = resvg::usvg::Options::default();
    let tree =
        resvg::usvg::Tree::from_data(&bytes, &opt).map_err(|e| format!("解析 SVG 失败: {e}"))?;
    let orig = tree.size();
    let scale = if orig.width() > 0.0 && orig.height() > 0.0 {
        let target = max_edge as f32;
        let max_dim = orig.width().max(orig.height());
        if max_dim < 512.0 {
            (1024.0 / max_dim).min(4.0)
        } else {
            (target / max_dim).min(1.0)
        }
    } else {
        1.0
    };

    let out_w = ((orig.width() * scale).round() as u32).max(1);
    let out_h = ((orig.height() * scale).round() as u32).max(1);
    let mut pixmap = resvg::tiny_skia::Pixmap::new(out_w, out_h).ok_or("创建 SVG 画布失败")?;
    let transform = resvg::tiny_skia::Transform::from_scale(scale, scale);
    resvg::render(&tree, transform, &mut pixmap.as_mut());

    // tiny-skia 输出为预乘 RGBA，转为标准非预乘 RGBA8
    let mut rgba = Vec::with_capacity((out_w * out_h * 4) as usize);
    for px in pixmap.pixels() {
        let a = px.alpha();
        if a == 0 {
            rgba.extend_from_slice(&[0, 0, 0, 0]);
        } else if a == 255 {
            rgba.extend_from_slice(&[px.red(), px.green(), px.blue(), 255]);
        } else {
            let af = a as f32 / 255.0;
            rgba.push(((px.red() as f32 / af).min(255.0)) as u8);
            rgba.push(((px.green() as f32 / af).min(255.0)) as u8);
            rgba.push(((px.blue() as f32 / af).min(255.0)) as u8);
            rgba.push(a);
        }
    }

    let img = RgbaImage::from_raw(out_w, out_h, rgba).ok_or("SVG 光栅化缓冲区尺寸错误")?;
    Ok(DynamicImage::ImageRgba8(img))
}

/// 解析 EXIF 拍摄参数并并行统计 64 档 RGB / 亮度直方图
pub fn extract_exif_and_histogram(path: &Path, img_opt: Option<&DynamicImage>) -> ImageExifInfo {
    let mut info = ImageExifInfo::default();

    // 1. 解析 EXIF 元数据
    if let Ok(file) = File::open(path) {
        let mut reader = BufReader::new(file);
        if let Ok(exif_data) = exif::Reader::new().read_from_container(&mut reader) {
            let get_str = |tag: exif::Tag| -> Option<String> {
                exif_data
                    .get_field(tag, exif::In::PRIMARY)
                    .map(|f| f.display_value().with_unit(&exif_data).to_string())
                    .map(|s| s.trim().trim_matches('"').to_string())
                    .filter(|s| !s.is_empty())
            };

            info.camera_make = get_str(exif::Tag::Make);
            info.camera_model = get_str(exif::Tag::Model);
            info.lens_model = get_str(exif::Tag::LensModel);
            info.focal_length = get_str(exif::Tag::FocalLength);
            info.aperture = get_str(exif::Tag::FNumber);
            info.exposure_time = get_str(exif::Tag::ExposureTime);
            info.iso = get_str(exif::Tag::PhotographicSensitivity);
            info.date_taken = get_str(exif::Tag::DateTimeOriginal)
                .or_else(|| get_str(exif::Tag::DateTime));
            info.software = get_str(exif::Tag::Software);
            info.color_space = get_str(exif::Tag::ColorSpace);
        }
    }

    // 2. 计算 64 档直方图（优先使用已加载图像，否则按需解码）
    let owned_img;
    let target_img = match img_opt {
        Some(i) => Some(i),
        None => {
            owned_img = decode_image(path).ok();
            owned_img.as_ref()
        }
    };

    if let Some(img) = target_img {
        if info.color_space.is_none() {
            info.color_space = Some(format!("{:?}", img.color()));
        }
        let rgb = img.to_rgb8();
        let raw = rgb.as_raw();
        let pixel_count = raw.len() / 3;
        // 对超大图像自适应降采样计算直方图，确保耗时 < 5ms
        let stride = (pixel_count / 400_000).max(1);

        let (r_bins, g_bins, b_bins, l_bins) = (0..pixel_count)
            .into_par_iter()
            .step_by(stride)
            .fold(
                || ([0u64; 64], [0u64; 64], [0u64; 64], [0u64; 64]),
                |(mut rb, mut gb, mut bb, mut lb), idx| {
                    let base = idx * 3;
                    let r = raw[base];
                    let g = raw[base + 1];
                    let b = raw[base + 2];
                    let l = ((77u32 * r as u32 + 150u32 * g as u32 + 29u32 * b as u32) >> 8) as u8;
                    rb[(r >> 2) as usize] += 1;
                    gb[(g >> 2) as usize] += 1;
                    bb[(b >> 2) as usize] += 1;
                    lb[(l >> 2) as usize] += 1;
                    (rb, gb, bb, lb)
                },
            )
            .reduce(
                || ([0u64; 64], [0u64; 64], [0u64; 64], [0u64; 64]),
                |(mut r1, mut g1, mut b1, mut l1), (r2, g2, b2, l2)| {
                    for i in 0..64 {
                        r1[i] += r2[i];
                        g1[i] += g2[i];
                        b1[i] += b2[i];
                        l1[i] += l2[i];
                    }
                    (r1, g1, b1, l1)
                },
            );

        let normalize = |bins: [u64; 64]| -> Vec<u8> {
            let max_v = bins.iter().copied().max().unwrap_or(1).max(1);
            bins.iter()
                .map(|&v| (((v as f64 / max_v as f64) * 100.0).round() as u8).min(100))
                .collect()
        };

        info.r_histogram = normalize(r_bins);
        info.g_histogram = normalize(g_bins);
        info.b_histogram = normalize(b_bins);
        info.luma_histogram = normalize(l_bins);
    }

    info
}
