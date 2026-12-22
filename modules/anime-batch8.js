/**
 * Batch 8: 30 More Dedicated Pure-Anime Franchises with Detailed Female Character Appearance Profiles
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

export const ANIME_BATCH8_SNIPPETS = [
    // 1
    makeAnimePack({
        id: 'snip_anime_b8_yosuga_no_sora',
        cnTitle: '缘之空',
        seriesTag: 'yosuga no sora',
        aliases: ['穹妹', '春日野穹', '天女目瑛', '依媛奈绪', '渚一叶'],
        characters: [
            ['kasugano sora (yosuga no sora)', '春日野穹', 'petite delicate slender, flat chest, very long silver-white hair in twintails with black ribbons, dark eyes, white sundress or black gothic dress'],
            ['amatsume akira', '天女目瑛', 'petite slender, small breasts, short chestnut-brown bob hair, bright amber eyes, miko outfit'],
            ['yorihime nao', '依媛奈绪', 'tall voluptuous, huge breasts, long wavy dark blue-black hair, blue eyes, glasses'],
            ['migiwa kazuha', '渚一叶', 'tall slender graceful, medium-large breasts, very long straight chestnut-brown hair, blue eyes'],
        ],
    }),
    // 2
    makeAnimePack({
        id: 'snip_anime_b8_chuunibyou',
        cnTitle: '中二病也要谈恋爱！',
        seriesTag: 'chuunibyou demo koi ga shitai!',
        aliases: ['中二病', '小鸟游六花', '丹生谷森夏', '凸守早苗', '七宫智音'],
        characters: [
            ['takanashi rikka (chuunibyou)', '小鸟游六花', 'petite slender, small breasts, short dark blue bob hair with ahoge, white eyepatch over golden right eye, school blazer'],
            ['nibutani shinka', '丹生谷森夏', 'tall slender curvy, medium-large breasts, long dark brown hair with hairclip, brown eyes'],
            ['dekomori sanae', '凸守早苗', 'petite slender, small breasts, very long golden-blonde hair in twintails with weighted bags at tips, blue eyes'],
            ['tsuyuri kumin', '五月七日茴香', 'slender curvy, large breasts, short dark navy-black bob hair, gentle sleepy eyes'],
            ['shichimiya satone', '七宫智音', 'slender, small-medium breasts, pink hair in twin loop buns, pink heart sticker on cheek, blue eyes'],
        ],
    }),
    // 3
    makeAnimePack({
        id: 'snip_anime_b8_tamako',
        cnTitle: '玉子市场',
        seriesTag: 'tamako market',
        aliases: ['玉子市场', '北白川玉子', '常盘绿', '牧野神奈', '朝雾史织'],
        characters: [
            ['kitashirakawa tamako', '北白川玉子', 'petite slender, small breasts, dark blue-black hair in twin low buns with hairpins, dark eyes'],
            ['tokiwa midori', '常盘绿', 'slender, small-medium breasts, short fluffy golden-blonde bob hair, brown eyes'],
            ['makino kanna', '牧野神奈', 'petite slender, flat chest, short messy auburn-brown hair, amber eyes'],
            ['asagiri shiori', '朝雾史织', 'tall slender, medium breasts, long dark blue-black hair, round glasses, gentle eyes'],
        ],
    }),
    // 4
    makeAnimePack({
        id: 'snip_anime_b8_amagi',
        cnTitle: '甘城光辉游乐园',
        seriesTag: 'amagi brilliant park',
        aliases: ['甘城', '千斗五十铃', '拉媞珐', '缪丝', '西尔菲'],
        characters: [
            ['sento isuzu', '千斗五十铃', 'tall voluptuous, huge breasts, long chestnut-brown hair in high ponytail with red ribbon, amber eyes, red military jacket and white skirt'],
            ['latifa fleuranza', '拉媞珐', 'petite slender, small breasts, long wavy golden-blonde hair, green eyes, white princess dress'],
            ['muse (amagi brilliant park)', '缪丝', 'slender curvy, medium-large breasts, long wavy light blue hair, blue eyes, water fairy outfit'],
            ['sylphy (amagi brilliant park)', '西尔菲', 'slender curvy, large breasts, blonde hair in high twintails, green eyes, wind fairy outfit'],
        ],
    }),
    // 5
    makeAnimePack({
        id: 'snip_anime_b8_maidragon',
        cnTitle: '小林家的龙女仆',
        seriesTag: 'kobayashi-san chi no maidragon',
        aliases: ['龙女仆', '托尔', '康娜', '露科亚', '艾露玛', '伊露露'],
        characters: [
            ['tohru (kobayashi-san)', '托尔', 'curvy, large breasts, long blonde hair with orange tips in twintails, red-orange dragon eyes, curved horns, maid dress, green dragon tail'],
            ['kanna kamui (kobayashi-san)', '康娜', 'petite loli, flat chest, white hair with lavender tips in twin braids, blue eyes, small white dragon horns'],
            ['quetzalcoatl / lucoa', '露科亚', 'very tall voluptuous, gigantic breasts, long pale blonde hair with green tips, heterochromia eyes, curved horns, tank top and shorts'],
            ['ilulu (kobayashi-san)', '伊露露', 'petite voluptuous, gigantic breasts, short messy pink-white hair, red eyes, curved horns, flame sacs'],
            ['elma (kobayashi-san)', '艾露玛', 'tall curvy, large breasts, long dark purple-blue hair, blue eyes, single purple horn on forehead'],
        ],
    }),
    // 6
    makeAnimePack({
        id: 'snip_anime_b8_maoujou',
        cnTitle: '在魔王城说晚安',
        seriesTag: 'maoujou de oyasumi',
        aliases: ['魔王城说晚安', '栖夜莉丝', '睡美人公主'],
        characters: [
            ['princess syalis', '栖夜莉丝公主', 'petite slender, flat chest, long silver-white hair with small golden crown, sleepy pale purple eyes, white nightgown'],
            ['harpy (maoujou de oyasumi)', '哈耳庇厄', 'slender, small-medium breasts, short pink hair, red-pink feathered wings and bird legs'],
        ],
    }),
    // 7
    makeAnimePack({
        id: 'snip_anime_b8_slime300',
        cnTitle: '打了300年的史莱姆，不知不觉就练到了满级',
        seriesTag: 'slime taoshite 300-nen, shiranai uchi ni level max ni nattemashita',
        aliases: ['史莱姆300年', '亚梓莎', '莱卡', '哈尔卡拉', '别西卜'],
        characters: [
            ['azusa aizawa', '亚梓莎', 'slender curvy, medium-large breasts, long golden-blonde hair, red eyes, white witch hat and dark cape'],
            ['laika (slime 300)', '莱卡', 'slender, medium breasts, long crimson-red hair, red eyes, maid dress, dragon horns and tail in dragon form'],
            ['halkara', '哈尔卡拉', 'tall voluptuous elf, huge breasts, long wavy pale blonde hair, green eyes, pointed elf ears'],
            ['beelzebub (slime 300)', '别西卜', 'tall voluptuous mature, huge breasts, long dark purple hair, sharp red eyes, black curved demon horns, black officer dress'],
        ],
    }),
    // 8
    makeAnimePack({
        id: 'snip_anime_b8_tenken',
        cnTitle: '转生就是剑',
        seriesTag: 'tensei shitara ken deshita',
        aliases: ['转生就是剑', '芙兰', '阿曼达'],
        characters: [
            ['fran (tensei shitara ken deshita)', '芙兰', 'petite loli catgirl, flat chest, short messy silver-grey hair, blue eyes, black cat ears and tail, black-red adventurer armor'],
            ['amanda (tensei shitara ken deshita)', '阿曼达', 'tall voluptuous half-elf, huge breasts, long wavy golden-blonde hair, green eyes, pointed elf ears, whip'],
        ],
    }),
    // 9
    makeAnimePack({
        id: 'snip_anime_b8_hyouken',
        cnTitle: '冰剑的魔术师将要统一世界',
        seriesTag: 'hyouken no majutsushi ga sekai wo suberu',
        aliases: ['冰剑的魔术师', '阿梅莉亚', '艾丽莎', '丽贝卡'],
        characters: [
            ['amelia rose', '阿梅莉亚·罗斯', 'tall slender curvy, large breasts, very long crimson-red hair, blue eyes, academy uniform'],
            ['elisa griffith', '艾丽莎·格里菲斯', 'slender half-elf, medium breasts, short silver-white bob hair, green eyes, glasses, pointed elf ears'],
            ['rebecca bradley', '丽贝卡·布拉德利', 'tall voluptuous, huge breasts, long pastel pink hair, pink eyes, student council uniform'],
        ],
    }),
    // 10
    makeAnimePack({
        id: 'snip_anime_b8_spy_classroom',
        cnTitle: '间谍教室',
        seriesTag: 'spy kyoushitsu',
        aliases: ['间谍教室', '莉莉', '格蕾特', '席薇亚', '莫妮卡', '缇娅'],
        characters: [
            ['lily (spy classroom)', '莉莉', 'slender curvy, large breasts, long silver-white hair, blue eyes, black-white spy uniform'],
            ['grete (spy classroom)', '格蕾特', 'tall graceful slender, medium-large breasts, very long crimson-red hair, amber eyes'],
            ['thea (spy classroom)', '缇娅', 'tall voluptuous, huge breasts, long wavy dark blue-black hair, blue eyes'],
            ['monika (spy classroom)', '莫妮卡', 'tall slender athletic, medium breasts, short silver-blue hair, sharp cyan eyes'],
            ['annette (spy classroom)', '安妮特', 'petite slender, small breasts, short ash-blonde bob hair, pink eyes'],
        ],
    }),
    // 11
    makeAnimePack({
        id: 'snip_anime_b8_eiyuu_kyoushitsu',
        cnTitle: '英雄教室',
        seriesTag: 'eiyuu kyoushitsu',
        aliases: ['英雄教室', '阿妮斯特', '索菲', '库胡林'],
        characters: [
            ['earnest flaming', '阿妮斯特·弗莱明', 'slender curvy, large breasts, very long fiery crimson-red hair, red eyes, white-red academy uniform and demon sword'],
            ['sophie (eiyuu kyoushitsu)', '索菲', 'petite slender, small breasts, long straight golden-blonde hair, blue eyes, cool expression'],
            ['cu chulainn (eiyuu kyoushitsu)', '库·胡林', 'petite loli, flat chest, short cyan-blue hair, golden eyes'],
        ],
    }),
    // 12
    makeAnimePack({
        id: 'snip_anime_b8_seijo_maryoku',
        cnTitle: '圣女的魔力是万能的',
        seriesTag: 'seijo no maryoku wa bannou desu',
        aliases: ['圣女魔力无所不能', '小鸟游圣', '御园爱良'],
        characters: [
            ['takanashi sei (seijo)', '小鸟游圣', 'slender graceful, medium breasts, long chestnut-brown hair in low ponytail, glasses, amber eyes, white saint dress'],
            ['misono aira', '御园爱良', 'petite slender, small-medium breasts, long wavy dark brown hair, brown eyes, academy uniform'],
        ],
    }),
    // 13
    makeAnimePack({
        id: 'snip_anime_b8_shin_no_nakama',
        cnTitle: '因为不是真正的伙伴而被逐出勇者队伍',
        seriesTag: 'shin no nakama ja nai to yuusha no party wo oidasareta node',
        aliases: ['慢生活', '莉特', '露缇'],
        characters: [
            ['rit (shin no nakama)', '莉特', 'tall voluptuous, huge breasts, long wavy golden-blonde hair, red eyes, sleeveless tunic and adventurer boots'],
            ['ruti ragnason', '露缇', 'petite slender, small breasts, long straight dark blue-black hair, blue eyes, white-blue hero armor'],
        ],
    }),
    // 14
    makeAnimePack({
        id: 'snip_anime_b8_leadale',
        cnTitle: '里亚德录大地',
        seriesTag: 'leadale no daichi nite',
        aliases: ['里亚德录大地', '葵娜'],
        characters: [
            ['cayna (leadale)', '葵娜', 'tall slender high-elf, medium breasts, very long silver-white hair, blue eyes, long pointed elf ears, mage robe'],
            ['mai-mai (leadale)', '梅梅', 'tall curvy elf, large breasts, long wavy golden-blonde hair, green eyes, pointed elf ears'],
        ],
    }),
    // 15
    makeAnimePack({
        id: 'snip_anime_b8_shomin_sample',
        cnTitle: '庶民样本',
        seriesTag: 'ore ga ojou-sama gakkou ni "shomin sample" toshite gets sareta ken',
        aliases: ['庶民样本', '天空桥爱佳', '有栖川丽子', '汐留白亚', '神领可怜'],
        characters: [
            ['tenkuubashi aika', '天空桥爱佳', 'petite slender, flat chest, long straight black hair with ribbon, purple eyes'],
            ['arisugawa reiko', '有栖川丽子', 'tall curvy, large breasts, very long wavy dark brown hair, amber eyes'],
            ['shiodome hakua', '汐留白亚', 'petite loli, flat chest, short messy silver-white hair, blue eyes'],
            ['jinryou karen', '神领可怜', 'tall athletic curvy, large breasts, long black hair in ponytail, katana'],
        ],
    }),
    // 16
    makeAnimePack({
        id: 'snip_anime_b8_saekano_full',
        cnTitle: '路人女主的养成方法（完整女角）',
        seriesTag: 'saenai heroine no sodatekata',
        aliases: ['路人女主', '加藤惠', '霞之丘诗羽', '英梨梨', '冰堂美智留', '波岛出海'],
        characters: [
            ['katou megumi (saekano)', '加藤惠', 'slender, medium breasts, short brown bob hair (or long ponytail), gentle dark brown eyes, white beret'],
            ['kasumigaoka utaha (saekano)', '霞之丘诗羽', 'tall voluptuous, huge breasts, very long straight black hair with white hairband, crimson eyes, black pantyhose'],
            ['sawamura spencer eriri (saekano)', '泽村·斯宾塞·英梨梨', 'petite slender, flat chest, long golden-blonde hair in twintails, blue eyes, glasses'],
            ['hyoudou michiru', '冰堂美智留', 'slender athletic curvy, large breasts, short dark purple-black spiky hair, purple eyes, guitar'],
            ['hashima izumi', '波岛出海', 'petite voluptuous, huge breasts, short chestnut-brown hair in twin side tails, brown eyes'],
        ],
    }),
    // 17
    makeAnimePack({
        id: 'snip_anime_b8_oreimo_full',
        cnTitle: '我的妹妹哪有这么可爱！（完整女角）',
        seriesTag: 'ore no imouto ga konna ni kawaii wake ga nai',
        aliases: ['俺妹', '高坂桐乃', '黑猫', '五更琉璃', '新垣绫濑', '来栖加奈子'],
        characters: [
            ['kousaka kirino (oreimo)', '高坂桐乃', 'slender model figure, medium breasts, long light brown hair with blue hairclips, blue eyes'],
            ['gokou ruri (oreimo)', '五更琉璃/黑猫', 'petite slender, small breasts, long straight black hair, blue-grey eyes, mole under left eye, gothic lolita dress'],
            ['aragaki ayase', '新垣绫濑', 'slender, medium breasts, very long straight dark blue-black hair with hairband, blue eyes'],
            ['kurusu kanako', '来栖加奈子', 'petite slender, small breasts, short orange-brown hair in twintails, amber eyes'],
        ],
    }),
    // 18
    makeAnimePack({
        id: 'snip_anime_b8_eromanga',
        cnTitle: '埃罗芒阿老师',
        seriesTag: 'eromanga sensei',
        aliases: ['埃罗芒阿老师', '和泉纱雾', '山田妖精', '千寿村征', '神野惠'],
        characters: [
            ['izumi sagiri (eromanga sensei)', '和泉纱雾', 'petite loli, flat chest, long silver-white hair with blue ribbon, pale blue eyes, pink hoodie'],
            ['yamada elf', '山田妖精', 'petite slender, small-medium breasts, long wavy golden-blonde hair in twin side drills, blue eyes, pink gothic dress'],
            ['senju muramasa', '千寿村征', 'slender, small-medium breasts, very long straight black hair, crimson eyes, traditional kimono'],
            ['jinno megumi', '神野惠', 'petite slender, small breasts, short dark blue-black bob hair, blue eyes'],
        ],
    }),
    // 19
    makeAnimePack({
        id: 'snip_anime_b8_henneko',
        cnTitle: '变态王子与不笑猫',
        seriesTag: 'hentai ouji to warawanai neko.',
        aliases: ['变猫', '筒隐月子', '小豆梓', '筒隐筑紫'],
        characters: [
            ['tsutsukakushi tsukiko', '筒隐月子', 'petite slender, flat chest, short light brown-grey bob hair with side ponytail, expressionless brown eyes'],
            ['azuki azusa', '小豆梓', 'petite slender, small-medium breasts, very long straight black hair with twin ribbons, dark eyes'],
            ['tsutsukakushi tsukushi', '筒隐筑紫', 'tall athletic curvy, large breasts, long dark brown hair in high ponytail, brown eyes'],
        ],
    }),
    // 20
    makeAnimePack({
        id: 'snip_anime_b8_noucome',
        cnTitle: '我的脑内恋碍选项',
        seriesTag: 'ore no nounai sentakushi ga, gakuen love comedy wo zenryoku de jama shiteiru',
        aliases: ['脑恋', '裘可拉', '雪平富良野', '游王子讴歌'],
        characters: [
            ['chocolat (noucome)', '裘可拉', 'petite curvy, medium-large breasts, long wavy golden-blonde hair, blue eyes'],
            ['yukihira furano', '雪平富良野', 'tall slender, small breasts, very long straight silver-white hair, cool grey-blue eyes'],
            ['yuuouji ouka', '游王子讴歌', 'petite athletic, small breasts, short chestnut-brown hair in side ponytail, amber eyes'],
        ],
    }),
    // 21
    makeAnimePack({
        id: 'snip_anime_b8_kore_zombie',
        cnTitle: '这算是僵尸吗？',
        seriesTag: 'kore wa zombie desu ka?',
        aliases: ['魔装少女', '优克莉伍德', '春奈', '瑟拉芬'],
        characters: [
            ['eucliwood hellscythe', '优克莉伍德·海尔赛兹', 'petite slender, flat chest, very long straight silver-white hair, purple eyes, silver gauntlets and gothic dress'],
            ['haruna (kore wa zombie desu ka?)', '春奈', 'petite slender, small breasts, orange-brown hair in high ponytail, amber eyes, pink magical girl outfit and chainsaw'],
            ['seraphim (kore wa zombie desu ka?)', '瑟拉芬', 'tall voluptuous, huge breasts, very long straight dark blue-black hair in high ponytail, crimson eyes, vampire ninja'],
        ],
    }),
    // 22
    makeAnimePack({
        id: 'snip_anime_b8_baka_test',
        cnTitle: '笨蛋、测验、召唤兽',
        seriesTag: 'baka to test to shoukanjuu',
        aliases: ['笨测', '姬路瑞希', '岛田美波', '木下秀吉', '雾岛翔子'],
        characters: [
            ['himeji mizuki (baka to test)', '姬路瑞希', 'slender voluptuous, huge breasts, long pastel pink hair with hairclip, purple eyes'],
            ['shimada minami', '岛田美波', 'slender athletic, flat chest, auburn-brown hair in side ponytail, green eyes'],
            ['kirishima shouko', '雾岛翔子', 'tall slender, medium breasts, very long straight dark purple-black hair, cool purple eyes'],
        ],
    }),
    // 23
    makeAnimePack({
        id: 'snip_anime_b8_hidan_aria',
        cnTitle: '绯弹的亚里亚',
        seriesTag: 'hidan no aria',
        aliases: ['绯弹的亚里亚', '神崎H亚里亚', '星伽白雪', '峰理子', '蕾姬'],
        characters: [
            ['kanzaki h. aria (hidan no aria)', '神崎·H·亚里亚', 'petite slender, flat chest, pastel pink hair in twintails, pink eyes, dual M1911 pistols and twin swords'],
            ['hotogi shirayuki', '星伽白雪', 'tall curvy, large breasts, very long straight black hair, dark eyes, miko outfit'],
            ['mine riko', '峰理子', 'petite curvy, medium-large breasts, long wavy golden-blonde hair in twintails, red eyes, gothic school uniform'],
            ['reki (hidan no aria)', '蕾姬', 'petite slender, small breasts, short pale green bob hair with headphones, green eyes, sniper rifle'],
        ],
    }),
    // 24
    makeAnimePack({
        id: 'snip_anime_b8_zero_tsukaima',
        cnTitle: '零之使魔',
        seriesTag: 'zero no tsukaima',
        aliases: ['零之使魔', '露易丝', '谢丝塔', '蒂法妮娅', '塔巴萨', '安丽埃塔'],
        characters: [
            ['louise (zero no tsukaima)', '露易丝', 'petite slender, flat chest, very long wavy pastel pink hair, pink-purple eyes, black magic academy cape'],
            ['siesta (zero no tsukaima)', '谢丝塔', 'slender curvy, large breasts, short dark blue-black hair, blue eyes, classic maid uniform'],
            ['tiffania westwood', '蒂法妮娅', 'tall voluptuous half-elf, gigantic breasts, very long wavy blonde hair, green eyes, pointed elf ears'],
            ['tabitha (zero no tsukaima)', '塔巴萨', 'petite slender, flat chest, short light blue bob hair, round glasses, blue eyes, mage cape'],
            ['henrietta de tristain', '安丽埃塔女王', 'tall curvy, large breasts, very long wavy dark blue hair, purple eyes, royal gown'],
        ],
    }),
    // 25
    makeAnimePack({
        id: 'snip_anime_b8_shana',
        cnTitle: '灼眼的夏娜',
        seriesTag: 'shakugan no shana',
        aliases: ['灼眼的夏娜', '夏娜', '吉田一美', '玛琼琳朵', '黑卡蒂'],
        characters: [
            ['shana (shakugan no shana)', '夏娜', 'petite slender, flat chest, very long straight fiery crimson-red hair (black in normal mode), flaming red eyes, black coat and katana'],
            ['yoshida kazumi', '吉田一美', 'slender curvy, large breasts, short chestnut-brown bob hair, brown eyes'],
            ['margery daw', '玛琼琳·朵', 'tall voluptuous mature, huge breasts, long wavy blonde hair, glasses, blue eyes'],
            ['hecate (shakugan no shana)', '黑卡蒂', 'petite slender, flat chest, short pale light-blue bob hair, amber eyes, white mage hat and cloak'],
        ],
    }),
    // 26
    makeAnimePack({
        id: 'snip_anime_b8_sora_oto',
        cnTitle: '天降之物',
        seriesTag: 'sora no otoshimono',
        aliases: ['天降之物', '伊卡洛斯', '宁芙', '阿斯特蕾亚', '见月楚原'],
        characters: [
            ['ikaros (sora no otoshimono)', '伊卡洛斯', 'slender curvy, large breasts, very long pastel pink hair in twin braids, green eyes, large pink angel wings, chain collar'],
            ['nymph (sora no otoshimono full)', '宁芙', 'petite loli, flat chest, long bright blue hair in twintails, blue eyes, translucent iridescent wings'],
            ['astraea (sora no otoshimono full)', '阿斯特蕾亚', 'slender voluptuous, huge breasts, wavy golden-blonde hair, blue eyes, white angel wings, energy sword'],
            ['mitsuki sohara', '见月楚原', 'slender curvy, large breasts, long dark purple hair in ponytail, purple eyes'],
        ],
    }),
    // 27
    makeAnimePack({
        id: 'snip_anime_b8_toloveru_full',
        cnTitle: '出包王女（完整女角）',
        seriesTag: 'to love-ru',
        aliases: ['出包王女', '菈菈', '梦梦', '娜娜', '金色暗影', '小暗', '西连寺春菜', '结城美柑', '黑咲芽亚'],
        characters: [
            ['lala satalin deviluke (to love-ru)', '菈菈', 'tall voluptuous, huge breasts, very long pastel pink hair, green eyes, thin black devil tail'],
            ['momo belia deviluke (to love-ru)', '梦梦', 'slender curvy, medium-large breasts, short pastel pink bob hair, green eyes, thin black devil tail'],
            ['konjiki no yami (to love-ru)', '金色暗影/小暗', 'petite slender, small breasts, very long straight golden-blonde hair, red eyes, black gothic battle dress'],
            ['sairenji haruna', '西连寺春菜', 'slender, medium breasts, short dark purple-blue bob hair with hairclip, purple eyes'],
            ['yuuki mikan', '结城美柑', 'petite slender, flat chest, long chestnut-brown hair in side ponytail, amber eyes'],
            ['kurosaki mea', '黑咲芽亚', 'petite slender, small breasts, long crimson-red hair in braided ponytail, teal eyes'],
        ],
    }),
    // 28
    makeAnimePack({
        id: 'snip_anime_b8_dxd_full',
        cnTitle: '恶魔高校 D×D（完整女角）',
        seriesTag: 'high school dxd',
        aliases: ['恶魔高校', '莉雅丝', '姬岛朱乃', '爱莎', '紫藤伊莉娜', '蕾薇儿'],
        characters: [
            ['rias gremory (high school dxd)', '莉雅丝·吉蒙里', 'tall voluptuous, huge breasts, very long crimson-red hair, blue-green eyes, black devil wings'],
            ['himejima akeno (high school dxd)', '姬岛朱乃', 'tall voluptuous, huge breasts, very long black hair in low ponytail with orange ribbon, violet eyes'],
            ['asia argento', '爱莎·阿尔杰特', 'petite slender, medium breasts, long wavy golden-blonde hair, emerald green eyes, nun outfit or school uniform'],
            ['shidou irina', '紫藤伊莉娜', 'slender curvy, large breasts, orange-brown hair in twin side ponytails, violet eyes, white angel wings'],
            ['ravel phenex', '蕾薇儿·菲尼克斯', 'petite slender, small-medium breasts, long blonde hair in twin drill curls, blue eyes'],
        ],
    }),
    // 29
    makeAnimePack({
        id: 'snip_anime_b8_blade_dance',
        cnTitle: '精灵使的剑舞',
        seriesTag: 'seirei tsukai no blade dance',
        aliases: ['精灵使的剑舞', '克蕾儿', '艾斯特', '琳丝蕾特', '艾莉丝', '菲雅娜'],
        characters: [
            ['claire rouge (blade dance)', '克蕾儿·露裘', 'petite slender, flat chest, long fiery crimson-red hair in twintails, red eyes, academy uniform'],
            ['est (blade dance)', '艾斯特', 'petite slender, flat chest, very long silver-white hair, purple eyes, white knee-high socks'],
            ['rinslet laurenfrost', '琳丝蕾特', 'slender curvy, large breasts, very long wavy golden-blonde hair, emerald green eyes'],
            ['ellis fahrengart', '艾莉丝', 'tall athletic curvy, medium-large breasts, long dark brown hair in high ponytail, amber eyes'],
            ['fianna ray ordesia', '菲雅娜', 'tall curvy, large breasts, very long straight dark black hair, purple eyes'],
        ],
    }),
    // 30
    makeAnimePack({
        id: 'snip_anime_b8_strike_blood',
        cnTitle: '噬血狂袭',
        seriesTag: 'strike the blood',
        aliases: ['噬血狂袭', '姬柊雪菜', '蓝羽浅葱', '煌坂纱矢华', '南宫那月'],
        characters: [
            ['himeragi yukina (strike the blood)', '姬柊雪菜', 'slender, medium breasts, short straight black bob hair, warm brown eyes, sailor uniform and silver spear'],
            ['aiba asagi', '蓝羽浅葱', 'slender curvy, large breasts, long wavy golden-blonde hair with small side braid, amber eyes'],
            ['kirasaka sayaka', '煌坂纱矢华', 'tall athletic slender, medium-large breasts, very long straight dark brown hair, sharp eyes'],
            ['minamiya natsuki', '南宫那月', 'petite loli gothic, flat chest, very long wavy black hair, crimson eyes, black gothic lolita dress and lace parasol'],
        ],
    }),
];
