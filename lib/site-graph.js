'use strict';

const { randomUUID } = require('node:crypto');
const { TOPIC_WORDS, topicSignals, topicSimilarity, topTopic } = require('./site-graph-topics');

const MINUTE = 60_000;
const DAY = MINUTE * 1440;
const RETENTION = 60 * DAY;
const LIMITS = { sites: 240, pairs: 1600, visible: 70, boards: 20, nodes: 100, links: 350, bookmarks: 160, bookmarkGraphNodes: 220 };
const COLORS = ['teal', 'lilac', 'amber', 'blue', 'rose', 'green'];
// Graph tabs starting with this prefix are generated from the bookmark library
// ('bm:' is every bookmark, 'bm:<folder id>' one folder and its subfolders).
const BOOKMARK_BOARD = 'bm:';
const GROUP_MODES = ['community', 'topic', 'folder'];
const cleanText = (value, length = 80) => typeof value === 'string' ? value.trim().slice(0, length) : '';
const pairId = (a, b) => JSON.stringify([a, b].sort());
const hashColor = text => COLORS[[...text].reduce((n, char) => (n * 31 + char.charCodeAt(0)) >>> 0, 0) % COLORS.length];
const TIME_KEYS = { switches: 'switchedAt', together: 'togetherAt', follows: 'followedAt' };

function webAddress(raw, manual = false) {
  if (typeof raw !== 'string' || raw.length > 4096) return null;
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    const host = url.hostname.replace(/^www\./, '');
    if (!manual && (host === 'localhost' || !host.includes('.') || /\.(local|lan|internal|test)$/i.test(host) || /^[\d.]+$/.test(host))) return null;
    return { id: host, host, url: manual ? url.href : url.origin + '/' };
  } catch { return null; }
}

// Approximates the registrable domain so docs.github.com and github.com count
// as one site family. Shared hosting suffixes keep their customer label.
const SHARED_HOSTS = /(^|\.)(github\.io|gitlab\.io|vercel\.app|netlify\.app|pages\.dev|web\.app|firebaseapp\.com|herokuapp\.com|blogspot\.com|wordpress\.com|substack\.com|tumblr\.com|neocities\.org|glitch\.me|itch\.io)$/;
function siteFamily(host) {
  const parts = String(host).split('.');
  if (parts.length <= 2 || /^[\d.]+$/.test(host)) return host;
  const shared = SHARED_HOSTS.test(host);
  const secondLevel = parts.at(-1).length === 2 && /^(co|com|org|net|ac|gov|edu|ne|or|go)$/.test(parts.at(-2));
  return parts.slice(-(2 + Number(secondLevel) + Number(shared))).join('.');
}

function viewOptions(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const num = (value, low, high, fallback) => Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
  return {
    days: Math.round(num(o.days, 1, 60, 60)),
    minStrength: num(o.minStrength, 0, 1, 0),
    orphans: o.orphans === true,
    bookmarks: o.bookmarks !== false,
    learned: o.learned !== false,
    maxSites: Math.round(num(o.maxSites, 10, 120, LIMITS.visible)),
    linksPerSite: Math.round(num(o.linksPerSite, 1, 12, 5)),
    groupBy: GROUP_MODES.includes(o.groupBy) ? o.groupBy : 'community',
    tightness: num(o.tightness, .3, 3, 1)
  };
}

function newGraph() {
  return { learning: true, sites: {}, pairs: {}, boards: [], hidden: [], manualLinks: [], labels: {} };
}

function trimRecent(table, limit, now) {
  const ordered = Object.entries(table).sort((a, b) => b[1].last - a[1].last);
  for (const [id] of ordered.slice(limit)) delete table[id];
  for (const [id, item] of ordered.slice(0, limit)) if (now - item.last > RETENTION) delete table[id];
}

function newContext() {
  return { active: null, recent: new Map() };
}

