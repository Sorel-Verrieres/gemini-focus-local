import { I18N, VERSION } from './constants.mjs';

const PANEL_CSS = [
    ':host{display:flex;flex-direction:column;align-items:center;gap:6px;--bg:rgba(28,30,34,.88);--surface:rgba(255,255,255,.07);--surface-hover:rgba(255,255,255,.13);--border:rgba(255,255,255,.12);--text:#f2f4f7;--muted:#98a2b3;--accent:#8ab4f8;--accent-bg:rgba(138,180,248,.18);--accent-border:rgba(138,180,248,.4);--ok:#6dd58c;--warn:#fdd663;--danger:#f28b82;--danger-bg:rgba(242,139,130,.12);--shadow:0 12px 36px rgba(0,0,0,.42);font:12px/1.4 system-ui,-apple-system,"SF Pro Text","Segoe UI","PingFang HK","Microsoft YaHei UI",sans-serif;color:var(--text);-webkit-font-smoothing:antialiased}',
    '@media (prefers-color-scheme:light){:host{--bg:rgba(255,255,255,.88);--surface:rgba(15,23,42,.05);--surface-hover:rgba(15,23,42,.09);--border:rgba(15,23,42,.1);--text:#1d1d1f;--muted:#6e6e73;--accent:#0b57d0;--accent-bg:rgba(11,87,208,.1);--accent-border:rgba(11,87,208,.28);--ok:#1e8e3e;--warn:#c56a00;--danger:#d93025;--danger-bg:rgba(217,48,37,.08);--shadow:0 12px 32px rgba(15,23,42,.15)}}',
    '*,*::before,*::after{box-sizing:border-box}',
    '@keyframes gfl-in{from{opacity:0;transform:translateY(-47%) scale(.96)}to{opacity:1;transform:translateY(-50%) scale(1)}}',
    '#toggle{position:relative;width:34px;height:34px;padding:0;border-radius:50%;background:var(--bg);color:var(--text);border:1px solid var(--border);box-shadow:var(--shadow);backdrop-filter:blur(16px);font:600 13px/1 system-ui,-apple-system,"SF Pro Display","Segoe UI",sans-serif;opacity:.48;cursor:pointer;transition:opacity .16s,background .16s,border-color .16s,transform .12s}',
    '#toggle:hover,#toggle:focus-visible,#toggle[aria-expanded="true"]{opacity:1;background:var(--surface-hover);border-color:var(--accent-border);outline:none}',
    '#toggle:active{transform:scale(.94)}',
    '.badge-dot{position:absolute;right:1px;top:1px;width:7px;height:7px;border-radius:50%;background:var(--muted);border:1.5px solid var(--bg);transition:background .18s}',
    '.badge-dot[data-state="active"]{background:var(--ok)}',
    '.badge-dot[data-state="paused"]{background:var(--warn)}',
    '.rail{position:relative;width:4px;height:56px;border-radius:999px;background:var(--surface);border:1px solid var(--border);overflow:hidden;opacity:.72;pointer-events:none}',
    '.rail-thumb{position:absolute;left:0;right:0;top:0;height:100%;border-radius:999px;background:var(--accent);transition:top .2s ease,height .2s ease}',
    'section{position:absolute;right:44px;top:50%;transform:translateY(-50%);width:216px;padding:12px;background:var(--bg);backdrop-filter:blur(20px);border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow);animation:gfl-in .15s ease-out}',
    'section[hidden],[hidden]{display:none}',
    'header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:9px;margin-bottom:10px;border-bottom:1px solid var(--border)}',
    '.title{font-size:12.5px;font-weight:600;letter-spacing:.01em}',
    'button{background:var(--surface);color:var(--text);border:1px solid var(--border);cursor:pointer;font:inherit;white-space:nowrap;transition:background .15s,border-color .15s,color .15s,opacity .15s}',
    'button:hover:not(:disabled),button:focus-visible:not(:disabled){background:var(--surface-hover);outline:none}',
    'button:disabled{opacity:.35;cursor:not-allowed}',
    '.icon-btn{width:26px;height:26px;padding:0;border-radius:50%;border-color:transparent;background:transparent;color:var(--muted);font-size:14px;line-height:1;display:flex;align-items:center;justify-content:center}',
    '.icon-btn:hover:not(:disabled),.icon-btn:focus-visible:not(:disabled){background:var(--surface);color:var(--text)}',
    '.actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.actions button{padding:8px;border-radius:10px;font-size:12px}',
    '.actions button.primary{background:var(--accent-bg);color:var(--accent);border-color:var(--accent-border);font-weight:500}',
    '.summary{margin:9px 0 0;font-size:11.5px;line-height:1.4;color:var(--muted);text-align:center}',
    '.settings{display:flex;flex-direction:column;gap:8px}',
    '.row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:10px;background:var(--surface);border:1px solid var(--border);font-size:11.5px}',
    '.stepper{display:flex;align-items:center;gap:6px}',
    '.stepper button{width:24px;height:24px;padding:0;border-radius:50%;line-height:1;font-size:13px}',
    '.stepper span{min-width:16px;text-align:center;font-weight:600;font-variant-numeric:tabular-nums}',
    '.seg{display:flex;padding:2px;border-radius:8px;background:var(--bg);border:1px solid var(--border);gap:2px}',
    '.seg button{padding:3px 8px;border:none;border-radius:6px;background:transparent;color:var(--muted);font-size:11px}',
    '.seg button[aria-pressed="true"]{background:var(--accent-bg);color:var(--accent);font-weight:500}',
    '.settings-foot{display:flex;align-items:center;justify-content:space-between;padding-top:2px}',
    '.danger{padding:3px 7px;border-radius:7px;border-color:transparent;background:transparent;font-size:11px;color:var(--muted)}',
    '.danger:hover:not(:disabled){background:var(--danger-bg);color:var(--danger)}',
    '.ver{font-size:10.5px;color:var(--muted);opacity:.8}',
    '@media (prefers-reduced-motion:reduce){section{animation:none}#toggle,button,.badge-dot,.rail-thumb{transition:none}}',
].join('');

