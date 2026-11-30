'use strict';

function trimReferrer(referrer, destination) {
  let source, target;
  try {
    source = new URL(referrer);
    target = new URL(destination);
  } catch {
    return '';
  }
  if (source.protocol !== 'http:' && source.protocol !== 'https:') return '';
  if (source.protocol === 'https:' && ['http:', 'ws:'].includes(target.protocol)) return '';
  return source.origin === target.origin ? referrer : source.origin + '/';
}

module.exports = { trimReferrer };
