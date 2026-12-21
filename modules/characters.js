import { makeId } from './defaults.js';

/**
 * Create a new normalized character appearance/outfit profile.
 * @param {Partial<object>} data
 * @returns {object}
 */
export function createCharacterProfile(data = {}) {
    const outfitDesc = String(data.outfit || '').trim();
    const outfits = Array.isArray(data.outfits) && data.outfits.length > 0
        ? data.outfits.map((o, i) => ({
            id: o?.id || makeId('outfit'),
            name: String(o?.name || `穿搭 ${i + 1}`).trim(),
            description: String(o?.description || '').trim(),
        }))
        : (outfitDesc ? [{ id: makeId('outfit'), name: '默认穿搭', description: outfitDesc }] : []);

    const activeOutfitId = outfits.some(o => o.id === data.activeOutfitId)
        ? data.activeOutfitId
        : (outfits[0]?.id || '');

    return {
        id: data.id || makeId('char'),
        name: String(data.name || '未命名角色').trim(),
        aliases: String(data.aliases || '').trim(),
        enabled: data.enabled !== false,
        appearance: String(data.appearance || '').trim(),
        features: String(data.features || '').trim(),
        outfit: outfitDesc || (outfits.find(o => o.id === activeOutfitId)?.description || ''),
        outfits,
        activeOutfitId,
        negativeHints: String(data.negativeHints || '').trim(),
        notes: String(data.notes || '').trim(),
        updatedAt: Number(data.updatedAt) || Date.now(),
    };
}

/**
 * Get the active outfit description for a character profile.
 * Falls back to profile.outfit if no named outfit is selected.
 * @param {object} profile
 * @returns {string}
 */
export function getActiveOutfitText(profile) {
    if (!profile) return '';
    if (Array.isArray(profile.outfits) && profile.activeOutfitId) {
        const found = profile.outfits.find(o => o.id === profile.activeOutfitId);
        if (found?.description?.trim()) return found.description.trim();
    }
    return String(profile.outfit || '').trim();
}

/**
 * Extract searchable name tokens (name + aliases) for a character profile.
 * @param {object} profile
 * @returns {string[]}
 */
export function getCharacterNameTokens(profile) {
    const raw = [profile?.name || '', ...(String(profile?.aliases || '').split(/[,，、;\n]+/))];
    return [...new Set(raw.map(s => s.trim()).filter(s => s.length >= 1))];
}

/**
 * Find character profiles relevant to the given scene text and active speaker/card names.
 * @param {object[]} profiles
 * @param {string} sceneText
 * @param {string[]} [hintNames]
 * @returns {object[]}
 */
export function matchCharacterProfiles(profiles, sceneText = '', hintNames = []) {
    if (!Array.isArray(profiles) || profiles.length === 0) return [];
    const lowerScene = String(sceneText || '').toLowerCase();
    const lowerHints = new Set(
        (hintNames || [])
            .map(n => String(n || '').trim().toLowerCase())
            .filter(Boolean),
    );

    const matched = [];
    for (const profile of profiles) {
        if (!profile || !profile.enabled) continue;
        const tokens = getCharacterNameTokens(profile);
        if (tokens.length === 0) continue;

        const isMentioned = tokens.some(tok => {
            const lowerTok = tok.toLowerCase();
            return lowerScene.includes(lowerTok) || lowerHints.has(lowerTok);
        });
        if (isMentioned) {
            matched.push(profile);
        }
    }
    return matched;
}

/**
 * Format selected character profiles into a structured text block for the prompt-generation LLM.
 * @param {object[]} profiles
 * @returns {string}
 */
export function formatCharacterProfilesForLLM(profiles) {
    if (!Array.isArray(profiles) || profiles.length === 0) return '';
    const blocks = profiles.map(p => {
        const lines = [`- 角色：${p.name}`];
        if (p.appearance?.trim()) lines.push(`  外貌（固定）：${p.appearance.trim()}`);
        if (p.features?.trim()) lines.push(`  外观特征（固定）：${p.features.trim()}`);
        const outfitText = getActiveOutfitText(p);
        if (outfitText) lines.push(`  当前衣服/穿搭：${outfitText}`);
        if (p.notes?.trim()) lines.push(`  补充备注：${p.notes.trim()}`);
        return lines.join('\n');
    });
    return `【角色外貌与服装档案（请严格保持一致，除非正文明确描写换装/受伤等变化）】\n${blocks.join('\n')}`;
}

