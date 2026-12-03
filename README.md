<div align="center">

<img src="src-tauri/icons/icon.png" alt="PicView Logo" width="108" height="108" />

<h1>PicView</h1>

<p><strong>轻量化 · 低内存 · 高性能的现代暗房看图与本地 AI 精修软件</strong></p>

<p>基于 <strong>Rust + Tauri 2 + React 19</strong> 构建，将原生 SIMD 图像管线、本地 Vulkan GPU 超分辨率与极简现代美学融为一体。</p>

<p>
  <a href="https://github.com/Sundry007/PicView/releases/latest">
    <img src="https://img.shields.io/badge/Release-v1.2.0-10b981?style=flat-square&logo=github" alt="Release v1.2.0" />
  </a>
  <img src="https://img.shields.io/badge/Rust-1.85+-f97316?style=flat-square&logo=rust&logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/Tauri-2.x-24c8db?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Platform-Windows%20x64-3b82f6?style=flat-square&logo=windows&logoColor=white" alt="Windows x64" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-10b981?style=flat-square" alt="License MIT" />
  </a>
</p>

<p>
  <a href="#-核心特性">核心特性</a> ·
  <a href="#-实机界面预览">实机预览</a> ·
  <a href="#-下载与安装">下载安装</a> ·
  <a href="#-性能与低内存架构">性能架构</a> ·
  <a href="#-快捷键一览">快捷键</a> ·
  <a href="#-从源码构建">源码构建</a>
</p>

<br />

<img src="docs/screenshots/hero-viewer.png" alt="PicView 主暗房看图界面" width="100%" />

</div>

---

## ✨ 核心特性

| 维度 | 特性说明 |
| :--- | :--- |
| ⚡ **极致轻量与低内存** | 核心二进制仅 **~12.6 MB**，前端压缩包仅 **~105 KB**；通过自定义异步二进制流 `picview://` 彻底消除 Base64 内存膨胀，常规浏览零解码直通传输，Rust 主进程私有内存仅 **~10 MB**。 |
| 🎨 **Antigravity 极光皮肤与三套主题** | 内置 **Antigravity 暗夜极光**（纯中性炭黑 × 边缘极客矩阵微暗纹 × 底部三色极光地平线 × 面包屑与脉动绿点状态药丸 × 可选双色像素小精灵）、**OLED 紫青暗房** 与 **浅色工作室** 三套高颜值皮肤一键切换；配备中央缩放 HUD、快捷键速查面板 (`?`) 与 WCAG 2.2 键盘无障碍适配。 |
| 🖼️ **18+ 种格式原生支持** | 全面支持 **JPG / JPEG、PNG、WebP（含动图）、AVIF、GIF、SVG（无损矢量缩放）、PSD（合成图解码）、TIFF、BMP、ICO、TGA、QOI、HDR、EXR、PNM**；自动解析 EXIF 方向回正、拍摄参数与 **64 档 RGB/亮度直方图**。 |
| ✨ **双引擎「图片变高清」** | **① 本地 AI 超分（Vulkan GPU）**：集成 **Real-ESRGAN ncnn-vulkan**，直连本机 NVIDIA / AMD / Intel 显卡实现 2x/4x 真实纹理重建（通用照片 / 动漫插画 / 极速轻清 3 套模型）；<br>**② 极速清晰化（纯 Rust SIMD）**：Lanczos3 放大 + 边缘保持双边降噪 + 自适应防白边 USM 锐化 + 微观通透度重建；<br>配备 **沉浸式左右分屏对比拉杆（Before / After）**，支持放大细看再决定应用。 |
| ✂️ **配套基础 P 图工作台** | **旋转翻转**：一键 90° 旋转、水平/垂直镜像、`-45° ~ +45°` 高精度 Catmull-Rom 双三次自由校准（带参考网格与自动裁黑边）；<br>**精准裁剪**：画布 8 向交互拖拽裁剪框、三分构图线、10 种常用比例锁定与像素精调；<br>**SIMD 缩放**：Lanczos3 / Catmull-Rom / Mitchell / Nearest 4 种高质量滤镜；<br>**格式转换**：支持导出 JPG / PNG / WebP / AVIF / TIFF / BMP / ICO，质量滑块 **实时估算导出体积与压缩率**。 |
| 🖱️ **顺手交互与系统集成** | **首次鼠标滚轮贴心引导**：初次滚动自动询问「缩放图片」或「切换上下张」并永久记住，支持 `Ctrl / Shift + 滚轮` 临时反向；<br>**Windows 默认应用官方集成**：支持一键注册 18 种格式至 Windows 10/11「默认应用」与右键「打开方式」。 |

