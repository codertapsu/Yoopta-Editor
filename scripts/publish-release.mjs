#!/usr/bin/env node
/**
 * Publishes the tarballs in `dist-packages/` as a GitHub release.
 *
 *   node scripts/publish-release.mjs [--track <name>] [--draft] [--notes-only]
 *
 * The release tag is the single source of truth for a build: every tarball's
 * internal `@yoopta/*` URLs point at `releases/download/<tag>/…`, so the assets
 * must be attached to exactly that tag or the cross-references 404.
 *
 * Refuses to overwrite an existing release — republishing a tag would serve
 * different bytes from URLs consumers have already pinned in their lockfile.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ROOT, loadTrack, run, trackFromArgs, tryRun } from './fork-utils.mjs';

const args = process.argv.slice(2);
const draft = args.includes('--draft');
const notesOnly = args.includes('--notes-only');

const track = loadTrack(trackFromArgs(args));
const { config } = track;
const isFork = track.versioning === 'fork';
const packCommand = isFork ? 'yarn fork:pack' : `yarn fork:pack --track ${track.name}`;
const outDir = join(ROOT, track.outDir);
const manifestPath = join(outDir, 'manifest.json');

if (!existsSync(manifestPath)) {
  console.error(`No ${track.outDir}/manifest.json — run \`${packCommand}\` first.`);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const { releaseTag: tag, packages } = manifest;

// Manifests written before tracks existed carry no `track`; they are Yoopta's.
if ((manifest.track ?? 'yoopta') !== track.name) {
  console.error(`${track.outDir}/manifest.json was packed for track "${manifest.track}", not "${track.name}".`);
  process.exit(1);
}

if (isFork && manifest.revision !== config.revision) {
  console.error(`${track.outDir}/ was built for revision ${manifest.revision}, but fork.config.json says ${config.revision}.`);
  console.error('Run `yarn fork:pack` again.\n');
  process.exit(1);
}

// Every asset must exist, or the release would be missing cross-referenced tarballs
const assets = packages.map(({ tarball }) => join(outDir, tarball));
const missing = assets.filter((path) => !existsSync(path));

if (missing.length > 0) {
  console.error(`${missing.length} tarball(s) missing from ${track.outDir}/ — run \`${packCommand}\`:`);
  for (const path of missing.slice(0, 5)) console.error(`  ${path}`);
  process.exit(1);
}

if (!tryRun('gh', ['--version'])) {
  console.error('The GitHub CLI (`gh`) is required. See https://cli.github.com');
  process.exit(1);
}

const existing = tryRun('gh', ['release', 'view', tag, '--repo', track.repository, '--json', 'tagName']);
if (existing && !notesOnly) {
  console.error(`Release ${tag} already exists on ${track.repository}.`);
  console.error('Republishing would break installs that pinned its integrity hash.');
  console.error(
    isFork
      ? 'Run `yarn fork:revision`, `yarn fork:pack`, then publish again.\n'
      : `Run \`yarn fork:revision --track ${track.name} <next version>\`, \`${packCommand}\`, then publish again.\n`,
  );
  process.exit(1);
}

// --- Release notes -----------------------------------------------------------

const tagPattern = isFork ? `${track.releaseTagPrefix}*-${config.tag}.*` : `${track.releaseTagPrefix}*`;
const previousTag = tryRun('git', ['describe', '--tags', '--abbrev=0', '--match', tagPattern, 'HEAD^']);

const changelog = previousTag
  ? tryRun('git', ['log', '--no-merges', '--pretty=format:- %s', `${previousTag}..HEAD`])
  : tryRun('git', ['log', '--no-merges', '--pretty=format:- %s', '-15']);

const highlights = isFork
  ? ['@yoopta/editor', '@yoopta/mention', '@yoopta/emoji', '@yoopta/paragraph', '@yoopta/themes-shadcn']
  : packages.map(({ name }) => name);
const installBlock = packages
  .filter(({ name }) => highlights.includes(name))
  .map(({ name, url }) => `  "${name}": "${url}"`)
  .join(',\n');

const changesSection = `## Changes${previousTag ? ` since ${previousTag}` : ''}

${changelog || '- (no commits recorded)'}`;

const trackNotes = `${track.title} \`${tag}\`, built from \`${track.branch}\`.

## Install

\`\`\`json
${installBlock}
\`\`\`

Install every peer dependency listed in the package's \`package.json\` at the exact
version given: they are deliberately not bundled, so the app keeps a single copy of
ProseMirror and Yjs. Never republish this tag — bump the version instead.

${changesSection}

---

Built from \`${(manifest.commit ?? '').slice(0, 7)}\`. See
[FORK.md](https://github.com/${track.repository}/blob/${track.branch}/FORK.md) for the release workflow.
`;

const forkNotes = `Fork build of upstream **v${packages[0].upstreamVersion}**, revision \`${config.tag}.${config.revision}\`.

## Install

All ${packages.length} packages are attached to this release. Copy what you need into
your app's \`package.json\` — the complete block is in
[\`${track.outDir}/dependencies.json\`](https://github.com/${track.repository}/blob/${track.branch}/${track.outDir}/dependencies.json).

\`\`\`json
${installBlock}
\`\`\`

You also need \`react\`, \`react-dom\`, \`slate\`, \`slate-dom\` and \`slate-react\` in your
own dependencies — they are peers, not bundled.

**Two rules that will bite otherwise:**

1. **Upgrade every \`@yoopta/*\` entry together.** The tarballs reference each other by
   URL; mixing revisions makes npm install two copies of \`@yoopta/editor\`, and two
   editor instances means broken React context and dead Slate DOM maps.
2. **Never republish a release tag.** npm caches by URL and lockfiles pin an integrity
   hash — a changed asset behind an existing URL fails installs with \`EINTEGRITY\`.

These URLs are immutable: release assets cannot be silently replaced the way a
\`raw.githubusercontent.com/<branch>/…\` path can.

${changesSection}

---

Built from \`${(manifest.commit ?? '').slice(0, 7)}\`. See
[FORK.md](https://github.com/${track.repository}/blob/${track.branch}/FORK.md)
for the release and upstream-sync workflow.
`;

const notes = isFork ? forkNotes : trackNotes;

const notesPath = join(outDir, 'RELEASE_NOTES.md');
writeFileSync(notesPath, notes);

if (notesOnly) {
  console.log(notes);
  console.log(`\n(notes written to ${track.outDir}/RELEASE_NOTES.md — nothing published)`);
  process.exit(0);
}

// --- Publish -----------------------------------------------------------------

console.log(`\nPublishing ${tag} to ${track.repository} with ${assets.length} assets…\n`);

run('gh', [
  'release',
  'create',
  tag,
  '--repo',
  track.repository,
  '--target',
  track.branch,
  '--title',
  `${tag} — ${track.title}`,
  '--notes-file',
  notesPath,
  ...(draft ? ['--draft'] : []),
  ...assets,
]);

console.log(`\n✔ https://github.com/${track.repository}/releases/tag/${tag}\n`);
