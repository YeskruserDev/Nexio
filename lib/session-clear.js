'use strict';
// made by kaffein your local tech furry dude

function closeContents(contents) {
  return new Promise((resolve, reject) => {
    if (contents.isDestroyed()) return resolve();
    const timer = setTimeout(() => finish(new Error('A session tab did not close')), 8000);
    const destroyed = () => finish();
    function finish(error) {
      clearTimeout(timer);
      contents.removeListener('destroyed', destroyed);
      if (error) reject(error);
      else resolve();
    }
    contents.once('destroyed', destroyed);
    try { contents.close({ waitForBeforeUnload: false }); } catch (error) { finish(error); }
  });
}

async function clearSession(session, getContents) {
  const belongsToSession = wc => !wc.isDestroyed() && wc.session === session;
  const pages = getContents().filter(belongsToSession);
  const results = await Promise.allSettled(pages.map(closeContents));
  if (results.some(result => result.status === 'rejected')) throw new Error('Could not close all session pages');
  await session.closeAllConnections();
  if (getContents().some(belongsToSession)) throw new Error('A session page is still open');
  await session.clearData();
  await session.clearAuthCache();
}

module.exports = { clearSession };
