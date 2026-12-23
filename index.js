import {
    API_TYPES,
    DEFAULT_API_PROFILES,
    DEFAULT_ARTIST_STRINGS,
    DEFAULT_INJECT_TEMPLATE,
    DEFAULT_MARKER_TOKEN,
    DEFAULT_PROMPT_API,
    DEFAULT_PROMPT_PRESETS,
    DEFAULT_SETTINGS,
    DEFAULT_SNIPPETS,
    EXTENSION_FOLDER,
    INSERT_MODES,
    LATENT_NOVELAI_BASE_URL,
    MODULE_NAME,
    MOSS_LIBRARY_VERSION,
    PROMPT_API_MODES,
    cloneData,
    escapeHtml,
    makeId,
} from './modules/defaults.js';
import {
    alignTo16,
    alignTo64,
    extractContextAroundMarker,
    extractNumberedParagraphs,
    findImageMarkers,
    findInlineCardRanges,
    injectMarkerIntoChatMessages,
    normalizeInjectDepth,
    parseExternalPromptInput,
    parseSize,
    renderInjectTemplate,
    replaceMarkerRange,
    resolveAutoInsertOffset,
} from './modules/parsers.js';
import {
    buildFinalPrompt,
    callPromptLLM,
    computePromptLibraryTokenStats,
    enhancePromptWithLLM,
    estimateTokenCount,
    fetchPromptModels,
    generateImage,
    normalizeLatentDimensions,
    persistImageToServer,
    selectSpotAndEnhancePromptWithLLM,
} from './modules/api.js';

const INJECT_PROMPT_KEY = 'cig_auto_tag_inject';
const EXT_VERSION = '1.8.12';
const FAB_ICON_SVG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z"/><path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7"/><path d="M14.5 17.5 4.5 15"/></svg>`;

let initialized = false;
let lastParsedImport = null;
let activeAbortController = null;
let isGenerating = false;
let unseenCount = 0;
let inlineLightboxListenerBound = false;
const processingMessages = new Set();

function getCtx() {
    return globalThis.SillyTavern?.getContext?.() || null;
}

function notify(type, message, title = '生图助手') {
    const t = globalThis.toastr;
    if (t && typeof t[type] === 'function') {
        t[type](message, title);
    } else {
        console.log(`[CustomImageGen:${type}] ${title}: ${message}`);
    }
}

function getSettings() {
    const ctx = getCtx();
    if (!ctx?.extensionSettings) {
        return cloneData(DEFAULT_SETTINGS);
    }
    if (!ctx.extensionSettings[MODULE_NAME]) {
        ctx.extensionSettings[MODULE_NAME] = cloneData(DEFAULT_SETTINGS);
    }
    const settings = ctx.extensionSettings[MODULE_NAME];
    const prevMossVer = Number(settings.mossLibraryVersion || 0);
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
        if (!Object.prototype.hasOwnProperty.call(settings, key)) {
            settings[key] = cloneData(value);
        }
    }
    if (!settings.promptApi || typeof settings.promptApi !== 'object') {
        settings.promptApi = cloneData(DEFAULT_PROMPT_API);
    } else {
        for (const [k, v] of Object.entries(DEFAULT_PROMPT_API)) {
            if (!Object.prototype.hasOwnProperty.call(settings.promptApi, k)) {
                settings.promptApi[k] = cloneData(v);
            }
        }
    }
    if (!Array.isArray(settings.apiProfiles) || settings.apiProfiles.length === 0) {
        settings.apiProfiles = cloneData(DEFAULT_API_PROFILES);
    } else {
        // Migrate legacy non-Latent default profiles while preserving any saved lat_sk_ key
        const existingLatent = settings.apiProfiles.find(
            x => x && (/latent\.moe\/api\/novelai/i.test(String(x.baseUrl || '')) || String(x.apiKey || '').startsWith('lat_sk_'))
        );
        const onlyLegacyDefaults = settings.apiProfiles.every(
            x => !x || ['api_moss_openai', 'api_sdwebui', 'api_novelai'].includes(x.id)
        );
        if (onlyLegacyDefaults && !existingLatent) {
            settings.apiProfiles = cloneData(DEFAULT_API_PROFILES);
            settings.activeApiProfileId = DEFAULT_API_PROFILES[0].id;
        }
        for (const prof of settings.apiProfiles) {
            if (!prof) continue;
            prof.type = API_TYPES.NOVELAI;
            if (!prof.baseUrl || /mosi\.ai|127\.0\.0\.1:7860|image\.novelai\.net|api\.novelai\.net/i.test(prof.baseUrl)) {
                prof.baseUrl = LATENT_NOVELAI_BASE_URL;
            }
            prof.n = 1;
            prof.cfg = 1.0;
            prof.sampler = 'euler';
            const rawSteps = Number(prof.steps);
            if (!Number.isFinite(rawSteps) || rawSteps > 8 || rawSteps < 4) {
                prof.steps = 4;
            }
        }
    }
    if (!Array.isArray(settings.promptPresets) || settings.promptPresets.length === 0) {
        settings.promptPresets = cloneData(DEFAULT_PROMPT_PRESETS);
    }
    if (!Array.isArray(settings.promptSnippets)) {
        settings.promptSnippets = cloneData(DEFAULT_SNIPPETS);
    }
    if (!Array.isArray(settings.artistStrings) || settings.artistStrings.length === 0) {
        settings.artistStrings = cloneData(DEFAULT_ARTIST_STRINGS);
    }
    if (!settings.artistStrings.some(a => a && a.id === settings.activeArtistStringId)) {
        settings.activeArtistStringId = settings.artistStrings[0].id;
    }
    if (typeof settings.artistStringEnabled !== 'boolean') {
        settings.artistStringEnabled = false;
    }
    if (typeof settings.enabled !== 'boolean') {
        settings.enabled = true;
    }
    if (typeof settings.injectPromptToChat !== 'boolean') {
        settings.injectPromptToChat = true;
    }
    if (!settings.injectTemplate || !String(settings.injectTemplate).trim()) {
        settings.injectTemplate = DEFAULT_INJECT_TEMPLATE;
    }
    if (prevMossVer < MOSS_LIBRARY_VERSION) {
        mergeOfficialMossSnippets(settings, { updateBuiltins: true });
        upgradeUnmodifiedDefaultPresets(settings);
        // Upgrade unmodified legacy inject template to the clearer in-place template
        const curTpl = String(settings.injectTemplate || '');
        if (!curTpl.trim() || curTpl.includes('请在该段落之后单独一行插入独特标记')) {
            settings.injectTemplate = DEFAULT_INJECT_TEMPLATE;
        }
        // Upgrade unmodified default artist string to the v1.8.0 2D G-pen ink style and enable by default
        if (prevMossVer < 10) {
            const defArtist = DEFAULT_ARTIST_STRINGS[0];
            if (!Array.isArray(settings.artistStrings) || settings.artistStrings.length === 0) {
                settings.artistStrings = cloneData(DEFAULT_ARTIST_STRINGS);
                settings.activeArtistStringId = defArtist.id;
                settings.artistStringEnabled = true;
            } else {
                const legacyDefault = settings.artistStrings.find(a => a && a.id === 'artist_default_clean');
                if (legacyDefault && (!legacyDefault.content || legacyDefault.content.startsWith('best quality, highres, detailed anime illustration'))) {
                    legacyDefault.name = defArtist.name;
                    legacyDefault.content = defArtist.content;
                    legacyDefault.note = defArtist.note;
                    if (settings.activeArtistStringId === 'artist_default_clean' || !settings.activeArtistStringId) {
                        settings.activeArtistStringId = defArtist.id;
                        settings.artistStringEnabled = true;
                    }
                }
            }
            if ((Number(settings.contextBeforeChars) || 0) <= 700) settings.contextBeforeChars = 8000;
            if ((Number(settings.contextAfterChars) || 0) <= 220) settings.contextAfterChars = 8000;
        }
        // Ensure main-AI marker injection is enabled by default on upgrade to v4
        settings.injectPromptToChat = true;
        settings.mossLibraryVersion = MOSS_LIBRARY_VERSION;
    }
    for (const snip of settings.promptSnippets) {
        if (snip && typeof snip.enabled !== 'boolean') {
            snip.enabled = true;
        }
    }
    if (!Array.isArray(settings.characterProfiles)) {
        settings.characterProfiles = [];
    }
    if (!Array.isArray(settings.history)) {
        settings.history = [];
    }
    if (!settings.markerToken || !String(settings.markerToken).trim()) {
        settings.markerToken = DEFAULT_MARKER_TOKEN;
    }
    return settings;
}

function mergeOfficialMossSnippets(settings, { updateBuiltins = false } = {}) {
    if (!Array.isArray(settings.promptSnippets)) {
        settings.promptSnippets = [];
    }
    const existingById = new Map(settings.promptSnippets.map(item => [item?.id, item]));
    let added = 0;
    const toAppend = [];
    const toPrepend = [];
    for (const def of DEFAULT_SNIPPETS) {
        if (!def?.id) continue;
        const existing = existingById.get(def.id);
        if (!existing) {
            const copy = cloneData(def);
            if (def.kind === 'anime_tags') {
                toAppend.push(copy);
            } else {
                toPrepend.push(copy);
            }
            added++;
        } else if (updateBuiltins && existing.source === 'builtin' && !existing.customized) {
            const keepEnabled = typeof existing.enabled === 'boolean' ? existing.enabled : true;
            existing.title = def.title;
            existing.category = def.category;
            existing.tags = cloneData(def.tags);
            existing.origin = def.origin;
            existing.kind = def.kind;
            existing.prompt = def.prompt;
            existing.enabled = keepEnabled;
        }
    }
    if (toPrepend.length > 0) {
        settings.promptSnippets.unshift(...toPrepend);
    }
    if (toAppend.length > 0) {
        settings.promptSnippets.push(...toAppend);
    }
    return added;
}

function upgradeUnmodifiedDefaultPresets(settings) {
    if (!Array.isArray(settings.promptPresets)) return;
    const masterDef = DEFAULT_PROMPT_PRESETS[0];

    const legacyBuiltinIds = new Set([
        'preset_latent_moss',
        'preset_latent_tags',
        'preset_latent_landscape',
        'preset_passthrough',
        'preset_moss_natural',
        'preset_moss_layout',
        'preset_anime_tags',
        'preset_cinematic_photo',
        'preset_realistic_photo',
    ]);

    const legacyBuiltinNamePatterns = [
        /^MOSS-Image\s*[·・]\s*自然语言精修/,
        /^MOSS-Image\s*[·・]\s*JSON\s*版式草稿/,
        /^通用二次元\s*[·・]\s*Tag\s*串/,
        /^写实电影感摄影/,
        /^原样透传（不加前后缀）/,
        /^Latent\.moe\s*[·・]/,
        /^MOSS\s*思维链\s*[·・]/,
        /^识图\s*AI\s*提示词生成规范/,
        /^Tag生成AI\s*提示词生成规范/,
    ];

    const isLegacyBuiltin = preset => {
        if (!preset) return false;
        const id = String(preset.id || '').trim();
        const name = String(preset.name || '').trim();
        return legacyBuiltinIds.has(id) || legacyBuiltinNamePatterns.some(re => re.test(name));
    };

    // Keep any genuinely user-created custom presets; replace all legacy built-in presets with the single master preset
    const customPresets = settings.promptPresets.filter(p => p && !isLegacyBuiltin(p));
    settings.promptPresets = [cloneData(masterDef), ...customPresets];

    if (!settings.promptPresets.some(p => p.id === settings.activePresetId)) {
        settings.activePresetId = settings.promptPresets[0].id;
    }
}

function saveSettings() {
    getCtx()?.saveSettingsDebounced?.();
}

function getActiveApiProfile() {
    const s = getSettings();
    return s.apiProfiles.find(p => p.id === s.activeApiProfileId) || s.apiProfiles[0];
}

function getActivePreset() {
    const s = getSettings();
    return s.promptPresets.find(p => p.id === s.activePresetId) || s.promptPresets[0];
}

function getActiveArtistString() {
    const s = getSettings();
    if (!Array.isArray(s.artistStrings) || s.artistStrings.length === 0) {
        s.artistStrings = cloneData(DEFAULT_ARTIST_STRINGS);
    }
    return s.artistStrings.find(a => a.id === s.activeArtistStringId) || s.artistStrings[0];
}

function getActiveArtistStringOptions() {
    const s = getSettings();
    const active = getActiveArtistString();
    const content = String(active?.content || '').trim();
    return {
        artistString: content,
        artistStringEnabled: Boolean(s.artistStringEnabled && content),
    };
}

function getActiveCharacter() {
    const s = getSettings();
    if (!s.characterProfiles.length) return null;
    const found = s.characterProfiles.find(c => c.id === activeCharacterId);
    if (found) return found;
    activeCharacterId = s.characterProfiles[0].id;
    return s.characterProfiles[0];
}

function downloadTextFile(filename, content, mime = 'application/json;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyToClipboard(text) {
    try {
        await navigator.clipboard.writeText(text);
        notify('success', '已复制到剪贴板');
    } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        notify('success', '已复制到剪贴板');
    }
}

async function downloadImage(url, filename = `img_${Date.now()}.png`) {
    if (!url) return;
    const triggerAnchor = (href, name) => {
        const a = document.createElement('a');
        a.href = href;
        a.download = name;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
    };

    // Data URLs and Blob URLs can download directly without network requests
    if (/^(data:|blob:)/i.test(url)) {
        triggerAnchor(url, filename);
        return;
    }

    // Fetch inside the authenticated browser session (with cookies + ST headers) to avoid 403 Forbidden
    const ctx = getCtx();
    const tryFetchBlob = async () => {
        const headers = typeof ctx?.getRequestHeaders === 'function' ? { ...ctx.getRequestHeaders() } : {};
        delete headers['Content-Type'];
        const res = await fetch(url, {
            method: 'GET',
            credentials: 'include',
            headers,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.blob();
    };

    try {
        const blob = await tryFetchBlob();
        const ext = blob.type?.includes('jpeg') ? 'jpg' : blob.type?.includes('webp') ? 'webp' : 'png';
        const finalName = filename.replace(/\.[a-z0-9]+$/i, `.${ext}`);
        const blobUrl = URL.createObjectURL(blob);
        triggerAnchor(blobUrl, finalName);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        return;
    } catch (fetchErr) {
        console.warn('[CustomImageGen] 鉴权拉取下载失败，尝试 Canvas 导出回退：', fetchErr);
    }

    // Fallback: draw via loaded Image onto offscreen Canvas (works when browser already cached the image)
    try {
        const blob = await new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.naturalWidth || img.width;
                    canvas.height = img.naturalHeight || img.height;
                    canvas.getContext('2d').drawImage(img, 0, 0);
                    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
                } catch (e) {
                    reject(e);
                }
            };
            img.onerror = () => reject(new Error('Image load failed'));
            img.src = url;
        });
        const blobUrl = URL.createObjectURL(blob);
        triggerAnchor(blobUrl, filename);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        return;
    } catch (canvasErr) {
        console.warn('[CustomImageGen] Canvas 导出回退失败，改用直链下载：', canvasErr);
    }

    // Final fallback without noreferrer/target=_blank
    triggerAnchor(url, filename);
}

async function openImageLightbox(url, caption = '') {
    if (!url) return;
    let overlay = document.getElementById('cig_lightbox');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'cig_lightbox';
        overlay.className = 'cig-lightbox hidden';
        overlay.innerHTML = `
            <div class="cig-lightbox-toolbar" id="cig_lightbox_toolbar">
                <button id="cig_lb_zoom_out" type="button" class="cig-lb-btn" title="缩小 (-)">
                    <i class="fa-solid fa-magnifying-glass-minus"></i>
                </button>
                <button id="cig_lb_zoom_reset" type="button" class="cig-lb-btn cig-lb-pct" title="重置适应窗口">100%</button>
                <button id="cig_lb_zoom_in" type="button" class="cig-lb-btn" title="放大 (+)">
                    <i class="fa-solid fa-magnifying-glass-plus"></i>
                </button>
                <button id="cig_lb_zoom_fit" type="button" class="cig-lb-btn" title="200% / 适应窗口切换">2x</button>
                <a id="cig_lb_open_raw" class="cig-lb-btn" target="_blank" rel="noopener noreferrer" title="新标签打开原图">
                    <i class="fa-solid fa-arrow-up-right-from-square"></i>
                </a>
                <button id="cig_lightbox_close" type="button" class="cig-lb-btn cig-lb-close-btn" title="关闭 (ESC)">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>
            <div id="cig_lightbox_stage" class="cig-lightbox-stage">
                <img id="cig_lightbox_img" class="cig-lightbox-img" alt="" draggable="false" />
            </div>
            <div id="cig_lightbox_cap" class="cig-lightbox-cap"></div>
        `;
        document.body.appendChild(overlay);

        const state = {
            scale: 1,
            tx: 0,
            ty: 0,
            dragging: false,
            startX: 0,
            startY: 0,
            origTx: 0,
            origTy: 0,
            pinchDist: 0,
            pinchScale: 1,
            prevBodyOverflow: '',
        };
        overlay._cigState = state;

        const syncViewportBox = () => {
            if (overlay.classList.contains('hidden')) return;
            const vw = window.visualViewport?.width || window.innerWidth || document.documentElement.clientWidth;
            const vh = window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight;
            overlay.style.setProperty('position', 'fixed', 'important');
            overlay.style.setProperty('top', '0px', 'important');
            overlay.style.setProperty('left', '0px', 'important');
            overlay.style.setProperty('right', '0px', 'important');
            overlay.style.setProperty('bottom', '0px', 'important');
            overlay.style.setProperty('width', `${Math.round(vw)}px`, 'important');
            overlay.style.setProperty('height', `${Math.round(vh)}px`, 'important');
            overlay.style.setProperty('z-index', '2147483640', 'important');
        };
        overlay._cigSyncBox = syncViewportBox;
        window.addEventListener('resize', syncViewportBox);
        window.visualViewport?.addEventListener?.('resize', syncViewportBox);

        const applyTransform = () => {
            const img = document.getElementById('cig_lightbox_img');
            const pct = document.getElementById('cig_lb_zoom_reset');
            if (img) {
                img.style.transform = `translate3d(${state.tx}px, ${state.ty}px, 0) scale(${state.scale})`;
                img.classList.toggle('is-zoomed', state.scale > 1.01);
            }
            if (pct) pct.textContent = `${Math.round(state.scale * 100)}%`;
        };
        overlay._cigApply = applyTransform;

        const setScale = nextScale => {
            state.scale = Math.max(0.5, Math.min(4, Math.round(nextScale * 100) / 100));
            if (state.scale <= 1) {
                state.tx = 0;
                state.ty = 0;
            }
            applyTransform();
        };

        const close = () => {
            overlay.classList.add('hidden');
            state.dragging = false;
            document.body.style.overflow = state.prevBodyOverflow || '';
        };

        overlay.addEventListener('click', e => {
            if (e.target === overlay || e.target.id === 'cig_lightbox_stage' || e.target.closest('#cig_lightbox_close')) {
                close();
            }
        });
        document.getElementById('cig_lb_zoom_in')?.addEventListener('click', e => {
            e.stopPropagation();
            setScale(state.scale + 0.25);
        });
        document.getElementById('cig_lb_zoom_out')?.addEventListener('click', e => {
            e.stopPropagation();
            setScale(state.scale - 0.25);
        });
        document.getElementById('cig_lb_zoom_reset')?.addEventListener('click', e => {
            e.stopPropagation();
            state.tx = 0;
            state.ty = 0;
            setScale(1);
        });
        document.getElementById('cig_lb_zoom_fit')?.addEventListener('click', e => {
            e.stopPropagation();
            if (state.scale > 1.1) {
                state.tx = 0;
                state.ty = 0;
                setScale(1);
            } else {
                setScale(2);
            }
        });

        const stage = document.getElementById('cig_lightbox_stage');
        const imgEl = document.getElementById('cig_lightbox_img');
        stage?.addEventListener(
            'wheel',
            e => {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.2 : -0.2;
                setScale(state.scale + delta);
            },
            { passive: false },
        );

        // Two-finger pinch zoom for mobile touchscreens
        stage?.addEventListener(
            'touchstart',
            e => {
                if (e.touches.length === 2) {
                    const dx = e.touches[0].clientX - e.touches[1].clientX;
                    const dy = e.touches[0].clientY - e.touches[1].clientY;
                    state.pinchDist = Math.hypot(dx, dy);
                    state.pinchScale = state.scale;
                    state.dragging = false;
                }
            },
            { passive: true },
        );
        stage?.addEventListener(
            'touchmove',
            e => {
                if (e.touches.length === 2 && state.pinchDist > 0) {
                    e.preventDefault();
                    const dx = e.touches[0].clientX - e.touches[1].clientX;
                    const dy = e.touches[0].clientY - e.touches[1].clientY;
                    const dist = Math.hypot(dx, dy);
                    setScale(state.pinchScale * (dist / state.pinchDist));
                }
            },
            { passive: false },
        );
        stage?.addEventListener(
            'touchend',
            e => {
                if (e.touches.length < 2) state.pinchDist = 0;
            },
            { passive: true },
        );

        imgEl?.addEventListener('dblclick', e => {
            e.stopPropagation();
            if (state.scale > 1.1) {
                state.tx = 0;
                state.ty = 0;
                setScale(1);
            } else {
                setScale(2);
            }
        });

        imgEl?.addEventListener('pointerdown', e => {
            if (state.scale <= 1.01) return;
            e.preventDefault();
            state.dragging = true;
            state.startX = e.clientX;
            state.startY = e.clientY;
            state.origTx = state.tx;
            state.origTy = state.ty;
            imgEl.setPointerCapture?.(e.pointerId);
            imgEl.classList.add('is-dragging');
        });
        imgEl?.addEventListener('pointermove', e => {
            if (!state.dragging) return;
            state.tx = state.origTx + (e.clientX - state.startX);
            state.ty = state.origTy + (e.clientY - state.startY);
            applyTransform();
        });
        const stopDrag = e => {
            if (!state.dragging) return;
            state.dragging = false;
            imgEl?.releasePointerCapture?.(e.pointerId);
            imgEl?.classList.remove('is-dragging');
        };
        imgEl?.addEventListener('pointerup', stopDrag);
        imgEl?.addEventListener('pointercancel', stopDrag);

        document.addEventListener(
            'keydown',
            e => {
                if (overlay.classList.contains('hidden')) return;
                if (e.key === 'Escape') {
                    e.stopPropagation();
                    close();
                } else if (e.key === '+' || e.key === '=') {
                    setScale(state.scale + 0.25);
                } else if (e.key === '-' || e.key === '_') {
                    setScale(state.scale - 0.25);
                } else if (e.key === '0') {
                    state.tx = 0;
                    state.ty = 0;
                    setScale(1);
                }
            },
            true,
        );
    }

    const imgEl = document.getElementById('cig_lightbox_img');
    const capEl = document.getElementById('cig_lightbox_cap');
    const rawLink = document.getElementById('cig_lb_open_raw');
    if (overlay._cigState) {
        overlay._cigState.scale = 1;
        overlay._cigState.tx = 0;
        overlay._cigState.ty = 0;
        overlay._cigState.dragging = false;
        overlay._cigState.prevBodyOverflow = document.body.style.overflow || '';
    }
    document.body.style.overflow = 'hidden';
    overlay._cigApply?.();
    if (imgEl) imgEl.src = url;
    if (rawLink) rawLink.href = url;
    if (capEl) {
        capEl.textContent = caption || '';
        capEl.classList.toggle('hidden', !caption);
    }
    overlay.classList.remove('hidden');
    overlay._cigSyncBox?.();
}

function buildInlineLoadingCardHtml(slotId, label = '正在生成配图...') {
    return `<div class="cig-inline-card"><div class="cig-inline-loading" id="${escapeHtml(slotId)}"><span class="cig-inline-spinner"></span><span class="cig-inline-label">${escapeHtml(label)}</span></div>${buildInlineActionsHtml()}</div>`;
}

function buildInlineActionsHtml() {
    return `<div class="cig-inline-actions"><span class="cig-inline-btn cig-act-regen-img" title="使用当前生图提示词重新生成一张图片">↻ 重新生图</span><span class="cig-inline-btn cig-inline-btn-accent cig-act-regen-all" title="重新调用 Tag生成AI 生成生图提示词并生图">✦ 重新生成提示词并生图</span></div>`;
}

function buildInlineImageCardHtml(url, alt) {
    return `<div class="cig-inline-card"><img class="cig-inline-img" src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" title="点击全屏查看" />${buildInlineActionsHtml()}</div>`;
}

