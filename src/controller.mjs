import {
    TOKEN,
    LEGACY_SELECTOR,
    INTERVAL_MS,
    MAX_IDLE_INTERVAL_MS,
    IDLE_BACKOFF_TICKS,
    DEFAULT_KEEP_ROUNDS,
    WARMUP_MS,
    SCROLL_COOLDOWN_MS,
    SCROLL_SUPPRESS_MS,
    MIN_SCROLL_DELTA_PX,
    TOP_EXPAND_PX,
    BOTTOM_COLLAPSE_PX,
    DRAG_PAUSE_MS,
    VERSION,
    I18N,
} from './constants.mjs';
import {
    getDeepActiveElement,
    isUserEditing,
    collectTopLevelMessages,
    groupRounds,
    computeHidePlan,
    computeScrollAction,
} from './domain.mjs';

export function createController({ doc, win, onViewModel }) {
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
