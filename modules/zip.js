/**
 * Zero-dependency browser & Node 18+ ZIP extractor for NovelAI binary image responses.
 * Supports stored (method 0) and deflate-raw (method 8 via DecompressionStream).
 * Handles ZIP data descriptors by preferring Central Directory sizes.
 */

const SIG_LFH = 0x04034b50;
const SIG_CDH = 0x02014b50;
const SIG_EOCD = 0x06054b50;

/**
 * Convert a Uint8Array to base64 safely without overflowing call stacks on large images.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function uint8ArrayToBase64(bytes) {
    const chunkSize = 0x8000;
    const chunks = [];
    for (let i = 0; i < bytes.length; i += chunkSize) {
        const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
        chunks.push(String.fromCharCode.apply(null, sub));
    }
    return btoa(chunks.join(''));
}

/**
 * Check whether an ArrayBuffer or Uint8Array begins with a ZIP local file header signature.
 * @param {ArrayBuffer | Uint8Array} input
 * @returns {boolean}
 */
export function isZipBuffer(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || 0);
    return bytes.length >= 4 &&
        bytes[0] === 0x50 &&
        bytes[1] === 0x4b &&
        (bytes[2] === 0x03 || bytes[2] === 0x05) &&
        (bytes[3] === 0x04 || bytes[3] === 0x06);
}

/**
 * Detect MIME type from filename or magic bytes.
 * @param {Uint8Array} bytes
 * @param {string} [fileName]
 * @returns {string}
 */
export function detectImageMimeFromBytes(bytes, fileName = '') {
    if (bytes.length >= 8 &&
        bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
        return 'image/png';
    }
    if (bytes.length >= 3 &&
        bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        return 'image/jpeg';
    }
    if (bytes.length >= 12 &&
        bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
        return 'image/webp';
    }
    if (bytes.length >= 4 &&
        bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
        return 'image/gif';
    }

    const lower = String(fileName || '').toLowerCase();
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.gif')) return 'image/gif';
    return 'image/png';
}

function isImageFileName(name) {
    return /\.(png|jpe?g|webp|gif)$/i.test(String(name || ''));
}

function findEocdOffset(view, length) {
    const minOffset = Math.max(0, length - 65557);
    for (let i = length - 22; i >= minOffset; i--) {
        if (view.getUint32(i, true) === SIG_EOCD) {
            return i;
        }
    }
    return -1;
}

function decodeUtf8(bytes) {
    if (typeof TextDecoder === 'function') {
        return new TextDecoder('utf-8').decode(bytes);
    }
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
        out += String.fromCharCode(bytes[i]);
    }
    return out;
}

async function inflateDeflateRaw(compressedBytes) {
    if (typeof DecompressionStream !== 'function') {
        throw new Error('当前浏览器/环境不支持 DecompressionStream，无法解压 NovelAI ZIP 响应，请升级浏览器或改用支持返回 JSON 的中转接口');
    }
    const stream = new DecompressionStream('deflate-raw');
    const writer = stream.writable.getWriter();
    const copy = compressedBytes.slice();
    writer.write(copy).catch(() => {});
    writer.close().catch(() => {});

    const reader = stream.readable.getReader();
    const parts = [];
    let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
            parts.push(value);
            total += value.byteLength;
        }
    }
    const result = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        result.set(part, offset);
        offset += part.byteLength;
    }
    return result;
}

