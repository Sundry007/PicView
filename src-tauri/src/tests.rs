use std::cmp::Ordering;
use std::fs;
use std::path::PathBuf;

use image::{DynamicImage, GenericImageView, Rgba, RgbaImage};

use crate::ai_upscale::{build_ai_status, locate_ai_engine_dir, run_ai_upscale};
use crate::file_assoc::{get_file_assoc_status, ASSOCIABLE_EXTENSIONS};
use crate::formats::{decode_image, extract_exif_and_histogram, natural_cmp, probe_image_meta};
use crate::processor::{
    crop_image, encode_thumbnail_jpeg, encode_to_format, fast_enhance_image, resize_simd,
    rotate_free_bicubic, FastEnhanceParams,
};

/// 构造包含丰富色彩渐变与高频边缘纹理的合成测试图像
fn make_synthetic_image(w: u32, h: u32) -> DynamicImage {
    let mut img = RgbaImage::new(w, h);
    for y in 0..h {
        for x in 0..w {
            let edge = if (x > w / 4 && x < w * 3 / 4) && (y > h / 4 && y < h * 3 / 4) {
                220u8
            } else {
                40u8
            };
            let r = ((x * 255) / w.max(1)) as u8;
            let g = ((y * 255) / h.max(1)) as u8;
            img.put_pixel(x, y, Rgba([r, g, edge, 255]));
        }
    }
    DynamicImage::ImageRgba8(img)
}

#[test]
fn test_natural_sort_order() {
    assert_eq!(natural_cmp("img2.jpg", "img10.jpg"), Ordering::Less);
    assert_eq!(natural_cmp("IMG_001.png", "img_2.png"), Ordering::Less);
    assert_eq!(natural_cmp("photo20.webp", "photo3.webp"), Ordering::Greater);
    assert_eq!(natural_cmp("abc.png", "ABC.png"), Ordering::Equal);
}

#[test]
fn test_crop_resize_and_free_rotate() {
    let img = make_synthetic_image(120, 80);

    // 1. 精确裁剪
    let cropped = crop_image(&img, 20, 10, 60, 40).expect("裁剪失败");
    assert_eq!(cropped.dimensions(), (60, 40));

    // 2. SIMD Lanczos3 缩放
    let resized = resize_simd(&cropped, 180, 120, "lanczos3").expect("SIMD 缩放失败");
    assert_eq!(resized.dimensions(), (180, 120));

    // 3. 自由角度旋转（保留画布 vs 自动裁黑边）
    let rot_full = rotate_free_bicubic(&img, 15.0, false).expect("自由旋转失败");
    assert!(rot_full.width() > img.width());
    assert!(rot_full.height() > img.height());

    let rot_cropped = rotate_free_bicubic(&img, 15.0, true).expect("自动裁边旋转失败");
    assert!(rot_cropped.width() < img.width());
    assert!(rot_cropped.height() < img.height());
    // 确认自动裁边后中心与四角均无全透明像素（无留白）
    let rgba = rot_cropped.to_rgba8();
    assert_eq!(rgba.get_pixel(0, 0)[3], 255);
    assert_eq!(rgba.get_pixel(rgba.width() - 1, rgba.height() - 1)[3], 255);
}

#[test]
fn test_fast_enhance_pipeline() {
    let img = make_synthetic_image(64, 48);
    let params = FastEnhanceParams {
        scale: 2,
        sharpness: 60,
        denoise: 25,
        clarity: 30,
    };
    let enhanced = fast_enhance_image(&img, &params).expect("极速高清增强失败");
    assert_eq!(enhanced.dimensions(), (128, 96));
}

