import {
    API_TYPES,
    DEFAULT_API_PROFILES,
    DEFAULT_PROMPT_PRESETS,
    DEFAULT_SETTINGS,
    DEFAULT_SNIPPETS,
    EXTENSION_FOLDER,
    INSERT_MODES,
    MODULE_NAME,
    cloneData,
    escapeHtml,
    makeId,
} from './modules/defaults.js';
import {
    alignTo16,
    parseExternalPromptInput,
    parseSize,
} from './modules/parsers.js';
import {
    buildFinalPrompt,
    enhancePromptWithLLM,
    generateImage,
    persistImageToServer,
} from './modules/api.js';

const MSG_BTN_CLASS = 'cig-msg-btn';
const INPUT_BTN_ID = 'cig_input_quick_btn';
const INJECT_PROMPT_KEY = 'cig_auto_tag_inject';

let initialized = false;
let lastParsedImport = null;
let studioMessageIndex = null;
let activeAbortController = null;
let isGenerating = false;
let unseenCount = 0;

/**
 * Retrieve the live SillyTavern context.
 * @returns {any}
 */
function getCtx() {
    return globalThis.SillyTavern?.getContext?.() || null;
}

/**
 * Show a toast notification using SillyTavern's toastr if available.
 * @param {'info'|'success'|'warning'|'error'} type
 * @param {string} message
 * @param {string} [title]
 */
function notify(type, message, title = '生图助手') {
    const t = globalThis.toastr;
    if (t && typeof t[type] === 'function') {
        t[type](message, title);
    } else {
        console.log(`[CustomImageGen:${type}] ${title}: ${message}`);
    }
}

/**
 * Initialize or retrieve persistent extension settings.
 * @returns {typeof DEFAULT_SETTINGS & Record<string, any>}
 */
function getSettings() {
    const ctx = getCtx();
    if (!ctx?.extensionSettings) {
        return cloneData(DEFAULT_SETTINGS);
    }
    if (!ctx.extensionSettings[MODULE_NAME]) {
        ctx.extensionSettings[MODULE_NAME] = cloneData(DEFAULT_SETTINGS);
    }
    const settings = ctx.extensionSettings[MODULE_NAME];
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
        if (!Object.hasOwn(settings, key)) {
            settings[key] = cloneData(value);
        }
    }
    if (!Array.isArray(settings.apiProfiles) || settings.apiProfiles.length === 0) {
        settings.apiProfiles = cloneData(DEFAULT_API_PROFILES);
    }
    if (!Array.isArray(settings.promptPresets) || settings.promptPresets.length === 0) {
        settings.promptPresets = cloneData(DEFAULT_PROMPT_PRESETS);
    }
    if (!Array.isArray(settings.promptSnippets)) {
        settings.promptSnippets = cloneData(DEFAULT_SNIPPETS);
    }
    if (!Array.isArray(settings.history)) {
        settings.history = [];
    }
    return settings;
}

function saveSettings() {
    const ctx = getCtx();
    ctx?.saveSettingsDebounced?.();
}

function getActiveApiProfile() {
    const s = getSettings();
    return s.apiProfiles.find(p => p.id === s.activeApiProfileId) || s.apiProfiles[0];
}

function getActivePreset() {
    const s = getSettings();
    return s.promptPresets.find(p => p.id === s.activePresetId) || s.promptPresets[0];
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

function downloadImage(url, filename = `img_${Date.now()}.png`) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
}

