/**
 * Batch 7: 30 Dedicated Pure-Anime Franchises with Detailed Female Character Appearance Profiles
 * (body build, breast size, hair color, hairstyle, eye color, iconic traits).
 */

function makeAnimePack({ id, cnTitle, seriesTag, aliases = [], characters = [] }) {
    const charEntries = [];
    const searchTags = ['动漫Tag', '同人', cnTitle, seriesTag, ...aliases];
    for (const [tag, cnName, appearance] of characters) {
        const base = cnName ? `${tag} [${cnName}]` : tag;
        charEntries.push(appearance ? `${base} {${appearance}}` : base);
        const cleanEn = String(tag || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
        if (cleanEn.length >= 2) searchTags.push(cleanEn);
        if (cnName) {
            const cleanCn = String(cnName).replace(/\s*\([^)]*\)\s*/g, ' ').trim();
            for (const part of cleanCn.split('/')) {
                const t = part.trim();
                if (t) searchTags.push(t);
            }
        }
    }
    return {
        id,
        title: `${cnTitle} (${seriesTag}) · 作品与角色 Tag`,
        category: '动漫作品·角色Tag',
        tags: [...new Set(searchTags)],
        prompt: `series_tag: ${seriesTag} | characters: ${charEntries.join(', ')}`,
        negativePrompt: '',
        createdAt: 0,
        source: 'builtin',
        origin: 'anime_tag_db',
        kind: 'anime_tags',
        enabled: true,
    };
}

