# 第三方声明

轻悬幕的项目代码采用 [MIT 许可证](LICENSE)。下列组件及字体分别沿用原作者的许可。复制或分发时请保留相应的版权、许可及免责说明。

## 代码来源

轻悬幕的画布、快捷键、保存退出和 Windows 桌面事件处理包含来自 Desktop Pet 的代码。原作者的完整版权声明如下。

> Copyright (c) 2026 Desktop Pet Contributors

这些代码与轻悬幕的项目代码均使用 [MIT 许可证](LICENSE)。复制或分发软件及其实质性部分时，请同时保留两行版权声明和完整的许可文本。

桌面便签的窗口管理和鼠标操作沿用项目作者的 DesktopTagPrototype 原型，相关源码位于 `native/desktop-tags/`。

## 随源码提供的字体

三款字体均使用 [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/)，允许随软件一起分发。请保留字体中的版权信息、本节及对应的许可文件。字体不可单独出售，修改后再分发时须遵守保留字体名称等条款。

| 字体与来源 | 字体版权声明 | 许可全文 |
| --- | --- | --- |
| [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng) | Copyright 2018 The Ma Shan Zheng Project Authors (https://github.com/googlefonts/mashanzheng) | [MaShanZheng-OFL.txt](assets/fonts/MaShanZheng-OFL.txt) |
| [Noto Sans SC](https://github.com/notofonts/noto-cjk/tree/main/Sans/Variable/TTF/Subset) | © 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'. | [NotoSansSC-OFL.txt](assets/fonts/NotoSansSC-OFL.txt) |
| [Noto Serif SC](https://github.com/notofonts/noto-cjk/tree/main/Serif/Variable/TTF/Subset) | © 2017-2024 Adobe (http://www.adobe.com/). | [NotoSerifSC-OFL.txt](assets/fonts/NotoSerifSC-OFL.txt) |

图标、指针、书签和背景纹样的来源见[素材来源登记](docs/素材来源登记.md)。

## 运行与构建依赖

[依赖清单](LICENSE-INVENTORY.json)逐项列出 [package-lock.json](package-lock.json) 锁定的 70 个包、版本、许可证及本地声明位置。源码仓库不包含 `node_modules/`。执行 `npm ci` 后可在相应目录查阅原文。

- [Electron 42.11.12](https://github.com/electron/electron/blob/v42.11.12/LICENSE) 使用 MIT 许可。Copyright (c) Electron contributors. Copyright (c) 2013-2020 GitHub Inc. 发布程序时须保留 Electron 运行目录中的 `LICENSE` 和 `LICENSES.chromium.html`，并遵守其中各组件的条款。
- [docx 9.14.0](https://github.com/dolanmiu/docx) 用于导出 Word 文档。MIT，Copyright (c) 2016 Dolan。包括它在内的 19 个运行依赖随程序发布时需保留各包的许可文件。`hash.js` 和 `isarray` 的完整条款在各自的 README 中。
- [JSZip 3.10.2](https://github.com/Stuk/jszip/blob/main/LICENSE.markdown) 采用其双重许可中的 MIT 选项。Copyright (c) 2009-2016 Stuart Knightley, David Duponchel, Franz Buchinger, António Afonso。`pako` 1.0.11 同时保留 MIT 和 Zlib 条款。其余运行依赖采用 MIT 或 ISC 许可。
- `@electron/packager` 20.3.0 使用 BSD-2-Clause。安装工具 [@electron-internal/extract-zip 1.0.5](https://github.com/electron/extract-zip/blob/v1.0.5/package.json) 在该版本的包信息中声明 BSD-2-Clause，包内未附独立许可文件。两者仅用于开发或构建，不随本仓库分发。
- 制作安装版另需 [NSIS 3.13](https://nsis.sourceforge.io/License)。本项目选用 zlib 压缩，安装脚本随程序附带 NSIS 的 `COPYING` 文件，文件名为 `NSIS-COPYING.txt`。
- 可选的 Windows 指针打包脚本使用 [Pillow](https://pillow.readthedocs.io/en/stable/about.html)（MIT-CMU）。源码中仅调用其接口，未附带 Pillow，运行轻悬幕无需安装它。

以上记录针对当前源码。若另行发布安装包，应按实际打包的 Electron、Chromium、FFmpeg 等组件复核二进制分发要求。