function recordVisit(graph, context, rawUrl, title, mode, now = Date.now(), tabId) {
  if (!graph.learning) return false;
  const address = webAddress(rawUrl);
  if (!address) {
    if (mode === 'active') context.active = null;
    return false;
  }
  const { id, host, url } = address;
  const previous = context.active;
  const tab = tabId ?? id;
  if (mode === 'active') context.active = { id, tab, at: previous?.id === id && previous.tab === tab ? previous.at : now, seen: now };
  const last = context.recent.get(id);
  const signal = topicSignals(host, title);
  const site = graph.sites[id] ||= { url, visits: 0, last: 0, topics: {} };
  let changed = false;
  if (!site.visits || now - site.last >= 45_000) {
    site.visits = Math.min(1000, site.visits + 1);
    site.last = now;
    site.url = url;
    changed = true;
  }
  for (const [key, score] of Object.entries(signal)) {
    if (score > (site.topics[key] || 0)) { site.topics[key] = score; changed = true; }
  }
  const touchPair = (other, kind, gap) => {
    const key = pairId(id, other);
    const pair = graph.pairs[key] ||= { switches: 0, together: 0, follows: 0, switchedAt: 0, togetherAt: 0, followedAt: 0, last: now };
    const timeKey = TIME_KEYS[kind];
    if (pair[kind] && now - pair[timeKey] < gap) return;
    if (now - (pair[timeKey] || 0) > RETENTION) pair[kind] = 0;
    pair[kind] = Math.min(100, (pair[kind] || 0) + 1);
    pair[timeKey] = pair.last = now;
    changed = true;
  };
  if (mode === 'active' && previous && previous.id !== id && graph.sites[previous.id]) {
    // Switching tabs means both sites serve the same task. Moving from one
    // site to another inside the same tab usually means following a link.
    if (previous.tab !== tab && now - previous.at <= 8 * MINUTE) touchPair(previous.id, 'switches', 12_000);
    else if (previous.tab === tab && now - (previous.seen || previous.at) <= 10 * MINUTE) touchPair(previous.id, 'follows', 20_000);
  }
  if (!last || now - last >= 30_000) {
    for (const [other, at] of context.recent) {
      if (now - at > 10 * MINUTE || !graph.sites[other]) context.recent.delete(other);
      else if (other !== id) touchPair(other, 'together', 14 * MINUTE);
    }
    context.recent.delete(id);
    context.recent.set(id, now);
    if (context.recent.size > 10) context.recent.delete(context.recent.keys().next().value);
  }
  const dailyPrune = !graph.prunedAt || now - graph.prunedAt > DAY;
  if (dailyPrune || Object.keys(graph.sites).length > LIMITS.sites) trimRecent(graph.sites, LIMITS.sites, now);
  if (dailyPrune || Object.keys(graph.pairs).length > LIMITS.pairs) trimRecent(graph.pairs, LIMITS.pairs, now);
  if (dailyPrune) {
    graph.prunedAt = now;
    graph.manualLinks = graph.manualLinks.filter(link => graph.sites[link.a] && graph.sites[link.b]);
    for (const id of Object.keys(graph.labels)) if (!graph.sites[id]) delete graph.labels[id];
    changed = true;
  }
  return changed;
}

const fade = (count, at, now) => count && at ? count * 2 ** (-Math.max(0, now - at) / (24 * DAY)) : 0;
const siteUsage = (site, now) => site ? fade(site.visits, site.last, now) : 0;

