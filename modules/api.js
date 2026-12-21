import {
    API_TYPES,
    LATENT_MAX_PROMPT_CHARS,
    LATENT_NOVELAI_ENDPOINT,
    LATENT_RESOLUTIONS,
    PROMPT_API_MODES,
} from './defaults.js';
import {
    alignTo64,
    extractByPath,
    looksLikeJson,
    parseOptionalJsonObject,
} from './parsers.js';
import { parseExtractedCharacterJson } from './characters.js';
import { detectImageMimeFromBytes, extractZipImages, isZipBuffer, uint8ArrayToBase64 } from './zip.js';

/**
 * Get current SillyTavern context safely.
 * @returns {any}
 */
function getCtx() {
    return globalThis.SillyTavern?.getContext?.() || null;
}

/**
 * Prepend an enabled Artist String to the very front of an image prompt,
 * avoiding duplication and preserving JSON Layout prompts untouched.
 * @param {string} prompt
 * @param {string} artistString
 * @param {boolean} [enabled]
 * @returns {string}
 */
export function applyArtistString(prompt, artistString = '', enabled = true) {
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) return '';
    if (!enabled || looksLikeJson(cleanPrompt)) return cleanPrompt;
    const cleanArtist = String(artistString || '').trim().replace(/[,\s]+$/, '');
    if (!cleanArtist) return cleanPrompt;

    const lowerPrompt = cleanPrompt.toLowerCase();
    const lowerArtist = cleanArtist.toLowerCase();
    if (lowerPrompt.startsWith(lowerArtist)) {
        return cleanPrompt;
    }

    const strippedPrompt = cleanPrompt.replace(/^[,\s]+/, '');
    const combined = `${cleanArtist}, ${strippedPrompt}`;
    if (combined.length <= LATENT_MAX_PROMPT_CHARS) {
        return combined;
    }
    const remaining = LATENT_MAX_PROMPT_CHARS - cleanArtist.length - 2;
    if (remaining <= 40) {
        return combined.slice(0, LATENT_MAX_PROMPT_CHARS).trimEnd();
    }
    return `${cleanArtist}, ${truncatePromptCleanly(strippedPrompt, remaining)}`;
}

/**
 * Combine optional Artist String (at the very front) + preset prefix/suffix with user prompt.
 * Never wraps JSON Layout prompts with plain text prefixes/suffixes.
 * @param {string} userPrompt
 * @param {object|null} preset
 * @param {{ applyAffixes?: boolean, artistString?: string, artistStringEnabled?: boolean }} options
 * @returns {string}
 */
export function buildFinalPrompt(userPrompt, preset = null, options = {}) {
    const clean = String(userPrompt || '').trim();
    if (!clean) return '';
    if (looksLikeJson(clean)) {
        return clean;
    }
    let out = clean;
    if (options.applyAffixes !== false && preset && !preset.rawMode) {
        const prefix = String(preset.prefix || '');
        const suffix = String(preset.suffix || '');
        out = `${prefix}${clean}${suffix}`.trim();
    }
    if (options.artistStringEnabled && options.artistString) {
        out = applyArtistString(out, options.artistString, true);
    }
    return out;
}

/**
 * Resolve OpenAI-compatible image generation URL from a base URL or full endpoint URL.
 * @param {string} rawUrl
 * @param {string} type
 * @returns {string}
 */
/**
 * Normalize dimensions to Latent.moe's three supported native aspect ratios:
 * - square: 1024x1024
 * - portrait: 928x1536
 * - landscape: 1536x928
 * @param {number|string} width
 * @param {number|string} height
 * @returns {{ width: number, height: number, preset: 'square'|'portrait'|'landscape' }}
 */
export function normalizeLatentDimensions(width, height) {
    const w = Math.max(64, Number(width) || LATENT_RESOLUTIONS.portrait.width);
    const h = Math.max(64, Number(height) || LATENT_RESOLUTIONS.portrait.height);
    const ratio = w / h;
    if (ratio > 1.15) {
        return { width: LATENT_RESOLUTIONS.landscape.width, height: LATENT_RESOLUTIONS.landscape.height, preset: 'landscape' };
    }
    if (ratio < 0.87) {
        return { width: LATENT_RESOLUTIONS.portrait.width, height: LATENT_RESOLUTIONS.portrait.height, preset: 'portrait' };
    }
    return { width: LATENT_RESOLUTIONS.square.width, height: LATENT_RESOLUTIONS.square.height, preset: 'square' };
}

/**
 * Clamp prompt length to Latent.moe's 2000-character limit.
 * @param {string} prompt
 * @returns {{ prompt: string, truncated: boolean }}
 */
export function clampLatentPrompt(prompt) {
    const clean = String(prompt || '').trim();
    if (clean.length <= LATENT_MAX_PROMPT_CHARS) {
        return { prompt: clean, truncated: false };
    }
    return { prompt: clean.slice(0, LATENT_MAX_PROMPT_CHARS).trimEnd(), truncated: true };
}

/**
 * Resolve Latent.moe NovelAI-compatible endpoint URL.
 * Currently only https://latent.moe/api/novelai is supported.
 * @param {string} rawUrl
 * @param {string} _type
 * @returns {string}
 */