---

## 📸 实机界面预览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/crop-rotate.png" alt="裁剪与自由旋转" width="100%" />
      <br />
      <strong>精准画布裁剪与自由角度校准</strong>
      <br />
      <sub>8 向控制柄 · 三分构图线 · 10 种比例预设 · 双三次旋转自动裁黑边</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/ai-enhance.png" alt="双引擎图片变高清" width="100%" />
      <br />
      <strong>双引擎图片变高清（GPU AI 超分 + SIMD）</strong>
      <br />
      <sub>本地 Real-ESRGAN Vulkan GPU 2x/4x 离线重建 · 左右对比拉杆</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/info-histogram.png" alt="图像属性与 RGB 直方图" width="100%" />
      <br />
      <strong>EXIF 相机参数与 64 档 RGB 色彩直方图</strong>
      <br />
      <sub>多核并行实时计算 · 完整拍摄参数 · 一键定位所在文件夹</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/transparent-png.png" alt="透明通道棋盘格展示" width="100%" />
      <br />
      <strong>透明通道棋盘格与矢量 SVG 无损缩放</strong>
      <br />
      <sub>自动识别 Alpha 通道 · 原生流畅播放 GIF / WebP 动图</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/skin-menu.png" alt="三套精品皮肤一键切换" width="100%" />
      <br />
      <strong>Antigravity 暗夜极光 & 三套皮肤切换</strong>
      <br />
      <sub>极客炭黑 · 三色极光地平线 · 矩阵微暗纹与像素小精灵可按需开关</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/light-studio.png" alt="浅色工作室主题实机预览" width="100%" />
      <br />
      <strong>浅色工作室主题（日间独立调校）</strong>
      <br />
      <sub>柔和低眩光灰白画布 · 对比度严格 ≥ 4.5:1 · 皮肤偏好自动记住</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/shortcuts-modal.png" alt="快捷键速查面板" width="100%" />
      <br />
      <strong>一键快捷键速查面板与完整键盘导航</strong>
      <br />
      <sub>按 ? 随时呼出 · WCAG 2.2 可见焦点环 · 自动尊重系统减动效</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/welcome.png" alt="Antigravity 极光欢迎页" width="100%" />
      <br />
      <strong>Antigravity 暗夜极光欢迎页与默认应用</strong>
      <br />
      <sub>拖入图片/文件夹即刻预览 · 一键注册 18 种默认关联格式</sub>
    </td>
  </tr>
</table>

---

## 📦 下载与安装