export function createPanelUI({ doc, hostId, onCollapse, onExpandAll, onStepRounds, onSetMode, onSetLang, onDisable }) {
    const host = doc.createElement('div');
    host.id = hostId;
    host.style.cssText = 'position:fixed;right:12px;top:45%;z-index:2147483647';

    const root = host.attachShadow({ mode: 'open' });
    const css = doc.createElement('style');
    css.textContent = PANEL_CSS;

    const initialCopy = I18N['zh-Hans'];
    let inSettings = false;
    let lastCopy = initialCopy;

    const toggle = doc.createElement('button');
    toggle.id = 'toggle';
    toggle.textContent = 'G';
    toggle.title = initialCopy.toggleTitle;
    toggle.setAttribute('aria-label', initialCopy.toggleTitle);
    toggle.setAttribute('aria-expanded', 'false');
    const toggleDot = doc.createElement('span');
    toggleDot.className = 'badge-dot';
    toggleDot.setAttribute('data-state', 'idle');
    toggle.append(toggleDot);

    const rail = doc.createElement('div');
    rail.className = 'rail';
    rail.hidden = true;
    const railThumb = doc.createElement('span');
    railThumb.className = 'rail-thumb';
    rail.append(railThumb);

    const panel = doc.createElement('section');
    panel.hidden = true;
    panel.setAttribute('aria-label', initialCopy.panelLabel);

    const header = doc.createElement('header');
    const title = doc.createElement('span');
    title.className = 'title';
    title.textContent = initialCopy.title;
    const settingsBtn = doc.createElement('button');
    settingsBtn.className = 'icon-btn';
    settingsBtn.textContent = '⚙';
    settingsBtn.title = initialCopy.settings;
    settingsBtn.setAttribute('aria-label', initialCopy.settings);
    settingsBtn.setAttribute('aria-expanded', 'false');
    header.append(title, settingsBtn);

    const mainView = doc.createElement('div');
    mainView.className = 'main';
    const actions = doc.createElement('div');
    actions.className = 'actions';
    const collapseBtn = doc.createElement('button');
    collapseBtn.className = 'primary';
    collapseBtn.textContent = initialCopy.collapse;
    collapseBtn.addEventListener('click', () => onCollapse());
    const expandBtn = doc.createElement('button');
    expandBtn.textContent = initialCopy.expandAll;
    expandBtn.addEventListener('click', () => onExpandAll());
    actions.append(collapseBtn, expandBtn);
    const summary = doc.createElement('p');
    summary.className = 'summary';
    mainView.append(actions, summary);

    const settingsView = doc.createElement('div');
    settingsView.className = 'settings';
    settingsView.hidden = true;

    const modeRow = doc.createElement('div');
    modeRow.className = 'row';
    const modeLabel = doc.createElement('span');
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
    langLabel.textContent = initialCopy.langLabel;
    const seg = doc.createElement('div');
    seg.className = 'seg';
    const hansBtn = doc.createElement('button');
    hansBtn.textContent = '简体';
    hansBtn.setAttribute('aria-pressed', 'true');
    hansBtn.addEventListener('click', () => onSetLang('zh-Hans'));
    const hkBtn = doc.createElement('button');
    hkBtn.textContent = '繁體';
    hkBtn.setAttribute('aria-pressed', 'false');
    hkBtn.addEventListener('click', () => onSetLang('zh-HK'));
    seg.append(hansBtn, hkBtn);
    langRow.append(langLabel, seg);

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

    settingsView.append(modeRow, roundsRow, langRow, settingsFoot);
    panel.append(header, mainView, settingsView);
    root.append(css, toggle, rail, panel);
    doc.body.append(host);

    function syncSettingsButton() {
        const label = inSettings ? lastCopy.back : lastCopy.settings;
        settingsBtn.textContent = inSettings ? '←' : '⚙';
        settingsBtn.title = label;
        settingsBtn.setAttribute('aria-label', label);
        settingsBtn.setAttribute('aria-expanded', String(inSettings));
    }

    function setSettingsOpen(value) {
        inSettings = Boolean(value);
        mainView.hidden = inSettings;
        settingsView.hidden = !inSettings;
        syncSettingsButton();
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
        lastCopy = vm.copy;
        toggle.title = vm.copy.toggleTitle;
        toggle.setAttribute('aria-label', vm.copy.toggleTitle);
        panel.setAttribute('aria-label', vm.copy.panelLabel);
        title.textContent = vm.copy.title;
        syncSettingsButton();
        collapseBtn.textContent = vm.copy.collapse;
        expandBtn.textContent = vm.copy.expandAll;
        modeLabel.textContent = vm.copy.modeLabel;
        autoBtn.textContent = vm.copy.modeAuto;
        manualBtn.textContent = vm.copy.modeManual;
        roundsLabel.textContent = vm.copy.roundsLabel;
        langLabel.textContent = vm.copy.langLabel;
        minusBtn.title = vm.copy.minusTitle;
        minusBtn.setAttribute('aria-label', vm.copy.minusTitle);
        plusBtn.title = vm.copy.plusTitle;
        plusBtn.setAttribute('aria-label', vm.copy.plusTitle);
        disableBtn.textContent = vm.copy.disable;

        summary.textContent = vm.summary;
        toggleDot.setAttribute('data-state', vm.state);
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