export function resolveEndpointUrl(rawUrl, _type = API_TYPES.NOVELAI) {
    const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!trimmed) {
        return LATENT_NOVELAI_ENDPOINT;
    }
    if (/^https?:\/\/latent\.moe(?:\/api\/novelai(?:\/ai\/generate-image)?)?$/i.test(trimmed)) {
        return LATENT_NOVELAI_ENDPOINT;
    }
    if (/\/ai\/generate-image$/i.test(trimmed)) {
        return trimmed;
    }
    return `${trimmed}/ai/generate-image`;
}

/**
 * Determine NovelAI model family and params_version.
 * @param {string} model
 * @returns {{ isV3: boolean, isV5: boolean, paramsVersion: number }}
 */
export function detectNovelAIModelInfo(model) {
    const m = String(model || '').trim().toLowerCase();
    const isV5 = m.startsWith('nai-diffusion-5');
    const isV3 = /^nai-diffusion-(?:furry-)?3/.test(m) || m === 'nai-diffusion' || m === 'safe-diffusion';
    const paramsVersion = isV5 ? 4 : (isV3 ? 1 : 3);
    return { isV3, isV5, paramsVersion };
}

/**
 * Check if a URL targets Latent.moe's NovelAI compatibility layer.
 * @param {string} url
 * @returns {boolean}
 */
export function isLatentNovelAIUrl(url) {
    return /^https?:\/\/latent\.moe\/api\/novelai(?:\/|$)/i.test(String(url || '').trim());
}

/**
 * Format user-friendly error messages for Latent.moe / NovelAI HTTP status codes.
 * @param {number} status
 * @param {string} detail
 * @returns {string}
 */
function formatNovelAIError(status, detail = '') {
    const suffix = detail ? `（${detail.slice(0, 260)}）` : '';
    if (status === 400) {
        return `Latent.moe HTTP 400：请求体无效或提示词为空${suffix}`;
    }
    if (status === 401) {
        return `Latent.moe HTTP 401：API Key 无效、缺失或已吊销，请检查 lat_sk_... 密钥${suffix}`;
    }
    if (status === 402) {
        return `Latent.moe HTTP 402：本周生成配额已用完，请等待配额重置${suffix}`;
    }
    if (status === 403) {
        return `Latent.moe HTTP 403：无权访问该接口或请求被拒绝${suffix}`;
    }
    if (status === 429) {
        return `Latent.moe HTTP 429：已有生图任务正在运行或队列已满（单账号仅支持并发 1 个任务，请稍后手动重试）${suffix}`;
    }
    if (status === 504) {
        return `Latent.moe HTTP 504：等待超时。该任务仍可能在后台完成并保存在你的 Latent 图库中，请勿立即重试以免重复消耗配额${suffix}`;
    }
    if (status === 500) {
        return `Latent.moe HTTP 500：服务端内部错误，请稍后重试${suffix}`;
    }
    return `Latent.moe HTTP ${status}${suffix || ': 请求失败'}`;
}

/**
 * Build request URL, headers, and body for Latent.moe NovelAI-compatible image generation.
 * @param {object} params
 * @returns {{ url: string, method: string, headers: Record<string, string>, body: object, meta: { width: number, height: number, steps: number, promptTruncated: boolean } }}
 */