function parseCentralDirectory(view, bytes, eocdOffset) {
    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdSize = view.getUint32(eocdOffset + 12, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    const cdEnd = Math.min(bytes.length, cdOffset + cdSize);

    const entries = [];
    let pos = cdOffset;
    for (let i = 0; i < totalEntries && pos + 46 <= cdEnd; i++) {
        if (view.getUint32(pos, true) !== SIG_CDH) break;
        const method = view.getUint16(pos + 10, true);
        const compressedSize = view.getUint32(pos + 20, true);
        const uncompressedSize = view.getUint32(pos + 24, true);
        const nameLen = view.getUint16(pos + 28, true);
        const extraLen = view.getUint16(pos + 30, true);
        const commentLen = view.getUint16(pos + 32, true);
        const localHeaderOffset = view.getUint32(pos + 42, true);

        const nameStart = pos + 46;
        const nameEnd = nameStart + nameLen;
        if (nameEnd > bytes.length) break;
        const fileName = decodeUtf8(bytes.subarray(nameStart, nameEnd));

        entries.push({
            fileName,
            method,
            compressedSize,
            uncompressedSize,
            localHeaderOffset,
        });
        pos = nameEnd + extraLen + commentLen;
    }
    return entries;
}

function parseLocalHeadersFallback(view, bytes) {
    const entries = [];
    let pos = 0;
    while (pos + 30 <= bytes.length) {
        if (view.getUint32(pos, true) !== SIG_LFH) break;
        const flags = view.getUint16(pos + 6, true);
        const method = view.getUint16(pos + 8, true);
        const compressedSize = view.getUint32(pos + 18, true);
        const uncompressedSize = view.getUint32(pos + 22, true);
        const nameLen = view.getUint16(pos + 26, true);
        const extraLen = view.getUint16(pos + 28, true);
        const nameStart = pos + 30;
        const dataStart = nameStart + nameLen + extraLen;
        if (dataStart > bytes.length) break;
        const fileName = decodeUtf8(bytes.subarray(nameStart, nameStart + nameLen));
        if ((flags & 0x0008) !== 0 && compressedSize === 0) {
            break;
        }
        entries.push({
            fileName,
            method,
            compressedSize,
            uncompressedSize,
            localHeaderOffset: pos,
        });
        pos = dataStart + compressedSize;
    }
    return entries;
}

/**
 * Extract all image entries from a ZIP ArrayBuffer (such as NovelAI generate-image output).
 * @param {ArrayBuffer | Uint8Array} input
 * @returns {Promise<Array<{ fileName: string, mime: string, bytes: Uint8Array, base64: string }>>}
 */
export async function extractZipImages(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    const eocdOffset = findEocdOffset(view, bytes.length);
    const entries = eocdOffset >= 0
        ? parseCentralDirectory(view, bytes, eocdOffset)
        : parseLocalHeadersFallback(view, bytes);

    if (entries.length === 0) {
        throw new Error('ZIP 文件为空或结构损坏，未能解析出图片条目');
    }

    const imageEntries = entries
        .filter(e => !e.fileName.endsWith('/') && isImageFileName(e.fileName))
        .sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }));

    if (imageEntries.length === 0) {
        throw new Error(`ZIP 响应中未找到图片文件（包含条目：${entries.map(e => e.fileName).join(', ')}）`);
    }

    const results = [];
    for (const entry of imageEntries) {
        const lfhOffset = entry.localHeaderOffset;
        if (lfhOffset + 30 > bytes.length || view.getUint32(lfhOffset, true) !== SIG_LFH) {
            throw new Error(`ZIP 条目 ${entry.fileName} 的文件头无效`);
        }
        const nameLen = view.getUint16(lfhOffset + 26, true);
        const extraLen = view.getUint16(lfhOffset + 28, true);
        const dataStart = lfhOffset + 30 + nameLen + extraLen;
        const dataEnd = dataStart + entry.compressedSize;
        if (dataEnd > bytes.length) {
            throw new Error(`ZIP 条目 ${entry.fileName} 数据越界或被截断`);
        }

        const compressed = bytes.subarray(dataStart, dataEnd);
        let outBytes;
        if (entry.method === 0) {
            outBytes = compressed.slice();
        } else if (entry.method === 8) {
            outBytes = await inflateDeflateRaw(compressed);
        } else {
            throw new Error(`不支持的 ZIP 压缩方式 (method=${entry.method}): ${entry.fileName}`);
        }

        const mime = detectImageMimeFromBytes(outBytes, entry.fileName);
        results.push({
            fileName: entry.fileName,
            mime,
            bytes: outBytes,
            base64: uint8ArrayToBase64(outBytes),
        });
    }

    return results;
}