function buildInlineErrorCardHtml(errMsg) {
    return `<div class="cig-inline-card"><div class="cig-inline-error">配图生成失败：${escapeHtml(String(errMsg || '未知错误').slice(0, 100))}</div>${buildInlineActionsHtml()}</div>`;
}

function saveMessageSlotMeta(message, meta) {
    if (!message || typeof message !== 'object') return;
    if (!message.extra || typeof message.extra !== 'object') {
        message.extra = {};
    }
    if (!Array.isArray(message.extra.cigSlots)) {
        message.extra.cigSlots = [];
    }
    let idx = meta.prevUrl
        ? message.extra.cigSlots.findIndex(x => x && x.url === meta.prevUrl)
        : -1;
    if (idx === -1 && Number.isInteger(meta.slotIndex) && meta.slotIndex >= 0 && meta.slotIndex < message.extra.cigSlots.length) {
        idx = meta.slotIndex;
    }
    const record = {
        url: meta.url || '',
        finalPrompt: meta.finalPrompt || '',
        sceneText: meta.sceneText || '',
        markerNote: meta.markerNote || '',
        width: meta.width || 928,
        height: meta.height || 1536,
        updatedAt: Date.now(),
    };
    if (idx !== -1) {
        message.extra.cigSlots[idx] = record;
    } else {
        message.extra.cigSlots.push(record);
    }
}

function replaceCardInMessageText(rawText, { placeholderHtml = '', slotId = '', prevUrl = '', cardIndex = -1, replacement = '', fallbackToEnd = false } = {}) {
    const src = String(rawText || '');
    if (placeholderHtml) {
        const phIdx = src.indexOf(placeholderHtml);
        if (phIdx !== -1) {
            return { text: replaceMarkerRange(src, phIdx, phIdx + placeholderHtml.length, replacement), replaced: true };
        }
    }
    const ranges = findInlineCardRanges(src);
    let target = null;
    if (slotId) {
        target = ranges.find(r => r.raw.includes(slotId)) || null;
    }
    if (!target && prevUrl) {
        const escapedPrev = escapeHtml(prevUrl);
        target = ranges.find(r => r.raw.includes(prevUrl) || r.raw.includes(escapedPrev)) || null;
    }
    if (!target && Number.isInteger(cardIndex) && cardIndex >= 0 && cardIndex < ranges.length) {
        target = ranges[cardIndex];
    }
    if (target) {
        return { text: replaceMarkerRange(src, target.start, target.end, replacement), replaced: true };
    }
    if (fallbackToEnd) {
        return { text: `${src}\n\n${replacement}\n\n`, replaced: true };
    }
    return { text: src, replaced: false };
}

function escapeAttrSelector(value) {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
        return CSS.escape(String(value));
    }
    return String(value).replace(/["\\]/g, '\\$&');
}

function querySlotInElement(root, slotId) {
    if (!root || !slotId) return null;
    const rawSel = `[id="${escapeAttrSelector(slotId)}"]`;
    const customSel = `[id="${escapeAttrSelector(`custom-${slotId}`)}"]`;
    return root.querySelector(`${rawSel}, ${customSel}`);
}

function findInlineCardElementInDom(messageIndex, { slotId = '', prevUrl = '', cardIndex = -1 } = {}) {
    const mesEl = document.querySelector(`.mes[mesid="${messageIndex}"]`);
    if (!mesEl) return null;
    const cards = [...mesEl.querySelectorAll('.cig-inline-card, .custom-cig-inline-card')];
    if (slotId) {
        const bySlot = cards.find(c => Boolean(querySlotInElement(c, slotId)));
        if (bySlot) return bySlot;
    }
    if (prevUrl) {
        const byUrl = cards.find(c => {
            const img = c.querySelector('img');
            return img && (img.getAttribute('src') === prevUrl || img.currentSrc === prevUrl);
        });
        if (byUrl) return byUrl;
    }
    if (Number.isInteger(cardIndex) && cardIndex >= 0 && cardIndex < cards.length) {
        return cards[cardIndex];
    }
    return null;
}

function ensureInlineCardDomState(messageIndex, opts = {}) {
    const { slotId = '', prevUrl = '', cardIndex = -1, cardHtml = '', displayImageUrl = '', displayAlt = '', loadingLabel = '', errMsg = '' } = opts;
    const mesEl = document.querySelector(`.mes[mesid="${messageIndex}"]`);
    if (!mesEl) return;

    if (displayImageUrl) {
        const alreadyShown = [...mesEl.querySelectorAll('.cig-inline-card img, .custom-cig-inline-card img')].some(
            img => img.getAttribute('src') === displayImageUrl,
        );
        if (alreadyShown) return;
    } else if (slotId && loadingLabel) {
        if (querySlotInElement(mesEl, slotId)) return;
    } else if (errMsg) {
        const errEl = mesEl.querySelector('.cig-inline-error, .custom-cig-inline-error');
        if (errEl && errEl.textContent?.includes(String(errMsg).slice(0, 24))) return;
    }

    const cardEl = findInlineCardElementInDom(messageIndex, { slotId, prevUrl, cardIndex });
    if (cardEl && cardHtml) {
        const tpl = document.createElement('template');
        tpl.innerHTML = cardHtml.trim();
        const nextCard = tpl.content.firstElementChild;
        if (nextCard) {
            // Preserve custom- class convention if host DOMPurify strips raw class names
            if (cardEl.classList.contains('custom-cig-inline-card')) {
                nextCard.classList.add('custom-cig-inline-card');
                nextCard.querySelectorAll('[class]').forEach(el => {
                    for (const cls of [...el.classList]) {
                        if (cls.startsWith('cig-') && !el.classList.contains(`custom-${cls}`)) {
                            el.classList.add(`custom-${cls}`);
                        }
                    }
                });
            }
            if (displayImageUrl) {
                const newImg = nextCard.querySelector('img');
                if (newImg) {
                    newImg.setAttribute('src', displayImageUrl);
                    newImg.setAttribute('alt', displayAlt || '');
                }
            }
            cardEl.replaceWith(nextCard);
        }
    }
}

function commitInlineCardUpdate(messageIndex, fallbackMessage, opts = {}) {
    const ctx = getCtx();
    const liveMessage = ctx?.chat?.[messageIndex] || fallbackMessage;
    if (!liveMessage) return null;

    const {
        placeholderHtml = '',
        slotId = '',
        prevUrl = '',
        cardIndex = -1,
        cardHtml = '',
        fallbackToEnd = true,
        slotMeta = null,
        displayImageUrl = '',
        displayAlt = '',
        loadingLabel = '',
        errMsg = '',
    } = opts;

    const mesRes = replaceCardInMessageText(liveMessage.mes, {
        placeholderHtml,
        slotId,
        prevUrl,
        cardIndex,
        replacement: cardHtml,
        fallbackToEnd,
    });
    liveMessage.mes = mesRes.text;

    // SillyTavern renders extra.display_text instead of mes when present (e.g. translation / card scripts)
    if (typeof liveMessage.extra?.display_text === 'string' && liveMessage.extra.display_text.length > 0) {
        const dispRes = replaceCardInMessageText(liveMessage.extra.display_text, {
            placeholderHtml,
            slotId,
            prevUrl,
            cardIndex,
            replacement: cardHtml,
            fallbackToEnd: false,
        });
        if (dispRes.replaced) {
            liveMessage.extra.display_text = dispRes.text;
        }
    }

    if (slotMeta) {
        saveMessageSlotMeta(liveMessage, { ...slotMeta, slotIndex: cardIndex });
    }
    syncMessageSwipe(liveMessage);
    ctx?.updateMessageBlock?.(messageIndex, liveMessage, { rerenderMessage: true });

    // Guarantee visible DOM reflects the latest card even if host rerender was skipped or overridden
    ensureInlineCardDomState(messageIndex, {
        slotId,
        prevUrl,
        cardIndex,
        cardHtml,
        displayImageUrl,
        displayAlt,
        loadingLabel,
        errMsg,
    });
    return liveMessage;
}

function findSlotMetaForCard(message, imgSrc, cardIndex) {
    const slots = Array.isArray(message?.extra?.cigSlots) ? message.extra.cigSlots : [];
    if (imgSrc) {
        const byUrl = slots.find(x => x && x.url === imgSrc);
        if (byUrl) return byUrl;
    }
    if (cardIndex >= 0 && cardIndex < slots.length && slots[cardIndex]) {
        return slots[cardIndex];
    }
    if (imgSrc) {
        const hist = (getSettings().history || []).find(h => h && h.url === imgSrc);
        if (hist) {
            return { url: hist.url, finalPrompt: hist.prompt || '', sceneText: '', markerNote: '' };
        }
    }
    return null;
}

async function regenerateInlineCard(messageIndex, cardEl, mode = 'image_only') {
    if (isGenerating) {
        notify('warning', '当前已有生图任务正在运行（Latent.moe 单账号并发限制为 1），请等待完成后再试');
        return;
    }
    const ctx = getCtx();
    const message = ctx?.chat?.[messageIndex];
    if (!message || !message.mes) {
        notify('warning', '未找到对应的消息记录');
        return;
    }

    const mesEl = cardEl.closest('.mes');
    const allCardEls = mesEl ? [...mesEl.querySelectorAll('.cig-inline-card, .custom-cig-inline-card')] : [];
    const cardIndex = allCardEls.indexOf(cardEl);
    const imgEl = cardEl.querySelector('img');
    const prevUrl = imgEl?.getAttribute('src') || '';
    const prevAlt = imgEl?.getAttribute('alt') || '';

    const ranges = findInlineCardRanges(message.mes);
    let targetRange = null;
    if (prevUrl) {
        const escapedPrev = escapeHtml(prevUrl);
        targetRange = ranges.find(r => r.raw.includes(prevUrl) || r.raw.includes(escapedPrev)) || null;
    }
    if (!targetRange && cardIndex >= 0 && cardIndex < ranges.length) {
        targetRange = ranges[cardIndex];
    }
    if (!targetRange) {
        notify('warning', '未在消息原文中定位到该配图卡片');
        return;
    }

    const s = getSettings();
    const profile = getActiveApiProfile();
    const preset = getActivePreset();
    const rawSz = parseSize(preset.recommendedSize, profile.width, profile.height);
    const sz = normalizeLatentDimensions(rawSz.width, rawSz.height);
    const savedMeta = findSlotMetaForCard(message, prevUrl, cardIndex);

    const markerToken = String(s.markerToken || DEFAULT_MARKER_TOKEN).trim();
    const sceneText = savedMeta?.sceneText || extractContextAroundMarker(
        message.mes,
        targetRange.start,
        targetRange.end,
        s.contextBeforeChars ?? 700,
        s.contextAfterChars ?? 220,
        markerToken,
    );
    const markerNote = savedMeta?.markerNote || prevAlt || '';

    const needPromptRegen = mode === 'full' || !(savedMeta?.finalPrompt && savedMeta.finalPrompt.trim());
    const slotId = `cig_regen_${Date.now().toString(36)}`;
    const loadingLabel = needPromptRegen ? '正在重新生成提示词并生图...' : '正在重新生图...';
    const placeholderHtml = buildInlineLoadingCardHtml(slotId, loadingLabel);

    isGenerating = true;
    processingMessages.add(messageIndex);
    commitInlineCardUpdate(messageIndex, message, {
        prevUrl,
        cardIndex,
        cardHtml: placeholderHtml,
        fallbackToEnd: false,
        slotId,
        loadingLabel,
    });

    try {
        let finalPrompt = savedMeta?.finalPrompt || '';
        const finalNeg = preset.negativePrompt || '';

        if (needPromptRegen) {
            updateFloatingIndicators('重写提示词...');
            notify('info', '正在调用 Tag生成AI 重新撰写生图提示词...');
            const craftedPrompt = await enhancePromptWithLLM({
                promptApi: s.promptApi,
                sourceText: sceneText,
                markerNote,
                promptSnippets: s.promptSnippets,
                autoIncludePromptLibrary: s.autoIncludePromptLibrary !== false,
                presetCategory: preset.category || '',
                systemPrompt: preset.systemPrompt,
                useChatContext: s.llmUseChatContext,
                contextMessages: s.llmContextMessages,
                messageIndex,
            });
            finalPrompt = buildFinalPrompt(craftedPrompt, preset, {
                ...getActiveArtistStringOptions(),
            });
        }

        updateFloatingIndicators('重新生图...');
        const result = await generateImage({
            profile,
            prompt: finalPrompt,
            negativePrompt: finalNeg,
            width: sz.width,
            height: sz.height,
            n: 1,
        });

        const savedUrl = await persistImageToServer(result.images[0], s.saveToServer);
        const cleanAlt = (markerNote || finalPrompt).replace(/[\[\]\r\n]+/g, ' ').slice(0, 80);
        const cardHtml = buildInlineImageCardHtml(savedUrl, cleanAlt);

        commitInlineCardUpdate(messageIndex, message, {
            placeholderHtml,
            slotId,
            prevUrl,
            cardIndex,
            cardHtml,
            fallbackToEnd: true,
            displayImageUrl: savedUrl,
            displayAlt: cleanAlt,
            slotMeta: {
                prevUrl,
                url: savedUrl,
                finalPrompt,
                sceneText,
                markerNote,
                width: result.request?.meta?.width ?? sz.width,
                height: result.request?.meta?.height ?? sz.height,
            },
        });

        pushHistory({
            url: savedUrl,
            prompt: finalPrompt,
            negativePrompt: finalNeg,
            presetName: `${preset.name} (${needPromptRegen ? '重写重绘' : '重绘'})`,
            profileName: profile.name,
            size: `${result.request?.meta?.width ?? sz.width}x${result.request?.meta?.height ?? sz.height}`,
        });

        await ctx?.saveChat?.();
        notify('success', needPromptRegen ? '已重新生成提示词并完成重绘' : '已重新生成配图');
    } catch (err) {
        const errMsg = err?.message || String(err);
        const errHtml = buildInlineErrorCardHtml(errMsg);
        commitInlineCardUpdate(messageIndex, message, {
            placeholderHtml,
            slotId,
            prevUrl,
            cardIndex,
            cardHtml: errHtml,
            fallbackToEnd: false,
            errMsg,
        });
        await ctx?.saveChat?.();
        notify('error', `重绘失败：${errMsg}`);
    } finally {
        processingMessages.delete(messageIndex);
        isGenerating = false;
        updateFloatingIndicators();
    }
}

function ensureInlineLightboxListener() {
    if (inlineLightboxListenerBound) return;
    inlineLightboxListenerBound = true;
    document.addEventListener(
        'click',
        e => {
            const target = e.target;
            if (!target || typeof target.closest !== 'function') return;

            // 1. Inline action buttons (supports both .cig-* and SillyTavern DOMPurify .custom-cig-*)
            const regenImgBtn = target.closest('.cig-act-regen-img, .custom-cig-act-regen-img');
            const regenAllBtn = target.closest('.cig-act-regen-all, .custom-cig-act-regen-all');
            if (regenImgBtn || regenAllBtn) {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation?.();
                const btn = regenImgBtn || regenAllBtn;
                const cardEl = btn.closest('.cig-inline-card, .custom-cig-inline-card');
                const mesEl = btn.closest('.mes');
                const msgIdx = mesEl ? Number(mesEl.getAttribute('mesid')) : NaN;
                if (cardEl && Number.isInteger(msgIdx) && msgIdx >= 0) {
                    regenerateInlineCard(msgIdx, cardEl, regenAllBtn ? 'full' : 'image_only');
                }
                return;
            }

            // 2. Click inline generated image to open zoomable fullscreen lightbox
            const img = target.closest(
                'img.cig-inline-img, img.custom-cig-inline-img, .cig-inline-card img, .custom-cig-inline-card img',
            );
            if (!img) return;
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation?.();
            const src = img.getAttribute('src') || img.currentSrc || img.src;
            const alt = img.getAttribute('alt') || '';
            openImageLightbox(src, alt);
        },
        true,
    );
}

async function askInput(title, message, defaultValue = '') {
    const ctx = getCtx();
    if (ctx?.Popup?.show?.input) {
        return await ctx.Popup.show.input(title, message, defaultValue);
    }
    return window.prompt(`${title}\n${message}`, defaultValue);
}

async function askConfirm(title, message) {
    const ctx = getCtx();
    if (ctx?.Popup?.show?.confirm) {
        const res = await ctx.Popup.show.confirm(title, message);
        return res === ctx.POPUP_RESULT.AFFIRMATIVE;
    }
    return window.confirm(`${title}\n${message}`);
}

function pushHistory(entry) {
    const s = getSettings();
    const limit = Math.max(5, Math.min(200, Number(s.maxHistory) || 40));
    s.history.unshift({
        id: makeId('hist'),
        createdAt: Date.now(),
        ...entry,
    });
    if (s.history.length > limit) {
        s.history.length = limit;
    }
    saveSettings();
    renderGallery();
}

function syncMessageSwipe(message) {
    if (Array.isArray(message?.swipes) && typeof message.swipe_id === 'number' && message.swipe_id >= 0 && message.swipe_id < message.swipes.length) {
        message.swipes[message.swipe_id] = message.mes;
    }
}

/**
 * Append a generated image card inline into a message (used by Studio/Gallery manual insert).
 */
async function attachImageToMessage(messageIndex, imageUrl, caption = '') {
    const ctx = getCtx();
    if (!ctx?.chat || !Array.isArray(ctx.chat) || ctx.chat.length === 0) {
        notify('warning', '当前没有可插入的聊天记录，已保存在历史画廊中');
        return false;
    }

    const idx = Number.isInteger(messageIndex) && messageIndex >= 0 && messageIndex < ctx.chat.length
        ? messageIndex
        : ctx.chat.length - 1;
    const message = ctx.chat[idx];
    if (!message) return false;

    const cleanCaption = String(caption || 'Generated Image').replace(/[\[\]\r\n]+/g, ' ').slice(0, 120);
    const cardHtml = buildInlineImageCardHtml(imageUrl, cleanCaption);
    message.mes = `${message.mes || ''}\n\n${cardHtml}`;
    saveMessageSlotMeta(message, { url: imageUrl, finalPrompt: caption || '', sceneText: '', markerNote: cleanCaption });
    syncMessageSwipe(message);
    ctx.updateMessageBlock?.(idx, message, { rerenderMessage: true });
    await ctx.saveChat?.();
    return true;
}

function getActiveMarkerInjectionConfig() {
    const s = getSettings();
    const marker = String(s.markerToken || DEFAULT_MARKER_TOKEN).trim() || DEFAULT_MARKER_TOKEN;
    const rawTpl = String(s.injectTemplate || DEFAULT_INJECT_TEMPLATE).trim();
    const depth = normalizeInjectDepth(s.injectDepth, 0);
    const isAutoPostAI = s.autoTriggerMode === 'auto_post_ai';
    const active = Boolean(s.enabled && !isAutoPostAI && s.injectPromptToChat && rawTpl);
    const finalText = active ? renderInjectTemplate(rawTpl, marker) : '';
    return { active, isAutoPostAI, marker, finalText, depth };
}

/**
 * Sync the unique marker instruction into SillyTavern's prompt injection slot.
 */
function syncPromptInjection() {
    const cfg = getActiveMarkerInjectionConfig();
    const ctx = getCtx();
    const inChatType = ctx?.extension_prompt_types?.IN_CHAT ?? 1;
    const sysRole = ctx?.extension_prompt_roles?.SYSTEM ?? 0;

    if (typeof ctx?.setExtensionPrompt === 'function') {
        if (cfg.active) {
            ctx.setExtensionPrompt(
                INJECT_PROMPT_KEY,
                cfg.finalText,
                inChatType,
                cfg.depth,
                false,
                sysRole,
            );
        } else {
            ctx.setExtensionPrompt(INJECT_PROMPT_KEY, '', inChatType, cfg.depth, false, sysRole);
        }
    }

    const hintEl = document.getElementById('cig_st_marker_hint');
    if (hintEl) hintEl.textContent = cfg.marker;

    const statusEl = document.getElementById('cig_inject_status');
    if (statusEl) {
        if (cfg.isAutoPostAI) {
            statusEl.textContent = '触发模式：主模型生成后由 Tag生成AI 自动选位生图（无需主 AI 插标）';
        } else if (cfg.active) {
            statusEl.textContent = `主 AI 注入状态：已开启（四层必达 · depth=${cfg.depth} · 标记 ${cfg.marker}）`;
        } else {
            statusEl.textContent = '主 AI 注入状态：未开启（请勾选下方“启用插件”和“向主 AI 注入提示词”）';
        }
    }
    return cfg;
}

/**
 * SillyTavern manifest `generate_interceptor` hook: runs before every generation
 * to ensure the marker instruction is always synced into extension_prompts.
 */
globalThis.cigGenerateInterceptor = async function cigGenerateInterceptor(_chat, _contextSize, _abort, type) {
    if (type === 'quiet') return;
    try {
        syncPromptInjection();
    } catch (err) {
        console.warn('[CustomImageGen] generate_interceptor 同步注入失败：', err);
    }
};

async function loadPanelHtml() {
    // Prefer direct relative fetch so it works regardless of install folder name and avoids DOMPurify/Handlebars stripping
    const directCandidates = [
        new URL(`./panel.html?v=${EXT_VERSION}`, import.meta.url).href,
        new URL('./panel.html', import.meta.url).href,
    ];
    for (const url of directCandidates) {
        try {
            const res = await fetch(url, { cache: 'no-store' });
            if (res.ok) {
                const html = await res.text();
                if (html && html.includes('id="cig_fab"') && html.includes('id="cig_window"')) {
                    return html;
                }
            }
        } catch (err) {
            console.warn('[CustomImageGen] 直接读取 panel.html 失败：', url, err);
        }
    }

    const ctx = getCtx();
    if (typeof ctx?.renderExtensionTemplateAsync === 'function') {
        try {
            const html = await ctx.renderExtensionTemplateAsync(EXTENSION_FOLDER, 'panel', {});
            if (html && html.includes('id="cig_fab"')) {
                return html;
            }
        } catch (err) {
            console.warn('[CustomImageGen] renderExtensionTemplateAsync(panel) 失败：', err);
        }
    }

    throw new Error('未能加载 panel.html（请确认插件目录完整且已刷新页面）');
}

function ensureStylesLoaded() {
    const win = document.getElementById('cig_window');
    if (!win || typeof window.getComputedStyle !== 'function') return;
    const computed = window.getComputedStyle(win);
    const cssLoaded = computed.zIndex === '9010' && (!win.classList.contains('hidden') || computed.display === 'none');
    if (!cssLoaded && !document.getElementById('cig_force_style')) {
        const link = document.createElement('link');
        link.id = 'cig_force_style';
        link.rel = 'stylesheet';
        link.href = new URL(`./style.css?v=${EXT_VERSION}`, import.meta.url).href;
        document.head?.appendChild(link);
    }
}

function clampPosition(left, top, width, height, pad = 6) {
    const vv = window.visualViewport;
    const vw = vv?.width || window.innerWidth || document.documentElement?.clientWidth || 1280;
    const vh = vv?.height || window.innerHeight || document.documentElement?.clientHeight || 720;
    const maxLeft = Math.max(pad, vw - width - pad);
    const maxTop = Math.max(pad, vh - height - pad);
    return {
        left: Math.min(Math.max(pad, left), maxLeft),
        top: Math.min(Math.max(pad, top), maxTop),
    };
}

function syncFloatingBall() {
    const fab = document.getElementById('cig_fab');
    const win = document.getElementById('cig_window');
    if (!fab) return;
    const s = getSettings();

    // Sole entry: floating icon is always kept visible and above ST drawers
    fab.classList.remove('hidden');
    fab.style.display = 'flex';
    fab.style.position = 'fixed';
    fab.style.zIndex = '9000';
    fab.style.visibility = 'visible';
    fab.style.opacity = String(Math.min(1, Math.max(0.35, Number(s.floatingBallOpacity) || 0.92)));
    fab.classList.toggle('is-open', Boolean(win && !win.classList.contains('hidden')));

    const pos = s.floatingBallPos;
    if (pos && Number.isFinite(Number(pos.left)) && Number.isFinite(Number(pos.top))) {
        const { left, top } = clampPosition(Number(pos.left), Number(pos.top), 48, 48, 8);
        fab.style.left = `${left}px`;
        fab.style.top = `${top}px`;
        fab.style.right = 'auto';
        fab.style.bottom = 'auto';
    } else {
        fab.style.left = 'auto';
        fab.style.bottom = 'auto';
        fab.style.right = '12px';
        fab.style.top = '44%';
    }

    updateFloatingIndicators();
}

function updateFloatingIndicators(statusText = '') {
    const icon = document.getElementById('cig_fab_icon');
    const badge = document.getElementById('cig_fab_badge');
    const pill = document.getElementById('cig_win_status_pill');

    if (icon) {
        if (isGenerating) {
            icon.innerHTML = '<i class="fa-solid fa-spinner fa-spin" style="font-size:18px;color:#fff;"></i>';
        } else {
            icon.innerHTML = FAB_ICON_SVG;
        }
    }
    if (badge) {
        if (isGenerating) {
            badge.classList.remove('hidden');
            badge.classList.add('is-busy');
            badge.textContent = '…';
        } else if (unseenCount > 0) {
            badge.classList.remove('hidden', 'is-busy');
            badge.textContent = String(Math.min(99, unseenCount));
        } else {
            badge.classList.add('hidden');
            badge.classList.remove('is-busy');
            badge.textContent = '';
        }
    }
    if (pill) {
        if (isGenerating || statusText) {
            pill.classList.remove('hidden');
            pill.textContent = statusText || '生成中...';
        } else {
            pill.classList.add('hidden');
            pill.textContent = '';
        }
    }
}

function applyWindowGeometry() {
    const win = document.getElementById('cig_window');
    if (!win) return;
    const s = getSettings();
    const isMobile = window.innerWidth <= 680;

    win.classList.toggle('is-maximized', Boolean(s.floatingWinMaximized) && !isMobile);
    const maxIcon = document.querySelector('#cig_win_max_btn i');
    if (maxIcon) {
        maxIcon.className = s.floatingWinMaximized ? 'fa-solid fa-compress' : 'fa-solid fa-expand';
    }

    if (isMobile || s.floatingWinMaximized) return;

    const w = Math.min(window.innerWidth * 0.96, Math.max(340, Number(s.floatingWinSize?.width) || 720));
    const h = Math.min(window.innerHeight * 0.92, Math.max(380, Number(s.floatingWinSize?.height) || 660));
    win.style.width = `${Math.round(w)}px`;
    win.style.height = `${Math.round(h)}px`;

    let left;
    let top;
    if (s.floatingWinPos && Number.isFinite(s.floatingWinPos.left) && Number.isFinite(s.floatingWinPos.top)) {
        ({ left, top } = clampPosition(s.floatingWinPos.left, s.floatingWinPos.top, w, h, 8));
    } else {
        left = Math.max(8, Math.round((window.innerWidth - w) / 2));
        top = Math.max(8, Math.round((window.innerHeight - h) / 2));
    }
    win.style.left = `${left}px`;
    win.style.top = `${top}px`;
}

function resetFloatingPositions() {
    const s = getSettings();
    s.floatingBallPos = null;
    s.floatingWinPos = null;
    s.floatingWinSize = { width: 720, height: 660 };
    s.floatingWinMaximized = false;
    saveSettings();
    syncFloatingBall();
    applyWindowGeometry();
    notify('success', '已重置悬浮球与悬浮窗位置');
}

function switchTab(tabName) {
    const win = document.getElementById('cig_window');
    if (!win) return;
    const mapped = tabName === 'import' ? 'library' : tabName;
    const valid = new Set(['studio', 'library', 'presets', 'artists', 'gallery', 'settings']);
    const target = valid.has(mapped) ? mapped : 'studio';

    win.querySelectorAll('.cig-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === target);
    });
    win.querySelectorAll('.cig-tab-panel').forEach(panel => {
        panel.classList.toggle('active', panel.dataset.panel === target);
    });

    const s = getSettings();
    s.activeTab = target;
    saveSettings();

    if (target === 'gallery') renderGallery();
    if (target === 'library') renderSnippetList();
    if (target === 'presets') renderPresetPanel();
    if (target === 'artists') renderArtistStringPanel();
    if (target === 'studio') syncStudioDropdowns();
}

