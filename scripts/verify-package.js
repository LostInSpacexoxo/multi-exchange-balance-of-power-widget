import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

const root = resolve('.scratch');
mkdirSync(root, { recursive: true });
const directory = mkdtempSync(join(root, 'verify-'));
const env = { ...process.env, TMPDIR: directory, NODE_PATH: '' };

function run(args, cwd = directory) {
  return execFileSync(process.execPath, args, { cwd, env, encoding: 'utf8' });
}

function npm(args, cwd) {
  return run([process.env.npm_execpath, ...args], cwd);
}

try {
  const [pack] = JSON.parse(
    npm(['pack', '--ignore-scripts', '--json', '--pack-destination', directory], process.cwd()),
  );
  assert.equal(pack.version, '0.1.0');
  const files = pack.files.map((entry) => entry.path);
  for (const path of files) {
    assert.match(
      path,
      /^(LICENSE|README\.md|package\.json|dist\/[a-z]+\.(js|d\.ts)|public\/[a-z]+\.(js|html|css))$/,
    );
  }
  for (const required of [
    'LICENSE',
    'README.md',
    'dist/index.js',
    'dist/index.d.ts',
    'dist/cli.js',
    'public/index.html',
    'public/widget.css',
    'public/widget.js',
    'public/embed.js',
  ]) {
    assert.ok(files.includes(required), 'Missing ' + required);
  }
  // Inspect the tar bytes before installation. Package files are all text.
  const archive = join(directory, pack.filename);
  const contents = gunzipSync(readFileSync(archive)).toString();
  const checks = {
    'private path':
      /(?:\/(?:home|Users|root|workspace|private\/var|tmp)\/|[a-z]:[\\/]+Users[\\/])/i,
    'key material':
      /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_|github_pat_|npm_|AKIA)[a-zA-Z0-9_]{16,}/,
    'credential assignment':
      /(?:api[_-]?(?:secret|key)|access[_-]?token|password|_authToken|private[_-]?key)["']?\s*[:=]\s*["']?[^\s"']{6,}/i,
    'embedded credentials': /https?:\/\/[^\s/]+:[^\s/]+@/i,
  };
  for (const [label, pattern] of Object.entries(checks)) {
    if (pattern.test(contents)) throw new Error('Potential ' + label + ' in package');
  }
  console.log('PASS', pack.filename, files.length, 'files, content scan');

  writeFileSync(join(directory, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  npm(['install', '--omit=dev', '--ignore-scripts', '--no-fund', '--no-audit', archive]);
  npm(['ls', '--omit=dev', '--all']);
  const cli = JSON.parse(run(['node_modules/.bin/bop', '--demo', '--json']));
  const esm = JSON.parse(
    run([
      '--input-type=module',
      '-e',
      `import { compare } from '${pack.name}'; console.log(JSON.stringify(await compare({demo:true})))`,
    ]),
  );
  assert.equal(cli.rows.length, 10);
  assert.ok(cli.rows.every((r) => Number.isFinite(r.value)));
  assert.deepEqual(cli, esm);
  console.log('PASS isolated install, dependency tree, CLI and ESM');
} finally {
  rmSync(directory, { recursive: true, force: true });
}
