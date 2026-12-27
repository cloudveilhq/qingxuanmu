# QingXuanMu · 轻悬幕

[简体中文](README.md) · [User guide in Chinese](docs/使用指南.md) · [Release notes and checksums](https://github.com/cloudveilhq/qingxuanmu/releases/tag/v0.1.0-preview.1)

QingXuanMu is a Windows note-taking app with an infinite canvas. Press <kbd>Alt</kbd> + <kbd>&#96;</kbd> to start typing. Press it again to save your note and tuck the canvas into a bookmark at the top of your screen. Notes stay on your computer. No account is required.

**[Download the Windows x64 installer](https://github.com/cloudveilhq/qingxuanmu/releases/download/v0.1.0-preview.1/QingXuanMu-0.1.0-Setup-x64.exe)** · 0.1.0 preview · No Node.js required

The interface is in Simplified Chinese. The preview is unsigned, so Windows may show an unknown publisher warning. You can check the installer’s SHA-256 on the [release page](https://github.com/cloudveilhq/qingxuanmu/releases/tag/v0.1.0-preview.1).

![A day in Suzhou arranged as three stops on a light canvas](docs/screenshots/canvas.png)

## Capture and organize ideas

- **Quick notes.** Press <kbd>Alt</kbd> + <kbd>&#96;</kbd> (the backtick key below Esc) to write. Press <kbd>Esc</kbd> once to save and collapse a quick note. Click the bookmark or tray icon to open the canvas again.
- **Infinite canvas.** Arrange text and shapes, zoom out to see the whole board, or turn a text block into the central topic of a mind map.
- **Desktop notes.** Drag an item onto the desktop. Hold <kbd>Alt</kbd> while dragging to keep a copy on the canvas. Press <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>M</kbd> to create a desktop note directly.

![A photography mind map in dark mode with branches for morning, afternoon and blue hour](docs/screenshots/mind-map.png)

<p>
  <img src="docs/screenshots/sticky-light.png" width="47%" alt="A desktop packing list with a light patterned background">
  <img src="docs/screenshots/sticky-dark.png" width="47%" alt="The same packing list on a dark desktop note">
</p>

## Run on Windows

Run the installer and open **轻悬幕** from the Start menu. Launch at sign-in is enabled by default. Right-click the tray icon and uncheck **开机启动** to turn it off, or choose **退出** to quit. The installed app stores notes and settings in `%APPDATA%\QingXuanMu`.

### Run from source

Use 64-bit Windows, [Node.js](https://nodejs.org/) 22.12 or later with npm, and the .NET Framework 4.x C# compiler. From the repository root, run the following commands.

```sh
npm ci
npm run build:desktop-tags
npm start
```

Development builds store notes in `qingxuanmu-data/` by default. Git ignores this directory.

## License

The project code is licensed under [MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for fonts, artwork and dependencies. The [release page](https://github.com/cloudveilhq/qingxuanmu/releases/tag/v0.1.0-preview.1) includes the source for the bundled FFmpeg library.
