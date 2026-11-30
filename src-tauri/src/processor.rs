use std::io::Cursor;

use fast_image_resize::images::Image as FirImage;
use fast_image_resize::{FilterType, PixelType, ResizeAlg, ResizeOptions, Resizer};
use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::{CompressionType, FilterType as PngFilterType, PngEncoder};
use image::{ColorType, DynamicImage, ImageEncoder, ImageFormat, Rgba, RgbaImage};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};

/// 极速原生高清增强参数
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FastEnhanceParams {
    pub scale: u32,
    pub sharpness: u32,
    pub denoise: u32,
    pub clarity: u32,
}

/// 使用 fast_image_resize (SIMD AVX2/SSE4) 执行高性能缩放
pub fn resize_simd(
    img: &DynamicImage,
    target_w: u32,
    target_h: u32,
    algorithm: &str,
) -> Result<DynamicImage, String> {
    let target_w = target_w.max(1);
    let target_h = target_h.max(1);
    let rgba = img.to_rgba8();
    let src_w = rgba.width();
    let src_h = rgba.height();

    if src_w == target_w && src_h == target_h {
        return Ok(DynamicImage::ImageRgba8(rgba));
    }

    let src_img = FirImage::from_vec_u8(src_w, src_h, rgba.into_raw(), PixelType::U8x4)
        .map_err(|e| format!("构造源图像缓冲失败: {e}"))?;
    let mut dst_img = FirImage::new(target_w, target_h, PixelType::U8x4);

    let alg = match algorithm {
        "catmullRom" => ResizeAlg::Convolution(FilterType::CatmullRom),
        "mitchell" => ResizeAlg::Convolution(FilterType::Mitchell),
        "nearest" => ResizeAlg::Nearest,
        _ => ResizeAlg::Convolution(FilterType::Lanczos3),
    };

    let options = ResizeOptions::new()
        .resize_alg(alg)
        .use_alpha(true);

    let mut resizer = Resizer::new();
    resizer
        .resize(&src_img, &mut dst_img, &options)
        .map_err(|e| format!("SIMD 图像缩放失败: {e}"))?;

    let out = RgbaImage::from_raw(target_w, target_h, dst_img.into_vec())
        .ok_or("缩放输出缓冲区维度异常")?;
    Ok(DynamicImage::ImageRgba8(out))
}

/// 生成固定边长 140px 的低内存高质量 JPEG 缩略图字节流
pub fn encode_thumbnail_jpeg(img: &DynamicImage, max_edge: u32) -> Result<Vec<u8>, String> {
    let w = img.width().max(1);
    let h = img.height().max(1);
    let scale = (max_edge as f32 / w.max(h) as f32).min(1.0);
    let tw = ((w as f32 * scale).round() as u32).max(1);
    let th = ((h as f32 * scale).round() as u32).max(1);

    let small = resize_simd(img, tw, th, "catmullRom")?;
    let rgb = flatten_alpha_on_dark(&small.to_rgba8());
    let mut buf = Vec::with_capacity(8192);
    let mut encoder = JpegEncoder::new_with_quality(&mut buf, 82);
    encoder
        .encode(&rgb, tw, th, ColorType::Rgb8.into())
        .map_err(|e| format!("编码缩略图失败: {e}"))?;
    Ok(buf)
}

/// 快速编码主画布流（使用极速压缩 PNG 以保持无损编辑质量与毫秒级编码）
pub fn encode_fast_preview_png(img: &DynamicImage) -> Result<Vec<u8>, String> {
    let rgba = img.to_rgba8();
    let mut buf = Vec::with_capacity((rgba.width() * rgba.height()) as usize);
    let encoder = PngEncoder::new_with_quality(
        &mut buf,
        CompressionType::Fast,
        PngFilterType::Sub,
    );
    encoder
        .write_image(rgba.as_raw(), rgba.width(), rgba.height(), ColorType::Rgba8.into())
        .map_err(|e| format!("编码预览流失败: {e}"))?;
    Ok(buf)
}

/// 精确裁剪图像（安全钳位边界）
pub fn crop_image(
    img: &DynamicImage,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
) -> Result<DynamicImage, String> {
    let img_w = img.width();
    let img_h = img.height();
    if img_w == 0 || img_h == 0 {
        return Err("图像尺寸无效".into());
    }
    let cx = x.min(img_w.saturating_sub(1));
    let cy = y.min(img_h.saturating_sub(1));
    let cw = width.clamp(1, img_w - cx);
    let ch = height.clamp(1, img_h - cy);
    Ok(img.crop_imm(cx, cy, cw, ch))
}

