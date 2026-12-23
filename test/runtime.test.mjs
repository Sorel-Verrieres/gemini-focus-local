import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, extractBody } from '../build/policy.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist', `${BASE}.user.js`);
const TOKEN = 'data-matrix-gemini-focus-v3';

function createDomHarness({
    messages = [],
    legacy = false,
    activeElement = null,
    selection = null,
    href = 'https://gemini.google.com/app',
    throwOnQueryAll = false,
} = {}) {
    const timers = new Map();
    let nextTimerId = 1;
    const byId = new Map();
    const docListeners = new Map();
    const winListeners = new Map();
    let focusedElement = null;
    let fakeNow = 10000;

    class FakeElement {
        constructor(tagName) {
            this.tagName = tagName.toLowerCase();
            this.id = '';
            this.className = '';
            this.textContent = '';
            this.hidden = false;
            this.disabled = false;
            this.readOnly = false;
            this.title = '';
            this.value = '';
            this.style = { cssText: '' };
            this.attributes = new Map();
            this.children = [];
            this.listeners = new Map();
            this.parentElement = null;
            this.isContentEditable = false;
            this.isConnected = true;
            this.shadowRoot = null;
            this.hasEditableDescendant = false;
            this.nestedMessage = false;
            this.scrollTop = 0;
            this.scrollHeight = 2000;
            this.clientHeight = 800;
            this.rectTop = 0;
        }
        getBoundingClientRect() {
            return { top: this.rectTop };
        }
        get firstChild() {
            return this.children[0] ?? null;
        }
        setAttribute(k, v) { this.attributes.set(k, String(v)); }
        getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
        removeAttribute(k) { this.attributes.delete(k); }
        append(...nodes) {
            for (const n of nodes) {
                if (n && typeof n === 'object') {
                    n.parentElement = this;
                    this.children.push(n);
                    if (n.id) byId.set(n.id, n);
                }
            }
        }
        remove() {
            this.isConnected = false;
            if (this.id) byId.delete(this.id);
            if (this.parentElement) {
                this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
                this.parentElement = null;
            }
        }
        attachShadow() {
            const root = new FakeElement('#shadow-root');
            this.shadowRoot = root;
            return root;
        }
        addEventListener(type, fn) {
            const list = this.listeners.get(type) ?? [];
            list.push(fn);
            this.listeners.set(type, list);
        }
        removeEventListener(type, fn) {
            const list = this.listeners.get(type) ?? [];
            this.listeners.set(type, list.filter((f) => f !== fn));
        }
        click() {
            for (const fn of this.listeners.get('click') ?? []) {
                fn({ composedPath: () => [this] });
            }
        }
        dispatchKey(key) {
            for (const fn of this.listeners.get('keydown') ?? []) {
                fn({ key });
            }
        }
        focus() { focusedElement = this; }
        select() {}
        matches(selector) {
            return selector.split(',').map((s) => s.trim()).some((s) => {
                if (s === 'textarea' || s === 'input' || s === 'user-query' || s === 'model-response') {
                    return this.tagName === s;
                }
                if (s === '[role="textbox"]') return this.getAttribute('role') === 'textbox';
                return false;
            });
        }
        closest(selector) {
            if (this.nestedMessage && selector.includes('user-query')) return new FakeElement('user-query');
            return null;
        }
        contains(target) {
            if (!target) return false;
            if (target === this) return true;
            return this.children.some((c) => c.contains(target));
        }
        querySelector(selector) {
            if (this.hasEditableDescendant && selector.includes('textarea')) return new FakeElement('textarea');
            return null;
        }
    }

    const head = new FakeElement('head');
    const body = new FakeElement('body');
    const scrollingElement = new FakeElement('html');
    const nodes = messages.map((m) => {
        const el = new FakeElement(m.tag);
        if (m.attrs) {
            for (const [k, v] of Object.entries(m.attrs)) el.setAttribute(k, v);
        }
        if (m.hasEditableDescendant) el.hasEditableDescendant = true;
        if (m.nestedMessage) {
            const parent = new FakeElement('user-query');
            parent.nestedMessage = true;
            el.parentElement = parent;
        }
        return el;
    });

    const document = {
        hidden: false,
        head,
        body,
        documentElement: scrollingElement,
        scrollingElement,
        activeElement,
        createElement: (tag) => new FakeElement(tag),
        createElementNS: (_ns, tag) => new FakeElement(tag),
        getElementById: (id) => byId.get(id) ?? null,
        querySelector: (selector) => {
            if (legacy && selector.includes('#gemini-opt-toolbar')) return new FakeElement('div');
            return null;
        },
        querySelectorAll: (selector) => {
            if (throwOnQueryAll) throw new Error('DOM 异常');
            if (selector === 'user-query,model-response') return nodes.filter((n) => n.isConnected !== false);
            return [];
        },
        addEventListener: (type, fn) => {
            const list = docListeners.get(type) ?? [];
            list.push(fn);
            docListeners.set(type, list);
        },
        removeEventListener: (type, fn) => {
            const list = docListeners.get(type) ?? [];
            docListeners.set(type, list.filter((f) => f !== fn));
        },
    };

    const location = { href };
    const state = { selection };
    const FakeDate = { now: () => fakeNow };
    const context = {
        document,
        location,
        Date: FakeDate,
        getSelection: () => state.selection,
        setTimeout: (fn) => {
            const id = nextTimerId++;
            timers.set(id, fn);
            return id;
        },
        clearTimeout: (id) => { timers.delete(id); },
        addEventListener: (type, fn) => {
            const list = winListeners.get(type) ?? [];
            list.push(fn);
            winListeners.set(type, list);
        },
        removeEventListener: (type, fn) => {
            const list = winListeners.get(type) ?? [];
            winListeners.set(type, list.filter((f) => f !== fn));
        },
    };
    context.window = context;

    function emitDocEvent(type, event = {}) {
        for (const fn of docListeners.get(type) ?? []) fn(event);
    }
    function getHost() { return byId.get('matrix-gemini-focus-v3'); }
    function getToggle() { return getHost().shadowRoot.children.find((c) => c.id === 'toggle'); }
    function getPanel() { return getHost().shadowRoot.children.find((c) => c.tagName === 'section'); }
    function getCapsule() { return getPanel().children.find((c) => c.className === 'capsule'); }
    function getDot() { return getCapsule().children[0]; }
    function getSettingsToggle() { return getCapsule().children[2]; }
    function getSettingsView() { return getPanel().children.find((c) => c.className === 'settings'); }
    function getActionButtons() {
        const seg = getCapsule().children[1];
        return new Map(seg.children.map((b) => [b.textContent, b]));
    }
    function getModeButtons() {
        const seg = getSettingsView().children[0].children[1];
        return { auto: seg.children[0], manual: seg.children[1] };
    }
    function getStepper() {
        const stepper = getSettingsView().children[1].children[1];
        return { minus: stepper.children[0], value: stepper.children[1], plus: stepper.children[2] };
    }
    function getLangButtons() {
        const seg = getSettingsView().children[2].children[1];
        return { hans: seg.children[0], hk: seg.children[1] };
    }
    function getDeepReleaseButton() {
        return getSettingsView().children[3].children[1];
    }
    function getDisableButton() {
        return getSettingsView().children[4].children[0];
    }
    function getRail() {
        const rail = getHost().shadowRoot.children.find((c) => c.className === 'rail');
        return { rail, thumb: rail.children[0] };
    }
    function runNextTick() {
        const entries = [...timers.entries()];
        if (!entries.length) return false;
        const [id, fn] = entries[0];
        timers.delete(id);
        fn();
        return true;
    }

    return {
        document,
        location,
        state,
        nodes,
        timers,
        docListeners,
        winListeners,
        byId,
        head,
        body,
        scrollingElement,
        context,
        FakeElement,
        emitDocEvent,
        advanceTime: (ms) => { fakeNow += ms; },
        getToggle,
        getPanel,
        getCapsule,
        getDot,
        getSettingsToggle,
        getSettingsView,
        getActionButtons,
        getModeButtons,
        getStepper,
        getLangButtons,
        getDeepReleaseButton,
        getDisableButton,
        getRail,
        getFocused: () => focusedElement,
        runNextTick,
        setThrowOnQueryAll: (v) => { throwOnQueryAll = v; },
    };
}

