<p align="center">
  <img src="assets/branding/icon-128.png" width="80" alt="">
</p>

<h1 align="center">轻悬幕 · QingXuanMu</h1>

<p align="center">
  Windows 桌面随手记。先记下一句话，再把想法连成图，把清单贴到桌面。
</p>

<p align="center">
  <a href="https://apps.microsoft.com/detail/9n0msk3klvnw?hl=zh-CN"><img src="https://get.microsoft.com/images/zh-cn%20dark.svg" alt="从 Microsoft Store 免费获取轻悬幕" height="54"></a>
</p>

<p align="center">
  <a href="README.en.md">English</a> ·
  <a href="docs/使用指南.md">使用指南</a> ·
  <a href="#安装与换版">安装与换版</a> ·
  <a href="#维护计划">维护计划</a> ·
  <a href="https://github.com/cloudveilhq/qingxuanmu/issues">反馈问题</a>
</p>

看资料时，按 <kbd>Alt</kbd> + <kbd>&#96;</kbd> 就能直接打字。写完按一次 <kbd>Esc</kbd>，轻悬幕会保存速记，收成屏幕顶部的一枚书签。笔记留在电脑上，无需注册，可以离线使用。

![用三张色卡在浅色画布上安排苏州一日游的路线和时间](docs/screenshots/canvas.png)

## 第一次使用

1. 从 [Microsoft Store 免费安装](https://apps.microsoft.com/detail/9n0msk3klvnw?hl=zh-CN)，在 Windows 开始菜单中打开「轻悬幕」。
2. 把标题栏拖到屏幕顶部，看到「松开收纳」后松手。按 <kbd>Alt</kbd> + <kbd>&#96;</kbd>（反引号键通常在 Esc 下方），写下第一条速记。再按同一快捷键也能保存并收起。
3. 点顶部书签回到画布。双击空白处添加文字，按住鼠标右键拖动画布，滚动滚轮缩放。快捷键冲突时，右键托盘图标，打开「设置 → 快捷键」改键。

「☰ → 窗口 → 关闭」默认收起画布。要彻底退出，请右键托盘图标，选择「退出轻悬幕」。

## 从一句话展开思维导图

比如写下「湖畔摄影」，结束文字编辑后，点文字框边缘的加号，按清晨、午后和傍晚创建三个分支。每个分支都可以继续添加拍摄地点和器材，也可以单独折叠。

![深色画布上的湖畔摄影计划，三个时段各有拍摄主题和器材](docs/screenshots/mind-map.png)

## 把清单留在桌面

将画布上的文字或图形拖到桌面空白处，就能变成便签。按住 <kbd>Alt</kbd> 再拖可保留画布上的原件。也可以按 <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>M</kbd> 直接新建便签。便签显示在桌面壁纸上方，普通窗口会盖住它。

<p align="center">
  <img src="docs/screenshots/sticky-light.png" width="47%" alt="浅色纹样桌面便签上的出门清单">
  <img src="docs/screenshots/sticky-dark.png" width="47%" alt="同一张出门清单换成深色便签">
</p>

## 安装与换版

两个安装版都使用简体中文界面，无需安装 Node.js。商店版支持 Windows 10 版本 2004 及以上和 Windows 11 的 x64 电脑。

| 下载方式 | 首次安装时开机启动 | 笔记和设置 |
| --- | --- | --- |
| [Microsoft Store 免费版](https://apps.microsoft.com/detail/9n0msk3klvnw?hl=zh-CN) | 关闭 | `%USERPROFILE%\QingXuanMu` |
| [GitHub 预发布版 0.1.0 · x64 安装包](https://github.com/cloudveilhq/qingxuanmu/releases/download/v0.1.0-preview.1/QingXuanMu-0.1.0-Setup-x64.exe) | 开启 | `%APPDATA%\QingXuanMu` |

可以在托盘右键菜单中调整「开机启动」。GitHub 预发布版尚未签名，Windows 可能提示发布者未知。[查看版本说明和 SHA-256 校验值](https://github.com/cloudveilhq/qingxuanmu/releases/tag/v0.1.0-preview.1)

**从 GitHub 版换到商店版时，笔记不会自动转过去。** 请勿同时运行两个版本。

1. 在原版中，右键要带走的桌面便签，选择「返回轻悬幕（保留编辑数据）」。逐张打开要保留的画布，用「☰ → 画布 → 保存画布文件」分别存成 JSON。
2. 关闭原版的开机启动，从托盘退出原版。打开新版，选择「☰ → 画布 → 读取画布文件（JSON）」，逐个导入。
3. 每个文件会打开为一张新画布。核对内容后再处理旧版，建议保留 JSON 备份。设置需要在新版里重新调整。

## 维护计划

下一阶段优先检查以下使用场景，具体安排会根据反馈调整。

- **速记与中文输入**　检查输入法组字时按 Esc、快捷键冲突，以及收起后能否回到原窗口继续打字。
- **桌面便签**　验证不同缩放比例的双屏切换、断开外接屏和重启资源管理器后，便签能否回到可见位置。
- **安装与数据**　用示例画布检查两个版本之间的导入导出、重启后的内容恢复和开机启动设置。

[反馈问题或建议](https://github.com/cloudveilhq/qingxuanmu/issues/new)时，请写明 Windows 版本、安装来源、复现步骤和实际结果。截图请遮住私人笔记，也可以用示例文字复现。

## 从源码运行

需要 64 位 Windows、[Node.js](https://nodejs.org/) 22.12 或更高版本（含 npm），以及 .NET Framework 4.x 的 C# 编译器。在项目根目录运行以下命令。

```sh
npm ci
npm run build:desktop-tags
npm start
```

首次安装依赖需要联网。之后可以运行 `npm start`，或双击 `启动轻悬幕.cmd`。开发版数据默认保存在项目下的 `qingxuanmu-data/`，Git 会忽略这个目录。运行 `npm test` 可执行自动测试。

## 许可

项目代码采用 [MIT 许可证](LICENSE)。字体、图片和第三方组件见[第三方声明](THIRD_PARTY_NOTICES.md)。随附的 FFmpeg 动态库和对应源码说明见[发布页](https://github.com/cloudveilhq/qingxuanmu/releases/tag/v0.1.0-preview.1)。
