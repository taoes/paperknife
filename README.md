# Paperknife

跨平台 PDF 编辑器：像常规阅读器一样连续阅读，用水平分割线可视化切分页面，也支持整份文档按页码批量拆分。

界面采用 macOS 风格布局，基于 Electron + React + TypeScript 构建。

## 功能

### 阅读

- 连续纵向滚动 + 懒渲染，长文档流畅翻阅
- 缩放：右下角控件（缩小 / 比例 / 放大 / 适合宽度 / 适合页面）、⌘/Ctrl + 滚轮、触控板双指捏合
- 侧栏「缩略图 / 页面列表」双模式，文档可折叠，底部输入页码跳转
- 多文档标签页并行编辑

### 页面编辑

- 新建空文档、新增空白页、在某页后插入、复制、删除
- 右键拖动排序：按住右键上下拖动即可调整页序
- 跨文档取页 / 贴页：右键「取走此页」，到目标文档右键「贴到此页之后」或「把取走的页贴到文末」
- 文档右键：在 Finder / 资源管理器中显示、复制完整路径

### 切分

- 可视化水平切分：点击添加分割线、拖动微调、双击删除；可切分并替换当前页，或导出为新 PDF
- 「分割」菜单：新增分割线、删除一条、清空；切分并替换当前页、导出当前页为新 PDF
- 整文档按页码分割：每 N 页生成一个 PDF（如 11 页按每 2 页拆成 6 份），批量导出到所选目录

### 其他

- 打印（调用系统打印对话框）
- 关闭未保存文档时提示「保存 / 另存为 / 不保存 / 取消」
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

## 开发

要求 Node.js 18+（推荐 22）。

```bash
npm install
npm run dev        # 开发模式
npm run typecheck  # 类型检查
npm run build      # 构建到 out/
```

## 打包

```bash
npm run dist       # Windows x64：NSIS 安装包 + portable 版
npm run dist:mac   # macOS：universal dmg
```

产物输出到 `dist/`。

## 自动发版

推送任意 tag 会触发 `.github/workflows/release-windows.yml`：

1. 在 `windows-latest` 上安装依赖并做类型检查、构建
2. 从 tag（`v0.2.0` 或 `0.2.0`）同步版本号，非语义化 tag 沿用 `package.json` 版本
3. 用 electron-builder 构建 Windows x64 的 NSIS 与 portable 包
4. 产物上传为 workflow artifact，并创建对应 GitHub Release

```bash
git tag v0.1.0
git push origin v0.1.0
```

也可在 Actions 页面手动触发，便于验证配置。

## 目录结构

```
src/
├── main/                主进程：窗口、应用菜单、文件 / 打印 / shell IPC
├── preload/             contextBridge 安全桥接
├── shared/ipc.ts        三进程共享的 IPC 类型
└── renderer/src/
    ├── components/      UI（阅读器、侧栏、切分工作台、对话框…）
    ├── core/            pdfEngine（页面操作）+ splitter（切分算法）
    ├── hooks/           手势翻页、右键拖动排序
    ├── store/           zustand：文档 / 分割线 / 全局状态
    └── App.tsx          布局与菜单动作分发
resources/               应用图标（png / icns / ico）
.github/workflows/       CI
```

## 已知限制

- 切分使用 PDF CropBox，属于显示层裁剪，导出文件体积不会因此减小
- 不支持加密 PDF
- 系统打印对话框、Windows「在资源管理器中显示」的行为需在 Windows 真机验证
- 每次页面编辑都会在内存中全量重建 PDF，大文档操作偏慢；优化清单见 [`待优化点.md`](./待优化点.md)

## License

[MIT](./LICENSE)