const loadBody = async () => extractBody(await readFile(DIST, 'utf8'));
const makeRounds = (count) => Array.from({ length: count }, () => [
    { tag: 'user-query' },
    { tag: 'model-response' },
]).flat();

test('运行时：G 触发球、默认保留 2 轮、支持精简与完全卸载', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(3) });
    runInNewContext(body, h.context);

    assert.equal(h.getToggle().textContent, 'G');
    assert.equal(h.getToggle().children.length, 0);
    assert.equal(h.getPanel().children.some((c) => c.className === 'summary'), false);
    assert.match(h.head.children[0].textContent, /content-visibility:auto/);
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');
    assert.equal(h.nodes[1].getAttribute(TOKEN), 'hidden');
    assert.equal(h.nodes[2].getAttribute(TOKEN), null);
    assert.equal(h.nodes[4].getAttribute(TOKEN), null);
    assert.equal(h.getDot().getAttribute('data-state'), 'active');
    assert.equal(h.getStepper().value.textContent, '2');

    // 重复注入幂等：不会生成第二个面板
    runInNewContext(body, h.context);
    assert.equal(h.body.children.length, 1);

    h.getActionButtons().get('全部').click();
    assert.ok(h.nodes.every((n) => n.getAttribute(TOKEN) === null));

    h.getActionButtons().get('精简').click();
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');
    const panel = h.getPanel();
    h.getDisableButton().click();
    assert.ok(h.nodes.every((n) => n.getAttribute(TOKEN) === null));
    assert.equal(h.byId.has('matrix-gemini-focus-v3'), false);
    assert.equal(h.head.children.length, 0);
    assert.equal(h.timers.size, 0);
    assert.equal((h.docListeners.get('click') ?? []).length, 0);
    assert.equal((h.docListeners.get('scroll') ?? []).length, 0);
    assert.equal((h.docListeners.get('dragenter') ?? []).length, 0);
    assert.equal((h.winListeners.get('popstate') ?? []).length, 0);
    assert.equal((panel.listeners.get('keydown') ?? []).length, 0);
});