/**
 * Merge negative hints from matched character profiles.
 * @param {object[]} profiles
 * @returns {string}
 */
export function collectCharacterNegativeHints(profiles) {
    if (!Array.isArray(profiles) || profiles.length === 0) return '';
    return profiles
        .map(p => String(p.negativeHints || '').trim())
        .filter(Boolean)
        .join(', ');
}

/**
 * Heuristic check whether story prose likely introduces or updates a character's appearance or outfit.
 * Used to avoid unnecessary background LLM calls on pure dialogue messages.
 * @param {string} text
 * @returns {boolean}
 */
export function looksLikeAppearanceUpdate(text) {
    const clean = String(text || '').trim();
    if (!clean) return false;
    return /(换上|穿上|脱下|换了|换装|换衣|换回|改穿|披上|裹着|穿着|身穿|身着|打扮|穿搭|服装|衣服|外套|风衣|大衣|西装|连衣裙|长裙|短裙|裙子|百褶裙|衬衫|毛衣|卫衣|针织衫|夹克|牛仔裤|校服|制服|礼服|晚礼服|婚纱|睡衣|家居服|浴袍|泳装|和服|汉服|旗袍|围裙|短裤|长裤|长发|短发|齐肩|马尾|双马尾|丸子头|麻花辫|卷发|直发|刘海|发色|染发|瞳色|妆容|眼影|口红|腮红|佩戴|戴上|摘下|耳环|耳钉|项链|手链|戒指|眼镜|墨镜|帽子|发卡|发带|丝带|蝴蝶结|靴子|短靴|长靴|高跟鞋|运动鞋|皮鞋|赤脚|丝袜|长袜|过膝袜|手套|围巾|包扎|绷带|伤疤|纹身|\b(wearing|dressed in|changed into|changes into|puts on|put on|took off|takes off|outfit|costume|attire|dress|coat|trenchcoat|jacket|blazer|suit|skirt|shirt|blouse|sweater|hoodie|uniform|gown|pajamas|kimono|swimsuit|ponytail|braid|bangs|hairstyle|hair color|eye color|makeup|lipstick|earrings|necklace|glasses|sunglasses|ribbon|boots|heels|sneakers|barefoot|stockings|gloves|scarf|bandage)\b)/i.test(clean);
}

/**
 * Normalize text for duplicate outfit detection.
 * @param {string} str
 * @returns {string}
 */
function normalizeOutfitText(str) {
    return String(str || '').trim().toLowerCase().replace(/[\s,，。.!！;；、]+/g, '');
}

/**
 * Apply extracted character profile fields onto an existing profile safely.
 * Preserves existing outfits when the LLM reports a meaningful outfit change.
 * @param {object} profile
 * @param {object} extracted
 * @param {{ createNewOnChange?: boolean, forceUpdateOutfit?: boolean }} [options]
 * @returns {{ changed: boolean, outfitAdded: boolean, outfitSwitched: boolean, updatedFields: string[] }}
 */
