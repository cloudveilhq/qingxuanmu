# 轻悬幕（QingXuanMu）

轻悬幕是一款 Windows 桌面随手记。按 **Alt + 反引号**（Esc 下方的键）就能直接打字，再按一次即可收起。你也可以在无限画布上摆放文字和图形、画思维导图，或把常看的内容钉成桌面便签。笔记保存在本机，无需登录。

## 从源码运行

准备好 64 位 Windows、[Node.js](https://nodejs.org/) 22.12 或更高版本（含 npm），以及 .NET Framework 4.x 的 C# 编译器。在项目根目录打开终端，依次执行以下命令。

```sh
npm ci
npm run build:desktop-tags
npm start
```

首次安装需要联网下载依赖。以后可以直接运行 `npm start`，或双击 `启动轻悬幕.cmd`。

- 找不到画布时，单击系统托盘里的轻悬幕图标。
- 通过「☰ → 窗口 → 关闭」收起画布。右键托盘图标可以退出程序或调整开机启动。
- 从源码启动时，笔记和设置默认保存在 `qingxuanmu-data/`，该目录已排除在版本管理之外。

更多操作见[使用指南](docs/使用指南.md)。

## 许可

项目代码采用 [MIT 许可证](LICENSE)。字体、依赖和图片的来源与授权见[第三方声明](THIRD_PARTY_NOTICES.md)。
