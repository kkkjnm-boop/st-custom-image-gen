import { API_TYPES, PROMPT_API_MODES } from './defaults.js';
import {
    alignTo16,
    extractByPath,
    interpolateJsonTree,
    looksLikeJson,
    parseOptionalJsonObject,
} from './parsers.js';
import { parseExtractedCharacterJson } from './characters.js';

/**
 * Get current SillyTavern context safely.
 * @returns {any}
 */
function getCtx() {
    return globalThis.SillyTavern?.getContext?.() || null;
}

/**
 * Combine preset prefix/suffix with user prompt.
 * Never wraps JSON Layout prompts with plain text prefixes/suffixes.
 * @param {string} userPrompt
 * @param {object|null} preset
 * @param {{ applyAffixes?: boolean }} options
 * @returns {string}
 */
export function buildFinalPrompt(userPrompt, preset = null, options = {}) {
    const clean = String(userPrompt || '').trim();
    if (!clean) return '';
    if (options.applyAffixes === false || !preset || preset.rawMode || looksLikeJson(clean)) {
        return clean;
    }
    const prefix = String(preset.prefix || '');
    const suffix = String(preset.suffix || '');
    return `${prefix}${clean}${suffix}`.trim();
}

/**
 * Resolve OpenAI-compatible image generation URL from a base URL or full endpoint URL.
 * @param {string} rawUrl
 * @param {string} type
 * @returns {string}
 */
export function resolveEndpointUrl(rawUrl, type) {
    const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!trimmed) {
        throw new Error('请先在 API 配置中填写请求地址（Base URL / Endpoint）');
    }
    if (type === API_TYPES.OPENAI) {
        if (/\/images\/generations$/i.test(trimmed)) return trimmed;
        if (/\/v1$/i.test(trimmed)) return `${trimmed}/images/generations`;
        return `${trimmed}/v1/images/generations`;
    }
    if (type === API_TYPES.SD_WEBUI) {
        if (/\/sdapi\/v1\/txt2img$/i.test(trimmed)) return trimmed;
        return `${trimmed}/sdapi/v1/txt2img`;
    }
    return trimmed;
}

/**
 * Build request URL, headers, and body for an image generation call.
 * Exported separately so it can be unit-tested cleanly.
 * @param {object} params
 * @returns {{ url: string, method: string, headers: Record<string, string>, body: object }}
 */
export function buildImageRequest({
    profile,
    prompt,
    negativePrompt = '',
    width,
    height,
    steps,
    cfg,
    sampler,
    seed,
    n,
    extraParamsJson,
}) {
    const type = profile.type || API_TYPES.OPENAI;
    const url = resolveEndpointUrl(profile.baseUrl, type);
    const finalW = alignTo16(width ?? profile.width, 1024);
    const finalH = alignTo16(height ?? profile.height, 1024);
    const size = `${finalW}x${finalH}`;
    const finalSteps = Number.isFinite(Number(steps ?? profile.steps)) ? Number(steps ?? profile.steps) : undefined;
    const finalCfg = Number.isFinite(Number(cfg ?? profile.cfg)) ? Number(cfg ?? profile.cfg) : undefined;
    const finalSeed = Number.isFinite(Number(seed ?? profile.seed)) ? Number(seed ?? profile.seed) : -1;
    const finalN = Math.max(1, Math.min(8, Number(n ?? profile.n) || 1));
    const finalSampler = String(sampler ?? profile.sampler ?? '').trim();
    const extraParams = parseOptionalJsonObject(extraParamsJson ?? profile.extraParamsJson ?? '{}', '额外参数 JSON');
    const customHeaders = parseOptionalJsonObject(profile.headersJson || '{}', '自定义 Headers JSON');

    /** @type {Record<string, string>} */
    const headers = {
        'Content-Type': 'application/json',
        ...Object.fromEntries(Object.entries(customHeaders).map(([k, v]) => [k, String(v)])),
    };

    const apiKey = String(profile.apiKey || '').trim();
    if (apiKey && !Object.keys(headers).some(k => k.toLowerCase() === 'authorization')) {
        headers.Authorization = `Bearer ${apiKey}`;
    }

    let body;
    let method = (profile.method || 'POST').toUpperCase();

    if (type === API_TYPES.OPENAI) {
        body = {
            ...(profile.model ? { model: profile.model } : {}),
            prompt,
            size,
            n: finalN,
            ...(profile.responseFormat ? { response_format: profile.responseFormat } : {}),
            ...(negativePrompt ? { negative_prompt: negativePrompt } : {}),
            ...extraParams,
        };
        method = 'POST';
    } else if (type === API_TYPES.SD_WEBUI) {
        body = {
            prompt,
            negative_prompt: negativePrompt,
            width: finalW,
            height: finalH,
            ...(finalSteps !== undefined ? { steps: finalSteps } : {}),
            ...(finalCfg !== undefined ? { cfg_scale: finalCfg } : {}),
            ...(finalSampler ? { sampler_name: finalSampler } : {}),
            seed: finalSeed,
            batch_size: finalN,
            ...extraParams,
        };
        method = 'POST';
    } else {
        const templateObj = parseOptionalJsonObject(profile.bodyTemplate || '{}', '自定义请求体模板 JSON');
        const vars = {
            model: profile.model || '',
            prompt,
            negative_prompt: negativePrompt,
            width: finalW,
            height: finalH,
            size,
            steps: finalSteps ?? 28,
            cfg: finalCfg ?? 3.0,
            sampler: finalSampler,
            seed: finalSeed,
            n: finalN,
        };
        body = {
            ...interpolateJsonTree(templateObj, vars),
            ...extraParams,
        };
    }

    return { url, method, headers, body };
}

