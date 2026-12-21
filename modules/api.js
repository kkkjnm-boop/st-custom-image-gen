import { API_TYPES, PROMPT_API_MODES } from './defaults.js';
import {
    alignTo16,
    alignTo64,
    extractByPath,
    interpolateJsonTree,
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
    if (type === API_TYPES.NOVELAI) {
        // Legacy api.novelai.net rejects newer models (V4.5/V5); redirect bare/official endpoint to image.novelai.net
        if (/^https?:\/\/api\.novelai\.net(?:\/ai\/generate-image)?$/i.test(trimmed)) {
            return 'https://image.novelai.net/ai/generate-image';
        }
        if (/\/ai\/generate-image$/i.test(trimmed)) return trimmed;
        return `${trimmed}/ai/generate-image`;
    }
    return trimmed;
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
 * Format user-friendly error messages for NovelAI HTTP status codes.
 * @param {number} status
 * @param {string} detail
 * @returns {string}
 */
function formatNovelAIError(status, detail = '') {
    const suffix = detail ? `（${detail.slice(0, 260)}）` : '';
    if (status === 401) {
        return `NovelAI HTTP 401：Token 无效或已过期，请检查 Persistent API Token (pst-...)${suffix}`;
    }
    if (status === 402) {
        return `NovelAI HTTP 402：Anlas 余额不足。Opus 免费档要求分辨率 ≤ 1048576 像素、steps ≤ 28、张数 n = 1${suffix}`;
    }
    if (status === 403) {
        return `NovelAI HTTP 403：账号无权访问该模型或请求被拒绝${suffix}`;
    }
    if (status === 429) {
        return `NovelAI HTTP 429：请求过于频繁，请稍后手动重试（插件不会自动重试）${suffix}`;
    }
    if (status === 500) {
        return `NovelAI HTTP 500：服务端内部错误，请检查模型名与参数${suffix}`;
    }
    return `NovelAI HTTP ${status}${suffix || ': 请求失败'}`;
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
    const finalW = type === API_TYPES.NOVELAI
        ? alignTo64(width ?? profile.width, 832)
        : alignTo16(width ?? profile.width, 1024);
    const finalH = type === API_TYPES.NOVELAI
        ? alignTo64(height ?? profile.height, 1216)
        : alignTo16(height ?? profile.height, 1024);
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
    } else if (type === API_TYPES.NOVELAI) {
        if (!Object.keys(headers).some(k => k.toLowerCase() === 'accept')) {
            headers.Accept = 'application/x-zip-compressed, application/octet-stream, image/png, */*';
        }
        const model = String(extraParams.model || profile.model || 'nai-diffusion-4-5-full').trim();
        const { isV3, paramsVersion } = detectNovelAIModelInfo(model);
        const resolvedSeed = finalSeed >= 0
            ? (Math.floor(finalSeed) >>> 0)
            : Math.floor(Math.random() * 4294967295);
        const noiseSchedule = String(profile.noiseSchedule || 'karras').trim() || 'karras';
        const ucPreset = Number.isFinite(Number(profile.ucPreset)) ? Number(profile.ucPreset) : 3;
        const qualityToggle = Boolean(profile.qualityToggle);
        const sm = isV3 ? Boolean(profile.sm) : false;
        const smDyn = isV3 ? Boolean(profile.smDyn) : false;

        // Split optional top-level overrides from parameter overrides
        const { input: extraInput, model: _extraModel, action: extraAction, parameters: extraNestedParams, ...restExtra } = extraParams;

        const parameters = {
            params_version: paramsVersion,
            width: finalW,
            height: finalH,
            scale: finalCfg ?? 5.0,
            sampler: finalSampler || 'k_euler_ancestral',
            steps: Math.max(1, Math.min(50, finalSteps ?? 28)),
            n_samples: Math.max(1, Math.min(4, finalN)),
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
            prompt,
            reference_image_multiple: [],
            reference_information_extracted_multiple: [],
            reference_strength_multiple: [],
        };

        if (!isV3) {
            parameters.v4_prompt = {
                use_coords: false,
                use_order: false,
                caption: {
                    base_caption: prompt,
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

        body = {
            input: typeof extraInput === 'string' ? extraInput : prompt,
            model,
            action: typeof extraAction === 'string' && extraAction ? extraAction : 'generate',
            parameters,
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
            if (profile.type === API_TYPES.NOVELAI && !profile.useCorsProxy && /failed to fetch|networkerror|load failed/i.test(String(fetchErr?.message || ''))) {
                throw new Error(`无法直连 NovelAI（可能受浏览器 CORS 限制）。请在「设置 → 生图 API」勾选「经由酒馆 CORS 代理请求 (/proxy/)」后重试`);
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
            if (profile.type === API_TYPES.NOVELAI) {
                throw new Error(formatNovelAIError(response.status, errDetail));
            }
            throw new Error(`HTTP ${response.status}: ${errDetail || '请求失败'}`);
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
