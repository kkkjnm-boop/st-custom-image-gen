export const MODULE_NAME = 'custom_image_gen';
export const EXTENSION_FOLDER = 'third-party/st-custom-image-gen';

export const LATENT_NOVELAI_BASE_URL = 'https://latent.moe/api/novelai';
export const LATENT_NOVELAI_ENDPOINT = 'https://latent.moe/api/novelai/ai/generate-image';
export const LATENT_MAX_PROMPT_CHARS = 2000;
export const LATENT_RESOLUTIONS = Object.freeze({
    square: Object.freeze({ width: 1024, height: 1024, label: '1:1 (1024×1024)' }),
    portrait: Object.freeze({ width: 928, height: 1536, label: '竖图 (928×1536)' }),
    landscape: Object.freeze({ width: 1536, height: 928, label: '横图 (1536×928)' }),
});

export const API_TYPES = Object.freeze({
    NOVELAI: 'novelai',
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

export const DEFAULT_CUSTOM_BODY_TEMPLATE = '{}';

export const DEFAULT_API_PROFILES = [
    {
        id: 'api_latent_novelai',
        name: 'Latent.moe（NovelAI 兼容）',
        type: API_TYPES.NOVELAI,
        baseUrl: LATENT_NOVELAI_BASE_URL,
        apiKey: '',
        model: 'nai-diffusion-4-5-full',
        width: LATENT_RESOLUTIONS.portrait.width,
        height: LATENT_RESOLUTIONS.portrait.height,
        steps: 4,
        cfg: 1.0,
        sampler: 'euler',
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
        id: 'preset_latent_moss',
        name: 'Latent.moe · 自然语言精修（推荐）',
        category: '自然语言',
        prefix: '',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '928x1536',
        rawMode: false,
        systemPrompt: [
            '你是一名专业的图像提示词工程师，目标模型是 Latent.moe（底层为 MOSS-Image，兼容 NovelAI 协议）。',
            '要求：',
            '1. 严格保持提供的角色外貌、发型瞳色、标志特征与当前穿着服装一致，不要擅自换装或改变体型发色。',
            '2. 使用完整、具象的英文自然语言句子描述静态画面（支持少量 Danbooru 标签混用），涵盖人物姿态表情、前中后景、环境道具、景别机位、光线方向与色温、媒介质感。',
            '3. 不要使用权重语法（如 (red hair:1.3) 或 {}），也不要依赖艺术家标签（如 @wlop）；请直接描述线条、上色、光影和质感。',
            '4. 模型忽略负面提示词（CFG 固定为 1），请直接正面描述想要看到的干净画面，避免写“不要/no ...”。',
            '5. 若画面中需要出现文字（支持中英文），请用英文双引号包裹精确原文，并说明文字所在的载体与位置。',
            '6. 控制总长度在 1800 字符以内，只输出最终提示词正文，不要标题、解释或代码块。',
        ].join('\n'),
    },
    {
        id: 'preset_latent_tags',
        name: 'Latent.moe · 标签混合模式',
        category: 'Tag 混合',
        prefix: 'best quality, highres, masterpiece, ',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '928x1536',
        rawMode: false,
        systemPrompt: [
            '根据正文描述和角色外貌/外观/服装设定，输出适合 Latent.moe（MOSS-Image）的英文提示词。',
            '推荐格式：开头放质量词与核心 Danbooru 标签，随后用简洁英文自然语言补充动作、场景、光影与构图。',
            '不要使用 (tag:1.3) 权重语法、艺术家标签或负面提示词；总长度不超过 1800 字符。',
            '只输出提示词正文，不要解释、编号或代码块。',
        ].join('\n'),
    },
    {
        id: 'preset_latent_landscape',
        name: 'Latent.moe · 横幅电影感场景',
        category: '横幅场景',
        prefix: '',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '1536x928',
        rawMode: false,
        systemPrompt: [
            '结合正文场景和角色外貌/外观/服装设定，改写为一段具象的英文横幅电影感插画/摄影画面描述（适配 Latent.moe 1536×928）。',
            '重点描写：环境纵深与构图、主体与配角空间关系、光线来源与氛围色温、材质细节；不使用权重语法、艺术家标签或负面词，长度不超过 1800 字符。',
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
        systemPrompt: '将输入内容结合角色外貌与服装信息直接整理为清晰、忠实原意的生图提示词（不超过 1800 字符，不使用权重语法或负面词），不要额外添加多余风格词或解释。',
    },
];

export const DEFAULT_SNIPPETS = [
    {
        id: 'snip_demo_note',
        title: '冰箱中文手写便利贴（示例）',
        category: '文字渲染',
        tags: ['Latent', '中文', '日常'],
        prompt: 'A wide view of a kitchen refrigerator beside a wooden counter with a ceramic fruit bowl. A small yellow sticky note stuck on the refrigerator door features neat handwritten Chinese text: "记得买牛奶和鸡蛋！牛奶两盒，鸡蛋一打。" Soft morning daylight from a side window, natural photography.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
    },
    {
        id: 'snip_demo_portrait',
        title: '樱花树下阅读（竖图示例）',
        category: '人像',
        tags: ['Latent', '竖图', '日系'],
        prompt: 'A young woman with long dark hair reading a hardcover book under a blooming cherry blossom tree, soft morning sunlight filtering through pink petals, gentle breeze, warm anime illustration with clean lineart, soft watercolor shading, shallow depth of field.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
    },
];

export const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    activeApiProfileId: 'api_latent_novelai',
    activePresetId: 'preset_latent_moss',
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
    activeSettingsSubTab: 'image_api',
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