/**
 * Normalize an extracted image string (base64, data URI, or URL) into a usable representation.
 * @param {any} rawValue
 * @param {string} type
 * @returns {{ kind: 'url' | 'data_url' | 'base64', value: string, mime: string }}
 */
export function normalizeImageOutput(rawValue, type = API_TYPES.OPENAI) {
    if (!rawValue || typeof rawValue !== 'string') {
        throw new Error('响应中未找到有效图片数据（请检查响应路径配置）');
    }
    const str = rawValue.trim();
    if (/^https?:\/\//i.test(str)) {
        return { kind: 'url', value: str, mime: 'image/png' };
    }
    const dataMatch = str.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
    if (dataMatch) {
        return { kind: 'data_url', value: str, mime: dataMatch[1] };
    }
    if (str.startsWith('/') && !str.startsWith('/9j/') && !/\s/.test(str) && /^\/[^/]+\/.+/.test(str)) {
        return { kind: 'url', value: str, mime: 'image/png' };
    }
    const mime = type === API_TYPES.SD_WEBUI ? 'image/png' : detectImageMimeFromBase64(str);
    return { kind: 'base64', value: str, mime };
}

function detectImageMimeFromBase64(b64) {
    const head = b64.slice(0, 16);
    if (head.startsWith('/9j/')) return 'image/jpeg';
    if (head.startsWith('UklGR')) return 'image/webp';
    if (head.startsWith('R0lGOD')) return 'image/gif';
    return 'image/png';
}

/**
 * Call the configured image generation API and return normalized image items.
 * @param {object} params
 * @returns {Promise<{ images: Array<{ kind: string, value: string, mime: string, displayUrl: string }>, rawResponse: any, request: object }>}
 */