/// Catmull-Rom 双三次插值核函数
#[inline]
fn cubic_weight(t: f32) -> f32 {
    let x = t.abs();
    if x <= 1.0 {
        1.5 * x * x * x - 2.5 * x * x + 1.0
    } else if x < 2.0 {
        -0.5 * x * x * x + 2.5 * x * x - 4.0 * x + 2.0
    } else {
        0.0
    }
}

/// 自由角度高精度双三次旋转（rayon 多核并行 + 可选自动裁切最大内接矩形消除黑边）
pub fn rotate_free_bicubic(
    img: &DynamicImage,
    angle_deg: f32,
    auto_crop: bool,
) -> Result<DynamicImage, String> {
    if angle_deg.abs() < 0.01 {
        return Ok(img.clone());
    }

    let src = img.to_rgba8();
    let sw = src.width() as i32;
    let sh = src.height() as i32;
    let src_raw = src.as_raw();

    let rad = angle_deg.to_radians();
    let cos_a = rad.cos();
    let sin_a = rad.sin();
    let abs_cos = cos_a.abs();
    let abs_sin = sin_a.abs();

    // 计算目标画布尺寸
    let (dw, dh) = if auto_crop {
        let (cw, ch) = largest_inscribed_rect(sw as f32, sh as f32, rad.abs());
        ((cw.floor() as i32).max(1), (ch.floor() as i32).max(1))
    } else {
        let nw = (sw as f32 * abs_cos + sh as f32 * abs_sin).ceil() as i32;
        let nh = (sw as f32 * abs_sin + sh as f32 * abs_cos).ceil() as i32;
        (nw.max(1), nh.max(1))
    };

    let src_cx = (sw as f32 - 1.0) * 0.5;
    let src_cy = (sh as f32 - 1.0) * 0.5;
    let dst_cx = (dw as f32 - 1.0) * 0.5;
    let dst_cy = (dh as f32 - 1.0) * 0.5;

    let mut dst_raw = vec![0u8; (dw * dh * 4) as usize];
    let row_bytes = (dw * 4) as usize;

    dst_raw
        .par_chunks_mut(row_bytes)
        .enumerate()
        .for_each(|(y, row)| {
            let dy = y as f32 - dst_cy;
            for x in 0..dw {
                let dx = x as f32 - dst_cx;
                // 反向映射至源图像浮点坐标
                let sx = dx * cos_a + dy * sin_a + src_cx;
                let sy = -dx * sin_a + dy * cos_a + src_cy;

                let base = (x * 4) as usize;
                if sx < -0.5 || sx > sw as f32 - 0.5 || sy < -0.5 || sy > sh as f32 - 0.5 {
                    row[base..base + 4].copy_from_slice(&[0, 0, 0, 0]);
                    continue;
                }

                let ix = sx.floor() as i32;
                let iy = sy.floor() as i32;
                let fx = sx - ix as f32;
                let fy = sy - iy as f32;

                let mut acc = [0.0f32; 4];
                let mut w_sum = 0.0f32;

                for ky in -1..=2 {
                    let wy = cubic_weight(fy - ky as f32);
                    let py = (iy + ky).clamp(0, sh - 1);
                    let row_off = (py * sw * 4) as usize;
                    for kx in -1..=2 {
                        let wx = cubic_weight(fx - kx as f32);
                        let w = wx * wy;
                        let px = (ix + kx).clamp(0, sw - 1);
                        let off = row_off + (px * 4) as usize;
                        acc[0] += src_raw[off] as f32 * w;
                        acc[1] += src_raw[off + 1] as f32 * w;
                        acc[2] += src_raw[off + 2] as f32 * w;
                        acc[3] += src_raw[off + 3] as f32 * w;
                        w_sum += w;
                    }
                }

                let inv = if w_sum.abs() > 1e-5 { 1.0 / w_sum } else { 1.0 };
                row[base] = (acc[0] * inv).clamp(0.0, 255.0).round() as u8;
                row[base + 1] = (acc[1] * inv).clamp(0.0, 255.0).round() as u8;
                row[base + 2] = (acc[2] * inv).clamp(0.0, 255.0).round() as u8;
                row[base + 3] = (acc[3] * inv).clamp(0.0, 255.0).round() as u8;
            }
        });

    let out = RgbaImage::from_raw(dw as u32, dh as u32, dst_raw)
        .ok_or("旋转输出缓冲维度异常")?;
    Ok(DynamicImage::ImageRgba8(out))
}

