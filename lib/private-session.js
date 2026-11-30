'use strict';
// made by kaffein your local tech furry dude

function privateSessionLifetime(clear, onClearError) {
  const tabs = new Set();
  const pages = new Set();
  let downloads = 0;
  let used = false;
  let clearing;
  let failed = false;

  function clearIfIdle() {
    if (!used || tabs.size || pages.size || downloads || clearing || failed) return;
    used = false;
    clearing = Promise.resolve().then(clear).catch(error => {
      failed = true;
      onClearError(error);
    }).finally(() => {
      clearing = null;
      used = tabs.size > 0 || pages.size > 0 || downloads > 0;
    });
  }

  return {
    reportTabs(owner, open) {
      if (open) {
        tabs.add(owner);
        if (!clearing) used = true;
      } else {
        tabs.delete(owner);
        clearIfIdle();
      }
    },
    trackPage(contents) {
      pages.add(contents);
      used = true;
      contents.once('destroyed', () => {
        pages.delete(contents);
        clearIfIdle();
      });
    },
    startDownload() {
      downloads++;
      used = true;
    },
    finishDownload() {
      downloads--;
      clearIfIdle();
    },
    get downloading() { return downloads > 0; },
    get inUse() { return tabs.size > 0 || pages.size > 0; },
    get blocked() { return !!clearing || failed; },
    async ready() {
      await clearing;
      return !failed;
    }
  };
}

module.exports = { privateSessionLifetime };
