#!/usr/bin/env node
/**
 * Sets or bumps the version a track publishes.
 *
 *   yarn fork:revision                       # Yoopta: bump the fork revision by one
 *   yarn fork:revision 1                     # Yoopta: set it (after an upstream version bump)
 *   yarn fork:revision --track zdoc 0.2.0    # semver track: set every package's version
 *
 * Every rebuild needs a fresh version: consumers pin tarball URLs in their
 * lockfile along with an integrity hash, so changing the bytes behind an
 * existing URL breaks their install with EINTEGRITY.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ROOT, listPackages, loadTrack, trackFromArgs } from './fork-utils.mjs';

const args = process.argv.slice(2);
const track = loadTrack(trackFromArgs(args));
const trackIndex = args.indexOf('--track');
const [input] = trackIndex === -1 ? args : args.filter((_, i) => i !== trackIndex && i !== trackIndex + 1);

if (track.versioning === 'semver') {
  // Plain semver, optionally with a prerelease tag (0.2.0, 1.0.0-rc.1).
  if (!input || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(input)) {
    console.error(`Track "${track.name}" uses semver: pass the next version, e.g. --track ${track.name} 0.2.0`);
    process.exit(1);
  }

  const packages = listPackages(track);
  if (packages.length === 0) {
    console.error(`No ${track.scope}* packages found for track "${track.name}".`);
    process.exit(1);
  }

  // The packages of a track always move together, like the Yoopta set.
  for (const { file, pkg } of packages) {
    const path = join(ROOT, file);
    const raw = readFileSync(path, 'utf8');
    writeFileSync(path, raw.replace(`"version": "${pkg.version}"`, `"version": "${input}"`));
    console.log(`${pkg.name}: ${pkg.version} -> ${input}`);
  }

  console.log(`\nRun \`yarn fork:pack --track ${track.name}\` to rebuild the tarballs.`);
  process.exit(0);
}

const { config } = track;

let next;
if (input === undefined) {
  next = config.revision + 1;
} else {
  next = Number(input);
  if (!Number.isInteger(next) || next < 1) {
    console.error(`Revision must be an integer >= 1, got "${input}"`);
    process.exit(1);
  }
}

const file = join(ROOT, 'fork.config.json');
const raw = readFileSync(file, 'utf8');
const parsed = JSON.parse(raw);
parsed.revision = next;
writeFileSync(file, `${JSON.stringify(parsed, null, 2)}\n`);

const upstreamVersion = listPackages(track).find((p) => p.name === track.canonicalPackage)?.version ?? '?';

console.log(`Revision ${config.revision} -> ${next}`);
console.log(`Packages will be published as ${upstreamVersion}-${config.tag}.${next}`);
console.log('\nRun `yarn fork:pack` to rebuild the tarballs.');
