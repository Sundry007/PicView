; ============================================================================
; PicView 标准 Windows 安装程序脚本 (Inno Setup 6)
; 支持：自定义安装目录、开始菜单/桌面快捷方式、18 种图片格式官方默认应用注册、
;       安装后一键直达 Windows 默认应用勾选页、标准卸载及注册表自动清理
; ============================================================================

#define MyAppName "PicView"
#define MyAppVersion "1.1.0"
#define MyAppPublisher "PicView Studio"
#define MyAppExeName "picview.exe"
#define MyAppProgId "PicView.Image"
#define MyAppAssocName "PicView 图像"

[Setup]
AppId={{8E3F5C1A-4D7B-4B9E-9A21-7D6C8F4B2026}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
; 默认按当前用户免 UAC 安装，同时允许用户在向导中切换为“为所有用户安装”
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\release
OutputBaseFilename=PicView-Setup-{#MyAppVersion}-x64
SetupIconFile=..\src-tauri\icons\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName} {#MyAppVersion}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
; 通知 Windows Shell 立即刷新文件关联图标与默认应用列表
ChangesAssociations=yes
; 安装覆盖更新前自动提示关闭正在运行的 PicView
CloseApplications=force
RestartApplications=no

[Languages]
Name: "chinesesimp"; MessagesFile: "ChineseSimplified.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "创建桌面快捷方式(&D)"; GroupDescription: "附加任务:"
Name: "fileassoc"; Description: "注册 18 种主流与专业图片格式关联（允许设为 Windows 默认看图程序）"; GroupDescription: "系统集成:"

[Files]
; 主程序与 WebView2 加载器
Source: "..\release\PicView\picview.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\release\PicView\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion
; 内置本地 Real-ESRGAN Vulkan GPU AI 超分引擎与精选模型（支持 RTX/AMD/Intel GPU 离线变高清）
Source: "..\release\PicView\ai-engine\*"; DestDir: "{app}\ai-engine"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Comment: "轻量化高性能现代看图与 AI 精修软件"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon; Comment: "轻量化高性能现代看图与 AI 精修软件"

; ============================================================================
; Windows 10 / 11 官方 RegisteredApplications + Capabilities + OpenWithProgids 注册
; Root: HKA 自动适配当前用户 (HKCU) 或所有用户 (HKLM)，卸载时自动彻底清除
; ============================================================================
[Registry]
; 1. ProgID 定义
Root: HKA; Subkey: "Software\Classes\{#MyAppProgId}"; ValueType: string; ValueName: ""; ValueData: "{#MyAppAssocName}"; Tasks: fileassoc; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\{#MyAppProgId}"; ValueType: string; ValueName: "FriendlyTypeName"; ValueData: "{#MyAppAssocName}"; Tasks: fileassoc
Root: HKA; Subkey: "Software\Classes\{#MyAppProgId}\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\{#MyAppExeName}"",0"; Tasks: fileassoc
Root: HKA; Subkey: "Software\Classes\{#MyAppProgId}\shell\open"; ValueType: string; ValueName: "FriendlyAppName"; ValueData: "{#MyAppName}"; Tasks: fileassoc
Root: HKA; Subkey: "Software\Classes\{#MyAppProgId}\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#MyAppExeName}"" ""%1"""; Tasks: fileassoc

; 2. Applications\picview.exe（右键“打开方式”标准入口）
Root: HKA; Subkey: "Software\Classes\Applications\{#MyAppExeName}"; ValueType: string; ValueName: "FriendlyAppName"; ValueData: "{#MyAppName}"; Tasks: fileassoc; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\Applications\{#MyAppExeName}\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\{#MyAppExeName}"",0"; Tasks: fileassoc
Root: HKA; Subkey: "Software\Classes\Applications\{#MyAppExeName}\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#MyAppExeName}"" ""%1"""; Tasks: fileassoc

; 3. Windows 默认应用 Capabilities 注册（使 PicView 完整出现在“设置 -> 默认应用”中）
Root: HKA; Subkey: "Software\{#MyAppName}\Capabilities"; ValueType: string; ValueName: "ApplicationName"; ValueData: "{#MyAppName}"; Tasks: fileassoc; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\{#MyAppName}\Capabilities"; ValueType: string; ValueName: "ApplicationDescription"; ValueData: "轻量化、低内存、高性能现代看图与 AI 高清精修软件"; Tasks: fileassoc
Root: HKA; Subkey: "Software\{#MyAppName}\Capabilities"; ValueType: string; ValueName: "ApplicationIcon"; ValueData: """{app}\{#MyAppExeName}"",0"; Tasks: fileassoc
Root: HKA; Subkey: "Software\RegisteredApplications"; ValueType: string; ValueName: "{#MyAppName}"; ValueData: "Software\{#MyAppName}\Capabilities"; Tasks: fileassoc; Flags: uninsdeletevalue

; 4. 逐一注册全部 18 种支持格式（Capabilities\FileAssociations + SupportedTypes + OpenWithProgids）
#define RegExt(str Ext) \
  "Root: HKA; Subkey: ""Software\" + MyAppName + "\Capabilities\FileAssociations""; ValueType: string; ValueName: """ + Ext + """; ValueData: """ + MyAppProgId + """; Tasks: fileassoc" + NewLine + \
  "Root: HKA; Subkey: ""Software\Classes\Applications\" + MyAppExeName + "\SupportedTypes""; ValueType: string; ValueName: """ + Ext + """; ValueData: """"; Tasks: fileassoc" + NewLine + \
  "Root: HKA; Subkey: ""Software\Classes\" + Ext + "\OpenWithProgids""; ValueType: string; ValueName: """ + MyAppProgId + """; ValueData: """"; Tasks: fileassoc; Flags: uninsdeletevalue"

#emit RegExt(".jpg")
#emit RegExt(".jpeg")
#emit RegExt(".png")
#emit RegExt(".webp")
#emit RegExt(".avif")
#emit RegExt(".gif")
#emit RegExt(".bmp")
#emit RegExt(".ico")
#emit RegExt(".tif")
#emit RegExt(".tiff")
#emit RegExt(".tga")
#emit RegExt(".qoi")
#emit RegExt(".hdr")
#emit RegExt(".exr")
#emit RegExt(".svg")
#emit RegExt(".psd")
#emit RegExt(".pnm")
#emit RegExt(".ppm")

[Run]
; 安装完成后提供一键打开 Windows “默认应用 -> PicView” 勾选页，方便立即设为默认看图程序
Filename: "ms-settings:defaultapps?registeredAppUser=PicView"; Description: "打开 Windows「默认应用」设置，将 PicView 设为默认图片查看器"; Tasks: fileassoc; Flags: shellexec postinstall skipifsilent unchecked
Filename: "{app}\{#MyAppExeName}"; Description: "立即启动 {#MyAppName}"; Flags: nowait postinstall skipifsilent
