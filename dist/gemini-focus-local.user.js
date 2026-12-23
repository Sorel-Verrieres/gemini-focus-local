// ==UserScript==
// @name         Gemini Focus Local
// @namespace    local.matrix.gemini.focus
// @version      1.4.0
// @description  精简显示长对话中的较早内容，支持逐轮展开，轻巧安静。
// @author       Sorel-Verrieres
// @license      GPL-3.0-or-later
// @homepageURL  https://github.com/Sorel-Verrieres/gemini-focus-local
// @match        https://gemini.google.com/*
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==
(() => {
    'use strict';

    const HOST_ID = 'matrix-gemini-focus-v3';
    const TOKEN = 'data-matrix-gemini-focus-v3';
    const MESSAGE_SELECTOR = 'user-query,model-response';
    const LEGACY_SELECTOR = '#gemini-opt-toolbar,#matrix-gemini-safe-v2';
    const INTERVAL_MS = 3000;
    const MAX_IDLE_INTERVAL_MS = 6000;
    const IDLE_BACKOFF_TICKS = 3;
    const DEFAULT_KEEP_ROUNDS = 2;
    const WARMUP_MS = 600;
    const SCROLL_COOLDOWN_MS = 220;
    const SCROLL_SUPPRESS_MS = 120;
    const MIN_SCROLL_DELTA_PX = 8;
    const TOP_EXPAND_PX = 280;
    const BOTTOM_COLLAPSE_PX = 320;
    const DRAG_PAUSE_MS = 2500;
    const VERSION = '1.4.0';

    const I18N = {
        'zh-Hans': {
            title: '对话精简',
            toggleTitle: '对话精简',
            panelLabel: '对话精简',
            settings: '设置',
            back: '返回',
            collapse: '精简',
            expandAll: '全部',
            disable: '本页停用',
            modeLabel: '模式',
            modeAuto: '自动',
            modeManual: '手动',
            manualIdle: '手动模式',
            roundsLabel: '保留轮数',
            langLabel: '语言',
            deepReleaseLabel: '深度释放',
            deepReleaseBtn: '释放',
            deepReleaseTitle: '移除较早对话以释放内存（刷新可恢复）',
            minusTitle: '减少一轮',
            plusTitle: '增加一轮',
            badgeActive: '运行中',
            badgePaused: '已暂停',
            badgeIdle: '已全部显示',
            legacy: '请停用旧版后刷新',
            empty: '暂无可精简对话',
            pausedEditing: '输入中，暂不精简',
            pausedUpload: '上传中，暂不精简',
            pausedManual: '显示全部',
            pausedError: '已暂停，请刷新',
            actionError: '操作未完成',
            hiddenRounds: (n) => `已收起 ${n} 轮`,
            windowRange: (from, to, total) => `第 ${from}–${to} / ${total} 轮`,
            allShown: (total) => `共 ${total} 轮，已全部显示`,
        },
        'zh-HK': {
            title: '對話精簡',
            toggleTitle: '對話精簡',
            panelLabel: '對話精簡',
            settings: '設定',
            back: '返回',
            collapse: '精簡',
            expandAll: '全部',
            disable: '本頁停用',
            modeLabel: '模式',
            modeAuto: '自動',
            modeManual: '手動',
            manualIdle: '手動模式',
            roundsLabel: '保留輪數',
            langLabel: '語言',
            deepReleaseLabel: '深度釋放',
            deepReleaseBtn: '釋放',
            deepReleaseTitle: '移除較早對話以釋放記憶體（重新整理可恢復）',
            minusTitle: '減少一輪',
            plusTitle: '增加一輪',
            badgeActive: '運行中',
            badgePaused: '已暫停',
            badgeIdle: '已全部顯示',
            legacy: '請停用舊版後重新整理',
            empty: '暫無可精簡對話',
            pausedEditing: '輸入中，暫不精簡',
            pausedUpload: '上傳中，暫不精簡',
            pausedManual: '顯示全部',
            pausedError: '已暫停，請重新整理',
            actionError: '操作未完成',
            hiddenRounds: (n) => `已收起 ${n} 輪`,
            windowRange: (from, to, total) => `第 ${from}–${to} / ${total} 輪`,
            allShown: (total) => `共 ${total} 輪，已全部顯示`,
        },
    };

    const EDITABLE_SELECTOR = 'textarea,input,[role="textbox"]';
    const PROTECTED_DESCENDANT_SELECTOR = 'textarea,[contenteditable="true"],input[type="file"],progress,[role="progressbar"],[aria-busy="true"]';
    const MAX_SHADOW_DEPTH = 10;

    function getDeepActiveElement(doc) {
        let el = doc?.activeElement ?? null;
        let depth = 0;
        while (el && el.shadowRoot && el.shadowRoot.activeElement && depth < MAX_SHADOW_DEPTH) {
            el = el.shadowRoot.activeElement;
            depth += 1;
        }
        return el;
    }

    function isUserEditing(doc) {
        const el = getDeepActiveElement(doc);
        return Boolean(
            el && (
                el.isContentEditable
                || (typeof el.matches === 'function' && el.matches(EDITABLE_SELECTOR))
            ),
        );
    }

    function collectTopLevelMessages(doc) {
        return [...doc.querySelectorAll(MESSAGE_SELECTOR)]
            .filter((n) => !n.parentElement?.closest(MESSAGE_SELECTOR));
    }

    function groupRounds(messages) {
        const rounds = [];
        let current = [];
        for (const node of messages) {
            if (node.matches('user-query')) {
                if (current.length) rounds.push(current);
                current = [node];
            } else {
                current.push(node);
            }
        }
        if (current.length) rounds.push(current);
        return rounds;
    }

    function isNodeProtected(node, activeEl, selection) {
        if (activeEl && node.contains(activeEl)) return true;
        if (node.querySelector(PROTECTED_DESCENDANT_SELECTOR)) return true;
        if (
            selection
            && !selection.isCollapsed
            && (node.contains(selection.anchorNode) || node.contains(selection.focusNode))
        ) {
            return true;
        }
        return false;
    }

    function computeHidePlan({
        messages,
        keepRounds,
        windowOffset = 0,
        legacyDetected,
        activeEl,
        selection,
    }) {
        if (legacyDetected) {
            return {
                kind: 'legacy',
                totalRounds: 0,
                windowStart: 0,
                windowEnd: 0,
                windowOffset: 0,
                hiddenRoundCount: 0,
                desiredToHide: new Set(),
            };
        }
        const users = messages.filter((n) => n.matches('user-query'));
        const hasModel = messages.some((n) => n.matches('model-response'));
        if (!users.length || !hasModel) {
            return {
                kind: 'empty',
                totalRounds: 0,
                windowStart: 0,
                windowEnd: 0,
                windowOffset: 0,
                hiddenRoundCount: 0,
                desiredToHide: new Set(),
            };
        }
        const rounds = groupRounds(messages);
        const totalRounds = rounds.length;
        const maxOffset = Math.max(0, totalRounds - keepRounds);
        const clampedOffset = Math.min(Math.max(0, windowOffset), maxOffset);
        const windowEnd = totalRounds - clampedOffset;
        const windowStart = Math.max(0, windowEnd - keepRounds);
        const candidates = [
            ...rounds.slice(0, windowStart),
            ...rounds.slice(windowEnd),
        ].flat();
        const desiredToHide = new Set(
            candidates.filter((node) => !isNodeProtected(node, activeEl, selection)),
        );
        return {
            kind: 'ready',
            totalRounds,
            windowStart,
            windowEnd,
            windowOffset: clampedOffset,
            hiddenRoundCount: totalRounds - (windowEnd - windowStart),
            desiredToHide,
        };
    }

    function computeScrollAction({
        scrollTop,
        scrollHeight,
        clientHeight,
        deltaY,
        minDelta = 16,
        windowStart,
        windowOffset,
        topThreshold,
        bottomThreshold,
    }) {
        if (Math.abs(deltaY) < minDelta) return 'none';
        if (deltaY < 0 && scrollTop <= topThreshold && windowStart > 0) {
            return 'prev';
        }
        if (
            deltaY > 0
            && (scrollHeight - scrollTop - clientHeight) <= bottomThreshold
            && windowOffset > 0
        ) {
            return 'next';
        }
        return 'none';
    }

    function createController({ doc, win, onViewModel }) {
        const pageStyle = doc.createElement('style');
        pageStyle.textContent = `user-query,model-response{content-visibility:auto;contain-intrinsic-size:auto 320px}[${TOKEN}="hidden"]{display:none!important}`;
        (doc.head || doc.documentElement).append(pageStyle);

        const changed = new Map();
        const lastScrollTopByTarget = new WeakMap();
        let mode = 'auto';
        let active = true;
        let keepRounds = DEFAULT_KEEP_ROUNDS;
        let windowOffset = 0;
        let lang = 'zh-Hans';
        let route = win.location.href;
        let stopped = false;
        let timer = null;
        let warmupTimer = null;
        let idleTicks = 0;
        let scrollRafId = null;
        let pendingScrollTarget = null;
        let lastScrollStepAt = 0;
        let ignoreScrollUntil = 0;
        let dragPauseUntil = 0;
        let lastWindowStart = 0;
        let lastSnapshotKey = '';
        let lastFirstMsg = null;
        let lastLastMsg = null;
        let lastViewState = {
            state: 'idle',
            summaryKey: 'empty',
            args: [],
            totalRounds: 0,
            windowStart: 0,
            windowEnd: 0,
            hiddenRoundCount: 0,
        };

        function t() {
            return I18N[lang] || I18N['zh-Hans'];
        }

        function pruneDisconnected() {
            let pruned = false;
            for (const node of [...changed.keys()]) {
                if (node.isConnected === false) {
                    changed.delete(node);
                    pruned = true;
                }
            }
            return pruned;
        }

        function restoreNode(node, old) {
            if (node.isConnected === false) return;
            if (node.getAttribute(TOKEN) === 'hidden') {
                if (old === null) node.removeAttribute(TOKEN);
                else node.setAttribute(TOKEN, old);
            }
        }

        function restoreAll() {
            pruneDisconnected();
            for (const [node, old] of changed) restoreNode(node, old);
            changed.clear();
        }

        function hasLegacy() {
            return Boolean(doc.querySelector(LEGACY_SELECTOR));
        }

        function formatSummary(summaryKey, args) {
            const copy = t();
            const entry = copy[summaryKey];
            if (typeof entry === 'function') return entry(...args);
            return entry || '';
        }

        function computeRail(totalRounds, windowStart, windowEnd, hiddenRoundCount) {
            if (!totalRounds || hiddenRoundCount <= 0) {
                return { visible: false, topPct: 0, heightPct: 100 };
            }
            const rawHeight = ((windowEnd - windowStart) / totalRounds) * 100;
            const heightPct = Math.min(100, Math.max(14, rawHeight));
            const rawTop = (windowStart / totalRounds) * 100;
            const topPct = Math.min(100 - heightPct, Math.max(0, rawTop));
            return { visible: true, topPct, heightPct };
        }

        function buildViewModel({
            state,
            summaryKey,
            args = [],
            totalRounds = 0,
            windowStart = 0,
            windowEnd = 0,
            hiddenRoundCount = 0,
            resetPanel = false,
        }) {
            const copy = t();
            const badgeText = state === 'active'
                ? copy.badgeActive
                : (state === 'paused' ? copy.badgePaused : copy.badgeIdle);
            return {
                lang,
                mode,
                isCollapsedMode: active,
                copy,
                state,
                badgeText,
                summary: formatSummary(summaryKey, args),
                keepRounds,
                canDecrease: keepRounds > 1,
                canIncrease: totalRounds === 0 || keepRounds < totalRounds,
                canDeepRelease: totalRounds > keepRounds,
                rail: computeRail(totalRounds, windowStart, windowEnd, hiddenRoundCount),
                version: VERSION,
                resetPanel,
            };
        }

        function emit(payload) {
            lastViewState = {
                state: payload.state,
                summaryKey: payload.summaryKey,
                args: payload.args || [],
                totalRounds: payload.totalRounds || 0,
                windowStart: payload.windowStart || 0,
                windowEnd: payload.windowEnd || 0,
                hiddenRoundCount: payload.hiddenRoundCount || 0,
            };
            if (typeof onViewModel === 'function') {
                onViewModel(buildViewModel(payload));
            }
        }

        function resetIdle() {
            idleTicks = 0;
            lastSnapshotKey = '';
        }

        function scheduleTick() {
            if (stopped) return;
            clearTimeout(timer);
            const delay = idleTicks >= IDLE_BACKOFF_TICKS ? MAX_IDLE_INTERVAL_MS : INTERVAL_MS;
            timer = win.setTimeout(tick, delay);
        }

        function scheduleWarmup() {
            if (stopped || mode !== 'auto') return;
            clearTimeout(warmupTimer);
            warmupTimer = win.setTimeout(() => {
                warmupTimer = null;
                if (!stopped && mode === 'auto' && !doc.hidden && !isUserEditing(doc) && Date.now() >= dragPauseUntil) {
                    resetIdle();
                    safeApply();
                }
            }, WARMUP_MS);
        }

        function apply({ force = false } = {}) {
            if (stopped || !active) return;
            const pruned = pruneDisconnected();
            const messages = collectTopLevelMessages(doc);
            const firstMsg = messages[0] ?? null;
            const lastMsg = messages[messages.length - 1] ?? null;
            const legacyDetected = hasLegacy();
            const activeEl = getDeepActiveElement(doc);
            const selection = typeof win.getSelection === 'function' ? win.getSelection() : null;
            const hasSelection = Boolean(selection && !selection.isCollapsed);
            const snapshotKey = `${messages.length}:${keepRounds}:${windowOffset}:${active}:${mode}:${lang}:${legacyDetected}:${hasSelection}`;

            if (
                !force
                && !pruned
                && !hasSelection
                && snapshotKey === lastSnapshotKey
                && firstMsg === lastFirstMsg
                && lastMsg === lastLastMsg
            ) {
                idleTicks += 1;
                return;
            }

            const plan = computeHidePlan({
                messages,
                keepRounds,
                windowOffset,
                legacyDetected,
                activeEl,
                selection,
            });

            lastSnapshotKey = `${messages.length}:${keepRounds}:${plan.windowOffset}:${active}:${mode}:${lang}:${legacyDetected}:${hasSelection}`;
            lastFirstMsg = firstMsg;
            lastLastMsg = lastMsg;
            idleTicks = 0;

            if (plan.kind === 'legacy') {
                windowOffset = 0;
                lastWindowStart = 0;
                restoreAll();
                emit({ state: 'paused', summaryKey: 'legacy', totalRounds: 0 });
                return;
            }
            if (plan.kind === 'empty') {
                windowOffset = 0;
                lastWindowStart = 0;
                restoreAll();
                emit({ state: 'idle', summaryKey: 'empty', totalRounds: 0 });
                return;
            }

            windowOffset = plan.windowOffset;
            lastWindowStart = plan.windowStart;

            for (const [node, old] of changed) {
                if (!plan.desiredToHide.has(node)) {
                    restoreNode(node, old);
                    changed.delete(node);
                }
            }
            for (const node of plan.desiredToHide) {
                if (!changed.has(node)) {
                    changed.set(node, node.getAttribute(TOKEN));
                    node.setAttribute(TOKEN, 'hidden');
                }
            }

            if (changed.size > 0) {
                if (windowOffset > 0) {
                    emit({
                        state: 'active',
                        summaryKey: 'windowRange',
                        args: [plan.windowStart + 1, plan.windowEnd, plan.totalRounds],
                        totalRounds: plan.totalRounds,
                        windowStart: plan.windowStart,
                        windowEnd: plan.windowEnd,
                        hiddenRoundCount: plan.hiddenRoundCount,
                    });
                } else {
                    emit({
                        state: 'active',
                        summaryKey: 'hiddenRounds',
                        args: [plan.hiddenRoundCount],
                        totalRounds: plan.totalRounds,
                        windowStart: plan.windowStart,
                        windowEnd: plan.windowEnd,
                        hiddenRoundCount: plan.hiddenRoundCount,
                    });
                }
            } else {
                emit({
                    state: 'idle',
                    summaryKey: 'allShown',
                    args: [plan.totalRounds],
                    totalRounds: plan.totalRounds,
                    windowStart: plan.windowStart,
                    windowEnd: plan.windowEnd,
                    hiddenRoundCount: 0,
                });
            }
        }

        function safeApply(options) {
            try {
                apply(options);
            } catch (_err) {
                active = false;
                restoreAll();
                emit({ state: 'paused', summaryKey: 'pausedError', totalRounds: 0 });
            }
        }

        function handleRouteChange() {
            if (stopped || win.location.href === route) return;
            restoreAll();
            windowOffset = 0;
            lastWindowStart = 0;
            route = win.location.href;
            resetIdle();
            if (mode === 'manual') {
                active = false;
                emit({ state: 'paused', summaryKey: 'manualIdle', totalRounds: 0, resetPanel: true });
                return;
            }
            emit({ state: 'idle', summaryKey: 'empty', totalRounds: 0, resetPanel: true });
            scheduleWarmup();
        }

        function resolveScrollTarget(rawTarget) {
            const isRoot = !rawTarget || rawTarget === doc || rawTarget === doc.documentElement || rawTarget === doc.body;
            if (isRoot) {
                return doc.scrollingElement || doc.documentElement || doc.body || null;
            }
            if (typeof rawTarget.contains !== 'function') return null;
            const firstMessage = collectTopLevelMessages(doc)[0];
            if (!firstMessage || !rawTarget.contains(firstMessage)) return null;
            return rawTarget;
        }

        function measureAnchorTop(node) {
            if (!node || typeof node.getBoundingClientRect !== 'function') return null;
            try {
                const rect = node.getBoundingClientRect();
                return typeof rect?.top === 'number' ? rect.top : null;
            } catch (_err) {
                return null;
            }
        }

        function applyWindowShift(target, scrollTop, direction, now) {
            const rounds = groupRounds(collectTopLevelMessages(doc));
            const anchor = rounds[lastWindowStart]?.[0] ?? null;
            const anchorTopBefore = measureAnchorTop(anchor);

            ignoreScrollUntil = now + SCROLL_SUPPRESS_MS;
            lastScrollStepAt = now;
            if (direction === 'prev') windowOffset += 1;
            else windowOffset = Math.max(0, windowOffset - 1);

            resetIdle();
            safeApply({ force: true });

            if (anchorTopBefore !== null) {
                const anchorTopAfter = measureAnchorTop(anchor);
                if (anchorTopAfter !== null) {
                    const shiftPx = anchorTopAfter - anchorTopBefore;
                    if (Math.abs(shiftPx) > 0.5) {
                        try {
                            target.scrollTop = scrollTop + shiftPx;
                        } catch (_err) {
                            // Ignore read-only scroll targets.
                        }
                    }
                }
            }
            lastScrollTopByTarget.set(target, Number(target.scrollTop) || 0);
        }

        function flushScroll() {
            scrollRafId = null;
            const rawTarget = pendingScrollTarget;
            pendingScrollTarget = null;
            if (stopped || !active || changed.size === 0 || doc.hidden || isUserEditing(doc)) return;
            const now = Date.now();
            if (now < ignoreScrollUntil || now < dragPauseUntil) return;

            const target = resolveScrollTarget(rawTarget);
            if (!target) return;

            const scrollTop = Number(target.scrollTop) || 0;
            const scrollHeight = Number(target.scrollHeight) || 0;
            const clientHeight = Number(target.clientHeight) || 0;
            const prev = lastScrollTopByTarget.get(target);
            lastScrollTopByTarget.set(target, scrollTop);
            if (prev === undefined) return;

            const deltaY = scrollTop - prev;
            if (deltaY === 0 || now - lastScrollStepAt < SCROLL_COOLDOWN_MS) return;

            const action = computeScrollAction({
                scrollTop,
                scrollHeight,
                clientHeight,
                deltaY,
                minDelta: MIN_SCROLL_DELTA_PX,
                windowStart: lastWindowStart,
                windowOffset,
                topThreshold: TOP_EXPAND_PX,
                bottomThreshold: BOTTOM_COLLAPSE_PX,
            });

            if (action === 'prev' || action === 'next') {
                applyWindowShift(target, scrollTop, action, now);
            }
        }

        function onScroll(event) {
            if (stopped || !active || changed.size === 0 || doc.hidden || isUserEditing(doc)) return;
            pendingScrollTarget = event?.target || doc;
            if (typeof win.requestAnimationFrame === 'function') {
                if (scrollRafId === null) {
                    scrollRafId = win.requestAnimationFrame(flushScroll);
                }
            } else {
                flushScroll();
            }
        }

        function onDragActivity() {
            if (stopped) return;
            dragPauseUntil = Date.now() + DRAG_PAUSE_MS;
            resetIdle();
            emit({
                state: 'paused',
                summaryKey: 'pausedUpload',
                totalRounds: groupRounds(collectTopLevelMessages(doc)).length,
            });
        }

        function onVisibilityChange() {
            if (!stopped && !doc.hidden && mode === 'auto') {
                resetIdle();
                scheduleWarmup();
            }
        }

        function collapseOld() {
            windowOffset = 0;
            active = true;
            resetIdle();
            safeApply({ force: true });
        }

        function expandAll() {
            try {
                active = false;
                windowOffset = 0;
                lastWindowStart = 0;
                restoreAll();
                resetIdle();
                const totalRounds = groupRounds(collectTopLevelMessages(doc)).length;
                emit({ state: 'paused', summaryKey: 'pausedManual', totalRounds });
            } catch (_err) {
                emit({ state: 'paused', summaryKey: 'actionError', totalRounds: 0 });
            }
        }

        function stepRounds(delta) {
            try {
                const totalRounds = groupRounds(collectTopLevelMessages(doc)).length;
                if (delta < 0) {
                    keepRounds = Math.max(1, keepRounds + delta);
                } else {
                    const next = keepRounds + delta;
                    keepRounds = totalRounds > 0 ? Math.min(totalRounds, next) : next;
                }
                const maxOffset = totalRounds > 0 ? Math.max(0, totalRounds - keepRounds) : 0;
                windowOffset = Math.min(windowOffset, maxOffset);
                active = true;
                resetIdle();
                safeApply({ force: true });
            } catch (_err) {
                emit({ state: 'paused', summaryKey: 'actionError', totalRounds: 0 });
            }
        }

        function setMode(nextMode) {
            mode = nextMode === 'manual' ? 'manual' : 'auto';
            resetIdle();
            if (mode === 'manual') {
                active = false;
                windowOffset = 0;
                lastWindowStart = 0;
                restoreAll();
                const totalRounds = groupRounds(collectTopLevelMessages(doc)).length;
                emit({ state: 'paused', summaryKey: 'manualIdle', totalRounds });
            } else {
                active = true;
                windowOffset = 0;
                safeApply({ force: true });
            }
        }

        function deepRelease() {
            try {
                const plan = computeHidePlan({
                    messages: collectTopLevelMessages(doc),
                    keepRounds,
                    windowOffset: 0,
                    legacyDetected: hasLegacy(),
                    activeEl: getDeepActiveElement(doc),
                    selection: typeof win.getSelection === 'function' ? win.getSelection() : null,
                });
                if (plan.kind !== 'ready' || plan.desiredToHide.size === 0) return;

                for (const node of plan.desiredToHide) {
                    changed.delete(node);
                    try {
                        if (typeof node.remove === 'function') node.remove();
                    } catch (_err) {
                        // Ignore nodes already detached by the page.
                    }
                }
                windowOffset = 0;
                lastWindowStart = 0;
                resetIdle();
                if (active) {
                    safeApply({ force: true });
                } else {
                    const totalRounds = groupRounds(collectTopLevelMessages(doc)).length;
                    emit({ state: 'paused', summaryKey: 'pausedManual', totalRounds });
                }
            } catch (_err) {
                emit({ state: 'paused', summaryKey: 'actionError', totalRounds: 0 });
            }
        }

        function setLang(nextLang) {
            lang = nextLang === 'zh-HK' ? 'zh-HK' : 'zh-Hans';
            resetIdle();
            emit(lastViewState);
        }

        function tick() {
            if (stopped) return;
            handleRouteChange();
            if (mode === 'auto' && !doc.hidden && !isUserEditing(doc) && Date.now() >= dragPauseUntil) {
                safeApply();
            }
            scheduleTick();
        }

        function start() {
            doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
            doc.addEventListener('dragenter', onDragActivity, { passive: true });
            doc.addEventListener('drop', onDragActivity, { passive: true });
            doc.addEventListener('visibilitychange', onVisibilityChange);
            if (typeof win.addEventListener === 'function') {
                win.addEventListener('popstate', handleRouteChange);
                win.addEventListener('hashchange', handleRouteChange);
            }

            if (mode === 'auto') {
                if (!isUserEditing(doc)) safeApply({ force: true });
                else emit({ state: 'paused', summaryKey: 'pausedEditing', totalRounds: 0 });
            } else {
                active = false;
                emit({ state: 'paused', summaryKey: 'manualIdle', totalRounds: 0 });
            }
            scheduleTick();
        }

        function destroy() {
            stopped = true;
            clearTimeout(timer);
            clearTimeout(warmupTimer);
            if (scrollRafId !== null && typeof win.cancelAnimationFrame === 'function') {
                win.cancelAnimationFrame(scrollRafId);
                scrollRafId = null;
            }
            doc.removeEventListener('scroll', onScroll, { capture: true });
            doc.removeEventListener('dragenter', onDragActivity);
            doc.removeEventListener('drop', onDragActivity);
            doc.removeEventListener('visibilitychange', onVisibilityChange);
            if (typeof win.removeEventListener === 'function') {
                win.removeEventListener('popstate', handleRouteChange);
                win.removeEventListener('hashchange', handleRouteChange);
            }
            restoreAll();
            pageStyle.remove();
        }

        return { collapseOld, expandAll, stepRounds, setMode, setLang, deepRelease, start, destroy };
    }

    const PANEL_CSS = [
        ':host{display:flex;flex-direction:column;align-items:center;gap:6px;--bg:rgba(28,30,34,.86);--surface:rgba(255,255,255,.06);--surface-hover:rgba(255,255,255,.11);--border:rgba(255,255,255,.08);--text:#eceff4;--muted:#98a2b3;--accent:#7c9bc4;--accent-solid:#4f6d9a;--accent-text:#eef2f7;--accent-bg:rgba(124,155,196,.18);--accent-border:rgba(124,155,196,.32);--ok:#6dd58c;--warn:#fdd663;--danger:#f28b82;--danger-bg:rgba(242,139,130,.12);--shadow:0 10px 28px rgba(0,0,0,.38);font:12px/1.4 system-ui,-apple-system,"SF Pro Text","Segoe UI","PingFang HK","Microsoft YaHei UI",sans-serif;color:var(--text);-webkit-font-smoothing:antialiased}',
        '@media (prefers-color-scheme:light){:host{--bg:rgba(255,255,255,.88);--surface:rgba(15,23,42,.04);--surface-hover:rgba(15,23,42,.08);--border:rgba(15,23,42,.07);--text:#1d1d1f;--muted:#6e6e73;--accent:#4a6b94;--accent-solid:#4a6b94;--accent-text:#ffffff;--accent-bg:rgba(74,107,148,.12);--accent-border:rgba(74,107,148,.24);--ok:#1e8e3e;--warn:#c56a00;--danger:#d93025;--danger-bg:rgba(217,48,37,.08);--shadow:0 10px 26px rgba(15,23,42,.12)}}',
        '*,*::before,*::after{box-sizing:border-box}',
        '@keyframes gfl-in{from{opacity:0;transform:translateY(-47%) scale(.96)}to{opacity:1;transform:translateY(-50%) scale(1)}}',
        '@keyframes gfl-drop{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}',
        '#toggle{position:relative;width:32px;height:32px;padding:0;border-radius:50%;background:var(--bg);color:var(--text);border:1px solid var(--border);box-shadow:var(--shadow);backdrop-filter:blur(16px);font:600 12.5px/1 system-ui,-apple-system,"SF Pro Display","Segoe UI",sans-serif;opacity:.48;cursor:pointer;transition:opacity .16s,background .16s,border-color .16s,transform .12s}',
        '#toggle:hover,#toggle:focus-visible,#toggle[aria-expanded="true"]{opacity:1;background:var(--surface-hover);border-color:var(--accent-border);outline:none}',
        '#toggle:active{transform:scale(.94)}',
        '.rail{position:relative;width:4px;height:52px;border-radius:999px;background:var(--surface);border:1px solid var(--border);overflow:hidden;opacity:.7;pointer-events:none}',
        '.rail-thumb{position:absolute;left:0;right:0;top:0;height:100%;border-radius:999px;background:var(--accent);transition:top .2s ease,height .2s ease}',
        'section.popover{position:absolute;right:42px;top:50%;transform:translateY(-50%);width:172px;animation:gfl-in .15s ease-out}',
        'section[hidden],[hidden]{display:none}',
        '.capsule{display:flex;align-items:center;gap:4px;padding:3px 5px;border-radius:999px;background:var(--bg);border:1px solid var(--border);box-shadow:var(--shadow);backdrop-filter:blur(20px)}',
        '.dot{width:6px;height:6px;margin-left:3px;border-radius:50%;flex-shrink:0;background:var(--muted);transition:background .18s}',
        '.dot[data-state="active"]{background:var(--ok)}',
        '.dot[data-state="paused"]{background:var(--warn)}',
        'button{background:var(--surface);color:var(--text);border:1px solid var(--border);cursor:pointer;font:inherit;white-space:nowrap;transition:background .15s,border-color .15s,color .15s,opacity .15s}',
        'button:hover:not(:disabled),button:focus-visible:not(:disabled){background:var(--surface-hover);outline:none}',
        'button:disabled{opacity:.35;cursor:not-allowed}',
        '.seg{display:flex;padding:1.5px;border-radius:999px;background:var(--surface);border:1px solid var(--border);gap:1px}',
        '.seg button{padding:2.5px 6px;border:none;border-radius:999px;background:transparent;color:var(--muted);font-size:10.5px;line-height:1.25}',
        '.main-seg{flex:1}',
        '.main-seg button{flex:1;padding:3px 6px;font-size:11px}',
        '.main-seg button[aria-pressed="true"]{background:var(--accent-solid);color:var(--accent-text);font-weight:500}',
        '.wrench-btn{width:22px;height:22px;padding:0;border-radius:50%;border-color:transparent;background:transparent;color:var(--muted);display:flex;align-items:center;justify-content:center;flex-shrink:0}',
        '.wrench-btn:hover:not(:disabled),.wrench-btn:focus-visible:not(:disabled),.wrench-btn[aria-expanded="true"]{background:var(--surface-hover);color:var(--text)}',
        '.wrench-icon{display:block;width:12px;height:12px;transform:scaleX(-1)}',
        '.settings{margin-top:6px;padding:4px 10px 7px;border-radius:12px;background:var(--bg);border:1px solid var(--border);box-shadow:var(--shadow);backdrop-filter:blur(20px);animation:gfl-drop .15s ease-out}',
        '.row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 0;border-bottom:1px solid var(--border);font-size:11px}',
        '.row-label{color:var(--muted);white-space:nowrap}',
        '.stepper{display:flex;align-items:center;gap:4px}',
        '.stepper button{width:19px;height:19px;padding:0;border-radius:50%;line-height:1;font-size:11.5px}',
        '.stepper span{min-width:14px;text-align:center;font-weight:600;font-variant-numeric:tabular-nums;font-size:10.5px}',
        '.settings .seg button{padding:2px 6px;font-size:10.5px}',
        '.settings .seg button[aria-pressed="true"]{background:var(--accent-bg);color:var(--accent);font-weight:500}',
        '.mini-btn{padding:2.5px 8px;border-radius:999px;font-size:10.5px;color:var(--muted)}',
        '.mini-btn:hover:not(:disabled),.mini-btn:focus-visible:not(:disabled){background:var(--danger-bg);color:var(--danger);border-color:transparent}',
        '.settings-foot{display:flex;align-items:center;justify-content:space-between;padding-top:6px}',
        '.danger{padding:2px 6px;border-radius:6px;border-color:transparent;background:transparent;font-size:10.5px;color:var(--muted)}',
        '.danger:hover:not(:disabled){background:var(--danger-bg);color:var(--danger)}',
        '.ver{font-size:10px;color:var(--muted);opacity:.78}',
        '@media (prefers-reduced-motion:reduce){section.popover,.settings{animation:none}#toggle,button,.dot,.rail-thumb{transition:none}}',
    ].join('');

    const WRENCH_PATH = 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z';

    function createWrenchIcon(doc) {
        const createSvg = (tag) => (typeof doc.createElementNS === 'function'
            ? doc.createElementNS('http://www.w3.org/2000/svg', tag)
            : doc.createElement(tag));
        const svg = createSvg('svg');
        svg.setAttribute('class', 'wrench-icon');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '12');
        svg.setAttribute('height', '12');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        const path = createSvg('path');
        path.setAttribute('d', WRENCH_PATH);
        svg.append(path);
        return svg;
    }

    function createPanelUI({ doc, hostId, onCollapse, onExpandAll, onStepRounds, onSetMode, onSetLang, onDeepRelease, onDisable }) {
        const host = doc.createElement('div');
        host.id = hostId;
        host.style.cssText = 'position:fixed;right:12px;top:45%;z-index:2147483647';

        const root = host.attachShadow({ mode: 'open' });
        const css = doc.createElement('style');
        css.textContent = PANEL_CSS;

        const initialCopy = I18N['zh-Hans'];
        let inSettings = false;

        const toggle = doc.createElement('button');
        toggle.id = 'toggle';
        toggle.textContent = 'G';
        toggle.title = initialCopy.toggleTitle;
        toggle.setAttribute('aria-label', initialCopy.toggleTitle);
        toggle.setAttribute('aria-expanded', 'false');

        const rail = doc.createElement('div');
        rail.className = 'rail';
        rail.hidden = true;
        const railThumb = doc.createElement('span');
        railThumb.className = 'rail-thumb';
        rail.append(railThumb);

        const panel = doc.createElement('section');
        panel.className = 'popover';
        panel.hidden = true;
        panel.setAttribute('aria-label', initialCopy.panelLabel);

        const capsule = doc.createElement('div');
        capsule.className = 'capsule';
        const dot = doc.createElement('span');
        dot.className = 'dot';
        dot.setAttribute('data-state', 'idle');
        dot.setAttribute('role', 'status');
        dot.setAttribute('aria-live', 'polite');
        dot.title = initialCopy.badgeIdle;
        dot.setAttribute('aria-label', initialCopy.badgeIdle);

        const mainSeg = doc.createElement('div');
        mainSeg.className = 'seg main-seg';
        const collapseBtn = doc.createElement('button');
        collapseBtn.textContent = initialCopy.collapse;
        collapseBtn.setAttribute('aria-pressed', 'true');
        collapseBtn.addEventListener('click', () => onCollapse());
        const expandBtn = doc.createElement('button');
        expandBtn.textContent = initialCopy.expandAll;
        expandBtn.setAttribute('aria-pressed', 'false');
        expandBtn.addEventListener('click', () => onExpandAll());
        mainSeg.append(collapseBtn, expandBtn);

        const settingsBtn = doc.createElement('button');
        settingsBtn.className = 'wrench-btn';
        settingsBtn.title = initialCopy.settings;
        settingsBtn.setAttribute('aria-label', initialCopy.settings);
        settingsBtn.setAttribute('aria-expanded', 'false');
        settingsBtn.append(createWrenchIcon(doc));

        capsule.append(dot, mainSeg, settingsBtn);

        const settingsView = doc.createElement('div');
        settingsView.className = 'settings';
        settingsView.hidden = true;

        const modeRow = doc.createElement('div');
        modeRow.className = 'row';
        const modeLabel = doc.createElement('span');
        modeLabel.className = 'row-label';
        modeLabel.textContent = initialCopy.modeLabel;
        const modeSeg = doc.createElement('div');
        modeSeg.className = 'seg';
        const autoBtn = doc.createElement('button');
        autoBtn.textContent = initialCopy.modeAuto;
        autoBtn.setAttribute('aria-pressed', 'true');
        autoBtn.addEventListener('click', () => onSetMode('auto'));
        const manualBtn = doc.createElement('button');
        manualBtn.textContent = initialCopy.modeManual;
        manualBtn.setAttribute('aria-pressed', 'false');
        manualBtn.addEventListener('click', () => onSetMode('manual'));
        modeSeg.append(autoBtn, manualBtn);
        modeRow.append(modeLabel, modeSeg);

        const roundsRow = doc.createElement('div');
        roundsRow.className = 'row';
        const roundsLabel = doc.createElement('span');
        roundsLabel.className = 'row-label';
        roundsLabel.textContent = initialCopy.roundsLabel;
        const stepper = doc.createElement('div');
        stepper.className = 'stepper';
        const minusBtn = doc.createElement('button');
        minusBtn.textContent = '−';
        minusBtn.title = initialCopy.minusTitle;
        minusBtn.setAttribute('aria-label', initialCopy.minusTitle);
        minusBtn.addEventListener('click', () => onStepRounds(-1));
        const roundsValue = doc.createElement('span');
        const plusBtn = doc.createElement('button');
        plusBtn.textContent = '+';
        plusBtn.title = initialCopy.plusTitle;
        plusBtn.setAttribute('aria-label', initialCopy.plusTitle);
        plusBtn.addEventListener('click', () => onStepRounds(1));
        stepper.append(minusBtn, roundsValue, plusBtn);
        roundsRow.append(roundsLabel, stepper);

        const langRow = doc.createElement('div');
        langRow.className = 'row';
        const langLabel = doc.createElement('span');
        langLabel.className = 'row-label';
        langLabel.textContent = initialCopy.langLabel;
        const langSeg = doc.createElement('div');
        langSeg.className = 'seg';
        const hansBtn = doc.createElement('button');
        hansBtn.textContent = '简体';
        hansBtn.setAttribute('aria-pressed', 'true');
        hansBtn.addEventListener('click', () => onSetLang('zh-Hans'));
        const hkBtn = doc.createElement('button');
        hkBtn.textContent = '繁體';
        hkBtn.setAttribute('aria-pressed', 'false');
        hkBtn.addEventListener('click', () => onSetLang('zh-HK'));
        langSeg.append(hansBtn, hkBtn);
        langRow.append(langLabel, langSeg);

        const releaseRow = doc.createElement('div');
        releaseRow.className = 'row';
        const releaseLabel = doc.createElement('span');
        releaseLabel.className = 'row-label';
        releaseLabel.textContent = initialCopy.deepReleaseLabel;
        const releaseBtn = doc.createElement('button');
        releaseBtn.className = 'mini-btn';
        releaseBtn.textContent = initialCopy.deepReleaseBtn;
        releaseBtn.title = initialCopy.deepReleaseTitle;
        releaseBtn.setAttribute('aria-label', initialCopy.deepReleaseTitle);
        releaseBtn.disabled = true;
        releaseBtn.addEventListener('click', () => onDeepRelease());
        releaseRow.append(releaseLabel, releaseBtn);

        const settingsFoot = doc.createElement('div');
        settingsFoot.className = 'settings-foot';
        const disableBtn = doc.createElement('button');
        disableBtn.className = 'danger';
        disableBtn.textContent = initialCopy.disable;
        disableBtn.addEventListener('click', () => onDisable());
        const verLabel = doc.createElement('span');
        verLabel.className = 'ver';
        verLabel.textContent = `v${VERSION}`;
        settingsFoot.append(disableBtn, verLabel);

        settingsView.append(modeRow, roundsRow, langRow, releaseRow, settingsFoot);
        panel.append(capsule, settingsView);
        root.append(css, toggle, rail, panel);
        doc.body.append(host);

        function setSettingsOpen(value) {
            inSettings = Boolean(value);
            settingsView.hidden = !inSettings;
            settingsBtn.setAttribute('aria-expanded', String(inSettings));
        }

        function setOpen(value) {
            panel.hidden = !value;
            toggle.setAttribute('aria-expanded', String(value));
        }

        toggle.addEventListener('click', () => setOpen(panel.hidden));
        settingsBtn.addEventListener('click', () => setSettingsOpen(!inSettings));

        function onPanelKey(e) {
            if (e.key === 'Escape' && !panel.hidden) {
                setOpen(false);
                toggle.focus();
            }
        }
        panel.addEventListener('keydown', onPanelKey);

        function outside(e) {
            if (!e.composedPath().includes(host)) setOpen(false);
        }
        doc.addEventListener('click', outside);

        function render(vm) {
            toggle.title = vm.copy.toggleTitle;
            toggle.setAttribute('aria-label', vm.copy.toggleTitle);
            panel.setAttribute('aria-label', vm.copy.panelLabel);
            settingsBtn.title = vm.copy.settings;
            settingsBtn.setAttribute('aria-label', vm.copy.settings);
            collapseBtn.textContent = vm.copy.collapse;
            expandBtn.textContent = vm.copy.expandAll;
            modeLabel.textContent = vm.copy.modeLabel;
            autoBtn.textContent = vm.copy.modeAuto;
            manualBtn.textContent = vm.copy.modeManual;
            roundsLabel.textContent = vm.copy.roundsLabel;
            langLabel.textContent = vm.copy.langLabel;
            releaseLabel.textContent = vm.copy.deepReleaseLabel;
            releaseBtn.textContent = vm.copy.deepReleaseBtn;
            releaseBtn.title = vm.copy.deepReleaseTitle;
            releaseBtn.setAttribute('aria-label', vm.copy.deepReleaseTitle);
            releaseBtn.disabled = !vm.canDeepRelease;
            minusBtn.title = vm.copy.minusTitle;
            minusBtn.setAttribute('aria-label', vm.copy.minusTitle);
            plusBtn.title = vm.copy.plusTitle;
            plusBtn.setAttribute('aria-label', vm.copy.plusTitle);
            disableBtn.textContent = vm.copy.disable;

            dot.setAttribute('data-state', vm.state);
            dot.title = vm.badgeText;
            dot.setAttribute('aria-label', vm.badgeText);
            collapseBtn.setAttribute('aria-pressed', String(vm.isCollapsedMode));
            expandBtn.setAttribute('aria-pressed', String(!vm.isCollapsedMode));
            autoBtn.setAttribute('aria-pressed', String(vm.mode === 'auto'));
            manualBtn.setAttribute('aria-pressed', String(vm.mode === 'manual'));
            roundsValue.textContent = String(vm.keepRounds);
            minusBtn.disabled = !vm.canDecrease;
            plusBtn.disabled = !vm.canIncrease;
            hansBtn.setAttribute('aria-pressed', String(vm.lang === 'zh-Hans'));
            hkBtn.setAttribute('aria-pressed', String(vm.lang === 'zh-HK'));
            verLabel.textContent = `v${vm.version}`;

            rail.hidden = !vm.rail.visible;
            railThumb.style.top = `${vm.rail.topPct}%`;
            railThumb.style.height = `${vm.rail.heightPct}%`;

            if (vm.resetPanel) {
                setSettingsOpen(false);
                setOpen(false);
            }
        }

        function destroy() {
            panel.removeEventListener('keydown', onPanelKey);
            doc.removeEventListener('click', outside);
            host.remove();
        }

        return { render, destroy };
    }

    const id = HOST_ID;
    if(document.getElementById(id))return;

    function mount() {
        if (document.getElementById(id) || !document.body) return;
        let controller;
        const ui = createPanelUI({
            doc: document,
            hostId: id,
            onCollapse: () => controller.collapseOld(),
            onExpandAll: () => controller.expandAll(),
            onStepRounds: (delta) => controller.stepRounds(delta),
            onSetMode: (mode) => controller.setMode(mode),
            onSetLang: (lang) => controller.setLang(lang),
            onDeepRelease: () => controller.deepRelease(),
            onDisable: () => {
                controller.destroy();
                ui.destroy();
            },
        });
        controller = createController({
            doc: document,
            win: window,
            onViewModel: (vm) => ui.render(vm),
        });
        controller.start();
    }

    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount, { once: true });
})();