test('运行时：设置中支持调整保留轮数与切换香港繁体中文', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(4) });
    runInNewContext(body, h.context);

    h.getToggle().click();
    assert.equal(h.getSettingsToggle().children[0].tagName, 'svg');
    assert.equal(h.getSettingsToggle().children[0].getAttribute('class'), 'wrench-icon');
    assert.equal(h.getSettingsToggle().getAttribute('aria-expanded'), 'false');
    assert.equal(h.getSettingsView().hidden, true);

    h.getSettingsToggle().click();
    assert.equal(h.getSettingsToggle().getAttribute('aria-expanded'), 'true');
    assert.equal(h.getSettingsView().hidden, false);

    // 调整保留轮数 2 -> 3 -> 1
    h.getStepper().plus.click();
    assert.equal(h.getStepper().value.textContent, '3');
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');
    assert.equal(h.nodes[2].getAttribute(TOKEN), null);

    h.getStepper().minus.click();
    h.getStepper().minus.click();
    assert.equal(h.getStepper().value.textContent, '1');
    assert.equal(h.getStepper().minus.disabled, true);
    assert.equal(h.nodes[4].getAttribute(TOKEN), 'hidden');
    assert.equal(h.nodes[6].getAttribute(TOKEN), null);

    // 切换香港繁体中文
    h.getLangButtons().hk.click();
    assert.equal(h.getDisableButton().textContent, '本頁停用');
    assert.equal(h.getLangButtons().hk.getAttribute('aria-pressed'), 'true');
});