// Reads the renderer's bookmark library ({ entries, folders } or the legacy
// array) defensively: it is user data and may contain cycles or stale parents.
function bookmarkIndex(raw) {
  const folders = new Map();
  for (const folder of Array.isArray(raw?.folders) ? raw.folders : []) {
    if (typeof folder?.id !== 'string' || !folder.id || folders.has(folder.id) || typeof folder.name !== 'string') continue;
    folders.set(folder.id, { id: folder.id, name: cleanText(folder.name, 60) || 'Folder', parentId: typeof folder.parentId === 'string' ? folder.parentId : '' });
  }
  for (const folder of folders.values()) {
    const seen = new Set([folder.id]);
    let parent = folder.parentId;
    while (parent && folders.has(parent) && !seen.has(parent)) { seen.add(parent); parent = folders.get(parent).parentId; }
    if (parent) folder.parentId = '';
  }
  const entries = [];
  const byHost = new Map();
  const hostFolders = new Map();
  const legacyFolders = new Map();
  const ids = new Set();
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.entries) ? raw.entries : [];
  list.forEach((entry, index) => {
    let address = webAddress(entry?.url, true);
    if (!address && typeof entry?.url === 'string' && /^file:/i.test(entry.url) && entry.url.length <= 8192) {
      try { address = { url: new URL(entry.url).href, host: '' }; } catch { /* Invalid file bookmark. */ }
    }
    if (!address) return;
    let parentId = folders.has(entry.parentId) ? entry.parentId : '';
    if (Array.isArray(raw) && typeof entry.folder === 'string' && entry.folder) {
      if (!legacyFolders.has(entry.folder)) {
        legacyFolders.set(entry.folder, `legacy-folder-${index}`);
        folders.set(legacyFolders.get(entry.folder), { id: legacyFolders.get(entry.folder), name: cleanText(entry.folder, 60) || 'Folder', parentId: '' });
      }
      parentId = legacyFolders.get(entry.folder);
    }
    let id = typeof entry.id === 'string' && entry.id ? entry.id : `legacy-bookmark-${index}`;
    while (ids.has(id)) id += '-copy';
    ids.add(id);
    const item = { id, url: address.url, host: address.host, title: cleanText(entry.title, 120) || address.host || address.url, parentId, time: Number(entry.time) || 0 };
    entries.push(item);
    if (item.host) {
      if (!byHost.has(item.host)) byHost.set(item.host, []);
      byHost.get(item.host).push(item);
      if (item.parentId) {
        if (!hostFolders.has(item.host)) hostFolders.set(item.host, new Set());
        hostFolders.get(item.host).add(item.parentId);
      }
    }
  });
  return { entries, folders, byHost, hostFolders };
}

function folderScope(folders, root) {
  const children = new Map();
  for (const folder of folders.values()) {
    if (!children.has(folder.parentId)) children.set(folder.parentId, []);
    children.get(folder.parentId).push(folder.id);
  }
  const scope = new Set([root]);
  for (const parent of scope) for (const child of children.get(parent) || []) scope.add(child);
  return scope;
}

function sharedFolder(books, a, b) {
  let left = books.hostFolders.get(a), right = books.hostFolders.get(b);
  if (!left || !right) return '';
  if (left.size > right.size) [left, right] = [right, left];
  for (const id of left) if (right.has(id)) return books.folders.get(id)?.name || '';
  return '';
}

// Scores every candidate pair. Behavior (tab switches, co-use windows, links
// followed) is weighed by lift: how much more often two sites meet than their
// own popularity predicts, so always-open sites do not glue everything
// together. Topics, site families and shared bookmark folders add structure.
function scorePairs(graph, candidates, now, opt, books) {
  const manual = new Map(graph.manualLinks.map(link => [link.id, link]));
  const hidden = new Set(graph.hidden);
  const edges = [];
  for (let i = 0; i < candidates.length; i++) for (let j = i + 1; j < candidates.length; j++) {
    const x = candidates[i], y = candidates[j];
    const id = pairId(x.id, y.id);
    if (manual.has(id)) { edges.push({ ...manual.get(id), strength: 1, manual: true }); continue; }
    if (hidden.has(id)) continue;
    const pair = graph.pairs[id];
    const switching = fade(pair?.switches, pair?.switchedAt, now);
    const together = fade(pair?.together, pair?.togetherAt, now);
    const follows = fade(pair?.follows, pair?.followedAt, now);
    const similarity = topicSimilarity(x.site.topics, y.site.topics);
    const similar = x.site.visits >= 3 && y.site.visits >= 3 && similarity >= .92 &&
      Object.keys(TOPIC_WORDS).some(topic => x.site.topics[topic] >= 2 && y.site.topics[topic] >= 2);
    const family = x.site.visits >= 2 && y.site.visits >= 2 && siteFamily(x.id) === siteFamily(y.id);
    const shelf = books && opt.bookmarks ? sharedFolder(books, x.id, y.id) : '';
    const behaved = switching >= 2.5 || together >= 2.5 || follows >= 1.8 || (switching >= 1.6 && together >= 1.6) ||
      (follows >= 1 && (switching >= 1.6 || together >= 1.6));
    if (!behaved && !similar && !family && !shelf) continue;
    const reasons = [];
    if (switching >= 1.6) reasons.push(`${pair.switches} tab switches`);
    if (together >= 1.6) reasons.push(`${pair.together} co-use windows`);
    if (follows >= 1) reasons.push(`${pair.follows} same-tab ${pair.follows === 1 ? 'move' : 'moves'}`);
    if (similar) reasons.push('Similar topics');
    if (family) reasons.push('Same site');
    if (shelf) reasons.push(`Both in “${shelf}”`);
    const events = switching + together + follows;
    const lift = Math.min(1.5, events / Math.sqrt(Math.max(1, x.usage) * Math.max(1, y.usage)));
    const behavior = Math.log1p(switching) * 1.45 + Math.log1p(together) + Math.log1p(follows) * 1.6;
    const weight = 1 + behavior * (.55 + lift * .6) + similarity * .85 + (family ? 1.3 : 0) + (shelf ? 1.2 : 0);
    edges.push({ id, a: x.id, b: y.id, weight, strength: 1 - Math.exp(-(weight - 1) / 3), reason: reasons.join(' · ') });
  }
  return edges;
}

