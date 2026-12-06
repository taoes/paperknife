# Paperknife

跨平台 PDF 编辑器：像常规阅读器一样连续阅读，用水平分割线可视化切分页面，也支持整份文档按页码批量拆分。

界面采用 macOS 风格布局，基于 Electron + React + TypeScript 构建。

当前版本 **0.1.0** · [MIT](./LICENSE) · Node.js 18+（推荐 22）

## 功能

### 阅读

- 连续纵向滚动 + 懒渲染（页面接近视口时才交给 pdf.js 绘制），长文档流畅翻阅
- 缩放：右下角控件（缩小 / 比例 / 放大 / 适合宽度 / 适合页面）、⌘/Ctrl + 滚轮、触控板双指捏合
- 侧栏「缩略图 / 页面列表」双模式，文档可折叠，底部输入页码跳转
- 多文档标签页并行编辑

### 页面编辑

- 新建空文档、新增空白页、在某页后插入、复制、删除（至少保留一页）
- 右键拖动排序：按住右键上下拖动即可调整页序
- 跨文档复制 / 粘贴页：右键「复制到剪切板」，在目标文档右键「贴到此页之后」，或在文档右键「从剪切板粘贴」贴到文末；剪贴板保存的是当时的文档字节快照，源文档后续编辑不影响已复制的页
- 文档右键：在 Finder / 资源管理器中显示、复制完整路径

### 切分

- 可视化水平切分：点击添加分割线、拖动微调、双击删除；可切分并替换当前页，或导出为新 PDF
- 「分割」菜单：新增分割线、删除一条、清空；切分并替换当前页、导出当前页为新 PDF
- 整文档按页码分割：每 N 页生成一个 PDF（如 11 页按每 2 页拆成 6 份），批量导出到所选目录，文件名如 `扫描件_01_p1-2.pdf`
- 分割线以相对页高的比例表示，自动 clamp、去重并过滤过近的线（最小间距 0.02）

### 其他

- 打印（临时文件 + 隐藏窗口 + 系统打印对话框）
- 保存 / 另存为都会弹出系统保存对话框，不会静默覆盖原文件
- 关闭未保存文档时提示「保存并关闭 / 另存为后关闭 / 不保存并关闭 / 取消」
- 耗时操作显示全局遮罩，结果通过顶部通知反馈

## 技术栈

| 层 | 选型 |
| --- | --- |
| 桌面框架 | Electron 32 |
| 构建 | electron-vite 2 + Vite 5 |
| 界面 | React 18 + TypeScript 5 + Tailwind CSS 3 |
| 组件 | shadcn/ui 风格组件（Radix UI 原语） |
| 状态 | zustand |
| PDF | pdf-lib（编辑）+ pdfjs-dist（渲染） |

## 开发与脚本

环境：Node.js 18+（推荐 22）、npm。

```bash
npm install
npm run dev        # 开发模式
npm run typecheck  # 类型检查
npm run build      # 类型检查 + 构建到 out/
npm run preview    # 预览已构建产物
```

| 命令 | 实际执行 | 说明 |
| --- | --- | --- |
| `npm run dev` | `electron-vite dev` | 开发模式，渲染层支持 HMR |
| `npm run typecheck` | `tsc --noEmit` | 仅类型检查 |
| `npm run build` | `tsc --noEmit && electron-vite build` | 类型检查后构建到 `out/` |
| `npm run preview` | `electron-vite preview` | 预览已构建产物 |
| `npm run dist` | `electron-vite build && electron-builder --win` | Windows x64 安装包 |
| `npm run dist:mac` | `electron-vite build && electron-builder --mac` | macOS 安装包 |

## 打包

产物统一输出到 `dist/`，由 `electron-builder.yml` 配置：

- macOS：`dmg`，universal 架构（图标 `resources/icon.icns`）
- Windows：`nsis` 安装包 + `portable` 免安装版，x64（图标 `resources/icon.ico`）

```bash
npm run dist       # Windows x64：NSIS 安装包 + portable 版
npm run dist:mac   # macOS：universal dmg
```

> `dist` 脚本内固定为 `electron-builder --win`，打 macOS 包请用 `dist:mac`。`out/`、`dist/` 已在 `.gitignore` 中忽略。

## 自动发版

推送任意 tag 会触发 `.github/workflows/release-windows.yml`：

1. 在 `windows-latest` 上用 Node 22 安装依赖并做类型检查、构建
2. 从 tag（`v0.2.0` 或 `0.2.0`）同步版本号，非语义化 tag 沿用 `package.json` 版本
3. 用 electron-builder 构建 Windows x64 的 NSIS 与 portable 包
4. 产物上传为 workflow artifact，并创建对应 GitHub Release（自动生成 release notes）

