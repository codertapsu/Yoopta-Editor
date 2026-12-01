import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The package whose version defines the release tag for the whole set. */
export const CANONICAL_PACKAGE = '@yoopta/editor';

/**
 * Release tracks.
 *
 * `yoopta` is the fork of upstream Yoopta, configured by the top-level keys of
 * fork.config.json exactly as before: `<upstream>-<tag>.<revision>` versions and
 * `v…` tags. Every other track is a first-party package line declared under
 * `tracks.<name>`, with plain semver versions, its own scope, output directory
 * and tag prefix — so its releases can never collide with a Yoopta release, and
 * packing one track never deletes the other's manifest.
 */
export const DEFAULT_TRACK = 'yoopta';

export function readJSON(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function loadForkConfig() {
  const config = readJSON(join(ROOT, 'fork.config.json'));

  for (const key of ['tag', 'revision', 'repository', 'outDir', 'urlStrategy']) {
    if (config[key] === undefined) {
      throw new Error(`fork.config.json is missing "${key}"`);
    }
  }

  if (!/^[a-z0-9][a-z0-9-]*$/.test(config.tag)) {
    throw new Error(`fork.config.json "tag" must be a lowercase npm-safe identifier, got "${config.tag}"`);
  }

  if (!Number.isInteger(config.revision) || config.revision < 1) {
    throw new Error(`fork.config.json "revision" must be an integer >= 1, got ${config.revision}`);
  }

  if (!['release', 'raw'].includes(config.urlStrategy)) {
    throw new Error(`fork.config.json "urlStrategy" must be "release" or "raw", got "${config.urlStrategy}"`);
  }

  if (config.urlStrategy === 'raw' && !config.branch) {
    throw new Error('fork.config.json needs "branch" when urlStrategy is "raw"');
  }

  for (const [name, track] of Object.entries(config.tracks ?? {})) {
    if (name === DEFAULT_TRACK) {
      throw new Error(`fork.config.json tracks."${DEFAULT_TRACK}" is reserved for the top-level Yoopta config`);
    }

    for (const key of ['scope', 'canonicalPackage', 'branch', 'outDir', 'releaseTagPrefix', 'buildLayers']) {
      if (track[key] === undefined) {
        throw new Error(`fork.config.json tracks.${name} is missing "${key}"`);
      }
    }

    if (track.outDir === config.outDir) {
      throw new Error(
        `fork.config.json tracks.${name}.outDir must differ from "${config.outDir}": packing one track would delete the other's manifest`,
      );
    }

    if (track.releaseTagPrefix === (config.releaseTagPrefix ?? 'v')) {
      throw new Error(`fork.config.json tracks.${name}.releaseTagPrefix must differ from the Yoopta prefix, or tags collide`);
    }
  }

  return config;
}

/** The `--track <name>` argument, defaulting to the Yoopta fork. */
export function trackFromArgs(argv = process.argv.slice(2)) {
  const index = argv.indexOf('--track');
  if (index === -1) return DEFAULT_TRACK;

  const name = argv[index + 1];
  if (!name || name.startsWith('--')) {
    throw new Error('--track needs a name, e.g. --track zdoc');
  }

  return name;
}

/**
 * Resolves a release track into everything the pack/publish scripts need, so
 * they never read fork.config.json keys directly.
 */
export function loadTrack(name = DEFAULT_TRACK, config = loadForkConfig()) {
  if (name === DEFAULT_TRACK) {
    return {
      name,
      versioning: 'fork',
      title: 'Yoopta fork',
      scope: '@yoopta/',
      canonicalPackage: CANONICAL_PACKAGE,
      buildLayers: BUILD_LAYERS,
      outDir: config.outDir,
      repository: config.repository,
      urlStrategy: config.urlStrategy,
      branch: config.branch ?? 'master',
      releaseTagPrefix: config.releaseTagPrefix ?? 'v',
      config,
    };
  }

  const track = config.tracks?.[name];
  if (!track) {
    const known = [DEFAULT_TRACK, ...Object.keys(config.tracks ?? {})].join(', ');
    throw new Error(`Unknown release track "${name}" (known: ${known})`);
  }

  return {
    name,
    versioning: 'semver',
    title: track.title ?? name,
    scope: track.scope,
    canonicalPackage: track.canonicalPackage,
    buildLayers: track.buildLayers,
    outDir: track.outDir,
    repository: track.repository ?? config.repository,
    urlStrategy: track.urlStrategy ?? config.urlStrategy,
    branch: track.branch,
    releaseTagPrefix: track.releaseTagPrefix,
    config,
  };
}

/**
 * Every publishable workspace package, in dependency-safe build order.
 * Order matters: rollup resolves `@yoopta/editor` types from its built `dist`,
 * and turbo cannot infer the graph because intra-repo links are peerDependencies,
 * which are not workspace-graph edges.
 */
export const BUILD_LAYERS = [
  ['packages/core/editor'],
  ['packages/marks', 'packages/core/ui', 'packages/core/exports', 'packages/core/collaboration'],
  ['packages/plugins/*'],
  ['packages/themes/*'],
];

export function listPackages(track = loadTrack()) {
  const files = execFileSync(
    'find',
    ['packages', '-name', 'package.json', '-not', '-path', '*/node_modules/*', '-not', '-path', '*/dist/*'],
    { cwd: ROOT, encoding: 'utf8' },
  )
    .trim()
    .split('\n')
    .filter(Boolean);

  return files
    .map((file) => {
      const dir = dirname(file);
      const pkg = readJSON(join(ROOT, file));
      return { dir, file, pkg, name: pkg.name, version: pkg.version };
    })
    .filter(({ pkg }) => !pkg.private && pkg.name?.startsWith(track.scope))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** `@yoopta/themes-shadcn` -> `yoopta-themes-shadcn` (npm's tarball naming) */
export function tarballBaseName(packageName) {
  return packageName.replace(/^@/, '').replace(/\//g, '-');
}

export function forkVersion(baseVersion, config) {
  // Strip any previously applied fork suffix so re-runs stay idempotent
  const upstreamVersion = baseVersion.split(`-${config.tag}.`)[0];
  return `${upstreamVersion}-${config.tag}.${config.revision}`;
}

/** The version a package is published as on its track. */
export function packageVersion(pkg, track) {
  return track.versioning === 'fork' ? forkVersion(pkg.version, track.config) : pkg.version;
}

export function tarballFileName(packageName, version) {
  return `${tarballBaseName(packageName)}-${version}.tgz`;
}

/**
 * The git tag / GitHub release name for this build, derived from the canonical
 * package so every tarball in a release shares one identifier.
 */
export function releaseTag(track, packages = listPackages(track)) {
  const canonical = packages.find((p) => p.name === track.canonicalPackage);
  if (!canonical) {
    throw new Error(`Cannot derive a release tag: ${track.canonicalPackage} not found (track "${track.name}")`);
  }

  return `${track.releaseTagPrefix}${packageVersion(canonical.pkg, track)}`;
}

export function tarballUrl(packageName, version, track, tag) {
  const file = tarballFileName(packageName, version);

  if (track.urlStrategy === 'raw') {
    return `https://raw.githubusercontent.com/${track.repository}/${track.branch}/${track.outDir}/${file}`;
  }

  return `https://github.com/${track.repository}/releases/download/${tag}/${file}`;
}

/** The branch being built: CI's ref name, else the local branch (null when detached). */
export function currentBranch() {
  if (process.env.GITHUB_REF_NAME) return process.env.GITHUB_REF_NAME;

  try {
    const name = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
    return name === 'HEAD' ? null : name;
  } catch {
    return null;
  }
}

export function gitInfo() {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

  try {
    return {
      commit: git('rev-parse', 'HEAD'),
      shortCommit: git('rev-parse', '--short', 'HEAD'),
      dirty: git('status', '--porcelain').length > 0,
    };
  } catch {
    return { commit: null, shortCommit: null, dirty: false };
  }
}

export function run(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: ROOT,
    stdio: options.capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
    ...options,
  });
}

/** Runs a command, returning null instead of throwing when it fails. */
export function tryRun(command, args, options = {}) {
  try {
    return execFileSync(command, args, {
      cwd: ROOT,
      stdio: 'pipe',
      encoding: 'utf8',
      ...options,
    }).trim();
  } catch {
    return null;
  }
}
