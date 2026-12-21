export const MODULE_NAME = 'custom_image_gen';
export const EXTENSION_FOLDER = 'third-party/st-custom-image-gen';

export const LATENT_NOVELAI_BASE_URL = 'https://latent.moe/api/novelai';
export const LATENT_NOVELAI_ENDPOINT = 'https://latent.moe/api/novelai/ai/generate-image';
export const LATENT_MAX_PROMPT_CHARS = 2000;
export const MOSS_LIBRARY_VERSION = 1;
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
        name: 'Latent.moe · MOSS 官方自然语言精修（推荐）',
        category: '自然语言',
        prefix: '',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '928x1536',
        rawMode: false,
        systemPrompt: [
            '你是一名专业的图像提示词工程师，目标模型是 Latent.moe（底层为 MOSS-Image，兼容 NovelAI 协议，CFG 固定为 1）。',
            '要求：',
            '1. 【先明确角色信息（内部判断并在提示词最开头直接写明）】先确认画面中的角色人数、性别与角色名字（即使正文用中文称呼，角色名字也必须使用英文），并在最终英文提示词最开头直接写明人数、性别与英文角色名（例如：One young anime woman, Kazusa from Blue Archive, ... 或 Two people: one young woman named Lin Yao and one young man named Chen Yu, ...）。',
            '2. 【判断是否为同人角色】判断出场角色是否来自已知动漫、游戏、小说、漫画、影视、VTuber 等既有作品：',
            '   - 若为同人角色：角色名字必须使用标准英文名，必须同时加上该角色所属作品的英文名（如 Kazusa from Blue Archive、Artoria Pendragon (Saber) from Fate、Amiya from Arknights、Hatsune Miku from Vocaloid），并尽可能还原原作角色的标志性外貌与身形特征（发色发型、呆毛/兽耳/光环、瞳色、身高比例、体型轮廓、标志配饰/武器等）；若角色档案或正文明确写了换装/造型变化，则保留原作基础外貌与身形，服装以正文/档案当前穿搭为准。',
            '   - 若为原创角色（OC/非同人）：严格保持【角色外貌与服装档案】及正文中的外貌、身形、发型瞳色、标志特征与当前穿搭一致，不要擅自换装或改变体型发色。',
            '3. 【还原标记附近正文场景】仔细分析【当前正文与配图位置】和【主 AI 给出的画面焦点提示】，抓取最值得定格的一帧静态画面，生成详细具象的英文自然语言提示词，涵盖：人物动作姿态、眼神与表情细节、人物之间及与道具的空间关系、服装材质与褶皱、前中后景环境与关键道具、景别机位与镜头透视、光线来源方向与冷暖色温对比、色彩基调与媒介质感。',
            '4. 【优先使用提示词库】如果上下文提供了【参考提示词库】，请尽可能优先采用提示词库中的官方 MOSS-Image 句式结构、标签顺序、镜头/光影/材质/氛围表达；提示词库中没有覆盖到的内容，再结合正文自行准确撰写。',
            '5. 【文字渲染】若画面中需要出现可见文字（招牌、黑板、便利贴、信纸、屏幕等，支持中英文），请用英文双引号包裹精确原文并保持原语言，说明文字载体、位置、字体质感与换行（\\n）。',
            '6. 【模型兼容性与字数红线】描述主体使用英文；不要使用权重语法（如 (red hair:1.3) 或 {}），不要依赖 @artist 艺术家标签，也不要堆砌无意义的 quality spam；模型忽略负面提示词（CFG=1），请直接正面描写想要的干净画面，避免依赖“不要/no ...”。最终总长度不得超过 2000 字符（建议控制在 1500~1900 字符内，确保信息完整且不截断）。',
            '7. 【输出格式】只输出最终可直接送入生图 API 的提示词正文，不要输出判断过程、分析步骤、标题、编号或 Markdown 代码块。',
        ].join('\n'),
    },
    {
        id: 'preset_latent_tags',
        name: 'Latent.moe · MOSS 官方标签混合模式',
        category: 'Tag 混合',
        prefix: '',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '928x1536',
        rawMode: false,
        systemPrompt: [
            '你是一名图像提示词工程师，目标模型是 Latent.moe（MOSS-Image）。',
            '要求：',
            '1. 先明确角色人数、性别、标准英文角色名，并判断是否为同人角色；若为同人角色，必须加上英文作品名并尽可能还原原作外貌、身形与标志特征（服装以正文/档案为准）。',
            '2. 严格遵循 OpenMOSS 官方推荐标签顺序：Quality -> Score -> Meta -> Year -> Character -> Series -> General（如 best quality, highres, 1girl, solo, kazusa (blue archive), blue archive, ...；不要写 @artist）。',
            '3. 标签之后紧跟简洁具象的英文自然语言，尽量分析正文内容、还原标记附近文本的场景、动作、表情、道具、空间构图、光线色温与材质细节。',
            '4. 尽可能优先使用【参考提示词库】中的官方 MOSS 句式、标签顺序与质感词组，库内无对应表达时再自行撰写。',
            '5. 不使用 (tag:1.3) 权重语法或负面词；画面可见文字用英文双引号包裹精确原文。',
            '6. 总长度严格不得超过 2000 字符，只输出最终提示词正文，不要分析、标题或代码块。',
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
            '你是一名电影感横幅插画/摄影提示词工程师，目标模型是 Latent.moe（MOSS-Image，1536×928 横版）。',
            '要求：',
            '1. 先在英文提示词开头明确角色人数、性别与英文角色名；判断是否为同人角色，若是同人角色必须加上英文作品名并尽可能还原原作外貌与身形特征（当前穿搭以正文/档案为准）。',
            '2. 充分分析标记附近正文内容，以宽幅电影构图还原场景：前中后景纵深、角色与配角/环境的空间关系、动作表情、光源方向与冷暖色温对比、材质纹理与大气层次。',
            '3. 尽可能优先使用【参考提示词库】中的官方 MOSS 电影感镜头/光影/材质表达，库内没有则自行撰写。',
            '4. 描述主体用英文；画面文字用英文双引号保留原文；不使用权重语法、@artist 或负面词。',
            '5. 总长度严格不得超过 2000 字符，只输出最终提示词正文，不要解释或代码块。',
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
        systemPrompt: [
            '将输入内容结合角色档案整理为清晰、忠实原意的英文生图提示词：',
            '1. 开头明确角色人数、性别、英文角色名；若为同人角色，必须加上英文作品名并还原原作外貌与身形。',
            '2. 尽可能还原标记附近正文场景，优先参考【参考提示词库】，库中无对应表达则自行撰写。',
            '3. 不使用权重语法或负面词，总长度不超过 2000 字符，只输出提示词正文。',
        ].join('\n'),
    },
];