// Keeps an edge when it is among the k strongest of BOTH endpoints (mutual
// nearest neighbors) or the single strongest edge of either one. Hubs keep
// their real ties instead of absorbing every weak co-occurrence, and no site
// that has a relationship is left floating alone.
function backbone(edges, k) {
  const byNode = new Map();
  for (const edge of edges) for (const id of [edge.a, edge.b]) {
    if (!byNode.has(id)) byNode.set(id, []);
    byNode.get(id).push(edge);
  }
  const votes = new Map();
  const best = new Set();
  const order = (a, b) => b.weight - a.weight || a.id.localeCompare(b.id);
  for (const list of byNode.values()) {
    list.sort(order);
    best.add(list[0]);
    for (const edge of list.slice(0, k)) votes.set(edge, (votes.get(edge) || 0) + 1);
  }
  return edges.filter(edge => edge.manual || votes.get(edge) === 2 || best.has(edge)).sort(order);
}

function automaticGraph(graph, now, opt, books) {
  const pinned = new Set(graph.manualLinks.flatMap(link => [link.a, link.b]));
  const horizon = opt.days * DAY;
  const marked = id => books && opt.bookmarks ? books.byHost.get(id)?.length || 0 : 0;
  const candidates = Object.entries(graph.sites).filter(([, site]) => now - site.last <= horizon)
    .map(([id, site]) => ({ id, site, usage: siteUsage(site, now), bookmarked: marked(id) }))
    .sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)) ||
      (b.usage + (b.bookmarked ? 2 : 0)) - (a.usage + (a.bookmarked ? 2 : 0)) || a.id.localeCompare(b.id))
    .slice(0, opt.maxSites);
  const scored = scorePairs(graph, candidates, now, opt, books).filter(edge => edge.manual || edge.strength >= opt.minStrength);
  const links = backbone(scored, opt.linksPerSite).map(({ manual, ...link }) => ({ ...link, weight: Math.round(link.weight * 100) / 100, strength: Math.round(link.strength * 100) / 100 }));
  const linked = new Set(links.flatMap(link => [link.a, link.b]));
  const nodes = candidates.filter(({ id }) => opt.orphans || linked.has(id)).map(({ id, site, usage, bookmarked }) => ({
    id, url: site.url, host: id, title: id, topics: site.topics, usage, visits: site.visits, bookmarked,
    folders: bookmarked ? [...new Set(books.byHost.get(id).map(entry => books.folders.get(entry.parentId)?.name).filter(Boolean))].slice(0, 3) : [],
    folderKey: bookmarked ? books.byHost.get(id).find(entry => entry.parentId)?.parentId : undefined
  }));
  return { nodes, links };
}

