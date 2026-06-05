# Picture Process

桌面图片批处理工具，基于 React、Vite 和 Tauri 2 构建。

## 环境要求

- Node.js 20 或更高版本
- npm
- Rust stable toolchain
- Tauri 2 所需系统依赖

macOS 打包需要安装 Xcode Command Line Tools：

```bash
xcode-select --install
```

## 安装依赖

在项目根目录执行：

```bash
npm install
```

## 本地开发

启动 Tauri 开发模式：

```bash
npm run tauri -- dev
```

该命令会先运行 Vite 开发服务，再打开 Tauri 桌面窗口。

## 打包客户端

在项目根目录执行：

```bash
npm run build:mac
```

打包流程会自动执行：

1. `npm run build`：编译前端并输出到 `dist/`
2. `tauri build`：使用 `src-tauri/tauri.conf.json` 配置生成客户端安装包

## 打包产物位置

macOS 打包完成后，常见产物位于：

```text
src-tauri/target/release/bundle/macos/
src-tauri/target/release/bundle/dmg/
```

其中：

- `.app` 文件可直接运行
- `.dmg` 文件用于分发安装

## PDF 导入依赖

PDF 导入会先按页渲染为 PNG，再放入同一个图片批次。

macOS 使用系统 PDFKit 渲染，无需额外安装依赖。

Windows 使用 Poppler 的 `pdftoppm.exe` 渲染。可任选一种方式准备：

1. 安装 Poppler，并将包含 `pdftoppm.exe` 的目录加入系统 `PATH`
2. 打包前将 Poppler 的 `pdftoppm.exe` 和相关 `.dll` 文件放入：

```text
src-tauri/resources/poppler/
```

项目已在 `src-tauri/tauri.conf.json` 中配置 `resources/**/*`，打包时会把该目录带入客户端。运行时会依次从应用资源目录、可执行文件同级目录和系统 `PATH` 中查找 `pdftoppm`。

## 常用检查命令

只构建前端：

```bash
npm run build
```

检查 Rust/Tauri 后端：

```bash
cargo check --manifest-path src-tauri/Cargo.toml
```

如果当前网络环境无法访问 crates.io，但依赖已经下载过，可以使用离线检查：

```bash
cargo check --manifest-path src-tauri/Cargo.toml --offline
```