function switchSettingsSubTab(subName) {
    const win = document.getElementById('cig_window');
    if (!win) return;
    const valid = new Set(['inject', 'prompt_api', 'image_api', 'general']);
    const target = valid.has(subName) ? subName : 'inject';

    win.querySelectorAll('.cig-subtab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.subtab === target);
    });
    win.querySelectorAll('.cig-subtab-panel').forEach(panel => {
        panel.classList.toggle('active', panel.dataset.subpanel === target);
    });

    getSettings().activeSettingsSubTab = target;
    saveSettings();
}

function openFloatingWindow(opts = {}) {
    const win = document.getElementById('cig_window');
    if (!win) return;
    const s = getSettings();

    applyWindowGeometry();
    win.classList.remove('hidden');
    unseenCount = 0;
    syncFloatingBall();

    const targetTab = opts.tab || (opts.initialPrompt !== undefined ? 'studio' : s.activeTab || 'studio');
    switchTab(targetTab);

    if (opts.initialPrompt !== undefined) {
        document.getElementById('cig_st_prompt').value = opts.initialPrompt;
    }
    if (opts.initialNegative !== undefined) {
        document.getElementById('cig_st_neg').value = opts.initialNegative;
    }
    if (opts.width !== undefined) {
        document.getElementById('cig_st_w').value = alignTo16(opts.width, 1024);
    }
    if (opts.height !== undefined) {
        document.getElementById('cig_st_h').value = alignTo16(opts.height, 1024);
    }
    if (opts.applyAffixes !== undefined) {
        document.getElementById('cig_st_affix').checked = Boolean(opts.applyAffixes);
    }
}

function closeFloatingWindow() {
    const win = document.getElementById('cig_window');
    if (!win) return;
    win.classList.add('hidden');
    syncFloatingBall();
}

function toggleFloatingWindow() {
    const win = document.getElementById('cig_window');
    if (!win) return;
    if (win.classList.contains('hidden')) {
        openFloatingWindow();
    } else {
        closeFloatingWindow();
    }
}

function formatTokenCount(n) {
    return Number(n || 0).toLocaleString('en-US');
}

function updateLibraryTokenStatsUI() {
    const s = getSettings();
    const stats = computePromptLibraryTokenStats(s.promptSnippets);
    const libEnabled = s.autoIncludePromptLibrary !== false;

    const countEl = document.getElementById('cig_snippet_count');
    const enabledCountEl = document.getElementById('cig_snippet_enabled_count');
    const enabledTokEl = document.getElementById('cig_snippet_enabled_tokens');
    const injectTokEl = document.getElementById('cig_snippet_inject_tokens');
    const stLibBadge = document.getElementById('cig_st_lib_badge');

    if (countEl) countEl.textContent = String(stats.totalCount);
    if (enabledCountEl) enabledCountEl.textContent = String(stats.enabledCount);
    if (enabledTokEl) enabledTokEl.textContent = formatTokenCount(stats.enabledTotalTokens);
    if (injectTokEl) {
        injectTokEl.textContent = libEnabled ? formatTokenCount(stats.maxInjectTokens) : '0';
    }
    if (stLibBadge) {
        if (!libEnabled) {
            stLibBadge.textContent = '已关闭';
            stLibBadge.title = '当前未向Tag生成AI 发送提示词库';
        } else {
            stLibBadge.textContent = `已启 ${stats.enabledCount} 条 · 全量 ≈${formatTokenCount(stats.enabledTotalTokens)} tok`;
            stLibBadge.title = `开启的 ${stats.enabledCount} 条词库将 100% 全量发送给 Tag生成AI（约 ${formatTokenCount(stats.enabledTotalTokens)} tok）`;
        }
    }
    return stats;
}

function syncStudioDropdowns() {
    const s = getSettings();
    const apiSel = document.getElementById('cig_st_api');
    const presetSel = document.getElementById('cig_st_preset');

    if (apiSel) {
        const prev = apiSel.value || s.activeApiProfileId;
        apiSel.innerHTML = s.apiProfiles
            .map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
            .join('');
        apiSel.value = s.apiProfiles.some(p => p.id === prev) ? prev : s.apiProfiles[0].id;
    }

    if (presetSel) {
        const prev = presetSel.value || s.activePresetId;
        presetSel.innerHTML = s.promptPresets
            .map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
            .join('');
        presetSel.value = s.promptPresets.some(p => p.id === prev) ? prev : s.promptPresets[0].id;
    }

    const stLibToggle = document.getElementById('cig_st_use_library');
    const libEnabled = s.autoIncludePromptLibrary !== false;
    if (stLibToggle) stLibToggle.checked = libEnabled;
    updateLibraryTokenStatsUI();

    const artistEnableEl = document.getElementById('cig_st_artist_enable');
    const artistSel = document.getElementById('cig_st_artist_select');
    const artistPreview = document.getElementById('cig_st_artist_preview');
    const activeArtist = getActiveArtistString();
    if (artistEnableEl) {
        artistEnableEl.checked = Boolean(s.artistStringEnabled);
    }
    if (artistSel && Array.isArray(s.artistStrings)) {
        artistSel.innerHTML = s.artistStrings
            .map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`)
            .join('');
        artistSel.value = activeArtist.id;
    }
    if (artistPreview) {
        if (s.artistStringEnabled && activeArtist?.content?.trim()) {
            artistPreview.textContent = `已启用前置：${activeArtist.content.trim()}`;
        } else if (s.artistStringEnabled) {
            artistPreview.textContent = '已启用画师串，但当前选中条目内容为空';
        } else {
            artistPreview.textContent = '未启用画师串（启用后将自动加在生图提示词最前面）';
        }
    }
}

function renderApiPanel() {
    const s = getSettings();
    const sel = document.getElementById('cig_api_profile_select');
    if (!sel) return;

    sel.innerHTML = s.apiProfiles
        .map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
        .join('');
    const active = getActiveApiProfile();
    s.activeApiProfileId = active.id;
    sel.value = active.id;

    const type = API_TYPES.NOVELAI;
    document.getElementById('cig_api_type').value = type;
    document.getElementById('cig_api_url').value = active.baseUrl || '';
    document.getElementById('cig_api_key').value = active.apiKey || '';
    document.getElementById('cig_api_model').value = active.model || '';
    document.getElementById('cig_api_response_format').value = active.responseFormat ?? 'b64_json';
    document.getElementById('cig_api_width').value = active.width ?? 928;
    document.getElementById('cig_api_height').value = active.height ?? 1536;
    document.getElementById('cig_api_n').value = active.n ?? 1;
    document.getElementById('cig_api_steps').value = Math.max(4, Math.min(8, Number(active.steps) || 4));
    document.getElementById('cig_api_cfg').value = active.cfg ?? 3.0;
    document.getElementById('cig_api_seed').value = active.seed ?? -1;
    const seedVisible = document.getElementById('cig_api_seed_visible');
    if (seedVisible) seedVisible.value = active.seed ?? -1;
    document.getElementById('cig_api_sampler').value = active.sampler || '';
    document.getElementById('cig_api_timeout').value = active.timeoutSec ?? 120;
    document.getElementById('cig_api_method').value = active.method || 'POST';
    document.getElementById('cig_api_response_path').value = active.responsePath || '';
    document.getElementById('cig_api_headers_json').value = active.headersJson || '{}';
    document.getElementById('cig_api_body_template').value = active.bodyTemplate || '';
    document.getElementById('cig_api_extra_json').value = active.extraParamsJson || '{}';
    document.getElementById('cig_api_proxy').checked = Boolean(active.useCorsProxy);

    const naiSchedule = document.getElementById('cig_nai_noise_schedule');
    if (naiSchedule) naiSchedule.value = active.noiseSchedule || 'karras';
    const naiUc = document.getElementById('cig_nai_uc_preset');
    if (naiUc) naiUc.value = String(Number.isFinite(Number(active.ucPreset)) ? Number(active.ucPreset) : 3);
    const naiQuality = document.getElementById('cig_nai_quality_toggle');
    if (naiQuality) naiQuality.checked = Boolean(active.qualityToggle);
    const naiSm = document.getElementById('cig_nai_sm');
    if (naiSm) naiSm.checked = Boolean(active.sm);
    const naiSmDyn = document.getElementById('cig_nai_sm_dyn');
    if (naiSmDyn) naiSmDyn.checked = Boolean(active.smDyn);

    syncApiProtocolUI(type);
    syncStudioDropdowns();
}

function renderArtistStringPanel() {
    const s = getSettings();
    const sel = document.getElementById('cig_artist_select');
    if (!sel) return;
    const active = getActiveArtistString();
    s.activeArtistStringId = active.id;

    sel.innerHTML = s.artistStrings
        .map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`)
        .join('');
    sel.value = active.id;

    const enableEl = document.getElementById('cig_artist_enabled');
    if (enableEl) enableEl.checked = Boolean(s.artistStringEnabled);
    const nameEl = document.getElementById('cig_artist_name');
    if (nameEl) nameEl.value = active.name || '';
    const noteEl = document.getElementById('cig_artist_note');
    if (noteEl) noteEl.value = active.note || '';
    const contentEl = document.getElementById('cig_artist_content');
    if (contentEl) contentEl.value = active.content || '';
}

