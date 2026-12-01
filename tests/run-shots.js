'use strict';

const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');

module.exports = (win, dir, { extraWindow, processMemory } = {}) => {
  const steps = JSON.parse(process.env.EMI_STEPS || '[]');
  if (process.env.EMI_SIZE) {
    const [width, height] = process.env.EMI_SIZE.split('x').map(Number);
    win.unmaximize();
    win.setSize(width, height);
  }
  win.webContents.once('did-finish-load', async () => {
    let failed = false;
    await wait(+process.env.EMI_SHOT_DELAY || 2600);
    for (const [name, script, delay, useExtraWindow, clickSelector] of steps) {
      try {
        if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(name)) throw new Error('Invalid screenshot name');
        const target = useExtraWindow ? extraWindow?.() : win;
        if (!target || target.isDestroyed()) throw new Error('Could not find the test window');
        if (script) await target.webContents.executeJavaScript(script);
        if (clickSelector) {
          target.focus();
          target.webContents.focus();
          const point = await target.webContents.executeJavaScript(`(async () => {
            const button = document.querySelector(${JSON.stringify(clickSelector)});
            if (!button) throw new Error('Could not find the button');
            const parent = button.closest('#pw-bar') || button;
            await Promise.allSettled(parent.getAnimations().map(animation => animation.finished));
            const rect = button.getBoundingClientRect();
            const x = Math.round(rect.left + rect.width / 2);
            const y = Math.round(rect.top + rect.height / 2);
            if (!button.contains(document.elementFromPoint(x, y))) throw new Error('The button is covered');
            return { x, y };
          })()`);
          target.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...point });
          target.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...point });
        }
        await wait(delay || 1200);
        const timeout = setTimeout(() => {
          console.error('Screenshot timed out', name);
          app.exit(1);
        }, 12_000);
        try {
          const image = await target.webContents.capturePage();
          fs.writeFileSync(path.join(dir, name + '.png'), image.toPNG());
          console.log('shot', name);
          if (process.env.EMI_METRICS && processMemory) console.log('METRICS ' + name + ' ' + JSON.stringify(processMemory()));
        } finally {
          clearTimeout(timeout);
        }
      } catch (error) {
        failed = true;
        console.log('step error', name, error.stack || error.message);
      }
    }
    if (failed) app.once('will-quit', event => { event.preventDefault(); app.exit(1); });
    app.quit();
  });
};
