# QingXuanMu 指针资源

应用内使用 `assets/cursors/infinite/` 中的 20 种 SVG 指针及各自的按下状态。热点以 32 个逻辑像素为基准。指针样式仅影响当前 Electron 文档，不修改 Windows 的系统设置。等待和后台忙碌状态使用静态进度环。

左／右键按下切换至88%大小的同一轮廓，按住保持，松开恢复。缩放围绕各自热点，CSS热点数值不变；直接使用原生CSS指针，不创建跟随鼠标的覆盖层。事件仅旁听，不阻止点击、焦点或拖动；失焦、离开文档、取消及丢失松开后的重新移动均恢复正常。无计时循环或持续动画。

可选的 Windows 指针打包脚本会将 17 种指针写入 `cursor-schemes/qingxuanmu/`。每个 CUR 包含 32、48、64 和 96 像素四种尺寸及对应热点。应用不会自动安装这套指针。

重建时先用 Electron 运行 `scripts/build-cursor-resources.cjs`。如需生成 Windows CUR 文件，再用装有 Pillow 的 Python 运行 `scripts/package-windows-cursors.py`。
