import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import type {
  AiEngineStatus,
  AspectRatioPreset,
  CropRect,
  ExportFormat,
  FastEnhanceParams,
  FileAssocStatus,
  FolderItem,
  ImageDocument,
  ImageExifInfo,
  PanelTab,
  ResizeAlgorithm,
  ThemeMode,
  WheelBehavior,
} from "./types";
import { api, formatBytes } from "./api/tauri";
import { TitleBar } from "./components/TitleBar";
import { WelcomeDropzone } from "./components/WelcomeDropzone";
import { ImageCanvas } from "./components/ImageCanvas";
import { FloatingDock } from "./components/FloatingDock";
import { Filmstrip } from "./components/Filmstrip";
import { InfoPanel } from "./components/InfoPanel";
import { CropRotatePanel } from "./components/CropRotatePanel";
import { ResizePanel } from "./components/ResizePanel";
import { EnhancePanel } from "./components/EnhancePanel";
import { ExportPanel } from "./components/ExportPanel";
import { DefaultAppModal } from "./components/DefaultAppModal";
import { WheelModeModal } from "./components/WheelModeModal";
import { ShortcutsModal } from "./components/ShortcutsModal";

const WHEEL_MODE_STORAGE_KEY = "picview.wheelMode";
const THEME_STORAGE_KEY = "picview.theme";
const AG_MATRIX_STORAGE_KEY = "picview.agMatrix";
const AG_PETS_STORAGE_KEY = "picview.agPets";

function loadSavedWheelBehavior(): WheelBehavior | null {
  try {
    const val = window.localStorage.getItem(WHEEL_MODE_STORAGE_KEY);
    if (val === "zoom" || val === "navigate") return val;
  } catch {
    // 忽略存储不可用情况
  }
  return null;
}

function loadSavedTheme(): ThemeMode {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (val === "antigravity" || val === "light" || val === "dark") return val;
  } catch {
    // 忽略存储不可用情况
  }
  return "antigravity";
}

function loadSavedBool(key: string, fallback: boolean): boolean {
  try {
    const val = window.localStorage.getItem(key);
    if (val === "true") return true;
    if (val === "false") return false;
  } catch {
    // 忽略存储异常
  }
  return fallback;
}

const IMAGE_FILTER_EXTS = [
  "jpg",
  "jpeg",
  "png",
  "webp",
  "avif",
  "gif",
  "bmp",
  "ico",
  "tif",
  "tiff",
  "tga",
  "qoi",
  "hdr",
  "exr",
  "svg",
  "psd",
  "pnm",
  "ppm",
  "pgm",
  "pbm",
];

function formatToExt(format: ExportFormat): string {
  return format === "jpeg" ? "jpg" : format;
}

