# 旋律线 MelodyLine

零基础音乐创作工具：横轴是时间，纵轴是音高，点一下就是一个音符。本地运行，不联网。

*A beginner-friendly, offline music sketching tool for Windows. The interface is available in Chinese and English.*

## 安装

到本仓库的 **Releases** 页面下载：

- `MelodyLine-Setup-x.y.z.exe`：安装版（可选安装目录）
- `MelodyLine-Portable-x.y.z.exe`：免安装版

安装包没有购买代码签名，首次运行如果出现“Windows 已保护你的电脑”，点“更多信息 → 仍要运行”。

## 基本操作

| 想做的事 | 操作 |
| --- | --- |
| 放一个音符 | 点击空白格子（长度 = 当前格子，默认一拍） |
| 改长度 / 改音高 | 按住音符左右拖 / 上下拖（同一次拖动里可以两样一起改） |
| 移动音符 | 拖动时按住 Alt，或选中后按方向键（设置里可改成直接拖动移动） |
| 多选 | 拖框，或 Ctrl + 单击 |
| 单击删除音符 | 在设置里打开“左键点击已有的音符直接删除” |
| 更多（分组、颜色、音色、复制剪切、歌词…） | 右键音符 |
| 放半拍、四分之一拍 | 放大时间轴（Ctrl + 滚轮） |
| 滑动视图 | 滚轮（音高）、Shift + 滚轮（时间）、中键拖动 |
| 键盘写旋律 | `A S D F G H J` = 1–7，`-` 延长，`0` 休止，`,` `.` 换八度 |
| 复制出很多遍 | 选中后 Ctrl + D，或右键“重复多份…” |
| 播放 | 空格（从当前视图），Shift + 空格（从头） |
| 移动光标（粘贴、插入的位置） | 点击上方时间尺；双击时间尺从那里播放 |

所有快捷键都能在“设置”里修改。

## 功能

- 15 种调式、12 个调；常见节拍与自定义节拍
- 分组（主旋律、和弦、人声、低音、鼓…），鼓组自动切换为鼓机格子
- 音色页签：一键统一本工程音色，设定新建时的默认音色
- 内置和弦、和弦进行、鼓点、节奏型预设，可保存自己的片段
- 录音与音频备忘，可标注对应音符
- 多工程本地存档（默认在“文档/MelodyLine”，可更改），自动保存，撤销重做
- 导出：MIDI、简谱 PDF / PNG / SVG / TXT、MusicXML、WAV、UST
- 导入：MIDI、简谱文本、UST；也可以直接键入简谱
- 乐理教学 12 章，示例可试听
- 白天 / 黑夜等主题与自定义配色；方块或“圆点 + 旋律线”两种显示方式

## 和 Cakewalk / FL Studio 配合

Cakewalk 的 `.cwp`、FL Studio 的 `.flp` 是不公开的私有格式，所以通过 **MIDI** 互通：

- 本软件 → Cakewalk：导出 MIDI，在 Cakewalk 里“文件 → 打开”。每个分组是一条音轨，带速度、拍号、调号、歌词。
- Cakewalk → 本软件：在 Cakewalk 里“另存为”选择 MIDI，再在本软件点“导入”。

中途变速、变拍号目前只保留第一个。FL Studio 理论上同样可用，但尚未实测。

## UTAU

本软件**不附带声库**（版权原因）。在设置里选择已下载声库的文件夹（含 `oto.ini`），把分组音色设为“UTAU 声库”即可试唱。试唱是简易变调拼接，不等于 UTAU 引擎的合成质量；正式制作请导出 UST，用 UTAU 或 OpenUtau 打开。

## 开发

```bash
npm install
npm run dev      # 开发模式
npm test         # 单元测试
npm run dist     # 本地打包安装包到 release/
```

推送到 `main` 后，GitHub Actions 会自动测试、打包并发布一个新的 Release（版本号为 `package.json` 的主次版本号加构建序号）。只改 `.md` 文件不会触发。

扩充教学内容：编辑 `src/tutorial/content.ts`。扩充和弦、鼓点、节奏型：编辑 `src/core/library.ts`。

## 许可

MIT