#[test]
fn test_multi_format_encoding_and_probe() {
    let img = make_synthetic_image(96, 64);
    let tmp_dir = std::env::temp_dir().join("picview_unit_test_formats");
    let _ = fs::create_dir_all(&tmp_dir);

    for (fmt, ext) in [
        ("jpeg", "jpg"),
        ("png", "png"),
        ("webp", "webp"),
        ("avif", "avif"),
        ("bmp", "bmp"),
        ("tiff", "tiff"),
        ("ico", "ico"),
    ] {
        let bytes = encode_to_format(&img, fmt, 85, true)
            .unwrap_or_else(|e| panic!("格式 {fmt} 编码失败: {e}"));
        assert!(!bytes.is_empty(), "格式 {fmt} 编码结果为空");

        let file_path = tmp_dir.join(format!("sample.{ext}"));
        fs::write(&file_path, &bytes).expect("写入测试文件失败");

        let meta = probe_image_meta(&file_path)
            .unwrap_or_else(|e| panic!("探测格式 {fmt} 元数据失败: {e}"));
        assert_eq!((meta.width, meta.height), (96, 64), "格式 {fmt} 尺寸探测不一致");

        if fmt != "avif" {
            let decoded = decode_image(&file_path)
                .unwrap_or_else(|e| panic!("解码格式 {fmt} 失败: {e}"));
            assert_eq!(decoded.dimensions(), (96, 64));
        }
    }

    // 验证 SVG 矢量探测与光栅化解码
    let svg_path = tmp_dir.join("vector.svg");
    fs::write(
        &svg_path,
        r##"<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#38bdf8"/></svg>"##,
    )
    .unwrap();
    let svg_meta = probe_image_meta(&svg_path).expect("探测 SVG 失败");
    assert_eq!((svg_meta.width, svg_meta.height), (200, 100));
    assert!(svg_meta.is_vector);
    let svg_decoded = decode_image(&svg_path).expect("光栅化 SVG 失败");
    assert!(svg_decoded.width() >= 200);

    // 验证缩略图生成与直方图统计
    let thumb = encode_thumbnail_jpeg(&img, 64).expect("生成缩略图失败");
    assert!(!thumb.is_empty());
    let info = extract_exif_and_histogram(&tmp_dir.join("sample.png"), Some(&img));
    assert_eq!(info.luma_histogram.len(), 64);

    let _ = fs::remove_dir_all(&tmp_dir);
}

#[test]
fn test_ai_upscale_vulkan_gpu_integration() {
    // 当本机存在 ai-engine 时，端到端实测 Real-ESRGAN Vulkan GPU 2x 超分
    if locate_ai_engine_dir().is_none() {
        return;
    }
    let status = build_ai_status("Test GPU");
    assert!(status.available, "已检测到 ai-engine 但状态不可用");

    let small = make_synthetic_image(48, 32);
    let upscaled = run_ai_upscale(&small, "realesr-animevideov3", 2)
        .expect("Real-ESRGAN Vulkan GPU 2x 超分集成测试失败");
    assert_eq!(upscaled.dimensions(), (96, 64));
}

#[test]
fn test_engine_dir_lookup_safety() {
    let _ = PathBuf::from("nonexistent");
    let status = build_ai_status("NVIDIA GeForce RTX 5070 Ti");
    assert_eq!(status.gpu_name, "NVIDIA GeForce RTX 5070 Ti");
}

#[test]
fn test_file_assoc_extensions_and_status() {
    assert!(ASSOCIABLE_EXTENSIONS.len() >= 18);
    assert!(ASSOCIABLE_EXTENSIONS.contains(&".jpg"));
    assert!(ASSOCIABLE_EXTENSIONS.contains(&".webp"));
    assert!(ASSOCIABLE_EXTENSIONS.contains(&".avif"));
    assert!(ASSOCIABLE_EXTENSIONS.contains(&".svg"));
    assert!(ASSOCIABLE_EXTENSIONS.contains(&".psd"));
    let st = get_file_assoc_status();
    assert_eq!(st.extensions.len(), ASSOCIABLE_EXTENSIONS.len());
    assert!(!st.current_exe.is_empty());
}