function fitCropToAspect(
  docW: number,
  docH: number,
  preset: AspectRatioPreset
): CropRect {
  if (preset === "free" || preset === "original") {
    return { x: 0, y: 0, width: docW, height: docH };
  }
  const map: Record<string, number> = {
    "1:1": 1,
    "16:9": 16 / 9,
    "9:16": 9 / 16,
    "4:3": 4 / 3,
    "3:4": 3 / 4,
    "3:2": 3 / 2,
    "2:3": 2 / 3,
    "21:9": 21 / 9,
  };
  const ratio = map[preset] ?? docW / Math.max(1, docH);
  let w = docW;
  let h = Math.round(w / ratio);
  if (h > docH) {
    h = docH;
    w = Math.round(h * ratio);
  }
  return {
    x: Math.round((docW - w) / 2),
    y: Math.round((docH - h) / 2),
    width: Math.max(16, w),
    height: Math.max(16, h),
  };
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(loadSavedTheme);
  const [showMatrixBackdrop, setShowMatrixBackdrop] = useState<boolean>(() =>
    loadSavedBool(AG_MATRIX_STORAGE_KEY, true)
  );
  const [showPixelPets, setShowPixelPets] = useState<boolean>(() =>
    loadSavedBool(AG_PETS_STORAGE_KEY, true)
  );
  const [doc, setDoc] = useState<ImageDocument | null>(null);
  const [items, setItems] = useState<FolderItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);

  // 视口变换状态 + 缩放 HUD 触发计数
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoomHudTick, setZoomHudTick] = useState(0);
  const stageContainerRef = useRef<HTMLDivElement>(null);

  // 界面面板与交互状态
  const [activeTab, setActiveTab] = useState<PanelTab>("none");
  const [showFilmstrip, setShowFilmstrip] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: "info" | "success" | "error" } | null>(null);

  // 裁剪 & 旋转实时状态
  const [cropRect, setCropRect] = useState<CropRect>({ x: 0, y: 0, width: 100, height: 100 });
  const [cropAspect, setCropAspect] = useState<AspectRatioPreset>("free");
  const [previewRotateAngle, setPreviewRotateAngle] = useState(0);

  // 信息面板 & AI & 默认应用 & 快捷键弹窗状态
  const [exifInfo, setExifInfo] = useState<ImageExifInfo | null>(null);
  const [exifLoading, setExifLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiEngineStatus | null>(null);
  const [compareTag, setCompareTag] = useState(0);
  const [defaultAppOpen, setDefaultAppOpen] = useState(false);
  const [defaultAppStatus, setDefaultAppStatus] = useState<FileAssocStatus | null>(null);
  const [defaultAppBusy, setDefaultAppBusy] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // 鼠标滚轮行为偏好（首次未设置时为 null，首次滚轮触发询问弹窗）
  const [wheelBehavior, setWheelBehavior] = useState<WheelBehavior | null>(loadSavedWheelBehavior);
  const [wheelModalOpen, setWheelModalOpen] = useState(false);
  const [wheelModalFirstTime, setWheelModalFirstTime] = useState(false);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: "info" | "success" | "error" = "info") => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // 应用并持久化三套皮肤主题（Antigravity 暗夜极光 / OLED 暗房 / 浅色工作室）
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("antigravity", "dark", "light");
    root.classList.add(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // 忽略存储异常
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(AG_MATRIX_STORAGE_KEY, String(showMatrixBackdrop));
    } catch {
      // 忽略
    }
  }, [showMatrixBackdrop]);

  useEffect(() => {
    try {
      window.localStorage.setItem(AG_PETS_STORAGE_KEY, String(showPixelPets));
    } catch {
      // 忽略
    }
  }, [showPixelPets]);

  const fitImageToViewport = useCallback((imgW: number, imgH: number, triggerHud = false) => {
    const el = stageContainerRef.current;
    const availW = Math.max(320, (el?.clientWidth ?? window.innerWidth) - 56);
    const availH = Math.max(240, (el?.clientHeight ?? window.innerHeight - 120) - 96);
    const scaleX = availW / Math.max(1, imgW);
    const scaleY = availH / Math.max(1, imgH);
    const fit = Math.min(1, scaleX, scaleY);
    setZoom(Math.max(0.05, fit));
    setPan({ x: 0, y: 0 });
    if (triggerHud) setZoomHudTick((t) => t + 1);
  }, []);

  const syncDocument = useCallback(
    (nextDoc: ImageDocument, refit = false) => {
      setDoc(nextDoc);
      setPreviewRotateAngle(0);
      setCropAspect("free");
      setCropRect({ x: 0, y: 0, width: nextDoc.width, height: nextDoc.height });
      if (refit) {
        requestAnimationFrame(() => fitImageToViewport(nextDoc.width, nextDoc.height));
      }
    },
    [fitImageToViewport]
  );

  const openLocalPath = useCallback(
    async (path: string) => {
      try {
        setBusyMessage("正在加载图像…");
        const res = await api.openPath(path);
        setItems(res.items);
        setCurrentIndex(res.currentIndex);
        setExifInfo(null);
        syncDocument(res.document, true);
      } catch (err) {
        showToast(`无法打开图片：${String(err)}`, "error");
      } finally {
        setBusyMessage(null);
      }
    },
    [syncDocument, showToast]
  );

  const selectByIndex = useCallback(
    async (idx: number) => {
      if (idx < 0 || idx >= items.length || idx === currentIndex) return;
      try {
        const nextDoc = await api.switchToIndex(idx);
        setCurrentIndex(idx);
        setExifInfo(null);
        syncDocument(nextDoc, true);
      } catch (err) {
        showToast(`切换图片失败：${String(err)}`, "error");
      }
    },
    [items.length, currentIndex, syncDocument, showToast]
  );

  useEffect(() => {
    api
      .getStartupPath()
      .then((p) => {
        if (p) openLocalPath(p);
      })
      .catch(() => {});

    api
      .getAiStatus()
      .then(setAiStatus)
      .catch(() => {});

    api
      .getDefaultAppStatus()
      .then(setDefaultAppStatus)
      .catch(() => {});
  }, [openLocalPath]);

  useEffect(() => {
    const unlistenPromise = getCurrentWindow().onDragDropEvent((event) => {
      if (event.payload.type === "enter" || event.payload.type === "over") {
        setIsDraggingFile(true);
      } else if (event.payload.type === "leave") {
        setIsDraggingFile(false);
      } else if (event.payload.type === "drop") {
        setIsDraggingFile(false);
        const paths = event.payload.paths;
        if (paths && paths.length > 0) {
          openLocalPath(paths[0]);
        }
      }
    });
    return () => {
      unlistenPromise.then((fn) => fn()).catch(() => {});
    };
  }, [openLocalPath]);

  useEffect(() => {
    if (activeTab !== "info" || !doc) return;
    let cancelled = false;
    setExifLoading(true);
    api
      .getImageInfo()
      .then((info) => {
        if (!cancelled) setExifInfo(info);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setExifLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, doc?.path, doc?.revision]);

  const handleOpenFileDialog = useCallback(async () => {
    const selected = await openDialog({
      multiple: false,
      title: "选择要查看的图片",
      filters: [{ name: "支持的图片格式", extensions: IMAGE_FILTER_EXTS }],
    });
    if (typeof selected === "string") {
      openLocalPath(selected);
    }
  }, [openLocalPath]);

  const handleOpenFolderDialog = useCallback(async () => {
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title: "选择图片文件夹",
    });
    if (typeof selected === "string") {
      openLocalPath(selected);
    }
  }, [openLocalPath]);

  const stepZoom = useCallback((factor: number) => {
    setZoom((z) => Math.min(32, Math.max(0.05, z * factor)));
    setZoomHudTick((t) => t + 1);
  }, []);

  const toggleActualOrFit = useCallback(() => {
    if (!doc) return;
    if (Math.abs(zoom - 1) < 0.04) {
      fitImageToViewport(doc.width, doc.height, true);
    } else {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setZoomHudTick((t) => t + 1);
    }
  }, [doc, zoom, fitImageToViewport]);

  const toggleFullscreen = useCallback(async () => {
    try {
      const win = getCurrentWindow();
      const next = !(await win.isFullscreen());
      await win.setFullscreen(next);
      setIsFullscreen(next);
    } catch {
      // 忽略异常
    }
  }, []);

  // ===== 编辑动作统一执行器 =====
  const runEditAction = useCallback(
    async (
      label: string,
      action: () => Promise<ImageDocument>,
      refit = false,
      successMsg?: string
    ) => {
      try {
        setBusyMessage(label);
        const updated = await action();
        syncDocument(updated, refit);
        if (successMsg) showToast(successMsg, "success");
      } catch (err) {
        showToast(`操作失败：${String(err)}`, "error");
      } finally {
        setBusyMessage(null);
      }
    },
    [syncDocument, showToast]
  );

  const handleRotate90 = useCallback(
    (clockwise: boolean) =>
      runEditAction("正在旋转…", () => api.rotate90(clockwise), true),
    [runEditAction]
  );

  const handleFlip = useCallback(
    (horizontal: boolean) =>
      runEditAction("正在翻转…", () => api.flipImage(horizontal), false),
    [runEditAction]
  );

  const handleApplyFreeRotate = useCallback(
    (angle: number, autoCrop: boolean) =>
      runEditAction(
        "正在执行高精度双三次旋转…",
        () => api.rotateFree(angle, autoCrop),
        true,
        `已完成 ${angle.toFixed(1)}° 角度校准`
      ),
    [runEditAction]
  );

  const handleApplyCrop = useCallback(
    () =>
      runEditAction(
        "正在裁剪图像…",
        () => api.cropImage(cropRect),
        true,
        `已裁剪至 ${Math.round(cropRect.width)} × ${Math.round(cropRect.height)}`
      ),
    [runEditAction, cropRect]
  );

  const handleApplyResize = useCallback(
    (w: number, h: number, algorithm: ResizeAlgorithm) =>
      runEditAction(
        "正在执行 SIMD 高质量缩放…",
        () => api.resizeImage(w, h, algorithm),
        true,
        `尺寸已调整为 ${w} × ${h}`
      ),
    [runEditAction]
  );

  const handleRunFastEnhance = useCallback(
    async (params: FastEnhanceParams) => {
      try {
        setBusyMessage(`正在进行 ${params.scale}x 极速清晰化重建…`);
        const updated = await api.previewFastEnhance(params);
        setDoc(updated);
        setCompareTag((t) => t + 1);
        showToast("极速高清预览已就绪，拖动中线滑杆对比效果", "success");
      } catch (err) {
        showToast(`清晰化失败：${String(err)}`, "error");
      } finally {
        setBusyMessage(null);
      }
    },
    [showToast]
  );

  const handleRunAiUpscale = useCallback(
    async (modelId: string, scale: 2 | 4) => {
      try {
        setBusyMessage(`正在调用本地 GPU 运行 ${scale}x Real-ESRGAN AI 超分…`);
        const updated = await api.previewAiUpscale(modelId, scale);
        setDoc(updated);
        setCompareTag((t) => t + 1);
        showToast("AI 超分完成！左右拖动中线细看细节变化", "success");
      } catch (err) {
        showToast(`AI 超分失败：${String(err)}`, "error");
      } finally {
        setBusyMessage(null);
      }
    },
    [showToast]
  );

  const handleDownloadAiEngine = useCallback(async () => {
    try {
      setBusyMessage("正在下载并解压 Real-ESRGAN Vulkan GPU 引擎（约 43MB）…");
      const st = await api.downloadAiEngine();
      setAiStatus(st);
      showToast("AI 超分引擎配置完成，已就绪！", "success");
    } catch (err) {
      showToast(`下载配置失败：${String(err)}`, "error");
    } finally {
      setBusyMessage(null);
    }
  }, [showToast]);

  const handleApplyCompare = useCallback(
    () =>
      runEditAction(
        "正在应用高清结果…",
        () => api.applyComparePreview(),
        true,
        "已应用高清结果，可点击导出保存"
      ),
    [runEditAction]
  );

  const handleDiscardCompare = useCallback(async () => {
    try {
      const updated = await api.discardComparePreview();
      setDoc(updated);
    } catch {
      // 忽略
    }
  }, []);

  const handleUndo = useCallback(
    () => runEditAction("正在撤销…", () => api.undoEdit(), true),
    [runEditAction]
  );

  const handleRedo = useCallback(
    () => runEditAction("正在重做…", () => api.redoEdit(), true),
    [runEditAction]
  );

  const handleResetOriginal = useCallback(
    () =>
      runEditAction(
        "正在恢复原图…",
        () => api.resetToOriginal(),
        true,
        "已恢复至原始图像"
      ),
    [runEditAction]
  );

  // ===== 导出保存系列 =====
  const handleExportSaveAs = useCallback(
    async (format: ExportFormat, quality: number) => {
      if (!doc) return;
      const ext = formatToExt(format);
      const stem = doc.fileName.replace(/\.[^.]+$/, "");
      const defaultPath = `${doc.dirPath}\\${stem}_edited.${ext}`;
      const chosen = await saveDialog({
        title: "导出保存图片",
        defaultPath,
        filters: [{ name: `${format.toUpperCase()} 图像`, extensions: [ext] }],
      });
      if (!chosen) return;
      try {
        setBusyMessage(`正在编码并导出 ${format.toUpperCase()}…`);
        const res = await api.exportImage(chosen, format, quality);
        showToast(`已导出 (${formatBytes(res.savedBytes)})：${res.savedPath}`, "success");
      } catch (err) {
        showToast(`导出失败：${String(err)}`, "error");
      } finally {
        setBusyMessage(null);
      }
    },
    [doc, showToast]
  );

  const handleExportQuickCopy = useCallback(
    async (format: ExportFormat, quality: number) => {
      if (!doc) return;
      const ext = formatToExt(format);
      const stem = doc.fileName.replace(/\.[^.]+$/, "");
      const ts = new Date();
      const stamp = `${String(ts.getHours()).padStart(2, "0")}${String(ts.getMinutes()).padStart(2, "0")}${String(ts.getSeconds()).padStart(2, "0")}`;
      const targetPath = `${doc.dirPath}\\${stem}_picview_${stamp}.${ext}`;
      try {
        setBusyMessage(`正在快速导出 ${format.toUpperCase()} 副本…`);
        const res = await api.exportImage(targetPath, format, quality);
        showToast(`副本已保存 (${formatBytes(res.savedBytes)})`, "success");
      } catch (err) {
        showToast(`导出失败：${String(err)}`, "error");
      } finally {
        setBusyMessage(null);
      }
    },
    [doc, showToast]
  );

  const handleOverwriteOriginal = useCallback(
    async (format: ExportFormat, quality: number) => {
      if (!doc) return;
      try {
        setBusyMessage("正在覆盖保存原文件…");
        const res = await api.exportImage(doc.path, format, quality);
        showToast(`已覆盖保存 (${formatBytes(res.savedBytes)})`, "success");
        const refreshed = await api.openPath(doc.path);
        setItems(refreshed.items);
        setCurrentIndex(refreshed.currentIndex);
        syncDocument(refreshed.document, false);
      } catch (err) {
        showToast(`保存失败：${String(err)}`, "error");
      } finally {
        setBusyMessage(null);
      }
    },
    [doc, showToast, syncDocument]
  );

  // ===== 全局键盘快捷键 =====
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (wheelModalOpen) {
          setWheelModalOpen(false);
          return;
        }
        if (defaultAppOpen) {
          setDefaultAppOpen(false);
          return;
        }
      }

      if (!isInput && (e.key === "?" || (e.shiftKey && e.key === "/"))) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o") {
        e.preventDefault();
        handleOpenFileDialog();
        return;
      }

      if (!doc) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        setActiveTab("export");
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (isInput) return;
        e.preventDefault();
        if (e.shiftKey) {
          if (doc.canRedo) handleRedo();
        } else {
          if (doc.canUndo) handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        if (isInput) return;
        e.preventDefault();
        if (doc.canRedo) handleRedo();
        return;
      }

      if (isInput) return;

      switch (e.key) {
        case "ArrowLeft":
        case "PageUp":
          e.preventDefault();
          if (currentIndex > 0) selectByIndex(currentIndex - 1);
          break;
        case "ArrowRight":
        case "PageDown":
          e.preventDefault();
          if (currentIndex < items.length - 1) selectByIndex(currentIndex + 1);
          break;
        case "+":
        case "=":
          e.preventDefault();
          stepZoom(1.2);
          break;
        case "-":
          e.preventDefault();
          stepZoom(1 / 1.2);
          break;
        case "0":
          e.preventDefault();
          fitImageToViewport(doc.width, doc.height, true);
          break;
        case "1":
          e.preventDefault();
          setZoom(1);
          setPan({ x: 0, y: 0 });
          setZoomHudTick((t) => t + 1);
          break;
        case "l":
        case "L":
          handleRotate90(false);
          break;
        case "r":
        case "R":
          handleRotate90(true);
          break;
        case "h":
        case "H":
          handleFlip(true);
          break;
        case "v":
        case "V":
          handleFlip(false);
          break;
        case "c":
        case "C":
          setActiveTab((t) => (t === "crop" ? "none" : "crop"));
          break;
        case "u":
        case "U":
          setActiveTab((t) => (t === "enhance" ? "none" : "enhance"));
          break;
        case "i":
        case "I":
          setActiveTab((t) => (t === "info" ? "none" : "info"));
          break;
        case "t":
        case "T":
          setShowFilmstrip((v) => !v);
          break;
        case "F11":
          e.preventDefault();
          toggleFullscreen();
          break;
        case "Escape":
          if (doc.hasComparePreview) {
            handleDiscardCompare();
          } else if (activeTab !== "none") {
            setActiveTab("none");
            setPreviewRotateAngle(0);
          } else if (isFullscreen) {
            toggleFullscreen();
          }
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    doc,
    currentIndex,
    items.length,
    activeTab,
    isFullscreen,
    shortcutsOpen,
    wheelModalOpen,
    defaultAppOpen,
    handleOpenFileDialog,
    selectByIndex,
    stepZoom,
    fitImageToViewport,
    handleRotate90,
    handleFlip,
    handleUndo,
    handleRedo,
    handleDiscardCompare,
    toggleFullscreen,
  ]);

  const handleOpenDefaultAppModal = useCallback(async () => {
    setDefaultAppOpen(true);
    try {
      const st = await api.getDefaultAppStatus();
      setDefaultAppStatus(st);
    } catch {
      // 忽略异常
    }
  }, []);

  const handleRegisterDefaultApp = useCallback(
    async (openSettings: boolean) => {
      try {
        setDefaultAppBusy(true);
        const st = await api.registerDefaultApp(openSettings);
        setDefaultAppStatus(st);
        showToast(
          openSettings
            ? "已注册 18 种图片格式并打开 Windows 默认应用设置"
            : "已刷新 Windows 右键「打开方式」与默认应用关联",
          "success"
        );
      } catch (err) {
        showToast(`注册关联失败：${String(err)}`, "error");
      } finally {
        setDefaultAppBusy(false);
      }
    },
    [showToast]
  );

  const handleUnregisterDefaultApp = useCallback(async () => {
    try {
      setDefaultAppBusy(true);
      const st = await api.unregisterDefaultApp();
      setDefaultAppStatus(st);
      showToast("已清除本机图片格式关联", "info");
    } catch (err) {
      showToast(`清除关联失败：${String(err)}`, "error");
    } finally {
      setDefaultAppBusy(false);
    }
  }, [showToast]);

  const handleFirstWheel = useCallback(() => {
    setWheelModalFirstTime(true);
    setWheelModalOpen(true);
  }, []);

  const handleOpenWheelSettings = useCallback(() => {
    setWheelModalFirstTime(wheelBehavior === null);
    setWheelModalOpen(true);
  }, [wheelBehavior]);

  const handleSelectWheelBehavior = useCallback(
    (mode: WheelBehavior) => {
      setWheelBehavior(mode);
      setWheelModalOpen(false);
      setWheelModalFirstTime(false);
      try {
        window.localStorage.setItem(WHEEL_MODE_STORAGE_KEY, mode);
      } catch {
        // 忽略存储异常
      }
      showToast(
        mode === "zoom"
          ? "已设为：滚轮放大缩小（按住 Shift + 滚轮可快速切图）"
          : "已设为：滚轮切换上下张（按住 Ctrl + 滚轮可随时缩放）",
        "success"
      );
    },
    [showToast]
  );

  const handleSelectCropAspect = (preset: AspectRatioPreset) => {
    setCropAspect(preset);
    if (doc) {
      setCropRect(fitCropToAspect(doc.width, doc.height, preset));
    }
  };

  return (
    <div
      className="w-screen h-screen flex flex-col overflow-hidden relative"
      style={{ background: "var(--bg-canvas)", color: "var(--text-primary)" }}
    >
      {/* 自定义 38px Antigravity 风格光学标题栏 */}
      {!isFullscreen && (
        <TitleBar
          doc={doc}
          currentIndex={currentIndex}
          totalCount={items.length}
          zoomPercent={zoom * 100}
          theme={theme}
          showMatrixBackdrop={showMatrixBackdrop}
          showPixelPets={showPixelPets}
          defaultAppRegistered={defaultAppStatus?.registered ?? false}
          wheelBehavior={wheelBehavior}
          onSelectTheme={setTheme}
          onToggleMatrix={() => setShowMatrixBackdrop((v) => !v)}
          onTogglePixelPets={() => setShowPixelPets((v) => !v)}
          onOpenFile={handleOpenFileDialog}
          onOpenDefaultApp={handleOpenDefaultAppModal}
          onOpenWheelSettings={handleOpenWheelSettings}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onResetZoom={toggleActualOrFit}
        />
      )}

      {/* 主体区域：画布 + 按需滑出右侧精修工作台 */}
      <div className="flex-1 flex min-h-0 relative">
        <div ref={stageContainerRef} className="flex-1 flex flex-col min-w-0 relative">
          {!doc ? (
            <WelcomeDropzone
              theme={theme}
              showMatrixBackdrop={showMatrixBackdrop}
              isDraggingFile={isDraggingFile}
              defaultAppRegistered={defaultAppStatus?.registered ?? false}
              onOpenFile={handleOpenFileDialog}
              onOpenFolder={handleOpenFolderDialog}
              onOpenDefaultApp={handleOpenDefaultAppModal}
            />
          ) : (
            <>
              <ImageCanvas
                doc={doc}
                canPrev={currentIndex > 0}
                canNext={currentIndex < items.length - 1}
                onPrev={() => selectByIndex(currentIndex - 1)}
                onNext={() => selectByIndex(currentIndex + 1)}
                zoom={zoom}
                pan={pan}
                onZoomChange={(nextZ, nextP) => {
                  setZoom(nextZ);
                  if (nextP) setPan(nextP);
                  setZoomHudTick((t) => t + 1);
                }}
                onPanChange={setPan}
                onFitRequest={() => fitImageToViewport(doc.width, doc.height, true)}
                onToggleActualSize={toggleActualOrFit}
                cropActive={activeTab === "crop"}
                cropRect={cropRect}
                cropAspect={cropAspect}
                onCropChange={setCropRect}
                previewRotateAngle={activeTab === "crop" ? previewRotateAngle : 0}
                compareTag={compareTag}
                onApplyCompare={handleApplyCompare}
                onDiscardCompare={handleDiscardCompare}
                busyMessage={busyMessage}
                wheelBehavior={wheelBehavior}
                onFirstWheel={handleFirstWheel}
                zoomHudTick={zoomHudTick}
                showMatrixBackdrop={showMatrixBackdrop}
              />

              {/* 底部悬浮光学玻璃工具 Dock */}
              <FloatingDock
                doc={doc}
                theme={theme}
                showPixelPets={showPixelPets}
                activeTab={activeTab}
                showFilmstrip={showFilmstrip}
                isFullscreen={isFullscreen}
                onSelectTab={(t) => {
                  setActiveTab(t);
                  if (t !== "crop") setPreviewRotateAngle(0);
                }}
                onToggleFilmstrip={() => setShowFilmstrip((v) => !v)}
                onToggleFullscreen={toggleFullscreen}
                onZoomIn={() => stepZoom(1.25)}
                onZoomOut={() => stepZoom(1 / 1.25)}
                onFitWindow={() => fitImageToViewport(doc.width, doc.height, true)}
                onRotateLeft={() => handleRotate90(false)}
                onRotateRight={() => handleRotate90(true)}
                onFlipH={() => handleFlip(true)}
                onFlipV={() => handleFlip(false)}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onResetOriginal={handleResetOriginal}
              />
            </>
          )}

          {/* 拖拽覆盖提示框 */}
          {doc && isDraggingFile && (
            <div
              className="absolute inset-3 rounded-2xl border-2 border-dashed backdrop-blur-sm flex items-center justify-center z-50 pointer-events-none"
              style={{
                borderColor: "var(--brand)",
                background: "var(--bg-active)",
              }}
            >
              <div
                className="glass-modal px-6 py-3 rounded-2xl text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                松开鼠标即可打开新图片
              </div>
            </div>
          )}
        </div>

        {/* 按需滑出右侧专业面板 */}
        {doc && activeTab === "info" && (
          <InfoPanel
            doc={doc}
            info={exifInfo}
            loading={exifLoading}
            onRevealInExplorer={() => api.revealInExplorer(doc.path).catch(() => {})}
            onClose={() => setActiveTab("none")}
          />
        )}

        {doc && activeTab === "crop" && (
          <CropRotatePanel
            doc={doc}
            cropRect={cropRect}
            cropAspect={cropAspect}
            previewRotateAngle={previewRotateAngle}
            onSelectAspect={handleSelectCropAspect}
            onCropChange={setCropRect}
            onApplyCrop={handleApplyCrop}
            onResetCrop={() => {
              setCropAspect("free");
              setCropRect({ x: 0, y: 0, width: doc.width, height: doc.height });
            }}
            onPreviewAngleChange={setPreviewRotateAngle}
            onApplyFreeRotate={handleApplyFreeRotate}
            onRotate90={handleRotate90}
            onFlip={handleFlip}
            onClose={() => {
              setPreviewRotateAngle(0);
              setActiveTab("none");
            }}
          />
        )}

        {doc && activeTab === "resize" && (
          <ResizePanel
            doc={doc}
            onApplyResize={handleApplyResize}
            onClose={() => setActiveTab("none")}
          />
        )}

        {doc && activeTab === "enhance" && (
          <EnhancePanel
            doc={doc}
            aiStatus={aiStatus}
            onRunFastEnhance={handleRunFastEnhance}
            onRunAiUpscale={handleRunAiUpscale}
            onDownloadAiEngine={handleDownloadAiEngine}
            onClose={() => setActiveTab("none")}
          />
        )}

        {doc && activeTab === "export" && (
          <ExportPanel
            doc={doc}
            onExportSaveAs={handleExportSaveAs}
            onExportQuickCopy={handleExportQuickCopy}
            onOverwriteOriginal={handleOverwriteOriginal}
            onClose={() => setActiveTab("none")}
          />
        )}
      </div>

      {/* 底部可收起低内存胶片缩略图带 */}
      {doc && showFilmstrip && !isFullscreen && (
        <Filmstrip items={items} currentIndex={currentIndex} onSelect={selectByIndex} />
      )}

      {/* 快捷键速查模态弹窗 */}
      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}

      {/* 鼠标滚轮行为偏好选择弹窗（首次滚轮自动弹出） */}
      {wheelModalOpen && (
        <WheelModeModal
          isFirstTime={wheelModalFirstTime}
          currentMode={wheelBehavior}
          onSelect={handleSelectWheelBehavior}
          onClose={() => setWheelModalOpen(false)}
        />
      )}

      {/* Windows 默认看图程序与格式关联设置弹窗 */}
      {defaultAppOpen && (
        <DefaultAppModal
          status={defaultAppStatus}
          busy={defaultAppBusy}
          onRegisterAndOpenSettings={() => handleRegisterDefaultApp(true)}
          onRegisterOnly={() => handleRegisterDefaultApp(false)}
          onUnregister={handleUnregisterDefaultApp}
          onClose={() => setDefaultAppOpen(false)}
        />
      )}

      {/* 顶部悬浮语义轻提示 Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-12 left-1/2 px-4 py-2 rounded-xl text-xs font-medium z-50 glass-modal animate-toast-in"
          style={{
            borderColor:
              toast.tone === "error"
                ? "var(--danger)"
                : toast.tone === "success"
                ? "var(--success)"
                : "var(--border-accent)",
            color:
              toast.tone === "error"
                ? "var(--danger)"
                : toast.tone === "success"
                ? "var(--success)"
                : "var(--text-primary)",
          }}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
