# GitHub Copilot 桌面端中文汉化 (copilot-desktop-zh)

> 非官方汉化补丁 · 运行时注入 · 不动应用本体 · 升级不失效

![预览](最终效果截图.png)

## 这是什么

给 **GitHub Copilot 桌面版** (Tauri + WebView2 架构) 提供中文界面的运行时汉化。

> ⚠️ **背景**:该应用没有内置中文,也没有语言文件/插件机制(二进制中无 zh-CN 字符串、
> 无 i18next、无 locales 加载逻辑,界面文案硬编码在 exe 里)。因此唯一的汉化方式是
> 通过 WebView2 调试端口做**运行时注入** —— 本项目即为此实现。

## 特性

- **不动应用本体**:不修改 github.exe,应用升级不受影响;
- **界面文案全覆盖**:侧边栏 / 主页 / 聊天 / 设置 / 自动化 / 命令面板 / 快捷键 / 弹窗 / 属性提示等(字典 980+ 条 + 动态模式);
- **实时生效**:页面内 MutationObserver + 3 秒轮询兜底,React 重渲染 / 刷新后自动重新应用;
- **不误翻内容**:AI 回复、代码块、技能名、会话标题、用户名等用户内容不会被翻译;
- **字典可扩展**:编辑 `dictionary.json` 保存即生效,无需重启。

## 环境要求

- Windows + GitHub Copilot 桌面版 (v1.1.x ~ v1.7.x 均支持);
- **Node.js** (>= 18,用于运行注入器): https://nodejs.org
- Windows **PowerShell 5.1+**(启动器配置调试策略用,系统自带)。

## 使用方法

1. 把整个文件夹放到任意位置(例如 `H:\copilot\GitHub Copilot\copilot-zh`);
2. 双击 **`启动 GitHub Copilot 中文版.cmd`** —— 会以调试模式启动 Copilot 并运行注入器;
3. 应用界面即为中文。命令行窗口保持打开(注入器在运行),关闭窗口 = 停止实时汉化。

> ⚠️ **注意**:必须用这个启动器打开应用才是中文;直接点官方图标启动的仍是英文。
>
> ℹ️ **v1.7+ 首次启动会弹出 UAC 授权窗口**(仅首次/策略缺失时),点「是」即可。原因见下方「新版适配说明」。

## 工作原理

1. 启动器通过 `setup-cdp-policy.ps1` 写入 HKLM 调试策略 `--remote-debugging-port`,为 WebView2 打开 CDP 端口;
   - 同时保留 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` 环境变量作为非提权环境的兜底;
   - 启动器会自动查找 `github.exe`(常见安装路径 / 上级目录 / 自定义 `COPILOT_GITHUB_EXE`)。
2. 注入器 (`inject.js`) 通过 CDP 连接页面 (`http://tauri.localhost`),把字典注入页面:
   - 精确匹配文本节点 → 替换为中文;
   - 同步翻译 placeholder / aria-label / title / alt;
   - 正则模式处理动态文案(如 `9% used` → `$1% 已使用`);
   - 整句机制处理被拆分的文本节点;
   - 跳过代码块 / 输入框 / 用户内容。

## 自定义翻译

编辑 `dictionary.json`:

| 区块 | 作用 | 示例 |
|---|---|---|
| `texts` | 精确文本替换 | `"Home": "主页"` |
| `textPatterns` | 文本正则替换 | `["^(\\d+)% used$", "$1% 已使用", ""]` |
| `attrs` | 属性精确替换 | `"Command palette": "命令面板"` |
| `attrPatterns` | 属性正则替换 | `["^Open user menu for (.+)$", "打开 $1 的用户菜单", ""]` |
| `wholeElements` | 整句(多文本节点)替换 | `"Chat: New chat": "聊天: 新建聊天"` |

保存后注入器会在 3 秒内自动重新读取并应用。

## 新版适配说明 (v1.7+, 重要)

从 Copilot 桌面版 v1.7 起,`github.exe` 以**管理员权限(高完整性级别)**运行。微软 WebView2 明确规定:
当宿主进程提权时,会**忽略** `WEBVIEW2_*` 环境变量和 `HKCU` 注册表策略里设置的浏览器调试参数,
只遵守 `HKLM` 策略。因此旧版启动器里那句 `set WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=...` 不再生效,
CDP 端口 9222 打不开,注入器连不上页面 —— 这就是「改了路径却没汉化」的根本原因。

本项目现在的处理方式:

- 启动器调用 `setup-cdp-policy.ps1` 检测并在需要时**自动写入 HKLM 策略**
  `--remote-debugging-port=<端口> --remote-allow-origins=*`(写 HKLM 需要管理员权限,会弹一次 UAC,点「是」即可,之后无需重复);
- 同时保留环境变量作为非提权场景的兜底;
- 注入器会注入所有 page 目标(主窗口 + 画布页),兼容新版多页面结构。

参考微软文档: https://learn.microsoft.com/zh-cn/microsoft-edge/webview2/concepts/security (「对于提升的主机应用,请使用适当的替代标志」)。

**自定义端口**:默认 9222。如被占用,启动时设置环境变量 `COPILOT_CDP_PORT=9333` 即可,启动器与注入器会自动同步。

**恢复官方原版 / 卸载**:停止启动器后,以管理员身份运行
`powershell -ExecutionPolicy Bypass -File setup-cdp-policy.ps1 -Action disable` 清除 HKLM 策略即可。

## 文件结构

```
copilot-zh/
├── 启动 GitHub Copilot 中文版.cmd   # 一键启动器(配置调试策略 → 启动应用 → 运行注入器)
├── setup-cdp-policy.ps1             # 配置/检测/清除 HKLM WebView2 调试策略(新版必需)
├── inject.js                        # CDP 注入器(Node.js,每次轮询重读字典)
├── dictionary.json                  # 翻译字典(文本/属性/正则/整句)
├── cdp-eval.js                      # 调试工具(对页面执行任意 JS 表达式)
├── README.md
├── LICENSE                          # MIT
└── 最终效果截图.png                  # 效果预览
```

## 已知限制

- 图标 / 图片内嵌的英文无法翻译;
- 未收录的动态拼接文案会保留英文(可自行补充字典);
- 调试端口 9222 仅供本机访问;如与其他调试器冲突,设置 `COPILOT_CDP_PORT` 环境变量即可(见上);
- 汉化是运行时注入,关闭注入器或刷新页面后恢复英文(重新打开启动器即恢复中文)。

## 免责声明

本项目是**非官方**社区汉化,与 GitHub 公司无关。仅供学习交流使用,请遵守 GitHub Copilot 服务条款。

## License

MIT