export function buildImageRequest({
    profile = {},
    prompt,
    negativePrompt = '',
    width,
    height,
    steps,
    cfg,
    sampler,
    seed,
    extraParamsJson,
}) {
    const url = resolveEndpointUrl(profile.baseUrl || LATENT_NOVELAI_ENDPOINT, API_TYPES.NOVELAI);
    const latentMode = isLatentNovelAIUrl(url);
    const dim = latentMode
        ? normalizeLatentDimensions(width ?? profile.width, height ?? profile.height)
        : {
            width: alignTo64(width ?? profile.width, LATENT_RESOLUTIONS.portrait.width),
            height: alignTo64(height ?? profile.height, LATENT_RESOLUTIONS.portrait.height),
            preset: 'custom',
        };
    const { prompt: safePrompt, truncated: promptTruncated } = clampLatentPrompt(prompt);
    if (!safePrompt) {
        throw new Error('提示词不能为空');
    }

    const rawSteps = Number(steps ?? profile.steps);
    const finalSteps = latentMode
        ? Math.max(4, Math.min(8, Number.isFinite(rawSteps) ? Math.round(rawSteps) : 4))
        : Math.max(1, Math.min(50, Number.isFinite(rawSteps) ? Math.round(rawSteps) : 28));
    const finalCfg = latentMode ? 1 : (Number.isFinite(Number(cfg ?? profile.cfg)) ? Number(cfg ?? profile.cfg) : 5.0);
    const finalSeed = Number.isFinite(Number(seed ?? profile.seed)) ? Number(seed ?? profile.seed) : -1;
    const resolvedSeed = finalSeed >= 0
        ? (Math.floor(finalSeed) >>> 0)
        : Math.floor(Math.random() * 4294967295);
    const finalSampler = latentMode ? 'euler' : (String(sampler ?? profile.sampler ?? 'k_euler_ancestral').trim() || 'k_euler_ancestral');

    const extraParams = parseOptionalJsonObject(extraParamsJson ?? profile.extraParamsJson ?? '{}', '额外参数 JSON');
    const customHeaders = parseOptionalJsonObject(profile.headersJson || '{}', '自定义 Headers JSON');

    /** @type {Record<string, string>} */
    const headers = {
        'Content-Type': 'application/json',
        Accept: 'application/x-zip-compressed, application/octet-stream, image/png, */*',
        ...Object.fromEntries(Object.entries(customHeaders).map(([k, v]) => [k, String(v)])),
    };

    const apiKey = String(profile.apiKey || '').trim();
    if (apiKey && !Object.keys(headers).some(k => k.toLowerCase() === 'authorization')) {
        headers.Authorization = `Bearer ${apiKey}`;
    }

    const model = String(extraParams.model || profile.model || 'nai-diffusion-4-5-full').trim();
    const { isV3, paramsVersion } = detectNovelAIModelInfo(model);
    const noiseSchedule = String(profile.noiseSchedule || 'karras').trim() || 'karras';
    const ucPreset = Number.isFinite(Number(profile.ucPreset)) ? Number(profile.ucPreset) : 3;
    const qualityToggle = Boolean(profile.qualityToggle);
    const sm = isV3 ? Boolean(profile.sm) : false;
    const smDyn = isV3 ? Boolean(profile.smDyn) : false;

    const { input: extraInput, model: _extraModel, action: extraAction, parameters: extraNestedParams, ...restExtra } = extraParams;

    const parameters = {
        params_version: paramsVersion,
        width: dim.width,
        height: dim.height,
        scale: finalCfg,
        sampler: finalSampler,
        steps: finalSteps,
        n_samples: 1,
        ucPreset,
        qualityToggle,
        sm,
        sm_dyn: smDyn,
        dynamic_thresholding: false,
        controlnet_strength: 1,
        legacy: false,
        add_original_image: false,
        cfg_rescale: 0,
        noise_schedule: noiseSchedule,
        legacy_v3_extend: false,
        seed: resolvedSeed,
        extra_noise_seed: resolvedSeed,
        uncond_scale: 1,
        negative_prompt: negativePrompt,
        prompt: safePrompt,
        reference_image_multiple: [],
        reference_information_extracted_multiple: [],
        reference_strength_multiple: [],
    };

    if (!isV3) {
        parameters.v4_prompt = {
            use_coords: false,
            use_order: false,
            caption: {
                base_caption: safePrompt,
                char_captions: [],
            },
        };
        parameters.v4_negative_prompt = {
            use_coords: false,
            use_order: false,
            caption: {
                base_caption: negativePrompt,
                char_captions: [],
            },
        };
    }

    Object.assign(parameters, restExtra);
    if (extraNestedParams && typeof extraNestedParams === 'object' && !Array.isArray(extraNestedParams)) {
        Object.assign(parameters, extraNestedParams);
    }

    // Re-enforce Latent.moe single-concurrency & step guard after extra merge only when needed
    if (latentMode) {
        parameters.n_samples = 1;
        parameters.steps = Math.max(4, Math.min(8, Math.round(Number(parameters.steps) || 4)));
    }

    const body = {
        input: typeof extraInput === 'string' ? extraInput : safePrompt,
        model,
        action: typeof extraAction === 'string' && extraAction ? extraAction : 'generate',
        parameters,
    };

    return {
        url,
        method: 'POST',
        headers,
        body,
        meta: {
            width: dim.width,
            height: dim.height,
            steps: parameters.steps,
            promptTruncated,
        },
    };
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

function looksLikeRawImageBytes(bytes) {
    if (!bytes || bytes.length < 4) return false;
    // PNG
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
    // JPEG
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
    // WebP
    if (bytes.length >= 12 &&
        bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return true;
    // GIF
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return true;
    return false;
}

/**
 * Call the configured image generation API and return normalized image items.
 * Supports JSON responses (OpenAI / SD WebUI / custom) and binary ZIP/image responses (NovelAI).
 * @param {object} params
 * @returns {Promise<{ images: Array<{ kind: string, value: string, mime: string, displayUrl: string }>, rawResponse: any, request: object }>}
 */
export async function generateImage(params) {
    const { profile, signal } = params;
    if (!String(profile?.apiKey || '').trim()) {
        throw new Error('请先在「设置 → 生图 API」填入 Latent.moe API Key（lat_sk_...）');
    }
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

        let response;
        try {
            response = await fetch(fetchUrl, {
                method: req.method,
                headers,
                body: req.method === 'GET' ? undefined : JSON.stringify(req.body),
                signal: controller.signal,
            });
        } catch (fetchErr) {
            if (!profile.useCorsProxy && /failed to fetch|networkerror|load failed/i.test(String(fetchErr?.message || ''))) {
                throw new Error(`无法连接 ${req.url}（网络异常或浏览器拦截）。Latent.moe 原生支持跨域直连，请先检查网络与 API Key；如仍失败可尝试勾选 /proxy/ 代理重试`);
            }
            throw fetchErr;
        }

        const contentType = (response.headers.get('content-type') || '').toLowerCase();

        if (!response.ok) {
            let errDetail = '';
            try {
                if (contentType.includes('application/json')) {
                    const errJson = await response.json();
                    errDetail = errJson?.error?.message || errJson?.message || errJson?.detail || JSON.stringify(errJson).slice(0, 400);
                } else {
                    errDetail = (await response.text()).slice(0, 400);
                }
            } catch {
                errDetail = '';
            }
            throw new Error(formatNovelAIError(response.status, errDetail));
        }

        // Binary ZIP / raw image path (NovelAI returns application/x-zip-compressed or octet-stream)
        const expectBinary = profile.type === API_TYPES.NOVELAI ||
            contentType.includes('zip') ||
            contentType.includes('octet-stream') ||
            contentType.startsWith('image/');

        if (expectBinary && !contentType.includes('application/json')) {
            const buf = await response.arrayBuffer();
            const bytes = new Uint8Array(buf);

            if (isZipBuffer(bytes)) {
                const extracted = await extractZipImages(bytes);
                const images = extracted.map(img => ({
                    kind: 'base64',
                    value: img.base64,
                    mime: img.mime,
                    displayUrl: `data:${img.mime};base64,${img.base64}`,
                }));
                return {
                    images,
                    rawResponse: { format: 'zip', files: extracted.map(i => ({ fileName: i.fileName, mime: i.mime, size: i.bytes.byteLength })) },
                    request: req,
                };
            }

            if (contentType.startsWith('image/') || looksLikeRawImageBytes(bytes)) {
                const mime = detectImageMimeFromBytes(bytes, 'image.png');
                const base64 = uint8ArrayToBase64(bytes);
                return {
                    images: [{
                        kind: 'base64',
                        value: base64,
                        mime,
                        displayUrl: `data:${mime};base64,${base64}`,
                    }],
                    rawResponse: { format: 'image', mime, size: bytes.byteLength },
                    request: req,
                };
            }

            // Fallback: relay might have returned JSON with an unexpected Content-Type
            const text = new TextDecoder('utf-8').decode(bytes);
            try {
                const jsonData = JSON.parse(text);
                const images = extractImagesFromResponse(jsonData, profile);
                return { images, rawResponse: jsonData, request: req };
            } catch {
                throw new Error(`API 返回了无法识别的二进制或文本响应（Content-Type: ${contentType || '未知'}）：${text.slice(0, 260)}`);
            }
        }

        let data;
        if (contentType.includes('application/json')) {
            data = await response.json();
        } else {
            const text = await response.text();
            try {
                data = JSON.parse(text);
            } catch {
                throw new Error(`API 返回了非 JSON 响应：${text.slice(0, 300)}`);
            }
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
        throw new Error('请先在「设置 → Tag生成 API」中填写 Chat Completions API 地址');
    }
    if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
    if (/\/v1$/i.test(trimmed)) return `${trimmed}/chat/completions`;
    return `${trimmed}/v1/chat/completions`;
}

/**
 * Resolve OpenAI-compatible /models URL from a base URL or full /chat/completions endpoint.
 * @param {string} rawUrl
 * @returns {string}
 */
export function resolveModelsUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!trimmed) {
        throw new Error('请先填写Tag生成 API 地址');
    }
    if (/\/models$/i.test(trimmed)) return trimmed;
    if (/\/chat\/completions$/i.test(trimmed)) {
        return trimmed.replace(/\/chat\/completions$/i, '/models');
    }
    if (/\/completions$/i.test(trimmed)) {
        return trimmed.replace(/\/completions$/i, '/models');
    }
    if (/\/v1$/i.test(trimmed) || /\/v1beta\/openai$/i.test(trimmed)) {
        return `${trimmed}/models`;
    }
    return `${trimmed}/v1/models`;
}

