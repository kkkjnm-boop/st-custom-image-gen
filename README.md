# 自定义生图 API 助手 (Custom Image Gen)

适用于 **SillyTavern（酒馆）** 的第三方 UI 扩展插件，零构建依赖（原生 ES Module），支持接入任意生图 API、管理多套提示词预设，以及直接导入外部 `.txt` / `.md` / `.json` 提示词文本与规则。

## 主要功能

1. **多 API 协议接入与多配置切换**
   - **OpenAI 兼容 (`/v1/images/generations`)**：开箱兼容 MOSS-Image 官方 MOSI API、OpenAI、SiliconFlow 及各类中转站。
   - **SD WebUI / Forge (`/sdapi/v1/txt2img`)**：直接调用本地或远程 SD WebUI。
   - **自定义 JSON 请求模板**：自定义请求地址、Method、Headers、Body JSON 模板占位符（`{{prompt}}`、`{{negative_prompt}}`、`{{model}}`、`{{width}}`、`{{height}}`、`{{size}}`、`{{steps}}`、`{{cfg}}`、`{{sampler}}`、`{{seed}}`、`{{n}}`）以及响应提取路径（支持 `||` 回退，如 `data[0].b64_json || data[0].url`）。
   - 支持 **额外请求参数 JSON**（便于透传模型专属参数）及可选的 **酒馆 CORS 代理 (`/proxy/`)**。
   - 模板插值基于 JSON 对象树处理，**原生支持带引号/换行/嵌套 JSON 的提示词（如 MOSS-Image JSON Layout）而不会破坏请求体语法**。

2. **生图提示词预设（Presets）**
   - 内置 5 套预设：`MOSS-Image · 自然语言精修`、`MOSS-Image · JSON 版式草稿`、`通用二次元 · Tag 串`、`写实电影感摄影`、`原样透传`。
   - 支持新建、复制、重命名、删除、单条/全量导出 JSON。
   - 每个预设独立保存：**分类标签、推荐尺寸、原样透传开关、前置词、后置词、默认负面词、LLM 扩写 System Prompt**。

3. **外部提示词文本导入（External Prompt Import）**
   - 支持 **拖拽/选择本地文件**（`.txt` / `.md` / `.json` / `.yaml`）、**直接粘贴文本**、**URL 抓取**（自动兼容 CORS 代理）。
   - 智能识别输入格式并提供导入前预览：
     - 插件导出的预设包 / 备份 JSON
     - **MOSS-Image 可编辑 Layout 草稿 JSON**（`abs` + `xyxy` + `width`/`height`）→ **自动校验并编译为模型直读的 `abs_centralized` + `yxyx` 单行 JSON**
     - MOSS-Image 已编译 Layout JSON
     - JSON 片段数组 / Caption JSON（`{"caption": "..."}`）
     - 纯文本 / Markdown（支持按 `---`、`# 标题`、空行自动拆分为多条，或整体保持为单条规则）
   - 提供 4 种导入去向：**设为当前预设扩写规则** / **导入为新预设** / **加入提示词片段库** / **直接载入生图窗口**。

4. **聊天集成与自动化**
   - **消息操作栏按钮**（画笔图标）：针对指定消息弹出「生图工作台」，支持读取上下文进行 **LLM 扩写**、一键从片段库填入、手动编辑并出图。
   - **输入框旁快捷按钮**：随时打开自由生图工作台。
   - **图片插入方式**：兼容 SillyTavern 1.14+ 原生 `extra.media` 画廊附件（旧版自动回退 Markdown 图片），或纯 Markdown，或仅保存在扩展历史画廊。
   - **服务器持久化**：自动将 base64 图片上传至酒馆 `/api/files/upload`，避免聊天文件膨胀。
   - **可选自动触发**：监听 AI 回复中的 `<img_prompt>...</img_prompt>`（正则可自定义），自动后台生图并附加到消息；可选通过 `setExtensionPrompt` 注入提醒指令。
   - **斜杠命令**：`/cimg`（别名 `/customimg`），例如：
     ```text
     /cimg 一只坐在雨夜窗台的黑猫
     /cimg preset="MOSS-Image · 自然语言精修" size=1536x1024 mode=llm 霓虹街头的咖啡店
     /cimg insert=off 一张极简海报
     ```

## 安装方法

1. 将整个 `st-custom-image-gen` 文件夹复制到 SillyTavern 扩展目录（任选其一）：
   - 仅当前用户：`SillyTavern/data/default-user/extensions/st-custom-image-gen`
   - 所有用户：`SillyTavern/public/scripts/extensions/third-party/st-custom-image-gen`
2. 刷新 SillyTavern 页面（或在「扩展」面板确认已加载并启用「自定义生图 API 助手」）。
3. 展开右侧「扩展」→「自定义生图 API 助手」即可使用。

> 注意：如果将插件放在自定义目录名下，内部仍会自动通过相对路径回退加载 `settings.html`，建议保持文件夹名为 `st-custom-image-gen`。

## 快速测试「外部提示词导入」

插件内置了 `examples/` 目录，可以直接拖入「外部导入」页签体验：

- `examples/sample-prompts.txt`：多条提示词文本示例（按 `---` 自动拆分，含正/负面词识别）
- `examples/sample-presets.json`：预设包 JSON 示例
- `examples/sample-moss-layout-draft.json`：MOSS-Image 可编辑像素坐标 Layout 草稿示例（拖入后自动编译为模型直读单行 JSON 并提示匹配画布 `1536×1024`）

## 目录结构

```text
st-custom-image-gen/
├── manifest.json
├── index.js
├── settings.html
├── style.css
├── modules/
│   ├── defaults.js    # 默认配置、内置 API 配置与预设
│   ├── parsers.js     # 外部文本解析、MOSS Layout 编译器、模板插值与路径提取
│   └── api.js         # API 调用、响应标准化、服务器上传与 LLM 扩写
└── examples/
    ├── sample-prompts.txt
    ├── sample-presets.json
    └── sample-moss-layout-draft.json
```

## 安全提示

API Key 会保存在你本地的 SillyTavern 用户配置（`extensionSettings`）中；点击「导出全部配置备份」时，插件会自动清空导出文件里的 `apiKey` 和图片历史，避免意外泄露。
