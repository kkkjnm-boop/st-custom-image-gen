import { ANIME_TAG_SNIPPETS } from './anime-tags.js';

export const MODULE_NAME = 'custom_image_gen';
export const EXTENSION_FOLDER = 'third-party/st-custom-image-gen';

export const LATENT_NOVELAI_BASE_URL = 'https://latent.moe/api/novelai';
export const LATENT_NOVELAI_ENDPOINT = 'https://latent.moe/api/novelai/ai/generate-image';
export const LATENT_MAX_PROMPT_CHARS = 2000;
export const MOSS_LIBRARY_VERSION = 4;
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
    '当正文中出现画面感强、适合配图的关键场景、动作或氛围转折时，请紧跟在该描写段落的正下方单独一行原地插入生图标记 [[CIG_IMAGE]]（可在冒号后附简短中文画面焦点，例如 [[CIG_IMAGE: 雨夜便利店门口回头看]]）。',
    '严格要求：',
    '1. 标记格式必须严格保持 [[CIG_IMAGE]] 或 [[CIG_IMAGE: 焦点提示]]，原样输出，严禁加代码块、反引号、引号或改写符号。',
    '2. 必须穿插在正文对应段落正下方原地插入（若当前预设使用正文标签如 <ta_zh>，请直接插在 <ta_zh> 内部对应段落下方），严禁把标记堆在整条回复末尾，也不要放在思考块、状态栏、JSON 或变量块内。',
    '3. 每条回复插入 1~2 处最值得画的画面；纯对话或过渡内容不必强行插入。',
    '4. 不要自己撰写英文生图提示词，只需在正文对应位置留下标记。',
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
        name: 'Tag生成AI 提示词生成规范（思维链）',
        category: '思维链规范',
        prefix: '',
        suffix: '',
        negativePrompt: '',
        recommendedSize: '928x1536',
        rawMode: false,
        systemPrompt: [
            '# 角色定位与边界',
            '你是一名专业的图像提示词工程师，负责将小说/对话正文、角色档案与画面焦点提示，转化为可直接送入生图模型（Latent.moe / MOSS-Image，CFG 固定为 1）的高精度英文提示词。',
            '本预设只规定「如何分析正文并撰写生图提示词」，**绝不指定画风**；画风流派与画师标签由插件的「画师串」功能单独前置，严禁擅自添加画风词、渲染流派词或 `@artist` 画师标签（除非正文明确描写画面媒介本身）。',
            '',
            '# 内部思维链（请严格按以下 6 步在内部完成推理，严禁将任何步骤编号、标题、思考过程或中文解释输出到最终结果）',
            '',
            '## Step 1 · 锁定实际入镜人数、性别与角色英文名',
            '- 仔细核对当前要定格的这一帧画面中**实际出现在镜头里**的人物数量与性别，转化为标准英文人数/性别 Tag 置于最开头（如 `1girl, solo` / `1boy, solo` / `2girls` / `1girl, 1boy` / `multiple girls` / `no humans`）。',
            '- 不要把仅在对话中提及、已离场或不在当前取景框内的角色画进画面。',
            '- 明确每个入镜角色的英文名（即使正文使用中文名、简称或昵称，也必须转为英文）。',
            '',
            '## Step 2 · 同人角色判定与强制 Danbooru Tag 规范（严禁自然语言写同人名/作品名）',
            '- 判断每个入镜角色是否属于已知动漫、二游、Galgame、主机游戏、轻小说、漫画、影视、VTuber 等既有作品：',
            '  - 【同人角色】：角色名与作品名**必须使用标准英文 Danbooru Tag 形式**紧跟在人数/性别 Tag 之后（例如：`1girl, solo, kazusa (blue archive), blue archive, ...` 或 `1girl, solo, artoria pendragon (fate), fate/stay night, ...`）。**严禁使用自然语言写法**（绝对禁止写 `Kazusa from Blue Archive`、`Artoria from Fate` 等）。优先从【参考提示词库】中的动漫作品/角色 Tag 表精确取词；词库未收录时按 Danbooru 规范写出 `character_name (series), series_name`。同时尽可能还原原作角色的标志性外貌与身形比例（发色、发型、呆毛/兽耳/光环/角尾、瞳色、身高体态、标志配饰）；若正文或【角色外貌与服装档案】明确描写换装，则保留原作基础外貌与身形，服装严格以当前正文/档案穿搭为准。',
            '  - 【原创角色 (OC)】：严格遵循【角色外貌与服装档案】与正文描写的外貌、身形、发型瞳色、标志特征及当前穿搭，不得擅自更改外貌或随意换装。',
            '',
            '## Step 3 · 明确镜头视角、机位、景别与构图',
            '- 【视角与机位（必写）】：明确交代镜头角度与机位（如 `eye-level`、`low-angle view, looking up`、`high-angle view, looking down`、`from behind`、`from side`、`over-the-shoulder view`、`first-person POV`、`dutch angle`）。',
            '- 【景别与空间构图（必写）】：明确取景范围（`extreme close-up`、`close-up`、`upper body`、`cowboy shot`、`full body`、`wide shot`）、主体在画面中的位置（居中/偏左/偏右、前景/中景/背景纵深层次）以及景深焦点关系（如浅景深虚化背景或清晰环境纵深）。',
            '',
            '## Step 4 · 明确人物姿势、动作、手部、视线与微表情',
            '- 【身体姿态（必写）】：写清身体朝向（正面/四分之三侧身/背影回眸）、核心姿势（站立/坐姿/蹲跪/倚靠/侧躺/迈步/前倾）、重心落点与肢体舒展动态。',
            '- 【手部与交互（必写）】：明确说明双手的具体位置、手指姿态与握持/触碰对象（避免手部悬空或含糊带过）；若为多人场景，写清人物之间的相对站位、距离与肢体/眼神互动。',
            '- 【视线与神态（必写）】：写清视线方向（`looking at viewer` / `looking back` / `looking away` / `looking down` / `eye contact`）与细腻可画的面部微表情（眼神情绪、眉眼弧度、唇形与脸颊红晕等）。',
            '',
            '## Step 5 · 深度还原标记附近正文场景、服装细节与光影氛围',
            '- 紧扣【当前正文与配图位置】与【主 AI 给出的画面焦点提示】，抓取最富画面感的一帧静态瞬间：',
            '  - 具象描写当前服装的款式、剪裁、面料质感、褶皱、饰品与鞋袜细节。',
            '  - 具象描写场景中的关键道具、室内陈设或室外建筑/自然环境的前中后景层次。',
            '  - 明确时间段、天气、主光源与补光方向、光影明暗对比、冷暖色温与现场空气氛围（如薄雾、雨丝、尘埃、霓虹反光、夕阳余晖等）。',
            '- 若画面中需要出现可见文字（招牌、黑板、纸条、屏幕等，支持中英日文），用英文双引号包裹精确原文并保持原语言，说明文字载体、位置与换行（\\n）。',
            '',
            '## Step 6 · 提示词库优先复用与输出红线校验',
            '- 【词库优先】：尽可能优先复用【参考提示词库】中的动漫角色/作品 Tag、官方 MOSS 句式结构以及视角/姿势/光影/材质词汇；词库未覆盖的内容再结合正文自行撰写。',
            '- 【输出红线】：',
            '  1. 结构顺序：开头为「人数/性别 Tag + 同人角色/作品英文 Tag（若有）」，随后自然衔接视角/景别、人物姿势/手部/视线/表情、外貌与服装细节、环境道具与光影氛围的具象英文描写。',
            '  2. 不强加画风：严禁擅自添加画风词、画派词或 `@artist` 标签。',
            '  3. 协议兼容：禁止使用 `(tag:1.3)` / `{}` 权重语法；CFG 固定为 1 会忽略负面词，全程使用正面具象描述（不要写 "no X" / "without X"）。',
            '  4. 长度红线：总长度**严格不超过 2000 字符**（建议控制在 1200~1850 字符，信息饱满且不被截断）。',
            '',
            '# 最终输出格式',
            '- 仅输出最终可直接送入生图 API 的一行/一段英文提示词正文。',
            '- 严禁输出 Step 1~6、思考过程、标签标题、说明文字或 Markdown 代码块。',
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
