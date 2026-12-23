export const HOST_ID = 'matrix-gemini-focus-v3';
export const TOKEN = 'data-matrix-gemini-focus-v3';
export const MESSAGE_SELECTOR = 'user-query,model-response';
export const LEGACY_SELECTOR = '#gemini-opt-toolbar,#matrix-gemini-safe-v2';
export const INTERVAL_MS = 3000;
export const MAX_IDLE_INTERVAL_MS = 6000;
export const IDLE_BACKOFF_TICKS = 3;
export const DEFAULT_KEEP_ROUNDS = 2;
export const WARMUP_MS = 600;
export const SCROLL_COOLDOWN_MS = 220;
export const SCROLL_SUPPRESS_MS = 120;
export const MIN_SCROLL_DELTA_PX = 8;
export const TOP_EXPAND_PX = 280;
export const BOTTOM_COLLAPSE_PX = 320;
export const DRAG_PAUSE_MS = 2500;
export const VERSION = '__VERSION__';

export const I18N = {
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