test('运行时：滑动窗口——上滑显示上一轮并隐藏下方多余最新轮，回底恢复', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(4) });
    runInNewContext(body, h.context);

    // 默认窗口：第 3–4 轮（索引 4,5,6,7），隐藏第 1–2 轮（索引 0,1,2,3）
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');
    assert.equal(h.nodes[2].getAttribute(TOKEN), 'hidden');
    assert.equal(h.nodes[4].getAttribute(TOKEN), null);
    assert.equal(h.nodes[6].getAttribute(TOKEN), null);

    // 记录初始滚动位置
    h.scrollingElement.scrollTop = 500;
    h.emitDocEvent('scroll', { target: h.document });

    // 上滑靠近顶部：窗口前移为第 2–3 轮（显示第 2 轮，同时隐藏第 4 轮）
    h.advanceTime(600);
    h.scrollingElement.scrollTop = 60;
    h.emitDocEvent('scroll', { target: h.document });
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');
    assert.equal(h.nodes[2].getAttribute(TOKEN), null);
    assert.equal(h.nodes[4].getAttribute(TOKEN), null);
    assert.equal(h.nodes[6].getAttribute(TOKEN), 'hidden');

    // 滑回底部附近：若还在抑制窗口内（120ms）不应被立刻拉回
    h.advanceTime(60);
    h.scrollingElement.scrollTop = 1150;
    h.emitDocEvent('scroll', { target: h.document });
    assert.equal(h.nodes[2].getAttribute(TOKEN), null);
    assert.equal(h.nodes[6].getAttribute(TOKEN), 'hidden');

    // 冷却结束后滑回底部附近：窗口后移回第 3–4 轮（无需额外的预热滚动事件）
    h.advanceTime(300);
    h.scrollingElement.scrollTop = 1150;
    h.emitDocEvent('scroll', { target: h.document });
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');
    assert.equal(h.nodes[2].getAttribute(TOKEN), 'hidden');
    assert.equal(h.nodes[4].getAttribute(TOKEN), null);
    assert.equal(h.nodes[6].getAttribute(TOKEN), null);
    assert.equal(h.getRail().rail.hidden, false);
    assert.equal(h.getRail().thumb.style.top, '50%');
    assert.equal(h.getRail().thumb.style.height, '50%');
});

test('运行时：支持自动/手动模式切换，手动模式下 tick 不自动收起', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(3) });
    runInNewContext(body, h.context);

    // 默认自动模式已收起第 1 轮
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');
    h.getToggle().click();
    h.getSettingsToggle().click();
    h.getModeButtons().manual.click();
    assert.ok(h.nodes.every((n) => n.getAttribute(TOKEN) === null));
    assert.equal(h.getDot().getAttribute('data-state'), 'paused');
    assert.equal(h.getRail().rail.hidden, true);

    // 手动模式下 tick 不应重新收起
    h.runNextTick();
    assert.ok(h.nodes.every((n) => n.getAttribute(TOKEN) === null));

    // 用户主动点「精简」可按需收起
    h.getSettingsToggle().click();
    h.getActionButtons().get('精简').click();
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');
});

test('运行时：拖拽上传文件时暂缓调整，避免干扰', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(3) });
    runInNewContext(body, h.context);

    h.emitDocEvent('dragenter');
    assert.equal(h.getDot().getAttribute('data-state'), 'paused');

    h.nodes[0].removeAttribute(TOKEN);
    h.advanceTime(500);
    h.runNextTick();
    assert.equal(h.nodes[0].getAttribute(TOKEN), null);
});

test('运行时：已脱离 DOM 的旧节点可安全清理', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(3) });
    runInNewContext(body, h.context);

    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');
    h.nodes[0].isConnected = false;
    h.nodes[0].setAttribute(TOKEN, 'hidden');
    h.getActionButtons().get('全部').click();
    assert.equal(h.nodes[1].getAttribute(TOKEN), null);
});

test('运行时：检测到旧版工具栏时不隐藏任何节点', async () => {
    const body = await loadBody();
    const h = createDomHarness({ legacy: true, messages: makeRounds(2) });
    runInNewContext(body, h.context);
    assert.ok(h.nodes.every((n) => n.getAttribute(TOKEN) === null));
    assert.equal(h.getDot().getAttribute('data-state'), 'paused');
});

test('运行时：未识别完整消息结构时不隐藏任何节点', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: [{ tag: 'user-query' }, { tag: 'user-query' }] });
    runInNewContext(body, h.context);
    assert.ok(h.nodes.every((n) => n.getAttribute(TOKEN) === null));
    assert.equal(h.getDot().getAttribute('data-state'), 'idle');
});

