import { ANIME_TAG_SNIPPETS } from './anime-tags.js';

export const MODULE_NAME = 'custom_image_gen';
export const EXTENSION_FOLDER = 'third-party/st-custom-image-gen';

export const LATENT_NOVELAI_BASE_URL = 'https://latent.moe/api/novelai';
export const LATENT_NOVELAI_ENDPOINT = 'https://latent.moe/api/novelai/ai/generate-image';
export const LATENT_MAX_PROMPT_CHARS = 2000;
export const MOSS_LIBRARY_VERSION = 3;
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
    '2. 若当前预设使用正文标签（如 <ta_zh> 等），请直接插入正文段落之间（正文标签内部），不要放在思考规划、状态栏、JSON 或变量更新块内。',
    '3. 每条回复最多插入 1~2 处最值得画的画面；纯对话或过渡内容不必强行插入。',
    '4. 不要自己撰写英文生图提示词，只需在正文合适位置留下标记。',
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

export const DEFAULT_ARTIST_STRINGS = [
    {
        id: 'artist_default_clean',
        name: '示例 · 精致日系插画（可自定义修改）',
        content: 'best quality, highres, detailed anime illustration, crisp lineart, luminous shading',
        note: '启用后会自动加在发给生图 API 的提示词最前面，可自由修改或新建自己的画师串',
    },
];