export function applyExtractedCharacterUpdate(profile, extracted = {}, options = {}) {
    if (!profile || !extracted || typeof extracted !== 'object') {
        return { changed: false, outfitAdded: false, outfitSwitched: false, updatedFields: [] };
    }

    const updatedFields = [];
    let outfitAdded = false;
    let outfitSwitched = false;

    const assignIfChanged = (key, value) => {
        const next = String(value || '').trim();
        if (!next) return;
        if (String(profile[key] || '').trim() !== next) {
            profile[key] = next;
            updatedFields.push(key);
        }
    };

    assignIfChanged('appearance', extracted.appearance);
    assignIfChanged('features', extracted.features);
    assignIfChanged('negativeHints', extracted.negativeHints);

    if (!Array.isArray(profile.outfits)) {
        profile.outfits = [];
    }

    const nextOutfitDesc = String(extracted.outfit || '').trim();
    const nextOutfitName = String(extracted.outfitName || '').trim();

    if (nextOutfitDesc) {
        const normNext = normalizeOutfitText(nextOutfitDesc);
        const existingMatch = profile.outfits.find(o => normalizeOutfitText(o.description) === normNext);

        if (profile.outfits.length === 0) {
            const created = {
                id: makeId('outfit'),
                name: nextOutfitName || '默认穿搭',
                description: nextOutfitDesc,
            };
            profile.outfits.push(created);
            profile.activeOutfitId = created.id;
            profile.outfit = nextOutfitDesc;
            outfitAdded = true;
            updatedFields.push('outfit');
        } else if (existingMatch) {
            if (profile.activeOutfitId !== existingMatch.id) {
                profile.activeOutfitId = existingMatch.id;
                profile.outfit = existingMatch.description;
                outfitSwitched = true;
                updatedFields.push('outfit');
            }
        } else {
            const currentOutfit = profile.outfits.find(o => o.id === profile.activeOutfitId) || profile.outfits[0];
            const currentEmpty = !String(currentOutfit?.description || '').trim();
            const isExplicitChange = extracted.outfitChanged === true;
            const createNewOnChange = options.createNewOnChange !== false;

            if (!currentEmpty && isExplicitChange && createNewOnChange) {
                let finalName = nextOutfitName || `剧情穿搭 ${profile.outfits.length + 1}`;
                const usedNames = new Set(profile.outfits.map(o => o.name));
                if (usedNames.has(finalName)) {
                    let n = 2;
                    while (usedNames.has(`${finalName} ${n}`)) n++;
                    finalName = `${finalName} ${n}`;
                }
                const created = {
                    id: makeId('outfit'),
                    name: finalName,
                    description: nextOutfitDesc,
                };
                profile.outfits.push(created);
                profile.activeOutfitId = created.id;
                profile.outfit = nextOutfitDesc;
                outfitAdded = true;
                updatedFields.push('outfit');
            } else if (currentOutfit && (currentEmpty || options.forceUpdateOutfit !== false || isExplicitChange)) {
                const prevDesc = String(currentOutfit.description || '').trim();
                if (prevDesc !== nextOutfitDesc) {
                    currentOutfit.description = nextOutfitDesc;
                    updatedFields.push('outfit');
                }
                if (nextOutfitName && (!currentOutfit.name || /^(默认穿搭|日常穿搭|新穿搭)$/.test(currentOutfit.name))) {
                    currentOutfit.name = nextOutfitName;
                }
                profile.activeOutfitId = currentOutfit.id;
                profile.outfit = nextOutfitDesc;
            }
        }
    }

    if (updatedFields.length > 0) {
        profile.updatedAt = Date.now();
    }

    return {
        changed: updatedFields.length > 0,
        outfitAdded,
        outfitSwitched,
        updatedFields,
    };
}

/**
 * Parse a JSON object returned by the LLM when extracting character appearance/outfit.
 * Handles fenced markdown blocks gracefully.
 * @param {string} rawOutput
 * @returns {{ name?: string, appearance?: string, features?: string, outfitName?: string, outfit?: string, outfitChanged?: boolean, negativeHints?: string }}
 */
export function parseExtractedCharacterJson(rawOutput) {
    let text = String(rawOutput || '').trim();
    text = text
        .replace(/^```(?:json)?\s*\r?\n/i, '')
        .replace(/\r?\n```\s*$/, '')
        .trim();

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
        throw new Error('AI 未返回有效 JSON，请检查提示词 API 输出');
    }
    const parsed = JSON.parse(jsonMatch[0]);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('解析结果不是 JSON 对象');
    }
    return {
        name: typeof parsed.name === 'string' ? parsed.name.trim() : undefined,
        appearance: typeof parsed.appearance === 'string' ? parsed.appearance.trim() : undefined,
        features: typeof parsed.features === 'string' ? parsed.features.trim() : undefined,
        outfitName: typeof parsed.outfitName === 'string' ? parsed.outfitName.trim() : undefined,
        outfit: typeof parsed.outfit === 'string' ? parsed.outfit.trim() : undefined,
        outfitChanged: typeof parsed.outfitChanged === 'boolean' ? parsed.outfitChanged : undefined,
        negativeHints: typeof parsed.negativeHints === 'string' ? parsed.negativeHints.trim() : undefined,
    };
}