test('运行时：输入框聚焦时跳过自动扫描', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(3) });
    h.document.activeElement = new h.FakeElement('textarea');
    runInNewContext(body, h.context);
    assert.ok(h.nodes.every((n) => n.getAttribute(TOKEN) === null));
    assert.equal(h.getDot().getAttribute('data-state'), 'paused');
});

test('运行时：选区保护——旧消息内有非折叠选区时不隐藏', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(3) });
    h.state.selection = { isCollapsed: false, anchorNode: h.nodes[0], focusNode: h.nodes[0] };
    runInNewContext(body, h.context);
    assert.equal(h.nodes[0].getAttribute(TOKEN), null);
    assert.equal(h.nodes[1].getAttribute(TOKEN), 'hidden');
});

test('运行时：属性还原保留原值，且不覆盖外部改写的值', async () => {
    const body = await loadBody();
    const h = createDomHarness({
        messages: [
            { tag: 'user-query', attrs: { [TOKEN]: 'custom' } },
            { tag: 'model-response' },
            { tag: 'user-query' },
            { tag: 'model-response' },
            { tag: 'user-query' },
            { tag: 'model-response' },
        ],
    });
    runInNewContext(body, h.context);
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');
    assert.equal(h.nodes[1].getAttribute(TOKEN), 'hidden');

    h.nodes[1].setAttribute(TOKEN, 'external');
    h.getActionButtons().get('全部').click();
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'custom');
    assert.equal(h.nodes[1].getAttribute(TOKEN), 'external');
});

test('运行时：异常自愈——扫描抛错时暂停并还原节点', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(3) });
    runInNewContext(body, h.context);
    assert.equal(h.nodes[0].getAttribute(TOKEN), 'hidden');

    h.setThrowOnQueryAll(true);
    h.runNextTick();
    assert.equal(h.nodes[0].getAttribute(TOKEN), null);
    assert.equal(h.getDot().getAttribute('data-state'), 'paused');
});

test('运行时：SPA 路由切换时还原节点、退回主视图并收起面板', async () => {
    const body = await loadBody();
    const h = createDomHarness({
        href: 'https://gemini.google.com/app/chat-1',
        messages: makeRounds(3),
    });
    runInNewContext(body, h.context);
    h.getToggle().click();
    h.getSettingsToggle().click();
    assert.equal(h.getPanel().hidden, false);
    assert.equal(h.getSettingsView().hidden, false);

    h.location.href = 'https://gemini.google.com/app/chat-2';
    h.document.hidden = true;
    h.runNextTick();
    assert.equal(h.nodes[0].getAttribute(TOKEN), null);
    assert.equal(h.getPanel().hidden, true);
    assert.equal(h.getSettingsView().hidden, true);
});

test('运行时：面板内按 Escape 收起面板并归还焦点给 G 触发球', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(1) });
    runInNewContext(body, h.context);
    h.getToggle().click();
    assert.equal(h.getPanel().hidden, false);
    assert.equal(h.getToggle().getAttribute('aria-expanded'), 'true');

    h.getPanel().dispatchKey('Escape');
    assert.equal(h.getPanel().hidden, true);
    assert.equal(h.getToggle().getAttribute('aria-expanded'), 'false');
    assert.equal(h.getFocused(), h.getToggle());
});

test('运行时：手动深度释放仅移除较早未保护轮次，并保留最新轮次', async () => {
    const body = await loadBody();
    const h = createDomHarness({ messages: makeRounds(4) });
    runInNewContext(body, h.context);

    const btn = h.getDeepReleaseButton();
    assert.equal(btn.disabled, false);

    btn.click();
    // 第 1、2 轮被移除（isConnected=false），第 3、4 轮保留
    assert.equal(h.nodes[0].isConnected, false);
    assert.equal(h.nodes[1].isConnected, false);
    assert.equal(h.nodes[2].isConnected, false);
    assert.equal(h.nodes[3].isConnected, false);
    assert.equal(h.nodes[4].isConnected, true);
    assert.equal(h.nodes[6].isConnected, true);
    // 剩余轮数 <= keepRounds，按钮自动禁用
    assert.equal(btn.disabled, true);
});
