import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
    BASE,
    PLACEHOLDER,
    REQUIRED_HEADER,
    FORBIDDEN_APIS,
    FORBIDDEN_INPUT_APIS,
    EXPECTED_DIST_FILES,
    extractHeader,
    extractBody,
} from '../build/policy.mjs';
import { validate } from '../build/build.mjs';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = path.join(ROOT, 'dist');
const DIST = path.join(DIST_DIR, `${BASE}.user.js`);
const META = path.join(DIST_DIR, `${BASE}.meta.js`);

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const readDist = () => readFile(DIST, 'utf8');
const readMeta = () => readFile(META, 'utf8');
const readVersion = async () => (await readFile(path.join(ROOT, 'VERSION'), 'utf8')).trim();

test('dist 产物存在且非空', async () => {
    const code = await readDist();
    assert.ok(code.length > 1000, '产物过短，可能构建失败');
});

test('头部字段完整且版本号与 VERSION / package.json 一致', async () => {
    const code = await readDist();
    const meta = await readMeta();
    const v = await readVersion();
    const pkg = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'));
    assert.equal(pkg.version, v, 'VERSION 与 package.json 版本不一致');
    for (const line of [...REQUIRED_HEADER, `// @version      ${v}`]) {
        assert.ok(code.includes(line), `产物缺少：${line}`);
        assert.ok(meta.includes(line), `meta 缺少：${line}`);
    }
    assert.equal(extractHeader(code), meta, 'meta.js 与 user.js 头部不一致');
    assert.ok(!code.includes(PLACEHOLDER), '残留版本占位符');
});

test('不引入任何网络出口、存储读写或动态执行', async () => {
    const code = await readDist();
    for (const bad of FORBIDDEN_APIS) {
        assert.ok(!code.includes(bad), `出现禁止项：${bad}`);
    }
});

test('不写入输入框、不派发输入事件', async () => {
    const code = await readDist();
    for (const bad of FORBIDDEN_INPUT_APIS) {
        assert.ok(!code.includes(bad), `出现可能干扰输入的行为：${bad}`);
    }
    // 唯一允许的 .value= 是面板内诊断 textarea（shadow DOM，不属于页面输入框）。
    assert.ok(!/\.value\s*=/.test(code.split('out.value=').join('')), '出现页面输入框写入');
});

test('具备幂等守卫与卸载路径', async () => {
    const code = await readDist();
    assert.ok(code.includes('if(document.getElementById(id))return;'), '缺少重复注入守卫');
    assert.ok(code.includes('host.remove()'), '缺少"本页完全停用"的卸载路径');
    assert.ok(code.includes('clearTimeout(timer)'), '缺少停止轮询');
});

test('仅匹配 gemini.google.com 且不进入 iframe', async () => {
    const code = await readDist();
    const matches = code.match(/^\/\/ @match .+$/gm) ?? [];
    assert.deepEqual(matches.map((m) => m.trim()), ['// @match        https://gemini.google.com/*']);
    assert.ok(code.includes('// @noframes'));
});

test('产物语法可被 vm.Script 编译解析', async () => {
    const code = await readDist();
    const body = extractBody(code);
    assert.ok(body, '缺少 userscript 头部结束标记');
    assert.doesNotThrow(() => new Script(body, { filename: `${BASE}.user.js` }));
});

test('SHA256SUMS.txt 精确覆盖 user.js 与 meta.js', async () => {
    const [code, meta, sumsRaw] = await Promise.all([
        readDist(),
        readMeta(),
        readFile(path.join(DIST_DIR, 'SHA256SUMS.txt'), 'utf8'),
    ]);
    const lines = sumsRaw.trim().split('\n');
    assert.deepEqual(lines, [
        `${sha256(code)}  ${BASE}.user.js`,
        `${sha256(meta)}  ${BASE}.meta.js`,
    ]);
});

test('build-info.json 元数据与当前产物一致', async () => {
    const [code, v, infoRaw] = await Promise.all([
        readDist(),
        readVersion(),
        readFile(path.join(DIST_DIR, 'build-info.json'), 'utf8'),
    ]);
    const info = JSON.parse(infoRaw);
    assert.deepEqual(info, {
        name: BASE,
        version: v,
        bytes: Buffer.byteLength(code),
        sha256: sha256(code),
        generatedBy: 'build/build.mjs',
    });
});

test('dist 所有文本产物均为 LF 行尾', async () => {
    for (const name of EXPECTED_DIST_FILES) {
        const content = await readFile(path.join(DIST_DIR, name), 'utf8');
        assert.ok(!content.includes('\r'), `${name} 包含 CR/CRLF 行尾`);
    }
});

test('产物目录只包含预期的四个文件', async () => {
    const files = (await readdir(DIST_DIR)).sort();
    assert.deepEqual(files, [...EXPECTED_DIST_FILES].sort());
});

test('构建校验函数能拦截禁用 API、缺失守卫与语法错误', async () => {
    const code = await readDist();
    const v = await readVersion();
    assert.deepEqual(validate(code, v), []);
    assert.ok(validate(code.replace('})();', 'fetch("/x");})();'), v).some((p) => p.includes('fetch(')));
    assert.ok(validate(code.replace('if(document.getElementById(id))return;', ''), v).some((p) => p.includes('幂等守卫')));
    assert.ok(validate(code.replace('})();', 'const = ;})();'), v).some((p) => p.includes('语法错误')));
});

test('dist 与 src 保持同步（npm run check）', async () => {
    await assert.doesNotReject(run(process.execPath, ['build/build.mjs', '--check'], { cwd: ROOT }));
});
