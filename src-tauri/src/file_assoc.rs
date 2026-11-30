//! Windows 文件格式关联与“默认应用”官方规范注册模块
//!
//! 遵循 Microsoft Windows 10 / 11 `RegisteredApplications` + `Capabilities` + `OpenWithProgids`
//! 规范，完全在当前用户 `HKCU` 下完成注册（免 UAC 管理员权限），并调用 `SHChangeNotify`
//! 即时刷新资源管理器缓存，支持一键直达 Windows “默认应用 → PicView” 设置页。

use serde::{Deserialize, Serialize};

/// 注册至 Windows 默认应用体系的 18 种受支持图片扩展名
pub const ASSOCIABLE_EXTENSIONS: &[&str] = &[
    ".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif", ".bmp", ".ico", ".tif", ".tiff", ".tga",
    ".qoi", ".hdr", ".exr", ".svg", ".psd", ".pnm", ".ppm",
];

/// 前端展示的默认应用注册状态
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileAssocStatus {
    pub registered: bool,
    pub registered_exe: Option<String>,
    pub current_exe: String,
    pub extensions: Vec<String>,
}

#[cfg(target_os = "windows")]
mod win_reg {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::path::Path;
    use std::ptr;

    type HKEY = isize;
    const HKEY_CURRENT_USER: HKEY = -2147483647isize; // 0x80000001
    const KEY_WRITE: u32 = 0x20006;
    const KEY_READ: u32 = 0x20019;
    const REG_SZ: u32 = 1;
    const ERROR_SUCCESS: i32 = 0;

    const SHCNE_ASSOCCHANGED: i32 = 0x08000000;
    const SHCNF_IDLIST: u32 = 0x0000;

    #[link(name = "advapi32")]
    extern "system" {
        fn RegCreateKeyExW(
            hkey: HKEY,
            subkey: *const u16,
            reserved: u32,
            class: *const u16,
            options: u32,
            sam_desired: u32,
            security_attributes: *const core::ffi::c_void,
            phk_result: *mut HKEY,
            disposition: *mut u32,
        ) -> i32;

        fn RegOpenKeyExW(
            hkey: HKEY,
            subkey: *const u16,
            options: u32,
            sam_desired: u32,
            phk_result: *mut HKEY,
        ) -> i32;

        fn RegSetValueExW(
            hkey: HKEY,
            value_name: *const u16,
            reserved: u32,
            val_type: u32,
            data: *const u8,
            cb_data: u32,
        ) -> i32;

        fn RegQueryValueExW(
            hkey: HKEY,
            value_name: *const u16,
            reserved: *mut u32,
            val_type: *mut u32,
            data: *mut u8,
            cb_data: *mut u32,
        ) -> i32;

        fn RegDeleteValueW(hkey: HKEY, value_name: *const u16) -> i32;
        fn RegDeleteTreeW(hkey: HKEY, subkey: *const u16) -> i32;
        fn RegCloseKey(hkey: HKEY) -> i32;
    }

