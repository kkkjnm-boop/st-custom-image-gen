# 自定义生图 API 助手 (Custom Image Gen)

适用于 **SillyTavern（酒馆）** 的第三方 UI 扩展插件，零构建依赖（原生 ES Module）。**仅保留可拖拽悬浮窗图标作为唯一入口**，实现完整自动配图闭环、**识图词 API 自动建档/维护角色外貌与穿搭**，并原生兼容 **NovelAI（V3 / V4 / V4.5 / V5，ZIP 自动解包）**。

## 核心工作流

1. **自动建档角色外貌与穿搭**：打开单人角色卡时，插件的「识图词 API」会自动提取并建立角色的基础外貌、外观特征与初始穿搭；对话中遇到生图标记或换装/外貌描写时，会自动更新档案并在明显换装时新增一套穿搭（保留旧穿搭便于随时切换）。
2. **注入提示词到主 AI**：自动通过 `setExtensionPrompt` 提示主 AI 在正文画面感强的位置输出独特标记 `[[CIG_IMAGE]]`（可选附带简短焦点提示，如 `[[CIG_IMAGE: 雨夜便利店门口回头看]]`）。
3. **检测标记并截取相关正文**：回复完成后插件自动扫描标记（支持单条回复多处标记，也可在「工作台」点击 **扫描最新回复** 手动触发）。
4. **插件独立 API 识别生成提示词**：默认使用插件单独配置的 OpenAI 兼容 Chat API（`/v1/chat/completions`，不干扰主对话连接），也可切换为复用酒馆主 LLM。
5. **调用生图 API 并原地插入正文**：支持 **OpenAI / MOSS-Image**、**SD WebUI / Forge**、**NovelAI（V3 / V4 / V4.5 / V5）** 以及自定义 JSON 协议；生图完成后自动上传 base64 到酒馆服务器持久化（`/api/files/upload`），并将原本的 `[[CIG_IMAGE]]` 标记**原地替换**为 Markdown 图片（或 HTML / 原生媒体附件）。

## 悬浮窗六大页签（唯一入口：可拖拽悬浮球）

* **工作台**：查看自动流程状态、手动「扫描最新回复」、勾选附加角色档案、粘贴正文点「识文生词」再「立即生图」、预览并插入最新消息。
* **角色**：开关 **识图词 API 自动建档与更新** 与 **每条回复均检测更新**，管理多角色的 **基础外貌**、**外观特征**、**多套衣服/穿搭切换**、负面约束与备注；同时保留手动微调、从当前角色卡提取、从近期正文更新及 JSON 导入/导出。
* **画廊**：内嵌历史画廊，支持搜索、灯箱放大、插入最新消息、载入工作台重画、复制提示词、下载与删除。
* **导入**：拖拽/多选 `.txt` / `.md` / `.json` / `.yaml`、粘贴文本或 URL 抓取；自动编译 **MOSS-Image 可编辑 Layout 草稿**；内置可搜索片段库。
* **预设**：内置 5 套提示词预设（含 MOSS-Image 自然语言与 JSON 版式草稿、通用二次元 Tag 串），支持增删改查与导入/导出。
* **设置**（四个清爽子页签）：
  * **标记与注入**：启用开关、主 AI 注入模板、独特标记格式、深度、前/后文截取字数、单条最大出图数、正文原地插入方式。
  * **识图词 API**：独立 OpenAI 兼容 Chat API（或复用酒馆主 LLM）、Base URL / Key / Model / 温度 / Tokens / CORS 代理与测试连接。
  * **生图 API**：多配置管理，原生兼容：
    * **OpenAI 兼容 / MOSS-Image MOSI API**
    * **SD WebUI / Forge**（`/sdapi/v1/txt2img`）
    * **NovelAI**（`https://image.novelai.net/ai/generate-image`，自动构造 V4/V4.5/V5 `v4_prompt`、64 倍数尺寸对齐、纯前端零依赖解压 ZIP PNG 响应，支持 `noise_schedule` / `ucPreset` / `qualityToggle` / V3 SMEA；若浏览器跨域拦截请勾选 `/proxy/` CORS 代理）
    * **自定义 JSON 请求模板**
  * **通用**：悬浮球透明度、重置位置、服务器上传开关、历史上限、导出安全备份与恢复默认预设。

## NovelAI 配置说明

1. 在「设置 → 生图 API」点击 **快捷添加 NovelAI**（或将协议类型切为 **NovelAI**）。
2. 在 **API Key** 填入 NovelAI 的 **Persistent API Token**（`pst-...`）。
3. 选择模型（如 `nai-diffusion-4-5-full`、`nai-diffusion-4-5-curated`、`nai-diffusion-5-full`、`nai-diffusion-3`）。
4. 若想使用 Opus 免费档，保持分辨率 ≤ `1048576` 像素（如 `832x1216` / `1216x832` / `1024x1024`）、`steps ≤ 28`、`n = 1`。
5. 若报错提示 CORS 或无法直连 `image.novelai.net`，勾选 **经由酒馆 CORS 代理请求 (/proxy/)** 并确保 SillyTavern 的 `enableCorsProxy: true`。

## 安装与更新

打开 SillyTavern 顶部 **扩展 → 安装扩展**，粘贴：

```text
https://github.com/kkkjnm-boop/st-custom-image-gen.git
```

已安装用户直接在 **扩展 → 管理扩展** 中点击 **更新** 并刷新页面即可。

## 目录结构

```text
st-custom-image-gen/
├── manifest.json
├── index.js               # 唯一悬浮窗入口、自动识标闭环、自动角色建档与 NovelAI 绑定
├── panel.html             # 可拖拽悬浮球与六页签主悬浮窗
├── style.css              # 适配酒馆主题与移动端的响应式样式
├── modules/
│   ├── defaults.js        # 默认配置、NovelAI 默认模板、注入模板与内置预设
│   ├── characters.js      # 角色匹配、换装检测、无损多穿搭更新与 JSON 解析
│   ├── parsers.js         # 尺寸对齐 (16/64)、独特标记识别/替换、外部文本与 MOSS Layout 编译
│   ├── zip.js             # 零依赖纯前端 ZIP 解包器（支持 Stored / Deflate-raw）
│   └── api.js             # 独立提示词 API、角色提取、OpenAI/SD/NovelAI/Custom 生图与上传
└── examples/
    ├── sample-prompts.txt
    ├── sample-presets.json
    └── sample-moss-layout-draft.json
```