function renderPresetPanel() {
    const s = getSettings();
    const sel = document.getElementById('cig_preset_select');
    if (!sel) return;

    sel.innerHTML = s.promptPresets
        .map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
        .join('');
    const active = getActivePreset();
    s.activePresetId = active.id;
    sel.value = active.id;

    document.getElementById('cig_preset_category').value = active.category || '';
    document.getElementById('cig_preset_size').value = active.recommendedSize || '1024x1024';
    document.getElementById('cig_preset_raw_mode').checked = Boolean(active.rawMode);
    document.getElementById('cig_preset_prefix').value = active.prefix || '';
    document.getElementById('cig_preset_suffix').value = active.suffix || '';
    document.getElementById('cig_preset_negative').value = active.negativePrompt || '';
    document.getElementById('cig_preset_system').value = active.systemPrompt || '';
    renderArtistStringPanel();
    syncStudioDropdowns();
}

function renderSettingsPanels() {
    const s = getSettings();
    const papi = s.promptApi || DEFAULT_PROMPT_API;

    // Inject & Marker
    document.getElementById('cig_enabled').checked = Boolean(s.enabled);
    const triggerModeEl = document.getElementById('cig_auto_trigger_mode');
    if (triggerModeEl) {
        triggerModeEl.value = s.autoTriggerMode === 'auto_post_ai' ? 'auto_post_ai' : 'marker';
    }
    document.getElementById('cig_inject_prompt').checked = Boolean(s.injectPromptToChat);
    document.getElementById('cig_auto_detect').checked = Boolean(s.autoDetectTag);
    document.getElementById('cig_marker_token').value = s.markerToken || DEFAULT_MARKER_TOKEN;
    document.getElementById('cig_inject_depth').value = normalizeInjectDepth(s.injectDepth, 0);
    document.getElementById('cig_inject_template').value = s.injectTemplate || DEFAULT_INJECT_TEMPLATE;
    document.getElementById('cig_ctx_before').value = s.contextBeforeChars ?? 700;
    document.getElementById('cig_ctx_after').value = s.contextAfterChars ?? 220;
    document.getElementById('cig_max_per_msg').value = s.maxImagesPerMessage ?? 2;

    // Standalone Prompt API
    document.getElementById('cig_papi_mode').value = papi.mode || PROMPT_API_MODES.STANDALONE;
    document.getElementById('cig_papi_url').value = papi.baseUrl || '';
    document.getElementById('cig_papi_key').value = papi.apiKey || '';
    document.getElementById('cig_papi_model').value = papi.model || '';
    document.getElementById('cig_papi_timeout').value = papi.timeoutSec ?? 60;
    document.getElementById('cig_papi_temp').value = papi.temperature ?? 0.4;
    document.getElementById('cig_papi_max_tokens').value = papi.maxTokens ?? 1024;
    document.getElementById('cig_papi_headers').value = papi.headersJson || '{}';
    document.getElementById('cig_papi_proxy').checked = Boolean(papi.useCorsProxy);
    document.getElementById('cig_papi_standalone_block')?.classList.toggle('hidden', papi.mode !== PROMPT_API_MODES.STANDALONE);
    document.getElementById('cig_llm_use_ctx').checked = Boolean(s.llmUseChatContext);
    document.getElementById('cig_llm_ctx_count').value = s.llmContextMessages ?? 4;
    const useLibEl = document.getElementById('cig_llm_use_library');
    if (useLibEl) useLibEl.checked = s.autoIncludePromptLibrary !== false;
    const libTopToggle = document.getElementById('cig_lib_enable_all_llm');
    if (libTopToggle) libTopToggle.checked = s.autoIncludePromptLibrary !== false;

    // General
    document.getElementById('cig_fab_opacity').value = String(s.floatingBallOpacity ?? 0.92);
    const opLabel = document.getElementById('cig_fab_opacity_val');
    if (opLabel) opLabel.textContent = `${Math.round((Number(s.floatingBallOpacity) || 0.92) * 100)}%`;
    document.getElementById('cig_save_to_server').checked = Boolean(s.saveToServer);
    document.getElementById('cig_max_history').value = s.maxHistory ?? 40;

    switchSettingsSubTab(s.activeSettingsSubTab || 'inject');
}

const KNOWN_SNIPPET_CATS = new Set(['官方MOSS·规则', '官方MOSS·词库', '官方MOSS·示例', 'NSFW·词库', '动漫作品·角色Tag']);

function getFilteredSnippets() {
    const s = getSettings();
    const query = String(document.getElementById('cig_snippet_search')?.value || '').trim().toLowerCase();
    const catFilter = String(document.getElementById('cig_snippet_cat_filter')?.value || '').trim();
    return s.promptSnippets.filter(item => {
        if (catFilter === '__other__') {
            if (KNOWN_SNIPPET_CATS.has(item.category || '')) return false;
        } else if (catFilter) {
            if ((item.category || '') !== catFilter) return false;
        }
        if (!query) return true;
        return [item.title, item.category, item.prompt, ...(item.tags || [])]
            .join(' ')
            .toLowerCase()
            .includes(query);
    });
}

function updateLibraryCategoryPills() {
    const s = getSettings();
    const wrap = document.getElementById('cig_snippet_cat_pills');
    if (!wrap) return;
    const activeCat = String(document.getElementById('cig_snippet_cat_filter')?.value || '');
    const counts = { '': s.promptSnippets.length, '__other__': 0 };
    for (const c of KNOWN_SNIPPET_CATS) counts[c] = 0;
    for (const item of s.promptSnippets) {
        const cat = item?.category || '';
        if (KNOWN_SNIPPET_CATS.has(cat)) counts[cat] = (counts[cat] || 0) + 1;
        else counts.__other__++;
    }
    const labels = {
        '': '全部',
        '官方MOSS·规则': '官方规则',
        '官方MOSS·词库': '官方词库',
        '官方MOSS·示例': '官方示例',
        'NSFW·词库': 'NSFW词库',
        '动漫作品·角色Tag': '动漫/角色Tag',
        '__other__': '自定义',
    };
    wrap.querySelectorAll('.cig-pill').forEach(btn => {
        const cat = btn.dataset.cat ?? '';
        btn.classList.toggle('active', cat === activeCat);
        const base = labels[cat] || cat;
        btn.textContent = `${base} (${counts[cat] ?? 0})`;
    });
}

function renderSnippetList() {
    const s = getSettings();
    const listEl = document.getElementById('cig_snippet_list');
    const libTopToggle = document.getElementById('cig_lib_enable_all_llm');
    if (!listEl) return;

    if (libTopToggle) libTopToggle.checked = s.autoIncludePromptLibrary !== false;
    updateLibraryCategoryPills();
    const filtered = getFilteredSnippets();

    syncStudioDropdowns();

    if (filtered.length === 0) {
        listEl.innerHTML = `<div class="cig-hint" style="text-align:center;padding:16px;">暂无匹配的提示词库条目</div>`;
        return;
    }

    listEl.innerHTML = filtered
        .map(item => {
            const isEnabled = item.enabled !== false;
            const itemTokens = estimateTokenCount(`[${item.category || '词库'}] ${item.title || '参考条目'}\n${String(item.prompt || '').trim()}`);
            const customMark = item.customized ? `<span class="cig-snippet-badge cig-badge-edited" title="已手动修改，插件升级时不会覆盖">已改</span>` : '';
            return `
                <div class="cig-snippet-card${isEnabled ? '' : ' is-disabled'}" data-snip-id="${escapeHtml(item.id)}">
                    <div class="cig-snippet-header">
                        <span class="cig-snippet-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
                        <label class="cig-switch-label cig-snippet-switch" title="开启后将自动提供给Tag生成AI 参考复用">
                            <input type="checkbox" class="cig-switch-input" data-snip-toggle="1" ${isEnabled ? 'checked' : ''} />
                            <span class="cig-switch-track"></span>
                        </label>
                    </div>
                    <div class="cig-snippet-meta">
                        <span class="cig-snippet-tok" title="该词条发给Tag生成AI 的预估 Token 数">~${formatTokenCount(itemTokens)} tok</span>
                        ${customMark}
                        <span class="cig-snippet-badge">${escapeHtml(item.category || '自定义')}</span>
                    </div>
                    <div class="cig-snippet-text" title="双击可快速编辑">${escapeHtml(item.prompt)}</div>
                    <div class="cig-snippet-actions" style="justify-content:flex-end;">
                        <button type="button" class="menu_button cig-btn-sm" data-snip-act="edit" title="编辑标题、分类、标签与内容">
                            <i class="fa-solid fa-pen-to-square"></i> 编辑
                        </button>
                        <button type="button" class="menu_button cig-btn-sm" data-snip-act="copy" title="复制内容">
                            <i class="fa-solid fa-copy"></i> 复制
                        </button>
                        <button type="button" class="menu_button cig-btn-sm" data-snip-act="delete" title="删除该词条">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
            `;
        })
        .join('');
}

function updateSnippetEditorStats() {
    const statsEl = document.getElementById('cig_snip_ed_stats');
    if (!statsEl) return;
    const title = String(document.getElementById('cig_snip_ed_title')?.value || '').trim();
    const cat = String(document.getElementById('cig_snip_ed_cat')?.value || '自定义').trim();
    const prompt = String(document.getElementById('cig_snip_ed_prompt')?.value || '').trim();
    const tok = prompt ? estimateTokenCount(`[${cat || '词库'}] ${title || '参考条目'}\n${prompt}`) : 0;
    statsEl.textContent = `${prompt.length} 字 · ~${formatTokenCount(tok)} tok`;
}

function openSnippetEditor(snippetId = null) {
    const modal = document.getElementById('cig_snippet_editor_modal');
    if (!modal) return;
    const s = getSettings();
    const item = snippetId ? s.promptSnippets.find(x => x && x.id === snippetId) : null;
    const heading = document.getElementById('cig_snip_ed_heading');
    const idEl = document.getElementById('cig_snip_ed_id');
    const titleEl = document.getElementById('cig_snip_ed_title');
    const catEl = document.getElementById('cig_snip_ed_cat');
    const tagsEl = document.getElementById('cig_snip_ed_tags');
    const enabledEl = document.getElementById('cig_snip_ed_enabled');
    const promptEl = document.getElementById('cig_snip_ed_prompt');
    const resetBtn = document.getElementById('cig_snip_ed_reset');

    if (item) {
        if (heading) heading.innerHTML = `<i class="fa-solid fa-pen-to-square"></i> 编辑词条`;
        if (idEl) idEl.value = item.id;
        if (titleEl) titleEl.value = item.title || '';
        if (catEl) catEl.value = item.category || '自定义';
        if (tagsEl) tagsEl.value = Array.isArray(item.tags) ? item.tags.join(', ') : '';
        if (enabledEl) enabledEl.checked = item.enabled !== false;
        if (promptEl) promptEl.value = item.prompt || '';
        const hasBuiltinDef = DEFAULT_SNIPPETS.some(d => d && d.id === item.id);
        if (resetBtn) resetBtn.classList.toggle('hidden', !hasBuiltinDef);
    } else {
        const activeCat = String(document.getElementById('cig_snippet_cat_filter')?.value || '').trim();
        const defaultCat = activeCat && activeCat !== '__other__' ? activeCat : '自定义';
        if (heading) heading.innerHTML = `<i class="fa-solid fa-plus"></i> 新建提示词库条目`;
        if (idEl) idEl.value = '';
        if (titleEl) titleEl.value = '';
        if (catEl) catEl.value = defaultCat;
        if (tagsEl) tagsEl.value = '';
        if (enabledEl) enabledEl.checked = true;
        if (promptEl) promptEl.value = '';
        if (resetBtn) resetBtn.classList.add('hidden');
    }

    updateSnippetEditorStats();
    modal.classList.remove('hidden');
    setTimeout(() => titleEl?.focus?.(), 30);
}

function closeSnippetEditor() {
    document.getElementById('cig_snippet_editor_modal')?.classList.add('hidden');
}

function saveSnippetEditor() {
    const id = String(document.getElementById('cig_snip_ed_id')?.value || '').trim();
    const title = String(document.getElementById('cig_snip_ed_title')?.value || '').trim();
    const category = String(document.getElementById('cig_snip_ed_cat')?.value || '').trim() || '自定义';
    const rawTags = String(document.getElementById('cig_snip_ed_tags')?.value || '');
    const tags = rawTags
        .split(/[,，\s]+/)
        .map(t => t.trim())
        .filter(Boolean);
    const enabled = Boolean(document.getElementById('cig_snip_ed_enabled')?.checked);
    const prompt = String(document.getElementById('cig_snip_ed_prompt')?.value || '').trim();

    if (!title) {
        notify('warning', '请填写词条标题');
        document.getElementById('cig_snip_ed_title')?.focus?.();
        return;
    }
    if (!prompt) {
        notify('warning', '请填写提示词内容');
        document.getElementById('cig_snip_ed_prompt')?.focus?.();
        return;
    }

    const s = getSettings();
    if (id) {
        const existing = s.promptSnippets.find(x => x && x.id === id);
        if (existing) {
            existing.title = title;
            existing.category = category;
            existing.tags = tags;
            existing.enabled = enabled;
            existing.prompt = prompt;
            if (existing.source === 'builtin') {
                existing.customized = true;
            }
            saveSettings();
            closeSnippetEditor();
            renderSnippetList();
            notify('success', `已保存词条「${title}」`);
            return;
        }
    }

    const newItem = {
        id: makeId('snip'),
        title,
        category,
        tags,
        prompt,
        negativePrompt: '',
        createdAt: Date.now(),
        source: 'custom',
        origin: 'user',
        kind: category === 'NSFW·词库' ? 'nsfw' : 'custom',
        enabled,
    };
    s.promptSnippets.unshift(newItem);
    saveSettings();
    closeSnippetEditor();
    renderSnippetList();
    notify('success', `已新建词条「${title}」`);
}

function resetBuiltinSnippetInEditor() {
    const id = String(document.getElementById('cig_snip_ed_id')?.value || '').trim();
    if (!id) return;
    const def = DEFAULT_SNIPPETS.find(d => d && d.id === id);
    if (!def) return;
    const s = getSettings();
    const existing = s.promptSnippets.find(x => x && x.id === id);
    if (existing) {
        existing.title = def.title;
        existing.category = def.category;
        existing.tags = cloneData(def.tags || []);
        existing.prompt = def.prompt;
        existing.customized = false;
        saveSettings();
        openSnippetEditor(id);
        renderSnippetList();
        notify('success', `已恢复内置词条「${def.title}」为默认内容`);
    }
}

function formatGalleryTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function renderGallery() {
    const s = getSettings();
    const grid = document.getElementById('cig_gal_grid');
    const countEl = document.getElementById('cig_gal_count');
    const searchEl = document.getElementById('cig_gal_search');
    const layoutBar = document.getElementById('cig_gal_layout_bar');
    if (!grid) return;

    const layout = ['grid-2', 'grid-3', 'list'].includes(s.galleryLayout) ? s.galleryLayout : 'grid-2';
    grid.classList.remove('is-grid-2', 'is-grid-3', 'is-list');
    grid.classList.add(`is-${layout}`);
    layoutBar?.querySelectorAll('.cig-gal-layout-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.galLayout === layout);
    });

    const query = String(searchEl?.value || '').trim().toLowerCase();
    const filtered = s.history.filter(h => {
        if (!query) return true;
        return [h.prompt, h.presetName, h.profileName, h.size]
            .join(' ')
            .toLowerCase()
            .includes(query);
    });

    if (countEl) countEl.textContent = String(s.history.length);

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div class="cig-gal-empty">
                <i class="fa-regular fa-images"></i>
                <div>${s.history.length === 0 ? '暂无生图历史记录' : '没有匹配的生图记录'}</div>
                <div class="cig-hint">${s.history.length === 0 ? '在对话中触发配图或在「生图工坊」生成后会归档在这里' : '请尝试更换搜索关键词'}</div>
            </div>
        `;
        return;
    }

    const isList = layout === 'list';
    grid.innerHTML = filtered
        .map(h => {
            const timeStr = formatGalleryTime(h.createdAt);
            const sizeBadge = h.size ? `<span class="cig-gal-size-pill">${escapeHtml(h.size)}</span>` : '';
            return `
            <div class="cig-gallery-card" data-hist-id="${escapeHtml(h.id)}">
                <div class="cig-gal-thumb-wrap" data-hist-zoom="1" title="点击全屏放大查看">
                    <img src="${escapeHtml(h.url)}" alt="${escapeHtml(h.presetName || '')}" loading="lazy" />
                    ${sizeBadge}
                    <span class="cig-gal-zoom-badge" title="全屏放大"><i class="fa-solid fa-magnifying-glass-plus"></i></span>
                </div>
                <div class="cig-gallery-meta">
                    <div class="cig-gal-meta-head">
                        <span class="cig-gal-source-tag" title="${escapeHtml(h.presetName || '生图')}">${escapeHtml(h.presetName || '生图')}</span>
                        ${timeStr ? `<span class="cig-gal-time">${escapeHtml(timeStr)}</span>` : ''}
                    </div>
                    <div class="cig-gallery-prompt" title="${escapeHtml(h.prompt)}">${escapeHtml(h.prompt)}</div>
                    <div class="cig-gallery-actions">
                        <button type="button" class="menu_button cig-btn-sm" data-hist-act="insert" title="插入最新消息">
                            <i class="fa-solid fa-paper-plane"></i>${isList ? ' 插入' : ''}
                        </button>
                        <button type="button" class="menu_button cig-btn-sm" data-hist-act="reuse" title="载入工作台重画">
                            <i class="fa-solid fa-rotate-right"></i>${isList ? ' 重画' : ''}
                        </button>
                        <button type="button" class="menu_button cig-btn-sm" data-hist-act="copy" title="复制提示词">
                            <i class="fa-solid fa-copy"></i>${isList ? ' 复制' : ''}
                        </button>
                        <button type="button" class="menu_button cig-btn-sm" data-hist-act="download" title="下载图片">
                            <i class="fa-solid fa-download"></i>${isList ? ' 下载' : ''}
                        </button>
                        <button type="button" class="menu_button cig-btn-sm" data-hist-act="delete" title="删除记录">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
        })
        .join('');
}

function updateImportPreview(fileName = '') {
    const textarea = document.getElementById('cig_import_textarea');
    const splitMode = document.getElementById('cig_import_split_mode')?.value || 'auto';
    const previewEl = document.getElementById('cig_import_preview');
    if (!textarea || !previewEl) return null;

    const raw = textarea.value;
    if (!raw.trim()) {
        previewEl.classList.add('hidden');
        previewEl.innerHTML = '';
        lastParsedImport = null;
        return null;
    }

    const parsed = parseExternalPromptInput(raw, { fileName, splitMode });
    lastParsedImport = parsed;
    previewEl.classList.remove('hidden');
    previewEl.innerHTML = `
        <div><strong>解析结果：</strong>${escapeHtml(parsed.summary)}</div>
        ${parsed.recommendedSize ? `<div><strong>画布尺寸：</strong>${escapeHtml(parsed.recommendedSize)}</div>` : ''}
        ${parsed.warnings.map(w => `<div class="cig-preview-warn"><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHtml(w)}</div>`).join('')}
    `;
    return parsed;
}