// Bookmarks as a graph: folders are hubs, bookmarks hang off their folder, and
// learned relationships between the bookmarked sites cut across folders.
function bookmarkGraph(graph, books, boardId, now, opt) {
  const root = boardId.slice(BOOKMARK_BOARD.length);
  if (root && !books.folders.has(root)) return null;
  const scope = folderScope(books.folders, root);
  const hub = id => `f:${id}`;
  const parentOf = id => books.folders.get(id)?.parentId ?? '';
  const nodes = [], links = [];
  const entries = books.entries.filter(entry => scope.has(entry.parentId));
  const ranked = entries.map(entry => ({ entry, usage: siteUsage(graph.sites[entry.host], now) }))
    .sort((a, b) => b.usage - a.usage || b.entry.time - a.entry.time);
  // Keep the entire ancestor path for every projected bookmark, within a
  // shared canvas budget so a deeply nested library cannot stall the window.
  const counts = new Map();
  const kept = [];
  for (const item of ranked) {
    if (kept.length >= LIMITS.bookmarks) break;
    const path = [item.entry.parentId];
    while (path.at(-1) !== root && path.length < LIMITS.bookmarkGraphNodes) path.push(parentOf(path.at(-1)));
    if (path.at(-1) !== root || kept.length + counts.size + path.filter(id => !counts.has(id)).length + 1 > LIMITS.bookmarkGraphNodes) continue;
    for (const id of path) counts.set(id, (counts.get(id) || 0) + 1);
    kept.push(item);
  }
  const hubs = new Set();
  for (const id of [root, ...scope]) {
    if (hubs.has(hub(id)) || !counts.has(id)) continue;
    hubs.add(hub(id));
    nodes.push({ id: hub(id), kind: 'folder', folderId: id, title: id ? books.folders.get(id).name : 'Bookmarks', url: '', topics: {}, usage: counts.get(id), count: counts.get(id) });
  }
  for (const node of nodes) {
    if (node.folderId === root) continue;
    const parent = hub(parentOf(node.folderId));
    if (hubs.has(parent)) links.push({ id: pairId(node.id, parent), a: node.id, b: parent, weight: 3, strength: 1, reason: 'Subfolder', kind: 'tree' });
  }
  const firstByHost = new Map();
  for (const { entry, usage } of kept) {
    const id = `b:${entry.id}`;
    nodes.push({ id, kind: 'bookmark', bookmarkId: entry.id, url: entry.url, host: entry.host, title: entry.title, folderId: entry.parentId, topics: graph.sites[entry.host]?.topics || {}, usage, visits: graph.sites[entry.host]?.visits || 0 });
    links.push({ id: pairId(id, hub(entry.parentId)), a: id, b: hub(entry.parentId), weight: 2, strength: 1, reason: 'In folder', kind: 'tree' });
    if (entry.host && !firstByHost.has(entry.host)) firstByHost.set(entry.host, id);
  }
  if (opt.learned && firstByHost.size > 1) {
    const candidates = [...firstByHost.keys()].filter(id => graph.sites[id] && now - graph.sites[id].last <= opt.days * DAY)
      .map(id => ({ id, site: graph.sites[id], usage: siteUsage(graph.sites[id], now) }));
    const scored = scorePairs(graph, candidates, now, { ...opt, bookmarks: false }, books).filter(edge => edge.manual || edge.strength >= opt.minStrength);
    for (const link of backbone(scored, opt.linksPerSite)) {
      const a = firstByHost.get(link.a), b = firstByHost.get(link.b);
      links.push({ id: pairId(a, b), a, b, weight: link.weight, strength: link.strength, reason: link.reason, kind: 'learned' });
    }
  }
  // Color each top-level branch of the shown folder as its own group.
  const branchOf = id => {
    let current = id;
    while (current !== root && parentOf(current) !== root && books.folders.has(current)) current = parentOf(current);
    return books.folders.has(current) ? current : root;
  };
  const groups = new Map();
  for (const node of nodes) {
    const branch = branchOf(node.folderId);
    if (!groups.has(branch)) {
      const title = branch ? books.folders.get(branch).name : 'Bookmarks';
      groups.set(branch, { id: branch || 'bookmarks', members: [], title, color: hashColor(title) });
    }
    groups.get(branch).members.push(node.id);
  }
  return { nodes, links, groups: [...groups.values()], title: root ? books.folders.get(root).name : 'Bookmarks', shownBookmarks: kept.length, totalBookmarks: entries.length };
}

