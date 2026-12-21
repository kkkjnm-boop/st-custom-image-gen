# 自定义生图 API 助手 (Custom Image Gen)

适用于 **SillyTavern（酒馆）** 的第三方 UI 扩展插件，零构建依赖（原生 ES Module）。**v1.1 起采用统一悬浮窗工作台**：点击可拖拽悬浮球即可打开全部功能，所有设置均在悬浮窗内一站式完成。

## 核心亮点

1. **可拖拽悬浮球 + 统一悬浮工作台**
   - 桌面/触屏均支持自由拖拽悬浮球与悬浮窗标题栏，自动记忆位置并限制在可视区域内。
   - 桌面端支持右下角拖拽缩放尺寸、双击标题栏最大化/还原、`ESC` 收起（若上方打开了图片灯箱或确认框则优先关闭上层弹窗）。
   - 收起悬浮窗不会中断后台生图，也不会丢失当前编辑内容或预览图；悬浮球实时显示生成中旋转指示与未读数量角标。
   - 右侧「扩展」抽屉仅保留极简入口卡（「打开悬浮窗」与「重置悬浮位置」），不再占用侧边栏空间。

2. **悬浮窗内置六大页签（全部设置均在窗内完成）**
   - **生图**：API/预设快捷切换、片段库填入、LLM 扩写、快捷比例（`1:1` / `2:3` / `3:2` / `1536×1024` / `16:9` / `9:16`）、预览与一键插入聊天/下载。
   - **画廊**：内嵌历史画廊，支持搜索、放大灯箱、一键插入最新消息、载入工作台重画、复制提示词、下载与删除。
   - **导入**：拖拽/多选 `.txt` / `.md` / `.json` / `.yaml`、粘贴文本或 URL 抓取；智能预览并支持**设为扩写规则 / 导入为新预设 / 加入片段库 / 载入工作台**；自动编译 **MOSS-Image 可编辑 Layout 草稿**。
   - **预设**：内置 5 套预设（含 `MOSS-Image · 自然语言精修` 与 `MOSS-Image · JSON 版式草稿`），支持新建、复制、重命名、删除及单条/全量导出。
   - **API**：多配置管理，兼容 **OpenAI 兼容 (`/v1/images/generations`)**、**SD WebUI / Forge** 与 **自定义 JSON 请求模板**（JSON 对象树占位符插值，安全透传嵌套 JSON Layout），支持测试生图与 CORS 代理。
   - **设置**：启用开关、悬浮球显隐/透明度/重置位置、消息与输入栏快捷按钮开关、图片插入方式（ST 1.14+ 媒体附件 / Markdown / 仅画廊）、服务器上传持久化、自动标签检测与 Prompt 注入、配置备份（自动清空 API Key 与历史）。

## 斜杠命令

```text
/cimg open
/cimg 一只坐在雨夜窗台的黑猫
/cimg preset="MOSS-Image · 自然语言精修" size=1536x1024 mode=llm 霓虹街头的咖啡店
/cimg insert=off 一张极简海报
```

## 安装方法

打开 SillyTavern 顶部 **扩展 → 安装扩展**，粘贴仓库地址安装即可：

```text
https://github.com/kkkjnm-boop/st-custom-image-gen.git
```

或手动将 `st-custom-image-gen` 文件夹复制到：
- 当前用户：`SillyTavern/data/default-user/extensions/st-custom-image-gen`
- 所有用户：`SillyTavern/public/scripts/extensions/third-party/st-custom-image-gen`

## 目录结构

```text
st-custom-image-gen/
├── manifest.json
├── index.js           # 主逻辑、悬浮球/悬浮窗控制、实时同步、自动检测与命令
├── settings.html      # 扩展面板极简入口卡
├── panel.html         # 可拖拽悬浮球与六页签主悬浮窗
├── style.css          # 适配酒馆主题的响应式样式
├── modules/
│   ├── defaults.js    # 默认配置、内置 API 配置与预设
│   ├── parsers.js     # 外部文本解析、MOSS Layout 编译器、模板插值与路径提取
│   └── api.js         # API 调用、响应标准化、服务器上传与 LLM 扩写
└── examples/
    ├── sample-prompts.txt
    ├── sample-presets.json
    └── sample-moss-layout-draft.json
```
