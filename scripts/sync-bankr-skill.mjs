#!/usr/bin/env node
/**
 * Copy morv/skills/bankr/ → BankrBot/skills fork at morv/
 * Usage: node scripts/sync-bankr-skill.mjs [path-to-skills-fork]
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'morv', 'skills', 'bankr');
const dest = path.resolve(process.argv[2] ?? path.join(root, '..', 'skills'), 'morv');

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const s = path.join(from, entry.name);
    const d = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

if (!fs.existsSync(src)) {
  console.error('Source not found:', src);
  process.exit(1);
}

copyDir(src, dest);
console.log('Synced', src, '→', dest);