/// 计算矩形旋转 angle_rad 后的最大内接无黑边同轴矩形尺寸
fn largest_inscribed_rect(w: f32, h: f32, angle_rad: f32) -> (f32, f32) {
    if w <= 0.0 || h <= 0.0 {
        return (1.0, 1.0);
    }
    let width_is_longer = w >= h;
    let (side_long, side_short) = if width_is_longer { (w, h) } else { (h, w) };
    let sin_a = angle_rad.sin().abs();
    let cos_a = angle_rad.cos().abs();

    let (wr, hr) = if side_short <= 2.0 * sin_a * cos_a * side_long || (sin_a - cos_a).abs() < 1e-6
    {
        let x = 0.5 * side_short;
        if width_is_longer {
            (x / sin_a.max(1e-5), x / cos_a.max(1e-5))
        } else {
            (x / cos_a.max(1e-5), x / sin_a.max(1e-5))
        }
    } else {
        let cos_2a = cos_a * cos_a - sin_a * sin_a;
        (
            (w * cos_a - h * sin_a) / cos_2a,
            (h * cos_a - w * sin_a) / cos_2a,
        )
    };
    (wr.max(1.0).min(w), hr.max(1.0).min(h))
}

/// 纯 Rust SIMD 极速高清增强管线：
/// 1) Lanczos3 上采样放大  2) 边缘保持平滑降噪  3) 多尺度自适应 USM 边缘锐化 + 微观清晰度增强
pub fn fast_enhance_image(
    img: &DynamicImage,
    params: &FastEnhanceParams,
) -> Result<DynamicImage, String> {
    let scale = params.scale.clamp(1, 4);
    let working = if scale > 1 {
        let tw = img.width().saturating_mul(scale);
        let th = img.height().saturating_mul(scale);
        if (tw as u64) * (th as u64) > 100_000_000 {
            return Err("放大后像素超过 1 亿上限，请先改用 2x 倍率或裁剪后再处理".into());
        }
        resize_simd(img, tw, th, "lanczos3")?
    } else {
        img.clone()
    };

    let mut rgba = working.to_rgba8();
    let w = rgba.width() as usize;
    let h = rgba.height() as usize;

    // 步骤 1：边缘保持快速 3x3 双边平滑去噪（避免抹平纹理边缘）
    if params.denoise > 0 {
        let strength = (params.denoise as f32 / 100.0).clamp(0.0, 1.0);
        let sigma_color = 12.0 + strength * 38.0;
        let inv_2sigma2 = -0.5 / (sigma_color * sigma_color);
        let src = rgba.as_raw();
        let mut dst = vec![0u8; src.len()];

        dst.par_chunks_mut(w * 4).enumerate().for_each(|(y, row)| {
            for x in 0..w {
                let c_off = (y * w + x) * 4;
                let cr = src[c_off] as f32;
                let cg = src[c_off + 1] as f32;
                let cb = src[c_off + 2] as f32;
                let ca = src[c_off + 3];

                let mut sum_r = 0.0f32;
                let mut sum_g = 0.0f32;
                let mut sum_b = 0.0f32;
                let mut w_tot = 0.0f32;

                let y0 = y.saturating_sub(1);
                let y1 = (y + 1).min(h - 1);
                let x0 = x.saturating_sub(1);
                let x1 = (x + 1).min(w - 1);

                for ny in y0..=y1 {
                    let row_off = ny * w * 4;
                    for nx in x0..=x1 {
                        let off = row_off + nx * 4;
                        let nr = src[off] as f32;
                        let ng = src[off + 1] as f32;
                        let nb = src[off + 2] as f32;
                        let dr = nr - cr;
                        let dg = ng - cg;
                        let db = nb - cb;
                        let dist2 = dr * dr + dg * dg + db * db;
                        let spatial = if nx == x && ny == y { 2.0 } else { 1.0 };
                        let weight = spatial * (dist2 * inv_2sigma2).exp();
                        sum_r += nr * weight;
                        sum_g += ng * weight;
                        sum_b += nb * weight;
                        w_tot += weight;
                    }
                }

                let inv = 1.0 / w_tot.max(1e-5);
                let out_off = x * 4;
                // 按 denoise 强度与原像素平滑混合
                let mix = strength * 0.85;
                row[out_off] = (cr * (1.0 - mix) + sum_r * inv * mix).clamp(0.0, 255.0) as u8;
                row[out_off + 1] = (cg * (1.0 - mix) + sum_g * inv * mix).clamp(0.0, 255.0) as u8;
                row[out_off + 2] = (cb * (1.0 - mix) + sum_b * inv * mix).clamp(0.0, 255.0) as u8;
                row[out_off + 3] = ca;
            }
        });
        rgba = RgbaImage::from_raw(w as u32, h as u32, dst).unwrap();
    }

    // 步骤 2：自适应边缘感知 USM 精细锐化 + 局部清晰度 (Clarity) 重建
    if params.sharpness > 0 || params.clarity > 0 {
        let fine_blur = separable_box_blur_rgb(&rgba, 1);
        let mid_blur = if params.clarity > 0 {
            Some(separable_box_blur_rgb(&rgba, 4))
        } else {
            None
        };

        let sharp_amount = (params.sharpness as f32 / 100.0) * 1.45;
        let clarity_amount = (params.clarity as f32 / 100.0) * 0.55;
        let threshold = 3.5f32; // 微噪点抑制阈值，防止放大平坦背景颗粒

        let raw = rgba.as_mut();
        raw.par_chunks_mut(w * 4).enumerate().for_each(|(y, row)| {
            let row_rgb_off = y * w * 3;
            for x in 0..w {
                let p4 = x * 4;
                let p3 = row_rgb_off + x * 3;
                for c in 0..3 {
                    let orig = row[p4 + c] as f32;
                    let mut delta = 0.0f32;

                    if sharp_amount > 0.0 {
                        let diff = orig - fine_blur[p3 + c] as f32;
                        if diff.abs() > threshold {
                            // 柔和 tanh 限幅防止强对比边缘出现白边光晕 (Halo)
                            let damp = (diff / 48.0).tanh() * 48.0;
                            delta += damp * sharp_amount;
                        }
                    }

                    if let Some(ref mb) = mid_blur {
                        let c_diff = orig - mb[p3 + c] as f32;
                        // 中间调权重保护高光与暗部不溢出
                        let midtone_mask = 1.0 - ((orig - 127.5) / 127.5).powi(2) * 0.45;
                        delta += c_diff * clarity_amount * midtone_mask;
                    }

                    row[p4 + c] = (orig + delta).clamp(0.0, 255.0).round() as u8;
                }
            }
        });
    }

    Ok(DynamicImage::ImageRgba8(rgba))
}