/**
 * Extract model IDs from OpenAI ({ data: [...] }), Gemini/Ollama ({ models: [...] }), or bare array responses.
 * @param {any} payload
 * @returns {string[]}
 */
function parseModelListPayload(payload) {
    const list = Array.isArray(payload)
        ? payload
        : (Array.isArray(payload?.data)
            ? payload.data
            : (Array.isArray(payload?.models) ? payload.models : []));
    const ids = [];
    for (const item of list) {
        if (typeof item === 'string' && item.trim()) {
            ids.push(item.trim());
        } else if (item && typeof item === 'object') {
            const id = String(item.id || item.name || item.model || '').trim();
            if (id) ids.push(id);
        }
    }
    return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}

/**
 * Fetch available model list from the standalone Prompt AI endpoint.
 * Supports automatic /models path fallback and SillyTavern /proxy/ CORS fallback.
 * @param {object} promptApi
 * @returns {Promise<{ models: string[], usedProxy: boolean, url: string }>}
 */
export async function fetchPromptModels(promptApi) {
    const trimmed = String(promptApi?.baseUrl || '').trim().replace(/\/+$/, '');
    if (!trimmed) {
        throw new Error('请先填写Tag生成 API 地址');
    }
    const primaryUrl = resolveModelsUrl(trimmed);
    const candidateUrls = [primaryUrl];
    const directFallback = `${trimmed}/models`;
    if (!candidateUrls.includes(directFallback) && !/\/chat\/completions$/i.test(trimmed)) {
        candidateUrls.push(directFallback);
    }

    const customHeaders = parseOptionalJsonObject(promptApi?.headersJson || '{}', '提示词 API Headers JSON');
    /** @type {Record<string, string>} */
    const baseHeaders = {
        Accept: 'application/json',
        ...Object.fromEntries(Object.entries(customHeaders).map(([k, v]) => [k, String(v)])),
    };
    const apiKey = String(promptApi?.apiKey || '').trim();
    if (apiKey && !Object.keys(baseHeaders).some(k => k.toLowerCase() === 'authorization')) {
        baseHeaders.Authorization = `Bearer ${apiKey}`;
    }

    const ctx = getCtx();
    const canProxy = Boolean(ctx?.getRequestHeaders);
    const timeoutMs = Math.max(10, Math.min(60, Number(promptApi?.timeoutSec) || 30)) * 1000;

    async function tryFetch(targetUrl, useProxy) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new Error('获取模型列表超时')), timeoutMs);
        try {
            const headers = { ...baseHeaders };
            let fetchUrl = targetUrl;
            if (useProxy) {
                Object.assign(headers, ctx?.getRequestHeaders?.() || {});
                fetchUrl = `/proxy/${targetUrl}`;
            }
            const res = await fetch(fetchUrl, {
                method: 'GET',
                headers,
                signal: controller.signal,
            });
            const data = await res.json().catch(() => null);
            return { ok: res.ok, status: res.status, data, usedProxy: useProxy, url: targetUrl };
        } finally {
            clearTimeout(timer);
        }
    }

    let lastError = null;
    for (const targetUrl of candidateUrls) {
        const wantProxy = Boolean(promptApi?.useCorsProxy);
        let attempt = null;
        try {
            attempt = await tryFetch(targetUrl, wantProxy);
        } catch (err) {
            // Auto-retry via SillyTavern /proxy/ if direct fetch was blocked by browser CORS
            if (!wantProxy && canProxy && /failed to fetch|networkerror|load failed/i.test(String(err?.message || ''))) {
                try {
                    attempt = await tryFetch(targetUrl, true);
                } catch (proxyErr) {
                    lastError = proxyErr;
                    continue;
                }
            } else {
                lastError = err;
                continue;
            }
        }

        if (attempt.ok) {
            const models = parseModelListPayload(attempt.data);
            if (models.length > 0) {
                return { models, usedProxy: attempt.usedProxy, url: attempt.url };
            }
            lastError = new Error(`接口返回成功但未包含模型列表 (${attempt.url})`);
            continue;
        }

        const msg = attempt.data?.error?.message || attempt.data?.message || attempt.data?.detail || `HTTP ${attempt.status}`;
        if (attempt.status === 401 || attempt.status === 403) {
            throw new Error(`鉴权失败 (${attempt.status})：请检查Tag生成 API Key（${msg}）`);
        }
        lastError = new Error(`HTTP ${attempt.status}: ${msg}`);
    }

    throw lastError || new Error('无法获取模型列表，请检查 API 地址、Key 或勾选 CORS 代理');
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
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
        .trim()
        .replace(/^```(?:json|text|markdown)?\s*\r?\n/i, '')
        .replace(/\r?\n```\s*$/, '')
        .trim();
}

