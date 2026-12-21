export const MODULE_NAME = 'custom_image_gen';
export const EXTENSION_FOLDER = 'third-party/st-custom-image-gen';

export const API_TYPES = Object.freeze({
    OPENAI: 'openai',
    SD_WEBUI: 'sdwebui',
    NOVELAI: 'novelai',
    CUSTOM: 'custom',
});

export const PROMPT_API_MODES = Object.freeze({
    STANDALONE: 'standalone',
    SILLYTAVERN: 'sillytavern',
});

export const INSERT_MODES = Object.freeze({
    INLINE_MARKDOWN: 'inline_markdown',
    INLINE_HTML: 'inline_html',
    MEDIA: 'media',
    GALLERY_ONLY: 'gallery_only',
});

export const DEFAULT_MARKER_TOKEN = '[[CIG_IMAGE]]';

export const DEFAULT_INJECT_TEMPLATE = [
    '【配图标记指令】',
    '当正文中出现画面感强、适合配图的关键场景、动作或氛围转折时，请在该段落之后单独一行插入独特标记 [[CIG_IMAGE]]（可在冒号后附简短中文焦点提示，例如 [[CIG_IMAGE: 雨夜便利店门口回头看]]）。',
    '要求：',
    '1. 标记必须原样输出，不要加代码块、引号或额外解释。',
    '2. 每条回复最多插入 1~2 处最值得画的画面；纯对话或过渡内容不必强行插入。',
    '3. 不要自己撰写英文生图提示词，只需在正文合适位置留下标记。',
].join('\n');

export const DEFAULT_PROMPT_API = Object.freeze({
    mode: PROMPT_API_MODES.STANDALONE,
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    apiKey: '',
    model: 'gpt-4o-mini',
    temperature: 0.4,
    maxTokens: 1024,
    timeoutSec: 60,
    useCorsProxy: false,
    headersJson: '{}',
});

export const DEFAULT_CUSTOM_BODY_TEMPLATE = JSON.stringify(
    {
        model: '{{model}}',
        prompt: '{{prompt}}',
        negative_prompt: '{{negative_prompt}}',
        size: '{{size}}',
        n: '{{n}}',
    },
    null,
    2,
);

export const DEFAULT_API_PROFILES = [
    {
        id: 'api_moss_openai',
        name: 'MOSS-Image / OpenAI 兼容',
        type: API_TYPES.OPENAI,
        baseUrl: 'https://api.mosi.ai/v1/images/generations',
        apiKey: '',
        model: 'moss-image-sft-1.0',
        width: 1024,
        height: 1024,
        steps: 50,
        cfg: 3.0,
        sampler: 'Euler',
        seed: -1,
        n: 1,
        responseFormat: 'b64_json',
        headersJson: '{}',
        bodyTemplate: DEFAULT_CUSTOM_BODY_TEMPLATE,
        extraParamsJson: '{}',
        responsePath: 'data[0].b64_json || data[0].url',
        method: 'POST',
        timeoutSec: 120,
        useCorsProxy: false,
    },
    {
        id: 'api_sdwebui',
        name: '本地 SD WebUI / Forge',
        type: API_TYPES.SD_WEBUI,
        baseUrl: 'http://127.0.0.1:7860/sdapi/v1/txt2img',
        apiKey: '',
        model: '',
        width: 1024,
        height: 1024,
        steps: 28,
        cfg: 5.5,
        sampler: 'Euler a',
        seed: -1,
        n: 1,
        responseFormat: 'b64_json',
        headersJson: '{}',
        bodyTemplate: DEFAULT_CUSTOM_BODY_TEMPLATE,
        extraParamsJson: '{}',
        responsePath: 'images[0]',
        method: 'POST',
        timeoutSec: 180,
        useCorsProxy: false,
    },
    {
        id: 'api_novelai',
        name: 'NovelAI（V4.5 / V5 / V3）',
        type: API_TYPES.NOVELAI,
        baseUrl: 'https://image.novelai.net/ai/generate-image',
        apiKey: '',
        model: 'nai-diffusion-4-5-full',
        width: 832,
        height: 1216,
        steps: 28,
        cfg: 5.0,
        sampler: 'k_euler_ancestral',
        seed: -1,
        n: 1,
        noiseSchedule: 'karras',
        ucPreset: 3,
        qualityToggle: false,
        sm: false,
        smDyn: false,
        responseFormat: 'b64_json',
        headersJson: '{}',
        bodyTemplate: DEFAULT_CUSTOM_BODY_TEMPLATE,
        extraParamsJson: '{}',
        responsePath: '',
        method: 'POST',
        timeoutSec: 120,
        useCorsProxy: false,
    },
];