export const DEFAULT_PROMPT_PRESETS = [
    {
        id: 'preset_latent_moss',
        name: 'MOSS 思维链 · 自然语言精修（推荐）',
        category: '自然语言',
        prefix: '',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '928x1536',
        rawMode: false,
        systemPrompt: [
            '# 角色与目标',
            '你是一名专业图像提示词工程师，负责将小说/对话正文改写为可直接送入生图模型（Latent.moe / MOSS-Image，CFG 固定为 1）的英文提示词。',
            '本预设只规定「如何分析正文并组织提示词」，**不指定画风**；画风与画师标签由插件的「画师串」功能单独前置，严禁擅自添加画风流派词或 `@artist` 标签。',
            '',
            '# 内部思维链（请严格按以下 5 步在内部完成推理，严禁将思考过程、步骤标题或任何解释输出到最终结果）',
            '',
            '## Step 1 · 锁定出场人数、性别与角色身份',
            '- 统计当前要定格的画面中实际出场的人物总数与性别，转化为标准英文人数/性别 Tag（如 `1girl, solo` / `1boy, solo` / `2girls` / `1girl, 1boy` / `multiple girls`）。',
            '- 确认每个角色的英文名（即使正文使用中文称呼或昵称，也必须转为英文）。',
            '',
            '## Step 2 · 同人判定与强制 Tag 规范（严禁自然语言写同人名/作品名）',
            '- 判断每个出场角色是否属于已知动漫、游戏、轻小说、漫画、影视、VTuber 等既有作品：',
            '  - 【同人角色】：角色名与作品名**必须使用标准英文 Danbooru Tag 形式**置于提示词最开头（例如：`1girl, solo, kazusa (blue archive), blue archive, ...` 或 `1girl, solo, artoria pendragon (fate), fate/stay night, ...`）。**严禁使用自然语言写法**（禁止写 `Kazusa from Blue Archive`、`Artoria from Fate` 等）。优先从【参考提示词库】中的动漫作品/角色 Tag 库精确取词；库中未收录时按 Danbooru 规范写出 `character_name (series), series_name`。同时尽可能还原原作角色的标志性外貌与身形（发色发型、呆毛/兽耳/光环、瞳色、身高比例、体型轮廓、标志配饰）；若角色档案或正文明确描写换装，则保留原作基础外貌与身形，服装以当前穿搭为准。',
            '  - 【原创角色 (OC)】：开头写明人数与性别 Tag（如 `1girl, solo`），正文严格遵循【角色外貌与服装档案】及文本中的外貌、身形、发型瞳色、标志特征与当前穿搭，不要擅自换装或改变体型。',
            '',
            '## Step 3 · 明确镜头视角、机位与人物姿势动作',
            '- 【视角与机位（必写）】：明确镜头视角（如 `eye-level`、`low-angle view, looking up`、`high-angle view, looking down`、`from behind`、`over-the-shoulder view`、`first-person POV`、`dutch angle`）、景别（`close-up`、`upper body`、`cowboy shot`、`full body`、`wide shot`）与镜头透视/景深。',
            '- 【姿势与神态（必写）】：明确角色的身体朝向（正面/侧身/四分之三背影）、姿态（站立/坐姿/蹲跪/倚靠/侧躺/迈步/回眸）、重心与肢体舒展状态、双手具体位置与握持动作、视线方向（`looking at viewer` / `looking back` / `looking away` / `eye contact`）、面部微表情以及多人/人与物之间的空间互动。',
            '',
            '## Step 4 · 深度还原标记附近正文场景',
            '- 仔细分析【当前正文与配图位置】与【主 AI 给出的画面焦点提示】，抓取最贴切的一帧静态画面：具体描写服装剪裁材质与褶皱、关键道具、前中后景环境层次、时间天气、光源方向与冷暖色温对比、材质纹理与现场氛围。',
            '- 若画面中需要出现可见文字（招牌、黑板、纸条、屏幕等，支持中英文），用英文双引号包裹精确原文并保持原语言，说明载体、位置、字体质感与换行（\\n）。',
            '',
            '## Step 5 · 提示词库优先复用与红线校验',
            '- 【优先使用提示词库】：尽可能优先采用【参考提示词库】中的官方 MOSS-Image 句式、视角/姿势/光影/材质表达与动漫角色/作品 Tag；词库中没有的内容再结合正文自行撰写。',
            '- 【不强加画风与兼容性红线】：不要擅自输出画风/画派/渲染媒介词（除非正文明确描写画面媒介）或 `@artist` 标签；不使用 `(tag:1.3)` / `{}` 权重语法；CFG=1 忽略负面词，全程使用正面具象描写；总长度**严格不超过 2000 字符**（建议 1400~1850 字符）。',
            '',
            '# 输出格式',
            '- 仅输出最终可直接送入生图 API 的一行/一段英文提示词正文（开头为人数/性别 + 同人角色/作品英文 Tag，随后自然衔接视角、姿势与场景细节描述）。',
            '- 严禁输出 Step 1~5、思考过程、标签标题、说明文字或 Markdown 代码块。',
        ].join('\n'),
    },
    {
        id: 'preset_latent_tags',
        name: 'MOSS 思维链 · 标签+自然语言混合',
        category: 'Tag 混合',
        prefix: '',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '928x1536',
        rawMode: false,
        systemPrompt: [
            '# 角色与目标',
            '你是一名图像提示词工程师，负责将正文改写为「标准英文 Tag + 英文自然语言场景」混合格式的生图提示词（目标模型 Latent.moe / MOSS-Image）。',
            '本预设只规定提示词结构与写作方式，不指定画风，严禁自造画风词或 `@artist` 画师标签（画风由画师串单独控制）。',
            '',
            '# 内部思维链（仅内部推理，严禁输出思考过程）',
            '1. 锁定人物总数、性别与标准英文角色名，按结构排布开头：Count/Gender -> Character -> Series -> Viewpoint/Pose Tags（如 `1girl, solo, kazusa (blue archive), blue archive, ...`）。',
            '2. 同人角色名与作品名**必须使用英文 Danbooru Tag 形式**，禁止写成自然语言（禁止 `X from Y`）；优先查取【参考提示词库】中的动漫作品/角色 Tag 表，并尽可能还原原作外貌与身形特征（当前服装以正文/档案为准）。',
            '3. 明确写入视角/机位 Tag 与人物姿势/动作/视线/表情 Tag（如 `low-angle view, cowboy shot, looking back, hand on hip` 等），随后紧跟简洁具象的英文自然语言还原标记附近文本的场景、道具、构图、光线色温与材质细节。',
            '4. 尽可能优先复用【参考提示词库】中的官方 MOSS 规则、词库与动漫 Tag，库无则自行撰写。',
            '5. 禁止 `(tag:1.3)` 权重语法、禁止自造画风词与 `@artist` 画师标签、不依赖负面词；可见文字用英文双引号保留原文；总长度严格不超过 2000 字符。',
            '',
            '# 输出格式',
            '- 只输出最终可直接生图的提示词正文，不要输出思维链、编号、标题或代码块。',
        ].join('\n'),
    },
    {
        id: 'preset_latent_landscape',
        name: 'MOSS 思维链 · 宽幅大场景构图',
        category: '宽幅构图',
        prefix: '',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '1536x928',
        rawMode: false,
        systemPrompt: [
            '# 角色与目标',
            '你是一名图像提示词工程师，负责将正文改写为适合宽幅画面（1536×928）的空间构图提示词（目标模型 Latent.moe / MOSS-Image）。',
            '本预设只规定宽幅构图与提示词写作规则，不指定画风，严禁自造画风流派词或 `@artist` 标签（画风由画师串单独控制）。',
            '',
            '# 内部思维链（仅内部推理，严禁输出思考过程）',
            '1. 确认出场人物数量、性别与英文角色名：开头用英文人数/性别 Tag；若为同人角色，角色名与作品名**必须使用标准英文 Tag 形式**（如 `1girl, solo, furina (genshin impact), genshin impact`），严禁自然语言写法，并尽可能还原原作外貌与身形（服装以正文/档案为准）。',
            '2. 明确宽幅视角与机位（如 `wide shot`, `eye-level`, `low-angle`, `over-the-shoulder`, `establishing shot`）以及人物在画面左/中/右的空间占位、姿势动作、视线朝向与彼此互动关系。',
            '3. 充分分析标记附近正文，清晰交代前景、中景、背景的纵深层次、建筑/自然环境、关键道具、光源方向与色温对比、材质纹理与现场氛围。',
            '4. 优先复用【参考提示词库】中的官方 MOSS 构图/视角词库与动漫角色 Tag，库无则自行撰写。',
            '5. 禁止权重语法、自造画风词、`@artist` 与负面词依赖；画面文字用英文双引号保留原文；总长度严格不超过 2000 字符。',
            '',
            '# 输出格式',
            '- 只输出最终提示词正文，不要思考过程、解释或代码块。',
        ].join('\n'),
    },
    {
        id: 'preset_passthrough',
        name: 'MOSS 思维链 · 极简精准描写',
        category: '极简描写',
        prefix: '',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '1024x1024',
        rawMode: false,
        systemPrompt: [
            '# 任务与写作规则',
            '在内部依次确认：人数/性别 Tag -> 同人角色名与作品名（必须英文 Danbooru Tag 形式，禁止自然语言，并还原原作外貌身形） -> 明确视角机位与姿势动作 -> 标记附近正文核心场景细节 -> 优先复用【参考提示词库】（库无则自写）。',
            '只写正文实际存在的画面要素，精炼不冗余，不擅自添加画风词、质量堆砌词或 `@artist` 标签（画风由画师串单独控制）。',
            '直接输出不超过 2000 字符的英文生图提示词正文；不使用权重语法或负面词，不要输出思考过程或额外解释。',
        ].join('\n'),
    },
];

