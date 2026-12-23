import { HOST_ID } from './constants.mjs';
import { createController } from './controller.mjs';
import { createPanelUI } from './ui.mjs';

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