async function openImageLightbox(url, caption = '') {
    const ctx = getCtx();
    const html = `
        <div style="text-align:center;display:flex;flex-direction:column;gap:8px;align-items:center;">
            <img src="${escapeHtml(url)}" style="max-width:100%;max-height:76vh;border-radius:6px;object-fit:contain;" />
            ${caption ? `<div style="font-size:0.85em;opacity:0.85;max-height:100px;overflow-y:auto;text-align:left;width:100%;">${escapeHtml(caption)}</div>` : ''}
        </div>
    `;
    if (ctx?.Popup) {
        const popup = new ctx.Popup(html, ctx.POPUP_TYPE.TEXT, '', {
            wide: true,
            large: true,
            okButton: '关闭',
            allowVerticalScrolling: true,
        });
        await popup.show();
    } else {
        window.open(url, '_blank', 'noopener,noreferrer');
    }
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

/**
 * Push a generated image record into history and refresh gallery.
 * @param {object} entry
 */
function pushHistory(entry) {
    const s = getSettings();
    const limit = Math.max(5, Math.min(200, Number(s.maxHistory) || 30));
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

/**
 * Attach an image URL/path to a SillyTavern chat message and save the chat.
 * @param {number} messageIndex
 * @param {string} imageUrl
 * @param {string} caption
 * @returns {Promise<boolean>}
 */
async function attachImageToMessage(messageIndex, imageUrl, caption = '') {
    const s = getSettings();
    if (s.insertMode === INSERT_MODES.GALLERY_ONLY) {
        return false;
    }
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

    if (s.insertMode === INSERT_MODES.MEDIA) {
        if (!message.extra || typeof message.extra !== 'object') {
            message.extra = {};
        }
        if (!Array.isArray(message.extra.media)) {
            message.extra.media = [];
        }
        message.extra.media.push({
            url: imageUrl,
            type: 'image',
            title: cleanCaption,
            source: 'custom_image_gen',
        });
        if (typeof message.extra.media_index !== 'number') {
            message.extra.media_index = message.extra.media.length - 1;
        }
        if (typeof message.extra.media_display !== 'string') {
            message.extra.media_display = 'gallery';
        }
        if (typeof ctx.updateMessageBlock === 'function') {
            ctx.updateMessageBlock(idx, message, { rerenderMessage: true });
        }
        // Fallback for older ST versions that do not render extra.media
        const mesEl = document.querySelector(`.mes[mesid="${idx}"]`);
        if (mesEl && !mesEl.querySelector(`img[src="${CSS.escape(imageUrl)}"]`) && !mesEl.querySelector('.mes_media_container img')) {
            const mdImg = `\n\n![${cleanCaption}](${imageUrl})`;
            message.mes = `${message.mes || ''}${mdImg}`;
            if (typeof ctx.updateMessageBlock === 'function') {
                ctx.updateMessageBlock(idx, message);
            }
        }
    } else {
        const mdImg = `\n\n![${cleanCaption}](${imageUrl})`;
        message.mes = `${message.mes || ''}${mdImg}`;
        if (typeof ctx.updateMessageBlock === 'function') {
            ctx.updateMessageBlock(idx, message);
        }
    }

    if (typeof ctx.saveChat === 'function') {
        await ctx.saveChat();
    }
    return true;
}

/**
 * Sync the optional prompt injection rule into SillyTavern's prompt builder.
 */
function syncPromptInjection() {
    const ctx = getCtx();
    if (typeof ctx?.setExtensionPrompt !== 'function') return;
    const s = getSettings();
    if (s.enabled && s.injectPromptToChat && s.injectTemplate.trim()) {
        ctx.setExtensionPrompt(
            INJECT_PROMPT_KEY,
            s.injectTemplate.trim(),
            1,
            Number(s.injectDepth) || 1,
            false,
            0,
        );
    } else {
        ctx.setExtensionPrompt(INJECT_PROMPT_KEY, '', 1, 1, false, 0);
    }
}

/**
 * Load an extension HTML template with relative fetch fallback.
 * @param {string} templateName - without .html
 * @returns {Promise<string>}
 */
async function loadTemplateHtml(templateName) {
    const ctx = getCtx();
    if (typeof ctx?.renderExtensionTemplateAsync === 'function') {
        try {
            return await ctx.renderExtensionTemplateAsync(EXTENSION_FOLDER, templateName, {});
        } catch (err) {
            console.warn(`[CustomImageGen] renderExtensionTemplateAsync(${templateName}) 回退至 fetch：`, err);
        }
    }
    const url = new URL(`./${templateName}.html`, import.meta.url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`无法加载 ${templateName}.html (HTTP ${res.status})`);
    return await res.text();
}

/**
 * Clamp element coordinates within the current viewport.
 * @param {number} left
 * @param {number} top
 * @param {number} width
 * @param {number} height
 * @param {number} [pad]
 * @returns {{ left: number, top: number }}
 */
function clampPosition(left, top, width, height, pad = 6) {
    const maxLeft = Math.max(pad, window.innerWidth - width - pad);
    const maxTop = Math.max(pad, window.innerHeight - height - pad);
    return {
        left: Math.min(Math.max(pad, left), maxLeft),
        top: Math.min(Math.max(pad, top), maxTop),
    };
}

/**
 * Apply saved floating ball position, visibility, and opacity.
 */
function syncFloatingBall() {
    const fab = document.getElementById('cig_fab');
    const win = document.getElementById('cig_window');
    if (!fab) return;
    const s = getSettings();
    const visible = Boolean(s.floatingBallEnabled);
    fab.classList.toggle('hidden', !visible);
    fab.style.opacity = String(Math.min(1, Math.max(0.3, Number(s.floatingBallOpacity) || 0.9)));
    fab.classList.toggle('is-open', Boolean(win && !win.classList.contains('hidden')));

    if (s.floatingBallPos && Number.isFinite(s.floatingBallPos.left) && Number.isFinite(s.floatingBallPos.top)) {
        const { left, top } = clampPosition(s.floatingBallPos.left, s.floatingBallPos.top, 48, 48, 8);
        fab.style.left = `${left}px`;
        fab.style.top = `${top}px`;
        fab.style.right = 'auto';
        fab.style.bottom = 'auto';
    } else {
        fab.style.left = '';
        fab.style.top = '';
        fab.style.right = '22px';
        fab.style.bottom = '92px';
    }

    updateFloatingIndicators();
}

/**
 * Update spinner/badge state on both the floating ball and window header.
 */
function updateFloatingIndicators() {
    const icon = document.getElementById('cig_fab_icon');
    const badge = document.getElementById('cig_fab_badge');
    const pill = document.getElementById('cig_win_status_pill');

    if (icon) {
        icon.className = isGenerating ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-paintbrush';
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
        if (isGenerating) {
            pill.classList.remove('hidden');
            pill.textContent = '生成中...';
        } else {
            pill.classList.add('hidden');
            pill.textContent = '';
        }
    }
}

/**
 * Apply saved position, size, and maximized state to the floating window.
 */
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

    const w = Math.min(window.innerWidth * 0.96, Math.max(340, Number(s.floatingWinSize?.width) || 680));
    const h = Math.min(window.innerHeight * 0.92, Math.max(360, Number(s.floatingWinSize?.height) || 640));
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

/**
 * Reset both floating ball and main window to default safe positions.
 */
function resetFloatingPositions() {
    const s = getSettings();
    s.floatingBallPos = null;
    s.floatingWinPos = null;
    s.floatingWinSize = { width: 680, height: 640 };
    s.floatingWinMaximized = false;
    s.floatingBallEnabled = true;
    saveSettings();
    const fabCb = document.getElementById('cig_fab_enabled');
    if (fabCb) fabCb.checked = true;
    syncFloatingBall();
    applyWindowGeometry();
    notify('success', '已重置悬浮球与悬浮窗位置');
}

/**
 * Switch the active tab inside the floating window.
 * @param {string} tabName - studio | gallery | import | presets | api | chat
 */
function switchTab(tabName) {
    const win = document.getElementById('cig_window');
    if (!win) return;
    const valid = new Set(['studio', 'gallery', 'import', 'presets', 'api', 'chat']);
    const target = valid.has(tabName) ? tabName : 'studio';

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
    if (target === 'import') renderSnippetList();
    if (target === 'studio') syncStudioDropdowns();
}

/**
 * Show the unified floating window, optionally targeting a tab or chat message.
 * @param {object} [opts]
 * @param {string} [opts.tab]
 * @param {number|null} [opts.messageIndex]
 * @param {string} [opts.initialPrompt]
 * @param {string} [opts.initialNegative]
 * @param {number} [opts.width]
 * @param {number} [opts.height]
 * @param {boolean} [opts.applyAffixes]
 */
function openFloatingWindow(opts = {}) {
    const win = document.getElementById('cig_window');
    if (!win) return;
    const s = getSettings();

    applyWindowGeometry();
    win.classList.remove('hidden');
    unseenCount = 0;
    syncFloatingBall();

    const targetTab = opts.tab || (opts.initialPrompt !== undefined || opts.messageIndex !== undefined ? 'studio' : s.activeTab || 'studio');
    switchTab(targetTab);

    if (opts.messageIndex !== undefined) {
        studioMessageIndex = Number.isInteger(opts.messageIndex) ? opts.messageIndex : null;
        if (studioMessageIndex !== null && opts.initialPrompt === undefined) {
            const msg = getCtx()?.chat?.[studioMessageIndex];
            if (msg?.mes) {
                const promptEl = document.getElementById('cig_st_prompt');
                if (promptEl) {
                    promptEl.value = String(msg.mes).replace(/<[^>]+>/g, '').trim().slice(0, 800);
                }
            }
        }
        syncTargetBar();
    }

    if (opts.initialPrompt !== undefined) {
        const promptEl = document.getElementById('cig_st_prompt');
        if (promptEl) promptEl.value = opts.initialPrompt;
    }
    if (opts.initialNegative !== undefined) {
        const negEl = document.getElementById('cig_st_neg');
        if (negEl) negEl.value = opts.initialNegative;
    }
    if (opts.width !== undefined) {
        const wEl = document.getElementById('cig_st_w');
        if (wEl) wEl.value = alignTo16(opts.width, 1024);
    }
    if (opts.height !== undefined) {
        const hEl = document.getElementById('cig_st_h');
        if (hEl) hEl.value = alignTo16(opts.height, 1024);
    }
    if (opts.applyAffixes !== undefined) {
        const affixEl = document.getElementById('cig_st_affix');
        if (affixEl) affixEl.checked = Boolean(opts.applyAffixes);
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

function syncTargetBar() {
    const bar = document.getElementById('cig_st_target_bar');
    const label = document.getElementById('cig_st_target_label');
    if (!bar || !label) return;
    if (studioMessageIndex !== null && studioMessageIndex >= 0) {
        bar.classList.remove('hidden');
        label.textContent = `当前目标：第 ${studioMessageIndex + 1} 条消息（扩写与插入将绑定该消息）`;
    } else {
        bar.classList.add('hidden');
        label.textContent = '';
    }
}

/**
 * Keep Studio API / Preset / Snippet dropdowns synced with latest settings.
 */
function syncStudioDropdowns() {
    const s = getSettings();
    const apiSel = document.getElementById('cig_st_api');
    const presetSel = document.getElementById('cig_st_preset');
    const snipSel = document.getElementById('cig_st_snippet');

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

    if (snipSel) {
        const prev = snipSel.value;
        snipSel.innerHTML = `<option value="">-- 从片段库快速填入 --</option>` +
            s.promptSnippets
                .map(x => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.title)}</option>`)
                .join('');
        if (prev && s.promptSnippets.some(x => x.id === prev)) {
            snipSel.value = prev;
        }
    }
}

/**
 * Initialize Studio defaults (negative prompt, size, affixes) from active preset/API.
 */
function applyPresetDefaultsToStudio(preset) {
    if (!preset) return;
    const negEl = document.getElementById('cig_st_neg');
    const affixEl = document.getElementById('cig_st_affix');
    const wEl = document.getElementById('cig_st_w');
    const hEl = document.getElementById('cig_st_h');

    if (negEl) negEl.value = preset.negativePrompt || '';
    if (affixEl) affixEl.checked = !preset.rawMode;
    if (preset.recommendedSize && wEl && hEl) {
        const sz = parseSize(preset.recommendedSize);
        wEl.value = sz.width;
        hEl.value = sz.height;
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

    document.getElementById('cig_api_type').value = active.type || API_TYPES.OPENAI;
    document.getElementById('cig_api_url').value = active.baseUrl || '';
    document.getElementById('cig_api_key').value = active.apiKey || '';
    document.getElementById('cig_api_model').value = active.model || '';
    document.getElementById('cig_api_response_format').value = active.responseFormat ?? 'b64_json';
    document.getElementById('cig_api_width').value = active.width ?? 1024;
    document.getElementById('cig_api_height').value = active.height ?? 1024;
    document.getElementById('cig_api_n').value = active.n ?? 1;
    document.getElementById('cig_api_steps').value = active.steps ?? 50;
    document.getElementById('cig_api_cfg').value = active.cfg ?? 3.0;
    document.getElementById('cig_api_seed').value = active.seed ?? -1;
    document.getElementById('cig_api_sampler').value = active.sampler || '';
    document.getElementById('cig_api_timeout').value = active.timeoutSec ?? 120;
    document.getElementById('cig_api_method').value = active.method || 'POST';
    document.getElementById('cig_api_response_path').value = active.responsePath || '';
    document.getElementById('cig_api_headers_json').value = active.headersJson || '{}';
    document.getElementById('cig_api_body_template').value = active.bodyTemplate || '';
    document.getElementById('cig_api_extra_json').value = active.extraParamsJson || '{}';
    document.getElementById('cig_api_proxy').checked = Boolean(active.useCorsProxy);

    document.getElementById('cig_custom_protocol_block')?.classList.toggle('hidden', active.type !== API_TYPES.CUSTOM);
    syncStudioDropdowns();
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
    syncStudioDropdowns();
}

function renderChatPanel() {
    const s = getSettings();
    document.getElementById('cig_enabled').checked = Boolean(s.enabled);
    document.getElementById('cig_fab_enabled').checked = Boolean(s.floatingBallEnabled);
    document.getElementById('cig_fab_opacity').value = String(s.floatingBallOpacity ?? 0.9);
    const opLabel = document.getElementById('cig_fab_opacity_val');
    if (opLabel) opLabel.textContent = `${Math.round((Number(s.floatingBallOpacity) || 0.9) * 100)}%`;

    document.getElementById('cig_insert_mode').value = s.insertMode || INSERT_MODES.MEDIA;
    document.getElementById('cig_save_to_server').checked = Boolean(s.saveToServer);
    document.getElementById('cig_show_msg_btn').checked = Boolean(s.showMessageButton);
    document.getElementById('cig_show_input_btn').checked = Boolean(s.showInputButton);
    document.getElementById('cig_max_history').value = s.maxHistory ?? 30;
    document.getElementById('cig_llm_ctx_count').value = s.llmContextMessages ?? 4;
    document.getElementById('cig_llm_use_ctx').checked = Boolean(s.llmUseChatContext);
    document.getElementById('cig_auto_detect').checked = Boolean(s.autoDetectTag);
    document.getElementById('cig_auto_regex').value = s.autoTagRegex || '';
    document.getElementById('cig_strip_tag').checked = Boolean(s.stripDetectedTag);
    document.getElementById('cig_inject_prompt').checked = Boolean(s.injectPromptToChat);
    document.getElementById('cig_inject_template').value = s.injectTemplate || '';
    const depthLabel = document.getElementById('cig_inject_depth_val');
    if (depthLabel) depthLabel.textContent = String(s.injectDepth ?? 1);
}

function renderSnippetList() {
    const s = getSettings();
    const listEl = document.getElementById('cig_snippet_list');
    const countEl = document.getElementById('cig_snippet_count');
    const searchEl = document.getElementById('cig_snippet_search');
    if (!listEl) return;

    const query = String(searchEl?.value || '').trim().toLowerCase();
    const filtered = s.promptSnippets.filter(item => {
        if (!query) return true;
        return [item.title, item.category, item.prompt, ...(item.tags || [])]
            .join(' ')
            .toLowerCase()
            .includes(query);
    });

    if (countEl) countEl.textContent = String(s.promptSnippets.length);
    syncStudioDropdowns();

    if (filtered.length === 0) {
        listEl.innerHTML = `<div class="cig-hint" style="text-align:center;padding:12px;">暂无匹配的提示词片段</div>`;
        return;
    }

    listEl.innerHTML = filtered
        .map(item => `
            <div class="cig-snippet-card" data-snip-id="${escapeHtml(item.id)}">
                <div class="cig-snippet-header">
                    <span class="cig-snippet-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
                    <span class="cig-snippet-badge">${escapeHtml(item.category || '片段')}</span>
                </div>
                <div class="cig-snippet-text">${escapeHtml(item.prompt)}</div>
                <div class="cig-snippet-actions">
                    <button type="button" class="menu_button cig-btn-sm" data-snip-act="studio">
                        <i class="fa-solid fa-wand-magic-sparkles"></i> 生图
                    </button>
                    <button type="button" class="menu_button cig-btn-sm" data-snip-act="prefix" title="追加到当前预设前置词">
                        +前置
                    </button>
                    <button type="button" class="menu_button cig-btn-sm" data-snip-act="suffix" title="追加到当前预设后置词">
                        +后置
                    </button>
                    <button type="button" class="menu_button cig-btn-sm" data-snip-act="copy" title="复制提示词">
                        <i class="fa-solid fa-copy"></i>
                    </button>
                    <button type="button" class="menu_button cig-btn-sm" data-snip-act="delete" title="删除片段">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </div>
        `)
        .join('');
}

function renderGallery() {
    const s = getSettings();
    const grid = document.getElementById('cig_gal_grid');
    const countEl = document.getElementById('cig_gal_count');
    const searchEl = document.getElementById('cig_gal_search');
    if (!grid) return;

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
        grid.innerHTML = `<div class="cig-hint" style="padding:24px;text-align:center;grid-column:1/-1;">暂无匹配的生图记录</div>`;
        return;
    }

    grid.innerHTML = filtered
        .map(h => `
            <div class="cig-gallery-card" data-hist-id="${escapeHtml(h.id)}">
                <img src="${escapeHtml(h.url)}" alt="${escapeHtml(h.presetName || '')}" loading="lazy" />
                <div class="cig-gallery-meta">
                    <div><strong>${escapeHtml(h.presetName || '生图')}</strong> · ${escapeHtml(h.size || '')}</div>
                    <div class="cig-gallery-prompt" title="${escapeHtml(h.prompt)}">${escapeHtml(h.prompt)}</div>
                    <div class="cig-gallery-actions">
                        <button type="button" class="menu_button cig-btn-sm" data-hist-act="insert" title="插入最新消息">
                            <i class="fa-solid fa-paper-plane"></i>
                        </button>
                        <button type="button" class="menu_button cig-btn-sm" data-hist-act="reuse" title="载入工作台重画">
                            <i class="fa-solid fa-rotate-right"></i>
                        </button>
                        <button type="button" class="menu_button cig-btn-sm" data-hist-act="copy" title="复制提示词">
                            <i class="fa-solid fa-copy"></i>
                        </button>
                        <button type="button" class="menu_button cig-btn-sm" data-hist-act="download" title="下载">
                            <i class="fa-solid fa-download"></i>
                        </button>
                        <button type="button" class="menu_button cig-btn-sm" data-hist-act="delete" title="删除">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
            </div>
        `)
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

/**
 * Enable pointer-based dragging on the floating ball (distinguishing click vs drag).
 */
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
        const { left, top } = clampPosition(origLeft + dx, origTop + dy, fab.offsetWidth || 48, fab.offsetHeight || 48, 8);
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

/**
 * Enable pointer-based dragging on the floating window header + resize persistence.
 */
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

    // Double click header toggles maximize
    header.addEventListener('dblclick', e => {
        if (e.target.closest('button')) return;
        const s = getSettings();
        s.floatingWinMaximized = !s.floatingWinMaximized;
        saveSettings();
        applyWindowGeometry();
    });

    // Persist manual resize on desktop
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

    // Re-clamp on viewport resize
    window.addEventListener('resize', () => {
        syncFloatingBall();
        if (!win.classList.contains('hidden')) {
            applyWindowGeometry();
        }
    });

    // ESC closes floating window if no modal dialog sits above it
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (win.classList.contains('hidden')) return;
        if (document.querySelector('dialog[open]')) return;
        closeFloatingWindow();
    });
}

/**
 * Bind events inside the minimal Extensions drawer launcher card.
 */
function bindLauncherEvents() {
    document.getElementById('cig_launcher_open_btn')?.addEventListener('click', () => {
        openFloatingWindow();
    });
    document.getElementById('cig_launcher_reset_pos_btn')?.addEventListener('click', () => {
        resetFloatingPositions();
    });
}

/**
 * Bind all interactions inside the unified floating window.
 */
function bindPanelEvents() {
    const win = document.getElementById('cig_window');
    if (!win) return;

    // Window controls
    document.getElementById('cig_win_min_btn').addEventListener('click', () => closeFloatingWindow());
    document.getElementById('cig_win_close_btn').addEventListener('click', () => closeFloatingWindow());
    document.getElementById('cig_win_max_btn').addEventListener('click', () => {
        const s = getSettings();
        s.floatingWinMaximized = !s.floatingWinMaximized;
        saveSettings();
        applyWindowGeometry();
    });

    // Tabs
    win.querySelectorAll('.cig-tab').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Studio tab events
    document.getElementById('cig_st_clear_target_btn').addEventListener('click', () => {
        studioMessageIndex = null;
        syncTargetBar();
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

    document.getElementById('cig_st_load_snip').addEventListener('click', () => {
        const s = getSettings();
        const id = document.getElementById('cig_st_snippet').value;
        const item = s.promptSnippets.find(x => x.id === id);
        if (!item) return;
        document.getElementById('cig_st_prompt').value = item.prompt;
        if (item.negativePrompt) document.getElementById('cig_st_neg').value = item.negativePrompt;
    });

    document.getElementById('cig_st_clear_btn').addEventListener('click', () => {
        document.getElementById('cig_st_prompt').value = '';
        document.getElementById('cig_st_status').textContent = '';
    });

    document.getElementById('cig_st_save_snip_btn').addEventListener('click', async () => {
        const promptText = document.getElementById('cig_st_prompt').value.trim();
        if (!promptText) {
            notify('warning', '请先输入正向提示词');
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
        statusEl.textContent = '正在调用酒馆 LLM 扩写...';
        try {
            const expanded = await enhancePromptWithLLM({
                sourceText: document.getElementById('cig_st_prompt').value,
                systemPrompt: preset.systemPrompt,
                useChatContext: s.llmUseChatContext,
                contextMessages: s.llmContextMessages,
                messageIndex: studioMessageIndex,
            });
            document.getElementById('cig_st_prompt').value = expanded;
            statusEl.textContent = `扩写完成（${expanded.length} 字符）`;
        } catch (err) {
            statusEl.textContent = `扩写失败：${err.message}`;
            notify('error', `LLM 扩写失败：${err.message}`);
        } finally {
            btn.disabled = false;
        }
    });

    document.getElementById('cig_st_cancel_btn').addEventListener('click', () => {
        if (activeAbortController) activeAbortController.abort();
    });

    document.getElementById('cig_st_gen_btn').addEventListener('click', () => runStudioGeneration());

    // Gallery tab events
    document.getElementById('cig_gal_search').addEventListener('input', () => renderGallery());
    document.getElementById('cig_gal_clear').addEventListener('click', async () => {
        if (!(await askConfirm('清空历史', '确定清空全部生图历史记录吗？'))) return;
        const s = getSettings();
        s.history = [];
        saveSettings();
        renderGallery();
    });
    document.getElementById('cig_gal_grid').addEventListener('click', async e => {
        const card = e.target.closest('.cig-gallery-card');
        if (!card) return;
        const s = getSettings();
        const item = s.history.find(x => x.id === card.dataset.histId);
        if (!item) return;

        if (e.target.tagName === 'IMG') {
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

    // External Import tab events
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
            const fileName = url.split('/').pop()?.split('?')[0] || 'remote.txt';
            updateImportPreview(fileName);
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
        const ok = await askConfirm(
            '覆盖扩写规则',
            `将外部文本（${parsed.rawCleaned.length} 字符）设为预设“${cur.name}”的 LLM 扩写系统提示词？`,
        );
        if (!ok) return;
        cur.systemPrompt = parsed.rawCleaned;
        saveSettings();
        renderPresetPanel();
        notify('success', `已更新预设“${cur.name}”的扩写规则`);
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
            notify('success', `已导入 ${parsed.presets.length} 个预设${parsed.snippets.length ? `及 ${parsed.snippets.length} 条片段` : ''}`);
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
            if (parsed?.presets?.length) {
                notify('info', '检测到预设包 JSON，请点击「导入为新预设」按钮');
            } else {
                notify('warning', '未解析到可导入的提示词片段');
            }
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

    // Snippet library events
    document.getElementById('cig_snippet_search').addEventListener('input', () => renderSnippetList());
    document.getElementById('cig_snippet_export_btn').addEventListener('click', () => {
        const s = getSettings();
        downloadTextFile('cig-snippets.json', JSON.stringify({ promptSnippets: s.promptSnippets }, null, 2));
    });
    document.getElementById('cig_snippet_clear_btn').addEventListener('click', async () => {
        if (!(await askConfirm('清空导入片段', '确定删除所有外部导入的片段吗？（保留示例片段）'))) return;
        const s = getSettings();
        s.promptSnippets = s.promptSnippets.filter(item => item.source === 'builtin');
        saveSettings();
        renderSnippetList();
    });
    document.getElementById('cig_snippet_list').addEventListener('click', async e => {
        const btn = e.target.closest('button[data-snip-act]');
        if (!btn) return;
        const card = e.target.closest('.cig-snippet-card');
        const s = getSettings();
        const item = s.promptSnippets.find(x => x.id === card?.dataset.snipId);
        if (!item) return;

        const act = btn.dataset.snipAct;
        if (act === 'studio') {
            openFloatingWindow({
                tab: 'studio',
                initialPrompt: item.prompt,
                initialNegative: item.negativePrompt || '',
            });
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
            s.promptSnippets = s.promptSnippets.filter(x => x.id !== item.id);
            saveSettings();
            renderSnippetList();
        }
    });

    // Presets tab events
    document.getElementById('cig_preset_select').addEventListener('change', e => {
        getSettings().activePresetId = e.target.value;
        saveSettings();
        renderPresetPanel();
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
        const s = getSettings();
        downloadTextFile('cig-presets-all.json', JSON.stringify({ promptPresets: s.promptPresets }, null, 2));
    });
    document.getElementById('cig_preset_goto_import').addEventListener('click', () => switchTab('import'));

    // API tab events
    document.getElementById('cig_api_profile_select').addEventListener('change', e => {
        getSettings().activeApiProfileId = e.target.value;
        saveSettings();
        renderApiPanel();
    });
    document.getElementById('cig_api_add').addEventListener('click', async () => {
        const name = await askInput('新建 API 配置', '请输入配置名称：', '新 API 配置');
        if (!name?.trim()) return;
        const s = getSettings();
        const item = {
            ...cloneData(DEFAULT_API_PROFILES[0]),
            id: makeId('api'),
            name: name.trim(),
        };
        s.apiProfiles.push(item);
        s.activeApiProfileId = item.id;
        saveSettings();
        renderApiPanel();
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
                document.getElementById('cig_custom_protocol_block')?.classList.toggle('hidden', raw !== API_TYPES.CUSTOM);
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
    bindApiField('cig_api_width', 'width', v => alignTo16(v, 1024));
    bindApiField('cig_api_height', 'height', v => alignTo16(v, 1024));
    bindApiField('cig_api_n', 'n', v => Math.max(1, Math.min(8, Number(v) || 1)));
    bindApiField('cig_api_steps', 'steps', v => Math.max(1, Number(v) || 50));
    bindApiField('cig_api_cfg', 'cfg', v => Number(v) || 3);
    bindApiField('cig_api_seed', 'seed', v => Number.isFinite(Number(v)) ? Number(v) : -1);
    bindApiField('cig_api_sampler', 'sampler', v => String(v).trim());
    bindApiField('cig_api_timeout', 'timeoutSec', v => Math.max(10, Number(v) || 120));
    bindApiField('cig_api_method', 'method');
    bindApiField('cig_api_response_path', 'responsePath', v => String(v).trim());
    bindApiField('cig_api_headers_json', 'headersJson');
    bindApiField('cig_api_body_template', 'bodyTemplate');
    bindApiField('cig_api_extra_json', 'extraParamsJson');
    bindApiField('cig_api_proxy', 'useCorsProxy', Boolean);

    document.getElementById('cig_api_key_toggle').addEventListener('click', () => {
        const input = document.getElementById('cig_api_key');
        const icon = document.querySelector('#cig_api_key_toggle i');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        if (icon) icon.className = show ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
    });

    document.getElementById('cig_api_test_btn').addEventListener('click', async () => {
        const profile = getActiveApiProfile();
        const preset = getActivePreset();
        const testBtn = document.getElementById('cig_api_test_btn');
        testBtn.disabled = true;
        isGenerating = true;
        updateFloatingIndicators();
        try {
            notify('info', `正在向 ${profile.name} 发送测试请求...`);
            const testPrompt = 'A cute glowing glass lantern resting on moss-covered stone in a quiet twilight forest, soft warm light, detailed illustration.';
            const result = await generateImage({
                profile,
                prompt: testPrompt,
                negativePrompt: preset?.negativePrompt || '',
                width: Math.min(profile.width || 1024, 1024),
                height: Math.min(profile.height || 1024, 1024),
                n: 1,
            });
            const savedUrl = await persistImageToServer(result.images[0], getSettings().saveToServer);
            pushHistory({
                url: savedUrl,
                prompt: testPrompt,
                negativePrompt: preset?.negativePrompt || '',
                presetName: 'API 测试',
                profileName: profile.name,
                size: `${Math.min(profile.width || 1024, 1024)}x${Math.min(profile.height || 1024, 1024)}`,
            });
            notify('success', '测试生图成功！已存入画廊并弹出预览');
            await openImageLightbox(savedUrl, `测试成功 (${profile.name})`);
        } catch (err) {
            notify('error', `测试失败：${err.message}`);
        } finally {
            isGenerating = false;
            updateFloatingIndicators();
            testBtn.disabled = false;
        }
    });

    // General Settings tab events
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
    bindSetting('cig_enabled', 'enabled', Boolean, () => {
        syncMessageButtons();
        syncInputButton();
        syncPromptInjection();
    });
    bindSetting('cig_fab_enabled', 'floatingBallEnabled', Boolean, syncFloatingBall);
    bindSetting('cig_fab_opacity', 'floatingBallOpacity', v => Number(v) || 0.9, () => {
        const opLabel = document.getElementById('cig_fab_opacity_val');
        if (opLabel) opLabel.textContent = `${Math.round((Number(getSettings().floatingBallOpacity) || 0.9) * 100)}%`;
        syncFloatingBall();
    });
    bindSetting('cig_show_msg_btn', 'showMessageButton', Boolean, syncMessageButtons);
    bindSetting('cig_show_input_btn', 'showInputButton', Boolean, syncInputButton);
    bindSetting('cig_insert_mode', 'insertMode');
    bindSetting('cig_save_to_server', 'saveToServer', Boolean);
    bindSetting('cig_max_history', 'maxHistory', v => Math.max(5, Math.min(200, Number(v) || 30)));
    bindSetting('cig_llm_ctx_count', 'llmContextMessages', v => Math.max(0, Math.min(20, Number(v) || 0)));
    bindSetting('cig_llm_use_ctx', 'llmUseChatContext', Boolean);
    bindSetting('cig_auto_detect', 'autoDetectTag', Boolean);
    bindSetting('cig_auto_regex', 'autoTagRegex');
    bindSetting('cig_strip_tag', 'stripDetectedTag', Boolean);
    bindSetting('cig_inject_prompt', 'injectPromptToChat', Boolean, syncPromptInjection);
    bindSetting('cig_inject_template', 'injectTemplate', v => v, syncPromptInjection);

    document.getElementById('cig_reset_floating_pos_btn').addEventListener('click', () => {
        resetFloatingPositions();
    });

    document.getElementById('cig_backup_export_btn').addEventListener('click', () => {
        const s = cloneData(getSettings());
        const safeBackup = {
            ...s,
            apiProfiles: s.apiProfiles.map(p => ({ ...p, apiKey: '' })),
            history: [],
        };
        downloadTextFile('custom-image-gen-backup.json', JSON.stringify(safeBackup, null, 2));
        notify('info', '已导出配置备份（为安全起见已清空 API Key 和图片历史）');
    });

    document.getElementById('cig_reset_defaults_btn').addEventListener('click', async () => {
        if (!(await askConfirm('恢复默认预设', '这将恢复内置提示词预设，不影响已有的 API Key，确定继续？'))) return;
        const s = getSettings();
        s.promptPresets = cloneData(DEFAULT_PROMPT_PRESETS);
        s.activePresetId = s.promptPresets[0].id;
        saveSettings();
        renderPresetPanel();
        notify('success', '已恢复默认提示词预设');
    });
}

/**
 * Execute image generation from the unified Studio tab.
 */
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

    const s = getSettings();
    const profile = s.apiProfiles.find(x => x.id === document.getElementById('cig_st_api').value) || getActiveApiProfile();
    const preset = s.promptPresets.find(x => x.id === document.getElementById('cig_st_preset').value) || getActivePreset();
    const finalPrompt = buildFinalPrompt(rawInput, preset, {
        applyAffixes: document.getElementById('cig_st_affix').checked,
    });
    const finalNeg = document.getElementById('cig_st_neg').value.trim();
    const width = alignTo16(document.getElementById('cig_st_w').value, 1024);
    const height = alignTo16(document.getElementById('cig_st_h').value, 1024);
    const n = Math.max(1, Math.min(4, Number(document.getElementById('cig_st_n').value) || 1));

    activeAbortController = new AbortController();
    isGenerating = true;
    updateFloatingIndicators();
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
                size: `${width}x${height}`,
            });
        }

        const targetMsgIdx = studioMessageIndex;
        preview.innerHTML = `
            <div class="cig-studio-images">
                ${savedUrls.map((url, i) => `
                    <div class="cig-studio-img-wrap" data-img-idx="${i}">
                        <img src="${escapeHtml(url)}" alt="Generated ${i + 1}" />
                        <div class="cig-row cig-row-wrap">
                            <button type="button" class="menu_button cig-btn-sm" data-img-act="insert">
                                <i class="fa-solid fa-paper-plane"></i> 插入聊天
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
                const ok = await attachImageToMessage(
                    targetMsgIdx ?? (getCtx()?.chat?.length - 1),
                    url,
                    finalPrompt.slice(0, 80),
                );
                if (ok) notify('success', '已插入到聊天消息');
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
    notify('success', `批量导入完成：${totalPresets} 个预设，${totalSnippets} 条提示词片段`);
}

function syncMessageButtons() {
    const s = getSettings();
    const shouldShow = s.enabled && s.showMessageButton;
    if (!shouldShow) {
        document.querySelectorAll(`.${MSG_BTN_CLASS}`).forEach(el => el.remove());
        return;
    }
    document.querySelectorAll('.mes').forEach(ensureMessageButton);
}

function ensureMessageButton(mesEl) {
    const s = getSettings();
    if (!s.enabled || !s.showMessageButton || !mesEl) return;
    const container = mesEl.querySelector('.extraMesButtons');
    if (!container || container.querySelector(`.${MSG_BTN_CLASS}`)) return;

    const btn = document.createElement('div');
    btn.className = `mes_button fa-solid fa-paintbrush ${MSG_BTN_CLASS}`;
    btn.title = '打开生图悬浮窗并绑定此消息';
    btn.addEventListener('click', e => {
        e.stopPropagation();
        const mesId = Number(mesEl.getAttribute('mesid'));
        openFloatingWindow({
            tab: 'studio',
            messageIndex: Number.isFinite(mesId) ? mesId : null,
        });
    });
    container.prepend(btn);
}

function syncInputButton() {
    const s = getSettings();
    const existing = document.getElementById(INPUT_BTN_ID);
    if (!s.enabled || !s.showInputButton) {
        existing?.remove();
        return;
    }
    if (existing) return;
    const host = document.getElementById('leftSendForm');
    if (!host) return;

    const btn = document.createElement('div');
    btn.id = INPUT_BTN_ID;
    btn.className = 'fa-solid fa-paintbrush interactable cig-input-btn';
    btn.title = '打开自定义生图悬浮窗';
    btn.setAttribute('tabindex', '0');
    btn.addEventListener('click', () => toggleFloatingWindow());
    host.appendChild(btn);
}

async function handleAutoDetectMessage(messageIndex) {
    const s = getSettings();
    if (!s.enabled || !s.autoDetectTag) return;
    const ctx = getCtx();
    const message = ctx?.chat?.[messageIndex];
    if (!message || message.is_user || !message.mes) return;

    let regex;
    try {
        regex = new RegExp(s.autoTagRegex, 'i');
    } catch (err) {
        console.warn('[CustomImageGen] 自动检测正则无效：', err);
        return;
    }

    const match = message.mes.match(regex);
    if (!match) return;
    const extracted = String(match[1] ?? match[0] ?? '').trim();
    if (!extracted) return;

    const profile = getActiveApiProfile();
    const preset = getActivePreset();
    const finalPrompt = buildFinalPrompt(extracted, preset);
    const sz = parseSize(preset.recommendedSize, profile.width, profile.height);

    isGenerating = true;
    updateFloatingIndicators();
    notify('info', '检测到生图标记，正在后台自动生图...');
    try {
        const result = await generateImage({
            profile,
            prompt: finalPrompt,
            negativePrompt: preset.negativePrompt || '',
            width: sz.width,
            height: sz.height,
            n: 1,
        });
        const savedUrl = await persistImageToServer(result.images[0], s.saveToServer);
        pushHistory({
            url: savedUrl,
            prompt: finalPrompt,
            negativePrompt: preset.negativePrompt || '',
            presetName: `${preset.name} (自动)`,
            profileName: profile.name,
            size: `${sz.width}x${sz.height}`,
        });

        if (s.stripDetectedTag) {
            message.mes = message.mes.replace(match[0], '').trim();
            ctx.updateMessageBlock?.(messageIndex, message);
        }
        await attachImageToMessage(messageIndex, savedUrl, finalPrompt.slice(0, 80));
        notify('success', '自动配图已完成');
    } catch (err) {
        notify('error', `自动生图失败：${err.message}`);
    } finally {
        isGenerating = false;
        updateFloatingIndicators();
    }
}

function registerSlashCommands() {
    const ctx = getCtx();
    const parser = ctx?.SlashCommandParser;
    const Command = ctx?.SlashCommand;
    const Arg = ctx?.SlashCommandArgument;
    const NamedArg = ctx?.SlashCommandNamedArgument;
    const ArgType = ctx?.ARGUMENT_TYPE;

    if (!parser?.addCommandObject || !Command) return;

    parser.addCommandObject(Command.fromProps({
        name: 'cimg',
        aliases: ['customimg'],
        returns: '生成的图片地址或路径',
        helpString: '调用自定义生图 API 生成图片。示例：<code>/cimg 一只坐在窗台的橘猫</code>，或 <code>/cimg open</code> 打开悬浮窗。',
        namedArgumentList: [
            NamedArg.fromProps({
                name: 'preset',
                description: '提示词预设名称（留空使用当前预设）',
                typeList: [ArgType.STRING],
                isRequired: false,
            }),
            NamedArg.fromProps({
                name: 'size',
                description: '分辨率，例如 1024x1024 或 1536x1024',
                typeList: [ArgType.STRING],
                isRequired: false,
            }),
            NamedArg.fromProps({
                name: 'mode',
                description: 'raw（原样发送）或 llm（先经酒馆 LLM 扩写）',
                typeList: [ArgType.STRING],
                defaultValue: 'raw',
                enumList: ['raw', 'llm'],
            }),
            NamedArg.fromProps({
                name: 'insert',
                description: '是否插入最新消息（on/off）',
                typeList: [ArgType.STRING],
                defaultValue: 'on',
                enumList: ['on', 'off'],
            }),
        ],
        unnamedArgumentList: [
            Arg.fromProps({
                description: '生图提示词或 open（打开悬浮窗）',
                typeList: [ArgType.STRING],
                isRequired: true,
            }),
        ],
        callback: async (namedArgs, unnamedArgs) => {
            const input = String(unnamedArgs || '').trim();
            if (input.toLowerCase() === 'open') {
                openFloatingWindow();
                return '';
            }
            const s = getSettings();
            if (!s.enabled) {
                notify('warning', '插件当前已禁用');
                return '';
            }
            if (!input) {
                notify('warning', '请提供提示词内容');
                return '';
            }
            const profile = getActiveApiProfile();
            const presetName = String(namedArgs.preset || '').trim();
            const preset = (presetName
                ? s.promptPresets.find(p => p.name === presetName || p.name.includes(presetName))
                : null) || getActivePreset();

            let promptText = input;
            if (String(namedArgs.mode || '').toLowerCase() === 'llm') {
                promptText = await enhancePromptWithLLM({
                    sourceText: input,
                    systemPrompt: preset.systemPrompt,
                    useChatContext: s.llmUseChatContext,
                    contextMessages: s.llmContextMessages,
                });
            }

            const finalPrompt = buildFinalPrompt(promptText, preset);
            const sz = namedArgs.size
                ? parseSize(namedArgs.size, profile.width, profile.height)
                : parseSize(preset.recommendedSize, profile.width, profile.height);

            isGenerating = true;
            updateFloatingIndicators();
            try {
                const result = await generateImage({
                    profile,
                    prompt: finalPrompt,
                    negativePrompt: preset.negativePrompt || '',
                    width: sz.width,
                    height: sz.height,
                    n: 1,
                });
                const savedUrl = await persistImageToServer(result.images[0], s.saveToServer);
                pushHistory({
                    url: savedUrl,
                    prompt: finalPrompt,
                    negativePrompt: preset.negativePrompt || '',
                    presetName: preset.name,
                    profileName: profile.name,
                    size: `${sz.width}x${sz.height}`,
                });

                if (String(namedArgs.insert || 'on').toLowerCase() !== 'off') {
                    await attachImageToMessage(getCtx()?.chat?.length - 1, savedUrl, finalPrompt.slice(0, 80));
                }
                return savedUrl;
            } finally {
                isGenerating = false;
                updateFloatingIndicators();
            }
        },
    }));
}

async function init() {
    if (initialized) return;
    initialized = true;

    const ctx = getCtx();
    if (!ctx) return;

    // 1. Minimal launcher card in Extensions drawer
    const settingsHtml = await loadTemplateHtml('settings');
    const mount = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (mount) {
        mount.insertAdjacentHTML('beforeend', settingsHtml);
    }

    // 2. Unified floating ball + floating window mounted to document.body
    const panelHtml = await loadTemplateHtml('panel');
    document.body.insertAdjacentHTML('beforeend', panelHtml);

    // 3. Render initial state and wire events
    renderApiPanel();
    renderPresetPanel();
    renderChatPanel();
    renderSnippetList();
    renderGallery();
    applyPresetDefaultsToStudio(getActivePreset());

    bindLauncherEvents();
    bindPanelEvents();
    setupFabDragging();
    setupWindowDraggingAndResize();
    registerSlashCommands();

    syncFloatingBall();
    applyWindowGeometry();
    syncPromptInjection();
    syncInputButton();
    syncMessageButtons();

    const { eventSource, event_types } = ctx;
    if (eventSource && event_types) {
        eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, idx => {
            const el = document.querySelector(`.mes[mesid="${idx}"]`);
            if (el) ensureMessageButton(el);
        });
        eventSource.on(event_types.USER_MESSAGE_RENDERED, idx => {
            const el = document.querySelector(`.mes[mesid="${idx}"]`);
            if (el) ensureMessageButton(el);
        });
        eventSource.on(event_types.CHAT_CHANGED, () => {
            setTimeout(() => {
                studioMessageIndex = null;
                syncTargetBar();
                syncMessageButtons();
                syncInputButton();
                syncPromptInjection();
            }, 150);
        });
        eventSource.on(event_types.MESSAGE_RECEIVED, idx => {
            handleAutoDetectMessage(idx);
        });
    }

    console.log('[CustomImageGen] 悬浮窗版扩展加载完成');
}

export function onEnable() {
    const s = getSettings();
    s.enabled = true;
    saveSettings();
    const cb = document.getElementById('cig_enabled');
    if (cb) cb.checked = true;
    syncFloatingBall();
    syncMessageButtons();
    syncInputButton();
    syncPromptInjection();
}

export function onDisable() {
    const s = getSettings();
    s.enabled = false;
    saveSettings();
    const cb = document.getElementById('cig_enabled');
    if (cb) cb.checked = false;
    closeFloatingWindow();
    syncMessageButtons();
    syncInputButton();
    syncPromptInjection();
}

(() => {
    const ctx = getCtx();
    if (ctx?.eventSource && ctx?.event_types?.APP_READY) {
        ctx.eventSource.on(ctx.event_types.APP_READY, () => {
            setTimeout(() => {
                init().catch(err => console.error('[CustomImageGen] 初始化失败：', err));
            }, 0);
        });
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            init().catch(err => console.error('[CustomImageGen] 初始化失败：', err));
        });
    } else {
        init().catch(err => console.error('[CustomImageGen] 初始化失败：', err));
    }
})();