```bash
git tag v0.1.0
git push origin v0.1.0
```

也可在 Actions 页面通过 `workflow_dispatch` 手动触发，便于验证配置。

## 目录结构

```
src/
├── main/                主进程：窗口、应用菜单、文件 / 打印 / shell IPC
├── preload/             contextBridge 安全桥接
├── shared/ipc.ts        三进程共享的 IPC 类型契约
└── renderer/src/
    ├── components/      UI（阅读器、侧栏、切分工作台、对话框…）
    ├── core/            pdfEngine（页面操作）+ splitter（切分算法）
    ├── hooks/           手势翻页、右键拖动排序
    ├── store/           zustand：文档 / 分割线 / 全局状态
    └── App.tsx          布局与菜单动作分发
resources/               应用图标（png / icns / ico）
.github/workflows/       Windows 自动发版 CI
```

## 架构与实现要点

- **分层与安全**：主进程负责窗口、原生菜单和所有系统能力；preload 通过 `contextBridge` 暴露 `window.paperknife`，接口定义在 `src/shared/ipc.ts`。窗口开启 `contextIsolation: true`、`nodeIntegration: false`、`webSecurity: true`。
- **编辑只在内存里发生**：页面操作仅更新内存中的 `Uint8Array`，不会写回原文件；文档带 `dirty` 标记，关闭时据此决定是否弹确认框。只有显式的保存 / 另存为 / 导出 / 按页码分割才会调用主进程写磁盘。
- **切分算法**（`core/splitter.ts`）：分割线用相对页高 `0~1` 表示（`0` 为页顶），`normalizeRatios` 做去重与最小间距过滤，`computeRanges` 由 `[0, ...lines, 1]` 两两配对生成区间。PDF 坐标系原点在左下、y 轴向上，故裁剪框 `lowerY = height * (1 - bottom)`。切分基于 `CropBox`，不栅格化，保留矢量内容。
- **页面重建**（`core/pdfEngine.ts`）：pdf-lib 没有 `insertPage` / `movePage`，插入、复制、删除、排序、跨文档粘贴都通过 `load → create → copyPages → save` 重建文档实现。
- **打印方案 A**（`main/index.ts` 的 `print:pdf`）：PDF 字节写成临时文件 → 隐藏窗口里的内置 PDF Viewer 加载 → `webContents.print()` 弹出系统打印对话框 → `finally` 中销毁窗口并清理临时文件。用户取消时返回 `false`，不算错误。
- **保存行为**：`savePdfPath` 每次都调用 `showSaveDialog`，因此「保存」也会弹对话框；「另存为」默认建议名为 `<原名> - 副本.pdf`。

## 快捷键

`⌘` 为 macOS，`Ctrl` 为 Windows / Linux。

| 快捷键 | 动作 |
| --- | --- |
| `⌘/Ctrl+N` | 新建空文档 |
| `⌘/Ctrl+O` | 打开 PDF（可多选） |
| `⌘/Ctrl+S` | 保存 |
| `Shift+⌘/Ctrl+S` | 另存为 |
| `⌘/Ctrl+P` | 打印 |
| `⌘/Ctrl+W` | 关闭文档 |
| `⌘/Ctrl+D` | 复制当前页 |
| `⌘/Ctrl+Shift+L` | 新增分割线 |
| `⌘/Ctrl+Shift+Backspace` | 删除一条分割线 |
| `⌘/Ctrl+Shift+P` | 按页码分割整个文档 |
| `⌘/Ctrl+Plus` / `⌘/Ctrl+-` | 放大 / 缩小 |

其余操作（切分并替换、导出新 PDF、视图切换、适合宽度 / 页面、翻页）见「分割」「视图」菜单或切分视图底部按钮。

## 已知限制

- 切分使用 PDF `CropBox`，属于显示层裁剪，导出文件体积不会因此减小；目前只支持水平分割线
- 加密 PDF 无法保证正常打开与渲染（打开失败会提示「文件损坏或已加密」）
- 应用菜单的撤销 / 重做为系统文本编辑角色，不作用于 PDF 编辑；目前没有文档级撤销栈
- 系统打印对话框在隐藏窗口上的行为、以及 Windows「在资源管理器中显示」仍需在 Windows 真机验证
- 每次页面编辑都会在内存中全量重建 PDF，页数越多越慢（部分操作逐页 `copyPages`）；优化清单见 [`待优化点.md`](./待优化点.md) 的 P1，打印待验证项见 P2
- 尚无自动化测试与自动更新机制

## 许可证

[MIT](./LICENSE) © 2026 Tao。第三方依赖各自遵循其原始许可证。
