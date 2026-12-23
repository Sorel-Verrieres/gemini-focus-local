#!/usr/bin/env node
/**
 * build/build.mjs — 从 src/ 模块生成可直接安装的 dist/ 产物。
 *
 * 职责：
 *   1. 读取 VERSION 与 package.json，强制两者一致（单一版本来源校验）。
 *   2. 按顺序合并 src/header.txt 与 ES 模块，剥离本地 import/export 后包入 IIFE。
 *   3. 把 __VERSION__ 占位符替换为真实版本号。
 *   4. 校验 userscript 头部关键字段、ID 幂等守卫、禁止 API 与 JS 语法（vm.Script）。
 *   5. 输出 dist/*.user.js、dist/*.meta.js、dist/SHA256SUMS.txt、dist/build-info.json。
 *
 * 用法：
 *   node build/build.mjs           # 生成产物
 *   node build/build.mjs --check   # 只校验：任一产物与重新生成的结果不一致则退出码 1
 */
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    BASE,
    PLACEHOLDER,
    REQUIRED_HEADER,
    FORBIDDEN_APIS,
    FORBIDDEN_INPUT_APIS,
    extractHeader,
    extractBody,
} from './policy.mjs';

const THIS_FILE = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(THIS_FILE), '..');
const SRC_DIR = path.join(ROOT, 'src');
const HEADER_FILE = path.join(SRC_DIR, 'header.txt');
const MODULE_ORDER = [
    'constants.mjs',
    'domain.mjs',
    'controller.mjs',
    'ui.mjs',
    'index.mjs',
];
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, `${BASE}.user.js`);
const META = path.join(DIST, `${BASE}.meta.js`);
const SUMS = path.join(DIST, 'SHA256SUMS.txt');
const INFO = path.join(DIST, 'build-info.json');

function sha256(buf) {
    return createHash('sha256').update(buf).digest('hex');
}

function stripLocalImportsAndExports(source) {
    const normalized = source.replace(/\r\n/g, '\n');
    const withoutImports = normalized.replace(
        /^import\s+(?:[\s\S]*?\s+from\s+)?['"]\.\/[^'"]+['"];\n?/gm,
        '',
    );
    return withoutImports.replace(/^export\s+(?=(?:const|let|var|function|class)\b)/gm, '').trim();
}

function indentBlock(text, spaces = 4) {
    const pad = ' '.repeat(spaces);
    return text
        .split('\n')
        .map((line) => (line.length > 0 ? pad + line : ''))
        .join('\n');
}

async function bundleSource() {
    const header = (await readFile(HEADER_FILE, 'utf8')).replace(/\r\n/g, '\n').trimEnd();
    const parts = [];
    for (const file of MODULE_ORDER) {
        const raw = await readFile(path.join(SRC_DIR, file), 'utf8');
        const body = stripLocalImportsAndExports(raw);
        if (body) parts.push(indentBlock(body, 4));
    }
    return `${header}\n(() => {\n    'use strict';\n\n${parts.join('\n\n')}\n})();\n`;
}

/**
 * 校验生成后的脚本代码，返回问题列表（空数组表示通过）。
 */
export function validate(code, version) {
    const problems = [];
    const header = extractHeader(code);
    if (!header) {
        problems.push('产物缺少 // ==/UserScript== 头部');
        return problems;
    }
    for (const line of REQUIRED_HEADER) {
        if (!header.includes(line)) problems.push(`头部缺少必要字段：${line}`);
    }
    if (!header.includes(`// @version      ${version}`)) {
        problems.push(`头部 @version 未写成 ${version}`);
    }
    if (header.includes(PLACEHOLDER)) problems.push(`头部仍残留 ${PLACEHOLDER} 占位符`);
    if (code.includes(PLACEHOLDER)) problems.push(`正文仍残留 ${PLACEHOLDER} 占位符`);
    if (!code.includes('if(document.getElementById(id))return;')) {
        problems.push('缺少 ID 幂等守卫，重复注入会生成两个面板');
    }
    for (const bad of FORBIDDEN_APIS) {
        if (code.includes(bad)) problems.push(`出现禁止使用的 API/字符串：${bad}`);
    }
    // 输入框只允许"读取/判断"，不允许写入。
    for (const bad of FORBIDDEN_INPUT_APIS) {
        if (code.includes(bad)) problems.push(`出现可能改写页面状态的调用：${bad}`);
    }
    if (/\.value\s*=/.test(code)) {
        problems.push('出现输入框写入（.value=），脚本不得操作输入框');
    }
    if (!code.trimEnd().endsWith('})();')) {
        problems.push('产物末尾不是 IIFE 结束标记，可能被截断');
    }
    const body = extractBody(code);
    try {
        // 用真实 JS 解析器替代简单花括号计数，避免被字符串/正则/注释里的花括号误导。
        new Script(body, { filename: `${BASE}.user.js` });
    } catch (err) {
        problems.push(`脚本语法错误：${err.message}`);
    }
    return problems;
}

async function readVersion(problems) {
    const v = (await readFile(path.join(ROOT, 'VERSION'), 'utf8')).trim();
    if (!/^\d+\.\d+\.\d+$/.test(v)) problems.push(`VERSION 内容非法：${JSON.stringify(v)}`);
    const pkg = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'));
    if (pkg.version !== v) problems.push(`版本不一致：VERSION=${v} package.json=${pkg.version}`);
    return v;
}

async function main() {
    const check = process.argv.includes('--check');
    const problems = [];

    const version = await readVersion(problems);
    const src = await bundleSource();
    if (!src.includes(PLACEHOLDER)) {
        problems.push(`src 缺少 ${PLACEHOLDER} 占位符（版本号必须由构建注入）`);
    }
    const code = src.split(PLACEHOLDER).join(version);
    problems.push(...validate(code, version));

    if (problems.length) {
        console.error('✗ 构建校验失败：');
        for (const p of problems) console.error('  - ' + p);
        process.exit(1);
    }

    const header = extractHeader(code);
    const hash = sha256(code);
    const metaHash = sha256(header);
    const sums = `${hash}  ${BASE}.user.js\n${metaHash}  ${BASE}.meta.js\n`;
    const info = JSON.stringify(
        { name: BASE, version, bytes: Buffer.byteLength(code), sha256: hash, generatedBy: 'build/build.mjs' },
        null,
        2,
    ) + '\n';

    const artifacts = [
        [OUT, code],
        [META, header],
        [SUMS, sums],
        [INFO, info],
    ];

    if (check) {
        let stale = false;
        for (const [file, expected] of artifacts) {
            const actual = await readFile(file, 'utf8').catch(() => null);
            if (actual !== expected) {
                stale = true;
                console.error(`✗ 产物已过期：${path.relative(ROOT, file)}（请运行 npm run build）`);
            }
        }
        if (stale) process.exit(1);
        console.log(`✓ 产物与 src 一致（v${version}，${Buffer.byteLength(code)} 字节）`);
        return;
    }

    await mkdir(DIST, { recursive: true });
    for (const [file, content] of artifacts) {
        await writeFile(file, content, 'utf8');
    }
    const st = await stat(OUT);
    console.log('✓ 构建完成');
    console.log(`  dist/${BASE}.user.js  v${version}  ${st.size} 字节  sha256 ${hash.slice(0, 12)}…`);
    console.log('  下一步：npm test，然后 tools/install.ps1 或手动粘贴到 Tampermonkey');
}

if (process.argv[1] && path.resolve(process.argv[1]) === THIS_FILE) {
    await main();
}