/// 高性能可分离滑动窗口 RGB 均值滤波（O(1) 像素复杂度 + rayon 并行）
fn separable_box_blur_rgb(src: &RgbaImage, radius: usize) -> Vec<u8> {
    let w = src.width() as usize;
    let h = src.height() as usize;
    let raw = src.as_raw();
    let r = radius.max(1);
    let win = (2 * r + 1) as u32;

    // 水平方向滤波
    let mut temp = vec![0u8; w * h * 3];
    temp.par_chunks_mut(w * 3).enumerate().for_each(|(y, out_row)| {
        let src_row = &raw[y * w * 4..(y + 1) * w * 4];
        for x in 0..w {
            let mut sr = 0u32;
            let mut sg = 0u32;
            let mut sb = 0u32;
            for k in 0..win as usize {
                let sx = (x + k).saturating_sub(r).min(w - 1);
                let off = sx * 4;
                sr += src_row[off] as u32;
                sg += src_row[off + 1] as u32;
                sb += src_row[off + 2] as u32;
            }
            let out_off = x * 3;
            out_row[out_off] = (sr / win) as u8;
            out_row[out_off + 1] = (sg / win) as u8;
            out_row[out_off + 2] = (sb / win) as u8;
        }
    });

    // 垂直方向滤波
    let mut out = vec![0u8; w * h * 3];
    out.par_chunks_mut(w * 3).enumerate().for_each(|(y, out_row)| {
        for x in 0..w {
            let mut sr = 0u32;
            let mut sg = 0u32;
            let mut sb = 0u32;
            for k in 0..win as usize {
                let sy = (y + k).saturating_sub(r).min(h - 1);
                let off = (sy * w + x) * 3;
                sr += temp[off] as u32;
                sg += temp[off + 1] as u32;
                sb += temp[off + 2] as u32;
            }
            let out_off = x * 3;
            out_row[out_off] = (sr / win) as u8;
            out_row[out_off + 1] = (sg / win) as u8;
            out_row[out_off + 2] = (sb / win) as u8;
        }
    });

    out
}

/// 将带透明通道图像铺在干净白底上转为 RGB8（用于导出 JPEG）
fn flatten_alpha_on_white(rgba: &RgbaImage) -> Vec<u8> {
    let mut out = Vec::with_capacity((rgba.width() * rgba.height() * 3) as usize);
    for Rgba([r, g, b, a]) in rgba.pixels() {
        if *a == 255 {
            out.extend_from_slice(&[*r, *g, *b]);
        } else {
            let af = *a as f32 / 255.0;
            let inv = 1.0 - af;
            out.push((*r as f32 * af + 255.0 * inv).round() as u8);
            out.push((*g as f32 * af + 255.0 * inv).round() as u8);
            out.push((*b as f32 * af + 255.0 * inv).round() as u8);
        }
    }
    out
}

