#!/usr/bin/env node
/**
 * Offline, dependency-free Markdown link validator.
 * Checks tracked documentation paths and local heading anchors without
 * fetching external websites or contacting production services.
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve, relative, extname, sep } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const ignored = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.turbo', '.cache']);
const errors = [];
const markdown = [];
function walk(directory) {
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    if (ignored.has(item.name)) continue;
    const path = join(directory, item.name);
    if (item.isDirectory()) walk(path);
    else if (item.isFile() && item.name.toLowerCase().endsWith('.md')) markdown.push(path);
  }
}
function normalizeHeading(text) {
  return text.trim().toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}_\-\s]/gu, '').replace(/\s+/g, '-');
}
function collectAnchors(source) {
  const anchors = new Set();
  const duplicates = new Map();
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/);
    if (!match) continue;
    const base = normalizeHeading(match[1]);
    const count = duplicates.get(base) ?? 0;
    duplicates.set(base, count + 1);
    anchors.add(count ? `${base}-${count}` : base);
  }
  for (const match of source.matchAll(/<a\s+[^>]*id=["']([^"']+)["'][^>]*>/g)) anchors.add(match[1]);
  return anchors;
}
function check(file) {
  const source = readFileSync(file, 'utf8');
  let fenced = false;
  const withoutFences = source.split(/\r?\n/).map(line => {
    if (/^\s{0,3}(```|~~~)/.test(line)) { fenced = !fenced; return ''; }
    return fenced ? '' : line.replace(/`[^`\n]*`/g, '');
  }).join('\n');
  const targets = [...withoutFences.matchAll(/!?\[[^\]\n]*\]\((<[^>]+>|[^\s)]+)(?:\s+["'][^"']+["'])?\)/g)].map(m => m[1].replace(/^<|>$/g, ''));
  const refs = new Map([...withoutFences.matchAll(/^\s{0,3}\[([^\]]+)\]:\s*(\S+)/gm)].map(m => [m[1].toLowerCase(), m[2].replace(/^<|>$/g, '')]));
  for (const match of withoutFences.matchAll(/!?\[([^\]\n]+)\]\[([^\]\n]*)\]/g)) {
    const key = (match[2] || match[1]).toLowerCase();
    if (!refs.has(key)) errors.push(`${relative(root, file)}: missing reference definition [${key}]`);
  }
  targets.push(...refs.values());
  for (const target of targets) {
    if (!target || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(target)) continue;
    const decoded = (() => { try { return decodeURIComponent(target); } catch { errors.push(`${relative(root, file)}: malformed URL encoding ${target}`); return null; } })();
    if (decoded === null) continue;
    const [pathPart, fragment] = decoded.split('#', 2);
    const [cleanPath] = pathPart.split('?', 1);
    const destination = cleanPath ? resolve(dirname(file), cleanPath) : file;
    if (destination !== root && !destination.startsWith(root + sep)) { errors.push(`${relative(root, file)}: link escapes repository: ${target}`); continue; }
    if (!existsSync(destination)) { errors.push(`${relative(root, file)}: missing file ${target}`); continue; }
    if (fragment && statSync(destination).isFile() && extname(destination).toLowerCase() === '.md') {
      const headings = collectAnchors(readFileSync(destination, 'utf8'));
      if (!headings.has(fragment)) errors.push(`${relative(root, file)}: missing Markdown anchor ${target}`);
    }
  }
}
walk(root);
for (const file of markdown) check(file);
if (errors.length) {
  console.error(`Documentation validation failed (${errors.length} issues):\n${errors.join('\n')}`);
  process.exitCode = 1;
} else console.log(`Validated local links and anchors in ${markdown.length} Markdown files.`);
