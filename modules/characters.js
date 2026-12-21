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
 * Parse a JSON object returned by the LLM when extracting character appearance/outfit.
 * Handles fenced markdown blocks gracefully.
 * @param {string} rawOutput
 * @returns {{ name?: string, appearance?: string, features?: string, outfit?: string, negativeHints?: string }}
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
        outfit: typeof parsed.outfit === 'string' ? parsed.outfit.trim() : undefined,
        negativeHints: typeof parsed.negativeHints === 'string' ? parsed.negativeHints.trim() : undefined,
    };
}