function setupFabDragging() {
    const fab = document.getElementById('cig_fab');
    if (!fab) return;

    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;
    let moved = false;

    fab.addEventListener('pointerdown', e => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        pointerId = e.pointerId;
        fab.setPointerCapture(pointerId);
        const rect = fab.getBoundingClientRect();
        startX = e.clientX;
        startY = e.clientY;
        origLeft = rect.left;
        origTop = rect.top;
        moved = false;
    });

    fab.addEventListener('pointermove', e => {
        if (e.pointerId !== pointerId) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        moved = true;
        fab.classList.add('dragging');
        const { left, top } = clampPosition(origLeft + dx, origTop + dy, fab.offsetWidth || 50, fab.offsetHeight || 50, 8);
        fab.style.left = `${left}px`;
        fab.style.top = `${top}px`;
        fab.style.right = 'auto';
        fab.style.bottom = 'auto';
    });

    const endDrag = e => {
        if (e.pointerId !== pointerId) return;
        fab.releasePointerCapture?.(pointerId);
        pointerId = null;
        fab.classList.remove('dragging');
        if (moved) {
            const rect = fab.getBoundingClientRect();
            const s = getSettings();
            s.floatingBallPos = { left: Math.round(rect.left), top: Math.round(rect.top) };
            saveSettings();
        } else {
            toggleFloatingWindow();
        }
    };

    fab.addEventListener('pointerup', endDrag);
    fab.addEventListener('pointercancel', endDrag);
}

function setupWindowDraggingAndResize() {
    const win = document.getElementById('cig_window');
    const header = document.getElementById('cig_win_header');
    if (!win || !header) return;

    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;
    let moved = false;

    header.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const s = getSettings();
        if (s.floatingWinMaximized || window.innerWidth <= 680) return;

        pointerId = e.pointerId;
        header.setPointerCapture(pointerId);
        const rect = win.getBoundingClientRect();
        startX = e.clientX;
        startY = e.clientY;
        origLeft = rect.left;
        origTop = rect.top;
        moved = false;
    });

    header.addEventListener('pointermove', e => {
        if (e.pointerId !== pointerId) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        moved = true;
        const { left, top } = clampPosition(origLeft + dx, origTop + dy, win.offsetWidth, win.offsetHeight, 4);
        win.style.left = `${left}px`;
        win.style.top = `${top}px`;
    });

    const endDrag = e => {
        if (e.pointerId !== pointerId) return;
        header.releasePointerCapture?.(pointerId);
        pointerId = null;
        if (moved) {
            const rect = win.getBoundingClientRect();
            const s = getSettings();
            s.floatingWinPos = { left: Math.round(rect.left), top: Math.round(rect.top) };
            saveSettings();
        }
    };

    header.addEventListener('pointerup', endDrag);
    header.addEventListener('pointercancel', endDrag);

    header.addEventListener('dblclick', e => {
        if (e.target.closest('button')) return;
        const s = getSettings();
        s.floatingWinMaximized = !s.floatingWinMaximized;
        saveSettings();
        applyWindowGeometry();
    });

    if (typeof ResizeObserver === 'function') {
        let resizeTimer = null;
        const ro = new ResizeObserver(() => {
            const s = getSettings();
            if (win.classList.contains('hidden') || s.floatingWinMaximized || window.innerWidth <= 680) return;
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                const rect = win.getBoundingClientRect();
                if (rect.width >= 320 && rect.height >= 320) {
                    s.floatingWinSize = { width: Math.round(rect.width), height: Math.round(rect.height) };
                    saveSettings();
                }
            }, 250);
        });
        ro.observe(win);
    }

    window.addEventListener('resize', () => {
        syncFloatingBall();
        if (!win.classList.contains('hidden')) {
            applyWindowGeometry();
        }
    });

    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (win.classList.contains('hidden')) return;
        if (document.querySelector('dialog[open]')) return;
        closeFloatingWindow();
    });
}

function getHintNamesFromContext(message) {
    const ctx = getCtx();
    const names = [];
    if (message?.name) names.push(message.name);
    if (ctx?.name2) names.push(ctx.name2);
    if (ctx?.characters && ctx.characterId !== undefined && ctx.characters[ctx.characterId]?.name) {
        names.push(ctx.characters[ctx.characterId].name);
    }
    return [...new Set(names.filter(Boolean))];
}

function buildCardSourceText(card) {
    if (!card) return '';
    return [
        `角色名：${card.name || ''}`,
        card.description ? `描述：${card.description}` : '',
        card.personality ? `性格与设定：${card.personality}` : '',
        card.first_mes ? `开场白：${String(card.first_mes).slice(0, 800)}` : '',
    ].filter(Boolean).join('\n\n');
}

function getCurrentSingleCard() {
    const ctx = getCtx();
    if (!ctx || ctx.groupId) return null;
    const card = ctx.characters?.[ctx.characterId];
    return card?.name ? card : null;
}

function findProfileByName(profiles, name) {
    const target = String(name || '').trim().toLowerCase();
    if (!target || !Array.isArray(profiles)) return null;
    return profiles.find(p => String(p?.name || '').trim().toLowerCase() === target) || null;
}

function formatNowShort() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Automatically extract a character profile from the active single-character card
 * if no matching profile exists yet and the prompt API is configured.
 */
async function autoMaintainCharacterFromCard({ silentIfUnconfigured = true } = {}) {
    const s = getSettings();
    if (!s.enabled || !s.autoMaintainCharacterProfiles) return null;
    if (!isPromptApiConfigured(s)) {
        if (!silentIfUnconfigured) {
            notify('warning', '请先在「设置 → Tag生成 API」配置好 Key 或切换为复用酒馆主 LLM');
        }
        return null;
    }

    const card = getCurrentSingleCard();
    if (!card) return null;

    const existing = findProfileByName(s.characterProfiles, card.name)
        || matchCharacterProfiles(s.characterProfiles, '', [card.name])[0];
    if (existing) return existing;

    const cardKey = String(card.avatar || card.name);
    if (autoExtractingCards.has(cardKey)) return null;
    autoExtractingCards.add(cardKey);

    try {
        const sourceText = buildCardSourceText(card);
        if (!sourceText.trim()) return null;

        updateCharAutoStatus(`正在自动从角色卡「${card.name}」提取外貌与穿搭...`);
        const extracted = await extractCharacterProfileWithLLM({
            promptApi: s.promptApi,
            sourceText,
            targetName: card.name,
        });
        // Re-check in case user created it while awaiting LLM
        const recheck = findProfileByName(s.characterProfiles, card.name);
        if (recheck) return recheck;

        const profile = createCharacterProfile({
            name: extracted.name || card.name,
            appearance: extracted.appearance || '',
            features: extracted.features || '',
            outfit: extracted.outfit || '',
            negativeHints: extracted.negativeHints || '',
            outfits: extracted.outfit
                ? [{ id: makeId('outfit'), name: extracted.outfitName || '默认穿搭', description: extracted.outfit }]
                : [],
        });
        s.characterProfiles.push(profile);
        if (!activeCharacterId) activeCharacterId = profile.id;
        saveSettings();
        renderCharactersPanel();
        updateCharAutoStatus(`已于 ${formatNowShort()} 自动建档「${profile.name}」`);
        notify('info', `Tag生成 API 已自动为「${profile.name}」建立外貌与穿搭档案`);
        return profile;
    } catch (err) {
        console.warn('[CustomImageGen] 自动从角色卡建档失败：', err);
        updateCharAutoStatus(`自动建档失败：${err.message}`);
        return null;
    } finally {
        autoExtractingCards.delete(cardKey);
    }
}

/**
 * Automatically create/update matched character profiles from an AI message using the prompt API.
 */
async function autoUpdateCharactersFromMessage(messageIndex, message, { force = false, reason = 'auto' } = {}) {
    const s = getSettings();
    if (!force && (!s.enabled || !s.autoMaintainCharacterProfiles)) return false;
    if (!message || message.is_user || !message.mes) return false;
    if (!isPromptApiConfigured(s)) return false;

    const cleanText = String(message.mes)
        .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
        .replace(/<[^>]+>/g, '')
        .trim();
    if (!cleanText || cleanText.length < 15) return false;

    const lockKey = `${messageIndex}`;
    if (updatingCharMessages.has(lockKey)) return false;
    updatingCharMessages.add(lockKey);

    try {
        const hintNames = getHintNamesFromContext(message);
        let targets = matchCharacterProfiles(s.characterProfiles, cleanText, hintNames).slice(0, 2);

        // If no existing profile matches and we're in a single-character card chat, create one first
        if (targets.length === 0) {
            const card = getCurrentSingleCard();
            if (card) {
                const created = await autoMaintainCharacterFromCard({ silentIfUnconfigured: true });
                if (created) {
                    targets = [created];
                } else {
                    const sourceText = `${buildCardSourceText(card)}\n\n【最新剧情正文】\n${cleanText.slice(0, 2400)}`;
                    const extracted = await extractCharacterProfileWithLLM({
                        promptApi: s.promptApi,
                        sourceText,
                        targetName: card.name,
                    });
                    const profile = createCharacterProfile({
                        name: extracted.name || card.name,
                        appearance: extracted.appearance || '',
                        features: extracted.features || '',
                        outfit: extracted.outfit || '',
                        negativeHints: extracted.negativeHints || '',
                        outfits: extracted.outfit
                            ? [{ id: makeId('outfit'), name: extracted.outfitName || '默认穿搭', description: extracted.outfit }]
                            : [],
                    });
                    s.characterProfiles.push(profile);
                    if (!activeCharacterId) activeCharacterId = profile.id;
                    saveSettings();
                    renderCharactersPanel();
                    updateCharAutoStatus(`已于 ${formatNowShort()} 自动建档「${profile.name}」`);
                    return true;
                }
            }
        }

        if (targets.length === 0) return false;

        let anyChanged = false;
        const summaryParts = [];
        for (const profile of targets) {
            const extracted = await extractCharacterProfileWithLLM({
                promptApi: s.promptApi,
                sourceText: cleanText.slice(0, 3200),
                targetName: profile.name,
                existingProfile: profile,
            });
            const res = applyExtractedCharacterUpdate(profile, extracted, {
                createNewOnChange: true,
                forceUpdateOutfit: reason === 'manual',
            });
            if (res.changed) {
                anyChanged = true;
                if (res.outfitAdded) {
                    summaryParts.push(`「${profile.name}」新增穿搭`);
                } else if (res.outfitSwitched) {
                    summaryParts.push(`「${profile.name}」切换穿搭`);
                } else {
                    summaryParts.push(`「${profile.name}」更新外貌/穿搭`);
                }
            }
        }

        if (anyChanged) {
            saveSettings();
            renderCharactersPanel();
            const summary = summaryParts.join('、');
            updateCharAutoStatus(`已于 ${formatNowShort()} 自动维护：${summary}`);
            notify('info', `角色档案已自动更新：${summary}`);
        } else {
            updateCharAutoStatus(`已于 ${formatNowShort()} 检测正文，外貌与穿搭无新变化`);
        }
        return anyChanged;
    } catch (err) {
        console.warn('[CustomImageGen] 自动更新角色档案失败：', err);
        updateCharAutoStatus(`自动更新失败：${err.message}`);
        return false;
    } finally {
        updatingCharMessages.delete(lockKey);
    }
}

/**
 * Core automated pipeline:
 * Detect unique markers in message -> extract surrounding prose -> auto-update character profile
 * -> call plugin prompt LLM API -> call image generation API -> replace marker in-place inside prose.
 * @param {number} messageIndex
 * @param {{ forceManual?: boolean }} [opts]
 */
/**
 * Post-AI auto-spot mode: after the main model finishes generating a reply, send the full
 * numbered prose to Tag生成AI to pick the single highest-priority paragraph and generate the
 * image prompt, then insert the loading/image card right beneath that chosen paragraph.
 * @param {number} messageIndex
 * @param {{ forceManual?: boolean }} [opts]
 */
async function processMessageAutoPostAI(messageIndex, opts = {}) {
    const s = getSettings();
    const ctx = getCtx();
    const message = ctx?.chat?.[messageIndex];
    if (!message || message.is_user || !message.mes) return 0;
    if (processingMessages.has(messageIndex)) return 0;

    // Avoid duplicating auto-generated images if this message already has an inline card (unless manually forced)
    if (!opts.forceManual && findInlineCardRanges(message.mes).length > 0) {
        return 0;
    }

    const markerToken = String(s.markerToken || DEFAULT_MARKER_TOKEN).trim();
    const { paragraphs, numberedText } = extractNumberedParagraphs(message.mes, markerToken);
    if (!paragraphs.length || !numberedText) {
        if (opts.forceManual) {
            notify('info', '最新回复中未提取到可配图的正文段落');
        }
        return 0;
    }

    processingMessages.add(messageIndex);
    isGenerating = true;
    const profile = getActiveApiProfile();
    const preset = getActivePreset();
    const rawSz = parseSize(preset.recommendedSize, profile.width, profile.height);
    const sz = normalizeLatentDimensions(rawSz.width, rawSz.height);

    let placeholderHtml = '';
    let activePlaceholderId = '';
    let finalPrompt = '';
    let focusLabelText = '';
    try {
        updateFloatingIndicators('Tag生成AI 选位写词中...');
        notify('info', '主模型生成完成，正在将完整正文发给 Tag生成AI 挑选最佳位置并撰写提示词...');

        const picked = await selectSpotAndEnhancePromptWithLLM({
            promptApi: s.promptApi,
            numberedText,
            promptSnippets: s.promptSnippets,
            autoIncludePromptLibrary: s.autoIncludePromptLibrary !== false,
            systemPrompt: preset.systemPrompt,
            useChatContext: s.llmUseChatContext,
            contextMessages: s.llmContextMessages,
            messageIndex,
        });

        if (!picked?.prompt) {
            throw new Error('Tag生成AI 未返回有效的生图提示词');
        }

        const { insertPos, chosenParagraph } = resolveAutoInsertOffset(message.mes, paragraphs, {
            paragraphIndex: picked.paragraphIndex,
            anchor: picked.anchor,
        });
        focusLabelText = picked.focus || (chosenParagraph ? `第 ${chosenParagraph.index} 段` : '');

        finalPrompt = buildFinalPrompt(picked.prompt, preset, {
            ...getActiveArtistStringOptions(),
        });
        const finalNeg = preset.negativePrompt || '';

        const placeholderId = `cig_load_${Date.now().toString(36)}_auto`;
        const focusDisplay = focusLabelText ? `：${focusLabelText.slice(0, 22)}` : '';
        placeholderHtml = buildInlineLoadingCardHtml(placeholderId, `正在生成配图${focusDisplay}...`);
        activePlaceholderId = placeholderId;

        // Insert loading card right below the chosen paragraph in-place
        message.mes = `${message.mes.slice(0, insertPos)}\n\n${placeholderHtml}\n\n${message.mes.slice(insertPos)}`;
        syncMessageSwipe(message);
        ctx.updateMessageBlock?.(messageIndex, message, { rerenderMessage: true });

        updateFloatingIndicators('自动生图中...');
        const result = await generateImage({
            profile,
            prompt: finalPrompt,
            negativePrompt: finalNeg,
            width: sz.width,
            height: sz.height,
            n: 1,
        });

        const savedUrl = await persistImageToServer(result.images[0], s.saveToServer);
        const cleanAlt = (focusLabelText || finalPrompt).replace(/[\[\]\r\n]+/g, ' ').slice(0, 80);
        const cardHtml = buildInlineImageCardHtml(savedUrl, cleanAlt);
        const fullProse = paragraphs.map(p => p.text).join('\n\n');

        commitInlineCardUpdate(messageIndex, message, {
            placeholderHtml,
            slotId: activePlaceholderId,
            cardHtml,
            fallbackToEnd: true,
            displayImageUrl: savedUrl,
            displayAlt: cleanAlt,
            slotMeta: {
                url: savedUrl,
                finalPrompt,
                sceneText: fullProse,
                markerNote: focusLabelText,
                width: result.request?.meta?.width ?? sz.width,
                height: result.request?.meta?.height ?? sz.height,
            },
        });

        pushHistory({
            url: savedUrl,
            prompt: finalPrompt,
            negativePrompt: finalNeg,
            presetName: `${preset.name} (自动选位)`,
            profileName: profile.name,
            size: `${result.request?.meta?.width ?? sz.width}x${result.request?.meta?.height ?? sz.height}`,
        });

        await ctx?.saveChat?.();

        const win = document.getElementById('cig_window');
        if (win?.classList.contains('hidden')) {
            unseenCount++;
        }
        notify('success', `已由 Tag生成AI 自动选位（${focusLabelText || '最佳段落'}）并插入配图`);
        return 1;
    } catch (err) {
        if (placeholderHtml) {
            const errMsg = err?.message || String(err);
            const errHtml = buildInlineErrorCardHtml(errMsg);
            commitInlineCardUpdate(messageIndex, message, {
                placeholderHtml,
                slotId: activePlaceholderId,
                cardHtml: errHtml,
                fallbackToEnd: false,
                errMsg,
                slotMeta: {
                    url: '',
                    finalPrompt,
                    sceneText: paragraphs.map(p => p.text).join('\n\n'),
                    markerNote: focusLabelText,
                    width: sz.width,
                    height: sz.height,
                },
            });
            await ctx?.saveChat?.();
        }
        console.error('[CustomImageGen] 自动选位生图失败：', err);
        notify('error', `自动选位生图失败：${err.message}`);
        return 0;
    } finally {
        processingMessages.delete(messageIndex);
        isGenerating = false;
        updateFloatingIndicators();
    }
}

async function processMessageMarkers(messageIndex, opts = {}) {
    const s = getSettings();
    if (!opts.forceManual && (!s.enabled || !s.autoDetectTag)) return 0;

    // Route to Post-AI Auto-Spot mode when configured
    if (s.autoTriggerMode === 'auto_post_ai') {
        return await processMessageAutoPostAI(messageIndex, opts);
    }

    const ctx = getCtx();
    const message = ctx?.chat?.[messageIndex];
    if (!message || message.is_user || !message.mes) return 0;
    if (processingMessages.has(messageIndex)) return 0;

    const markerToken = String(s.markerToken || DEFAULT_MARKER_TOKEN).trim();
    const initialMarkers = findImageMarkers(message.mes, markerToken);
    if (initialMarkers.length === 0) {
        if (opts.forceManual) {
            notify('info', `最新回复中未检测到标记 ${markerToken}`);
        }
        return 0;
    }

    processingMessages.add(messageIndex);
    isGenerating = true;
    const maxCount = Math.max(1, Math.min(5, Number(s.maxImagesPerMessage) || 2));
    const totalToProcess = Math.min(initialMarkers.length, maxCount);
    const profile = getActiveApiProfile();
    const preset = getActivePreset();
    const rawSz = parseSize(preset.recommendedSize, profile.width, profile.height);
    const sz = normalizeLatentDimensions(rawSz.width, rawSz.height);
    let generatedCount = 0;

    try {
        for (let i = 0; i < totalToProcess; i++) {
            const currentMarkers = findImageMarkers(message.mes, markerToken);
            if (currentMarkers.length === 0) break;
            const target = currentMarkers[0];

            const sceneText = extractContextAroundMarker(
                message.mes,
                target.start,
                target.end,
                s.contextBeforeChars ?? 8000,
                s.contextAfterChars ?? 8000,
                markerToken,
            );

            // Immediately replace marker in-place with a styled loading card so the user sees live progress right at the marker position
            const placeholderId = `cig_load_${Date.now().toString(36)}_${i}`;
            const focusLabel = target.note ? `：${target.note.slice(0, 22)}` : '';
            const placeholderHtml = buildInlineLoadingCardHtml(placeholderId, `正在生成配图${focusLabel}...`);
            message.mes = replaceMarkerRange(message.mes, target.start, target.end, `\n\n${placeholderHtml}\n\n`);
            syncMessageSwipe(message);
            ctx.updateMessageBlock?.(messageIndex, message, { rerenderMessage: true });

            let finalPrompt = '';
            try {
                updateFloatingIndicators(`识标 ${i + 1}/${totalToProcess}...`);
                notify('info', `检测到标记，正在调用 Tag生成AI 撰写提示词 (${i + 1}/${totalToProcess})...`);

                const craftedPrompt = await enhancePromptWithLLM({
                    promptApi: s.promptApi,
                    sourceText: sceneText,
                    markerNote: target.note,
                    promptSnippets: s.promptSnippets,
                    autoIncludePromptLibrary: s.autoIncludePromptLibrary !== false,
                    presetCategory: preset.category || '',
                    systemPrompt: preset.systemPrompt,
                    useChatContext: s.llmUseChatContext,
                    contextMessages: s.llmContextMessages,
                    messageIndex,
                });

                finalPrompt = buildFinalPrompt(craftedPrompt, preset, {
                    ...getActiveArtistStringOptions(),
                });
                const finalNeg = preset.negativePrompt || '';

                updateFloatingIndicators(`生图 ${i + 1}/${totalToProcess}...`);
                const result = await generateImage({
                    profile,
                    prompt: finalPrompt,
                    negativePrompt: finalNeg,
                    width: sz.width,
                    height: sz.height,
                    n: 1,
                });

                const savedUrl = await persistImageToServer(result.images[0], s.saveToServer);
                const cleanAlt = (target.note || finalPrompt).replace(/[\[\]\r\n]+/g, ' ').slice(0, 80);
                const cardHtml = buildInlineImageCardHtml(savedUrl, cleanAlt);

                commitInlineCardUpdate(messageIndex, message, {
                    placeholderHtml,
                    slotId: placeholderId,
                    cardHtml,
                    fallbackToEnd: true,
                    displayImageUrl: savedUrl,
                    displayAlt: cleanAlt,
                    slotMeta: {
                        url: savedUrl,
                        finalPrompt,
                        sceneText,
                        markerNote: target.note || '',
                        width: result.request?.meta?.width ?? sz.width,
                        height: result.request?.meta?.height ?? sz.height,
                    },
                });

                pushHistory({
                    url: savedUrl,
                    prompt: finalPrompt,
                    negativePrompt: finalNeg,
                    presetName: `${preset.name} (自动)`,
                    profileName: profile.name,
                    size: `${result.request?.meta?.width ?? sz.width}x${result.request?.meta?.height ?? sz.height}`,
                });

                await ctx?.saveChat?.();

                generatedCount++;
                const win = document.getElementById('cig_window');
                if (win?.classList.contains('hidden')) {
                    unseenCount++;
                }
            } catch (stepErr) {
                const errMsg = stepErr?.message || String(stepErr);
                const errHtml = buildInlineErrorCardHtml(errMsg);
                commitInlineCardUpdate(messageIndex, message, {
                    placeholderHtml,
                    slotId: placeholderId,
                    cardHtml: errHtml,
                    fallbackToEnd: false,
                    errMsg,
                    slotMeta: {
                        url: '',
                        finalPrompt,
                        sceneText,
                        markerNote: target.note || '',
                        width: sz.width,
                        height: sz.height,
                    },
                });
                await ctx?.saveChat?.();
                throw stepErr;
            }
        }

        if (generatedCount > 0) {
            notify('success', `已完成 ${generatedCount} 张配图并原地替换`);
        }
        return generatedCount;
    } catch (err) {
        console.error('[CustomImageGen] 自动识标生图失败：', err);
        notify('error', `自动识标生图失败：${err.message}`);
        return generatedCount;
    } finally {
        processingMessages.delete(messageIndex);
        isGenerating = false;
        updateFloatingIndicators();
    }
}

