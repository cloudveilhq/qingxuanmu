# 轻悬幕 · QingXuanMu

[English](README.en.md) · [使用指南](docs/使用指南.md) · [版本说明与校验值](https://github.com/cloudveilhq/qingxuanmu/releases/tag/v0.1.0-preview.1)

轻悬幕是一款 Windows 桌面随手记。按 <kbd>Alt</kbd> + <kbd>&#96;</kbd> 唤出，直接打字，再按一次，画布就收成屏幕顶部的一枚书签。笔记保存在本机，无需登录。

**[下载 Windows x64 安装包](https://github.com/cloudveilhq/qingxuanmu/releases/download/v0.1.0-preview.1/QingXuanMu-0.1.0-Setup-x64.exe)** · 0.1.0 预发布版 · 无需安装 Node.js

![用文字和矩形在浅色无限画布上排出苏州一日游的三段行程](docs/screenshots/canvas.png)

## 第一次使用

1. 运行下载的安装程序，从开始菜单打开「轻悬幕」。这个预发布版尚未签名，Windows 可能会显示发布者未知。可以在[下载页](https://github.com/cloudveilhq/qingxuanmu/releases/tag/v0.1.0-preview.1)核对 SHA-256。
2. 按 <kbd>Alt</kbd> + <kbd>&#96;</kbd>（Esc 下方的反引号键）记下一句话。速记时按一次 <kbd>Esc</kbd> 即可保存并收起。
3. 点击屏幕顶部的书签，或单击系统托盘图标，再次展开画布。快捷键可以在设置中修改。

通过「☰ → 窗口 → 关闭」默认收起画布。开机启动默认开启，可在托盘右键菜单里关闭，也可从这里退出程序。安装版的笔记和设置保存在 `%APPDATA%\QingXuanMu`。

## 在画布上整理想法

在无限画布上自由摆放文字和图形，缩放查看全局。选中一段文字就能把它设为思维导图的中心主题，再从每个分支继续展开。

![深色模式下的湖畔摄影计划，按晨光、午后和蓝调时段整理拍摄地点与器材](docs/screenshots/mind-map.png)

## 把要看的内容留在桌面

把画布上的内容拖到桌面空白处，就能变成便签。按住 <kbd>Alt</kbd> 拖动可在画布上保留原件。也可以按 <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>M</kbd> 直接新建便签。

<p>
  <img src="docs/screenshots/sticky-light.png" width="47%" alt="浅色纹样桌面便签，记录出门清单">
  <img src="docs/screenshots/sticky-dark.png" width="47%" alt="深色桌面便签，显示同一份出门清单">
</p>

## 从源码运行

需要 64 位 Windows、[Node.js](https://nodejs.org/) 22.12 或更高版本（含 npm），以及 .NET Framework 4.x 的 C# 编译器。在项目根目录依次执行以下命令。

```sh
npm ci
npm run build:desktop-tags
npm start
```

首次安装需要联网下载依赖。之后可以运行 `npm start`，或双击 `启动轻悬幕.cmd`。开发版数据默认保存在项目下的 `qingxuanmu-data/`，该目录已排除在版本管理之外。

## 许可

项目代码采用 [MIT 许可证](LICENSE)。字体、图片和第三方组件的来源与许可见[第三方声明](THIRD_PARTY_NOTICES.md)。安装包内的 FFmpeg 动态库及对应源码说明见[下载页](https://github.com/cloudveilhq/qingxuanmu/releases/tag/v0.1.0-preview.1)。