export const DEFAULT_PROMPT_PRESETS = [
    {
        id: 'preset_moss_caption',
        name: 'MOSS-Image · 自然语言精修',
        category: '自然语言',
        prefix: '',
        suffix: '',
        negativePrompt: 'nsfw, worst quality, bad anatomy, watermark, jpeg artifact',
        recommendedSize: '1024x1024',
        rawMode: false,
        systemPrompt: [
            '你是一名专业的图像提示词工程师，负责阅读正文片段与角色外貌/外观/服装设定，输出可直接送入生图模型的详细画面描述。',
            '要求：',
            '1. 严格保持提供的角色外貌、发型瞳色、标志特征与当前穿着服装一致，不要擅自换装或改变体型发色。',
            '2. 直接描述最终可见的静态画面，不要使用“帮我生成/修改/保留”等指令语气。',
            '3. 优先使用流畅的英文描述主体与外观、动作姿态、前中后景关系、环境道具、景别机位、光线方向与色温、色调质感与媒介风格。',
            '4. 若画面中需要出现文字（尤其是中文），请将原文放在英文双引号内保持原样，并说明载体、位置与清晰度。',
            '5. 只输出最终提示词正文，不要标题、解释、代码块或多余说明。',
        ].join('\n'),
    },
    {
        id: 'preset_moss_layout',
        name: 'MOSS-Image · JSON 版式草稿',
        category: '版式 Layout',
        prefix: '',
        suffix: '',
        negativePrompt: 'worst quality, bad anatomy, blurry text',
        recommendedSize: '1024x1024',
        rawMode: true,
        systemPrompt: [
            '你是一名版式设计提示词规划师。请将正文画面或海报构图需求（结合角色外貌/外观/服装）输出为单行紧凑 JSON，供支持原生布局控制的图像模型使用。',
            'JSON 结构约定：',
            '- summary: { meta: string[], canvas: "single"|"multi_panel"|"collage", caption: string }',
            '- items: 扁平数组，每项包含 label ("object"|"character"|"text")、caption、bbox，text 项额外包含精确的 text 字段（换行用 \\n）。',
            '- bbox_coord_space: "abs_centralized"（以画布中心为原点，例如 1024x1024 的坐标范围为 -512 到 +512）。',
            '- bbox_format: "yxyx"（即 [y_min, x_min, y_max, x_max]）。',
            '只输出合法 JSON 本身，不要附加解释或 Markdown 代码块。',
        ].join('\n'),
    },
    {
        id: 'preset_anime_tags',
        name: '通用二次元 · Tag 串',
        category: 'Tag 串',
        prefix: 'best quality, highres, masterpiece, ',
        suffix: '',
        negativePrompt: 'nsfw, worst quality, low quality, bad anatomy, bad hands, extra digits, watermark, jpeg artifact',
        recommendedSize: '832x1216',
        rawMode: false,
        systemPrompt: [
            '根据正文描述和角色外貌/外观/服装设定，提取英文逗号分隔的 Tag 提示词串。',
            '顺序：质量词 -> 角色数量与外貌 -> 发型发色瞳色 -> 当前衣服与配饰 -> 动作表情 -> 场景环境 -> 光影构图与镜头。',
            '只输出英文 Tag 串本身，不要解释、编号或换行。',
        ].join('\n'),
    },
    {
        id: 'preset_photo_cinematic',
        name: '写实电影感摄影',
        category: '写实摄影',
        prefix: 'Cinematic candid photograph, natural lighting, 35mm film grain, ',
        suffix: '',
        negativePrompt: 'cartoon, anime, 3d render, plastic skin, oversaturated, watermark, bad anatomy, blurry',
        recommendedSize: '1216x832',
        rawMode: false,
        systemPrompt: [
            '结合正文场景和角色外貌/外观/服装设定，改写为一段具象的英文电影感摄影提示词。',
            '重点描写：主体神态与衣着材质、环境氛围与时间天气、镜头焦段与景深、自然光或实景光源的方向与对比度、胶片颗粒与色彩倾向。',
            '只输出最终英文提示词，不要附加任何说明。',
        ].join('\n'),
    },
    {
        id: 'preset_passthrough',
        name: '原样透传（不加前后缀）',
        category: '通用',
        prefix: '',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '1024x1024',
        rawMode: true,
        systemPrompt: '将输入内容结合角色外貌与服装信息直接整理为清晰、忠实原意的生图提示词，不要额外添加多余风格词或解释。',
    },
];