/**
 * Cleanly trim a generated prompt to maxChars at a natural sentence/clause/word boundary.
 * @param {string} prompt
 * @param {number} [maxChars]
 * @returns {string}
 */
export function truncatePromptCleanly(prompt, maxChars = LATENT_MAX_PROMPT_CHARS) {
    const clean = String(prompt || '').trim();
    const limit = Math.max(64, Number(maxChars) || LATENT_MAX_PROMPT_CHARS);
    if (clean.length <= limit) return clean;

    const slice = clean.slice(0, limit);
    const minCut = Math.floor(limit * 0.6);
    const boundaryMatches = [
        slice.lastIndexOf('. '),
        slice.lastIndexOf('! '),
        slice.lastIndexOf('? '),
        slice.lastIndexOf('\n'),
        slice.lastIndexOf('; '),
        slice.lastIndexOf(', '),
        slice.lastIndexOf(' '),
    ];
    for (const idx of boundaryMatches) {
        if (idx >= minCut) {
            const ch = slice[idx];
            const end = (ch === '.' || ch === '!' || ch === '?') ? idx + 1 : idx;
            return slice.slice(0, end).replace(/[,;\s]+$/, '').trim();
        }
    }
    return slice.trimEnd();
}

const SNIPPET_KEYWORD_ALIASES = [
    { terms: ['雨', '雨夜', '淋雨', '伞', 'rain', 'umbrella', 'puddle', 'wet'], tags: ['雨夜', '便利店', '街景'] },
    { terms: ['便利店', '夜晚', '夜街', '霓虹', '店门', 'convenience', 'night', 'neon'], tags: ['便利店', '雨夜', '街景', '电影感'] },
    { terms: ['街', '路口', '十字路口', '车站', '黄昏', '傍晚', '通勤', 'street', 'crosswalk', 'station', 'dusk'], tags: ['街头', '黄昏', '人像'] },
    { terms: ['床', '卧室', '酒店', '台灯', '暖光', '房间', 'bed', 'bedroom', 'hotel', 'lamp', 'indoor'], tags: ['室内', '暖光', '卧室', '酒店'] },
    { terms: ['黑板', '教室', '粉笔', '学校', 'chalkboard', 'classroom', 'chalk'], tags: ['黑板', '教室', '文字渲染'] },
    { terms: ['便利贴', '纸条', '字', '写着', '招牌', '海报', '中文', 'note', 'sign', 'text', 'menu'], tags: ['文字渲染', '中文', '便利贴'] },
    { terms: ['tag', '标签', 'booru', 'danbooru'], tags: ['标签', 'Tag'] },
    { terms: ['樱花', '树下', '读书', '书', 'sakura', 'cherry', 'book', 'reading'], tags: ['樱花', '阅读', '日系'] },
    { terms: ['cos', 'cosplay', '同人', '原作', '角色', 'anime', 'blue archive', 'arknights', 'fate'], tags: ['同人', '二次元'] },
    { terms: ['横', '宽', '风景', '电影', 'cinematic', 'wide', 'landscape'], tags: ['横图', '电影感'] },
];