async function runStudioGeneration() {
    const genBtn = document.getElementById('cig_st_gen_btn');
    const cancelBtn = document.getElementById('cig_st_cancel_btn');
    const preview = document.getElementById('cig_st_preview');
    const statusEl = document.getElementById('cig_st_status');
    const rawInput = document.getElementById('cig_st_prompt').value.trim();

    if (!rawInput) {
        notify('warning', '请先填写正向提示词');
        return;
    }
    if (isGenerating) {
        notify('warning', '当前已有生图任务正在运行（Latent.moe 单账号并发限制为 1），请等待完成后再试');
        return;
    }

    const s = getSettings();
    const profile = s.apiProfiles.find(x => x.id === document.getElementById('cig_st_api').value) || getActiveApiProfile();
    const preset = s.promptPresets.find(x => x.id === document.getElementById('cig_st_preset').value) || getActivePreset();
    const finalPrompt = buildFinalPrompt(rawInput, preset, {
        applyAffixes: document.getElementById('cig_st_affix').checked,
        ...getActiveArtistStringOptions(),
    });
    const finalNeg = document.getElementById('cig_st_neg').value.trim();
    const dim = normalizeLatentDimensions(
        document.getElementById('cig_st_w').value,
        document.getElementById('cig_st_h').value,
    );
    const width = dim.width;
    const height = dim.height;
    const n = 1;

    activeAbortController = new AbortController();
    isGenerating = true;
    updateFloatingIndicators('生图中...');
    genBtn.disabled = true;
    cancelBtn.classList.remove('hidden');
    preview.innerHTML = `<span class="cig-hint"><i class="fa-solid fa-spinner fa-spin"></i> 正在调用 ${escapeHtml(profile.name)} 生成图片...</span>`;
    statusEl.textContent = '请求中...';

    try {
        const result = await generateImage({
            profile,
            prompt: finalPrompt,
            negativePrompt: finalNeg,
            width,
            height,
            n,
            signal: activeAbortController.signal,
        });

        if (result.request?.meta?.promptTruncated) {
            notify('warning', '提示词超过 Latent.moe 2000 字符上限，已自动截断后提交');
        }
        const savedUrls = [];
        for (const img of result.images) {
            const saved = await persistImageToServer(img, s.saveToServer);
            savedUrls.push(saved);
            pushHistory({
                url: saved,
                prompt: finalPrompt,
                negativePrompt: finalNeg,
                presetName: preset.name,
                profileName: profile.name,
                size: `${result.request?.meta?.width ?? width}x${result.request?.meta?.height ?? height}`,
            });
        }

        preview.innerHTML = `
            <div class="cig-studio-images">
                ${savedUrls.map((url, i) => `
                    <div class="cig-studio-img-wrap" data-img-idx="${i}">
                        <img src="${escapeHtml(url)}" alt="Generated ${i + 1}" />
                        <div class="cig-row cig-row-wrap">
                            <button type="button" class="menu_button cig-btn-sm" data-img-act="insert">
                                <i class="fa-solid fa-paper-plane"></i> 插入最新消息
                            </button>
                            <button type="button" class="menu_button cig-btn-sm" data-img-act="download">
                                <i class="fa-solid fa-download"></i> 下载
                            </button>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;

        preview.querySelectorAll('.cig-studio-img-wrap').forEach(wrap => {
            const idx = Number(wrap.dataset.imgIdx);
            const url = savedUrls[idx];
            wrap.querySelector('img').addEventListener('click', () => openImageLightbox(url, finalPrompt));
            wrap.querySelector('[data-img-act="insert"]').addEventListener('click', async () => {
                const ok = await attachImageToMessage(getCtx()?.chat?.length - 1, url, finalPrompt.slice(0, 80));
                if (ok) notify('success', '已插入最新消息');
            });
            wrap.querySelector('[data-img-act="download"]').addEventListener('click', () => {
                downloadImage(url, `cig_${Date.now()}_${idx + 1}.png`);
            });
        });

        const win = document.getElementById('cig_window');
        if (win?.classList.contains('hidden')) {
            unseenCount += savedUrls.length;
        }
        statusEl.textContent = `生成完成：共 ${savedUrls.length} 张`;
        notify('success', `生成完成，共 ${savedUrls.length} 张`);
    } catch (err) {
        preview.innerHTML = `<span class="cig-preview-warn">生成失败：${escapeHtml(err.message)}</span>`;
        statusEl.textContent = '失败';
        if (err.name !== 'AbortError') {
            notify('error', `生图失败：${err.message}`);
        }
    } finally {
        activeAbortController = null;
        isGenerating = false;
        updateFloatingIndicators();
        genBtn.disabled = false;
        cancelBtn.classList.add('hidden');
    }
}

async function handleImportedFiles(files) {
    const textarea = document.getElementById('cig_import_textarea');
    if (files.length === 1) {
        const file = files[0];
        const text = await file.text();
        textarea.value = text;
        updateImportPreview(file.name);
        notify('info', `已读取文件：${file.name}（请选择下方导入方式）`);
        return;
    }

    const s = getSettings();
    let totalPresets = 0;
    let totalSnippets = 0;
    const splitMode = document.getElementById('cig_import_split_mode')?.value || 'auto';

    for (const file of files) {
        const text = await file.text();
        const parsed = parseExternalPromptInput(text, { fileName: file.name, splitMode });
        if (parsed.presets.length > 0) {
            s.promptPresets.push(...parsed.presets);
            totalPresets += parsed.presets.length;
        }
        if (parsed.snippets.length > 0) {
            s.promptSnippets.unshift(...parsed.snippets);
            totalSnippets += parsed.snippets.length;
        }
    }

    saveSettings();
    renderPresetPanel();
    renderSnippetList();
    notify('success', `批量导入完成：${totalPresets} 个预设，${totalSnippets} 条片段`);
}