export const DEFAULT_SNIPPETS = [
    {
        id: 'snip_demo_note',
        title: '冰箱中文手写便利贴（示例）',
        category: '文字渲染',
        tags: ['MOSS', '中文', '日常'],
        prompt: 'A wide view of a kitchen refrigerator beside a wooden counter with a ceramic fruit bowl. A small yellow sticky note stuck on the refrigerator door features neat handwritten Chinese text: "\n记得买牛奶和鸡蛋！\n牛奶两盒，鸡蛋一打。\n顺便带一袋面包。" Soft morning daylight from a side window, natural photography.',
        negativePrompt: 'worst quality, bad anatomy, watermark',
        createdAt: 0,
        source: 'builtin',
    },
    {
        id: 'snip_demo_poster',
        title: '极简旅行海报（示例）',
        category: '海报',
        tags: ['MOSS', '极简', '海报'],
        prompt: 'A minimalist vertical travel poster on a warm cream paper background with subtle grain. Centered lower half features a flat deep-blue layered mountain illustration under a pale sun disc. Across the top in bold dark-blue uppercase sans-serif lettering reads "EXPLORE". Clean balanced negative space, crisp screen-print look.',
        negativePrompt: 'worst quality, clutter, watermark, jpeg artifact',
        createdAt: 0,
        source: 'builtin',
    },
];

export const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    activeApiProfileId: 'api_moss_openai',
    activePresetId: 'preset_moss_caption',
    apiProfiles: DEFAULT_API_PROFILES,
    promptPresets: DEFAULT_PROMPT_PRESETS,
    promptSnippets: DEFAULT_SNIPPETS,
    characterProfiles: [],
    promptApi: DEFAULT_PROMPT_API,
    insertMode: INSERT_MODES.INLINE_MARKDOWN,
    saveToServer: true,
    maxHistory: 40,
    history: [],
    // Main AI marker injection & automatic pipeline
    injectPromptToChat: true,
    injectDepth: 1,
    markerToken: DEFAULT_MARKER_TOKEN,
    injectTemplate: DEFAULT_INJECT_TEMPLATE,
    autoDetectTag: true,
    contextBeforeChars: 700,
    contextAfterChars: 220,
    maxImagesPerMessage: 2,
    llmContextMessages: 4,
    llmUseChatContext: true,
    autoIncludeCharacterProfiles: true,
    autoMaintainCharacterProfiles: true,
    autoUpdateCharOnEveryReply: false,
    // Floating icon & window layout (sole UI entry)
    floatingBallOpacity: 0.92,
    floatingBallPos: null,
    floatingWinPos: null,
    floatingWinSize: { width: 720, height: 660 },
    floatingWinMaximized: false,
    activeTab: 'studio',
    activeSettingsSubTab: 'inject',
});

export function makeId(prefix = 'id') {
    const rand = Math.random().toString(36).slice(2, 8);
    return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function cloneData(value) {
    if (typeof structuredClone === 'function') {
        return structuredClone(value);
    }
    return JSON.parse(JSON.stringify(value));
}

export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
