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

/**
 * Download text as a local JSON/text file.
 * @param {string} filename
 * @param {string} content
 * @param {string} [mime]
 */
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

/**
 * Copy text to clipboard with fallback.
 * @param {string} text
 */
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

/**
 * Download an image URL or Data URL.
 * @param {string} url
 * @param {string} [filename]
 */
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

/**
 * Open a fullscreen image preview popup.
 * @param {string} url
 * @param {string} [caption]
 */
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

/**
 * Record generated images into history.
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
        // Fallback: if updateMessageBlock isn't showing extra.media on older ST versions, also inject DOM preview
        if (typeof ctx.updateMessageBlock === 'function') {
            ctx.updateMessageBlock(idx, message, { rerenderMessage: true });
        }
        // Double-check if ST rendered the image; if not (e.g. older ST < 1.14), append inline Markdown cleanly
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
            1, // IN_CHAT
            Number(s.injectDepth) || 1,
            false,
            0, // SYSTEM
        );
    } else {
        ctx.setExtensionPrompt(INJECT_PROMPT_KEY, '', 1, 1, false, 0);
    }
}

/**
 * Load settings.html via SillyTavern helper with relative fetch fallback.
 * @returns {Promise<string>}
 */
async function loadSettingsHtml() {
    const ctx = getCtx();
    if (typeof ctx?.renderExtensionTemplateAsync === 'function') {
        try {
            return await ctx.renderExtensionTemplateAsync(EXTENSION_FOLDER, 'settings', {});
        } catch (err) {
            console.warn('[CustomImageGen] renderExtensionTemplateAsync 回退至 fetch：', err);
        }
    }
    const url = new URL('./settings.html', import.meta.url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`无法加载 settings.html (HTTP ${res.status})`);
    return await res.text();
}

/**
 * Populate API profile dropdown and form fields.
 */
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

    const customBlock = document.getElementById('cig_custom_protocol_block');
    customBlock?.classList.toggle('hidden', active.type !== API_TYPES.CUSTOM);
}

/**
 * Populate Prompt Presets dropdown and form fields.
 */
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
}

/**
 * Populate Chat & automation fields.
 */
