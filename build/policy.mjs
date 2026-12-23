/**
 * build/policy.mjs — 构建与测试共享的单一策略来源。
 *
 * 集中定义产物文件名、userscript 头部要求、禁用 API 清单与头部/正文切分函数，
 * 避免 build/build.mjs 与 test/static.test.mjs 各自维护一份规则而产生漂移。
 */
export const BASE = 'gemini-focus-local';
export const PLACEHOLDER = '__VERSION__';
export const HEADER_END_MARKER = '// ==/UserScript==';

/** userscript 头部必须存在的行（防止误删或误改权限）。 */
export const REQUIRED_HEADER = [
    '// ==UserScript==',
    '// @name         Gemini Focus Local',
    '// @namespace    local.matrix.gemini.focus',
    '// @match        https://gemini.google.com/*',
    '// @run-at       document-idle',
    '// @noframes',
    '// @grant        none',
    HEADER_END_MARKER,
];

/** 必须永不出现的字符串：任何网络出口、存储读写或动态代码执行。 */
export const FORBIDDEN_APIS = [
    'fetch(',
    'XMLHttpRequest',
    'WebSocket',
    'EventSource',
    'GM_xmlhttpRequest',
    'eval(',
    'new Function',
    'document.cookie',
    'localStorage',
    'sessionStorage',
    'indexedDB',
    'chrome.identity',
];

/** 不允许出现的页面输入干扰 API。 */
export const FORBIDDEN_INPUT_APIS = [
    'execCommand(',
    '.dispatchEvent(',
    'ClipboardItem',
    'navigator.clipboard',
];

/** dist/ 目录预期产物列表。 */
export const EXPECTED_DIST_FILES = [
    'SHA256SUMS.txt',
    'build-info.json',
    `${BASE}.meta.js`,
    `${BASE}.user.js`,
];

/** 抽出 userscript 头部（含 ==/UserScript== 结束行与结尾换行）。 */
export function extractHeader(code) {
    const end = code.indexOf(HEADER_END_MARKER);
    if (end < 0) return null;
    return code.slice(0, end + HEADER_END_MARKER.length) + '\n';
}

/** 抽出 userscript 正文（头部之后的代码）。 */
export function extractBody(code) {
    const end = code.indexOf(HEADER_END_MARKER);
    if (end < 0) return null;
    return code.slice(end + HEADER_END_MARKER.length);
}
