# 顶部书签皮肤

[皮肤清单](../bookmark-skins/skins.json)登记了 16 套书签。每套皮肤包含 `top.png`、`body.png`、`pendant.png` 三个部件，以及 `preview.png` 和 `skin.json`。

## 皮肤与音效设置

在「设置 → 书签皮肤」中可以查看默认皮肤「折纸鹤」。目前常规设置只开放这一款。

当前版本未附带书签音效。`skin.json` 支持可选的 `sounds` 字段，音效路径相对于该文件。音量和播放偏好保存在 `note-bookmark-skin.json` 中。

## 文件格式与加载

默认皮肤的固定标识是 `origami-crane`。清单的 `defaultSkin` 指定默认标识，`skins` 数组的每项包含 `id` 和相对于 `bookmark-skins/` 的 `manifest` 路径。

配置沿用 schemaVersion 1：canvas 是原画尺寸，defaultDisplayHeightPx 为显示高度（Electron DIP），每层 asset 为相对 skin.json 的本地 PNG 路径，offsetX／offsetY、width／height、pivot 均为原画坐标。程序校验 PNG 尺寸并统一缩放整个组合。当前905×1738原画显示为73×140窗口，不单独拉伸部件。preview.png仅用于预览，不代替实际三层部件。

轻量接口（应用渲染页面）：

```js
await NoteBookmarkSkins.ready;
await NoteBookmarkSkins.list();             // 当前可选皮肤（仅默认款）；完整登记仍有16款
await NoteBookmarkSkins.load('origami-crane'); // 加载但不切换
await NoteBookmarkSkins.set('origami-crane');
NoteBookmarkSkins.current.id;
```

底层接口为 `noteApi.bookmarkSkin(action, id)`，action为list／get／load／select。当前选择保存到实际数据目录的 `note-bookmark-skin.json`，独立于画布和原书签位置文件。缺少配置时使用登记的默认挂饰；已保存的皮肤无效时使用默认挂饰并保留原请求ID，默认素材缺失则明确报错；手动选择不存在的ID会失败并保持原选择。路径限制在登记的本地素材目录。

收纳状态下，三个 PNG 部件的不透明区域共同决定书签的鼠标响应范围。部件按连接点嵌套，程序为轻摆预留固定范围。展开时清除裁剪，恢复完整编辑窗口。

## 轻微挂饰摆动

`src/bookmark-motion.js` 集中管理最大角度、频率、衰减、层级比例、延迟与停止时长。皮肤可用可选 `motion` 字段覆盖受限参数，或设置 `motion.enabled: false`。`layers[].parent` 明确父部件ID（根为null）；未填写时按登记顺序串联，未来款式复用同一机制。

当前根摆动最大1.25度，主体相对摆动约0.125度，流苏相对摆动约0.5度；平时不循环晃动，不运行空闲动画帧。鼠标每次重新移入均可追加一次柔和轻推，只有180ms防抖，不再等待旧动画结束。新轻推以零位移／零初速度接入当前摆动，用平滑限幅保持最大角度；减小阻尼后左右回摆清晰，逐层延迟并最终完全归零。图片仍使用原始PNG，小幅相对角度控制裁切接缝的开合在亚像素范围内，没有补画或新增装饰。

```js
await NoteBookmarkMotion.setEnabled(false); // 关闭并记住
await NoteBookmarkMotion.setEnabled(true);  // 恢复
NoteBookmarkMotion.enabled;                // 还会遵循系统减少动态效果偏好
```

开关与皮肤ID保存在同一独立书签设置文件，支持现有版本1文件。隐藏／展开／换皮肤会停止动画；鼠标按下保持当时姿态，原来的拖动和点击机制接管。原生命中区域预留整个轻摆范围并保持固定，部件摆动不影响点击命中。

## 收纳态悬停与置顶维护

左右拖动结束会清理移动状态，避免后续悬停被误判为仍在拖动。页面pointerenter之外，收纳且可见时每100ms读取系统鼠标位置，按现有形状附近2DIP识别进入／离开；这只是悬停检测范围，不扩大点击拦截区域。页面暂不可见时保留进入信息，重新可见后可继续响应；同次进入不会反复触发。

仅收纳态在显示、恢复、失焦或失去置顶标记时重申置顶，并每约1.2秒维护一次层级；使用moveTop，不调用focus或反复show，不夺走其他程序的键盘焦点。展开、隐藏、关闭时停止后台维护，拖动期间暂停维护以保护指针捕获。

## 展开与收纳过渡

`note-bookmark.js` 协调拖拽、预备收纳、收纳、摘取及展开。`bookmark-transition-ui.js` 控制画布与书签的可见状态，各阶段复用同一套书签元素。

拖拽进入顶部即预览书签；同一手势可重复拖离、返回，包括摘取过程中快速返回。松手挂回独立使用800ms（上提320ms、回落320ms、归位160ms），再衔接已有有限阻尼余摆。拖拽挂回保持原生承载尺寸，以带坐标偏移的窗口形状仅保留书签的可见、可点击区域，透明的大矩形不会拦截下层程序。书签横向移动、悬停检测、保存位置均使用书签的逻辑边界。

预备收纳时承载窗口贴齐工作区顶部，确保悬线始终在窗口内。挂上、下落和摘取期间只使用书签附近的小型运动包围区，避免静止像素轮廓裁断移动的部件；静止后恢复皮肤原有的精确命中区域。

按钮收纳先淡出画布280ms，换尺寸后显示书签180ms；展开先摘取书签120ms，再展开画布340ms。原生尺寸只在唯一显示控制器的全透明阶段改变，`capturePage()` 仅检查本软件透明帧的Alpha是否全零（不捕获桌面，不展示截图）；未就绪或超时会取消交接并恢复可用窗口。固定延时不作为帧就绪判断。预备收纳、动作中取消、连续重复输入均由同一协调器处理；退出等待取消结束后再保存。
