'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mediaPermissionNames, savedPermissionDecision, migrateMediaPermissions } = require('../lib/site-permissions');

test('a remembered camera grant does not allow microphone requests', () => {
  const prefix = 'https://call.example|';
  const rules = { [prefix + 'media-video']: true };
  const decide = (types, policy = 'ask') => savedPermissionDecision(rules, prefix, mediaPermissionNames(types), policy);
  assert.equal(decide(['video']), true);
  assert.equal(decide(['audio']), null);
  assert.equal(decide(['video', 'audio']), null);
  assert.equal(decide(['unknown'], 'allow'), false);
  assert.equal(decide([], 'allow'), false);
  rules[prefix + 'media-audio'] = false;
  assert.equal(decide(['video', 'audio'], 'allow'), false);
  assert.equal(decide(['video', 'video']), true);
});

test('legacy media blocks carry forward while ambiguous allows expire', () => {
  const rules = {
    'https://old-allow.example|media': true,
    'https://old-block.example|media': false,
    'https://old-block.example|media-video': true,
    'https://old-block.example|notifications': false
  };
  migrateMediaPermissions(rules);
  migrateMediaPermissions(rules);
  assert.deepEqual(rules, {
    'https://old-block.example|media-audio': false,
    'https://old-block.example|media-video': true,
    'https://old-block.example|notifications': false
  });
});