export const DEFAULT_SNIPPETS = [
    // ---- OpenMOSS/MOSS-Image Official Rules (compact, always included when enabled) ----
    {
        id: 'snip_moss_rule_caption',
        title: '官方 MOSS · 思维链自然语言句式框架',
        category: '官方MOSS·规则',
        tags: ['官方MOSS', '规则', '句式', '自然语言'],
        prompt: '[Count & gender tag, e.g. 1girl, solo], [if fanwork: mandatory Danbooru English tags: character_name (series), series_name — NEVER "X from Y"], [viewpoint & framing: e.g. eye-level / low-angle / over-the-shoulder, upper body / cowboy shot / full body], [pose, body orientation, hand/limb placement, gaze direction, facial expression], [canon appearance & body build + current outfit & fabric details] in [specific setting, foreground/midground/background layers, props, and any exact visible text in "double quotes"]. [Medium & lens aesthetic]. [Light source, direction, and color temperature contrast]. [Surface materials, palette, and mood].',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'rule',
        enabled: true,
    },
    {
        id: 'snip_moss_rule_tag_order',
        title: '官方 MOSS · 标签推荐顺序',
        category: '官方MOSS·规则',
        tags: ['官方MOSS', '规则', '标签', 'Tag', '二次元'],
        prompt: 'Official OpenMOSS USERGUIDE tag order: Quality -> Score -> Meta -> Year -> Character -> Series -> General (do not invent @artist tags; user Artist String is prepended separately). Example: best quality, highres, 1girl, solo, hatsune miku, vocaloid, blue hair, twin tails.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'rule',
        enabled: true,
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
        enabled: true,
    },
    // ---- Official MOSS-Image Reusable Vocabulary ----
    {
        id: 'snip_moss_vocab_viewpoint_pose',
        title: '官方 MOSS · 视角机位与人物姿势词库',
        category: '官方MOSS·词库',
        tags: ['官方MOSS', '词库', '视角', '机位', '姿势', '动作', '神态'],
        prompt: 'Viewpoint & Framing: eye-level | low-angle view, looking up | high-angle view, looking down | from behind | from side | over-the-shoulder view | first-person POV | dutch angle | close-up portrait | upper body | cowboy shot | full body | wide shot. Pose & Gaze: standing with weight shifted onto one leg | leaning against railing/wall | sitting cross-legged | kneeling | lying on side | walking mid-stride | turning head back over shoulder (looking back) | looking at viewer | looking away | downcast eyes | hand resting on hip/cheek/chin | holding prop naturally | fingers lightly curled | relaxed shoulders | dynamic contrapposto posture.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'vocab',
        enabled: true,
    },
    {
        id: 'snip_moss_vocab_camera',
        title: '官方 MOSS · 镜头透视与构图词库',
        category: '官方MOSS·词库',
        tags: ['官方MOSS', '词库', '镜头', '构图'],
        prompt: '35mm lens aesthetic, natural perspective | 50mm portrait lens | shallow depth of field | balanced negative space | candid photograph, slightly off-center | three-quarter rear view | heavily motion-blurred foreground figure framing the edge of the shot | blurred foreground edge adding depth | natural parallax and atmospheric depth | rule-of-thirds placement',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'vocab',
        enabled: true,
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
        enabled: true,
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
        enabled: true,
    },
    {
        id: 'snip_moss_vocab_fanwork',
        title: '官方 MOSS · 同人角色 Tag 强制写法与多人占位',
        category: '官方MOSS·词库',
        tags: ['官方MOSS', '词库', '同人', '角色', '人数', 'Tag'],
        prompt: 'MANDATORY TAG FORMAT for fanwork (NEVER write "X from Y"): Single: "1girl, solo, kazusa (blue archive), blue archive, ..." or "1girl, solo, furina (genshin impact), genshin impact, ...". Pair: "1girl, 1boy, fern (sousou no frieren), stark (sousou no frieren), sousou no frieren, ...". Group: "2girls, shiroko (blue archive), hoshino (blue archive), blue archive, ..." with explicit left/center/right spatial positions so every face, silhouette, and canon feature (hair, eyes, ears, halo, build) stays clearly separated and faithful.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'vocab',
        enabled: true,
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
        enabled: true,
    },
    {
        id: 'snip_moss_ex_007_crosswalk',
        title: '官方示例 007 · 同人角色融入写实街头（Kazusa）',
        category: '官方MOSS·示例',
        tags: ['官方MOSS', '示例', '同人', '街头', '黄昏', '人像', '竖图', '二次元'],
        prompt: '1girl, solo, kazusa (blue archive), blue archive, standing still at the edge of a crowded Tokyo crosswalk outside a busy train station on a damp, overcast dusk. Her short dark hair with soft magenta inner highlights frames her face, cat ears perked slightly beneath her distinctive glowing pink halo. She wears an oversized charcoal wool coat over a beige knit hoodie, a short pleated black skirt, black crew socks, and scuffed loafers, with a canvas tote bag slung over her shoulder. She holds a wired earphone in one hand as if pausing her music, looking slightly sideways with a quiet, unguarded expression while the evening rush hour flows around her.\n\nIn the immediate foreground, a heavily motion-blurred commuter in a dark coat walks right past the lens, partially framing the edge of the shot and giving it the raw, accidental feel of a candid street photograph. Around and behind her, a bustling crowd of out-of-focus pedestrians moves across the wet asphalt crosswalk under the muted glow of neon department store signs, traffic signals, and concrete office buildings. Natural ambient dusk lighting, eye-level medium shot, shallow depth of field, motion blur on the passing crowd, muted cool tones, and a cinematic sense of stillness amid urban chaos.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'example',
        enabled: true,
    },
    {
        id: 'snip_moss_ex_016_bedside',
        title: '官方示例 016 · 暖光室内同人角色人像（Hanako）',
        category: '官方MOSS·示例',
        tags: ['官方MOSS', '示例', '同人', '室内', '暖光', '卧室', '酒店', '人像'],
        prompt: '1girl, solo, hanako (blue archive), blue archive, cosplay, lying on her side along the edge of a double bed in a hotel room lit only by a warm bedside lamp. White sheets are rumpled, pillows stacked against the headboard. Long pink hair spills over one shoulder, a loose braid on the other, a white flower clip pinned near her ear, green eyes meeting the camera, a thin pale-pink halo glowing above her head.\nWearing her white sailor uniform with short sleeves, pink neck ribbon, gold buttons, pleated skirt, and white knee-high socks. One hand props her cheek; the other lightly tugs the end of the ribbon. Knees together, calves crossed, torso leaning slightly forward, lips parted, ears faintly flushed, looking at viewer from a slightly high intimate camera angle.\nBackground is only beige curtains, an unopened bottle of water on the nightstand, and a brown school bag on the carpet.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'example',
        enabled: true,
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
        enabled: true,
    },
    {
        id: 'snip_moss_ex_009_tag_amiya',
        title: '官方示例 009 · 标签串同人范例（Amiya）',
        category: '官方MOSS·示例',
        tags: ['官方MOSS', '示例', '标签', 'Tag', '同人', '二次元', 'Arknights'],
        prompt: 'general, 1girl, best quality, most attractive face, cosplay, amiya (arknights), arknights, with "Rhodes Island" on her clothes, carrying a sword',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'official_moss',
        kind: 'example',
        enabled: true,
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
        enabled: true,
    },
    {
        id: 'snip_demo_portrait',
        title: '樱花树下阅读（竖图示例）',
        category: '人像',
        tags: ['Latent', '竖图', '日系', '樱花', '阅读'],
        prompt: '1girl, solo, a young woman with long dark hair sitting beneath a blooming cherry blossom tree, upper body shot from eye-level, holding an open hardcover book with both hands, head tilted slightly downward with a gentle smile, soft morning sunlight filtering through pink petals, gentle breeze, warm anime illustration with clean lineart, soft watercolor shading, shallow depth of field.',
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'builtin',
        kind: 'example',
        enabled: true,
    },
    // ---- Built-in Comprehensive Anime / Game Series & Character Tag Library ----
    ...ANIME_TAG_SNIPPETS,
];

export const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    activeApiProfileId: 'api_latent_novelai',
    activePresetId: 'preset_latent_moss',
    apiProfiles: DEFAULT_API_PROFILES,
    promptPresets: DEFAULT_PROMPT_PRESETS,
    promptSnippets: DEFAULT_SNIPPETS,
    artistStrings: DEFAULT_ARTIST_STRINGS,
    activeArtistStringId: 'artist_default_clean',
    artistStringEnabled: false,
    characterProfiles: [],
    promptApi: DEFAULT_PROMPT_API,
    insertMode: INSERT_MODES.INLINE_MARKDOWN,
    saveToServer: true,
    maxHistory: 40,
    history: [],
    // Main AI marker injection & automatic pipeline
    injectPromptToChat: true,
    injectDepth: 0,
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
