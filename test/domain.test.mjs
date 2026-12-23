import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getDeepActiveElement,
    isUserEditing,
    groupRounds,
    computeHidePlan,
    computeScrollAction,
} from '../src/domain.mjs';

function makeNode(tag, { editable = false, role = null, hasEditableDescendant = false, hasUploadIndicator = false } = {}) {
    return {
        tagName: tag.toLowerCase(),
        isContentEditable: editable,
        shadowRoot: null,
        matches(selector) {
            return selector.split(',').map((s) => s.trim()).some((s) => {
                if (s === this.tagName) return true;
                if (s === '[role="textbox"]') return role === 'textbox';
                return false;
            });
        },
        contains(target) {
            return target === this;
        },
        querySelector(selector) {
            if (hasEditableDescendant && selector.includes('textarea')) return { tagName: 'textarea' };
            if (hasUploadIndicator && selector.includes('input[type="file"]')) return { tagName: 'input' };
            return null;
        },
    };
}

test('domain: getDeepActiveElement 可穿透多层 Shadow DOM', () => {
    const innerInput = makeNode('textarea');
    const host2 = makeNode('div');
    host2.shadowRoot = { activeElement: innerInput };
    const host1 = makeNode('div');
    host1.shadowRoot = { activeElement: host2 };
    const doc = { activeElement: host1 };

    assert.equal(getDeepActiveElement(doc), innerInput);
    assert.equal(isUserEditing(doc), true);
});

test('domain: isUserEditing 识别多种可编辑控件', () => {
    assert.equal(isUserEditing({ activeElement: makeNode('textarea') }), true);
    assert.equal(isUserEditing({ activeElement: makeNode('input') }), true);
    assert.equal(isUserEditing({ activeElement: makeNode('div', { role: 'textbox' }) }), true);
    assert.equal(isUserEditing({ activeElement: makeNode('div', { editable: true }) }), true);
    assert.equal(isUserEditing({ activeElement: makeNode('div') }), false);
    assert.equal(isUserEditing({ activeElement: null }), false);
});

test('domain: groupRounds 正确切分正常轮次、多回复与前置孤立回复', () => {
    const orphan = makeNode('model-response');
    const u1 = makeNode('user-query');
    const m1a = makeNode('model-response');
    const m1b = makeNode('model-response');
    const u2 = makeNode('user-query');
    const m2 = makeNode('model-response');

    const rounds = groupRounds([orphan, u1, m1a, m1b, u2, m2]);
    assert.equal(rounds.length, 3);
    assert.deepEqual(rounds[0], [orphan]);
    assert.deepEqual(rounds[1], [u1, m1a, m1b]);
    assert.deepEqual(rounds[2], [u2, m2]);
});

test('domain: computeHidePlan 覆盖 legacy / empty / 轮数 / 上传与三重保护', () => {
    const u1 = makeNode('user-query');
    const m1 = makeNode('model-response', { hasUploadIndicator: true });
    const u2 = makeNode('user-query', { hasEditableDescendant: true });
    const m2 = makeNode('model-response');
    const u3 = makeNode('user-query');
    const m3 = makeNode('model-response');
    const messages = [u1, m1, u2, m2, u3, m3];

    assert.equal(computeHidePlan({ messages, keepRounds: 2, legacyDetected: true }).kind, 'legacy');
    assert.equal(computeHidePlan({ messages: [u1], keepRounds: 2, legacyDetected: false }).kind, 'empty');

    const planKeep2 = computeHidePlan({
        messages,
        keepRounds: 2,
        legacyDetected: false,
        activeEl: null,
        selection: { isCollapsed: false, anchorNode: u1, focusNode: u1 },
    });
    assert.equal(planKeep2.kind, 'ready');
    assert.equal(planKeep2.totalRounds, 3);
    assert.equal(planKeep2.hiddenRoundCount, 1);
    assert.equal(planKeep2.desiredToHide.has(u1), false);
    // 包含上传/进度指示器的消息同样受保护
    assert.equal(planKeep2.desiredToHide.has(m1), false);

    const planKeep1 = computeHidePlan({
        messages,
        keepRounds: 1,
        legacyDetected: false,
        activeEl: m2,
        selection: null,
    });
    assert.equal(planKeep1.hiddenRoundCount, 2);
    assert.equal(planKeep1.desiredToHide.has(u2), false);
    assert.equal(planKeep1.desiredToHide.has(m2), false);
    assert.equal(planKeep1.desiredToHide.has(u1), true);
    assert.equal(planKeep1.desiredToHide.has(m1), false);

    const planKeepAll = computeHidePlan({
        messages,
        keepRounds: 5,
        legacyDetected: false,
        activeEl: null,
        selection: null,
    });
    assert.equal(planKeepAll.hiddenRoundCount, 0);
    assert.equal(planKeepAll.desiredToHide.size, 0);

    // 滑动窗口：windowOffset=1 时保留第 2 轮，同时隐藏第 1 轮与最新的第 3 轮
    const planWindow = computeHidePlan({
        messages,
        keepRounds: 1,
        windowOffset: 1,
        legacyDetected: false,
        activeEl: null,
        selection: null,
    });
    assert.equal(planWindow.windowStart, 1);
    assert.equal(planWindow.windowEnd, 2);
    assert.equal(planWindow.hiddenRoundCount, 2);
    assert.equal(planWindow.desiredToHide.has(u1), true);
    assert.equal(planWindow.desiredToHide.has(m1), false); // 上传指示器保护
    assert.equal(planWindow.desiredToHide.has(u2), false); // 窗口内
    assert.equal(planWindow.desiredToHide.has(m2), false); // 窗口内
    assert.equal(planWindow.desiredToHide.has(u3), true);  // 窗口下方最新轮隐藏
    assert.equal(planWindow.desiredToHide.has(m3), true);
});

test('domain: computeScrollAction 正确判定上滑前移与回底后移', () => {
    const base = {
        scrollHeight: 2000,
        clientHeight: 800,
        topThreshold: 120,
        bottomThreshold: 180,
    };

    assert.equal(
        computeScrollAction({ ...base, scrollTop: 80, deltaY: -40, windowStart: 2, windowOffset: 0 }),
        'prev',
    );
    assert.equal(
        computeScrollAction({ ...base, scrollTop: 80, deltaY: -40, windowStart: 0, windowOffset: 2 }),
        'none',
    );
    assert.equal(
        computeScrollAction({ ...base, scrollTop: 1100, deltaY: 50, windowStart: 1, windowOffset: 1 }),
        'next',
    );
    assert.equal(
        computeScrollAction({ ...base, scrollTop: 1100, deltaY: 50, windowStart: 2, windowOffset: 0 }),
        'none',
    );
    assert.equal(
        computeScrollAction({ ...base, scrollTop: 500, deltaY: -20, windowStart: 2, windowOffset: 0 }),
        'none',
    );
    // 微小抖动（低于 minDelta）应忽略
    assert.equal(
        computeScrollAction({ ...base, scrollTop: 80, deltaY: -8, minDelta: 16, windowStart: 2, windowOffset: 0 }),
        'none',
    );
});
