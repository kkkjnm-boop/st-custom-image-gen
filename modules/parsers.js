import { makeId } from './defaults.js';

/**
 * Clamp/round dimension to a positive multiple of 16.
 * @param {number|string} value
 * @param {number} fallback
 * @returns {number}
 */
export function alignTo16(value, fallback = 1024) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.max(16, Math.round(n / 16) * 16);
}

/**
 * Clamp/round dimension to a positive multiple of 64 (recommended for NovelAI).
 * @param {number|string} value
 * @param {number} fallback
 * @returns {number}
 */
export function alignTo64(value, fallback = 1024) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.max(64, Math.round(n / 64) * 64);
}

/**
 * Parse a "WxH" size string.
 * @param {string} sizeStr
 * @param {number} fallbackW
 * @param {number} fallbackH
 * @returns {{ width: number, height: number }}
 */
export function parseSize(sizeStr, fallbackW = 1024, fallbackH = 1024) {
    const match = String(sizeStr || '').trim().match(/^(\d+)\s*[xX×*]\s*(\d+)$/);
    if (!match) {
        return { width: alignTo16(fallbackW, 1024), height: alignTo16(fallbackH, 1024) };
    }
    return {
        width: alignTo16(match[1], fallbackW),
        height: alignTo16(match[2], fallbackH),
    };
}

/**
 * Check whether text looks like a JSON object/array.
 * @param {string} text
 * @returns {boolean}
 */
export function looksLikeJson(text) {
    const trimmed = String(text || '').trim();
    return (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
        (trimmed.startsWith('[') && trimmed.endsWith(']'));
}

/**
 * Compile a MOSS-Image editable Pixel Layout draft (abs / xyxy + width/height)
 * into the compact single-line model-facing JSON (abs_centralized / yxyx).
 * @param {object} draft
 * @returns {{ compiled: object, jsonString: string, width: number, height: number }}
 */
export function compileMossLayoutDraft(draft) {
    if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
        throw new Error('Layout 草稿必须是 JSON 对象');
    }

    const width = Number(draft.width);
    const height = Number(draft.height);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
        throw new Error('Layout 草稿必须包含正整数 width 和 height');
    }
    if (width % 16 !== 0 || height % 16 !== 0) {
        throw new Error(`MOSS-Image 要求 width (${width}) 和 height (${height}) 必须为 16 的正整数倍`);
    }
    if (draft.bbox_coord_space !== 'abs' || draft.bbox_format !== 'xyxy') {
        throw new Error('草稿必须使用 bbox_coord_space="abs" 与 bbox_format="xyxy"');
    }
    if (!draft.summary || typeof draft.summary.caption !== 'string' || !draft.summary.caption.trim()) {
        throw new Error('Layout 草稿缺少非空的 summary.caption');
    }
    if (!Array.isArray(draft.items) || draft.items.length === 0) {
        throw new Error('Layout 草稿必须包含非空的 items 数组');
    }

    const halfW = width / 2;
    const halfH = height / 2;
    const validLabels = new Set(['object', 'character', 'text']);

    const compiledItems = draft.items.map((item, idx) => {
        if (!item || typeof item !== 'object') {
            throw new Error(`items[${idx}] 不是有效对象`);
        }
        if (!validLabels.has(item.label)) {
            throw new Error(`items[${idx}].label 必须是 object / character / text`);
        }
        if (typeof item.caption !== 'string' || !item.caption.trim()) {
            throw new Error(`items[${idx}].caption 不能为空`);
        }
        if (item.label === 'text' && (typeof item.text !== 'string' || item.text.length === 0)) {
            throw new Error(`items[${idx}] 为 text 类型，必须提供 text 字段`);
        }
        if (!Array.isArray(item.bbox) || item.bbox.length !== 4) {
            throw new Error(`items[${idx}].bbox 必须是包含 4 个数字的数组`);
        }
        const [rawX1, rawY1, rawX2, rawY2] = item.bbox.map(Number);
        if (![rawX1, rawY1, rawX2, rawY2].every(Number.isFinite)) {
            throw new Error(`items[${idx}].bbox 包含无效数字`);
        }
        if (rawX1 >= rawX2 || rawY1 >= rawY2) {
            throw new Error(`items[${idx}].bbox 需满足 x_min < x_max 且 y_min < y_max`);
        }
        if (rawX1 < 0 || rawY1 < 0 || rawX2 > width || rawY2 > height) {
            throw new Error(`items[${idx}].bbox 超出画布范围 (0..${width}, 0..${height})`);
        }

        const xMin = Math.floor(rawX1) - halfW;
        const yMin = Math.floor(rawY1) - halfH;
        const xMax = Math.ceil(rawX2) - halfW;
        const yMax = Math.ceil(rawY2) - halfH;

        const out = {
            label: item.label,
            caption: item.caption,
        };
        if (item.text !== undefined) out.text = item.text;
        if (Array.isArray(item.tags)) out.tags = item.tags;
        if (Array.isArray(item.palette)) out.palette = item.palette;
        out.bbox = [yMin, xMin, yMax, xMax];
        return out;
    });

    const summary = {
        ...(Array.isArray(draft.summary.meta) ? { meta: draft.summary.meta } : {}),
        ...(typeof draft.summary.canvas === 'string' ? { canvas: draft.summary.canvas } : {}),
        caption: draft.summary.caption,
        ...(Array.isArray(draft.summary.palette) ? { palette: draft.summary.palette } : {}),
    };

    const compiled = {
        summary,
        items: compiledItems,
        bbox_coord_space: 'abs_centralized',
        bbox_format: 'yxyx',
    };

    return {
        compiled,
        jsonString: JSON.stringify(compiled),
        width,
        height,
    };
}