    #[link(name = "shell32")]
    extern "system" {
        fn SHChangeNotify(
            event_id: i32,
            flags: u32,
            item1: *const core::ffi::c_void,
            item2: *const core::ffi::c_void,
        );

        fn ShellExecuteW(
            hwnd: isize,
            operation: *const u16,
            file: *const u16,
            parameters: *const u16,
            directory: *const u16,
            show_cmd: i32,
        ) -> isize;
    }

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(Some(0)).collect()
    }

    fn set_hkcu_sz(subkey: &str, name: Option<&str>, value: &str) -> Result<(), String> {
        let sub_w = to_wide(subkey);
        let mut hkey: HKEY = 0;
        let status = unsafe {
            RegCreateKeyExW(
                HKEY_CURRENT_USER,
                sub_w.as_ptr(),
                0,
                ptr::null(),
                0,
                KEY_WRITE,
                ptr::null(),
                &mut hkey,
                ptr::null_mut(),
            )
        };
        if status != ERROR_SUCCESS {
            return Err(format!("创建注册表键失败 ({subkey}): 错误码 {status}"));
        }

        let name_w = name.map(to_wide);
        let val_w = to_wide(value);
        let cb_data = (val_w.len() * 2) as u32;
        let set_status = unsafe {
            RegSetValueExW(
                hkey,
                name_w.as_ref().map_or(ptr::null(), |v| v.as_ptr()),
                0,
                REG_SZ,
                val_w.as_ptr() as *const u8,
                cb_data,
            )
        };
        unsafe { RegCloseKey(hkey) };

        if set_status != ERROR_SUCCESS {
            return Err(format!("写入注册表值失败 ({subkey}): 错误码 {set_status}"));
        }
        Ok(())
    }

    pub fn query_hkcu_sz(subkey: &str, name: Option<&str>) -> Option<String> {
        let sub_w = to_wide(subkey);
        let mut hkey: HKEY = 0;
        let open = unsafe {
            RegOpenKeyExW(HKEY_CURRENT_USER, sub_w.as_ptr(), 0, KEY_READ, &mut hkey)
        };
        if open != ERROR_SUCCESS {
            return None;
        }
        let name_w = name.map(to_wide);
        let mut val_type: u32 = 0;
        let mut cb_data: u32 = 0;
        let q1 = unsafe {
            RegQueryValueExW(
                hkey,
                name_w.as_ref().map_or(ptr::null(), |v| v.as_ptr()),
                ptr::null_mut(),
                &mut val_type,
                ptr::null_mut(),
                &mut cb_data,
            )
        };
        if q1 != ERROR_SUCCESS || cb_data == 0 {
            unsafe { RegCloseKey(hkey) };
            return None;
        }
        let mut buf = vec![0u16; (cb_data as usize + 1) / 2];
        let q2 = unsafe {
            RegQueryValueExW(
                hkey,
                name_w.as_ref().map_or(ptr::null(), |v| v.as_ptr()),
                ptr::null_mut(),
                &mut val_type,
                buf.as_mut_ptr() as *mut u8,
                &mut cb_data,
            )
        };
        unsafe { RegCloseKey(hkey) };
        if q2 != ERROR_SUCCESS {
            return None;
        }
        while buf.last() == Some(&0) {
            buf.pop();
        }
        Some(String::from_utf16_lossy(&buf))
    }

    fn delete_hkcu_tree(subkey: &str) {
        let sub_w = to_wide(subkey);
        unsafe {
            let _ = RegDeleteTreeW(HKEY_CURRENT_USER, sub_w.as_ptr());
        }
    }

    fn delete_hkcu_value(subkey: &str, value_name: &str) {
        let sub_w = to_wide(subkey);
        let mut hkey: HKEY = 0;
        let open = unsafe {
            RegOpenKeyExW(HKEY_CURRENT_USER, sub_w.as_ptr(), 0, KEY_WRITE, &mut hkey)
        };
        if open == ERROR_SUCCESS {
            let val_w = to_wide(value_name);
            unsafe {
                let _ = RegDeleteValueW(hkey, val_w.as_ptr());
                RegCloseKey(hkey);
            }
        }
    }

    pub fn notify_shell_assoc_changed() {
        unsafe {
            SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, ptr::null(), ptr::null());
        }
    }

    /// 写入全部 Windows 默认应用与右键“打开方式”关联
    pub fn register_for_exe(exe_path: &Path) -> Result<(), String> {
        let exe_str = exe_path.to_string_lossy();
        let exe_name = exe_path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("picview.exe");
        let icon_val = format!("\"{exe_str}\",0");
        let open_cmd = format!("\"{exe_str}\" \"%1\"");

        // 1. 注册 ProgID: PicView.Image
        set_hkcu_sz("Software\\Classes\\PicView.Image", None, "PicView 图像")?;
        set_hkcu_sz(
            "Software\\Classes\\PicView.Image",
            Some("FriendlyTypeName"),
            "PicView 图像",
        )?;
        set_hkcu_sz("Software\\Classes\\PicView.Image\\DefaultIcon", None, &icon_val)?;
        set_hkcu_sz(
            "Software\\Classes\\PicView.Image\\shell\\open",
            Some("FriendlyAppName"),
            "PicView",
        )?;
        set_hkcu_sz(
            "Software\\Classes\\PicView.Image\\shell\\open\\command",
            None,
            &open_cmd,
        )?;

        // 2. 注册 Applications\picview.exe（右键“打开方式”候选列表）
        let app_key = format!("Software\\Classes\\Applications\\{exe_name}");
        set_hkcu_sz(&app_key, Some("FriendlyAppName"), "PicView")?;
        set_hkcu_sz(&format!("{app_key}\\DefaultIcon"), None, &icon_val)?;
        set_hkcu_sz(&format!("{app_key}\\shell\\open\\command"), None, &open_cmd)?;

        // 3. 注册 Windows 10/11 默认应用 Capabilities
        set_hkcu_sz(
            "Software\\PicView\\Capabilities",
            Some("ApplicationName"),
            "PicView",
        )?;
        set_hkcu_sz(
            "Software\\PicView\\Capabilities",
            Some("ApplicationDescription"),
            "轻量化、低内存、高性能现代看图与 AI 高清精修软件",
        )?;
        set_hkcu_sz(
            "Software\\PicView\\Capabilities",
            Some("ApplicationIcon"),
            &icon_val,
        )?;

        // 4. 逐一注册全部 18 种支持的图片扩展名
        for ext in super::ASSOCIABLE_EXTENSIONS {
            set_hkcu_sz(
                "Software\\PicView\\Capabilities\\FileAssociations",
                Some(ext),
                "PicView.Image",
            )?;
            set_hkcu_sz(
                &format!("{app_key}\\SupportedTypes"),
                Some(ext),
                "",
            )?;
            set_hkcu_sz(
                &format!("Software\\Classes\\{ext}\\OpenWithProgids"),
                Some("PicView.Image"),
                "",
            )?;
        }

        // 5. 挂载至系统 RegisteredApplications，使其出现在 Windows “设置 -> 默认应用”
        set_hkcu_sz(
            "Software\\RegisteredApplications",
            Some("PicView"),
            "Software\\PicView\\Capabilities",
        )?;

        notify_shell_assoc_changed();
        Ok(())
    }

    /// 彻底清理 PicView 在当前用户下的全部默认应用注册表项
    pub fn unregister_all(exe_path: &Path) {
        let exe_name = exe_path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("picview.exe");

        delete_hkcu_value("Software\\RegisteredApplications", "PicView");
        delete_hkcu_tree("Software\\PicView");
        delete_hkcu_tree("Software\\Classes\\PicView.Image");
        delete_hkcu_tree(&format!("Software\\Classes\\Applications\\{exe_name}"));

        for ext in super::ASSOCIABLE_EXTENSIONS {
            delete_hkcu_value(
                &format!("Software\\Classes\\{ext}\\OpenWithProgids"),
                "PicView.Image",
            );
        }
        notify_shell_assoc_changed();
    }

    /// 调起 Windows 11/10 原生“默认应用”系统设置页（直达 PicView 专属格式勾选页）
    pub fn open_windows_default_apps_settings() -> Result<(), String> {
        let op = to_wide("open");
        // Windows 11 支持直达特定已注册用户的默认应用页面；Win10 会平滑落在默认应用页
        let target = to_wide("ms-settings:defaultapps?registeredAppUser=PicView");
        let res = unsafe {
            ShellExecuteW(0, op.as_ptr(), target.as_ptr(), ptr::null(), ptr::null(), 1)
        };
        if res <= 32 {
            // 降级打开通用默认应用页
            let fallback = to_wide("ms-settings:defaultapps");
            let res2 = unsafe {
                ShellExecuteW(0, op.as_ptr(), fallback.as_ptr(), ptr::null(), ptr::null(), 1)
            };
            if res2 <= 32 {
                return Err(format!("无法打开 Windows 默认应用设置页 (错误码 {res2})"));
            }
        }
        Ok(())
    }
}