// Louvain community detection: nodes move to the neighboring community with the
// best modularity gain, communities collapse into super-nodes, repeat. The
// resolution ("tightness") trades a few broad groups for many tight ones.
function communities(ids, links, resolution = 1) {
  const index = new Map(ids.map((id, i) => [id, i]));
  let adjacency = ids.map(() => new Map());
  let loops = ids.map(() => 0);
  for (const { a, b, weight } of links) {
    const x = index.get(a), y = index.get(b);
    if (x === undefined || y === undefined || x === y) continue;
    adjacency[x].set(y, (adjacency[x].get(y) || 0) + weight);
    adjacency[y].set(x, (adjacency[y].get(x) || 0) + weight);
  }
  let membership = ids.map((_, i) => i);
  for (let level = 0; level < 8; level++) {
    const size = adjacency.length;
    const degree = adjacency.map((row, i) => [...row.values()].reduce((sum, w) => sum + w, 0) + 2 * loops[i]);
    const total = degree.reduce((sum, d) => sum + d, 0);
    if (!total) break;
    const community = adjacency.map((_, i) => i);
    const tot = degree.slice();
    let moved = false;
    for (let pass = 0; pass < 24; pass++) {
      let changed = false;
      for (let i = 0; i < size; i++) {
        const own = community[i];
        const toward = new Map();
        for (const [j, w] of adjacency[i]) toward.set(community[j], (toward.get(community[j]) || 0) + w);
        tot[own] -= degree[i];
        let best = own, gain = (toward.get(own) || 0) - resolution * tot[own] * degree[i] / total;
        for (const [c, w] of toward) {
          const next = w - resolution * tot[c] * degree[i] / total;
          if (next > gain + 1e-9) { gain = next; best = c; }
        }
        tot[best] += degree[i];
        if (best !== own) { community[i] = best; changed = moved = true; }
      }
      if (!changed) break;
    }
    if (!moved) break;
    const renumber = new Map();
    for (const c of community) if (!renumber.has(c)) renumber.set(c, renumber.size);
    const nextAdjacency = [...renumber.keys()].map(() => new Map());
    const nextLoops = [...renumber.keys()].map(() => 0);
    for (let i = 0; i < size; i++) {
      const x = renumber.get(community[i]);
      nextLoops[x] += loops[i];
      for (const [j, w] of adjacency[i]) {
        const y = renumber.get(community[j]);
        if (x === y) nextLoops[x] += w / 2;
        else nextAdjacency[x].set(y, (nextAdjacency[x].get(y) || 0) + w);
      }
    }
    membership = membership.map(c => renumber.get(community[c]));
    adjacency = nextAdjacency;
    loops = nextLoops;
  }
  return new Map(ids.map((id, i) => [id, membership[i]]));
}

// Names a community after what most members share: a bookmark folder the user
// made, a topic, or one site family.
function groupTitle(nodes) {
  const share = (count, minimum) => nodes.length >= minimum && count >= Math.ceil(nodes.length * .6);
  const folders = new Map();
  for (const node of nodes) for (const name of node.folders || []) folders.set(name, (folders.get(name) || 0) + 1);
  const folder = [...folders].sort((a, b) => b[1] - a[1])[0];
  if (folder && share(folder[1], 2)) return folder[0];
  const ranked = Object.keys(TOPIC_WORDS).map(name => ({ name, count: nodes.filter(node => (node.topics[name] || 0) >= 2).length }))
    .sort((a, b) => b.count - a.count);
  if (share(ranked[0].count, 3)) return ranked[0].name;
  const families = new Set(nodes.map(node => siteFamily(node.host || node.id)));
  return nodes.length >= 2 && families.size === 1 ? [...families][0] : '';
}

