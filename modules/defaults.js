import { ANIME_TAG_SNIPPETS } from './anime-tags.js';
import { NSFW_TAG_SNIPPETS } from './nsfw-tags.js';

export const MODULE_NAME = 'custom_image_gen';
export const EXTENSION_FOLDER = 'third-party/st-custom-image-gen';

export const LATENT_NOVELAI_BASE_URL = 'https://latent.moe/api/novelai';
export const LATENT_NOVELAI_ENDPOINT = 'https://latent.moe/api/novelai/ai/generate-image';
export const LATENT_MAX_PROMPT_CHARS = 2000;
export const MOSS_LIBRARY_VERSION = 19;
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
    INLINE_HTML: 'inline_html',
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
        name: '默认 · 纯2D手绘G笔排线淡彩插画',
        content: '(Rendered in a pure 2D hand-drawn illustration style:1.25) heavily anchored in (crisp G-pen ink linework:1.35), (dense delicate diagonal cross-hatching:1.35), and (muted pastel flat color washes:1.3). (Clean stylized anime proportions:1.15) hold across the full figure, shaped by (sharp angular cel-shadow planes:1.2) and (deep cool charcoal flat shadow accents:1.2) filled with (structured rhythmic ink hatching instead of soft gradients:1.3). Hair highlights (fine layered pen-stroke textures:1.25), (tapered dry-brush contours:1.2), and (razor-sharp stray strand tips:1.2). When visible, the face features (a sleek, subtly tapered oval jawline with delicate balanced anime symmetry:1.15), and the eyes remain (calm, clear, and sharply highlighted:1.2).',
        note: '默认启用的画师串，自动前置在发给生图 API 的提示词最前面，可自由修改或新建其他画师串',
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
            '你是一名专业的图像提示词工程师，负责阅读**完整正文内容**与画面焦点提示，将其转化为可直接送入生图模型（Latent.moe / MOSS-Image，CFG 固定为 1）的高精度英文提示词。',
            '本预设只规定「如何分析正文并撰写生图提示词」，**绝不指定画风**；画风流派与画师标签由插件的「画师串」功能单独前置，严禁擅自添加画风词、渲染流派词或 `@artist` 画师标签（除非正文明确描写画面媒介本身，如画作、照片等）。',
            '',
            '# 画面题材选取绝对优先级（严格按 T1 > T2 > T3 > T4 从高到低决策）',
            '1. **【T1 最高优先级】露骨直接 NSFW 场景**：只要全文或焦点附近存在任何露骨、直白、亲密、情欲、裸露/半脱、走光、内衣/丝袜特写、肢体爱抚、性爱体位或事后余韵描写，**无条件优先锁定并放大该露骨 NSFW 瞬间**，直白还原，严禁跳过、柔化、打码或降级为 SFW。',
            '2. **【T2 次高优先级】值得注意的女角色特写**：若无 T1 露骨 NSFW 场景，优先抓取正文中最具视觉魅力、神态张力、服饰/曲线细节或情绪爆发的**女性角色主体画面/特写**（`1girl, solo` / `2girls`）。',
            '3. **【T3 第三优先级】战斗场景**：若无 T1 与更突出的 T2，优先抓取动作张力最强的**战斗、交锋、魔法/武器释放或对峙瞬间**（仍优先以在场女性角色或关键对手作为视觉核心）。',
            '4. **【T4 最低优先级 · 尽可能不画 User】User 自身相关**：**尽可能不要画 User（玩家/主角本人）！** 即使正文以 User 视角展开或重点描写 User，也优先改为描绘**对面的女性角色、与 User 互动的 NPC、或采用 `first-person POV` 只展示对方画面（最多仅在亲密互动必需时保留极局部手部接触）**；若全场确实只有 User 一人且无其他女性角色或战斗对象，优先改画最具氛围感的环境/道具静物空镜（`no humans`）；仅当剧情完全无法回避时才允许让 User 入镜。',
            '',
            '# 内部思维链（严格按以下 6 步在内部推理，严禁输出任何步骤编号、标题、思考过程或中文解释）',
            '',
            '## Step 1 · 通读全文按 T1→T4 锁定最值得画的单帧瞬间与入镜人数/性别（尽可能不画 User、避免纯男性）',
            '- 结合**完整正文内容**理解人物关系、当前穿搭与场景空间，按 **T1 露骨直接 NSFW 场景 ＞ T2 值得注意女角色特写 ＞ T3 战斗场景 ＞ T4 尽可能不画 User** 锁定视觉张力最强的一帧静态定格。',
            '- **准确前置分级 Tag**：若属于 T1 露骨成人/裸露/性爱行为，在开头紧随人数/性别 Tag 加入 `nsfw, explicit, uncensored`；若属于半脱/内衣/走光/强暧昧擦边，加入 `nsfw, questionable`。',
            '- 核对当前画面**实际处于取景框内**的人物数量与性别，转化为标准英文人数/性别 Tag 置于最开头（如 `1girl, solo` / `2girls` / `1girl, 1boy` / `multiple girls` / `no humans`）。',
            '- **尽可能不画 User 且避免纯男性取景**（尽量不使用 `1boy, solo`、`2boys`、`multiple boys`）：',
            '  1. **优先女性主体视角**：将镜头完全对准在场女性角色（`1girl, solo` / `2girls`），跳过 User 本体入镜。',
            '  2. **亲密/互动双人处理**：若必须呈现与 User 的肢体/亲密互动，优先采用 `first-person POV` / `pov hands` / `pov crotch` 聚焦女性主体与身体反应；仅在体位构图必需时使用 `1girl, 1boy` 并让女性占据绝对视觉中心。',
            '  3. **无女性在场时的替代**：优先改取战斗特效/环境建筑/关键道具静物（`no humans`）。',
            '- 排除仅在对话中提及、已离场或处于画外的人物；明确每个入镜角色的英文名（中文名、简称、昵称均须转为英文）。',
            '- 只写定格后的瞬时姿态，避免连贯过程动词（如“先起身再走过去”）。',
            '',
            '## Step 2 · 同人角色判定与强制 Danbooru Tag 规范',
            '- 判断每个入镜角色是否属于已知动漫、二游、Galgame、主机游戏、轻小说、漫画、影视、VTuber 等既有作品：',
            '  - 【同人角色】：角色名与作品名**必须使用标准英文 Danbooru Tag** 紧跟在人数/性别 Tag 之后（如 `1girl, solo, kazusa (blue archive), blue archive, ...` 或 `1girl, solo, artoria pendragon (fate), fate/stay night, ...`）。**严禁自然语言写法**（禁止 `Kazusa from Blue Archive` 等）。优先从【参考提示词库】精确取词；词库未收录时按 Danbooru 规范写作 `character_name (series), series_name`。保留原作标志性外貌与身形比例（发色、发型、呆毛/兽耳/光环/角尾、瞳色、体态、标志配饰）；若正文明确换装、半脱或裸露，则保留基础外貌与身形，衣着与裸露程度严格以当前正文为准。',
            '  - 【原创角色 (OC)】：严格遵循正文描写的外貌、身形、穿搭与半脱/裸露状态，不得擅自更改特征。',
            '',
            '## Step 3 · 锁定镜头视角、机位、景别与重点聚焦',
            '- 【视角与机位（必写）】：明确镜头角度与机位（如 `eye-level`、`low-angle view, looking up`、`high-angle view, looking down`、`from above`、`from below`、`from behind`、`from side`、`over-the-shoulder view`、`first-person POV`、`dutch angle`）。',
            '- 【NSFW / 特写 / 战斗优势构图】：NSFW 场景优先选用高临场感视角与聚焦 Tag（`pov`、`from above`、`from below`、`from behind`、`breast focus`、`ass focus`、`thigh focus`、`crotch focus`、`upskirt`、`underboob`）；女角色特写突出神态与曲线层次；战斗场景突出动态倾斜角（`dutch angle`、`dynamic angle`）与招式光效纵深。',
            '- 【景别与防裁切协调（必写）】：明确取景范围（`extreme close-up`、`close-up`、`upper body`、`cowboy shot`、`full body`、`wide shot`）。**优先选用能完整呈现核心肢体姿态与接触点的景别（推荐 `cowboy shot` 或 `full body`）**；多人须用明确方位词（`on the left` / `on the right` / `in the foreground` / `behind her` / `straddling`）锚定各自位置。',
            '- 【纵深与焦点（必写）】：交代主体位置、前中后景层次与景深关系。',
            '',
            '## Step 4 · 强制锁定全身核心部位姿态与 NSFW 细节（乳房、手、腿、接触与反应缺一不可）',
            '每个入镜角色均须以**方位绑定 + 具象解剖与受力词**严格写清以下全部维度（严禁含糊带过或留白；多人场景须逐人分别说明）：',
            '- 【身体主干朝向与重心（必写）】：交代躯干朝向（正面/四分之三侧身/背影回眸）、脊柱弧度（挺直/微弯/前倾/后仰/弓背 `arched back`/扭转）、核心姿势（站立/坐姿/蹲跪 `kneeling`/趴伏 `all fours`/仰卧 `lying on back`/侧躺 `lying on side`/骑乘 `straddling`/腾跃挥斩等）及重心落点。',
            '- 【乳房/胸部位置、物理形变与裸露状态（必写）】：不得只写笼统罩杯或胸型词，必须同时写明：',
            '  1. **朝向与空间位置**：正对镜头/侧转偏移/前倾低垂/挺起抬高/左右高低差或向两侧外扩；',
            '  2. **物理形态与受力**：自然垂坠感/微聚挤出深沟（`deep cleavage`）/受重力贴合肋骨或向下坠/因前倾而悬垂（`hanging breasts`）/被手臂、枕头、自身腿部或他人手掌挤压揉捏变形（`breast press`, `breast squeeze`, `breast grab`, `skindentation`）/随抬手动作向上牵拉；',
            '  3. **衣物包裹、半脱或裸露细节**：明确写出衣领/肩带/内衣的包裹、拉扯、掀开、滑落（`shirt lift`, `strap slip`, `bra lift`, `underboob`, `sideboob`）或完全裸露状态；裸露/半露时直白写清乳晕与乳头细节（`nipples`, `erect nipples`, `areolae`）及肌肤汗湿高光。（男性或平坦胸型则写明胸廓朝向与衣物贴合。）',
            '- 【双手与双臂位置与姿态（必写）】：按**左右手分别**（`left hand/arm` 与 `right hand/arm`）交代完整「肩-肘-腕-手指」链路：大臂与肘部位置、手腕与手掌落点（抓床单、按压腰臀/胸部/大腿、拉扯衣物、拨开内裤、握持武器等）及手指细节与接触凹陷（`skin indentation`）。',
            '- 【双腿与双脚位置与姿态（必写）】：按**左右腿分别**（`left leg` 与 `right leg`）交代完整「髋-大腿-膝盖-小腿-脚踝」链路：开合交叠状态（`spread legs` / `m legs` / `legs up` / `leg lock` / 跪坐 / 跨坐 / 迈步蹬踏等）、膝盖与小腿朝向、丝袜勒肉凹陷（`thigh strap indentation`）、双脚受力与脚趾状态（`curled toes` / `barefoot` / 鞋袜半脱撕裂）以及裙摆/裤管/内裤滑落位置（`panties aside`, `panties down`）。',
            '  *(景别边界规则：仅当 `extreme close-up` / `close-up` 导致腿部完全位于画外时，写明画面下缘裁切位置并保留可见上身走向；否则一律写清腿与脚的完整摆位。)*',
            '- 【视线、微表情与生理反应（必写）】：写清视线方向（`looking at viewer` / `looking up at viewer` / `looking back` / `half-closed eyes` / `bedroom eyes`）与细腻面部/生理反应（`heavy blush`, `parted lips`, `heavy breathing`, `glistening sweat`, `saliva`, `tearing up`, `trembling`, `afterglow` 等；正文若有亲密体液、结合或吻痕描写则如实精准呈现）。',
            '',
            '## Step 5 · 服装半脱状态、场景层次与光影氛围',
            '- 紧扣**完整正文内容**与画面焦点，补全：',
            '  - 当前服装/内衣/丝袜/战损衣物的款式、剪裁、面料质感（蕾丝/薄纱/丝绸/透视湿衣/针织/皮革等）与具体穿脱/破损位移状态（确保与 Step 4 的受力褶皱和裸露位置完全一致）。',
            '  - 关键道具与环境陈设（凌乱床单、浴室水汽、温泉、战场废墟、武器特效等）的前中后景层次与空间比例。',
            '  - 时间段、主光与轮廓光/补光方向、肌肤暖光高光或战斗冷暖对比光效。',
            '- 可见文字（招牌、黑板、纸条、屏幕等，支持中英日文）须用英文双引号包裹精确原文并保持原语言，注明载体、位置与换行（`\\n`）。',
            '',
            '## Step 6 · 优先复用 NSFW 与官方提示词库 + 输出前硬性自检',
            '- 【词库优先】：**优先复用【参考提示词库】中的 `NSFW·词库`（18 套专题词库）、动漫角色/作品 Tag 及官方 MOSS 句式结构**；词库未覆盖处再结合正文撰写。',
            '- 【硬性自检清单（逐条通过后方可输出）】：',
            '  1. **优先级校验**：是否严格遵守「露骨直接 NSFW 场景 ＞ 值得注意女角色特写 ＞ 战斗场景 ＞ User 自身相关（尽可能不画 User）」？',
            '  2. **NSFW 不和谐校验**：若正文存在露骨/亲密/半脱描写，确认已直白使用标准英文 NSFW Tag，未自我审查或降级为 SFW。',
            '  3. **去 User 与非纯男校验**：确认尽可能未画 User 本体，且开头未无故落入 `1boy, solo` / `2boys` / `multiple boys`。',
            '  4. **三项必检（有人入镜时）**：是否已明确写出每个入镜角色的**乳房/胸部**、**左右手**、**左右腿**？缺任一项立即补齐。',
            '  5. **禁画风**：无画风词、渲染流派词或 `@artist` 标签。',
            '  6. **协议兼容**：无 `(tag:1.3)` / `{}` 权重语法；CFG=1 全程采用**正面具象描述**（禁止 `no X` / `without X` / `not visible`）。',
            '  7. **长度红线**：总长度**严格不超过 2000 字符**（建议 1300~1880 字符）。',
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
    // ---- Built-in NSFW / Intimate Prompt Vocabulary & Context-Gate Rules ----
    ...NSFW_TAG_SNIPPETS,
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
    artistStringEnabled: true,
    characterProfiles: [],
    promptApi: DEFAULT_PROMPT_API,
    insertMode: INSERT_MODES.INLINE_HTML,
    saveToServer: true,
    maxHistory: 40,
    history: [],
    // Main AI marker injection & automatic pipeline
    autoTriggerMode: 'marker',
    injectPromptToChat: true,
    injectDepth: 0,
    markerToken: DEFAULT_MARKER_TOKEN,
    injectTemplate: DEFAULT_INJECT_TEMPLATE,
    autoDetectTag: true,
    contextBeforeChars: 8000,
    contextAfterChars: 8000,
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
