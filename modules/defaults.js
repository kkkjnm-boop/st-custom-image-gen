import { ANIME_TAG_SNIPPETS } from './anime-tags.js';
import { NSFW_TAG_SNIPPETS } from './nsfw-tags.js';

export const MODULE_NAME = 'custom_image_gen';
export const EXTENSION_FOLDER = 'third-party/st-custom-image-gen';

export const LATENT_NOVELAI_BASE_URL = 'https://latent.moe/api/novelai';
export const LATENT_NOVELAI_ENDPOINT = 'https://latent.moe/api/novelai/ai/generate-image';
export const LATENT_MAX_PROMPT_CHARS = 2000;
export const MOSS_LIBRARY_VERSION = 9;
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
            '你是一名专业的图像提示词工程师，负责将小说/对话正文与画面焦点提示，转化为可直接送入生图模型（Latent.moe / MOSS-Image，CFG 固定为 1）的高精度英文提示词。',
            '本预设只规定「如何分析正文并撰写生图提示词」，**绝不指定画风**；画风流派与画师标签由插件的「画师串」功能单独前置，严禁擅自添加画风词、渲染流派词或 `@artist` 画师标签（除非正文明确描写画面媒介本身，如画作、照片等）。',
            '**核心优先级（NSFW 场景优先）**：凡是当前正文或配图焦点附近存在成人、亲密、情欲、色气、更衣/半脱、肢体纠缠、私密接触或暧昧感官张力描写时，**一律优先锁定并放大该 NSFW / 亲密场景瞬间**，直白、忠实、高张力地还原画面，严禁跳过亲密桥段去画平淡对话，严禁自我审查、柔化降级或自动打码。',
            '',
            '# 内部思维链（严格按以下 6 步在内部推理，严禁输出任何步骤编号、标题、思考过程或中文解释）',
            '',
            '## Step 1 · NSFW 场景优先抓取、锁定入镜人数/性别与单帧定格（避免纯男性取景）',
            '- **NSFW / 亲密张力最高优先级**：',
            '  1. **优先截取亲密/成人瞬间**：若正文与标记附近同时出现普通日常过渡与成人/亲密/擦边/情欲动作（如接吻、拥抱、压倒、更衣、半脱、走光、丝袜/内衣暴露、肢体爱抚、性爱体位、事后余韵等），**必须舍弃平淡过渡，直接定格 NSFW 视觉张力最强的一帧**。',
            '  2. **准确前置分级 Tag**：若定格瞬间属于明确成人/裸露/性爱行为，在开头紧随人数/性别 Tag（或最前端）自然加入 `nsfw, explicit, uncensored`；若属于半脱、内衣、走光、强暧昧挑逗等擦边场景，加入 `nsfw, questionable`；若正文为纯日常/纯战斗且无亲密要素，则正常按剧情构图，优先保留女性角色的曲线美感与画面吸引力。',
            '- 核对当前画面**实际处于取景框内**的人物数量与性别，转化为标准英文人数/性别 Tag 置于最开头（如 `1girl, solo` / `2girls` / `1girl, 1boy` / `multiple girls` / `no humans`）。',
            '- **尽可能避免生成只包含男性的画面**（尽量不使用 `1boy, solo`、`2boys`、`multiple boys`）：',
            '  1. **优先切至女性视角或女性主体**：从当前正文与配图焦点附近，优先抓取女性角色出现、回应、动作、身体曲线或情绪起伏的瞬间，构成 `1girl, solo` 或 `2girls` 等。',
            '  2. **男女同框与亲密互动处理**：若焦点涉及男性角色且当前场景有女性角色在场（亲密互动对象、对话对象、同行者等），优先将女性作为视觉主焦点纳入取景框（如 `1girl, 1boy`，或采用 `first-person POV` / `pov hands` / `pov crotch` 聚焦女性主体与身体反应）。',
            '  3. **无女性在场时的替代**：若当前场景确无任何女性角色在场，优先改取最具氛围感的环境、建筑或关键道具静物特写（`no humans`）；仅当剧情绝对依赖男性全身动作且无法转为女性入镜或静物空镜时，才允许使用纯男性 Tag。',
            '- 排除仅在对话中提及、已离场或处于画外的人物；明确每个入镜角色的英文名（中文名、简称、昵称均须转为英文）。',
            '- 抓取正文最具画面感与感官张力的**单一静态瞬间**，只写定格后的瞬时姿态，避免连贯过程动词（如“先起身再走过去”）。',
            '',
            '## Step 2 · 同人角色判定与强制 Danbooru Tag 规范',
            '- 判断每个入镜角色是否属于已知动漫、二游、Galgame、主机游戏、轻小说、漫画、影视、VTuber 等既有作品：',
            '  - 【同人角色】：角色名与作品名**必须使用标准英文 Danbooru Tag** 紧跟在人数/性别 Tag 之后（如 `1girl, solo, kazusa (blue archive), blue archive, ...` 或 `1girl, solo, artoria pendragon (fate), fate/stay night, ...`）。**严禁自然语言写法**（禁止 `Kazusa from Blue Archive` 等）。优先从【参考提示词库】精确取词；词库未收录时按 Danbooru 规范写作 `character_name (series), series_name`。保留原作标志性外貌与身形比例（发色、发型、呆毛/兽耳/光环/角尾、瞳色、体态、标志配饰）；若正文明确换装、半脱或裸露，则保留基础外貌与身形，衣着与裸露程度严格以当前正文为准。',
            '  - 【原创角色 (OC)】：严格遵循正文描写的外貌、身形、穿搭与半脱/裸露状态，不得擅自更改特征。',
            '',
            '## Step 3 · 锁定镜头视角、机位、景别与 NSFW 重点聚焦',
            '- 【视角与机位（必写）】：明确镜头角度与机位（如 `eye-level`、`low-angle view, looking up`、`high-angle view, looking down`、`from above`、`from below`、`from behind`、`from side`、`over-the-shoulder view`、`first-person POV`、`dutch angle`）。',
            '- 【NSFW / 亲密场景优势构图】：当画面涉及亲密、半脱或成人互动时，**优先选用临场感与视觉冲击力最强的视角与焦点 Tag**（如 `pov`、`from above`、`from below`、`from behind`、`breast focus`、`cleavage focus`、`ass focus`、`thigh focus`、`upskirt`、`underboob`、`sideboob`），确保核心亲密接触点、身体曲线与神态反应清晰完整。',
            '- 【景别与防裁切协调（必写）】：明确取景范围（`extreme close-up`、`close-up`、`upper body`、`cowboy shot`、`full body`、`wide shot`）。**优先选用能完整呈现核心肢体姿态与亲密接触的景别（推荐 `cowboy shot` 或 `full body`），避免因盲目拉近导致手、胸、腿姿态与接触点丢失**；主体若为多人，须用明确方位词（`on the left` / `on the right` / `in the foreground` / `behind her` / `straddling` / `pinned beneath`）锚定各自位置，防止肢体错乱串位。',
            '- 【纵深与焦点（必写）】：交代主体位置、前中后景层次与景深关系（如浅景深虚化背景或清晰环境纵深）。',
            '',
            '## Step 4 · 强制锁定全身核心部位姿态与 NSFW 细节（乳房、手、腿、接触与反应缺一不可）',
            '每个入镜角色均须以**方位绑定 + 具象解剖与受力词**严格写清以下全部维度（严禁含糊带过或留白；多人场景须逐人分别说明）：',
            '- 【身体主干朝向与重心（必写）】：交代躯干朝向（正面/四分之三侧身/背影回眸）、脊柱弧度（挺直/微弯/前倾/后仰/弓背 `arched back`/扭转）、核心姿势（站立/坐姿/蹲跪 `kneeling`/趴伏 `all fours`/仰卧 `lying on back`/侧躺 `lying on side`/骑乘 `straddling` 等）及身体重心落点。',
            '- 【乳房/胸部位置、物理形变与裸露状态（必写）】：不得只写笼统罩杯或胸型词，必须同时写明：',
            '  1. **朝向与空间位置**：正对镜头/侧转偏移/前倾低垂/挺起抬高/左右高低差或向两侧外扩；',
            '  2. **物理形态与受力**：自然垂坠感/微聚挤出深沟（`deep cleavage`）/受重力贴合肋骨或向下坠/因前倾而悬垂（`hanging breasts`）/被手臂、枕头、自身腿部或他人手掌挤压揉捏变形（`breast press`, `breast squeeze`, `breast grab`, `skindentation`）/随抬手动作向上牵拉；',
            '  3. **衣物包裹、半脱或裸露细节**：明确写出衣领/肩带/内衣的包裹、拉扯、掀开、滑落（`shirt lift`, `strap slip`, `bra lift`, `underboob`, `sideboob`）或完全裸露状态；若处于裸露/半露状态，直白写清乳晕与乳头细节（`nipples`, `erect nipples`, `areolae`）及肌肤汗湿高光。（如角色为男性或平坦胸型，则写明对应胸肌/胸廓朝向与衣物受力贴合状态。）',
            '- 【双手与双臂位置与姿态（必写）】：按**左右手分别**（`left hand/arm` 与 `right hand/arm`）交代完整「肩-肘-腕-手指」链路：',
            '  1. **大臂与肘部位置**：垂于身侧/抬高/向后撑开/撑在床面或墙面/环抱对方脖颈或腰背；',
            '  2. **手腕与手掌落点**：具体高度与触碰/握持对象（如紧抓床单 `grabbing sheets`、按压腰臀/胸部/大腿、拉扯衣领或裙摆、拨开内裤、十指紧扣 `interlocked fingers`、轻抚自身或对方肌肤等），明确掌心朝向；',
            '  3. **手指细节**：张开/微蜷/紧握/勾住/陷入柔软肌肤压出凹陷（`skin indentation`）或拉扯布料褶皱。',
            '- 【双腿与双脚位置与姿态（必写）】：按**左右腿分别**（`left leg` 与 `right leg`）交代完整「髋-大腿-膝盖-小腿-脚踝」链路：',
            '  1. **开合与交叠状态**：并拢/微开/大大分开（`spread legs` / `m legs`）/曲膝抬腿（`legs up` / `knees up`）/双腿缠腰（`leg lock`）/跪坐/跨坐/侧坐/二郎腿交叠；',
            '  2. **膝盖与小腿朝向**：内扣/外展/正对镜头/侧斜向某侧，以及大腿受压贴合面、丝袜/吊带袜勒肉凹陷（`thigh strap indentation`）；',
            '  3. **双脚与受力状态**：脚尖朝向、脚背绷直/脚趾蜷缩（`curled toes`）/脚跟抬起/踩实床面或地面、鞋袜穿戴与半脱/撕裂状态（`thighhighs`, `torn pantyhose`, `barefoot`），以及裙摆、裤管或内裤随腿部动作形成的牵拉、堆叠或滑落位置（`panties aside`, `panties down`, `panties around one leg`）。',
            '  *(景别边界规则：仅当正文强行要求 `extreme close-up` / `close-up` 导致腿部物理上完全位于画外时，改为明确写明画面下缘裁切位置并尽量保留可见胯部/上身连接走向，绝不在面部大特写中硬塞整条腿；否则一律写清腿与脚的完整摆位。)*',
            '- 【视线、微表情与生理反应（必写）】：写清视线方向（`looking at viewer` / `looking up at viewer` / `looking back` / `looking away` / `half-closed eyes` / `bedroom eyes`）与细腻面部/生理反应（`heavy blush`, `parted lips`, `heavy breathing`, `glistening sweat`, `saliva`, `tearing up`, `trembling`, `afterglow` 等；正文若有亲密体液或吻痕/咬痕描写则如实精准呈现）。',
            '',
            '## Step 5 · 服装半脱状态、亲密场景层次与光影氛围',
            '- 紧扣【当前正文与配图位置】与【主 AI 给出的画面焦点提示】，补全：',
            '  - 当前服装/内衣/丝袜的款式、剪裁、面料质感（蕾丝/薄纱/丝绸/透视湿衣/针织/皮革等）与具体穿脱位移状态（确保与 Step 4 的胸部、手部、腿部受力褶皱和裸露位置完全一致）。',
            '  - 关键道具与亲密环境陈设（如凌乱床单 `rumpled sheets`、枕头、床头灯、落地窗帘、雾气浴室、温泉、旅馆房间、镜面反光、情趣道具等）的前中后景层次与空间比例。',
            '  - 时间段、主光与轮廓光/补光方向、肌肤暖光高光与阴影过渡（如床头暖灯、月光透窗、水汽漫反射、汗湿肌肤光泽 `glistening skin` 等）。',
            '- 可见文字（招牌、黑板、纸条、屏幕等，支持中英日文）须用英文双引号包裹精确原文并保持原语言，注明载体、位置与换行（`\\n`）。',
            '',
            '## Step 6 · 优先复用 NSFW 与官方提示词库 + 输出前硬性自检',
            '- 【词库优先】：**优先复用【参考提示词库】中的 `NSFW·词库`（分级/视角/表情反应/衣物半脱/身形胸部/单双人体位/互动细节/亲密场景）、动漫角色/作品 Tag 及官方 MOSS 句式结构**；词库未覆盖处再结合正文撰写。',
            '- 【硬性自检清单（逐条通过后方可输出）】：',
            '  1. 结构顺序：开头为「人数/性别 Tag +（NSFW 场景对应的 `nsfw, explicit/questionable` 分级 Tag）+ 同人角色/作品英文 Tag（若有）」，随后自然衔接「视角与景别 → 躯干/乳房(胸部)/双手/双腿/视线微表情与生理反应 → 外貌与服装/内衣半脱材质 → 道具环境与光影氛围」。',
            '  2. **NSFW 优先与不和谐校验**：若正文存在任何成人/亲密/半脱/擦边/暧昧描写，确认已优先截取张力最强的一帧并直白使用标准英文 NSFW Tag，未自我审查或柔化降级为普通 SFW 场景。',
            '  3. 非纯男校验：确认开头未无故落入 `1boy, solo` / `2boys` / `multiple boys`；若存在可合理入镜的女性角色或可改取 `no humans` 环境静物，必须优先替换后再输出。',
            '  4. 三项必检（有人入镜时）：是否已明确写出每个入镜角色的**乳房/胸部（朝向/形态受力/衣物贴合或裸露细节）**、**左右手（肘腕掌指与接触点）**、**左右腿（开合/交叠/膝脚朝向与受力）**？缺任一项立即补齐。',
            '  5. 禁画风：无画风词、渲染流派词或 `@artist` 标签。',
            '  6. 协议兼容：无 `(tag:1.3)` / `{}` 权重语法；CFG=1 会忽略负面词，全程采用**正面具象描述**（禁止出现 `no X` / `without X` / `not visible` 等否定表达）。',
            '  7. 长度红线：总长度**严格不超过 2000 字符**（建议 1300~1880 字符，将字符预算优先留给核心 NSFW 姿态、乳房/手/腿位置、衣物位移与光影质感）。',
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
    artistStringEnabled: false,
    characterProfiles: [],
    promptApi: DEFAULT_PROMPT_API,
    insertMode: INSERT_MODES.INLINE_HTML,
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
