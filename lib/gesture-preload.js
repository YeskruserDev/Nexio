'use strict';

const { ipcRenderer } = require('electron');

if (process.isMainFrame && ['http:', 'https:', 'file:'].includes(location.protocol)) {
  let stroke = '';
  let anchor;
  let trail;
  let ink;
  let suppressMenu = false;
  let tracking;
  let enabled = false;

  function clear() {
    anchor = undefined;
    tracking = undefined;
    enabled = false;
    trail?.remove();
    trail = undefined;
    ink = undefined;
  }

  addEventListener('mousedown', event => {
    if (!event.isTrusted) return;
    clear();
    stroke = '';
    suppressMenu = false;
    if (event.button !== 2) return;
    anchor = [event.clientX, event.clientY];
    const press = tracking = {};
    ipcRenderer.invoke('guest-gesture:enabled').then(allowed => {
      if (press === tracking) enabled = allowed;
    }).catch(() => {});
  }, true);

  addEventListener('mousemove', event => {
    if (!event.isTrusted || !enabled || !anchor || !(event.buttons & 2)) return;
    const dx = event.clientX - anchor[0];
    const dy = event.clientY - anchor[1];
    if (Math.hypot(dx, dy) < 34) return;
    if (!trail) {
      trail = document.createElement('canvas');
      trail.width = innerWidth;
      trail.height = innerHeight;
      trail.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
      document.documentElement.appendChild(trail);
      ink = trail.getContext('2d');
      if (ink) {
        ink.lineWidth = 4;
        ink.lineCap = 'round';
        ink.strokeStyle = '#af94ff';
      }
    }
    const direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U');
    if (stroke.length < 3 && !stroke.endsWith(direction)) stroke += direction;
    if (ink) {
      ink.beginPath();
      ink.moveTo(...anchor);
      ink.lineTo(event.clientX, event.clientY);
      ink.stroke();
    }
    anchor = [event.clientX, event.clientY];
  }, true);

  addEventListener('mouseup', event => {
    if (!event.isTrusted || event.button !== 2 || !anchor) return;
    clear();
    if (!stroke) return;
    suppressMenu = true;
    ipcRenderer.send('guest-gesture', stroke);
  }, true);

  addEventListener('contextmenu', event => {
    if (!event.isTrusted || (!suppressMenu && !stroke)) return;
    event.preventDefault();
    suppressMenu = false;
    stroke = '';
  }, true);
  addEventListener('blur', () => { clear(); stroke = ''; suppressMenu = false; });
}