/**
 * Strip YAML frontmatter from Markdown files if present, returning body and metadata title.
 * @param {string} text
 * @returns {{ body: string, title: string, description: string }}
 */
export function stripFrontmatter(text) {
    const str = String(text || '');
    const match = str.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!match) {
        return { body: str.trim(), title: '', description: '' };
    }
    const fm = match[1];
    const body = match[2].trim();
    const nameMatch = fm.match(/^name:\s*(.+)$/m);
    const descMatch = fm.match(/^description:\s*(.+)$/m);
    return {
        body,
        title: nameMatch ? nameMatch[1].trim().replace(/^['"]|['"]$/g, '') : '',
        description: descMatch ? descMatch[1].trim().replace(/^['"]|['"]$/g, '') : '',
    };
}

/**
 * Split plain text or markdown into multiple snippet entries.
 * Supports:
 * - "---" horizontal rule blocks
 * - Markdown "## heading" sections
 * - Double newline paragraphs
 * - "single" (keep as one entry)
 * @param {string} rawText
 * @param {string} splitMode - 'auto' | 'hr' | 'blank' | 'heading' | 'single'
 * @param {string} defaultTitlePrefix
 * @returns {Array<{id: string, title: string, category: string, tags: string[], prompt: string, negativePrompt: string, source: string, createdAt: number}>}
 */
export function parseTextToSnippets(rawText, splitMode = 'auto', defaultTitlePrefix = '导入片段') {
    const { body } = stripFrontmatter(rawText);
    const cleaned = body.replace(/\r\n/g, '\n').trim();
    if (!cleaned) return [];

    let mode = splitMode;
    if (mode === 'auto') {
        if (/^---+\s*$/m.test(cleaned)) {
            mode = 'hr';
        } else if (/^#{1,3}\s+.+/m.test(cleaned) && (cleaned.match(/^#{1,3}\s+/gm) || []).length >= 2) {
            mode = 'heading';
        } else if (cleaned.includes('\n\n')) {
            mode = 'blank';
        } else {
            mode = 'single';
        }
    }

    const blocks = [];
    if (mode === 'single') {
        blocks.push({ title: defaultTitlePrefix, text: cleaned });
    } else if (mode === 'hr') {
        const parts = cleaned.split(/\n?---+\s*\n/).map(s => s.trim()).filter(Boolean);
        parts.forEach((text, i) => {
            const firstLine = text.split('\n')[0].replace(/^#+\s*/, '').trim();
            blocks.push({
                title: firstLine.length > 0 && firstLine.length <= 32 ? firstLine : `${defaultTitlePrefix} #${i + 1}`,
                text,
            });
        });
    } else if (mode === 'heading') {
        const sections = cleaned.split(/(?=^#{1,3}\s+)/m).map(s => s.trim()).filter(Boolean);
        sections.forEach((section, i) => {
            const lines = section.split('\n');
            const headingMatch = lines[0].match(/^#{1,3}\s+(.+)$/);
            if (headingMatch && lines.length > 1) {
                const bodyText = lines.slice(1).join('\n').trim();
                if (bodyText) {
                    blocks.push({ title: headingMatch[1].trim(), text: bodyText });
                }
            } else {
                blocks.push({ title: `${defaultTitlePrefix} #${i + 1}`, text: section });
            }
        });
    } else {
        const parts = cleaned.split(/\n{2,}/).map(s => s.trim()).filter(Boolean);
        parts.forEach((text, i) => {
            blocks.push({ title: `${defaultTitlePrefix} #${i + 1}`, text });
        });
    }

    const now = Date.now();
    return blocks
        .map((b, idx) => {
            const negMatch = b.text.match(/^(?:negative(?:\s*prompt)?|负面(?:提示词)?)\s*[:：]\s*(.+)$/im);
            let prompt = b.text;
            let negativePrompt = '';
            if (negMatch) {
                negativePrompt = negMatch[1].trim();
                prompt = b.text.replace(negMatch[0], '').trim();
            }
            prompt = prompt.replace(/^(?:positive(?:\s*prompt)?|prompt|正向(?:提示词)?)\s*[:：]\s*/i, '').trim();
            if (!prompt) return null;
            return {
                id: makeId('snip'),
                title: b.title || `${defaultTitlePrefix} #${idx + 1}`,
                category: '外部导入',
                tags: ['导入'],
                prompt,
                negativePrompt,
                source: 'import',
                createdAt: now + idx,
            };
        })
        .filter(Boolean);
}

/**
 * Normalize an imported preset object.
 * @param {object} obj
 * @param {number} idx
 * @returns {object|null}
 */
function normalizePreset(obj, idx = 0) {
    if (!obj || typeof obj !== 'object') return null;
    const name = String(obj.name || obj.title || `导入预设 #${idx + 1}`).trim();
    const systemPrompt = String(obj.systemPrompt ?? obj.system_prompt ?? '').trim();
    const prefix = String(obj.prefix ?? obj.positive_prefix ?? '');
    const suffix = String(obj.suffix ?? obj.positive_suffix ?? '');
    const negativePrompt = String(obj.negativePrompt ?? obj.negative_prompt ?? '');
    const category = String(obj.category || '外部导入').trim();
    const recommendedSize = String(obj.recommendedSize || obj.size || '1024x1024').trim();
    const rawMode = Boolean(obj.rawMode ?? obj.raw_mode ?? false);
    if (!name && !systemPrompt && !prefix) return null;
    return {
        id: makeId('preset'),
        name,
        category,
        prefix,
        suffix,
        negativePrompt,
        recommendedSize,
        rawMode,
        systemPrompt,
    };
}

/**
 * Inspect and parse arbitrary imported text/file content.
 * Returns a structured summary so the UI can preview before applying.
 * @param {string} rawText
 * @param {{ fileName?: string, splitMode?: string }} options
 * @returns {{
 *   detectedType: 'preset_pack' | 'moss_draft' | 'moss_layout' | 'snippet_json' | 'text',
 *   summary: string,
 *   title: string,
 *   presets: object[],
 *   snippets: object[],
 *   singlePrompt: string,
 *   recommendedSize: string | null,
 *   warnings: string[],
 *   rawCleaned: string,
 * }}
 */
export function parseExternalPromptInput(rawText, options = {}) {
    const fileName = String(options.fileName || '').trim();
    const baseName = fileName ? fileName.replace(/\.[^.]+$/, '') : '外部导入';
    const splitMode = options.splitMode || 'auto';
    const warnings = [];
    const trimmed = String(rawText || '').trim();

    if (!trimmed) {
        return {
            detectedType: 'text',
            summary: '内容为空',
            title: baseName,
            presets: [],
            snippets: [],
            singlePrompt: '',
            recommendedSize: null,
            warnings: ['输入内容为空'],
            rawCleaned: '',
        };
    }

    if (looksLikeJson(trimmed)) {
        try {
            const parsed = JSON.parse(trimmed);

            // 1. Exported preset pack or full backup
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                const presetArr = parsed.promptPresets || parsed.presets;
                const snippetArr = parsed.promptSnippets || parsed.snippets;
                if (Array.isArray(presetArr) || Array.isArray(snippetArr)) {
                    const presets = (Array.isArray(presetArr) ? presetArr : [])
                        .map((p, i) => normalizePreset(p, i))
                        .filter(Boolean);
                    const snippets = (Array.isArray(snippetArr) ? snippetArr : [])
                        .map((s, i) => normalizeSnippetObject(s, i, baseName))
                        .filter(Boolean);
                    return {
                        detectedType: 'preset_pack',
                        summary: `识别为预设/片段包：${presets.length} 个预设，${snippets.length} 条片段`,
                        title: baseName,
                        presets,
                        snippets,
                        singlePrompt: '',
                        recommendedSize: null,
                        warnings,
                        rawCleaned: trimmed,
                    };
                }

                // 2. MOSS-Image editable Layout draft (abs + xyxy)
                if (parsed.bbox_coord_space === 'abs' && parsed.bbox_format === 'xyxy' && Array.isArray(parsed.items)) {
                    try {
                        const result = compileMossLayoutDraft(parsed);
                        return {
                            detectedType: 'moss_draft',
                            summary: `识别为 MOSS-Image 可编辑 Layout 草稿（${result.width}×${result.height}），已自动编译为模型直读格式`,
                            title: baseName,
                            presets: [],
                            snippets: [{
                                id: makeId('snip'),
                                title: `${baseName} (${result.width}×${result.height})`,
                                category: '版式 Layout',
                                tags: ['MOSS', 'Layout'],
                                prompt: result.jsonString,
                                negativePrompt: '',
                                source: 'import',
                                createdAt: Date.now(),
                            }],
                            singlePrompt: result.jsonString,
                            recommendedSize: `${result.width}x${result.height}`,
                            warnings: ['使用此 Layout 时请务必将生图分辨率设为相同的 ' + `${result.width}×${result.height}`],
                            rawCleaned: result.jsonString,
                        };
                    } catch (err) {
                        warnings.push(`Layout 草稿编译失败：${err.message}`);
                    }
                }

                // 3. MOSS-Image compiled Layout JSON (abs_centralized + yxyx)
                if (parsed.bbox_coord_space === 'abs_centralized' && Array.isArray(parsed.items)) {
                    const compact = JSON.stringify(parsed);
                    return {
                        detectedType: 'moss_layout',
                        summary: '识别为 MOSS-Image 已编译 Layout JSON（单行直读格式）',
                        title: baseName,
                        presets: [],
                        snippets: [{
                            id: makeId('snip'),
                            title: baseName,
                            category: '版式 Layout',
                            tags: ['MOSS', 'Layout'],
                            prompt: compact,
                            negativePrompt: '',
                            source: 'import',
                            createdAt: Date.now(),
                        }],
                        singlePrompt: compact,
                        recommendedSize: null,
                        warnings,
                        rawCleaned: compact,
                    };
                }

                // 4. Single caption JSON {"caption": "..."}
                if (typeof parsed.caption === 'string' && parsed.caption.trim()) {
                    const cap = parsed.caption.trim();
                    return {
                        detectedType: 'text',
                        summary: `识别为 Caption JSON（${cap.length} 字符）`,
                        title: baseName,
                        presets: [],
                        snippets: parseTextToSnippets(cap, 'single', baseName),
                        singlePrompt: cap,
                        recommendedSize: null,
                        warnings,
                        rawCleaned: cap,
                    };
                }

                // 5. Single preset JSON
                if ('systemPrompt' in parsed || 'system_prompt' in parsed || 'negativePrompt' in parsed || 'prefix' in parsed) {
                    const singlePreset = normalizePreset(parsed, 0);
                    if (singlePreset) {
                        return {
                            detectedType: 'preset_pack',
                            summary: `识别为单个预设：${singlePreset.name}`,
                            title: singlePreset.name,
                            presets: [singlePreset],
                            snippets: [],
                            singlePrompt: singlePreset.systemPrompt || singlePreset.prefix,
                            recommendedSize: singlePreset.recommendedSize || null,
                            warnings,
                            rawCleaned: trimmed,
                        };
                    }
                }
            }

            // 6. Array of snippets or presets
            if (Array.isArray(parsed)) {
                const looksLikePresetList = parsed.some(
                    x => x && typeof x === 'object' && ('systemPrompt' in x || 'system_prompt' in x),
                );
                if (looksLikePresetList) {
                    const presets = parsed.map((p, i) => normalizePreset(p, i)).filter(Boolean);
                    return {
                        detectedType: 'preset_pack',
                        summary: `识别为预设数组：${presets.length} 个预设`,
                        title: baseName,
                        presets,
                        snippets: [],
                        singlePrompt: '',
                        recommendedSize: null,
                        warnings,
                        rawCleaned: trimmed,
                    };
                }

                const snippets = parsed
                    .map((item, i) => normalizeSnippetObject(item, i, baseName))
                    .filter(Boolean);
                return {
                    detectedType: 'snippet_json',
                    summary: `识别为提示词列表 JSON：${snippets.length} 条片段`,
                    title: baseName,
                    presets: [],
                    snippets,
                    singlePrompt: snippets[0]?.prompt || '',
                    recommendedSize: null,
                    warnings,
                    rawCleaned: trimmed,
                };
            }
        } catch (err) {
            warnings.push(`JSON 解析失败，已按纯文本处理：${err.message}`);
        }
    }

    const fm = stripFrontmatter(trimmed);
    const snippets = parseTextToSnippets(trimmed, splitMode, fm.title || baseName);
    return {
        detectedType: 'text',
        summary: `识别为文本/Markdown（共 ${trimmed.length} 字符，可拆分为 ${snippets.length} 条片段，或整体作为系统提示词）`,
        title: fm.title || baseName,
        presets: [],
        snippets,
        singlePrompt: fm.body || trimmed,
        recommendedSize: null,
        warnings,
        rawCleaned: fm.body || trimmed,
    };
}

function normalizeSnippetObject(item, idx, fallbackPrefix) {
    if (typeof item === 'string' && item.trim()) {
        return {
            id: makeId('snip'),
            title: `${fallbackPrefix} #${idx + 1}`,
            category: '外部导入',
            tags: ['导入'],
            prompt: item.trim(),
            negativePrompt: '',
            source: 'import',
            createdAt: Date.now() + idx,
        };
    }
    if (!item || typeof item !== 'object') return null;
    const prompt = String(item.prompt ?? item.text ?? item.caption ?? '').trim();
    if (!prompt) return null;
    return {
        id: makeId('snip'),
        title: String(item.title || item.name || `${fallbackPrefix} #${idx + 1}`).trim(),
        category: String(item.category || '外部导入').trim(),
        tags: Array.isArray(item.tags) ? item.tags.map(String) : ['导入'],
        prompt,
        negativePrompt: String(item.negativePrompt ?? item.negative_prompt ?? '').trim(),
        source: 'import',
        createdAt: Date.now() + idx,
    };
}

const NUMERIC_PLACEHOLDERS = new Set(['{{width}}', '{{height}}', '{{steps}}', '{{cfg}}', '{{seed}}', '{{n}}']);

/**
 * Recursively interpolate placeholders in a JSON-compatible object tree.
 * Safe for prompts containing quotes, newlines, or nested JSON strings.
 * @param {any} node
 * @param {Record<string, any>} vars
 * @returns {any}
 */
export function interpolateJsonTree(node, vars) {
    if (typeof node === 'string') {
        const trimmed = node.trim();
        if (NUMERIC_PLACEHOLDERS.has(trimmed)) {
            const key = trimmed.slice(2, -2);
            const val = Number(vars[key]);
            if (Number.isFinite(val)) return val;
        }
        return node.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, key) => {
            if (!Object.hasOwn(vars, key) || vars[key] === undefined || vars[key] === null) {
                return '';
            }
            return String(vars[key]);
        });
    }
    if (Array.isArray(node)) {
        return node.map(item => interpolateJsonTree(item, vars));
    }
    if (node && typeof node === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(node)) {
            out[k] = interpolateJsonTree(v, vars);
        }
        return out;
    }
    return node;
}

/**
 * Safely read a value from a nested object by dot/bracket path,
 * supporting "pathA || pathB" fallback expressions.
 * @param {any} data
 * @param {string} pathExpr
 * @returns {any}
 */
export function extractByPath(data, pathExpr) {
    const candidates = String(pathExpr || '')
        .split('||')
        .map(s => s.trim())
        .filter(Boolean);

    for (const candidate of candidates) {
        const value = resolveSinglePath(data, candidate);
        if (value !== undefined && value !== null && value !== '') {
            return value;
        }
    }
    return undefined;
}

function resolveSinglePath(root, path) {
    const tokens = [];
    const regex = /([^[.\]]+)|\[(\d+)\]/g;
    let match;
    while ((match = regex.exec(path)) !== null) {
        tokens.push(match[1] !== undefined ? match[1] : Number(match[2]));
    }
    let current = root;
    for (const token of tokens) {
        if (current === undefined || current === null) return undefined;
        current = current[token];
    }
    return current;
}

/**
 * Parse optional JSON object text safely.
 * @param {string} text
 * @param {string} label
 * @returns {object}
 */
export function parseOptionalJsonObject(text, label = 'JSON') {
    const trimmed = String(text || '').trim();
    if (!trimmed) return {};
    let parsed;
    try {
        parsed = JSON.parse(trimmed);
    } catch (err) {
        throw new Error(`${label} 格式错误：${err.message}`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(`${label} 必须是 JSON 对象（例如 {"key": "value"}）`);
    }
    return parsed;
}

/**
 * Escape a string for literal usage inside a RegExp.
 * @param {string} str
 * @returns {string}
 */
export function escapeRegExp(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build a global RegExp matching the user's unique marker token, optionally
 * accepting an inline focus note like [[CIG_IMAGE: 雨夜回头]].
 * @param {string} markerToken
 * @returns {RegExp}
 */
export function buildMarkerRegex(markerToken = '[[CIG_IMAGE]]') {
    const token = String(markerToken || '[[CIG_IMAGE]]').trim();
    if (!token) {
        throw new Error('独特生图标记不能为空');
    }

    // Match [[TOKEN]] / [[TOKEN: optional note]] / [[TOKEN：optional note]] / [[TOKEN optional note]]
    const doubleBracket = token.match(/^\[\[(.+?)\]\]$/);
    if (doubleBracket) {
        const inner = escapeRegExp(doubleBracket[1].trim());
        return new RegExp(`\\[\\[\\s*${inner}(?:\\s*(?:[:：|]|\\s+)\\s*([^\\]]*?))?\\s*\\]\\]`, 'g');
    }

    // Match <<TOKEN>> / <<TOKEN: optional note>>
    const angleBracket = token.match(/^<<(.+?)>>$/);
    if (angleBracket) {
        const inner = escapeRegExp(angleBracket[1].trim());
        return new RegExp(`<<\\s*${inner}(?:\\s*(?:[:：|]|\\s+)\\s*([^>]*?))?\\s*>>`, 'g');
    }

    // Match [TOKEN] / [TOKEN: optional note]
    const singleBracket = token.match(/^\[(.+?)\]$/);
    if (singleBracket) {
        const inner = escapeRegExp(singleBracket[1].trim());
        return new RegExp(`\\[\\s*${inner}(?:\\s*(?:[:：|]|\\s+)\\s*([^\\]]*?))?\\s*\\]`, 'g');
    }

    // Fallback: literal exact token (optionally with : note up to newline)
    return new RegExp(escapeRegExp(token), 'g');
}

/**
 * Render the main-AI injection template so BOTH `[[CIG_IMAGE]]` and `[[CIG_IMAGE: example]]`
 * strictly match the user's configured `markerToken`.
 * @param {string} rawTemplate
 * @param {string} markerToken
 * @returns {string}
 */
export function renderInjectTemplate(rawTemplate, markerToken = '[[CIG_IMAGE]]') {
    const tpl = String(rawTemplate || '').trim();
    const token = String(markerToken || '[[CIG_IMAGE]]').trim() || '[[CIG_IMAGE]]';
    if (!tpl) return '';

    const formatWithNote = note => {
        const cleanNote = String(note || '').trim();
        if (!cleanNote) return token;
        const db = token.match(/^\[\[(.+?)\]\]$/);
        if (db) return `[[${db[1].trim()}: ${cleanNote}]]`;
        const ab = token.match(/^<<(.+?)>>$/);
        if (ab) return `<<${ab[1].trim()}: ${cleanNote}>>`;
        const sb = token.match(/^\[(.+?)\]$/);
        if (sb) return `[${sb[1].trim()}: ${cleanNote}]`;
        return token;
    };

    return tpl
        .replace(/\[\[\s*CIG_IMAGE\s*[:：]\s*([^\]]+?)\s*\]\]/g, (_m, note) => formatWithNote(note))
        .replace(/\[\[\s*CIG_IMAGE\s*\]\]/g, token);
}

/**
 * Detect whether a character index in `text` sits inside an open XML/HTML wrapper tag
 * (e.g. `<ta_zh>...</ta_zh>`), where raw HTML `<img>` renders reliably in-place while
 * Markdown `![](...)` may be ignored by Markdown parsers.
 * @param {string} text
 * @param {number} index
 * @returns {boolean}
 */
export function isPositionInsideXmlTag(text, index) {
    const before = String(text || '').slice(0, Math.max(0, Number(index) || 0));
    const stack = [];
    const tagRe = /<(\/)?([a-zA-Z][\w:-]*)(?:\s[^<>]*?)?(\/)?>/g;
    let m;
    while ((m = tagRe.exec(before)) !== null) {
        const isClosing = Boolean(m[1]);
        const name = m[2].toLowerCase();
        const isSelfClosing = Boolean(m[3]) || ['br', 'hr', 'img', 'input', 'meta', 'link'].includes(name);
        if (isSelfClosing) continue;
        if (!isClosing) {
            stack.push(name);
        } else {
            const pos = stack.lastIndexOf(name);
            if (pos !== -1) stack.splice(pos);
        }
    }
    return stack.length > 0;
}

/**
 * Find all unique image markers inside a message text.
 * @param {string} text
 * @param {string} markerToken
 * @returns {Array<{ raw: string, note: string, start: number, end: number }>}
 */
export function findImageMarkers(text, markerToken = '[[CIG_IMAGE]]') {
    const source = String(text || '');
    if (!source) return [];
    const regex = buildMarkerRegex(markerToken);
    const results = [];
    let match;
    while ((match = regex.exec(source)) !== null) {
        results.push({
            raw: match[0],
            note: String(match[1] || '').trim(),
            start: match.index,
            end: match.index + match[0].length,
        });
        if (match[0].length === 0) regex.lastIndex++;
    }
    return results;
}

function cleanStoryFragment(frag, markerToken = '[[CIG_IMAGE]]') {
    let out = String(frag || '')
        .replace(/<(ta_plan|tw_plan|ta_hub|ta_record|ta_user_record|ta_choices|UpdateVariable|think|thinking|details)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
        .replace(/<(ta_plan|tw_plan|ta_hub|ta_record|ta_user_record|ta_choices|UpdateVariable|think|thinking)\b[^>]*>[\s\S]*$/gi, '')
        .replace(/^[\s\S]*?<\/(ta_plan|tw_plan|ta_hub|ta_record|ta_user_record|ta_choices|UpdateVariable|think|thinking)>/gi, '')
        .replace(/<div class="cig-inline-card[^"]*"[^>]*>[\s\S]*?<\/div>\s*<\/div>/gi, '')
        .replace(/!\[[^\]]*\]\([^)]+\)/g, '');
    try {
        out = out.replace(buildMarkerRegex(markerToken), '');
    } catch {
        // ignore invalid marker regex during cleanup
    }
    return out.replace(/<[^>]+>/g, '').trim();
}

/**
 * Extract the FULL cleaned story prose of the message with the marker insertion point clearly labeled,
 * so Tag生成AI always has full narrative context (characters, outfits, relationships, and scene continuity).
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {number} [beforeChars]
 * @param {number} [afterChars]
 * @param {string} [markerToken]
 * @returns {string}
 */
export function extractContextAroundMarker(
    text,
    start,
    end,
    beforeChars = 8000,
    afterChars = 8000,
    markerToken = '[[CIG_IMAGE]]',
) {
    const source = String(text || '');
    const maxBefore = Math.max(8000, Number(beforeChars) || 8000);
    const maxAfter = Math.max(8000, Number(afterChars) || 8000);
    const beforeRaw = source.slice(Math.max(0, start - maxBefore), start);
    const afterRaw = source.slice(end, Math.min(source.length, end + maxAfter));

    const before = cleanStoryFragment(beforeRaw, markerToken);
    const after = cleanStoryFragment(afterRaw, markerToken);

    if (before && after) {
        return `${before}\n【← 配图插入点】\n${after}`;
    }
    return before || after;
}

/**
 * Split raw message text into clean, numbered narrative paragraphs while tracking their exact
 * end offset in the raw message string so an inline image card can be inserted right after any chosen paragraph.
 * @param {string} rawText
 * @param {string} [markerToken]
 * @returns {{ paragraphs: Array<{ index: number, text: string, rawStart: number, rawEnd: number }>, numberedText: string }}
 */
export function extractNumberedParagraphs(rawText, markerToken = '[[CIG_IMAGE]]') {
    const src = String(rawText || '');
    const hiddenRanges = [];
    const hiddenRe = /<(ta_plan|tw_plan|ta_hub|ta_record|ta_user_record|ta_choices|UpdateVariable|think|thinking|details)\b[^>]*>[\s\S]*?<\/\1>/gi;
    let hm;
    while ((hm = hiddenRe.exec(src)) !== null) {
        hiddenRanges.push([hm.index, hm.index + hm[0].length]);
    }
    for (const card of findInlineCardRanges(src)) {
        hiddenRanges.push([card.start, card.end]);
    }
    const isInsideHidden = pos => hiddenRanges.some(([s, e]) => pos >= s && pos < e);

    // Split on line breaks while tracking exact character offsets in rawText
    const paragraphs = [];
    const lineRe = /[^\r\n]+/g;
    let lm;
    while ((lm = lineRe.exec(src)) !== null) {
        const rawStart = lm.index;
        const rawEnd = rawStart + lm[0].length;
        if (isInsideHidden(rawStart)) continue;
        const cleaned = cleanStoryFragment(lm[0], markerToken);
        if (!cleaned || cleaned.length < 4) continue;
        // Skip pure JSON/metadata lines
        if (/^\{[\s\S]*"version"\s*:/.test(cleaned)) continue;
        paragraphs.push({
            index: paragraphs.length + 1,
            text: cleaned,
            rawStart,
            rawEnd,
        });
    }

    const numberedText = paragraphs
        .map(p => `[P${p.index}] ${p.text}`)
        .join('\n\n')
        .slice(0, 16000);

    return { paragraphs, numberedText };
}

/**
 * Resolve the exact raw character offset where an inline card should be inserted after the paragraph
 * chosen by Tag生成AI (supports paragraph index, exact/fuzzy anchor snippet, and graceful fallback).
 * @param {string} rawText
 * @param {Array<{ index: number, text: string, rawStart: number, rawEnd: number }>} paragraphs
 * @param {{ paragraphIndex?: number, anchor?: string }} selection
 * @returns {{ insertPos: number, chosenParagraph: { index: number, text: string, rawStart: number, rawEnd: number } | null }}
 */
export function resolveAutoInsertOffset(rawText, paragraphs, { paragraphIndex = 0, anchor = '' } = {}) {
    const src = String(rawText || '');
    if (!Array.isArray(paragraphs) || paragraphs.length === 0) {
        return { insertPos: src.length, chosenParagraph: null };
    }

    // 1. Try matching anchor text against paragraphs (most accurate if LLM copied a sentence)
    const cleanAnchor = String(anchor || '').replace(/^\[P\d+\]\s*/i, '').trim();
    if (cleanAnchor.length >= 4) {
        const directMatch = paragraphs.find(p => p.text.includes(cleanAnchor));
        if (directMatch) {
            return { insertPos: directMatch.rawEnd, chosenParagraph: directMatch };
        }
        const shortAnchor = cleanAnchor.slice(-Math.min(cleanAnchor.length, 18));
        const tailMatch = paragraphs.find(p => p.text.includes(shortAnchor));
        if (tailMatch) {
            return { insertPos: tailMatch.rawEnd, chosenParagraph: tailMatch };
        }
    }

    // 2. Match by 1-based paragraphIndex
    const pIdx = Number(paragraphIndex);
    if (Number.isInteger(pIdx) && pIdx >= 1 && pIdx <= paragraphs.length) {
        const chosen = paragraphs[pIdx - 1];
        return { insertPos: chosen.rawEnd, chosenParagraph: chosen };
    }

    // 3. Graceful fallback: pick the middle-to-late narrative paragraph (around 65% of story)
    const fallback = paragraphs[Math.min(paragraphs.length - 1, Math.max(0, Math.floor(paragraphs.length * 0.65)))];
    return { insertPos: fallback.rawEnd, chosenParagraph: fallback };
}

/**
 * Find all balanced `<div class="cig-inline-card ...">...</div>` blocks inside raw message text.
 * @param {string} text
 * @returns {Array<{ start: number, end: number, raw: string }>}
 */
export function findInlineCardRanges(text) {
    const src = String(text || '');
    const results = [];
    const openRe = /<div\b[^>]*class=["'][^"']*\bcig-inline-card\b[^"']*["'][^>]*>/gi;
    const divRe = /<(\/)?div\b[^>]*>/gi;
    let m;
    while ((m = openRe.exec(src)) !== null) {
        const start = m.index;
        divRe.lastIndex = openRe.lastIndex;
        let depth = 1;
        let end = -1;
        let dm;
        while ((dm = divRe.exec(src)) !== null) {
            if (dm[1]) {
                depth--;
                if (depth === 0) {
                    end = divRe.lastIndex;
                    break;
                }
            } else {
                depth++;
            }
        }
        if (end > start) {
            results.push({ start, end, raw: src.slice(start, end) });
            openRe.lastIndex = end;
        }
    }
    return results;
}

/**
 * Replace a character range in text safely.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @param {string} replacement
 * @returns {string}
 */
export function replaceMarkerRange(text, start, end, replacement) {
    const source = String(text || '');
    return `${source.slice(0, start)}${replacement}${source.slice(end)}`;
}

/**
 * Normalize SillyTavern prompt injection depth (0..10), preserving 0 instead of falling back to 1.
 * @param {number|string} value
 * @param {number} [fallback=0]
 * @returns {number}
 */
export function normalizeInjectDepth(value, fallback = 0) {
    if (value === '' || value === null || value === undefined) return fallback;
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(10, Math.trunc(n)));
}

function chatMessageContainsNeedle(msg, needle) {
    if (!msg || !needle) return false;
    if (typeof msg.content === 'string') return msg.content.includes(needle);
    if (Array.isArray(msg.content)) {
        return msg.content.some(part => typeof part?.text === 'string' && part.text.includes(needle));
    }
    return false;
}

/**
 * Ensure the marker injection instruction exists inside a Chat Completion message array
 * (used as a guaranteed fallback in SillyTavern's CHAT_COMPLETION_PROMPT_READY event when
 * custom Prompt Manager presets or other extensions bypass/strip setExtensionPrompt).
 * Mutates `chat` in place only if not already present.
 * @param {Array<{role: string, content: string|Array, tool_calls?: Array}>} chat
 * @param {{ marker?: string, promptText: string, depth?: number, role?: string }} opts
 * @returns {{ injected: boolean, index: number, reason: string }}
 */
export function injectMarkerIntoChatMessages(chat, {
    marker = '[[CIG_IMAGE]]',
    promptText = '',
    depth = 0,
    role = 'system',
} = {}) {
    if (!Array.isArray(chat)) {
        return { injected: false, index: -1, reason: 'invalid_chat' };
    }
    const text = String(promptText || '').trim();
    if (!text) {
        return { injected: false, index: -1, reason: 'empty_prompt' };
    }

    const firstLine = text.split(/\r?\n/)[0].trim();
    const alreadyPresent = chat.some(msg =>
        chatMessageContainsNeedle(msg, text) ||
        (firstLine.length >= 6 && chatMessageContainsNeedle(msg, firstLine) && (!marker || chatMessageContainsNeedle(msg, marker))),
    );
    if (alreadyPresent) {
        return { injected: false, index: -1, reason: 'already_present' };
    }

    const safeDepth = normalizeInjectDepth(depth, 0);
    let idx = Math.max(0, chat.length - safeDepth);

    // Never insert after trailing tool results or assistant prefill, and never split assistant(tool_calls) + tool pairs
    while (idx > 0 && idx <= chat.length) {
        const prev = chat[idx - 1];
        const curr = chat[idx];
        const isAfterTrailingToolOrPrefill = idx === chat.length && (prev?.role === 'tool' || prev?.role === 'assistant');
        const splitsToolPair =
            (curr?.role === 'tool' && (prev?.role === 'assistant' || prev?.role === 'tool')) ||
            (prev?.role === 'assistant' && Array.isArray(prev?.tool_calls) && prev.tool_calls.length > 0);
        if (isAfterTrailingToolOrPrefill || splitsToolPair) {
            idx -= 1;
            continue;
        }
        break;
    }

    chat.splice(idx, 0, { role: role || 'system', content: text });
    return { injected: true, index: idx, reason: 'injected' };
}

