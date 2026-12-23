import { MESSAGE_SELECTOR } from './constants.mjs';

const EDITABLE_SELECTOR = 'textarea,input,[role="textbox"]';
const PROTECTED_DESCENDANT_SELECTOR = 'textarea,[contenteditable="true"],input[type="file"],progress,[role="progressbar"],[aria-busy="true"]';
const MAX_SHADOW_DEPTH = 10;

export function getDeepActiveElement(doc) {
    let el = doc?.activeElement ?? null;
    let depth = 0;
    while (el && el.shadowRoot && el.shadowRoot.activeElement && depth < MAX_SHADOW_DEPTH) {
        el = el.shadowRoot.activeElement;
        depth += 1;
    }
    return el;
}

export function isUserEditing(doc) {
    const el = getDeepActiveElement(doc);
    return Boolean(
        el && (
            el.isContentEditable
            || (typeof el.matches === 'function' && el.matches(EDITABLE_SELECTOR))
        ),
    );
}

export function collectTopLevelMessages(doc) {
    return [...doc.querySelectorAll(MESSAGE_SELECTOR)]
        .filter((n) => !n.parentElement?.closest(MESSAGE_SELECTOR));
}

export function groupRounds(messages) {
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

export function isNodeProtected(node, activeEl, selection) {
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

export function computeHidePlan({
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

export function computeScrollAction({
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