export async function generateImage(params) {
    const { profile, signal } = params;
    const req = buildImageRequest(params);
    const timeoutMs = Math.max(10, Number(profile.timeoutSec) || 120) * 1000;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('请求超时')), timeoutMs);
    const onExternalAbort = () => controller.abort(signal.reason);
    if (signal) {
        if (signal.aborted) {
            clearTimeout(timer);
            throw new Error('请求已取消');
        }
        signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
        let fetchUrl = req.url;
        const headers = { ...req.headers };

        if (profile.useCorsProxy) {
            const ctx = getCtx();
            const stHeaders = ctx?.getRequestHeaders?.() || {};
            Object.assign(headers, stHeaders);
            fetchUrl = `/proxy/${req.url}`;
        }

        const response = await fetch(fetchUrl, {
            method: req.method,
            headers,
            body: req.method === 'GET' ? undefined : JSON.stringify(req.body),
            signal: controller.signal,
        });

        const contentType = response.headers.get('content-type') || '';
        let data;
        if (contentType.includes('application/json')) {
            data = await response.json();
        } else {
            const text = await response.text();
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${text.slice(0, 400)}`);
            }
            try {
                data = JSON.parse(text);
            } catch {
                throw new Error(`API 返回了非 JSON 响应：${text.slice(0, 300)}`);
            }
        }

        if (!response.ok) {
            const msg = data?.error?.message || data?.message || data?.detail || JSON.stringify(data).slice(0, 400);
            throw new Error(`HTTP ${response.status}: ${msg}`);
        }

        const images = extractImagesFromResponse(data, profile);
        return { images, rawResponse: data, request: req };
    } finally {
        clearTimeout(timer);
        if (signal) {
            signal.removeEventListener('abort', onExternalAbort);
        }
    }
}

function extractImagesFromResponse(data, profile) {
    const type = profile.type || API_TYPES.OPENAI;
    const rawList = [];

    if (type === API_TYPES.OPENAI && Array.isArray(data?.data) && data.data.length > 0) {
        for (const item of data.data) {
            if (item?.b64_json) rawList.push(item.b64_json);
            else if (item?.url) rawList.push(item.url);
            else if (item?.image) rawList.push(item.image);
        }
    } else if (type === API_TYPES.SD_WEBUI && Array.isArray(data?.images) && data.images.length > 0) {
        for (const img of data.images) {
            rawList.push(img);
        }
    }

    if (rawList.length === 0) {
        const pathExpr = profile.responsePath || (type === API_TYPES.SD_WEBUI ? 'images[0]' : 'data[0].b64_json || data[0].url');
        const extracted = extractByPath(data, pathExpr);
        if (Array.isArray(extracted)) {
            rawList.push(...extracted);
        } else if (extracted !== undefined) {
            rawList.push(extracted);
        }
    }

    if (rawList.length === 0) {
        throw new Error(`未能从响应中提取图片，请检查“响应提取路径”。返回字段：${Object.keys(data || {}).join(', ')}`);
    }

    return rawList.map(raw => {
        const normalized = normalizeImageOutput(raw, type);
        const displayUrl = normalized.kind === 'base64'
            ? `data:${normalized.mime};base64,${normalized.value}`
            : normalized.value;
        return { ...normalized, displayUrl };
    });
}

/**
 * Persist a generated image to SillyTavern's user files folder via /api/files/upload.
 * Falls back cleanly to data URL or original remote URL if server upload fails.
 * @param {{ kind: string, value: string, mime: string, displayUrl: string }} imageItem
 * @param {boolean} shouldSave
 * @returns {Promise<string>}
 */
export async function persistImageToServer(imageItem, shouldSave = true) {
    if (!shouldSave) {
        return imageItem.displayUrl;
    }

    const ctx = getCtx();
    if (!ctx?.getRequestHeaders) {
        return imageItem.displayUrl;
    }

    let rawBase64 = '';
    let mime = imageItem.mime || 'image/png';

    if (imageItem.kind === 'base64') {
        rawBase64 = imageItem.value;
    } else if (imageItem.kind === 'data_url') {
        const match = imageItem.value.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
        if (match) {
            mime = match[1];
            rawBase64 = match[2];
        }
    } else {
        // Remote URL: keep remote URL directly to avoid cross-origin failures
        return imageItem.value;
    }

    if (!rawBase64) return imageItem.displayUrl;

    const ext = mime.includes('jpeg') ? 'jpg' : mime.includes('webp') ? 'webp' : mime.includes('gif') ? 'gif' : 'png';
    const fileName = `custom-imgen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;

    try {
        const res = await fetch('/api/files/upload', {
            method: 'POST',
            headers: {
                ...ctx.getRequestHeaders(),
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                name: fileName,
                data: rawBase64,
            }),
        });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }
        const json = await res.json();
        if (json?.path) {
            return json.path;
        }
    } catch (err) {
        console.warn('[CustomImageGen] 上传图片到酒馆服务器失败，将回退为 Data URL：', err);
    }

    return imageItem.displayUrl;
}

/**
 * Resolve OpenAI-compatible Chat Completions URL from a base URL or full endpoint URL.
 * @param {string} rawUrl
 * @returns {string}
 */
export function resolveChatCompletionsUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!trimmed) {
        throw new Error('请先在「设置 → 识图词 API」中填写 Chat Completions API 地址');
    }
    if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
    if (/\/v1$/i.test(trimmed)) return `${trimmed}/chat/completions`;
    return `${trimmed}/v1/chat/completions`;
}

/**
 * Build chat completion HTTP request object (exported for unit testing).
 * @param {object} params
 * @returns {{ url: string, headers: Record<string, string>, body: object }}
 */
