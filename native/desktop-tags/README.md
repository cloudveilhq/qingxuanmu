# 轻悬幕桌面便签辅助进程

`Native.cs` 负责Explorer宿主发现、只读图标矩形与桌面命中；`TagWindow.cs` 负责分层子窗口与鼠标捕获。便签展示使用PNG快照，业务与持久化由Electron管理。`Host.cs` 不读取画布JSON，不接受网络连接，不写标签数据。

`npm run build:desktop-tags` 在构建阶段直接调用 Windows 自带的 .NET Framework 4.x x64 编译器，输出到本项目忽略目录 `out/native-desktop-tags/`。开发版首次启用或源码更新后需先运行此命令；运行中的应用不会调用 PowerShell 或现场编译。发布版已附预构建组件；启动由 Node 隐藏辅助进程控制台，不新增自动启动项。

通信为父子进程私有stdin/stdout JSON行，每个请求有随机ID；返回／删除／移动使用事件。标准输入关闭时销毁所有自己的子窗口并退出；响应超时由主进程保留事务数据、停止辅助进程。源对象移除及返回事务均由 `src/desktop-tag-store.js` 和 `src/desktop-tags.js` 处理。

便签依附于 Explorer 的 `SHELLDLL_DefView` 窗口。显示器变化时，程序会重新建立或暂停显示便签。无法识别宿主时保留数据，不会把便签改为普通置顶窗口。

`ImageScale=2` 表示图片为双倍尺寸，布局时会先折算为逻辑尺寸，再按当前 DPI 显示。缺失该字段时按 1 处理。构建脚本根据源文件生成带版本标识的文件名，允许更新前后的辅助程序在正常退出前共存。