function bindPanelEvents() {
    const win = document.getElementById('cig_window');
    if (!win) return;

    // Defensively prevent outer dialog container from ever scrolling off-screen (e.g. WebView focus-scroll on hidden inputs)
    win.addEventListener('scroll', () => {
        if (win.scrollTop !== 0) win.scrollTop = 0;
        if (win.scrollLeft !== 0) win.scrollLeft = 0;
    });

    // Window controls
    document.getElementById('cig_win_min_btn').addEventListener('click', () => closeFloatingWindow());
    document.getElementById('cig_win_close_btn').addEventListener('click', () => closeFloatingWindow());
    document.getElementById('cig_win_max_btn').addEventListener('click', () => {
        const s = getSettings();
        s.floatingWinMaximized = !s.floatingWinMaximized;
        saveSettings();
        applyWindowGeometry();
    });

    // Primary tabs
    win.querySelectorAll('.cig-tab').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Settings sub-tabs
    win.querySelectorAll('.cig-subtab').forEach(btn => {
        btn.addEventListener('click', () => switchSettingsSubTab(btn.dataset.subtab));
    });

    // ---- Studio events ----
    document.getElementById('cig_st_goto_library')?.addEventListener('click', () => switchTab('library'));
    document.getElementById('cig_st_goto_artist')?.addEventListener('click', () => switchTab('artists'));
    document.getElementById('cig_st_use_library')?.addEventListener('change', e => {
        const enabled = Boolean(e.target.checked);
        getSettings().autoIncludePromptLibrary = enabled;
        const libTop = document.getElementById('cig_lib_enable_all_llm');
        if (libTop) libTop.checked = enabled;
        const setToggle = document.getElementById('cig_llm_use_library');
        if (setToggle) setToggle.checked = enabled;
        saveSettings();
        syncStudioDropdowns();
    });
    document.getElementById('cig_st_artist_enable')?.addEventListener('change', e => {
        getSettings().artistStringEnabled = Boolean(e.target.checked);
        saveSettings();
        renderArtistStringPanel();
        syncStudioDropdowns();
    });
    document.getElementById('cig_st_artist_select')?.addEventListener('change', e => {
        getSettings().activeArtistStringId = e.target.value;
        saveSettings();
        renderArtistStringPanel();
        syncStudioDropdowns();
    });
    document.getElementById('cig_st_scan_btn').addEventListener('click', async () => {
        const ctx = getCtx();
        if (!ctx?.chat?.length) {
            notify('warning', '当前没有聊天记录');
            return;
        }
        let targetIdx = ctx.chat.length - 1;
        while (targetIdx >= 0 && ctx.chat[targetIdx]?.is_user) {
            targetIdx--;
        }
        if (targetIdx < 0) {
            notify('warning', '未找到 AI 回复消息');
            return;
        }
        await processMessageMarkers(targetIdx, { forceManual: true });
    });

    win.querySelectorAll('button[data-st-size]').forEach(btn => {
        btn.addEventListener('click', () => {
            const { width, height } = parseSize(btn.dataset.stSize);
            document.getElementById('cig_st_w').value = width;
            document.getElementById('cig_st_h').value = height;
        });
    });

    document.getElementById('cig_st_api').addEventListener('change', e => {
        getSettings().activeApiProfileId = e.target.value;
        saveSettings();
        renderApiPanel();
    });
    document.getElementById('cig_st_preset').addEventListener('change', e => {
        const s = getSettings();
        s.activePresetId = e.target.value;
        saveSettings();
        renderPresetPanel();
        applyPresetDefaultsToStudio(getActivePreset());
    });
    document.getElementById('cig_st_clear_btn').addEventListener('click', () => {
        document.getElementById('cig_st_prompt').value = '';
        document.getElementById('cig_st_status').textContent = '';
    });
    document.getElementById('cig_st_save_snip_btn').addEventListener('click', async () => {
        const promptText = document.getElementById('cig_st_prompt').value.trim();
        if (!promptText) {
            notify('warning', '请先输入提示词');
            return;
        }
        const title = await askInput('保存为片段', '请输入片段标题：', promptText.slice(0, 24));
        if (!title?.trim()) return;
        const s = getSettings();
        s.promptSnippets.unshift({
            id: makeId('snip'),
            title: title.trim(),
            category: '工作台保存',
            tags: ['自定义'],
            prompt: promptText,
            negativePrompt: document.getElementById('cig_st_neg').value.trim(),
            source: 'manual',
            createdAt: Date.now(),
        });
        saveSettings();
        renderSnippetList();
        notify('success', '已保存到片段库');
    });

    document.getElementById('cig_st_llm_btn').addEventListener('click', async () => {
        const btn = document.getElementById('cig_st_llm_btn');
        const statusEl = document.getElementById('cig_st_status');
        const s = getSettings();
        const preset = s.promptPresets.find(x => x.id === document.getElementById('cig_st_preset').value) || getActivePreset();

        btn.disabled = true;
        isGenerating = true;
        updateFloatingIndicators('识文生词...');
        statusEl.textContent = '正在调用 Tag生成 API...';
        try {
            const expanded = await enhancePromptWithLLM({
                promptApi: s.promptApi,
                sourceText: document.getElementById('cig_st_prompt').value,
                promptSnippets: s.promptSnippets,
                autoIncludePromptLibrary: s.autoIncludePromptLibrary !== false,
                presetCategory: preset.category || '',
                systemPrompt: preset.systemPrompt,
                useChatContext: s.llmUseChatContext,
                contextMessages: s.llmContextMessages,
            });
            document.getElementById('cig_st_prompt').value = expanded;
            statusEl.textContent = `识文生词完成（${expanded.length} 字符）`;
        } catch (err) {
            statusEl.textContent = `失败：${err.message}`;
            notify('error', `识文生词失败：${err.message}`);
        } finally {
            isGenerating = false;
            updateFloatingIndicators();
            btn.disabled = false;
        }
    });

    document.getElementById('cig_st_cancel_btn').addEventListener('click', () => {
        activeAbortController?.abort();
    });
    document.getElementById('cig_st_gen_btn').addEventListener('click', () => runStudioGeneration());

    // ---- Gallery events ----
    document.getElementById('cig_gal_search').addEventListener('input', () => renderGallery());
    document.getElementById('cig_gal_layout_bar')?.addEventListener('click', e => {
        const btn = e.target.closest('button[data-gal-layout]');
        if (!btn) return;
        const layout = btn.dataset.galLayout;
        if (!['grid-2', 'grid-3', 'list'].includes(layout)) return;
        getSettings().galleryLayout = layout;
        saveSettings();
        renderGallery();
    });
    document.getElementById('cig_gal_clear').addEventListener('click', async () => {
        if (!(await askConfirm('清空历史', '确定清空全部生图历史记录吗？'))) return;
        getSettings().history = [];
        saveSettings();
        renderGallery();
    });
    document.getElementById('cig_gal_grid').addEventListener('click', async e => {
        const card = e.target.closest('.cig-gallery-card');
        if (!card) return;
        const s = getSettings();
        const item = s.history.find(x => x.id === card.dataset.histId);
        if (!item) return;

        if (e.target.closest('[data-hist-zoom]') || e.target.tagName === 'IMG') {
            await openImageLightbox(item.url, item.prompt);
            return;
        }
        const btn = e.target.closest('button[data-hist-act]');
        if (!btn) return;
        const act = btn.dataset.histAct;
        if (act === 'insert') {
            const ok = await attachImageToMessage(getCtx()?.chat?.length - 1, item.url, item.prompt.slice(0, 80));
            if (ok) notify('success', '已插入最新消息');
        } else if (act === 'reuse') {
            const sz = parseSize(item.size || '1024x1024');
            openFloatingWindow({
                tab: 'studio',
                initialPrompt: item.prompt,
                initialNegative: item.negativePrompt || '',
                width: sz.width,
                height: sz.height,
                applyAffixes: false,
            });
        } else if (act === 'copy') {
            await copyToClipboard(item.prompt);
        } else if (act === 'download') {
            downloadImage(item.url, `cig_${item.id}.png`);
        } else if (act === 'delete') {
            s.history = s.history.filter(x => x.id !== item.id);
            saveSettings();
            renderGallery();
        }
    });

    // ---- External Import events ----
    const dropzone = document.getElementById('cig_dropzone');
    const fileInput = document.getElementById('cig_import_file');
    const importTextarea = document.getElementById('cig_import_textarea');

    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('dragover', e => {
        e.preventDefault();
        dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', async e => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        const files = Array.from(e.dataTransfer?.files || []);
        if (files.length > 0) await handleImportedFiles(files);
    });
    fileInput.addEventListener('change', async e => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) await handleImportedFiles(files);
        fileInput.value = '';
    });

    importTextarea.addEventListener('input', () => updateImportPreview());
    document.getElementById('cig_import_split_mode').addEventListener('change', () => updateImportPreview());

    document.getElementById('cig_import_fetch_btn').addEventListener('click', async () => {
        const url = document.getElementById('cig_import_url').value.trim();
        if (!url) {
            notify('warning', '请输入外部文本 URL');
            return;
        }
        try {
            const ctx = getCtx();
            let res;
            try {
                res = await fetch(url);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
            } catch {
                res = await fetch(`/proxy/${url}`, { headers: ctx?.getRequestHeaders?.() || {} });
                if (!res.ok) throw new Error(`代理抓取失败 HTTP ${res.status}`);
            }
            const text = await res.text();
            importTextarea.value = text;
            updateImportPreview(url.split('/').pop()?.split('?')[0] || 'remote.txt');
            notify('success', `已抓取 ${text.length} 字符`);
        } catch (err) {
            notify('error', `抓取失败：${err.message}`);
        }
    });

    document.getElementById('cig_import_as_system').addEventListener('click', async () => {
        const parsed = updateImportPreview();
        if (!parsed || !parsed.rawCleaned) {
            notify('warning', '请先粘贴或选择要导入的内容');
            return;
        }
        const cur = getActivePreset();
        if (!(await askConfirm('覆盖提示词规则', `将外部文本（${parsed.rawCleaned.length} 字符）设为预设“${cur.name}”的系统规则？`))) return;
        cur.systemPrompt = parsed.rawCleaned;
        saveSettings();
        renderPresetPanel();
        notify('success', `已更新预设“${cur.name}”的系统规则`);
    });

    document.getElementById('cig_import_as_preset').addEventListener('click', async () => {
        const parsed = updateImportPreview();
        if (!parsed) {
            notify('warning', '请先粘贴或选择要导入的内容');
            return;
        }
        const s = getSettings();
        if (parsed.detectedType === 'preset_pack' && parsed.presets.length > 0) {
            s.promptPresets.push(...parsed.presets);
            s.activePresetId = parsed.presets[0].id;
            if (parsed.snippets.length > 0) {
                s.promptSnippets.unshift(...parsed.snippets);
                renderSnippetList();
            }
            saveSettings();
            renderPresetPanel();
            notify('success', `已导入 ${parsed.presets.length} 个预设`);
            return;
        }
        const name = await askInput('导入为新预设', '请输入预设名称：', parsed.title || '外部规则预设');
        if (!name?.trim()) return;
        const isLayout = parsed.detectedType === 'moss_draft' || parsed.detectedType === 'moss_layout';
        const newPreset = {
            id: makeId('preset'),
            name: name.trim(),
            category: isLayout ? '版式 Layout' : '外部导入',
            prefix: '',
            suffix: '',
            negativePrompt: 'nsfw, worst quality, bad anatomy, watermark, jpeg artifact',
            recommendedSize: parsed.recommendedSize || '1024x1024',
            rawMode: isLayout,
            systemPrompt: parsed.rawCleaned,
        };
        s.promptPresets.push(newPreset);
        s.activePresetId = newPreset.id;
        saveSettings();
        renderPresetPanel();
        notify('success', `已创建新预设“${newPreset.name}”`);
    });

    document.getElementById('cig_import_as_snippets').addEventListener('click', () => {
        const parsed = updateImportPreview();
        if (!parsed || parsed.snippets.length === 0) {
            notify('warning', parsed?.presets?.length ? '检测到预设包 JSON，请点击「导入为新预设」' : '未解析到可导入的提示词片段');
            return;
        }
        const s = getSettings();
        s.promptSnippets.unshift(...parsed.snippets);
        saveSettings();
        renderSnippetList();
        notify('success', `已加入 ${parsed.snippets.length} 条提示词片段`);
    });

    document.getElementById('cig_import_to_studio').addEventListener('click', () => {
        const parsed = updateImportPreview();
        if (!parsed) {
            notify('warning', '请先粘贴或选择要导入的内容');
            return;
        }
        const promptText = parsed.singlePrompt || parsed.snippets[0]?.prompt || parsed.rawCleaned;
        const sizeOverride = parsed.recommendedSize ? parseSize(parsed.recommendedSize) : null;
        openFloatingWindow({
            tab: 'studio',
            initialPrompt: promptText,
            width: sizeOverride?.width,
            height: sizeOverride?.height,
            applyAffixes: !(parsed.detectedType === 'moss_draft' || parsed.detectedType === 'moss_layout'),
        });
    });

    document.getElementById('cig_snippet_search').addEventListener('input', () => renderSnippetList());
    document.getElementById('cig_snippet_cat_filter')?.addEventListener('change', () => renderSnippetList());
    document.getElementById('cig_snippet_cat_pills')?.addEventListener('click', e => {
        const pill = e.target.closest('button.cig-pill');
        if (!pill) return;
        const hidden = document.getElementById('cig_snippet_cat_filter');
        if (hidden) hidden.value = pill.dataset.cat ?? '';
        renderSnippetList();
    });
    document.getElementById('cig_lib_enable_all_llm')?.addEventListener('change', e => {
        const enabled = Boolean(e.target.checked);
        getSettings().autoIncludePromptLibrary = enabled;
        const settingsToggle = document.getElementById('cig_llm_use_library');
        if (settingsToggle) settingsToggle.checked = enabled;
        saveSettings();
        syncStudioDropdowns();
    });
    document.getElementById('cig_snippet_enable_filtered')?.addEventListener('click', () => {
        const list = getFilteredSnippets();
        for (const item of list) item.enabled = true;
        saveSettings();
        renderSnippetList();
        notify('success', `已启用当前筛选的 ${list.length} 条词库`);
    });
    document.getElementById('cig_snippet_disable_filtered')?.addEventListener('click', () => {
        const list = getFilteredSnippets();
        for (const item of list) item.enabled = false;
        saveSettings();
        renderSnippetList();
        notify('info', `已停用当前筛选的 ${list.length} 条词库`);
    });
    document.getElementById('cig_snippet_add_btn')?.addEventListener('click', () => {
        openSnippetEditor(null);
    });
    document.getElementById('cig_snippet_export_btn').addEventListener('click', () => {
        downloadTextFile('cig-snippets.json', JSON.stringify({ promptSnippets: getSettings().promptSnippets }, null, 2));
    });
    document.getElementById('cig_snippet_restore_moss_btn')?.addEventListener('click', () => {
        const s = getSettings();
        const added = mergeOfficialMossSnippets(s, { updateBuiltins: true });
        s.mossLibraryVersion = MOSS_LIBRARY_VERSION;
        saveSettings();
        renderSnippetList();
        notify('success', added > 0 ? `已补全 ${added} 条内置词库` : '内置官方、NSFW 与动漫词库已是完整最新状态');
    });
    document.getElementById('cig_snippet_clear_btn').addEventListener('click', async () => {
        if (!(await askConfirm('清空导入片段', '确定删除所有外部导入/自定义的片段吗？（保留内置词库）'))) return;
        const s = getSettings();
        s.promptSnippets = s.promptSnippets.filter(item => item.source === 'builtin');
        saveSettings();
        renderSnippetList();
    });
    document.getElementById('cig_snippet_list').addEventListener('change', e => {
        const toggle = e.target.closest('input[data-snip-toggle]');
        if (!toggle) return;
        const card = e.target.closest('.cig-snippet-card');
        const s = getSettings();
        const item = s.promptSnippets.find(x => x.id === card?.dataset.snipId);
        if (!item) return;
        item.enabled = Boolean(toggle.checked);
        saveSettings();
        card.classList.toggle('is-disabled', !item.enabled);
        updateLibraryTokenStatsUI();
    });
    document.getElementById('cig_snippet_list').addEventListener('dblclick', e => {
        const textEl = e.target.closest('.cig-snippet-text');
        if (!textEl) return;
        const card = textEl.closest('.cig-snippet-card');
        if (card?.dataset.snipId) {
            openSnippetEditor(card.dataset.snipId);
        }
    });
    document.getElementById('cig_snippet_list').addEventListener('click', async e => {
        const btn = e.target.closest('button[data-snip-act]');
        if (!btn) return;
        const card = e.target.closest('.cig-snippet-card');
        const s = getSettings();
        const item = s.promptSnippets.find(x => x.id === card?.dataset.snipId);
        if (!item) return;

        const act = btn.dataset.snipAct;
        if (act === 'edit') {
            openSnippetEditor(item.id);
        } else if (act === 'studio') {
            openFloatingWindow({ tab: 'studio', initialPrompt: item.prompt, initialNegative: item.negativePrompt || '' });
        } else if (act === 'prefix') {
            const cur = getActivePreset();
            cur.prefix = `${cur.prefix || ''}${cur.prefix ? ', ' : ''}${item.prompt}`;
            saveSettings();
            renderPresetPanel();
            notify('success', `已追加到预设“${cur.name}”的前置词`);
        } else if (act === 'suffix') {
            const cur = getActivePreset();
            cur.suffix = `${cur.suffix || ''}${cur.suffix ? ', ' : ''}${item.prompt}`;
            saveSettings();
            renderPresetPanel();
            notify('success', `已追加到预设“${cur.name}”的后置词`);
        } else if (act === 'copy') {
            await copyToClipboard(item.prompt);
        } else if (act === 'delete') {
            if (!(await askConfirm('删除词条', `确定删除词条「${item.title}」吗？`))) return;
            s.promptSnippets = s.promptSnippets.filter(x => x.id !== item.id);
            saveSettings();
            renderSnippetList();
            notify('info', `已删除词条「${item.title}」`);
        }
    });

    // Snippet editor modal events
    document.getElementById('cig_snip_ed_close')?.addEventListener('click', closeSnippetEditor);
    document.getElementById('cig_snip_ed_cancel')?.addEventListener('click', closeSnippetEditor);
    document.getElementById('cig_snip_ed_save')?.addEventListener('click', saveSnippetEditor);
    document.getElementById('cig_snip_ed_reset')?.addEventListener('click', resetBuiltinSnippetInEditor);
    document.getElementById('cig_snippet_editor_modal')?.addEventListener('click', e => {
        if (e.target?.id === 'cig_snippet_editor_modal') closeSnippetEditor();
    });
    ['cig_snip_ed_title', 'cig_snip_ed_cat', 'cig_snip_ed_prompt'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', updateSnippetEditorStats);
    });
    document.getElementById('cig_snip_ed_prompt')?.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            saveSnippetEditor();
        }
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            const modal = document.getElementById('cig_snippet_editor_modal');
            if (modal && !modal.classList.contains('hidden')) {
                e.stopPropagation();
                closeSnippetEditor();
            }
        }
    }, true);

    // ---- Artist String events ----
    document.getElementById('cig_artist_enabled')?.addEventListener('change', e => {
        getSettings().artistStringEnabled = Boolean(e.target.checked);
        saveSettings();
        syncStudioDropdowns();
    });
    document.getElementById('cig_artist_select')?.addEventListener('change', e => {
        getSettings().activeArtistStringId = e.target.value;
        saveSettings();
        renderArtistStringPanel();
        syncStudioDropdowns();
    });
    document.getElementById('cig_artist_add')?.addEventListener('click', async () => {
        const name = await askInput('新建画师串', '请输入画师串名称：', '自定义画师串');
        if (!name?.trim()) return;
        const s = getSettings();
        const item = {
            id: makeId('artist'),
            name: name.trim(),
            content: '',
            note: '',
        };
        s.artistStrings.push(item);
        s.activeArtistStringId = item.id;
        saveSettings();
        renderArtistStringPanel();
        syncStudioDropdowns();
        document.getElementById('cig_artist_content')?.focus();
        notify('success', `已新建画师串“${item.name}”`);
    });
    document.getElementById('cig_artist_dup')?.addEventListener('click', () => {
        const s = getSettings();
        const cur = getActiveArtistString();
        const copy = { ...cloneData(cur), id: makeId('artist'), name: `${cur.name} (副本)` };
        s.artistStrings.push(copy);
        s.activeArtistStringId = copy.id;
        saveSettings();
        renderArtistStringPanel();
        syncStudioDropdowns();
        notify('success', `已复制画师串“${copy.name}”`);
    });
    document.getElementById('cig_artist_del')?.addEventListener('click', async () => {
        const s = getSettings();
        if (s.artistStrings.length <= 1) {
            notify('warning', '至少保留一条画师串配置');
            return;
        }
        const cur = getActiveArtistString();
        if (!(await askConfirm('删除画师串', `确定删除画师串“${cur.name}”吗？`))) return;
        s.artistStrings = s.artistStrings.filter(a => a.id !== cur.id);
        s.activeArtistStringId = s.artistStrings[0].id;
        saveSettings();
        renderArtistStringPanel();
        syncStudioDropdowns();
        notify('info', '已删除画师串');
    });
    const saveArtistForm = (showToast = false) => {
        const cur = getActiveArtistString();
        const nameVal = String(document.getElementById('cig_artist_name')?.value || '').trim();
        const noteVal = String(document.getElementById('cig_artist_note')?.value || '').trim();
        const contentVal = String(document.getElementById('cig_artist_content')?.value || '').trim();
        if (nameVal) cur.name = nameVal;
        cur.note = noteVal;
        cur.content = contentVal;
        saveSettings();
        renderArtistStringPanel();
        syncStudioDropdowns();
        if (showToast) {
            notify('success', `已保存画师串“${cur.name}”`);
        }
    };
    document.getElementById('cig_artist_name')?.addEventListener('change', () => saveArtistForm(false));
    document.getElementById('cig_artist_note')?.addEventListener('change', () => saveArtistForm(false));
    document.getElementById('cig_artist_content')?.addEventListener('input', () => {
        const cur = getActiveArtistString();
        cur.content = String(document.getElementById('cig_artist_content')?.value || '');
        saveSettings();
        syncStudioDropdowns();
    });
    document.getElementById('cig_artist_save')?.addEventListener('click', () => saveArtistForm(true));

    // ---- Presets events ----
    document.getElementById('cig_preset_select').addEventListener('change', e => {
        getSettings().activePresetId = e.target.value;
        saveSettings();
        renderPresetPanel();
    });
    document.getElementById('cig_preset_reset_default')?.addEventListener('click', async () => {
        if (!(await askConfirm('恢复默认预设规范', '将当前预设恢复为内置的 6 步思维链Tag生成AI 写作规范，确定继续吗？'))) return;
        const cur = getActivePreset();
        const def = DEFAULT_PROMPT_PRESETS[0];
        cur.name = def.name;
        cur.category = def.category;
        cur.recommendedSize = def.recommendedSize;
        cur.rawMode = def.rawMode;
        cur.prefix = '';
        cur.suffix = '';
        cur.negativePrompt = '';
        cur.systemPrompt = def.systemPrompt;
        saveSettings();
        renderPresetPanel();
        notify('success', '已恢复内置 6 步思维链Tag生成AI 写作规范');
    });
    document.getElementById('cig_preset_add').addEventListener('click', async () => {
        const name = await askInput('新建预设', '请输入预设名称：', '新提示词预设');
        if (!name?.trim()) return;
        const s = getSettings();
        const item = {
            id: makeId('preset'),
            name: name.trim(),
            category: '自定义',
            prefix: '',
            suffix: '',
            negativePrompt: 'nsfw, worst quality, bad anatomy, watermark, jpeg artifact',
            recommendedSize: '1024x1024',
            rawMode: false,
            systemPrompt: '',
        };
        s.promptPresets.push(item);
        s.activePresetId = item.id;
        saveSettings();
        renderPresetPanel();
    });
    document.getElementById('cig_preset_dup').addEventListener('click', () => {
        const s = getSettings();
        const cur = getActivePreset();
        const copy = { ...cloneData(cur), id: makeId('preset'), name: `${cur.name} (副本)` };
        s.promptPresets.push(copy);
        s.activePresetId = copy.id;
        saveSettings();
        renderPresetPanel();
    });
    document.getElementById('cig_preset_rename').addEventListener('click', async () => {
        const cur = getActivePreset();
        const name = await askInput('重命名预设', '请输入新名称：', cur.name);
        if (!name?.trim()) return;
        cur.name = name.trim();
        saveSettings();
        renderPresetPanel();
    });
    document.getElementById('cig_preset_del').addEventListener('click', async () => {
        const s = getSettings();
        if (s.promptPresets.length <= 1) {
            notify('warning', '至少需保留一个预设');
            return;
        }
        const cur = getActivePreset();
        if (!(await askConfirm('删除预设', `确定删除预设“${cur.name}”吗？`))) return;
        s.promptPresets = s.promptPresets.filter(p => p.id !== cur.id);
        s.activePresetId = s.promptPresets[0].id;
        saveSettings();
        renderPresetPanel();
    });

    const bindPresetField = (id, key) => {
        const el = document.getElementById(id);
        if (!el) return;
        const handler = () => {
            const cur = getActivePreset();
            cur[key] = el.type === 'checkbox' ? el.checked : el.value;
            saveSettings();
        };
        el.addEventListener('input', handler);
        el.addEventListener('change', handler);
    };
    bindPresetField('cig_preset_category', 'category');
    bindPresetField('cig_preset_size', 'recommendedSize');
    bindPresetField('cig_preset_raw_mode', 'rawMode');
    bindPresetField('cig_preset_prefix', 'prefix');
    bindPresetField('cig_preset_suffix', 'suffix');
    bindPresetField('cig_preset_negative', 'negativePrompt');
    bindPresetField('cig_preset_system', 'systemPrompt');

    document.getElementById('cig_preset_export_one').addEventListener('click', () => {
        const cur = getActivePreset();
        downloadTextFile(`cig-preset-${cur.name.replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}.json`, JSON.stringify(cur, null, 2));
    });
    document.getElementById('cig_preset_export_all').addEventListener('click', () => {
        downloadTextFile('cig-presets-all.json', JSON.stringify({ promptPresets: getSettings().promptPresets }, null, 2));
    });
    document.getElementById('cig_preset_goto_import').addEventListener('click', () => {
        switchTab('library');
        const drawer = document.getElementById('cig_import_drawer');
        if (drawer) {
            drawer.open = true;
            drawer.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        }
    });

    // ---- Settings: Inject & Marker ----
    const bindSetting = (id, key, transform = v => v, cb = null) => {
        const el = document.getElementById(id);
        if (!el) return;
        const handler = () => {
            const s = getSettings();
            s[key] = transform(el.type === 'checkbox' ? el.checked : el.value);
            saveSettings();
            if (cb) cb();
        };
        el.addEventListener('change', handler);
        el.addEventListener('input', handler);
    };
    bindSetting('cig_enabled', 'enabled', Boolean, syncPromptInjection);
    bindSetting('cig_auto_trigger_mode', 'autoTriggerMode', v => (v === 'auto_post_ai' ? 'auto_post_ai' : 'marker'), syncPromptInjection);
    bindSetting('cig_inject_prompt', 'injectPromptToChat', Boolean, syncPromptInjection);
    bindSetting('cig_auto_detect', 'autoDetectTag', Boolean);
    bindSetting('cig_marker_token', 'markerToken', v => String(v || DEFAULT_MARKER_TOKEN).trim() || DEFAULT_MARKER_TOKEN, syncPromptInjection);
    bindSetting('cig_inject_depth', 'injectDepth', v => normalizeInjectDepth(v, 0), syncPromptInjection);
    bindSetting('cig_inject_template', 'injectTemplate', v => v, syncPromptInjection);
    bindSetting('cig_ctx_before', 'contextBeforeChars', v => Math.max(100, Math.min(3000, Number(v) || 700)));
    bindSetting('cig_ctx_after', 'contextAfterChars', v => Math.max(0, Math.min(1500, Number(v) || 220)));
    bindSetting('cig_max_per_msg', 'maxImagesPerMessage', v => Math.max(1, Math.min(5, Number(v) || 2)));
    bindSetting('cig_llm_use_ctx', 'llmUseChatContext', Boolean);
    bindSetting('cig_llm_use_library', 'autoIncludePromptLibrary', Boolean, () => {
        const enabled = getSettings().autoIncludePromptLibrary !== false;
        const topToggle = document.getElementById('cig_lib_enable_all_llm');
        if (topToggle) topToggle.checked = enabled;
        syncStudioDropdowns();
    });
    bindSetting('cig_llm_ctx_count', 'llmContextMessages', v => Math.max(0, Math.min(20, Number(v) || 0)));
    bindSetting('cig_save_to_server', 'saveToServer', Boolean);
    bindSetting('cig_max_history', 'maxHistory', v => Math.max(5, Math.min(200, Number(v) || 40)));
    bindSetting('cig_fab_opacity', 'floatingBallOpacity', v => Number(v) || 0.92, () => {
        const opLabel = document.getElementById('cig_fab_opacity_val');
        if (opLabel) opLabel.textContent = `${Math.round((Number(getSettings().floatingBallOpacity) || 0.92) * 100)}%`;
        syncFloatingBall();
    });

    document.getElementById('cig_reset_inject_btn').addEventListener('click', () => {
        const s = getSettings();
        s.markerToken = DEFAULT_MARKER_TOKEN;
        s.injectTemplate = DEFAULT_INJECT_TEMPLATE;
        s.injectDepth = 0;
        saveSettings();
        renderSettingsPanels();
        syncPromptInjection();
        notify('success', '已恢复默认标记与注入指令');
    });

    // ---- Settings: Standalone Prompt API ----
    const bindPromptApiField = (id, key, transform = v => v) => {
        const el = document.getElementById(id);
        if (!el) return;
        const handler = () => {
            const papi = getSettings().promptApi;
            const raw = el.type === 'checkbox' ? el.checked : el.value;
            papi[key] = transform(raw);
            if (key === 'mode') {
                document.getElementById('cig_papi_standalone_block')?.classList.toggle('hidden', raw !== PROMPT_API_MODES.STANDALONE);
            }
            saveSettings();
            if (key === 'mode' || key === 'baseUrl' || key === 'apiKey') {
            }
        };
        el.addEventListener('input', handler);
        el.addEventListener('change', handler);
    };
    bindPromptApiField('cig_papi_mode', 'mode');
    bindPromptApiField('cig_papi_url', 'baseUrl', v => String(v).trim());
    bindPromptApiField('cig_papi_key', 'apiKey', v => String(v).trim());
    bindPromptApiField('cig_papi_model', 'model', v => String(v).trim());
    bindPromptApiField('cig_papi_timeout', 'timeoutSec', v => Math.max(10, Number(v) || 60));
    bindPromptApiField('cig_papi_temp', 'temperature', v => Number(v) || 0.4);
    bindPromptApiField('cig_papi_max_tokens', 'maxTokens', v => Math.max(64, Number(v) || 1024));
    bindPromptApiField('cig_papi_headers', 'headersJson');
    bindPromptApiField('cig_papi_proxy', 'useCorsProxy', Boolean);

    document.getElementById('cig_papi_model_select')?.addEventListener('change', e => {
        const val = String(e.target.value || '').trim();
        if (!val) return;
        getSettings().promptApi.model = val;
        const input = document.getElementById('cig_papi_model');
        if (input) input.value = val;
        saveSettings();
    });

    document.getElementById('cig_papi_fetch_models_btn')?.addEventListener('click', async () => {
        const btn = document.getElementById('cig_papi_fetch_models_btn');
        const sel = document.getElementById('cig_papi_model_select');
        const statusEl = document.getElementById('cig_papi_model_status');
        const s = getSettings();
        btn.disabled = true;
        const prevHtml = btn.innerHTML;
        btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> 获取中...`;
        if (statusEl) {
            statusEl.textContent = '正在请求 /models 接口...';
            statusEl.classList.remove('hidden');
        }
        try {
            const res = await fetchPromptModels(s.promptApi);
            if (sel) {
                const curModel = String(s.promptApi.model || '').trim();
                sel.innerHTML = `<option value="">-- 请选择模型（共 ${res.models.length} 个）--</option>` +
                    res.models.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
                if (curModel && res.models.includes(curModel)) {
                    sel.value = curModel;
                }
                sel.classList.remove('hidden');
            }
            if (statusEl) {
                statusEl.textContent = `已获取 ${res.models.length} 个模型${res.usedProxy ? '（经由 /proxy/ 代理）' : ''}`;
                statusEl.classList.remove('hidden');
            }
            notify('success', `成功获取 ${res.models.length} 个可用模型`);
        } catch (err) {
            if (statusEl) {
                statusEl.textContent = `获取失败：${err.message}`;
                statusEl.classList.remove('hidden');
            }
            notify('error', `获取模型列表失败：${err.message}`);
        } finally {
            btn.innerHTML = prevHtml;
            btn.disabled = false;
        }
    });

    document.getElementById('cig_papi_key_toggle').addEventListener('click', () => {
        const input = document.getElementById('cig_papi_key');
        const icon = document.querySelector('#cig_papi_key_toggle i');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        if (icon) icon.className = show ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
    });

    document.getElementById('cig_papi_test_btn').addEventListener('click', async () => {
        const btn = document.getElementById('cig_papi_test_btn');
        btn.disabled = true;
        try {
            const reply = await callPromptLLM({
                promptApi: getSettings().promptApi,
                systemPrompt: '你是图像提示词助手，请简短输出一句英文测试画面描述。',
                userPrompt: '雨夜路灯下的一把透明雨伞',
            });
            notify('success', `提示词 API 连接成功：${reply.slice(0, 90)}`);
        } catch (err) {
            notify('error', `提示词 API 测试失败：${err.message}`);
        } finally {
            btn.disabled = false;
        }
    });

    // ---- Settings: Image Gen API ----
    document.getElementById('cig_api_profile_select').addEventListener('change', e => {
        getSettings().activeApiProfileId = e.target.value;
        saveSettings();
        renderApiPanel();
    });
    document.getElementById('cig_api_add').addEventListener('click', async () => {
        const name = await askInput('新建 API 配置', '请输入配置名称：', '新 API 配置');
        if (!name?.trim()) return;
        const s = getSettings();
        const item = { ...cloneData(DEFAULT_API_PROFILES[0]), id: makeId('api'), name: name.trim() };
        s.apiProfiles.push(item);
        s.activeApiProfileId = item.id;
        saveSettings();
        renderApiPanel();
    });
    document.getElementById('cig_api_add_novelai')?.addEventListener('click', () => {
        const cur = getActiveApiProfile();
        const template = DEFAULT_API_PROFILES[0];
        cur.type = API_TYPES.NOVELAI;
        cur.baseUrl = template.baseUrl;
        cur.model = template.model;
        cur.width = template.width;
        cur.height = template.height;
        cur.steps = template.steps;
        cur.cfg = 1.0;
        cur.sampler = 'euler';
        cur.n = 1;
        cur.useCorsProxy = false;
        saveSettings();
        renderApiPanel();
        notify('success', '已重置为 Latent.moe 默认端点与原生参数（请确认 API Key）');
    });
    document.getElementById('cig_api_dup').addEventListener('click', () => {
        const s = getSettings();
        const cur = getActiveApiProfile();
        const copy = { ...cloneData(cur), id: makeId('api'), name: `${cur.name} (副本)` };
        s.apiProfiles.push(copy);
        s.activeApiProfileId = copy.id;
        saveSettings();
        renderApiPanel();
    });
    document.getElementById('cig_api_rename').addEventListener('click', async () => {
        const cur = getActiveApiProfile();
        const name = await askInput('重命名 API 配置', '请输入新名称：', cur.name);
        if (!name?.trim()) return;
        cur.name = name.trim();
        saveSettings();
        renderApiPanel();
    });
    document.getElementById('cig_api_del').addEventListener('click', async () => {
        const s = getSettings();
        if (s.apiProfiles.length <= 1) {
            notify('warning', '至少需保留一个 API 配置');
            return;
        }
        const cur = getActiveApiProfile();
        if (!(await askConfirm('删除 API 配置', `确定删除“${cur.name}”吗？`))) return;
        s.apiProfiles = s.apiProfiles.filter(p => p.id !== cur.id);
        s.activeApiProfileId = s.apiProfiles[0].id;
        saveSettings();
        renderApiPanel();
    });

    const bindApiField = (id, key, transform = v => v) => {
        const el = document.getElementById(id);
        if (!el) return;
        const handler = () => {
            const cur = getActiveApiProfile();
            const raw = el.type === 'checkbox' ? el.checked : el.value;
            cur[key] = transform(raw);
            if (key === 'type') {
                if (raw === API_TYPES.NOVELAI) {
                    const tpl = DEFAULT_API_PROFILES.find(p => p.type === API_TYPES.NOVELAI);
                    if (tpl) {
                        if (!cur.baseUrl || /mosi\.ai|127\.0\.0\.1:7860|openai\.com/i.test(cur.baseUrl)) {
                            cur.baseUrl = tpl.baseUrl;
                        }
                        if (!cur.model || /moss-image/i.test(cur.model)) {
                            cur.model = tpl.model;
                        }
                        if (!cur.sampler || /^euler$/i.test(cur.sampler) || /^euler a$/i.test(cur.sampler)) {
                            cur.sampler = tpl.sampler;
                        }
                        if (!cur.noiseSchedule) cur.noiseSchedule = tpl.noiseSchedule;
                        if (!Number.isFinite(Number(cur.ucPreset))) cur.ucPreset = tpl.ucPreset;
                        cur.width = alignTo64(cur.width, tpl.width);
                        cur.height = alignTo64(cur.height, tpl.height);
                        if (Number(cur.steps) > 28) cur.steps = tpl.steps;
                        if (Number(cur.cfg) === 3) cur.cfg = tpl.cfg;
                    }
                    renderApiPanel();
                } else {
                    syncApiProtocolUI(raw);
                }
            }
            saveSettings();
        };
        el.addEventListener('input', handler);
        el.addEventListener('change', handler);
    };
    bindApiField('cig_api_type', 'type');
    bindApiField('cig_api_url', 'baseUrl', v => String(v).trim());
    bindApiField('cig_api_key', 'apiKey', v => String(v).trim());
    bindApiField('cig_api_model', 'model', v => String(v).trim());
    bindApiField('cig_api_response_format', 'responseFormat');
    bindApiField('cig_api_width', 'width', v => (getActiveApiProfile().type === API_TYPES.NOVELAI ? alignTo64(v, 832) : alignTo16(v, 1024)));
    bindApiField('cig_api_height', 'height', v => (getActiveApiProfile().type === API_TYPES.NOVELAI ? alignTo64(v, 1216) : alignTo16(v, 1024)));
    bindApiField('cig_api_n', 'n', () => 1);
    bindApiField('cig_api_steps', 'steps', v => Math.max(4, Math.min(8, Math.round(Number(v) || 4))));
    bindApiField('cig_api_cfg', 'cfg', () => 1);
    bindApiField('cig_api_seed', 'seed', v => Number.isFinite(Number(v)) ? Number(v) : -1);
    bindApiField('cig_api_seed_visible', 'seed', v => Number.isFinite(Number(v)) ? Number(v) : -1);
    document.querySelectorAll('[data-api-size]').forEach(btn => {
        btn.addEventListener('click', () => {
            const sz = parseSize(btn.dataset.apiSize, 928, 1536);
            const cur = getActiveApiProfile();
            cur.width = sz.width;
            cur.height = sz.height;
            document.getElementById('cig_api_width').value = sz.width;
            document.getElementById('cig_api_height').value = sz.height;
            saveSettings();
        });
    });
    bindApiField('cig_api_sampler', 'sampler', v => String(v).trim());
    bindApiField('cig_api_timeout', 'timeoutSec', v => Math.max(10, Number(v) || 120));
    bindApiField('cig_api_method', 'method');
    bindApiField('cig_api_response_path', 'responsePath', v => String(v).trim());
    bindApiField('cig_api_headers_json', 'headersJson');
    bindApiField('cig_api_body_template', 'bodyTemplate');
    bindApiField('cig_api_extra_json', 'extraParamsJson');
    bindApiField('cig_api_proxy', 'useCorsProxy', Boolean);
    bindApiField('cig_nai_noise_schedule', 'noiseSchedule', v => String(v || 'karras').trim());
    bindApiField('cig_nai_uc_preset', 'ucPreset', v => Number.isFinite(Number(v)) ? Number(v) : 3);
    bindApiField('cig_nai_quality_toggle', 'qualityToggle', Boolean);
    bindApiField('cig_nai_sm', 'sm', Boolean);
    bindApiField('cig_nai_sm_dyn', 'smDyn', Boolean);

    document.getElementById('cig_api_key_toggle').addEventListener('click', () => {
        const input = document.getElementById('cig_api_key');
        const icon = document.querySelector('#cig_api_key_toggle i');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        if (icon) icon.className = show ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
    });

    document.getElementById('cig_api_test_btn').addEventListener('click', async () => {
        if (isGenerating) {
            notify('warning', '当前已有生图任务正在运行（Latent.moe 单账号并发限制为 1），请等待完成后再试');
            return;
        }
        const profile = getActiveApiProfile();
        const preset = getActivePreset();
        const btn = document.getElementById('cig_api_test_btn');
        btn.disabled = true;
        isGenerating = true;
        updateFloatingIndicators('测试生图...');
        try {
            const testDim = normalizeLatentDimensions(profile.width, profile.height);
            const testW = testDim.width;
            const testH = testDim.height;
            const testPrompt = 'A cute glowing glass lantern resting on moss-covered stone in a quiet twilight forest, soft warm light, detailed illustration.';
            const result = await generateImage({
                profile,
                prompt: testPrompt,
                negativePrompt: preset?.negativePrompt || '',
                width: testW,
                height: testH,
                n: 1,
            });
            const savedUrl = await persistImageToServer(result.images[0], getSettings().saveToServer);
            pushHistory({
                url: savedUrl,
                prompt: testPrompt,
                negativePrompt: preset?.negativePrompt || '',
                presetName: 'API 测试',
                profileName: profile.name,
                size: `${result.request?.meta?.width ?? testW}x${result.request?.meta?.height ?? testH}`,
            });
            notify('success', '测试生图成功！已存入画廊并弹出预览');
            await openImageLightbox(savedUrl, `测试成功 (${profile.name})`);
        } catch (err) {
            notify('error', `测试失败：${err.message}`);
        } finally {
            isGenerating = false;
            updateFloatingIndicators();
            btn.disabled = false;
        }
    });

    // ---- Settings: General ----
    document.getElementById('cig_reset_floating_pos_btn').addEventListener('click', () => resetFloatingPositions());
    document.getElementById('cig_backup_export_btn').addEventListener('click', () => {
        const s = cloneData(getSettings());
        const safeBackup = {
            ...s,
            promptApi: { ...s.promptApi, apiKey: '' },
            apiProfiles: s.apiProfiles.map(p => ({ ...p, apiKey: '' })),
            history: [],
        };
        downloadTextFile('custom-image-gen-backup.json', JSON.stringify(safeBackup, null, 2));
        notify('info', '已导出配置备份（已自动清空 API Key 与图片历史）');
    });
    document.getElementById('cig_reset_defaults_btn').addEventListener('click', async () => {
        if (!(await askConfirm('恢复默认预设', '这将恢复内置提示词预设，不影响角色档案与 API Key，确定继续？'))) return;
        const s = getSettings();
        s.promptPresets = cloneData(DEFAULT_PROMPT_PRESETS);
        s.activePresetId = s.promptPresets[0].id;
        saveSettings();
        renderPresetPanel();
        notify('success', '已恢复默认提示词预设');
    });
}

function registerSlashCommands() {
    const ctx = getCtx();
    const parser = ctx?.SlashCommandParser;
    const Command = ctx?.SlashCommand;
    const Arg = ctx?.SlashCommandArgument;
    if (!parser?.addCommandObject || !Command) return;

    parser.addCommandObject(Command.fromProps({
        name: 'cimg',
        aliases: ['customimg'],
        returns: '',
        helpString: '打开悬浮窗：<code>/cimg open</code> 或扫描最新回复标记：<code>/cimg scan</code>。',
        unnamedArgumentList: [
            Arg.fromProps({
                description: 'open 或 scan',
                typeList: [ctx.ARGUMENT_TYPE.STRING],
                isRequired: false,
            }),
        ],
        callback: async (_, unnamedArgs) => {
            const cmd = String(unnamedArgs || 'open').trim().toLowerCase();
            if (cmd === 'scan') {
                const chat = getCtx()?.chat || [];
                let idx = chat.length - 1;
                while (idx >= 0 && chat[idx]?.is_user) idx--;
                if (idx >= 0) await processMessageMarkers(idx, { forceManual: true });
                return '';
            }
            openFloatingWindow();
            return '';
        },
    }));
}

let initializing = false;

async function init() {
    if (initialized || initializing) return;
    if (!document.body) return;
    initializing = true;

    try {
        // Sole entry: mount only floating icon + unified floating window onto document.body
        if (!document.getElementById('cig_fab')) {
            const panelHtml = await loadPanelHtml();
            document.body.insertAdjacentHTML('beforeend', panelHtml);
        }

        // Immediately make the floating ball visible and interactive before secondary init steps
        try {
            ensureStylesLoaded();
        } catch (err) {
            console.warn('[CustomImageGen] 样式检查跳过：', err);
        }
        try {
            syncFloatingBall();
        } catch (err) {
            console.error('[CustomImageGen] 悬浮球渲染异常：', err);
        }
        try {
            setupFabDragging();
        } catch (err) {
            console.error('[CustomImageGen] 悬浮球拖拽初始化异常：', err);
        }

        const safeRun = (label, fn) => {
            try {
                fn();
            } catch (err) {
                console.error(`[CustomImageGen] ${label} 失败：`, err);
            }
        };

        safeRun('renderApiPanel', renderApiPanel);
        safeRun('renderPresetPanel', renderPresetPanel);
        safeRun('renderSettingsPanels', renderSettingsPanels);
        safeRun('renderSnippetList', renderSnippetList);
        safeRun('renderGallery', renderGallery);
        safeRun('applyPresetDefaultsToStudio', () => applyPresetDefaultsToStudio(getActivePreset()));
        safeRun('bindPanelEvents', bindPanelEvents);
        safeRun('ensureInlineLightboxListener', ensureInlineLightboxListener);
        safeRun('setupWindowDraggingAndResize', setupWindowDraggingAndResize);
        safeRun('registerSlashCommands', registerSlashCommands);
        safeRun('applyWindowGeometry', applyWindowGeometry);
        safeRun('syncPromptInjection', syncPromptInjection);

        const ctx = getCtx();
        const { eventSource, event_types } = ctx || {};
        if (eventSource && event_types) {
            safeRun('bindEvents', () => {
                const registerLast = (evt, fn) => {
                    if (!evt) return;
                    if (typeof eventSource.makeLast === 'function') {
                        eventSource.makeLast(evt, fn);
                    } else {
                        eventSource.on(evt, fn);
                    }
                };

                if (event_types.CHAT_CHANGED) {
                    eventSource.on(event_types.CHAT_CHANGED, () => {
                        setTimeout(() => {
                            safeRun('syncPromptInjection', syncPromptInjection);
                        }, 250);
                    });
                }

                // Refresh setExtensionPrompt right before every generation so custom presets / chat switches never lose it
                for (const preGenEvt of [
                    event_types.GENERATION_AFTER_COMMANDS,
                    event_types.GENERATION_STARTED,
                    event_types.GENERATE_BEFORE_COMBINE_PROMPTS,
                ]) {
                    if (preGenEvt) {
                        eventSource.on(preGenEvt, () => {
                            safeRun('syncPromptInjection', syncPromptInjection);
                        });
                    }
                }

                // Layer 3: Chat Completion Prompt Ready (after Prompt Manager builds eventData.chat)
                if (event_types.CHAT_COMPLETION_PROMPT_READY) {
                    registerLast(event_types.CHAT_COMPLETION_PROMPT_READY, eventData => {
                        try {
                            if (!eventData || !Array.isArray(eventData.chat)) return;
                            if (eventData.type === 'quiet' || eventData.quiet) return;
                            const cfg = getActiveMarkerInjectionConfig();
                            if (!cfg.active || !cfg.finalText) return;
                            const res = injectMarkerIntoChatMessages(eventData.chat, {
                                marker: cfg.marker,
                                promptText: cfg.finalText,
                                depth: cfg.depth,
                                role: 'system',
                            });
                            if (res.injected) {
                                console.info(`[CustomImageGen] 已通过 CHAT_COMPLETION_PROMPT_READY 注入配图标记指令 (index=${res.index}, depth=${cfg.depth})`);
                            }
                        } catch (err) {
                            console.warn('[CustomImageGen] CHAT_COMPLETION_PROMPT_READY 注入失败：', err);
                        }
                    });
                }

                // Layer 4 (Final Wire Guarantee): Chat Completion Settings Ready (right before POST /api/backends/chat-completions/generate)
                // Catches extensions/presets (e.g. TRANS-AM / TavernWeave) that rewrite generate_data.messages after PROMPT_READY.
                if (event_types.CHAT_COMPLETION_SETTINGS_READY) {
                    registerLast(event_types.CHAT_COMPLETION_SETTINGS_READY, eventData => {
                        try {
                            if (!eventData || !Array.isArray(eventData.messages) || eventData.messages.length === 0) return;
                            if (eventData.type === 'quiet' || eventData.quiet || isGenerating) return;
                            const cfg = getActiveMarkerInjectionConfig();
                            if (!cfg.active || !cfg.finalText) return;
                            const res = injectMarkerIntoChatMessages(eventData.messages, {
                                marker: cfg.marker,
                                promptText: cfg.finalText,
                                depth: cfg.depth,
                                role: 'system',
                            });
                            if (res.injected) {
                                console.info(`[CustomImageGen] 已通过 CHAT_COMPLETION_SETTINGS_READY 最终发包前补注入配图标记指令 (index=${res.index}, depth=${cfg.depth})`);
                            }
                        } catch (err) {
                            console.warn('[CustomImageGen] CHAT_COMPLETION_SETTINGS_READY 注入失败：', err);
                        }
                    });
                }
                if (event_types.MESSAGE_RECEIVED) {
                    eventSource.on(event_types.MESSAGE_RECEIVED, async idx => {
                        const s = getSettings();
                        if (!s.enabled || !s.autoDetectTag) return;
                        const msg = getCtx()?.chat?.[idx];
                        if (!msg || msg.is_user || !msg.mes) return;
                        const markers = findImageMarkers(msg.mes, s.markerToken || DEFAULT_MARKER_TOKEN);
                        // Strict gate: never send any Prompt API or Image API request when no image marker is found
                        if (markers.length === 0) return;
                        await processMessageMarkers(idx);
                    });
                }
            });
        }

        initialized = true;
        console.log(`[CustomImageGen] v${EXT_VERSION} 悬浮窗单入口版加载完成`);
        try {
            const s = getSettings();
            if (s.lastLoadedVersion !== EXT_VERSION) {
                s.lastLoadedVersion = EXT_VERSION;
                saveSettings();
                notify('info', `已加载 v${EXT_VERSION}，点击右侧蓝色画笔悬浮球打开`);
            }
        } catch {
            // ignore toast/settings error
        }
    } catch (err) {
        console.error('[CustomImageGen] 初始化失败：', err);
        notify('error', `生图助手初始化失败：${err.message}`);
    } finally {
        initializing = false;
    }
}

export function onEnable() {
    const s = getSettings();
    s.enabled = true;
    saveSettings();
    const cb = document.getElementById('cig_enabled');
    if (cb) cb.checked = true;
    if (!initialized) {
        init().catch(err => console.error('[CustomImageGen] onEnable 初始化失败：', err));
    }
    syncPromptInjection();
    syncFloatingBall();
}

export function onDisable() {
    const s = getSettings();
    s.enabled = false;
    saveSettings();
    const cb = document.getElementById('cig_enabled');
    if (cb) cb.checked = false;
    syncPromptInjection();
    closeFloatingWindow();
}

function scheduleInit() {
    init().catch(err => console.error('[CustomImageGen] 初始化异常：', err));
}

(() => {
    const ctx = getCtx();
    if (ctx?.eventSource && ctx?.event_types?.APP_READY) {
        try {
            ctx.eventSource.on(ctx.event_types.APP_READY, () => {
                setTimeout(scheduleInit, 0);
            });
        } catch (err) {
            console.warn('[CustomImageGen] 监听 APP_READY 失败：', err);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(scheduleInit, 100), { once: true });
    }

    // Fallback timers in case APP_READY already fired before module attached or was not replayed
    setTimeout(scheduleInit, 300);
    setTimeout(scheduleInit, 1500);
})();
