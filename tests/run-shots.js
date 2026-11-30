'use strict';

const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');

module.exports = (win, dir) => {
  const steps = JSON.parse(process.env.EMI_STEPS || '[]');
  if (process.env.EMI_SIZE) {
    const [width, height] = process.env.EMI_SIZE.split('x').map(Number);
    win.unmaximize();
    win.setSize(width, height);
  }
  win.webContents.once('did-finish-load', async () => {
    let failed = false;
    await wait(+process.env.EMI_SHOT_DELAY || 2600);
    for (const [name, script, delay] of steps) {
      try {
        if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(name)) throw new Error('Invalid screenshot name');
        if (script) await win.webContents.executeJavaScript(script);
        await wait(delay || 1200);
        const image = await win.webContents.capturePage();
        fs.writeFileSync(path.join(dir, name + '.png'), image.toPNG());
        console.log('shot', name);
      } catch (error) {
        failed = true;
        console.log('step error', name, error.message);
      }
    }
    if (failed) app.once('will-quit', event => { event.preventDefault(); app.exit(1); });
    app.quit();
  });
};