function renderChatPanel() {
    const s = getSettings();
    document.getElementById('cig_enabled').checked = Boolean(s.enabled);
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

/**
 * Render the searchable external prompt snippet library.
 */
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

/**
 * Parse and update the live import preview box.
 */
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
 * Prompt the user for a text string using SillyTavern Popup or browser prompt fallback.
 * @param {string} title
 * @param {string} message
 * @param {string} [defaultValue]
 * @returns {Promise<string|null>}
 */
async function askInput(title, message, defaultValue = '') {
    const ctx = getCtx();
    if (ctx?.Popup?.show?.input) {
        return await ctx.Popup.show.input(title, message, defaultValue);
    }
    return window.prompt(`${title}\n${message}`, defaultValue);
}

/**
 * Ask user confirmation via SillyTavern Popup or browser confirm fallback.
 * @param {string} title
 * @param {string} message
 * @returns {Promise<boolean>}
 */
async function askConfirm(title, message) {
    const ctx = getCtx();
    if (ctx?.Popup?.show?.confirm) {
        const res = await ctx.Popup.show.confirm(title, message);
        return res === ctx.POPUP_RESULT.AFFIRMATIVE;
    }
    return window.confirm(`${title}\n${message}`);
}

/**
 * Bind all event listeners inside the extension settings drawer.
 */
function bindSettingsEvents() {
    const root = document.getElementById('custom_image_gen_settings');
    if (!root) return;

    // Tabs
    root.querySelectorAll('.cig-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            root.querySelectorAll('.cig-tab').forEach(b => b.classList.toggle('active', b === btn));
            root.querySelectorAll('.cig-tab-panel').forEach(panel => {
                panel.classList.toggle('active', panel.dataset.panel === tab);
            });
        });
    });

    // Header actions
    document.getElementById('cig_enabled').addEventListener('change', e => {
        const s = getSettings();
        s.enabled = e.target.checked;
        saveSettings();
        syncMessageButtons();
        syncInputButton();
        syncPromptInjection();
    });
    document.getElementById('cig_open_studio_btn').addEventListener('click', () => openStudioPopup());
    document.getElementById('cig_open_gallery_btn').addEventListener('click', () => openGalleryPopup());

    // API profile selection & CRUD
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

    // API fields live binding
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
            notify('success', '测试生图成功！已弹出预览');
            await openImageLightbox(savedUrl, `测试成功 (${profile.name})`);
        } catch (err) {
            notify('error', `测试失败：${err.message}`);
        } finally {
            testBtn.disabled = false;
        }
    });

    // Prompt presets CRUD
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
    document.getElementById('cig_preset_goto_import').addEventListener('click', () => {
        root.querySelector('.cig-tab[data-tab="import"]')?.click();
    });

    // External Prompt Import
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

    document.getElementById('cig_import_to_studio').addEventListener('click', async () => {
        const parsed = updateImportPreview();
        if (!parsed) {
            notify('warning', '请先粘贴或选择要导入的内容');
            return;
        }
        const promptText = parsed.singlePrompt || parsed.snippets[0]?.prompt || parsed.rawCleaned;
        const sizeOverride = parsed.recommendedSize ? parseSize(parsed.recommendedSize) : null;
        await openStudioPopup({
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
        const id = card?.dataset.snipId;
        const s = getSettings();
        const item = s.promptSnippets.find(x => x.id === id);
        if (!item) return;

        const act = btn.dataset.snipAct;
        if (act === 'studio') {
            await openStudioPopup({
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
            s.promptSnippets = s.promptSnippets.filter(x => x.id !== id);
            saveSettings();
            renderSnippetList();
        }
    });

    // Chat & backup events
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
    bindSetting('cig_insert_mode', 'insertMode');
    bindSetting('cig_save_to_server', 'saveToServer', Boolean);
    bindSetting('cig_show_msg_btn', 'showMessageButton', Boolean, syncMessageButtons);
    bindSetting('cig_show_input_btn', 'showInputButton', Boolean, syncInputButton);
    bindSetting('cig_max_history', 'maxHistory', v => Math.max(5, Math.min(200, Number(v) || 30)));
    bindSetting('cig_llm_ctx_count', 'llmContextMessages', v => Math.max(0, Math.min(20, Number(v) || 0)));
    bindSetting('cig_llm_use_ctx', 'llmUseChatContext', Boolean);
    bindSetting('cig_auto_detect', 'autoDetectTag', Boolean);
    bindSetting('cig_auto_regex', 'autoTagRegex');
    bindSetting('cig_strip_tag', 'stripDetectedTag', Boolean);
    bindSetting('cig_inject_prompt', 'injectPromptToChat', Boolean, syncPromptInjection);
    bindSetting('cig_inject_template', 'injectTemplate', v => v, syncPromptInjection);

    document.getElementById('cig_backup_export_btn').addEventListener('click', () => {
        const s = cloneData(getSettings());
        // Strip API keys from exported backup for safety, unless user keeps them locally
        const safeBackup = {
            ...s,
            apiProfiles: s.apiProfiles.map(p => ({ ...p, apiKey: '' })),
            history: [],
        };
        downloadTextFile('custom-image-gen-backup.json', JSON.stringify(safeBackup, null, 2));
        notify('info', '已导出配置备份（为安全起见已清空 API Key 和图片历史）');
    });
    document.getElementById('cig_reset_defaults_btn').addEventListener('click', async () => {
        if (!(await askConfirm('恢复默认预设', '这将重新添加/恢复内置预设，不影响已有的 API Key，确定继续？'))) return;
        const s = getSettings();
        s.promptPresets = cloneData(DEFAULT_PROMPT_PRESETS);
        s.activePresetId = s.promptPresets[0].id;
        saveSettings();
        renderPresetPanel();
        notify('success', '已恢复默认提示词预设');
    });
}

/**
 * Handle one or more imported local files.
 * @param {File[]} files
 */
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

/**
 * Open the interactive Image Generation Studio popup.
 * @param {object} [opts]
 * @param {number|null} [opts.messageIndex]
 * @param {string} [opts.initialPrompt]
 * @param {string} [opts.initialNegative]
 * @param {number} [opts.width]
 * @param {number} [opts.height]
 * @param {boolean} [opts.applyAffixes]
 */
async function openStudioPopup(opts = {}) {
    const ctx = getCtx();
    if (!ctx?.Popup) {
        notify('error', '当前 SillyTavern 上下文不支持弹窗组件');
        return;
    }

    const s = getSettings();
    const activeApi = getActiveApiProfile();
    const activePreset = getActivePreset();
    const presetSize = parseSize(activePreset.recommendedSize, activeApi.width, activeApi.height);
    const messageIndex = Number.isInteger(opts.messageIndex) ? opts.messageIndex : null;
    const targetMsg = messageIndex !== null ? ctx.chat?.[messageIndex] : null;
    const defaultPrompt = opts.initialPrompt ?? (targetMsg?.mes ? String(targetMsg.mes).replace(/<[^>]+>/g, '').trim().slice(0, 800) : '');
    const defaultNeg = opts.initialNegative ?? activePreset.negativePrompt ?? '';
    const initW = opts.width ?? presetSize.width ?? activeApi.width ?? 1024;
    const initH = opts.height ?? presetSize.height ?? activeApi.height ?? 1024;
    const initApplyAffix = opts.applyAffixes !== undefined ? opts.applyAffixes : !activePreset.rawMode;

    const apiOptions = s.apiProfiles
        .map(p => `<option value="${escapeHtml(p.id)}" ${p.id === activeApi.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`)
        .join('');
    const presetOptions = s.promptPresets
        .map(p => `<option value="${escapeHtml(p.id)}" ${p.id === activePreset.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`)
        .join('');
    const snippetOptions = s.promptSnippets
        .map(x => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.title)}</option>`)
        .join('');

    const html = `
        <div class="cig-studio">
            <h3 style="margin:0;">
                <i class="fa-solid fa-wand-magic-sparkles"></i> 生图工作台
                ${messageIndex !== null ? `<span class="cig-hint">（目标：第 ${messageIndex + 1} 条消息）</span>` : ''}
            </h3>
            <div class="cig-grid-2">
                <label class="cig-field">
                    <span>API 配置</span>
                    <select id="cig_st_api" class="text_pole">${apiOptions}</select>
                </label>
                <label class="cig-field">
                    <span>提示词预设</span>
                    <select id="cig_st_preset" class="text_pole">${presetOptions}</select>
                </label>
            </div>
            <div class="cig-row">
                <select id="cig_st_snippet" class="text_pole flex1">
                    <option value="">-- 从片段库快速填入 --</option>
                    ${snippetOptions}
                </select>
                <button id="cig_st_load_snip" type="button" class="menu_button cig-btn-sm">填入</button>
                <button id="cig_st_llm_btn" type="button" class="menu_button cig-btn-sm" title="用当前酒馆 LLM 按预设规则扩写">
                    <i class="fa-solid fa-sparkles"></i> LLM 扩写
                </button>
            </div>
            <label class="cig-field">
                <span>正向提示词（支持自然语言 / Tag / MOSS-Image JSON Layout）</span>
                <textarea id="cig_st_prompt" class="text_pole textarea_compact" rows="5">${escapeHtml(defaultPrompt)}</textarea>
            </label>
            <label class="cig-field">
                <span>负面提示词</span>
                <textarea id="cig_st_neg" class="text_pole textarea_compact" rows="2">${escapeHtml(defaultNeg)}</textarea>
            </label>
            <div class="cig-grid-3">
                <label class="cig-field">
                    <span>宽度</span>
                    <input id="cig_st_w" type="number" class="text_pole" step="16" min="64" value="${initW}" />
                </label>
                <label class="cig-field">
                    <span>高度</span>
                    <input id="cig_st_h" type="number" class="text_pole" step="16" min="64" value="${initH}" />
                </label>
                <label class="cig-field">
                    <span>张数</span>
                    <input id="cig_st_n" type="number" class="text_pole" min="1" max="4" value="${Math.min(4, activeApi.n || 1)}" />
                </label>
            </div>
            <div class="cig-row cig-row-between cig-row-wrap">
                <div class="cig-row cig-row-wrap">
                    <button type="button" class="menu_button cig-btn-sm" data-size="1024x1024">1:1</button>
                    <button type="button" class="menu_button cig-btn-sm" data-size="832x1216">2:3</button>
                    <button type="button" class="menu_button cig-btn-sm" data-size="1216x832">3:2</button>
                    <button type="button" class="menu_button cig-btn-sm" data-size="1536x1024">1536×1024</button>
                </div>
                <label class="checkbox_label" for="cig_st_affix">
                    <input id="cig_st_affix" type="checkbox" ${initApplyAffix ? 'checked' : ''} />
                    <span>自动拼接预设前后缀</span>
                </label>
            </div>
            <div class="cig-row cig-row-wrap">
                <button id="cig_st_gen_btn" type="button" class="menu_button cig-btn-sm">
                    <i class="fa-solid fa-paintbrush"></i> 开始生图
                </button>
                <button id="cig_st_cancel_btn" type="button" class="menu_button cig-btn-sm hidden">
                    <i class="fa-solid fa-stop"></i> 取消
                </button>
                <button id="cig_st_save_snip_btn" type="button" class="menu_button cig-btn-sm">
                    <i class="fa-solid fa-bookmark"></i> 存为片段
                </button>
                <span id="cig_st_status" class="cig-hint"></span>
            </div>
            <div id="cig_st_preview" class="cig-studio-preview">
                <span class="cig-hint">点击「开始生图」后，图片将显示在此处，可一键插入聊天记录或下载。</span>
            </div>
        </div>
    `;

    const popup = new ctx.Popup(html, ctx.POPUP_TYPE.TEXT, '', {
        wide: true,
        large: true,
        okButton: '关闭',
        allowVerticalScrolling: true,
        onOpen: pop => {
            const el = pop.dlg || pop.content;
            if (!el) return;
            let abortController = null;

            const q = sel => el.querySelector(sel);
            const setStatus = text => {
                const st = q('#cig_st_status');
                if (st) st.textContent = text;
            };

            el.querySelectorAll('button[data-size]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const { width, height } = parseSize(btn.dataset.size);
                    q('#cig_st_w').value = width;
                    q('#cig_st_h').value = height;
                });
            });

            q('#cig_st_preset').addEventListener('change', e => {
                const p = s.promptPresets.find(x => x.id === e.target.value);
                if (!p) return;
                q('#cig_st_neg').value = p.negativePrompt || '';
                q('#cig_st_affix').checked = !p.rawMode;
                if (p.recommendedSize) {
                    const sz = parseSize(p.recommendedSize);
                    q('#cig_st_w').value = sz.width;
                    q('#cig_st_h').value = sz.height;
                }
            });

            q('#cig_st_load_snip').addEventListener('click', () => {
                const id = q('#cig_st_snippet').value;
                const item = s.promptSnippets.find(x => x.id === id);
                if (!item) return;
                q('#cig_st_prompt').value = item.prompt;
                if (item.negativePrompt) q('#cig_st_neg').value = item.negativePrompt;
            });

            q('#cig_st_save_snip_btn').addEventListener('click', async () => {
                const promptText = q('#cig_st_prompt').value.trim();
                if (!promptText) return;
                const title = await askInput('保存为片段', '请输入片段标题：', promptText.slice(0, 24));
                if (!title?.trim()) return;
                s.promptSnippets.unshift({
                    id: makeId('snip'),
                    title: title.trim(),
                    category: '工作台保存',
                    tags: ['自定义'],
                    prompt: promptText,
                    negativePrompt: q('#cig_st_neg').value.trim(),
                    source: 'manual',
                    createdAt: Date.now(),
                });
                saveSettings();
                renderSnippetList();
                notify('success', '已保存到片段库');
            });

            q('#cig_st_llm_btn').addEventListener('click', async () => {
                const btn = q('#cig_st_llm_btn');
                const preset = s.promptPresets.find(x => x.id === q('#cig_st_preset').value) || getActivePreset();
                btn.disabled = true;
                setStatus('正在调用酒馆 LLM 扩写提示词...');
                try {
                    const expanded = await enhancePromptWithLLM({
                        sourceText: q('#cig_st_prompt').value,
                        systemPrompt: preset.systemPrompt,
                        useChatContext: s.llmUseChatContext,
                        contextMessages: s.llmContextMessages,
                        messageIndex,
                    });
                    q('#cig_st_prompt').value = expanded;
                    setStatus(`扩写完成（${expanded.length} 字符）`);
                } catch (err) {
                    setStatus(`扩写失败：${err.message}`);
                    notify('error', `LLM 扩写失败：${err.message}`);
                } finally {
                    btn.disabled = false;
                }
            });

            q('#cig_st_cancel_btn').addEventListener('click', () => {
                if (abortController) abortController.abort();
            });

            q('#cig_st_gen_btn').addEventListener('click', async () => {
                const genBtn = q('#cig_st_gen_btn');
                const cancelBtn = q('#cig_st_cancel_btn');
                const preview = q('#cig_st_preview');
                const rawInput = q('#cig_st_prompt').value.trim();
                if (!rawInput) {
                    notify('warning', '请先填写正向提示词');
                    return;
                }

                const profile = s.apiProfiles.find(x => x.id === q('#cig_st_api').value) || getActiveApiProfile();
                const preset = s.promptPresets.find(x => x.id === q('#cig_st_preset').value) || getActivePreset();
                const finalPrompt = buildFinalPrompt(rawInput, preset, {
                    applyAffixes: q('#cig_st_affix').checked,
                });
                const finalNeg = q('#cig_st_neg').value.trim();
                const width = alignTo16(q('#cig_st_w').value, 1024);
                const height = alignTo16(q('#cig_st_h').value, 1024);
                const n = Math.max(1, Math.min(4, Number(q('#cig_st_n').value) || 1));

                abortController = new AbortController();
                genBtn.disabled = true;
                cancelBtn.classList.remove('hidden');
                preview.innerHTML = `<span class="cig-hint"><i class="fa-solid fa-spinner fa-spin"></i> 正在调用 ${escapeHtml(profile.name)} 生成图片...</span>`;
                setStatus('请求中...');

                try {
                    const result = await generateImage({
                        profile,
                        prompt: finalPrompt,
                        negativePrompt: finalNeg,
                        width,
                        height,
                        n,
                        signal: abortController.signal,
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
                                messageIndex ?? (getCtx()?.chat?.length - 1),
                                url,
                                finalPrompt.slice(0, 80),
                            );
                            if (ok) notify('success', '已插入到聊天消息');
                        });
                        wrap.querySelector('[data-img-act="download"]').addEventListener('click', () => {
                            downloadImage(url, `cig_${Date.now()}_${idx + 1}.png`);
                        });
                    });

                    setStatus(`生成完成：共 ${savedUrls.length} 张`);
                } catch (err) {
                    preview.innerHTML = `<span class="cig-preview-warn">生成失败：${escapeHtml(err.message)}</span>`;
                    setStatus('失败');
                    if (err.name !== 'AbortError') {
                        notify('error', `生图失败：${err.message}`);
                    }
                } finally {
                    abortController = null;
                    genBtn.disabled = false;
                    cancelBtn.classList.add('hidden');
                }
            });
        },
    });

    await popup.show();
}

/**
 * Open the generation history gallery popup.
 */
async function openGalleryPopup() {
    const ctx = getCtx();
    if (!ctx?.Popup) return;
    const s = getSettings();

    const buildGrid = () => {
        if (!s.history.length) {
            return `<div class="cig-hint" style="padding:24px;text-align:center;">暂无生图记录</div>`;
        }
        return s.history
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
    };

    const html = `
        <div style="text-align:left;display:flex;flex-direction:column;gap:8px;">
            <div class="cig-row cig-row-between">
                <h3 style="margin:0;"><i class="fa-solid fa-images"></i> 生图历史画廊 (${s.history.length})</h3>
                <button id="cig_gal_clear" type="button" class="menu_button cig-btn-sm">
                    <i class="fa-solid fa-broom"></i> 清空历史
                </button>
            </div>
            <div id="cig_gal_grid" class="cig-gallery-grid">${buildGrid()}</div>
        </div>
    `;

    const popup = new ctx.Popup(html, ctx.POPUP_TYPE.TEXT, '', {
        wide: true,
        large: true,
        okButton: '关闭',
        allowVerticalScrolling: true,
        onOpen: pop => {
            const el = pop.dlg || pop.content;
            if (!el) return;
            const grid = el.querySelector('#cig_gal_grid');

            el.querySelector('#cig_gal_clear').addEventListener('click', async () => {
                if (!(await askConfirm('清空历史', '确定清空全部生图历史记录吗？'))) return;
                s.history = [];
                saveSettings();
                grid.innerHTML = buildGrid();
            });

            grid.addEventListener('click', async e => {
                const card = e.target.closest('.cig-gallery-card');
                if (!card) return;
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
                    await openStudioPopup({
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
                    card.remove();
                    if (s.history.length === 0) grid.innerHTML = buildGrid();
                }
            });
        },
    });

    await popup.show();
}

/**
 * Add or remove per-message image generation button.
 */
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
    btn.title = '用自定义生图 API 为此消息配图';
    btn.addEventListener('click', e => {
        e.stopPropagation();
        const mesId = Number(mesEl.getAttribute('mesid'));
        openStudioPopup({ messageIndex: Number.isFinite(mesId) ? mesId : null });
    });
    container.prepend(btn);
}

/**
 * Add or remove quick studio button near the chat input bar.
 */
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
    btn.title = '打开自定义生图工作台';
    btn.setAttribute('tabindex', '0');
    btn.addEventListener('click', () => openStudioPopup());
    host.appendChild(btn);
}

/**
 * Handle auto-detection of image prompt tags in newly received AI messages.
 * @param {number} messageIndex
 */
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
    }
}

/**
 * Register the /cimg slash command in SillyTavern.
 */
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
        helpString: '调用自定义生图 API 生成图片。示例：<code>/cimg 一只坐在窗台的橘猫</code> 或 <code>/cimg preset="MOSS-Image · 自然语言精修" size=1536x1024 mode=llm 雨夜咖啡馆</code>',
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
                description: '生图提示词或画面描述',
                typeList: [ArgType.STRING],
                isRequired: true,
            }),
        ],
        callback: async (namedArgs, unnamedArgs) => {
            const s = getSettings();
            if (!s.enabled) {
                notify('warning', '插件当前已禁用');
                return '';
            }
            const input = String(unnamedArgs || '').trim();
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
        },
    }));
}

/**
 * Main extension bootstrap.
 */
async function init() {
    if (initialized) return;
    initialized = true;

    const ctx = getCtx();
    if (!ctx) return;

    const settingsHtml = await loadSettingsHtml();
    const mount = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (mount) {
        mount.insertAdjacentHTML('beforeend', settingsHtml);
    }

    renderApiPanel();
    renderPresetPanel();
    renderChatPanel();
    renderSnippetList();
    bindSettingsEvents();
    registerSlashCommands();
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
                syncMessageButtons();
                syncInputButton();
                syncPromptInjection();
            }, 150);
        });
        eventSource.on(event_types.MESSAGE_RECEIVED, idx => {
            handleAutoDetectMessage(idx);
        });
    }

    console.log('[CustomImageGen] 扩展加载完成');
}

export function onEnable() {
    const s = getSettings();
    s.enabled = true;
    saveSettings();
    syncMessageButtons();
    syncInputButton();
    syncPromptInjection();
}

export function onDisable() {
    const s = getSettings();
    s.enabled = false;
    saveSettings();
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