export const ANIME_BATCH7_SNIPPETS = [
    // 1
    makeAnimePack({
        id: 'snip_anime_b7_prisma_illya',
        cnTitle: '魔法少女☆伊莉雅',
        seriesTag: 'fate/kaleid liner prisma illya',
        aliases: ['魔伊', '伊莉雅', '美游', '小黑', '露维亚'],
        characters: [
            ['illyasviel von einzbern (prisma illya)', '伊莉雅', 'petite loli, flat chest, long silver-white hair, crimson red eyes, pink-white magical girl dress'],
            ['miyu edelfelt', '美游·艾德费尔特', 'petite loli, flat chest, long straight black hair with twin ribbons, golden eyes, blue magical girl dress'],
            ['chloe von einzbern (prisma illya)', '克洛伊/小黑', 'petite tanned loli, flat chest, silver-white hair, golden eyes, revealing red-white archer outfit'],
            ['luviagelita edelfelt', '露维亚瑟琳塔', 'tall voluptuous, huge breasts, very long golden-blonde hair in giant drill curls, blue eyes, aristocratic dress'],
            ['beatrice flowerchild', '碧翠丝', 'slender curvy, large breasts, long wavy blonde hair in twintails, blue eyes'],
        ],
    }),
    // 2
    makeAnimePack({
        id: 'snip_anime_b7_haganai',
        cnTitle: '我的朋友很少',
        seriesTag: 'boku wa tomodachi ga sukunai',
        aliases: ['友少', '三日月夜空', '柏崎星奈', '志熊理科', '羽濑川小鸠'],
        characters: [
            ['mikazuki yozora', '三日月夜空', 'tall slender, small-medium breasts, long straight black hair (or short bob), sharp purple eyes'],
            ['kashiwazaki sena', '柏崎星奈', 'tall voluptuous, huge breasts, very long straight golden-blonde hair with butterfly hairpin, bright blue eyes'],
            ['shiguma rika', '志熊理科', 'slender, medium breasts, dark brown hair in side ponytail, glasses, lab coat over school uniform'],
            ['hasegawa kobato', '羽濑川小鸠', 'petite loli, flat chest, long wavy blonde hair, heterochromia blue/red contact eye, black gothic lolita dress'],
        ],
    }),
    // 3
    makeAnimePack({
        id: 'snip_anime_b7_amagami',
        cnTitle: '圣诞之吻 SS',
        seriesTag: 'amagami',
        aliases: ['圣诞之吻', '森岛遥', '七咲逢', '绚辻词', '棚町薰', '中多纱江'],
        characters: [
            ['morishima haruka', '森岛遥', 'tall slender curvy, large breasts, long wavy light brown hair with hairclip, brown eyes'],
            ['nanasaki ai', '七咲逢', 'slender athletic, medium breasts, short dark navy-blue bob hair, dark blue eyes, school swimsuit or blazer'],
            ['ayatsuji tsukasa', '绚辻词', 'slender, medium breasts, very long straight black hair, dark eyes, model student blazer'],
            ['tanamachi kaoru', '棚町薰', 'slender, small-medium breasts, short spiky chestnut-brown hair, amber eyes'],
            ['nakata sae', '中多纱江', 'petite voluptuous, huge breasts, short black bob hair, shy dark eyes'],
        ],
    }),
    // 4
    makeAnimePack({
        id: 'snip_anime_b7_nagiasu',
        cnTitle: '来自风平浪静的明天',
        seriesTag: 'nagi no asukara',
        aliases: ['风平浪静的明天', '向井户爱花', '比良平千咲', '潮留美海'],
        characters: [
            ['mukaido manaka', '向井户爱花', 'petite slender, small breasts, long wavy copper-brown hair, large sparkling blue eyes'],
            ['hiradaira chisaki', '比良平千咲', 'tall curvy, large breasts, long dark navy-blue hair, deep blue eyes'],
            ['shiodome miuna', '潮留美海', 'petite slender, small breasts, long dark blue-black hair with hairclip, blue eyes'],
            ['hisanuma sayu', '久沼纱友', 'petite slender, small breasts, brown hair in twintails, brown eyes'],
        ],
    }),
    // 5
    makeAnimePack({
        id: 'snip_anime_b7_angel_beats',
        cnTitle: 'Angel Beats!',
        seriesTag: 'angel beats!',
        aliases: ['天使的心跳', '立华奏', '仲村由理', '岩泽雅美', '由依'],
        characters: [
            ['tachibana kanade (angel beats!)', '立华奏/天使', 'petite slender, small breasts, long silver-white hair, golden eyes, white angel wings, school uniform'],
            ['nakamura yuri', '仲村由理', 'slender, medium breasts, short purple-brown hair with green ribbon, green eyes, SSS uniform'],
            ['yui (angel beats!)', '由依', 'petite slender, small breasts, long pastel pink hair, pink eyes, devil tail and handcuffs'],
            ['iwasawa masami', '岩泽雅美', 'tall slender, medium breasts, long wavy reddish-brown hair, amber eyes, guitar'],
        ],
    }),
    // 6
    makeAnimePack({
        id: 'snip_anime_b7_charlotte',
        cnTitle: 'Charlotte 夏洛特',
        seriesTag: 'charlotte (anime)',
        aliases: ['夏洛特', '友利奈绪', '乙坂步未', '西森柚咲'],
        characters: [
            ['tomori nao', '友利奈绪', 'petite slender, small breasts, medium silver-blonde hair in twin side tails, bright blue eyes, red-white school uniform'],
            ['otosaka ayumi', '乙坂步未', 'petite loli, flat chest, dark blue-black hair in side ponytail, dark eyes'],
            ['nishimori yusa', '西森柚咲', 'petite slender, small breasts, long wavy golden-blonde hair, blue eyes (crimson eyes as Misa)'],
        ],
    }),
    // 7
    makeAnimePack({
        id: 'snip_anime_b7_plastic_memories',
        cnTitle: '可塑性记忆',
        seriesTag: 'plastic memories',
        aliases: ['可塑性记忆', '艾拉', '绢岛满'],
        characters: [
            ['isla (plastic memories)', '艾拉', 'petite slender, small breasts, very long silver-white hair in low twintails with white ribbons, crimson red eyes, terminal service uniform'],
            ['kinushima michiru', '绢岛满', 'slender, small-medium breasts, blonde hair in high twintails, blue eyes'],
            ['kuwanomi kazuki', '桑乃实香月', 'tall slender curvy, medium-large breasts, short dark burgundy hair, sharp eyes, business suit'],
        ],
    }),
    // 8
    makeAnimePack({
        id: 'snip_anime_b7_sukasuka',
        cnTitle: '末日时在做什么？有没有空？可以来拯救吗？',
        seriesTag: 'shuumatsu nani shitemasu ka? isogashii desu ka? sukutte moratte ii desu ka?',
        aliases: ['末日三问', '珂朵莉', '奈芙莲', '艾瑟雅'],
        characters: [
            ['chtholly nota seniorious', '珂朵莉', 'slender, medium breasts, very long sky-blue hair (gradually turning crimson-red), blue eyes, white beret and ribbon dress'],
            ['nephren ruq insania', '奈芙莲', 'petite slender, flat chest, long silver-grey hair, pale eyes, quiet expression'],
            ['ithea myse valgulis', '艾瑟雅', 'slender, medium breasts, short golden-blonde hair with small hairclips, amber eyes'],
        ],
    }),
    // 9
    makeAnimePack({
        id: 'snip_anime_b7_houseki',
        cnTitle: '宝石之国',
        seriesTag: 'houseki no kuni',
        aliases: ['宝石之国', '磷叶石', '钻石', '辰砂', '南极石'],
        characters: [
            ['phosphophyllite', '磷叶石', 'tall ultra-slender crystalline, flat chest, short translucent mint-green bob hair, mint-green eyes, black uniform shorts'],
            ['diamond (houseki no kuni)', '钻石', 'tall ultra-slender crystalline, flat chest, iridescent rainbow-white bob hair, sparkling eyes, black uniform'],
            ['cinnabar (houseki no kuni)', '辰砂', 'tall ultra-slender crystalline, flat chest, long crimson-red hair, red eyes, floating silver mercury'],
            ['antarcticite', '南极石', 'tall ultra-slender crystalline, flat chest, short translucent icy-white hair, white uniform coat'],
        ],
    }),
    // 10
    makeAnimePack({
        id: 'snip_anime_b7_made_in_abyss',
        cnTitle: '来自深渊',
        seriesTag: 'made in abyss',
        aliases: ['来自深渊', '莉可', '娜娜奇', '奥森', '法普塔'],
        characters: [
            ['riko (made in abyss)', '莉可', 'petite child, flat chest, blonde hair in twin braids, round glasses, green eyes, explorer helmet'],
            ['nanachi (made in abyss)', '娜娜奇', 'petite furry hollow, flat chest, pale cream fur, tall floppy bunny ears, helmet'],
            ['ozen', '奥森/不动卿', 'extremely tall gaunt imposing, small-medium breasts, black hair styled in twin horned loops, pale eerie eyes, heavy dark cloak'],
            ['faputa', '法普塔', 'petite feral, flat chest, long flowing white fur/hair, four arms, red curved horns, golden eyes'],
        ],
    }),
    // 11
    makeAnimePack({
        id: 'snip_anime_b7_revue_starlight',
        cnTitle: '少女☆歌剧 Revue Starlight',
        seriesTag: 'shoujo kageki revue starlight',
        aliases: ['少女歌剧', '爱城华恋', '神乐光', '天堂真矢', '西条克洛迪娜', '大场奈奈'],
        characters: [
            ['aijou karen', '爱城华恋', 'slender, medium breasts, short coral-pink hair with crown hairpin, amber eyes, red stage revue uniform'],
            ['kagura hikari', '神乐光', 'slender, medium breasts, very long straight dark blue-black hair, blue eyes, blue stage revue uniform'],
            ['tendou maya', '天堂真矢', 'tall stately curvy, large breasts, long wavy chestnut-brown hair, sharp amber eyes, white stage uniform'],
            ['saijou claudine', '西条克洛迪娜', 'tall athletic curvy, large breasts, long wavy golden-blonde hair in side ponytail, blue eyes'],
            ['daiba nana', '大场奈奈', 'tall curvy, large breasts, fluffy blonde banana-shaped twin curls, golden eyes, dual katanas'],
        ],
    }),
    // 12
    makeAnimePack({
        id: 'snip_anime_b7_record_ragnarok',
        cnTitle: '终末的女武神',
        seriesTag: 'shuumatsu no valkyrie',
        aliases: ['终末的女武神', '布伦希尔德', '阿佛洛狄忒', '格蕾'],
        characters: [
            ['brunhilde (shuumatsu no valkyrie)', '布伦希尔德', 'tall stately curvy, large breasts, very long straight dark green-black hair with side braid, sharp emerald eyes, white valkyrie dress'],
            ['aphrodite (shuumatsu no valkyrie)', '阿佛洛狄忒', 'very tall voluptuous goddess, gigantic breasts, very long wavy golden-blonde hair, green eyes, white Greek toga'],
            ['goll (shuumatsu no valkyrie)', '格蕾', 'petite slender, small breasts, short lilac-purple hair with wing hairpin, purple eyes'],
        ],
    }),
    // 13
    makeAnimePack({
        id: 'snip_anime_b7_gakkou_gurashi',
        cnTitle: '学园孤岛',
        seriesTag: 'gakkou gurashi!',
        aliases: ['学园孤岛', '丈枪由纪', '惠飞须泽胡桃', '若狭悠里', '直树美纪'],
        characters: [
            ['takeya yuki', '丈枪由纪', 'petite slender, small breasts, short pastel pink hair, pink eyes, pink cat-ear knit hat'],
            ['ebisuzawa kurumi', '惠飞须泽胡桃', 'slender athletic, medium breasts, dark purple hair in twintails, purple eyes, shovel'],
            ['wakasa yuuri', '若狭悠里', 'tall curvy, large breasts, long honey-brown hair with hairclip, brown eyes'],
            ['naoki miki', '直树美纪', 'petite slender, small-medium breasts, short pale blonde bob hair, blue eyes'],
        ],
    }),
    // 14
    makeAnimePack({
        id: 'snip_anime_b7_wonder_egg',
        cnTitle: '奇蛋物语',
        seriesTag: 'wonder egg priority',
        aliases: ['奇蛋物语', '大户爱', '青沼音瑠', '川井璃夏', '泽木桃惠'],
        characters: [
            ['ohto ai', '大户爱', 'petite slender, small breasts, short dark blue bob hair with sunflower hairclip, heterochromia gold/blue eyes, yellow hoodie'],
            ['aonuma neiru', '青沼音瑠', 'tall slender tanned, medium breasts, dark brown hair in twin braids, brown eyes'],
            ['kawai rika', '川井璃夏', 'slender curvy, medium-large breasts, wavy pastel pink-blonde hair, amber eyes'],
            ['sawaki momoe', '泽木桃惠', 'tall athletic slender, small breasts, short dark brown hair, sharp eyes, mole under eye'],
        ],
    }),
    // 15
    makeAnimePack({
        id: 'snip_anime_b7_tengoku',
        cnTitle: '天国大魔境',
        seriesTag: 'tengoku daimakyou',
        aliases: ['天国大魔境', '斩子', '美美姬'],
        characters: [
            ['kiruko (tengoku daimakyou)', '斩子', 'tall athletic slender, medium breasts, medium chestnut-brown hair in messy low ponytail, amber eyes, bomber jacket and shorts'],
            ['mimihime', '美美姬', 'petite slender, small breasts, long dark wavy hair, gentle dark eyes'],
        ],
    }),
    // 16
    makeAnimePack({
        id: 'snip_anime_b7_yofukashi',
        cnTitle: '彻夜之歌',
        seriesTag: 'yofukashi no uta',
        aliases: ['彻夜之歌', '七草荠', '桔梗芹', '朝井明', '本田芜', '莺馅子'],
        characters: [
            ['nanakusa nazuna (yofukashi no uta)', '七草荠', 'petite slender, small breasts, pale lavender-pink hair in twin braided buns, crimson vampire eyes, black coat over bralette and shorts'],
            ['kikyou seri', '桔梗芹', 'slender curvy gyaru, large breasts, long blonde hair in high twintails, crimson eyes, pink cardigan'],
            ['honda kabura', '本田芜', 'tall slender mature, large breasts, very long straight dark blue-black hair, crimson eyes, nurse uniform'],
            ['uguisu anko', '莺馅子', 'tall slender mature, medium-large breasts, messy short dark brown hair, round glasses, trench coat, cigarette'],
            ['asai akira', '朝井明', 'petite slender, small-medium breasts, long wavy chestnut-brown hair, sleepy brown eyes'],
        ],
    }),
    // 17
    makeAnimePack({
        id: 'snip_anime_b7_nagatoro',
        cnTitle: '不要欺负我，长瀞同学',
        seriesTag: 'ijiranaide, nagatoro-san',
        aliases: ['长瀞同学', '长瀞早濑', '蒲生真纪', '部长'],
        characters: [
            ['nagatoro hayase', '长瀞早濑', 'petite tanned athletic slender, small breasts, long straight black hair with hairclips, teasing amber-brown eyes, fang'],
            ['gamo maki', '蒲生真纪', 'tall athletic curvy, large breasts, long wavy orange-red hair, amber eyes'],
            ['buchou (nagatoro)', '美术部部长', 'very tall voluptuous, gigantic breasts, very long straight dark purple-black hair, serious purple eyes'],
        ],
    }),
    // 18
    makeAnimePack({
        id: 'snip_anime_b7_oroka_tenshi',
        cnTitle: '愚蠢天使与恶魔共舞',
        seriesTag: 'oroka na tenshi wa akuma to odoru',
        aliases: ['愚蠢天使与恶魔共舞', '天音莉莉', '莉兹'],
        characters: [
            ['amane lily', '天音莉莉', 'slender curvy, large breasts, long wavy pastel pink hair, blue eyes, white angel wings (often holding iron pipe)'],
            ['lilia (oroka na tenshi)', '莉兹', 'tall voluptuous, huge breasts, long silver-white hair, crimson eyes, black demon horns and wings'],
        ],
    }),
    // 19
    makeAnimePack({
        id: 'snip_anime_b7_hime_goumon',
        cnTitle: '公主大人“拷问”的时间到了',
        seriesTag: 'hime-sama "goumon" no jikan desu',
        aliases: ['公主拷问时间', '公主', '托茶'],
        characters: [
            ['hime (hime-sama goumon)', '公主', 'slender curvy, large breasts, very long golden-blonde hair in ponytail with crown, blue eyes, white knight dress'],
            ['torture tortura', '托茶·托茶', 'tall voluptuous, huge breasts, long dark purple hair, purple eyes, curved demon horns, black leather interrogator outfit'],
            ['youki (hime-sama goumon)', '阳鬼', 'tall athletic curvy, large breasts, spiky red hair, golden eyes, red oni horns'],
        ],
    }),
    // 20
    makeAnimePack({
        id: 'snip_anime_b7_mahoako',
        cnTitle: '憧憬成为魔法少女',
        seriesTag: 'mahou shoujo ni akogarete',
        aliases: ['憧憬成为魔法少女', '柊舞缇娜', '枫糖', '阿良河基维', '花菱春香', '水神小夜', '天川薰子'],
        characters: [
            ['hiiragi utena (magia baiser)', '柊舞缇娜/枫糖', 'petite slender, small breasts, short dark purple hair, golden star eyes, revealing black demon dominatrix outfit with whip and horns'],
            ['araga kiwi', '阿良河基维/猎豹', 'curvy, huge breasts, short blonde hair with green streak, green eyes, military leopard outfit'],
            ['hanabishi haruka', '花菱春香/马吉雅洋红', 'petite slender, medium breasts, long pastel pink hair in twintails, pink eyes, pink magical girl dress'],
            ['minakami sayo', '水神小夜/马吉雅碧蓝', 'tall slender curvy, medium-large breasts, long straight blue hair, icy blue eyes, blue magical girl dress'],
            ['tenkawa kaoruko', '天川薰子/马吉雅硫磺', 'petite curvy, large breasts, blonde hair in high twintails, amber eyes, yellow magical girl outfit'],
            ['akoya matama', '阿古屋真珠/洛可慕斯卡', 'slender curvy, large breasts, long pale blue-white hair, blue eyes, revealing idol outfit'],
        ],
    }),
    // 21
    makeAnimePack({
        id: 'snip_anime_b7_hazurewaku',
        cnTitle: '靠废柴技能【状态异常】成为最强的我将蹂躏一切',
        seriesTag: 'hazurewaku no "joutai ijou skill" de saikyou ni natta ore ga subete wo juurin suru made',
        aliases: ['状态异常', '瑟拉丝', '伊芙斯皮德'],
        characters: [
            ['seras ashrein', '瑟拉丝·亚休连', 'tall voluptuous elf, huge breasts, very long straight golden-blonde hair, emerald green eyes, long pointed elf ears, white-gold knight dress'],
            ['eve speed', '伊芙·斯皮德', 'tall tanned muscular voluptuous, huge breasts, short dark brown hair, fierce amber eyes, leopard ears and tail'],
        ],
    }),
    // 22
    makeAnimePack({
        id: 'snip_anime_b7_dainana_ouji',
        cnTitle: '转生为第七王子，随心所欲的魔法学习之路',
        seriesTag: 'tensei shitara dainana ouji datta node, kimama ni majutsu wo kiwamemasu',
        aliases: ['转生七王子', '希尔法', '陶', '莲'],
        characters: [
            ['sylpha (dainana ouji)', '希尔法', 'tall athletic voluptuous, huge breasts, long silver-white hair in high ponytail, sharp blue eyes, maid outfit with greatsword'],
            ['tao (dainana ouji)', '陶', 'curvy athletic thick thighs, large breasts, long black hair in twin buns, amber eyes, high-slit Chinese martial arts dress'],
            ['ren (dainana ouji)', '莲', 'petite slender, small breasts, short purple bob hair, purple eyes, black-purple assassin outfit'],
        ],
    }),
    // 23
    makeAnimePack({
        id: 'snip_anime_b7_munou_nana',
        cnTitle: '无能的奈奈',
        seriesTag: 'munou na nana',
        aliases: ['无能的奈奈', '柊奈奈', '犬饲满'],
        characters: [
            ['hiiragi nana', '柊奈奈', 'petite slender, medium breasts, pastel pink hair in twin side ponytails, bright green eyes, pink-white school uniform'],
            ['inukai michiru', '犬饲满', 'petite slender, small-medium breasts, long wavy blonde hair, gentle blue eyes'],
        ],
    }),
    // 24
    makeAnimePack({
        id: 'snip_anime_b7_horizon',
        cnTitle: '境界线上的地平线',
        seriesTag: 'kyoukaisenjou no horizon',
        aliases: ['境界线上的地平线', '赫莱森', '本多二代', '浅间智'],
        characters: [
            ['horizon ariadust', '赫莱森·阿利亚达斯特', 'petite curvy, large breasts, very long straight black hair, blank dark eyes, blue-white automaton uniform'],
            ['honda futayo', '本多·二代', 'slender athletic, medium-large breasts, long dark green-black hair in ponytail, blue eyes, Tonbokiri spear'],
            ['asama tomo', '浅间·智', 'tall voluptuous, gigantic breasts, very long dark brown hair, amber eyes, blue-white miko uniform and bow'],
        ],
    }),
    // 25
    makeAnimePack({
        id: 'snip_anime_b7_guilty_crown',
        cnTitle: '罪恶王冠',
        seriesTag: 'guilty crown',
        aliases: ['罪恶王冠', '楪祈', '筱宫绫濑', '鸫', '校条祭'],
        characters: [
            ['yuzuriha inori (guilty crown)', '楪祈', 'petite slender, small-medium breasts, long pastel pink hair in low twintails, crimson red eyes, iconic red-orange goldfish dress'],
            ['shinomiya ayase', '筱宫绫濑', 'slender athletic, medium breasts, long wavy light brown hair, amber eyes, black pilot suit'],
            ['tsugumi (guilty crown)', '鸫', 'petite slender, small breasts, short lavender-purple hair with cat-ear headphones, purple eyes'],
            ['menjou hare', '校条祭', 'slender, medium breasts, short chestnut-brown hair with hairclip, brown eyes, school uniform'],
        ],
    }),
    // 26
    makeAnimePack({
        id: 'snip_anime_b7_kyoukai_kanata',
        cnTitle: '境界的彼方',
        seriesTag: 'kyoukai no kanata',
        aliases: ['境界的彼方', '栗山未来', '名濑美月', '新堂爱'],
        characters: [
            ['kuriyama mirai (kyoukai no kanata)', '栗山未来', 'petite slender, small breasts, short fluffy strawberry-blonde bob hair, red-rimmed glasses, amber eyes, pink cardigan and blood sword'],
            ['nase mitsuki', '名濑美月', 'tall slender, medium breasts, very long straight hime-cut black hair, dark eyes, sailor uniform'],
            ['shindou ai', '新堂爱', 'petite loli, flat chest, short orange-brown hair, amber eyes, cat ears in youmu form'],
        ],
    }),
    // 27
    makeAnimePack({
        id: 'snip_anime_b7_sakurasou',
        cnTitle: '樱花庄的宠物女孩',
        seriesTag: 'sakurasou no pet na kanojo',
        aliases: ['樱花庄', '椎名真白', '青山七海', '上井草美咲'],
        characters: [
            ['shiina mashiro (sakurasou)', '椎名真白', 'slender, small-medium breasts, very long straight pale blonde hair, red-amber eyes, white shirt or school blazer'],
            ['aoyama nanami', '青山七海', 'slender, medium breasts, long dark brown hair in high ponytail, brown eyes'],
            ['kamiigusa misaki', '上井草美咲', 'petite energetic curvy, medium-large breasts, wavy orange-brown hair, amber eyes'],
        ],
    }),
    // 28
    makeAnimePack({
        id: 'snip_anime_b7_anohana',
        cnTitle: '未闻花名',
        seriesTag: 'ano hi mita hana no namae wo bokutachi wa mada shiranai.',
        aliases: ['未闻花名', '面码', '本间芽衣子', '安城鸣子'],
        characters: [
            ['honma meiko', '本间芽衣子/面码', 'petite slender, small breasts, very long straight silver-white hair, blue eyes, white sundress with blue ribbon, barefoot'],
            ['anjou naruko', '安城鸣子/安鸣', 'tall curvy, large breasts, long wavy orange-brown hair, round glasses, amber eyes'],
            ['tsurumi chiriko', '鹤见知利子/鹤子', 'tall slender, medium breasts, short dark blue-black hair, rectangular glasses'],
        ],
    }),
    // 29
    makeAnimePack({
        id: 'snip_anime_b7_your_lie',
        cnTitle: '四月是你的谎言',
        seriesTag: 'shigatsu wa kimi no uso',
        aliases: ['四谎', '宫园薰', '泽部椿'],
        characters: [
            ['miyazono kaori', '宫园薰', 'slender graceful, small-medium breasts, very long wavy golden-blonde hair, blue-grey eyes, violin, school uniform or white sundress'],
            ['sawabe tsubaki', '泽部椿', 'slender athletic, medium breasts, short chestnut-brown bob hair with hairclip, brown eyes'],
        ],
    }),
    // 30
    makeAnimePack({
        id: 'snip_anime_b7_yuru_yuri',
        cnTitle: '摇曳百合',
        seriesTag: 'yuru yuri',
        aliases: ['摇曳百合', '赤座灯里', '岁纳京子', '船见结衣', '吉川千夏', '杉浦绫乃', '大室樱子', '古谷向日葵'],
        characters: [
            ['akaza akari', '赤座灯里', 'petite slender, flat chest, short red hair with twin detachable odango buns, red eyes, sailor uniform'],
            ['toshinou kyouko', '岁纳京子', 'petite slender, small breasts, long blonde hair with giant red bow, blue eyes'],
            ['funami yui', '船见结衣', 'slender, small-medium breasts, short dark blue-black bob hair, brown eyes'],
            ['yoshikawa chinatsu', '吉川千夏', 'petite slender, small breasts, fluffy pastel pink twin pigtails, blue eyes'],
            ['furutani himawari', '古谷向日葵', 'petite curvy, large breasts, dark blue hair in twin braided buns, blue eyes'],
        ],
    }),
];