/**
 * Select enabled official MOSS rules/vocab, matching anime/character tag tables (only when relevant),
 * and the most relevant examples/user snippets within a compact character budget.
 * @param {Array<object>} snippets
 * @param {{ queryText?: string, presetCategory?: string, maxChars?: number, maxExamples?: number, maxAnimeGroups?: number }} [options]
 * @returns {Array<object>}
 */
export function selectRelevantPromptSnippets(snippets = [], {
    queryText = '',
    presetCategory = '',
    maxChars = 16000,
    maxExamples = 6,
    maxAnimeGroups = 4,
} = {}) {
    if (!Array.isArray(snippets) || snippets.length === 0) return [];
    const usable = snippets.filter(s => s && s.enabled !== false && typeof s.prompt === 'string' && s.prompt.trim());
    if (usable.length === 0) return [];

    // Fast path: if all enabled snippets fit comfortably within maxChars, send EVERY enabled snippet directly!
    const totalUsableChars = usable.reduce((sum, item) => sum + String(item.title || '').length + String(item.prompt || '').length + 24, 0);
    if (totalUsableChars <= maxChars) {
        return usable;
    }

    const core = [];
    const custom = [];
    const animeGroups = [];
    const candidates = [];
    for (const item of usable) {
        if (item.source && item.source !== 'builtin') {
            custom.push(item);
        } else if (item.kind === 'rule' || item.kind === 'vocab') {
            core.push(item);
        } else if (item.kind === 'anime_tags') {
            animeGroups.push(item);
        } else {
            candidates.push(item);
        }
    }

    const haystack = `${queryText}\n${presetCategory}`.toLowerCase();
    const boostedTags = new Set();
    for (const group of SNIPPET_KEYWORD_ALIASES) {
        if (group.terms.some(t => haystack.includes(t.toLowerCase()))) {
            for (const tag of group.tags) boostedTags.add(tag.toLowerCase());
        }
    }

    const rawTokens = haystack
        .split(/[\s,.;:!?()[\]{}"'“”‘’、，。！？；：/\n]+/)
        .map(t => t.trim())
        .filter(t => t.length >= 2);

    const isTagPreset = /tag|标签/i.test(presetCategory);

    // Match anime series / character tag libraries against card name + recent chat + scene + marker note
    const matchedAnime = [];
    for (let idx = 0; idx < animeGroups.length; idx++) {
        const item = animeGroups[idx];
        const tags = Array.isArray(item.tags) ? item.tags : [];
        let score = 0;
        for (const rawTag of tags) {
            const t = String(rawTag || '').trim().toLowerCase();
            if (!t || t === '动漫tag' || t === '同人' || t.length < 2) continue;
            if (haystack.includes(t)) {
                score += t.length >= 4 ? 10 : 7;
            }
        }
        if (score > 0) {
            matchedAnime.push({ item, score, idx });
        }
    }
    matchedAnime.sort((a, b) => (b.score - a.score) || (a.idx - b.idx));

    // If user manually narrowed animeGroups to <= 3 enabled cards and none matched by keyword, still include them
    const animePool = matchedAnime.length > 0
        ? matchedAnime.map(x => x.item)
        : (animeGroups.length <= 3 ? animeGroups : []);

    const scoredCandidates = candidates.map((item, idx) => {
        const title = String(item.title || '').toLowerCase();
        const cat = String(item.category || '').toLowerCase();
        const tags = Array.isArray(item.tags) ? item.tags.map(t => String(t).toLowerCase()) : [];
        const body = String(item.prompt || '').toLowerCase();

        let score = 0;
        if (item.origin === 'official_moss') score += 2;
        if (isTagPreset && (tags.includes('tag') || tags.includes('标签'))) score += 8;
        if (!isTagPreset && tags.includes('同人')) score += 1.5;

        for (const tag of tags) {
            if (boostedTags.has(tag)) score += 6;
            if (haystack.includes(tag)) score += 4;
        }
        for (const tok of rawTokens) {
            if (title.includes(tok)) score += 3;
            else if (cat.includes(tok)) score += 1.5;
            else if (tok.length >= 3 && body.includes(tok)) score += 1;
        }
        return { item, score, idx };
    });

    scoredCandidates.sort((a, b) => (b.score - a.score) || (a.idx - b.idx));

    const selected = [];
    let usedChars = 0;
    const tryAdd = item => {
        const entryCost = String(item.title || '').length + String(item.prompt || '').length + 24;
        if (usedChars + entryCost <= maxChars || selected.length === 0) {
            selected.push(item);
            usedChars += entryCost;
            return true;
        }
        return false;
    };

    // 1. Always include user-imported/manual enabled snippets first
    for (const item of custom) {
        tryAdd(item);
    }

    // 2. Always include enabled core MOSS rules & vocab
    for (const item of core) {
        tryAdd(item);
    }

    // 3. Include matched (or user-narrowed) anime/character tag groups
    let animeCount = 0;
    for (const item of animePool) {
        if (animeCount >= maxAnimeGroups) break;
        if (tryAdd(item)) animeCount++;
    }

    // 4. Fill remaining budget with top-scoring examples
    let exampleCount = 0;
    for (const { item } of scoredCandidates) {
        if (exampleCount >= maxExamples) break;
        if (tryAdd(item)) exampleCount++;
    }

    return selected;
}

/**
 * Format selected prompt snippets as a concise reference section for the prompt API.
 * @param {Array<object>} selectedSnippets
 * @returns {string}
 */
export function formatPromptLibraryForLLM(selectedSnippets = []) {
    if (!Array.isArray(selectedSnippets) || selectedSnippets.length === 0) return '';
    return selectedSnippets
        .map((item, idx) => `${idx + 1}. [${item.category || '词库'}] ${item.title || '参考条目'}\n${String(item.prompt || '').trim()}`)
        .join('\n\n');
}

/**
 * Estimate LLM token count for mixed CJK + English/punctuation text.
 * Calibrated for modern tokenizers (GPT-4o / Qwen / DeepSeek / Claude / Gemini).
 * @param {string} text
 * @returns {number}
 */
export function estimateTokenCount(text) {
    const str = String(text || '').trim();
    if (!str) return 0;
    const cjkMatches = str.match(/[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uff00-\uffef]/g);
    const cjkCount = cjkMatches ? cjkMatches.length : 0;
    const otherCount = Math.max(0, str.length - cjkCount);
    return Math.max(1, Math.ceil(cjkCount * 0.75 + otherCount / 3.8));
}

/**
 * Compute token statistics for the enabled Prompt Library entries:
 * - enabledTotalTokens: sum of all enabled snippets
 * - coreTokens: enabled core rules + vocab + custom snippets (always injected)
 * - maxInjectTokens: realistic upper bound injected into a single Tag生成AI call under maxChars budget
 * @param {Array<object>} snippets
 * @param {{ maxChars?: number, maxExamples?: number, maxAnimeGroups?: number }} [options]
 * @returns {{ enabledCount: number, totalCount: number, enabledTotalTokens: number, coreTokens: number, maxInjectTokens: number }}
 */
export function computePromptLibraryTokenStats(snippets = [], {
    maxChars = 16000,
    maxExamples = 6,
    maxAnimeGroups = 4,
} = {}) {
    if (!Array.isArray(snippets) || snippets.length === 0) {
        return { enabledCount: 0, totalCount: 0, enabledTotalTokens: 0, coreTokens: 0, maxInjectTokens: 0 };
    }
    const enabled = snippets.filter(s => s && s.enabled !== false && typeof s.prompt === 'string' && s.prompt.trim());
    const entryMeta = enabled.map(item => {
        const formatted = `[${item.category || '词库'}] ${item.title || '参考条目'}\n${item.prompt.trim()}`;
        return {
            item,
            chars: String(item.title || '').length + String(item.prompt || '').length + 24,
            tokens: estimateTokenCount(formatted),
        };
    });

    const enabledTotalTokens = entryMeta.reduce((sum, x) => sum + x.tokens, 0);
    const totalChars = entryMeta.reduce((sum, x) => sum + x.chars, 0);
    const coreEntries = entryMeta.filter(x => (x.item.source && x.item.source !== 'builtin') || x.item.kind === 'rule' || x.item.kind === 'vocab');
    const coreTokens = coreEntries.reduce((sum, x) => sum + x.tokens, 0);

    if (totalChars <= maxChars) {
        return {
            enabledCount: enabled.length,
            totalCount: snippets.length,
            enabledTotalTokens,
            coreTokens,
            maxInjectTokens: enabledTotalTokens,
        };
    }

    const animeEntries = entryMeta
        .filter(x => (!x.item.source || x.item.source === 'builtin') && x.item.kind === 'anime_tags')
        .sort((a, b) => b.tokens - a.tokens);
    const otherEntries = entryMeta
        .filter(x => (!x.item.source || x.item.source === 'builtin') && x.item.kind !== 'rule' && x.item.kind !== 'vocab' && x.item.kind !== 'anime_tags')
        .sort((a, b) => b.tokens - a.tokens);

    let usedChars = 0;
    let maxInjectTokens = 0;

    for (const x of coreEntries) {
        if (usedChars + x.chars <= maxChars || maxInjectTokens === 0) {
            usedChars += x.chars;
            maxInjectTokens += x.tokens;
        }
    }

    let animeCnt = 0;
    for (const x of animeEntries) {
        if (animeCnt >= maxAnimeGroups) break;
        if (usedChars + x.chars <= maxChars) {
            usedChars += x.chars;
            maxInjectTokens += x.tokens;
            animeCnt++;
        }
    }

    let exCnt = 0;
    for (const x of otherEntries) {
        if (exCnt >= maxExamples) break;
        if (usedChars + x.chars <= maxChars) {
            usedChars += x.chars;
            maxInjectTokens += x.tokens;
            exCnt++;
        }
    }

    return {
        enabledCount: enabled.length,
        totalCount: snippets.length,
        enabledTotalTokens,
        coreTokens,
        maxInjectTokens,
    };
}

/**
 * Use the configured Tag生成 API (standalone or ST) to analyze story prose + character profiles
 * + official MOSS & anime tag prompt library and produce a ready-to-use image generation prompt (<= 2000 chars).
 * @param {object} params
 * @returns {Promise<string>}
 */
export async function enhancePromptWithLLM({
    promptApi,
    sourceText,
    markerNote = '',
    characterContextText = '',
    promptSnippets = [],
    autoIncludePromptLibrary = true,
    presetCategory = '',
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

    let recent = '';
    if (useChatContext && ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0 && contextMessages > 0) {
        const endIdx = messageIndex !== null && messageIndex >= 0
            ? Math.min(ctx.chat.length, messageIndex)
            : ctx.chat.length;
        const startIdx = Math.max(0, endIdx - contextMessages);
        recent = ctx.chat
            .slice(startIdx, endIdx)
            .filter(m => m && m.mes)
            .map(m => `${m.name || (m.is_user ? ctx.name1 : ctx.name2) || 'Speaker'}: ${String(m.mes).replace(/!\[[^\]]*\]\([^)]+\)/g, '').replace(/<[^>]+>/g, '').trim()}`)
            .filter(Boolean)
            .join('\n\n');
    }

    if (autoIncludePromptLibrary && Array.isArray(promptSnippets) && promptSnippets.length > 0) {
        const activeCard = ctx?.characters?.[ctx?.characterId];
        const cardHint = [
            ctx?.name2 || '',
            activeCard?.name || '',
            String(activeCard?.description || '').slice(0, 400),
        ].filter(Boolean).join('\n');
        const selected = selectRelevantPromptSnippets(promptSnippets, {
            queryText: `${cardHint}\n${characterContextText || ''}\n${sourceText || ''}\n${markerNote || ''}\n${recent.slice(-1200)}`,
            presetCategory,
            maxChars: 16000,
            maxExamples: 6,
            maxAnimeGroups: 4,
        });
        const libraryText = formatPromptLibraryForLLM(selected);
        if (libraryText) {
            console.info(`[CustomImageGen] 已向 Tag生成AI 注入 ${selected.length} 条提示词库（约 ${estimateTokenCount(libraryText)} tok）`);
            parts.push(`【参考提示词库（已启用的官方 MOSS 规范、视角/姿势词库、动漫作品/角色 Tag 表与自定义词条；请尽可能优先复用库内表达与准确 Tag，库中无对应内容时再结合正文自行撰写）】\n${libraryText}`);
        }
    }

    if (recent) {
        parts.push(`【前文参考（仅作场景与穿着连续性参考，勿把无关旧场景画进来）】\n${recent.slice(-2400)}`);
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
        [
            '补充硬性约束（仅内部思考，严禁输出思考过程）：',
            '1. 严格遵循上方预设的写作规则组织提示词；不要擅自添加画风流派词或 @artist 画师标签（画风统一由画师串功能单独控制）。',
            '2. 开头明确人数与性别英文 Tag；若为同人角色，角色名与作品名必须使用标准英文 Danbooru Tag 形式（禁止自然语言如 "X from Y"），并尽可能还原原作外貌与身形（当前穿搭以正文/档案为准）。',
            '3. 若提供了【参考提示词库】，尽可能优先复用库内的动漫角色/作品 Tag 与官方 MOSS 表达；库中无对应表达再自己写。',
            `4. 只输出最终可直接送入生图 API 的提示词正文，严格不超过 ${LATENT_MAX_PROMPT_CHARS} 字符，严禁输出 Step、思维链、标题或代码块。`,
        ].join('\n'),
    ].filter(Boolean).join('\n\n');

    const rawOutput = await callPromptLLM({
        promptApi: promptApi || { mode: PROMPT_API_MODES.SILLYTAVERN },
        systemPrompt: sys,
        userPrompt,
        signal,
    });
    return truncatePromptCleanly(rawOutput, LATENT_MAX_PROMPT_CHARS);
}

/**
 * Use the configured prompt API to extract/update a character's appearance,
 * distinguishing visual features, and current outfit from prose or card text.
 * @param {object} params
 * @returns {Promise<{ name?: string, appearance?: string, features?: string, outfitName?: string, outfit?: string, outfitChanged?: boolean, negativeHints?: string }>}
 */
export async function extractCharacterProfileWithLLM({
    promptApi,
    sourceText,
    targetName = '',
    existingProfile = null,
}) {
    const sys = [
        '你是一名视觉角色档案整理助手。请从给出的文本中提取指定角色的视觉外貌、外观特征与当前服装信息，并严格返回单个 JSON 对象：',
        '{"name":"角色名","appearance":"相对固定的基础外貌（年龄段/性别/身高体型/脸型/肤色等）","features":"外观细节（发型发色/瞳色/痣疤/耳饰/常驻饰品/气质等）","outfitName":"当前这套穿搭的简短名称（如：校服、雨夜风衣、白色毛衣长裙）","outfit":"当前穿着的衣服与鞋包配饰","outfitChanged":false,"negativeHints":"避免画错的负面特征（可选，留空也可）"}',
        '规则：',
        '- 若提供了现有档案，保留其中仍有效且正文未推翻的固定外貌/外观特征；只有正文明确写了新的外观或服装变化时才更新对应字段。',
        '- 若角色在正文中明确换成了与现有档案明显不同的一套衣服，将 "outfitChanged" 设为 true，并用 "outfitName" 给新穿搭起 2~6 字名称；否则保持 "outfitChanged": false。',
        '- 若正文中完全未提及某项且现有档案为空，对应字段返回空字符串 ""，不要臆造。',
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