/// 查询当前系统中的 PicView 默认应用注册状态
pub fn get_file_assoc_status() -> FileAssocStatus {
    let current_exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    #[cfg(target_os = "windows")]
    let (registered, registered_exe) = {
        let has_reg =
            win_reg::query_hkcu_sz("Software\\RegisteredApplications", Some("PicView")).is_some();
        let cmd =
            win_reg::query_hkcu_sz("Software\\Classes\\PicView.Image\\shell\\open\\command", None);
        let parsed_exe = cmd.map(|c| {
            c.trim()
                .trim_start_matches('"')
                .split('"')
                .next()
                .unwrap_or("")
                .to_string()
        });
        (has_reg && parsed_exe.is_some(), parsed_exe)
    };

    #[cfg(not(target_os = "windows"))]
    let (registered, registered_exe) = (false, None);

    FileAssocStatus {
        registered,
        registered_exe,
        current_exe,
        extensions: ASSOCIABLE_EXTENSIONS
            .iter()
            .map(|s| (*s).to_string())
            .collect(),
    }
}

/// 注册文件关联（可选随后直接打开 Windows 默认应用设置页）
pub fn register_file_associations(open_settings: bool) -> Result<FileAssocStatus, String> {
    let exe = std::env::current_exe().map_err(|e| format!("获取当前程序路径失败: {e}"))?;
    #[cfg(target_os = "windows")]
    {
        win_reg::register_for_exe(&exe)?;
        if open_settings {
            win_reg::open_windows_default_apps_settings()?;
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = (exe, open_settings);

    Ok(get_file_assoc_status())
}

/// 取消全部文件格式关联
pub fn unregister_file_associations() -> Result<FileAssocStatus, String> {
    let exe = std::env::current_exe().map_err(|e| format!("获取当前程序路径失败: {e}"))?;
    #[cfg(target_os = "windows")]
    {
        win_reg::unregister_all(&exe);
    }
    #[cfg(not(target_os = "windows"))]
    let _ = exe;

    Ok(get_file_assoc_status())
}
