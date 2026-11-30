#!/usr/bin/env node
/**
 * Lesson Studio · Static Site Assembler (assemble.mjs)
 *
 * Merges one or more static source roots declared in `sites.config.json` into a
 * single deployable directory:
 *   --dev [dir]   symlink working trees into `dir` (default `.site/`)
 *   --out <dir>   copy committed git files (or local trees with `--working-tree`) into `<dir>`
 *
 * Example `sites.config.json`:
 * {
 *   "defaultOutDir": ".site",
 *   "roots": [
 *     { "name": "site", "dir": ".", "subdir": "site", "mount": "" },
 *     { "name": "player", "dir": "./packages/player", "subdir": ".", "mount": "player" },
 *     { "name": "slide-kit", "dir": "./packages/slide-kit", "subdir": ".", "mount": "kit" },
 *     { "name": "themes", "dir": "./packages/themes", "subdir": ".", "mount": "themes" }
 *   ],
 *   "excludes": [".DS_Store", "node_modules"]
 * }
 *
 * Usage:
 *   node packages/scripts/assemble.mjs --dev [dir] [--config sites.config.json]
 *   node packages/scripts/assemble.mjs --out <dir> [--config sites.config.json] [--working-tree]
 */

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

export function loadSitesConfig(configPath) {
  const resolved = configPath
    ? resolve(configPath)
    : resolve(process.cwd(), 'sites.config.json');

  if (!existsSync(resolved)) {
    // Sensible default for a single-repo site layout
    return {
      baseDir: process.cwd(),
      defaultOutDir: '.site',
      excludes: new Set(['.DS_Store', 'node_modules', '.git']),
      roots: [
        { name: 'site', dir: process.cwd(), subdir: 'site', mount: '' },
      ],
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(readFileSync(resolved, 'utf8'));
  } catch (err) {
    throw new Error(`Invalid JSON in sites config (${resolved}): ${err.message}`);
  }

  const baseDir = dirname(resolved);
  const excludes = new Set([...(parsed.excludes || []), '.DS_Store', '.git']);
  const roots = (parsed.roots || []).map((r) => {
    const dir = isAbsolute(r.dir) ? r.dir : resolve(baseDir, r.dir || '.');
    const subdir = String(r.subdir || '.').replace(/^\/+|\/+$/g, '') || '.';
    const mount = String(r.mount || '').replace(/^\/+|\/+$/g, '');
    return {
      name: String(r.name || 'root'),
      dir,
      subdir,
      mount,
      site: subdir === '.' ? dir : join(dir, subdir),
      excludes: new Set([...excludes, ...(r.excludes || [])]),
    };
  });

  return {
    baseDir,
    defaultOutDir: parsed.defaultOutDir || '.site',
    excludes,
    roots,
  };
}

function isVirtualParent(root, rel) {
  return Boolean(root.mount && (rel === '' || root.mount.startsWith(`${rel}/`)));
}

function resolveInRoot(root, rel) {
  if (!root.mount) return rel ? join(root.site, rel) : root.site;
  if (rel === root.mount) return root.site;
  if (rel.startsWith(`${root.mount}/`)) return join(root.site, rel.slice(root.mount.length + 1));
  return null;
}

function entriesOf(root, rel) {
  if (isVirtualParent(root, rel)) {
    const rest = rel ? root.mount.slice(rel.length + 1) : root.mount;
    return [rest.split('/')[0]];
  }
  const p = resolveInRoot(root, rel);
  if (!p || !existsSync(p)) return [];
  return readdirSync(p).filter((name) => !root.excludes.has(name));
}

function isDirIn(root, rel) {
  if (isVirtualParent(root, rel)) return true;
  const p = resolveInRoot(root, rel);
  return Boolean(p && existsSync(p) && statSync(p).isDirectory());
}

function mergeTrees(rel, sources, targetDir, place) {
  const names = new Map();
  for (const src of sources) {
    for (const name of entriesOf(src, rel)) {
      if (!names.has(name)) names.set(name, []);
      names.get(name).push(src);
    }
  }

  for (const [name, owners] of names) {
    const nextRel = rel ? `${rel}/${name}` : name;
    if (owners.length === 1 && !isVirtualParent(owners[0], nextRel)) {
      place(owners[0], nextRel, resolveInRoot(owners[0], nextRel));
      continue;
    }
    const dirs = owners.filter((o) => isDirIn(o, nextRel));
    if (dirs.length !== owners.length) {
      throw new Error(
        `${nextRel}: claimed by ${owners.map((o) => o.name).join(' and ')} — a file may live in one source root only.`
      );
    }
    mkdirSync(join(targetDir, nextRel), { recursive: true });
    mergeTrees(nextRel, owners, targetDir, place);
  }
}

function hasGitHead(dir) {
  try {
    execFileSync('git', ['-C', dir, 'rev-parse', '--verify', 'HEAD'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

export function assembleSite({
  mode = 'dev',
  targetDir = null,
  configPath = null,
  workingTree = false,
} = {}) {
  const cfg = loadSitesConfig(configPath);
  const target = resolve(targetDir || join(cfg.baseDir, cfg.defaultOutDir));
  const activeRoots = cfg.roots.filter((r) => existsSync(r.site));
  if (activeRoots.length === 0) {
    throw new Error(`No existing source roots found in sites config (checked ${cfg.roots.map((r) => r.site).join(', ')}).`);
  }

  if (mode === 'dev') {
    if (existsSync(target) && !lstatSync(target).isDirectory()) {
      throw new Error(`${target} exists and is not a directory.`);
    }
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    let links = 0;
    mergeTrees('', activeRoots, target, (_owner, rel, srcPath) => {
      const dst = join(target, rel);
      symlinkSync(relative(dirname(dst), srcPath), dst);
      links++;
    });
    return { mode: 'dev', target, links, roots: activeRoots.map((r) => r.name) };
  }

  // mode === 'out'
  const tmp = mkdtempSync(join(tmpdir(), 'ls-assemble-'));
  try {
    const resolvedRoots = activeRoots.map((r) => {
      if (workingTree || !hasGitHead(r.dir)) {
        return { ...r, sha: 'working-tree' };
      }
      const archiveSubdir = r.subdir === '.' ? '.' : r.subdir;
      const dirty = execFileSync('git', ['-C', r.dir, 'status', '--porcelain', '--', archiveSubdir], { encoding: 'utf8' }).trim();
      if (dirty) {
        console.warn(`WARN [${r.name}]: uncommitted changes under ${archiveSubdir} are not included in git archive export.`);
      }
      const sha = execFileSync('git', ['-C', r.dir, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
      const outDir = join(tmp, r.name);
      mkdirSync(outDir, { recursive: true });
      const tarBuf = execFileSync('git', ['-C', r.dir, 'archive', 'HEAD', archiveSubdir], { maxBuffer: 256 * 1024 * 1024 });
      execFileSync('tar', ['-x', '-C', outDir], { input: tarBuf });
      return {
        ...r,
        site: archiveSubdir === '.' ? outDir : join(outDir, archiveSubdir),
        sha,
      };
    });

    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    let copied = 0;
    mergeTrees('', resolvedRoots, target, (_owner, rel, srcPath) => {
      cpSync(srcPath, join(target, rel), { recursive: true });
      copied++;
    });
    return {
      mode: 'out',
      target,
      copied,
      roots: resolvedRoots.map((r) => `${r.name}@${r.sha}`),
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function parseArgs(argv) {
  const opts = { mode: 'dev', targetDir: null, configPath: null, workingTree: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dev') {
      opts.mode = 'dev';
      if (argv[i + 1] && !argv[i + 1].startsWith('--')) opts.targetDir = argv[++i];
    } else if (arg === '--out') {
      opts.mode = 'out';
      if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error('--out requires a target directory.');
      opts.targetDir = argv[++i];
    } else if (arg === '--config' && argv[i + 1]) {
      opts.configPath = argv[++i];
    } else if (arg === '--working-tree') {
      opts.workingTree = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log('Usage: node packages/scripts/assemble.mjs (--dev [dir] | --out <dir>) [--config sites.config.json] [--working-tree]');
      process.exit(0);
    }
    const result = assembleSite(opts);
    if (result.mode === 'dev') {
      console.log(`${relative(process.cwd(), result.target) || '.'}: ${result.links} symlinks from ${result.roots.join(', ')}`);
    } else {
      console.log(`${result.target}: assembled ${result.copied} entries from ${result.roots.join(', ')}`);
    }
  } catch (err) {
    console.error(`ERROR [assemble]: ${err.message}`);
    process.exit(1);
  }
}
