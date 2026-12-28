<div align="center">

<img src="assets/logo.svg" width="84" height="84" alt="PrismPet Logo" />

# PrismPet for Antigravity

**4-AI Full-Window Pixel Desktop Pets Built Exclusively for Google Antigravity Desktop (macOS · Windows · Linux)**

Zero `app.asar` patches · Zero runtime npm dependencies · Native Antigravity UI untouched · 60Hz–480Hz+ smooth roaming

[**Releases**](https://github.com/2018742610-ui/prismpet/releases) · [**PrismPet for Obsidian Prism (Full Theme Suite)**](https://github.com/2018742610-ui/prismpet-for-obsidian-prism) · [**License (GPL-3.0)**](./LICENSE) · [**Attribution (NOTICE)**](./NOTICE)

</div>

> **Compatibility / 适用环境说明**
>
> Designed **exclusively for Google Antigravity Desktop** (**macOS / Windows / Linux**, requires Node.js `>= 22.0.0`). Not compatible with VS Code, Cursor, Windsurf, or web browsers.
> **本插件专为 Google Antigravity 桌面客户端开发**（支持 macOS / Windows / Linux，需 Node.js `>= 22.0.0`），暂不适配 VS Code、Cursor、Windsurf 或网页端。*Unofficial community plugin — not affiliated with or endorsed by Google LLC.*

---

## Highlights / 核心特性

- **Pure & Lightweight (`~178 KB`)**：纯桌宠独立插件，不依赖 `obsidian-prism`，不修改 Antigravity 原生主题与侧边栏，零第三方 npm 依赖（仅需 Node.js `>= 22.0.0`）。
- **4-AI Pixel Squad (34+ Poses, 0 Text Bubbles)**：内置完整 3px 像素图集与 11 款昼夜小蜡烛/摆件——**Claude 橙蟹**、**Gemini 紫猫**、**GPT 白龙**、**DeepSeek 蓝鲸**，零文字对话气泡，100% 纯肢体语言与微表情。
- **Full-Window 2D Physics & 60–480Hz+ Smooth Engine**：三栏文字行跳跃、有界 BFS 6 步寻路、圆角多输入框果冻压缩回弹、三段高度自适应爬升、零瞬移跑酷召回、聊天图片合影融图、设置弹窗实时遮挡、全屏模糊大图后台漫游、O(V) 树记忆化裁剪与零 GC 热路径。
- **Floating Mini Console (`0 innerHTML`, Shadow DOM)**：右键点输入框右侧小蜡烛，或按 **`Option + Shift + P`**（Windows/Linux：**`Alt + Shift + P`**）弹出极简磨砂玻璃控制台，支持四宠开关、远程摸头/投喂、活跃度切换、摆件切换与可选本机 Ollama 语义大脑。
- **Automatic Coexistence Guard**：如果同一台电脑已安装完整版 [PrismPet for Obsidian Prism](https://github.com/2018742610-ui/prismpet-for-obsidian-prism)，本插件会自动检测并优雅让位，绝不出现重复桌宠。

> **Looking for the full Smoked Obsidian themes, Prism Dock, wallpapers, telemetry & thought translator bundle?**
> Check out [**PrismPet for Obsidian Prism**](https://github.com/2018742610-ui/prismpet-for-obsidian-prism).

---

## Quick Install / 快速安装（macOS · Windows · Linux）

Requires **Node.js `>= 22.0.0`** and **Google Antigravity**.

```bash
git clone https://github.com/2018742610-ui/prismpet.git
cd prismpet
npm run install:plugin
```

- **macOS**：安装到 `~/.gemini/config/prismpet/`，生成无损一键启动器 `~/Applications/Antigravity PrismPet.app`（不改动 `/Applications/Antigravity.app`），并后台启动轻量守护进程。
- **Windows**：安装到 `%USERPROFILE%\.gemini\config\prismpet\`，在桌面生成无损启动器 `Antigravity PrismPet.cmd`（零杀毒红线），并静默启动后台守护进程。
- **Linux**：安装到 `~/.gemini/config/prismpet/`，在 `~/.local/share/applications/antigravity-prismpet.desktop` 生成用户级 `.desktop` 启动器（无需 `sudo`）。

### CLI Commands / 常用命令

```bash
npm run status             # 查看守护进程与 Antigravity 连接状态
npm run stop               # 停止后台守护进程
npm run start              # 启动后台守护进程
npm run uninstall:plugin   # 卸载插件（保留 config.json；加 -- --purge 连配置一起清空）
npm test                   # 运行自动化测试套
npm run pack:release       # 打包三端 .zip 与 Linux .tar.gz 发布包
```

### Shortcuts / 快捷键

- **`Option + Shift + M`**（macOS） / **`Alt + Shift + M`**（Win/Linux）或 **左键单击小蜡烛** / **双击输入框空白边缘**：一键召回集合 / 释放自由漫游
- **`Option + Shift + P`**（macOS） / **`Alt + Shift + P`**（Win/Linux）或 **右键单击小蜡烛**：打开 / 收起悬浮迷你控制台

---

## License & Upstream Attribution

Licensed under **[GNU General Public License v3.0 (`GPL-3.0-only`)](./LICENSE)**.
Pixel-art mascot atlas and Antigravity CDP protocol heritage are derived from **[Obsidian Prism](https://github.com/RMvdesi/obsidian-prism)** (`v1.1.0-beta.6`, by `@RMvdesi`). See [`NOTICE`](./NOTICE) for full attribution and non-affiliation notice.