export const DEFAULT_SNIPPETS = [
    // ---- OpenMOSS/MOSS-Image Official Rules (compact, always included for prompt API) ----
    {
        id: 'snip_moss_rule_caption',
        title: '官方 MOSS · 自然语言句式框架',
        category: '官方MOSS·规则',
        tags: ['官方MOSS', '规则', '句式', '自然语言'],
        prompt: '[Subject count, gender, English character name (and English series name if fanwork) + canon appearance/body build + action/pose/expression] in [specific setting, time of day, foreground/midground/background layers]. [Current outfit, props, spatial relationships, and any exact visible text in "double quotes" with carrier and position]. [Medium & style], [camera angle, shot size, lens aesthetic]. [Light source, direction, and color temperature contrast]. [Surface materials, color palette, and mood].',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'rule',
    },
    {
        id: 'snip_moss_rule_tag_order',
        title: '官方 MOSS · 标签推荐顺序',
        category: '官方MOSS·规则',
        tags: ['官方MOSS', '规则', '标签', 'Tag', '二次元'],
        prompt: 'Official OpenMOSS USERGUIDE tag order: Quality -> Score -> Meta -> Year -> Character -> Series -> General (omit @artist on Latent.moe). Example: best quality, highres, 1girl, solo, hatsune miku, vocaloid, blue hair, twin tails.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'rule',
    },
    {
        id: 'snip_moss_rule_text',
        title: '官方 MOSS · 画面文字渲染规范',
        category: '官方MOSS·规则',
        tags: ['官方MOSS', '规则', '文字渲染', '排版'],
        prompt: 'Wrap exact visible wording verbatim in double quotes in its original language (Chinese/English/Japanese). Specify carrier surface, position, typography style, ink/chalk look, and insert real line breaks (\\n) where lines must break. Keep text sharp, fully visible, and free of glare.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'rule',
    },
    // ---- Official MOSS-Image Reusable Vocabulary (distilled from official assets & SKILL.md) ----
    {
        id: 'snip_moss_vocab_camera',
        title: '官方 MOSS · 镜头机位与构图词库',
        category: '官方MOSS·词库',
        tags: ['官方MOSS', '词库', '镜头', '构图'],
        prompt: 'eye-level wide shot | medium-wide shot | close-up from slightly below | slightly low viewpoint, restrained perspective | candid photograph, slightly off-center | three-quarter rear view | 35mm lens aesthetic, natural perspective | shallow depth of field | balanced negative space | heavily motion-blurred foreground figure framing the edge of the shot | blurred foreground edge adding depth | natural parallax and atmospheric depth',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'vocab',
    },
    {
        id: 'snip_moss_vocab_lighting',
        title: '官方 MOSS · 光影色温与氛围词库',
        category: '官方MOSS·词库',
        tags: ['官方MOSS', '词库', '光影', '氛围'],
        prompt: 'natural ambient dusk lighting | soft, directional light from high on the left with gentle ambient fill preserving shadow detail | lit only by a warm bedside lamp | uneven window light, soft shadows | amber light spilling across the sidewalk, mingling with muted teal neon reflections in shallow puddles | soft highlight bloom | restrained teal-and-amber color grading | muted cool tones | warm sunlight reflected light | quiet, intimate, and nostalgic | cinematic sense of stillness amid urban chaos',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'vocab',
    },
    {
        id: 'snip_moss_vocab_material',
        title: '官方 MOSS · 材质与画面质感词库',
        category: '官方MOSS·词库',
        tags: ['官方MOSS', '词库', '材质', '质感'],
        prompt: 'realistic wet asphalt and glass textures | subtle film grain | chalk dust, eraser streaks, subtle camera grain | individual raindrops bead on the transparent umbrella and catch the storefront light | fine streaks of rain visible against the darker street | finely rendered hair and fabric folds | crisp edges and soft contact shadow | rumpled white sheets | weathered concrete and scratched metal | natural skin texture | clean anime illustration with crisp lineart and luminous shading',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'vocab',
    },
    {
        id: 'snip_moss_vocab_fanwork',
        title: '官方 MOSS · 同人角色与人数写法词库',
        category: '官方MOSS·词库',
        tags: ['官方MOSS', '词库', '同人', '角色', '人数'],
        prompt: 'Single fanwork: "A young anime woman, <English Name> from <English Series>, preserving her recognizable identity features: <hair/eyes/ears/halo/build/accessories>." | Cosplay: "A cosplayer portraying <English Name> from <English Series>..." | Group: "An anime group scene featuring exactly <N> distinct named characters: <Name1>, <Name2> from <Series>, each with distinct hair, eyes, silhouette, accessories, and clear spatial positions (left, rear center-left, foreground right) so all faces remain clearly visible." | Seamless blend: "blends <Name>’s anime appearance seamlessly into a gritty, photorealistic modern city environment."',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'vocab',
    },
    // ---- Verbatim Official OpenMOSS/MOSS-Image Showcase Examples (assets/images & USERGUIDE.md) ----
    {
        id: 'snip_moss_ex_020_convenience',
        title: '官方示例 020 · 雨夜便利店（电影感横图）',
        category: '官方MOSS·示例',
        tags: ['官方MOSS', '示例', '雨夜', '便利店', '街景', '横图', '电影感'],
        prompt: 'A cinematic, photorealistic nighttime scene of a small neighborhood convenience store on a quiet, rain-soaked street. The warmly illuminated storefront occupies the right half of the frame, while the street recedes into soft mist on the left. A lone young adult wearing a charcoal coat stands just outside the entrance beneath a transparent umbrella, seen in three-quarter rear view, gazing through the glass. Amber light reveals shelves inside and spills across the sidewalk, mingling with muted teal neon reflections in shallow puddles. Individual raindrops bead on the umbrella and catch the storefront light; fine streaks of rain remain visible against the darker street. A slightly weathered bicycle leans beside the entrance. Distant apartment windows and a few out-of-focus streetlights add depth without distracting from the figure. Eye-level wide shot, 35mm lens aesthetic, natural perspective, balanced negative space, restrained teal-and-amber color grading, realistic wet asphalt and glass textures, soft highlight bloom, subtle film grain, and gentle atmospheric depth. Quiet, intimate, and nostalgic rather than dramatic; believable lighting, with the figure clearly silhouetted against the warm window. No prominent readable lettering, logos, or watermarks.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'example',
    },
    {
        id: 'snip_moss_ex_007_crosswalk',
        title: '官方示例 007 · 同人角色融入写实街头（Kazusa）',
        category: '官方MOSS·示例',
        tags: ['官方MOSS', '示例', '同人', '街头', '黄昏', '人像', '竖图', '二次元'],
        prompt: 'A young anime woman, Kazusa from Blue Archive, stands still at the edge of a crowded Tokyo crosswalk outside a busy train station on a damp, overcast dusk. Her short dark hair with soft magenta inner highlights frames her face, cat ears perked slightly beneath her distinctive glowing pink halo. She wears an oversized charcoal wool coat over a beige knit hoodie, a short pleated black skirt, black crew socks, and scuffed loafers, with a canvas tote bag slung over her shoulder. She holds a wired earphone in one hand as if pausing her music, looking slightly sideways with a quiet, unguarded expression while the evening rush hour flows around her.\n\nIn the immediate foreground, a heavily motion-blurred commuter in a dark coat walks right past the lens, partially framing the edge of the shot and giving it the raw, accidental feel of a candid street photograph. Around and behind Kazusa, a bustling crowd of out-of-focus pedestrians moves across the wet asphalt crosswalk under the muted glow of neon department store signs, traffic signals, and concrete office buildings. The image blends Kazusa’s anime appearance seamlessly into a gritty, photorealistic modern city environment, using natural ambient dusk lighting, shallow depth of field, motion blur on the passing crowd, muted cool tones, and a cinematic sense of stillness amid urban chaos.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'example',
    },
    {
        id: 'snip_moss_ex_016_bedside',
        title: '官方示例 016 · 暖光室内同人角色人像（Hanako）',
        category: '官方MOSS·示例',
        tags: ['官方MOSS', '示例', '同人', '室内', '暖光', '卧室', '酒店', '人像'],
        prompt: 'A hotel room lit only by a warm bedside lamp. The white sheets on the double bed are rumpled, pillows stacked against the headboard. A cosplayer portraying Hanako from Blue Archive lies on her side along the edge of the bed, long pink hair spilling over one shoulder, a loose braid on the other, a white flower clip still pinned near her ear. Green contacts meet the camera. A thin wire-and-LED halo glows pale pink above her head.\nShe is still in Hanako’s white sailor uniform: short sleeves, pink neck ribbon, gold buttons. The pleated skirt rides a little from the pose, showing the tops of white knee-high socks. The small jacket-style bag and prop gun rest at the foot of the bed, out of her hands. One hand props her cheek; the other lightly tugs the end of the ribbon. Knees together, calves crossed, torso leaning slightly forward. Lips parted, ears faintly flushed, gaze held on the lens as if the flash caught her mid-pose.\nBackground is only beige curtains, an unopened bottle of water on the nightstand, and the brown school bag on the carpet.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'example',
    },
    {
        id: 'snip_moss_ex_018_chalkboard',
        title: '官方示例 018 · 教室黑板真实手写文字',
        category: '官方MOSS·示例',
        tags: ['官方MOSS', '示例', '文字渲染', '黑板', '教室', '英文'],
        prompt: 'A candid classroom photograph, slightly off-center, with a worn dark green chalkboard filling most of the frame. Uneven window light, soft shadows, chalk dust, eraser streaks, subtle camera grain. Visible board frame and chalk tray, a blurred desk corner in the foreground. Natural, slightly irregular white chalk handwriting—not polished typography or a flat blackboard graphic. Keep all text sharp, fully visible, and free of glare.\n\nThe chalkboard reads exactly:\n\n"MOSS-Transcribe-Diarize is our flagship SOTA model family\nfor turning real-world long-form audio into structured,\nspeaker- aware transcripts in one pass. Instead of stitching\ntogether separate ASR and diarization systems, these\nmodels jointly perform speech transcription and speaker\ndiarization, producing time-aligned text with precise\ntimestamps and consistent speaker labels such as [S01], [S02], and beyond."',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'example',
    },
    {
        id: 'snip_moss_ex_009_tag_amiya',
        title: '官方示例 009 · 标签串同人范例（Amiya）',
        category: '官方MOSS·示例',
        tags: ['官方MOSS', '示例', '标签', 'Tag', '同人', '二次元', 'Arknights'],
        prompt: 'general, 1girl, best quality, most attractive face, cosplay, amiya (arknights), with "Rhodes Island" on her clothes, carrying a sword',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'example',
    },
    {
        id: 'snip_demo_note',
        title: '官方示例 · 冰箱中文手写便利贴',
        category: '官方MOSS·示例',
        tags: ['官方MOSS', '示例', '中文', '文字渲染', '日常', '便利贴'],
        prompt: 'A wide view of a refrigerator beside a kitchen counter with a fruit bowl. A small sticky note on the refrigerator door is handwritten in Chinese: "记得买牛奶和鸡蛋！\n牛奶两盒，鸡蛋一打。\n顺便带一袋面包。"',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'example',
    },
    {
        id: 'snip_demo_portrait',
        title: '樱花树下阅读（竖图示例）',
        category: '人像',
        tags: ['Latent', '竖图', '日系', '樱花', '阅读'],
        prompt: 'A young woman with long dark hair reading a hardcover book under a blooming cherry blossom tree, soft morning sunlight filtering through pink petals, gentle breeze, warm anime illustration with clean lineart, soft watercolor shading, shallow depth of field.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'builtin',
        kind: 'example',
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
    autoIncludePromptLibrary: true,
    autoMaintainCharacterProfiles: true,
    autoUpdateCharOnEveryReply: false,
    mossLibraryVersion: MOSS_LIBRARY_VERSION,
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
