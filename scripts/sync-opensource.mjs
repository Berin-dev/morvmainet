/**
 * Sync open-source SDK + CLI into ./morv/ for GitHub publishing.
 *
 * Usage: node scripts/sync-opensource.mjs
 *
 * The morv/ folder is the ONLY directory pushed to public GitHub.
 * Production backend, dashboard, and secrets stay in the private monorepo root.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const OSS = path.join(ROOT, 'morv');

const EXCLUDE_DIRS = new Set(['node_modules', 'dist', '.git']);
const EXCLUDE_FILES = new Set(['guard.test.ts']);

function copyDir(src, dest, transform) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (EXCLUDE_DIRS.has(entry.name)) continue;
    if (EXCLUDE_FILES.has(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d, transform);
    } else {
      let content = fs.readFileSync(s, 'utf8');
      if (transform) content = transform(content, entry.name);
      fs.writeFileSync(d, content);
    }
  }
}

function copyFile(src, dest, transform) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let content = fs.readFileSync(src, 'utf8');
  if (transform) content = transform(content);
  fs.writeFileSync(dest, content);
}

// SDK
const sdkSrc = path.join(ROOT, 'packages', 'morv');
const sdkDest = path.join(OSS, 'packages', 'sdk');
copyDir(path.join(sdkSrc, 'src'), path.join(sdkDest, 'src'));
copyFile(path.join(sdkSrc, 'tsconfig.json'), path.join(sdkDest, 'tsconfig.json'));
copyFile(path.join(sdkSrc, 'jest.config.js'), path.join(sdkDest, 'jest.config.js'));

const sdkPkg = JSON.parse(fs.readFileSync(path.join(sdkSrc, 'package.json'), 'utf8'));
sdkPkg.name = '@morv-labs/morv';
sdkPkg.description = 'Infrastructure for autonomous AI agents on Base — MCP, x402, AgentGuard';
sdkPkg.publishConfig = { access: 'public' };
sdkPkg.repository = { type: 'git', url: 'https://github.com/Morv-Labs/morv.git' };
fs.writeFileSync(path.join(sdkDest, 'package.json'), JSON.stringify(sdkPkg, null, 2) + '\n');

// CLI (OSS — full copy, billing/register optional via hosted API)
const cliSrc = path.join(ROOT, 'packages', 'cli', 'src');
const cliDest = path.join(OSS, 'packages', 'cli', 'src');
copyDir(cliSrc, cliDest);

copyFile(
  path.join(ROOT, 'packages', 'cli', 'tsconfig.json'),
  path.join(OSS, 'packages', 'cli', 'tsconfig.json')
);

const cliPkg = {
  name: '@morv/cli',
  version: '0.1.0',
  description: 'Morv CLI — AI agent SDK command line tool',
  bin: { morv: './dist/index.js' },
  main: 'dist/index.js',
  scripts: { build: 'tsc', start: 'node dist/index.js' },
  dependencies: {
    chalk: '^4.1.2',
    commander: '^12.1.0',
    inquirer: '^8.2.6',
    '@morv-labs/morv': '0.1.0',
    ora: '^5.4.1',
  },
  devDependencies: {
    '@types/inquirer': '^8.2.10',
    typescript: '^5.4.5',
  },
  license: 'MIT',
};
fs.writeFileSync(path.join(OSS, 'packages', 'cli', 'package.json'), JSON.stringify(cliPkg, null, 2) + '\n');

// Root OSS package.json
const ossRootPkg = {
  name: 'morv',
  version: '0.1.0',
  private: true,
  description: 'Morv — AI agent infrastructure on Base (AgentGuard + MCP + x402)',
  workspaces: ['packages/*'],
  scripts: {
    build: 'npm run build -w packages/sdk && npm run build -w packages/cli',
    test: 'npm run test -w packages/sdk',
  },
  license: 'MIT',
  engines: { node: '>=18.0.0' },
};
fs.writeFileSync(path.join(OSS, 'package.json'), JSON.stringify(ossRootPkg, null, 2) + '\n');

copyFile(path.join(ROOT, 'tsconfig.base.json'), path.join(OSS, 'tsconfig.base.json'));

// Examples
copyDir(path.join(ROOT, 'examples'), path.join(OSS, 'examples'), (content) =>
  content.replace(/\.\.\/packages\/morv\/src/g, 'morv')
);

// Docs (OSS-safe only)
fs.mkdirSync(path.join(OSS, 'docs'), { recursive: true });
copyFile(
  path.join(ROOT, 'docs', 'OSS-ARCHITECTURE.md'),
  path.join(OSS, 'docs', 'ARCHITECTURE.md')
);
copyFile(
  path.join(ROOT, 'docs', 'OSS-DEPLOY.md'),
  path.join(OSS, 'docs', 'DEPLOY.md')
);
copyFile(
  path.join(ROOT, 'docs', 'OSS-README.md'),
  path.join(OSS, 'README.md')
);
copyFile(
  path.join(ROOT, 'docs', 'OSS-QUICKSTART.md'),
  path.join(OSS, 'QUICKSTART.md')
);
copyFile(
  path.join(ROOT, 'docs', 'OSS-AGENTS.md'),
  path.join(OSS, 'AGENTS.md')
);
copyFile(
  path.join(ROOT, 'docs', 'OSS-CHANGELOG.md'),
  path.join(OSS, 'CHANGELOG.md')
);
copyFile(
  path.join(ROOT, 'docs', 'OSS-SECURITY.md'),
  path.join(OSS, 'SECURITY.md')
);
copyFile(
  path.join(ROOT, 'docs', 'OSS-ENV.example'),
  path.join(OSS, '.env.example')
);
copyFile(
  path.join(ROOT, 'docs', 'OSS-index.html'),
  path.join(OSS, 'index.html')
);
copyFile(
  path.join(ROOT, 'docs', 'OSS-CNAME'),
  path.join(OSS, 'CNAME')
);

// CI
fs.mkdirSync(path.join(OSS, '.github', 'workflows'), { recursive: true });
copyFile(
  path.join(ROOT, 'docs', 'oss-ci.yml'),
  path.join(OSS, '.github', 'workflows', 'ci.yml')
);

// Brand assets
fs.copyFileSync(path.join(ROOT, 'public', 'logo.jpg'), path.join(OSS, 'logo.jpg'));
if (fs.existsSync(path.join(ROOT, 'public', 'og.png'))) {
  fs.copyFileSync(path.join(ROOT, 'public', 'og.png'), path.join(OSS, 'og.png'));
}
if (fs.existsSync(path.join(ROOT, 'public', 'morv-hero.gif'))) {
  fs.copyFileSync(path.join(ROOT, 'public', 'morv-hero.gif'), path.join(OSS, 'morv-hero.gif'));
}
if (fs.existsSync(path.join(ROOT, 'public', 'morv-hero.png'))) {
  fs.copyFileSync(path.join(ROOT, 'public', 'morv-hero.png'), path.join(OSS, 'morv-hero.png'));
}

console.log('✓ Open-source morv/ folder synced from production packages');
console.log('  Push ONLY the morv/ folder to GitHub:');
console.log('    cd morv && git init && git add . && git commit -m "feat: morv sdk"');
