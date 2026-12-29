<p align="center">
  <img src="assets/branding/icon-128.png" width="80" alt="">
</p>

<h1 align="center">QingXuanMu · 轻悬幕</h1>

<p align="center">
  Jot down a thought on Windows, turn it into a mind map, or keep a checklist on your desktop.
</p>

<p align="center">
  <a href="https://apps.microsoft.com/detail/9n0msk3klvnw?hl=en-US"><img src="https://get.microsoft.com/images/en-us%20dark.svg" alt="Get QingXuanMu free from Microsoft Store" height="54"></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> ·
  <a href="docs/使用指南.md">User guide in Chinese</a> ·
  <a href="#installation-and-switching-editions">Installation</a> ·
  <a href="#maintenance-priorities">Roadmap</a> ·
  <a href="https://github.com/cloudveilhq/qingxuanmu/issues">Issues</a>
</p>

Press <kbd>Alt</kbd> + <kbd>&#96;</kbd> while reading and start typing. Press <kbd>Esc</kbd> once to save the quick note and tuck the canvas into a bookmark at the top of the screen. Notes stay on your computer and work offline without an account. **The interface is in Simplified Chinese.**

![Three color-coded stops on a canvas for a day trip to Suzhou](docs/screenshots/canvas.png)

## Your first note

1. [Install QingXuanMu for free from Microsoft Store](https://apps.microsoft.com/detail/9n0msk3klvnw?hl=en-US). Open **轻悬幕** from the Windows Start menu.
2. Drag the title bar to the top of the screen and release when you see **松开收纳**. Press <kbd>Alt</kbd> + <kbd>&#96;</kbd> (backtick, usually below Esc) and type a note. The same shortcut also saves and collapses the canvas.
3. Click the bookmark to return. Double-click a blank spot to add text, drag with the right mouse button to pan, and scroll to zoom. If the shortcut is taken, right-click the tray icon and open **设置 → 快捷键** (Settings → Shortcuts).

By default, **☰ → 窗口 → 关闭** (Window → Close) hides the canvas. To quit, right-click the tray icon and choose **退出轻悬幕**.

## Build a mind map from a note

Start with a topic like “Lakeside photography.” Finish editing, then click the plus sign on the edge of the text box to add a branch for each time of day. Add locations and gear under each branch, then collapse the ones you want to revisit later.

![A dark canvas with a photography plan branching into morning, afternoon and blue hour](docs/screenshots/mind-map.png)

## Keep a checklist on your desktop

Drag text or a shape onto an empty spot on the desktop to turn it into a sticky note. Hold <kbd>Alt</kbd> while dragging to keep the original on the canvas. To write a new sticky note directly, press <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>M</kbd>. Notes sit above the wallpaper and behind ordinary windows.

<p align="center">
  <img src="docs/screenshots/sticky-light.png" width="47%" alt="A packing list on a light patterned sticky note">
  <img src="docs/screenshots/sticky-dark.png" width="47%" alt="The same packing list on a dark sticky note">
</p>

## Installation and switching editions

Both installers include everything needed to run the app. The Store edition runs on x64 PCs with Windows 10 version 2004 or later, including Windows 11.

| Download | Launch at sign-in on a fresh install | Notes and settings |
| --- | --- | --- |
| [Microsoft Store · Free](https://apps.microsoft.com/detail/9n0msk3klvnw?hl=en-US) | Off | `%USERPROFILE%\QingXuanMu` |
| [GitHub preview 0.1.0 · x64 installer](https://github.com/cloudveilhq/qingxuanmu/releases/download/v0.1.0-preview.1/QingXuanMu-0.1.0-Setup-x64.exe) | On | `%APPDATA%\QingXuanMu` |

Right-click the tray icon to change **开机启动** (Launch at sign-in). The GitHub preview is unsigned, so Windows may show an unknown publisher warning. [Release notes and SHA-256 checksums](https://github.com/cloudveilhq/qingxuanmu/releases/tag/v0.1.0-preview.1)

**The Store edition does not automatically import your GitHub preview notes.** Run only one edition at a time.

1. In the old edition, right-click each sticky note you want to move and choose **返回轻悬幕（保留编辑数据）** to return it to the canvas. Open each canvas you want to keep and save it as a separate JSON file with **☰ → 画布 → 保存画布文件**.
2. Disable launch at sign-in for the old edition and quit it from the tray. In the new edition, use **☰ → 画布 → 读取画布文件（JSON）** to open each file.
3. Each import creates a new canvas. Check the contents before removing the old edition, keep the JSON backups, and set your preferences again.

## Maintenance priorities

These are the next scenarios to check. Feedback will help us decide what to tackle first.

- **Quick notes and Chinese input.** Check Esc during text composition, conflicts with other shortcuts, and whether typing resumes in the previous window after the canvas closes.
- **Desktop notes.** Check that notes stay within reach when switching between monitors at different display scales, disconnecting a screen, or restarting Windows Explorer.
- **Installation and data.** Test importing and exporting sample canvases between editions, reopening notes after a restart, and changing launch at sign-in.

When [reporting a problem](https://github.com/cloudveilhq/qingxuanmu/issues/new), include your Windows version, installation source, steps to reproduce, and what happened. Hide private notes in screenshots or reproduce the issue with sample text.

## Run from source

Use 64-bit Windows, [Node.js](https://nodejs.org/) 22.12 or later with npm, and the .NET Framework 4.x C# compiler. From the repository root, run the following commands.

```sh
npm ci
npm run build:desktop-tags
npm start
```

Installing dependencies requires an internet connection. After setup, use `npm start` or double-click `启动轻悬幕.cmd`. Development builds store notes in `qingxuanmu-data/` by default. Git ignores this directory. Run the automated tests with `npm test`.

## License

The project code is licensed under [MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for fonts, artwork and dependencies. The [release page](https://github.com/cloudveilhq/qingxuanmu/releases/tag/v0.1.0-preview.1) includes the source for the bundled FFmpeg library.