export function buildPromptLLMRequest({ promptApi, systemPrompt, userPrompt }) {
    const url = resolveChatCompletionsUrl(promptApi?.baseUrl);
    const customHeaders = parseOptionalJsonObject(promptApi?.headersJson || '{}', '提示词 API Headers JSON');
    /** @type {Record<string, string>} */
    const headers = {
        'Content-Type': 'application/json',
        ...Object.fromEntries(Object.entries(customHeaders).map(([k, v]) => [k, String(v)])),
    };
    const apiKey = String(promptApi?.apiKey || '').trim();
    if (apiKey && !Object.keys(headers).some(k => k.toLowerCase() === 'authorization')) {
        headers.Authorization = `Bearer ${apiKey}`;
    }

    const messages = [];
    if (systemPrompt && systemPrompt.trim()) {
        messages.push({ role: 'system', content: systemPrompt.trim() });
    }
    messages.push({ role: 'user', content: String(userPrompt || '').trim() });

    const body = {
        model: String(promptApi?.model || 'gpt-4o-mini').trim(),
        messages,
        temperature: Number.isFinite(Number(promptApi?.temperature)) ? Number(promptApi.temperature) : 0.4,
        max_tokens: Math.max(64, Number(promptApi?.maxTokens) || 1024),
        stream: false,
    };

    return { url, headers, body };
}

/**
 * Call either the plugin's standalone OpenAI-compatible prompt API or SillyTavern's active LLM.
 * @param {object} params
 * @param {object} params.promptApi
 * @param {string} params.systemPrompt
 * @param {string} params.userPrompt
 * @param {AbortSignal} [params.signal]
 * @returns {Promise<string>}
 */
export async function callPromptLLM({ promptApi, systemPrompt, userPrompt, signal }) {
    const mode = promptApi?.mode || PROMPT_API_MODES.STANDALONE;

    if (mode === PROMPT_API_MODES.STANDALONE) {
        const req = buildPromptLLMRequest({ promptApi, systemPrompt, userPrompt });
        const timeoutMs = Math.max(10, Number(promptApi?.timeoutSec) || 60) * 1000;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new Error('提示词 API 请求超时')), timeoutMs);
        const onExternalAbort = () => controller.abort(signal.reason);
        if (signal) {
            if (signal.aborted) {
                clearTimeout(timer);
                throw new Error('请求已取消');
            }
            signal.addEventListener('abort', onExternalAbort, { once: true });
        }

        try {
            let fetchUrl = req.url;
            const headers = { ...req.headers };
            if (promptApi?.useCorsProxy) {
                const ctx = getCtx();
                Object.assign(headers, ctx?.getRequestHeaders?.() || {});
                fetchUrl = `/proxy/${req.url}`;
            }

            const res = await fetch(fetchUrl, {
                method: 'POST',
                headers,
                body: JSON.stringify(req.body),
                signal: controller.signal,
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                const msg = data?.error?.message || data?.message || data?.detail || `HTTP ${res.status}`;
                throw new Error(`提示词 API 调用失败：${msg}`);
            }
            const content = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? '';
            const cleaned = cleanLLMOutput(content);
            if (!cleaned) {
                throw new Error('提示词 API 未返回有效文本内容');
            }
            return cleaned;
        } finally {
            clearTimeout(timer);
            if (signal) signal.removeEventListener('abort', onExternalAbort);
        }
    }

    // Fallback: reuse SillyTavern's active chat completion connection
    const ctx = getCtx();
    if (!ctx) throw new Error('无法获取 SillyTavern 上下文');

    let output = '';
    if (typeof ctx.generateRaw === 'function') {
        output = await ctx.generateRaw({
            systemPrompt: systemPrompt?.trim() || undefined,
            prompt: userPrompt,
        });
    } else if (typeof ctx.generateQuietPrompt === 'function') {
        output = await ctx.generateQuietPrompt({
            quietPrompt: systemPrompt?.trim() ? `${systemPrompt.trim()}\n\n${userPrompt}` : userPrompt,
        });
    } else {
        throw new Error('当前 SillyTavern 版本不支持 generateRaw / generateQuietPrompt');
    }

    const cleaned = cleanLLMOutput(output);
    if (!cleaned) {
        throw new Error('酒馆 LLM 未返回有效的提示词内容');
    }
    return cleaned;
}

function cleanLLMOutput(output) {
    return String(output || '')
        .trim()
        .replace(/^```(?:json|text|markdown)?\s*\r?\n/i, '')
        .replace(/\r?\n```\s*$/, '')
        .trim();
}

/**
 * Use the configured prompt API (standalone or ST) to analyze story prose + character profiles
 * and produce a ready-to-use image generation prompt.
 * @param {object} params
 * @returns {Promise<string>}
 */