function detectGroups(nodes, links, labels, opt) {
  const byGroup = new Map();
  const add = (key, node) => { if (!byGroup.has(key)) byGroup.set(key, []); byGroup.get(key).push(node); };
  if (opt.groupBy === 'topic') for (const node of nodes) add(topTopic(node.topics) ? `topic:${topTopic(node.topics)}` : node.id, node);
  else if (opt.groupBy === 'folder') for (const node of nodes) add(node.folderKey ? `folder:${node.folderKey}` : node.id, node);
  else {
    const membership = communities(nodes.map(node => node.id), links, opt.tightness);
    for (const node of nodes) add(`c${membership.get(node.id)}`, node);
  }
  return [...byGroup.values()].map(members => {
    const id = members[0].id;
    const fixed = opt.groupBy === 'topic' ? topTopic(members[0].topics) : opt.groupBy === 'folder' ? members[0].folders?.[0] || '' : '';
    const inferred = opt.groupBy === 'community' ? groupTitle(members) : fixed;
    const override = opt.groupBy === 'community' ? members.map(node => labels?.[node.id]).filter(Boolean).sort((a, b) => b.at - a.at)[0] : null;
    return { id, members: members.map(node => node.id), title: override?.title || inferred, color: override?.color || hashColor(inferred || id) };
  });
}

// Adds a 0..1 size to every node from its usage, on a log scale relative to the
// busiest site in view, so one heavy site does not shrink everything else.
function sizeNodes(nodes) {
  const top = Math.max(1, ...nodes.filter(node => node.kind !== 'folder').map(node => node.usage || 0));
  for (const node of nodes) {
    node.size = node.kind === 'folder' ? 0 : Math.round(Math.log1p(node.usage || 0) / Math.log1p(top) * 100) / 100;
    node.usage = Math.round((node.usage || 0) * 10) / 10;
  }
}

function graphView(graph, boardId = '', now = Date.now(), rawOptions, library) {
  const opt = viewOptions(rawOptions);
  const books = bookmarkIndex(library);
  const meta = { boards: graph.boards.map(({ id, name }) => ({ id, name })), learning: graph.learning, options: opt, bookmarkCount: books.entries.length,
    tracked: Object.values(graph.sites).filter(site => now - site.last <= RETENTION).length, hiddenCount: graph.hidden.length };
  if (typeof boardId === 'string' && boardId.startsWith(BOOKMARK_BOARD)) {
    if (boardId !== BOOKMARK_BOARD && !books.folders.has(boardId.slice(BOOKMARK_BOARD.length))) boardId = BOOKMARK_BOARD;
    const result = bookmarkGraph(graph, books, boardId, now, opt);
    sizeNodes(result.nodes);
    return { ...result, ...meta, boardId, kind: 'bookmarks' };
  }
  const board = graph.boards.find(item => item.id === boardId);
  const result = board ? {
    nodes: board.nodes.map(node => ({ ...node, topics: topicSignals(node.host, node.title), usage: siteUsage(graph.sites[node.host], now),
      bookmarked: books.byHost.get(node.host)?.length || 0 })),
    links: board.links
  } : automaticGraph(graph, now, opt, books);
  sizeNodes(result.nodes);
  const grouping = board && opt.groupBy === 'folder' ? { ...opt, groupBy: 'community' } : opt;
  return { ...result, ...meta, groups: detectGroups(result.nodes, result.links, board?.labels || graph.labels, grouping), boardId: board?.id || '', kind: board ? 'board' : 'auto' };
}

