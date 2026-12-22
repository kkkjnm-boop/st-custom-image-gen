/**
 * Batch 9: 30 More Dedicated Pure-Anime Franchises with Detailed Female Character Appearance Profiles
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

export const ANIME_BATCH9_SNIPPETS = [
    // 1
    makeAnimePack({
        id: 'snip_anime_b9_infinite_stratos',
        cnTitle: 'IS〈无限斯特拉托斯〉',
        seriesTag: 'infinite stratos',
        aliases: ['无限斯特拉托斯', '筱之之帚', '塞西莉亚', '凰铃音', '夏洛特德诺阿', '拉芙拉', '织斑千冬', '更识楯无'],
        characters: [
            ['shinonono houki', '筱之之帚', 'tall athletic slender, medium-large breasts, extremely long straight black hair in high ponytail with yellow ribbon, dark red eyes, kendo/IS pilot suit'],
            ['cecilia alcott', '塞西莉亚·奥尔科特', 'tall voluptuous, huge breasts, very long curly golden-blonde hair in side drill ringlets, blue eyes, aristocratic demeanor'],
            ['huang lingyin', '凰铃音/铃', 'petite athletic, flat chest, dark brown hair in high twin odango buns with long tails, red-brown eyes, Chinese-style IS pilot suit'],
            ['charlotte dunois', '夏洛特·德诺阿', 'slender curvy, large breasts, shoulder-length wavy golden-blonde hair, violet eyes, gentle smile, IS Academy uniform'],
            ['laura bodewig', '拉芙拉·布迪威伊', 'petite athletic slender, small breasts, very long straight silver-white hair, red right eye and black eyepatch over golden left eye, German military uniform'],
            ['orimura chifuyu', '织斑千冬', 'tall toned mature curvy, large breasts, long straight black hair, sharp dark eyes, teacher business suit'],
            ['sarashiki tatenashi', '更识楯无', 'tall voluptuous, huge breasts, very long wavy sky-blue hair, blue eyes, teasing expression'],
        ],
    }),
    // 2
    makeAnimePack({
        id: 'snip_anime_b9_machine_doll',
        cnTitle: '机巧少女不会受伤',
        seriesTag: 'machine-doll wa kizutsukanai',
        aliases: ['机巧少女不会受伤', '夜夜', '芙蕾', '夏洛特比劳', '伊吕里', '小紫'],
        characters: [
            ['yaya (machine-doll)', '夜夜', 'petite slender curvy, medium-large breasts, very long straight black hair with gold hair ornaments, golden eyes, black-gold-red modified kimono and thighhighs'],
            ['frey (machine-doll)', '芙蕾', 'tall voluptuous, huge breasts, very long silver-white hair, red eyes, white-gold academy uniform'],
            ['charlotte belew', '夏洛特·比劳', 'slender curvy, medium-large breasts, long wavy golden-blonde hair with side ponytail, green eyes, red academy blazer'],
            ['irori (machine-doll)', '伊吕里', 'tall graceful slender curvy, large breasts, very long straight silver-white hair, icy blue eyes, pale blue kimono'],
            ['komurasaki (machine-doll)', '小紫', 'petite loli, flat chest, medium crimson-red hair in twin buns with hairpins, red eyes, purple-red kimono'],
        ],
    }),
    // 3
    makeAnimePack({
        id: 'snip_anime_b9_rakudai_kishi',
        cnTitle: '落第骑士英雄谭',
        seriesTag: 'rakudai kishi no cavalry',
        aliases: ['落第骑士英雄谭', '史黛拉法米利昂', '黑铁珠雫', '东堂刀华', '绫辻绚濑'],
        characters: [
            ['stella vermillion', '史黛拉·法米利昂', 'slender voluptuous, huge breasts, very long crimson-red hair in twin side ponytails with black ribbons, red eyes, black-red academy blazer and mini skirt'],
            ['kurogane shizuku', '黑铁珠雫', 'petite slender, small breasts, long straight black hair with side clip, sharp dark eyes, black academy uniform'],
            ['toudou touka', '东堂刀华', 'tall athletic voluptuous, huge breasts, long brown hair in thick low braid, brown eyes, rectangular glasses, katana'],
            ['ayatsuji ayase', '绫辻绚濑', 'slender, medium breasts, short dark blue-black hair with hairclip, blue eyes, kendo sword'],
        ],
    }),
    // 4
    makeAnimePack({
        id: 'snip_anime_b9_asterisk_war',
        cnTitle: '学战都市 Asterisk',
        seriesTag: 'gakusen toshi asterisk',
        aliases: ['学战都市', '尤莉丝', '克劳蒂雅', '沙沙宫纱夜', '刀藤绮凛', '席尔薇雅'],
        characters: [
            ['julis-alexia von riessfeld', '尤莉丝·爱雷克西亚', 'slender curvy, medium-large breasts, long wavy rose-pink hair with twin side tails, cyan-blue eyes, white-blue Seidoukan uniform'],
            ['claudia enfield', '克劳蒂雅·恩菲尔德', 'tall voluptuous, huge breasts, very long wavy golden-blonde hair, violet eyes, elegant student council president smile'],
            ['sasamiya saya', '沙沙宫纱夜', 'very petite slender, flat chest, long sky-blue hair in low twintails, sleepy blue eyes, oversized uniform sleeves'],
            ['toudou kirin', '刀藤绮凛', 'petite voluptuous, huge breasts, very long silver-lavender hair with black hairband, purple eyes, katana at waist'],
            ['sylvia lyyneheym', '席尔薇雅·琉奈海姆', 'tall slender curvy, large breasts, very long wavy platinum-blonde hair, blue eyes, pop idol stage dress'],
        ],
    }),
    // 5
    makeAnimePack({
        id: 'snip_anime_b9_absolute_duo',
        cnTitle: '绝对双刃',
        seriesTag: 'absolute duo',
        aliases: ['绝对双刃', '茱莉西格图纳', '莉莉丝布里斯托', '穗高雅', '橘巴'],
        characters: [
            ['julie sigtuna', '茱莉·西格图纳', 'petite delicate slender, small breasts, very long straight silver-white hair with black hair ribbons, crimson red eyes, white-navy academy uniform'],
            ['lilith bristol', '莉莉丝·布里斯托', 'slender curvy, large breasts, long wavy golden-blonde hair with side ribbon, amber eyes, British noblewoman dress or uniform'],
            ['hotaka miyabi', '穗高雅', 'petite voluptuous, huge breasts, short chestnut-brown bob hair with yellow hairpins, brown eyes, shy expression'],
            ['tachibana tomoe', '橘巴', 'tall athletic slender, medium breasts, long dark blue-black hair in high ponytail, dark blue eyes'],
        ],
    }),
    // 6
    makeAnimePack({
        id: 'snip_anime_b9_bahamut',
        cnTitle: '最弱无败神装机龙',
        seriesTag: 'saijaku muhai no bahamut',
        aliases: ['最弱无败神装机龙', '莉夏', '库露露席法', '菲尔菲', '赛莉丝缇雅', '切姬夜架'],
        characters: [
            ['lisesharte atismata', '莉夏·阿提斯玛塔', 'petite slender, small-medium breasts, long golden-blonde hair in twintails with red ribbons, red eyes, royal red academy dress'],
            ['krulcifer einfolk', '库露露席法·恩夫尔克', 'tall slender curvy, large breasts, very long straight ice-blue hair, icy blue eyes, cool poised expression'],
            ['philuffy aingram', '菲尔菲·爱格兰姆', 'petite voluptuous, gigantic breasts, shoulder-length wavy pastel pink hair, sleepy blue eyes'],
            ['celistia ralgris', '赛莉丝缇雅·拉尔格里斯', 'tall athletic voluptuous, huge breasts, very long wavy golden-blonde hair, blue eyes, noble knight aura'],
            ['yoruka kirihime', '切姬夜架', 'petite slender, small breasts, very long straight black hair, heterochromatic red-and-purple eyes, Japanese-style gothic battle kimono'],
        ],
    }),
    // 7
    makeAnimePack({
        id: 'snip_anime_b9_madan_vanadis',
        cnTitle: '魔弹之王与战姬',
        seriesTag: 'madan no ou to vanadis',
        aliases: ['魔弹之王与战姬', '艾蕾欧诺拉', '艾莲', '琉德米拉', '苏菲亚', '莉姆艾莉夏', '蒂塔'],
        characters: [
            ['eleonora viltaria', '艾蕾欧诺拉/艾莲', 'tall athletic voluptuous, huge breasts, very long straight silver-white hair, crimson-red eyes, white-blue war maiden armor and wind sword'],
            ['ludmila lourie', '琉德米拉·露丽叶', 'petite slender, small-medium breasts, long wavy sky-blue hair in twin side tails, blue eyes, ornate frost spear'],
            ['sophya obertas', '苏菲亚·欧贝尔塔斯', 'tall voluptuous mature, gigantic breasts, long wavy golden-blonde hair, green eyes, revealing white-gold gown'],
            ['limlisha', '莉姆艾莉夏', 'tall athletic voluptuous, huge breasts, long golden-blonde hair in high ponytail, blue eyes, knight armor'],
            ['titta (madan no ou to vanadis)', '蒂塔', 'petite slender, medium breasts, short chestnut-brown hair, brown eyes, maid dress'],
        ],
    }),
    // 8
    makeAnimePack({
        id: 'snip_anime_b9_world_break',
        cnTitle: '圣剑使的禁咒咏唱',
        seriesTag: 'seiken tsukai no world break',
        aliases: ['圣剑使的禁咒咏唱', '岚城早月', '漆原静乃', '四门摩耶', '艾蕾娜阿尔莎维娜'],
        characters: [
            ['ranjou satsuki', '岚城早月', 'slender curvy, medium-large breasts, long vibrant red-orange hair in high twintails, bright amber eyes, academy uniform'],
            ['urushibara shizuno', '漆原静乃', 'tall slender curvy, large breasts, very long straight dark blue-black hair, cool blue eyes, composed mysterious smile'],
            ['shimon maya', '四门摩耶', 'petite loli, flat chest, long silver-white hair, purple eyes, white dress'],
            ['elena arshavina', '艾蕾娜·阿尔莎维娜', 'tall athletic voluptuous, huge breasts, long wavy platinum-blonde hair, blue eyes'],
        ],
    }),
    // 9
    makeAnimePack({
        id: 'snip_anime_b9_hundred',
        cnTitle: '百武装战记',
        seriesTag: 'hundred',
        aliases: ['百武装战记', '艾米尔', '艾米莉亚', '克蕾亚哈维', '雾岛樱', '如月花怜'],
        characters: [
            ['emilia hermite', '艾米尔/艾米莉亚', 'slender curvy, large breasts, shoulder-length silver-white hair with ahoge, violet eyes, tight white-blue pilot suit'],
            ['claire harvey', '克蕾亚·哈维', 'tall voluptuous, huge breasts, very long wavy golden-blonde hair, blue eyes, red student council uniform'],
            ['kirishima sakura', '雾岛樱', 'petite slender, small breasts, long pastel pink hair, pink eyes, pop idol dress'],
            ['kisaragi karen', '如月花怜', 'petite delicate slender, small breasts, long dark brown hair, gentle brown eyes'],
        ],
    }),
    // 10
    makeAnimePack({
        id: 'snip_anime_b9_shinmai_maou',
        cnTitle: '新妹魔王的契约者',
        seriesTag: 'shinmai maou no testament',
        aliases: ['新妹魔王的契约者', '成濑澪', '成濑万理亚', '野中柚希', '野中胡桃', '洁丝特', '长谷川千里'],
        characters: [
            ['naruse mio', '成濑澪', 'slender voluptuous, huge breasts, very long crimson-red hair in low twintails, crimson eyes, gothic red-black school uniform'],
            ['naruse maria', '成濑万理亚', 'petite loli succubus, flat chest, long silver-white hair in twintails with black ribbons, purple eyes, gothic lolita dress'],
            ['nonaka yuki', '野中柚希', 'slender curvy, medium-large breasts, long straight black hair with bangs, dark blue eyes, school uniform and katana'],
            ['nonaka kurumi', '野中胡桃', 'petite curvy, large breasts, short chestnut-brown hair with hairpins, amber eyes'],
            ['zest (shinmai maou no testament)', '洁丝特', 'tall voluptuous mature, gigantic breasts, very long straight dark blue hair, blue eyes, revealing maid uniform'],
            ['hasegawa chisato', '长谷川千里', 'tall voluptuous mature, gigantic breasts, long brown hair in bun, glasses, school nurse lab coat'],
        ],
    }),
    // 11
    makeAnimePack({
        id: 'snip_anime_b9_masou_gakuen',
        cnTitle: '魔装学园 H×H',
        seriesTag: 'masou gakuen hxh',
        aliases: ['魔装学园HxH', '千鸟渊爱音', '姬川映流', '优莉西亚', '希露薇娅'],
        characters: [
            ['chidorifuchi aine', '千鸟渊爱音', 'slender curvy, large breasts, long straight silver-white hair, icy red eyes, black-silver futuristic Heart Hybrid Gear bodysuit'],
            ['himekawa hayuru', '姬川映流', 'tall athletic voluptuous, huge breasts, long straight black hair in high ponytail, dark red eyes, red-black armor suit'],
            ['yurishia farandole', '优莉西亚·法兰德尔', 'tall voluptuous bombshell, gigantic breasts, very long wavy golden-blonde hair, green eyes, American pilot suit'],
            ['sylvia silkcut', '希露薇娅·希尔克卡特', 'petite slender, small breasts, long pastel blonde hair in twintails, blue eyes'],
        ],
    }),
    // 12
    makeAnimePack({
        id: 'snip_anime_b9_hagure_yuusha',
        cnTitle: '无赖勇者的鬼畜美学',
        seriesTag: 'hagure yuusha no aesthetica',
        aliases: ['无赖勇者的鬼畜美学', '凰泽美兔', '桐元葛叶', '七濑遥', '哀原美奈美'],
        characters: [
            ['ousawa miu', '凰泽美兔', 'slender voluptuous, gigantic breasts, very long wavy bright red-pink hair, golden eyes, white-navy academy uniform'],
            ['kirimoto kuzuha', '桐元葛叶', 'petite loli, flat chest, short dark brown hair, brown eyes, oversized academy jacket'],
            ['nanase haruka', '七濑遥', 'tall athletic voluptuous, huge breasts, long dark blue hair in high ponytail, blue eyes, glasses'],
            ['aihara minami', '哀原美奈美', 'tall voluptuous, huge breasts, very long straight black hair, sharp purple eyes, student council armband'],
        ],
    }),
    // 13
    makeAnimePack({
        id: 'snip_anime_b9_trinity_seven',
        cnTitle: '七人魔法使 (Trinity Seven)',
        seriesTag: 'trinity seven',
        aliases: ['七人魔法使', '浅见莉莉丝', '神无月亚琳', '风间莱维', '山奈米勒', '不动秋音', '仓田唯', '莉赛洛特'],
        characters: [
            ['asami lilith', '浅见莉莉丝', 'tall voluptuous, huge breasts, long crimson-red hair, red eyes, white-black mage beret and tight academy uniform'],
            ['kannazuki arin', '神无月亚琳', 'slender curvy, large breasts, very long straight chestnut-red hair, deadpan red-brown eyes, black academy uniform'],
            ['kazama levi', '风间莱维', 'athletic slender curvy, medium-large breasts, short green hair with black scarf, green eyes, ninja-mage outfit'],
            ['yamana mira', '山奈米勒', 'petite slender, small breasts, short silver-white hair with hairclips, amber eyes, stern expression'],
            ['fudou akio', '不动秋音', 'tall athletic voluptuous, huge breasts, long wavy golden-blonde hair, amber eyes, black-gold uniform'],
            ['kurata yui', '仓田唯', 'petite loli, flat chest, long mint-green hair in twintails with ribbons, green eyes, gothic dress'],
            ['lieselotte sherlock', '莉赛洛特·夏洛克', 'tall voluptuous seductive, gigantic breasts, very long blonde hair in twin braids, blue eyes, revealing dark mage outfit'],
        ],
    }),
    // 14
    makeAnimePack({
        id: 'snip_anime_b9_dakara_boku_h',
        cnTitle: '美少女死神还我H之魂',
        seriesTag: 'dakara boku wa, h ga dekinai.',
        aliases: ['美少女死神还我H之魂', '莉萨菈', '大仓美菜', '裘儿杰利亚'],
        characters: [
            ['lisara restall', '莉萨菈·雷斯托', 'tall voluptuous, huge breasts, very long straight crimson-red hair, red eyes, crimson scythe and black-red grim reaper dress'],
            ['ookura mina', '大仓美菜', 'slender voluptuous, gigantic breasts, long brown hair in twin braids, warm brown eyes, school uniform'],
            ['queule zeria', '裘儿·杰利亚', 'tall athletic voluptuous, huge breasts, long silver-blonde hair, icy blue eyes'],
        ],
    }),
    // 15
    makeAnimePack({
        id: 'snip_anime_b9_machiavellianism',
        cnTitle: '武装少女 Machiavellianism',
        seriesTag: 'busou shoujo machiavellianism',
        aliases: ['武装少女', '鬼瓦轮', '龟鹤城玛丽', '眠目佐鸟', '花酒蕨', '因幡月夜'],
        characters: [
            ['onigawara rin', '鬼瓦轮', 'slender athletic, medium-large breasts, long dark blue-black hair with horned oni mask on side of head, crimson eyes, katana and navy sailor uniform'],
            ['kikakujou mary', '龟鹤城玛丽', 'tall voluptuous, huge breasts, long wavy golden-blonde hair, blue eyes, French rapier and ruffled uniform'],
            ['tamaba satori', '眠目佐鸟', 'slender curvy, large breasts, long straight emerald-green hair, sharp green eyes, short sword'],
            ['hanasaka warabi', '花酒蕨', 'tall voluptuous, huge breasts, long wavy bright pink hair, pink eyes, white jacket draped over shoulders'],
            ['inaba tsukuyo', '因幡月夜', 'petite slender blind swordswoman, small breasts, very long straight white hair, closed eyes, traditional hakama and kimono'],
        ],
    }),
    // 16
    makeAnimePack({
        id: 'snip_anime_b9_rokka_no_yuusha',
        cnTitle: '六花的勇者',
        seriesTag: 'rokka no yuusha',
        aliases: ['六花的勇者', '芙蕾米', '娜谢塔妮亚', '摩菈切斯特', '恰姆若素'],
        characters: [
            ['fremy speeddraw', '芙蕾米·斯皮德龙', 'slender curvy, medium-large breasts, short white hair with black floral eyepatch over right eye, blue left eye, single white horn on forehead, revealing black-white outfit and sniper rifle'],
            ['nashetania loei pienn augustra', '娜谢塔妮亚', 'tall voluptuous, huge breasts, very long wavy pale blonde hair, crimson eyes, white-gold rabbit-ear knight armor'],
            ['maura chester', '摩菈·切斯特', 'tall athletic voluptuous mature, huge breasts, long dark brown hair in braid, brown eyes, tribal saint armor'],
            ['chamo rosso', '恰姆·若素', 'petite loli, flat chest, short dark green hair, green eyes, green dress and foxtail reed in mouth'],
        ],
    }),
    // 17
    makeAnimePack({
        id: 'snip_anime_b9_grimgar',
        cnTitle: '灰与幻想的格林姆迦尔',
        seriesTag: 'hai to gensou no grimgar',
        aliases: ['灰与幻想的格林姆迦尔', '梅莉', '梦儿', '席赫露'],
        characters: [
            ['mary (hai to gensou no grimgar)', '梅莉', 'slender graceful, medium-large breasts, long dark navy-blue hair in loose side braid, cool blue eyes, white-blue priestess cloak and staff'],
            ['yume (hai to gensou no grimgar)', '梦儿', 'petite athletic curvy, medium breasts, messy chestnut-brown hair in side ponytail, bright amber eyes, hunter leather armor and bow'],
            ['shihoru', '席赫露', 'slender curvy, large breasts, long dark purple hair in low twin braids, shy violet eyes, dark mage robe and hat'],
        ],
    }),
    // 18
    makeAnimePack({
        id: 'snip_anime_b9_log_horizon',
        cnTitle: '记录的地平线',
        seriesTag: 'log horizon',
        aliases: ['记录的地平线', '晓', '玛丽艾儿', '荷丽艾塔', '蕾妮希雅', '实莉'],
        characters: [
            ['akatsuki (log horizon)', '晓', 'very petite athletic ninja, flat chest, extremely long straight black hair in high ponytail, sharp purple eyes, dark blue assassin tunic and scarf'],
            ['marielle (log horizon)', '玛丽艾儿', 'tall voluptuous, huge breasts, long wavy pink-blonde hair, warm green eyes, white-pink cleric robe'],
            ['henrietta (log horizon)', '荷丽艾塔', 'tall slender curvy, large breasts, long straight dark brown hair, glasses, tailored black bard vest'],
            ['rayneshia el-arte corwen', '蕾妮希雅', 'tall graceful slender, medium-large breasts, very long wavy platinum-blonde hair, violet eyes, noble princess gown'],
            ['minori (log horizon)', '实莉', 'petite slender, small breasts, long dark brown hair in low braid, brown eyes, miko-style shrine robe'],
        ],
    }),
    // 19
    makeAnimePack({
        id: 'snip_anime_b9_mondaiji',
        cnTitle: '问题儿童都来自异世界？',
        seriesTag: 'mondaiji-tachi ga isekai kara kuru sou desu yo?',
        aliases: ['问题儿童都来自异世界', '黑兔', '久远飞鸟', '春日部耀', '白夜叉', '蕾蒂西亚'],
        characters: [
            ['kurousagi', '黑兔', 'tall athletic curvy, medium-large breasts, long straight blue hair (turns pink when powered up), tall blue rabbit ears, red eyes, white shirt and black pleated mini skirt'],
            ['kudou asuka', '久远飞鸟', 'slender graceful, medium breasts, long wavy chestnut-brown hair with red ribbon, golden eyes, red aristocratic dress'],
            ['kasukabe you', '春日部耀', 'petite slender, small breasts, long straight golden-blonde hair, amber eyes, emerald green hooded tunic and calico cat'],
            ['shiroyasha (mondaiji)', '白夜叉', 'petite loli goddess, flat chest, very long white hair, crimson eyes, ornate red-white kimono and folding fan'],
            ['leticia draculea', '蕾蒂西亚', 'tall voluptuous (or petite loli form), large breasts, very long golden-blonde hair, crimson vampire eyes, gothic black-white maid dress'],
        ],
    }),
    // 20
    makeAnimePack({
        id: 'snip_anime_b9_death_march',
        cnTitle: '爆肝工程师的异世界狂想曲',
        seriesTag: 'death march kara hajimaru isekai kyousoukyoku',
        aliases: ['爆肝工程师的异世界狂想曲', '波奇', '小玉', '莉萨', '亚里沙', '露露', '蜜雅'],
        characters: [
            ['pochi (death march)', '波奇', 'petite loli dog-girl, flat chest, short light brown hair, floppy brown dog ears and wagging tail, bright amber eyes'],
            ['tama (death march)', '小玉', 'petite loli cat-girl, flat chest, short silver-white hair, white cat ears and tail, blue eyes'],
            ['liza (death march)', '莉萨', 'tall athletic curvy lizardkin, large breasts, long crimson-red hair, orange reptilian eyes, red dragon-like tail, spear'],
            ['arisa (death march)', '亚里沙', 'petite loli, flat chest, medium violet-purple hair, purple eyes, noble-style tunic'],
            ['lulu (death march)', '露露', 'slender curvy, large breasts, long straight black hair, dark eyes, gentle modest dress'],
            ['mia (death march)', '蜜雅', 'petite slender elf, flat chest, very long wavy turquoise-green hair, pointed elf ears, emerald eyes'],
        ],
    }),
    // 21
    makeAnimePack({
        id: 'snip_anime_b9_isekai_shokudou',
        cnTitle: '异世界食堂',
        seriesTag: 'isekai shokudou',
        aliases: ['异世界食堂', '阿蕾塔', '黑', '莎拉', '阿黛尔海德', '维多利亚'],
        characters: [
            ['aletta (isekai shokudou)', '阿蕾塔', 'slender curvy demon-girl, medium-large breasts, long golden-blonde hair, small curved goat horns on head, green eyes, white-black waitress apron'],
            ['kuro (isekai shokudou)', '黑/黑龙娘', 'petite slender, small breasts, very long straight black hair, dark grey eyes, curved black dragon horns, waitress uniform'],
            ['sarah gold', '莎拉·高德', 'tall athletic voluptuous, huge breasts, long wavy golden-blonde hair, green eyes, adventurer armor'],
            ['adelheid (isekai shokudou)', '阿黛尔海德', 'slender graceful, medium breasts, very long silver-white hair, violet eyes, royal imperial dress'],
            ['victoria samanark', '维多利亚', 'tall voluptuous, large breasts, long wavy chestnut-brown hair, glasses, half-elf pointed ears, wizard robe'],
        ],
    }),
    // 22
    makeAnimePack({
        id: 'snip_anime_b9_genjitsu_yuusha',
        cnTitle: '现实主义勇者的王国再建记',
        seriesTag: 'genjitsu shugi yuusha no oukoku saikenki',
        aliases: ['现实主义勇者的王国再建记', '莉希雅', '爱夏乌德卡德', '茱娜多玛', '露露亚', '娜丹'],
        characters: [
            ['liscia elfrieden', '莉希雅·艾尔孚利登', 'slender curvy, medium-large breasts, shoulder-length golden-blonde hair, blue eyes, red-white royal military uniform'],
            ['aisha udgard', '爱夏·乌德卡德', 'tall dark-skinned athletic voluptuous, huge breasts, very long straight silver-white hair, pointed dark-elf ears, crimson eyes, dark-elf armor'],
            ['juna doma', '茱娜·多玛', 'tall voluptuous, huge breasts, very long wavy ocean-blue hair, blue eyes, Lorelei singer dress'],
            ['rooroa amidonia', '露露亚·阿米多尼亚', 'petite slender, small-medium breasts, medium pastel pink hair in side ponytail, amber eyes, merchant princess outfit'],
            ['naden delal', '娜丹·德拉尔', 'petite athletic slender, small breasts, long dark blue-black hair, dragon horns, eastern dragon maiden outfit'],
        ],
    }),
    // 23
    makeAnimePack({
        id: 'snip_anime_b9_seirei_gensouki',
        cnTitle: '精灵幻想记',
        seriesTag: 'seirei gensouki',
        aliases: ['精灵幻想记', '瑟莉亚克莱尔', '爱西雅', '拉蒂法', '绫濑美春', '克里斯蒂娜', '芙萝拉'],
        characters: [
            ['celia claire', '瑟莉亚·克莱尔', 'petite slender, small-medium breasts, long wavy silver-white hair, sky-blue eyes, white-blue academy professor dress'],
            ['aishia (seirei gensouki)', '爱西雅', 'slender graceful, medium-large breasts, extremely long flowing pastel pink-lavender hair, serene purple eyes, ethereal white spirit dress'],
            ['latifa (seirei gensouki)', '拉蒂法', 'petite loli fox-girl, flat chest, long orange-red hair, orange fox ears and fluffy tail, amber eyes'],
            ['ayase miharu', '绫濑美春', 'slender graceful, medium-large breasts, long straight black hair, gentle dark brown eyes, modest Japanese high schooler look'],
            ['christina beltrum', '克里斯蒂娜·贝尔托姆', 'tall slender curvy, medium-large breasts, very long wavy dark purple hair, sharp purple eyes, royal princess dress'],
            ['flora beltrum', '芙萝拉·贝尔托姆', 'petite slender, medium breasts, long wavy golden-blonde hair, soft blue eyes, white-gold royal gown'],
        ],
    }),
    // 24
    makeAnimePack({
        id: 'snip_anime_b9_ansatsusha_kizoku',
        cnTitle: '世界顶尖的暗杀者转生为异世界贵族',
        seriesTag: 'sekai saikou no ansatsusha, isekai kizoku ni tensei suru',
        aliases: ['世界顶尖的暗杀者', '蒂雅', '塔儿朵', '玛荷'],
        characters: [
            ['dia viekone', '蒂雅·维科尼', 'slender curvy, medium-large breasts, very long straight silver-white hair with blue ribbon, bright blue eyes, aristocratic white-blue dress'],
            ['tarte (ansatsusha)', '塔儿朵', 'petite voluptuous athletic, large breasts, long wavy pastel orange-blonde hair, warm green eyes, black-white maid uniform and spear'],
            ['maha (ansatsusha)', '玛荷', 'petite slender, small-medium breasts, long wavy golden-blonde hair, blue eyes, merchant assistant suit'],
        ],
    }),
    // 25
    makeAnimePack({
        id: 'snip_anime_b9_redo_of_healer',
        cnTitle: '回复术士的重启人生',
        seriesTag: 'kaifuku jutsushi no yarinaoshi',
        aliases: ['回复术士的重启人生', '芙列雅', '芙蕾雅', '刹那', '克蕾赫', '夏娃莉斯', '诺伦'],
        characters: [
            ['flare arlgrande jioral', '芙列雅/芙蕾雅', 'tall voluptuous, huge breasts, very long wavy strawberry-pink hair, bright magenta eyes, ornate white-pink mage princess gown'],
            ['setsuna (kaifuku jutsushi)', '刹那', 'petite athletic wolf-girl, medium breasts, long silver-white hair, white wolf ears and fluffy tail, icy blue eyes, revealing beast-kin tunic'],
            ['kureha clyret', '克蕾赫·葛莱列特', 'tall athletic voluptuous, huge breasts, long straight crimson-red hair, red eyes, white-red Sword Saint armor'],
            ['eve reese', '夏娃·莉斯', 'slender curvy demon-girl, medium-large breasts, very long jet-black hair, black feathered wings, golden eyes, dark gothic dress'],
            ['norn clatalissa jioral', '诺伦', 'petite slender, small-medium breasts, long wavy golden-blonde hair, cold blue eyes, dark imperial dress'],
        ],
    }),
    // 26
    makeAnimePack({
        id: 'snip_anime_b9_isekai_meikyuu',
        cnTitle: '异世界迷宫里的后宫生活',
        seriesTag: 'isekai meikyuu de harem wo',
        aliases: ['异世界迷宫里的后宫生活', '罗克珊', '雪莉', '米莉亚', '维斯塔', '露蒂娜'],
        characters: [
            ['roxanne (isekai meikyuu de harem wo)', '罗克珊', 'tall voluptuous wolf-girl, huge breasts, long wavy brown hair, fluffy brown dog/wolf ears and tail, warm amber eyes, adventurer leather tunic or sheer nightgown'],
            ['sherry (isekai meikyuu de harem wo)', '雪莉', 'petite curvy dwarf-girl, large breasts, medium dark blue hair in low ponytail, blue eyes, blacksmith apron'],
            ['miria (isekai meikyuu de harem wo)', '米莉亚', 'petite slender cat-girl, small-medium breasts, short pastel pink hair, pink cat ears and tail, green eyes'],
            ['vesta (isekai meikyuu de harem wo)', '维斯塔', 'very tall voluptuous dragonnewt, gigantic breasts, long dark green hair, dragon horns and tail, golden eyes'],
            ['rutina (isekai meikyuu de harem wo)', '露蒂娜', 'slender curvy elf, medium breasts, long straight golden-blonde hair, pointed elf ears, green eyes'],
        ],
    }),
    // 27
    makeAnimePack({
        id: 'snip_anime_b9_brynhildr',
        cnTitle: '极黑的布伦希尔特',
        seriesTag: 'gokukoku no brynhildr',
        aliases: ['极黑的布伦希尔特', '黑羽宁子', '橘佳奈', '和美施里恩曹尔', '鹰鸟小鸟', '初菜'],
        characters: [
            ['kuroha neko', '黑羽宁子', 'slender curvy, large breasts, very long straight dark blue-black hair, deep blue eyes, metal harness on back of neck, school uniform'],
            ['tachibana kana', '橘佳奈', 'petite slender, small breasts, short chestnut-brown hair, gothic lolita dress, expressive brown eyes'],
            ['kazumi schlierenzauer', '和美·施里恩曹尔', 'petite slender, small breasts, long wavy blonde hair in twintails, bright blue eyes'],
            ['takatori kotori', '鹰鸟小鸟', 'petite voluptuous, gigantic breasts, short dark purple bob hair, gentle purple eyes, school uniform'],
        ],
    }),
    // 28
    makeAnimePack({
        id: 'snip_anime_b9_black_bullet',
        cnTitle: '漆黑的子弹',
        seriesTag: 'black bullet',
        aliases: ['漆黑的子弹', '蓝原延珠', '天童木更', '蒂娜斯普朗特', '圣天子', '蛭子小比奈'],
        characters: [
            ['aihara enju', '蓝原延珠', 'petite loli, flat chest, long bright crimson-red hair in twintails with white ribbons, red eyes, white-red jacket and pleated skirt'],
            ['tendou kisara', '天童木更', 'slender curvy, medium-large breasts, very long straight black hair, dark eyes, katana and navy-white high school uniform'],
            ['tina sprout', '蒂娜·斯普朗特', 'petite loli, flat chest, short golden-blonde bob hair, green eyes, oversized black hooded coat and sniper rifle'],
            ['seitenshi', '圣天子', 'tall graceful slender, medium-large breasts, very long straight black hair, calm dark eyes, formal white diplomatic dress'],
            ['hiruko kohina', '蛭子小比奈', 'petite loli, flat chest, long black hair in twin buns, wide crimson eyes, gothic red-black kimono and twin kodachi blades'],
        ],
    }),
    // 29
    makeAnimePack({
        id: 'snip_anime_b9_tokyo_ravens',
        cnTitle: '东京暗鸦',
        seriesTag: 'tokyo ravens',
        aliases: ['东京暗鸦', '土御门夏目', '大连寺铃鹿', '仓桥京子', '空'],
        characters: [
            ['tsuchimikado natsume', '土御门夏目', 'slender graceful, medium breasts, very long straight black hair in ponytail, deep blue-black eyes, black onmyoji academy uniform'],
            ['dairenji suzuka', '大连寺铃鹿', 'petite loli, flat chest, long wavy chestnut-red hair in twin ringlets with black ribbons, amber eyes, gothic lolita dress'],
            ['kurahashi kyouko', '仓桥京子', 'slender curvy, large breasts, long wavy chestnut-brown hair in side ponytail, amber eyes, black academy uniform'],
            ['kon (tokyo ravens)', '空/狐狸式神', 'petite loli fox-spirit, flat chest, short silver-white hair, white fox ears and tail, golden eyes, red-white miko outfit'],
        ],
    }),
    // 30
    makeAnimePack({
        id: 'snip_anime_b9_mahouka',
        cnTitle: '魔法科高中的劣等生',
        seriesTag: 'mahouka koukou no rettousei',
        aliases: ['魔法科高中的劣等生', '魔劣', '司波深雪', '七草真由美', '千叶艾莉卡', '光井穗乃香', '北山雫', '安洁莉娜莉娜'],
        characters: [
            ['shiba miyuki', '司波深雪', 'tall graceful slender, medium-large breasts, extremely long straight silky black hair with snowflake hair ornament, icy blue eyes, First High emerald-white uniform'],
            ['saegusa mayumi', '七草真由美', 'petite curvy, medium-large breasts, long dark brown hair, crimson-red eyes, mischievous student council president smile'],
            ['chiba erika', '千叶艾莉卡', 'slender athletic, medium breasts, medium vibrant orange-red hair in side ponytail, amber eyes, telescoping baton'],
            ['mitsui honoka', '光井穗乃香', 'slender curvy, large breasts, medium dark brown hair with pink hairclips, warm brown eyes'],
            ['kitayama shizuku', '北山雫', 'petite slender, small breasts, medium straight dark blue-black hair, calm dark eyes'],
            ['angelina kudou shields', '安洁莉娜/莉娜', 'tall athletic voluptuous, huge breasts, very long wavy golden-blonde hair, bright blue eyes, military magician uniform'],
        ],
    }),
];