/// 将带透明通道图像铺在暗底上转为 RGB8（用于缩略图）
fn flatten_alpha_on_dark(rgba: &RgbaImage) -> Vec<u8> {
    let mut out = Vec::with_capacity((rgba.width() * rgba.height() * 3) as usize);
    for Rgba([r, g, b, a]) in rgba.pixels() {
        if *a == 255 {
            out.extend_from_slice(&[*r, *g, *b]);
        } else {
            let af = *a as f32 / 255.0;
            let bg = 24.0 * (1.0 - af);
            out.push((*r as f32 * af + bg).round() as u8);
            out.push((*g as f32 * af + bg).round() as u8);
            out.push((*b as f32 * af + bg).round() as u8);
        }
    }
    out
}

/// 将图像编码为指定目标格式的完整字节流（支持 JPEG / PNG / WebP / AVIF / TIFF / BMP / ICO）
pub fn encode_to_format(
    img: &DynamicImage,
    format: &str,
    quality: u8,
    fast_estimate: bool,
) -> Result<Vec<u8>, String> {
    let q = quality.clamp(1, 100);
    let mut buf = Vec::new();

    match format.to_ascii_lowercase().as_str() {
        "jpeg" | "jpg" => {
            let rgba = img.to_rgba8();
            let rgb = flatten_alpha_on_white(&rgba);
            let mut enc = JpegEncoder::new_with_quality(&mut buf, q);
            enc.encode(&rgb, rgba.width(), rgba.height(), ColorType::Rgb8.into())
                .map_err(|e| format!("JPEG 编码失败: {e}"))?;
        }
        "png" => {
            let rgba = img.to_rgba8();
            let comp = if fast_estimate {
                CompressionType::Fast
            } else {
                CompressionType::Default
            };
            let enc = PngEncoder::new_with_quality(&mut buf, comp, PngFilterType::Adaptive);
            enc.write_image(rgba.as_raw(), rgba.width(), rgba.height(), ColorType::Rgba8.into())
                .map_err(|e| format!("PNG 编码失败: {e}"))?;
        }
        "webp" => {
            img.write_to(&mut Cursor::new(&mut buf), ImageFormat::WebP)
                .map_err(|e| format!("WebP 编码失败: {e}"))?;
        }
        "avif" => {
            // 纯 Rust ravif 多线程高效编码 AVIF
            let rgba = img.to_rgba8();
            let w = rgba.width() as usize;
            let h = rgba.height() as usize;
            let pixels: Vec<rgb::RGBA8> = rgba
                .as_raw()
                .chunks_exact(4)
                .map(|c| rgb::RGBA8::new(c[0], c[1], c[2], c[3]))
                .collect();
            let img_ref = ravif::Img::new(&pixels[..], w, h);
            let speed = if fast_estimate { 9 } else { 6 };
            let encoded = ravif::Encoder::new()
                .with_quality(q as f32)
                .with_alpha_quality((q as f32).min(95.0))
                .with_speed(speed)
                .encode_rgba(img_ref)
                .map_err(|e| format!("AVIF 编码失败: {e}"))?;
            buf = encoded.avif_file;
        }
        "tiff" | "tif" => {
            img.write_to(&mut Cursor::new(&mut buf), ImageFormat::Tiff)
                .map_err(|e| format!("TIFF 编码失败: {e}"))?;
        }
        "bmp" => {
            img.write_to(&mut Cursor::new(&mut buf), ImageFormat::Bmp)
                .map_err(|e| format!("BMP 编码失败: {e}"))?;
        }
        "ico" => {
            // Windows ICO 规范最大 256x256，超出时自动等比高质量缩放到 <=256px
            let icon_img = if img.width() > 256 || img.height() > 256 {
                let s = 256.0 / img.width().max(img.height()) as f32;
                let nw = ((img.width() as f32 * s).round() as u32).max(1);
                let nh = ((img.height() as f32 * s).round() as u32).max(1);
                resize_simd(img, nw, nh, "lanczos3")?
            } else {
                img.clone()
            };
            icon_img
                .write_to(&mut Cursor::new(&mut buf), ImageFormat::Ico)
                .map_err(|e| format!("ICO 编码失败: {e}"))?;
        }
        other => return Err(format!("不支持导出格式: {other}")),
    }

    Ok(buf)
}
