import { I18N, VERSION } from './constants.mjs';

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

export function createPanelUI({ doc, hostId, onCollapse, onExpandAll, onStepRounds, onSetMode, onSetLang, onDeepRelease, onDisable }) {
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