export async function enhancePromptWithLLM({
    promptApi,
    sourceText,
    markerNote = '',
    characterContextText = '',
    systemPrompt,
    useChatContext = true,
    contextMessages = 4,
    messageIndex = null,
    signal,
}) {
    const ctx = getCtx();
    const parts = [];

    if (characterContextText && characterContextText.trim()) {
        parts.push(characterContextText.trim());
    }

    if (useChatContext && ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0 && contextMessages > 0) {
        const endIdx = messageIndex !== null && messageIndex >= 0
            ? Math.min(ctx.chat.length, messageIndex)
            : ctx.chat.length;
        const startIdx = Math.max(0, endIdx - contextMessages);
        const recent = ctx.chat
            .slice(startIdx, endIdx)
            .filter(m => m && m.mes)
            .map(m => `${m.name || (m.is_user ? ctx.name1 : ctx.name2) || 'Speaker'}: ${String(m.mes).replace(/!\[[^\]]*\]\([^)]+\)/g, '').replace(/<[^>]+>/g, '').trim()}`)
            .filter(Boolean)
            .join('\n\n');
        if (recent) {
            parts.push(`【前文参考（仅作场景与穿着连续性参考，勿把无关旧场景画进来）】\n${recent.slice(-2400)}`);
        }
    }

    if (sourceText && sourceText.trim()) {
        parts.push(`【当前正文与配图位置】\n${sourceText.trim()}`);
    }

    if (markerNote && markerNote.trim()) {
        parts.push(`【主 AI 给出的画面焦点提示】\n${markerNote.trim()}`);
    }

    const userPrompt = parts.join('\n\n') || '请根据当前场景生成一段适合配图的画面提示词。';
    const sys = [
        String(systemPrompt || '').trim(),
        '补充任务：请识别【当前正文与配图位置】中与插入点最相关的一帧静态画面，并严格融合【角色外貌与服装档案】中的外貌、外观特征和当前穿搭（除非正文中明确描写换装或变化）。只输出最终可直接送入生图 API 的提示词本身。',
    ].filter(Boolean).join('\n\n');

    return await callPromptLLM({
        promptApi: promptApi || { mode: PROMPT_API_MODES.SILLYTAVERN },
        systemPrompt: sys,
        userPrompt,
        signal,
    });
}

/**
 * Use the configured prompt API to extract/update a character's appearance,
 * distinguishing visual features, and current outfit from prose or card text.
 * @param {object} params
 * @returns {Promise<{ name?: string, appearance?: string, features?: string, outfit?: string, negativeHints?: string }>}
 */
export async function extractCharacterProfileWithLLM({
    promptApi,
    sourceText,
    targetName = '',
    existingProfile = null,
}) {
    const sys = [
        '你是一名视觉角色档案整理助手。请从给出的文本中提取指定角色的视觉外貌、外观特征与当前服装信息，并严格返回单个 JSON 对象：',
        '{"name":"角色名","appearance":"相对固定的基础外貌（年龄段/性别/身高体型/脸型/肤色等）","features":"外观细节（发型发色/瞳色/痣疤/耳饰/常驻饰品/气质等）","outfit":"当前穿着的衣服与鞋包配饰","negativeHints":"避免画错的负面特征（可选，留空也可）"}',
        '规则：',
        '- 若提供了现有档案，保留其中仍有效且正文未推翻的固定外貌/外观特征；如果正文明确写了换装，则用最新衣服更新 outfit。',
        '- 用简洁、具体、适合生图提示词引用的中文描写。',
        '- 只输出合法 JSON 对象，不要附加任何解释或 Markdown 代码块。',
    ].join('\n');

    const parts = [];
    if (targetName) parts.push(`【目标角色】${targetName}`);
    if (existingProfile) {
        parts.push(`【现有档案】\n${JSON.stringify({
            name: existingProfile.name,
            appearance: existingProfile.appearance,
            features: existingProfile.features,
            outfit: existingProfile.outfit,
            negativeHints: existingProfile.negativeHints,
        }, null, 2)}`);
    }
    parts.push(`【待分析文本】\n${String(sourceText || '').trim().slice(0, 5000)}`);

    const raw = await callPromptLLM({
        promptApi: promptApi || { mode: PROMPT_API_MODES.SILLYTAVERN },
        systemPrompt: sys,
        userPrompt: parts.join('\n\n'),
    });

    return parseExtractedCharacterJson(raw);
}
