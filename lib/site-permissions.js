'use strict';
// made by kaffein your local tech furry dude

function mediaPermissionNames(types) {
  if (!Array.isArray(types) || types.some(type => type !== 'audio' && type !== 'video')) return [];
  return [...new Set(types)].map(type => 'media-' + type);
}

// Approval covers one launch or one screen-sharing request.
const oneTimePermissions = new Set(['openExternal', 'display-capture']);
const isOneTimePermission = name => oneTimePermissions.has(name);

function savedPermissionDecision(rules, prefix, names, policy) {
  if (!names.length) return false;
  let ask = false;
  for (const name of names) {
    const saved = rules?.[prefix + name];
    if (isOneTimePermission(name)) {
      if (saved === false || (policy !== 'allow' && policy !== 'ask')) return false;
      ask = true;
      continue;
    }
    if (saved === true) continue;
    if (saved === false || (policy !== 'allow' && policy !== 'ask')) return false;
    if (policy === 'ask') ask = true;
  }
  return ask ? null : true;
}

function migrateMediaPermissions(rules) {
  for (const [key, allow] of Object.entries(rules || {})) {
    if (!key.endsWith('|media')) continue;
    // Old allows don't record which device the user approved.
    if (allow === false) {
      for (const name of ['media-audio', 'media-video']) {
        const scoped = key.slice(0, -'media'.length) + name;
        if (typeof rules[scoped] !== 'boolean') rules[scoped] = false;
      }
    }
    delete rules[key];
  }
}

module.exports = { mediaPermissionNames, isOneTimePermission, savedPermissionDecision, migrateMediaPermissions };