前往 [**GitHub Releases**](https://github.com/Sundry007/PicView/releases/latest) 下载最新版本：

1. **标准简体中文安装版（推荐）**：`PicView-Setup-1.2.0-x64.exe`
   - 已完整内置 `picview.exe`、`WebView2Loader.dll` 与本地 **Real-ESRGAN Vulkan GPU 引擎及 5 套精选 AI 模型**，开箱即用。
   - 默认支持当前用户免管理员权限安装（也支持切换为所有用户安装）。
   - 安装过程自动勾选注册 18 种图片格式关联，安装完成可直接跳转 Windows **「设置 → 默认应用 → PicView」** 设为默认看图软件；标准卸载自动清理全部注册表项，零残留。
2. **软件内随时管理默认格式**：
   - 点击顶部标题栏右上角或欢迎页的 **「默认应用」**，随时一键注册/刷新或清除系统关联。

---

## 🧠 性能与低内存架构

```mermaid
flowchart LR
    A["双击 / 拖放图片或目录"] --> B["Rust 文件头毫秒探针\n自然排序 + EXIF 方向读取"]
    B --> C{"是否已编辑或\n专业格式?"}
    C -- "常规浏览（零解码直通）" --> D["picview:// 异步二进制流\n直接流式返回原文件字节"]
    C -- "PSD/TIFF/EXR 或 P图编辑" --> E["按需延迟加载 EditorState\n有界 Undo 栈(≤8步) · 切图即释放"]
    E --> F["fast_image_resize SIMD\n& Rayon 多核图像处理"]
    E --> G["Real-ESRGAN Vulkan\n本地 GPU 离线 AI 超分"]
    D --> H["120fps GPU 合成视口\n(无 Base64 膨胀)"]
    F --> H
    G --> H
    B --> I["120 条有界 LRU 缩略图\n(140px 小图 · 总内存 < 2MB)"]
    I --> H
```

- **零 Base64 传输**：前端通过自定义协议 `picview://` 直接拉取原始二进制图像流，配合 `Cache-Control: no-store` 防止 WebView2 无上限缓存历史大图。
- **按需延迟解码**：纯看图浏览时不常驻未压缩 RGBA 位图；只有触发编辑操作时才按需解码，切换图片瞬间清空历史栈与编辑缓冲区。
- **窗口化缩略图胶片带**：即使打开包含数千张照片的目录，前端也仅挂载当前视图附近的缩略图切片，配合后端 120 条 LRU 缓存，大目录同样轻快低内存。

---

## ⌨️ 快捷键一览

| 快捷键 | 功能说明 |
| :--- | :--- |
| `Ctrl + O` | 打开图片 |
| `Ctrl + S` | 打开格式转换与压缩导出面板 |
| `← / →` 或 `PageUp / PageDown` | 上一张 / 下一张 |
| `鼠标滚轮` | 首次滚动自由选择「放大缩小」或「切换上下张」 |
| `Ctrl + 滚轮` / `Shift + 滚轮` | 临时缩放 / 临时切换上下张 |
| `+` / `-` / `0` / `1` / `双击画布` | 放大 / 缩小 / 适应窗口 / 100% 原尺寸切换 |
| `L` / `R` / `H` / `V` | 逆时针 90° / 顺时针 90° / 水平翻转 / 垂直翻转 |
| `C` / `U` / `I` / `T` | 裁剪旋转 / 图片变高清 / EXIF 与直方图 / 缩略图胶片带 |
| `Ctrl + Z` / `Ctrl + Y` | 撤销 / 重做 |
| `F11` / `Esc` | 全屏沉浸模式 / 关闭面板或取消对比预览 |

---

## 🛠️ 从源码构建

### 环境要求
- **Node.js** 20+
- **Rust** 1.85+（Windows 推荐 `x86_64-pc-windows-msvc` 或 `x86_64-pc-windows-gnu` + MinGW-w64）
- （可选）**Inno Setup 6** 用于打包中文单文件安装程序

### 构建命令

```bash
# 1. 克隆仓库并安装前端依赖
git clone https://github.com/Sundry007/PicView.git
cd PicView
npm install

# 2. 构建前端生产资产
npm run build

# 3. 运行全部 Rust 单元测试与集成测试
cargo test --manifest-path src-tauri/Cargo.toml

# 4. 编译 Release 极致优化原生程序（已默认开启 custom-protocol 静态嵌入前端）
cargo build --release --manifest-path src-tauri/Cargo.toml
```

> **本地 AI 超分引擎说明**：源码仓库不含大型权重文件。首次在软件内点击「变高清 → 一键配置 AI 超分引擎」即可自动下载轻量版 Real-ESRGAN Vulkan 引擎；或直接从 [Releases](https://github.com/Sundry007/PicView/releases/latest) 下载已内置引擎的完整安装版。

### 重新打包安装程序

```powershell
# 将编译产物放置于 release/PicView/ 后运行 Inno Setup 编译脚本
ISCC.exe installer/PicView.iss
```

---

## 🙏 致谢与开源协议

- 图像编解码与高性能处理：[image-rs](https://github.com/image-rs/image)、[fast_image_resize](https://github.com/Cykooz/fast_image_resize)、[resvg](https://github.com/linebender/resvg)、[ravif](https://github.com/kornelski/cavif-rs)、[rayon](https://github.com/rayon-rs/rayon)
- 桌面框架与图标：[Tauri 2](https://tauri.app/)、[Lucide Icons](https://lucide.dev/)
- 本地 AI 超分引擎：[Real-ESRGAN ncnn-vulkan](https://github.com/xinntao/Real-ESRGAN)

本项目基于 [MIT License](LICENSE) 开源，欢迎 Star、Issue 与 PR！