function editGraph(graph, boardId, action, option = {}) {
  if (!option || typeof option !== 'object' || Array.isArray(option)) return null;
  if (typeof boardId === 'string' && boardId.startsWith(BOOKMARK_BOARD)) return null;
  const board = graph.boards.find(item => item.id === boardId);
  const title = cleanText(option.title);
  if (action === 'learning' && typeof option.enabled === 'boolean') { graph.learning = option.enabled; return boardId; }
  if (action === 'clear') {
    Object.assign(graph, { sites: {}, pairs: {}, hidden: [], manualLinks: [], labels: {} });
    return boardId;
  }
  if (action === 'new-board' && title && graph.boards.length < LIMITS.boards) {
    const item = { id: randomUUID(), name: title, nodes: [], links: [], labels: {} };
    // Optionally seeded from a list of sites (a bookmark folder or a learned group).
    for (const site of Array.isArray(option.sites) ? option.sites.slice(0, LIMITS.nodes) : []) {
      const address = webAddress(site?.url, true);
      if (address && !item.nodes.some(node => node.url === address.url)) item.nodes.push({ ...address, id: randomUUID(), title: cleanText(site.title) || address.host });
    }
    graph.boards.push(item);
    return item.id;
  }
  if (action === 'label-group' && COLORS.includes(option.color)) {
    const node = board ? board.nodes.find(node => node.id === option.id) : Object.hasOwn(graph.sites, option.id);
    if (!node) return null;
    const labels = board?.labels || graph.labels;
    labels[option.id] = { title, color: option.color, at: Date.now() };
    return boardId;
  }
  if (!board) {
    if (action === 'restore-hidden') { graph.hidden = []; return ''; }
    if (action === 'remove-link' && typeof option.id === 'string' && option.id.length < 520 && graph.hidden.length < LIMITS.links) {
      graph.manualLinks = graph.manualLinks.filter(link => link.id !== option.id);
      if (!graph.hidden.includes(option.id)) graph.hidden.push(option.id);
      return '';
    }
    if (action === 'add-link' && typeof option.id === 'string' && typeof option.target === 'string' && option.id !== option.target &&
        Object.hasOwn(graph.sites, option.id) && Object.hasOwn(graph.sites, option.target) && graph.manualLinks.length < LIMITS.links) {
      const id = pairId(option.id, option.target);
      if (graph.manualLinks.some(link => link.id === id)) return null;
      graph.hidden = graph.hidden.filter(hidden => hidden !== id);
      graph.manualLinks.push({ id, a: option.id, b: option.target, weight: 4, reason: 'Manual link' });
      return '';
    }
    return null;
  }
  const address = webAddress(option.url, true);
  const node = board.nodes.find(node => node.id === option.id);
  if (action === 'rename-board' && title) board.name = title;
  else if (action === 'delete-board') { graph.boards = graph.boards.filter(item => item !== board); return ''; }
  else if (action === 'add-node' && address && board.nodes.length < LIMITS.nodes && !board.nodes.some(node => node.url === address.url)) {
    board.nodes.push({ ...address, id: randomUUID(), title: title || address.host });
  } else if (action === 'edit-node' && node && address && !board.nodes.some(item => item !== node && item.url === address.url)) {
    Object.assign(node, { host: address.host, url: address.url, title: title || address.host });
  } else if (action === 'position-node' && node && Number.isFinite(option.x) && Number.isFinite(option.y) && Math.abs(option.x) <= 5000 && Math.abs(option.y) <= 5000) {
    node.position = { x: Math.round(option.x), y: Math.round(option.y) };
  } else if (action === 'reset-position' && node?.position) {
    delete node.position;
  } else if (action === 'remove-node' && node) {
    board.nodes = board.nodes.filter(item => item !== node);
    board.links = board.links.filter(link => link.a !== node.id && link.b !== node.id);
    delete board.labels[node.id];
  } else if (action === 'add-link' && node && option.target !== node.id && board.nodes.some(item => item.id === option.target) && board.links.length < LIMITS.links) {
    const id = pairId(node.id, option.target);
    if (board.links.some(link => link.id === id)) return null;
    board.links.push({ id, a: node.id, b: option.target, weight: 2, reason: 'Manual link' });
  } else if (action === 'remove-link' && board.links.some(link => link.id === option.id)) board.links = board.links.filter(link => link.id !== option.id);
  else return null;
  return board.id;
}

module.exports = { newGraph, newContext, recordVisit, graphView, editGraph, webAddress, siteFamily, communities, viewOptions, BOOKMARK_BOARD };
