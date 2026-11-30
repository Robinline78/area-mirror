// POC-1, POC-2, POC-3 : lance les tests Jest de l'app (contre le faux serveur HTTP)
// et écrit un rapport par POC dans results/, au même format que poc/persistence.
// Usage : node scripts/poc-tests.mjs [1|2|3 ...]

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'app');
const RESULTS = path.join(ROOT, 'results');

const POCS = {
  1: { file: 'poc1-fonctionnel', title: 'POC-1 : adresse du serveur, catalogue et workflows' },
  2: { file: 'poc2-accessibilite', title: 'POC-2 : accessibilité et deux langues' },
  3: { file: 'poc3-securite', title: 'POC-3 : stockage du token et HTTPS' },
};
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(POCS);

function version(pkg) {
  try {
    return JSON.parse(fs.readFileSync(path.join(APP, 'node_modules', pkg, 'package.json'), 'utf8')).version;
  } catch {
    return '?';
  }
}

function run(cmd, args, env = process.env) {
  try {
    return execFileSync(cmd, args, { cwd: APP, encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    return e.stdout ?? '';
  }
}

fs.mkdirSync(RESULTS, { recursive: true });
const json = path.join(RESULTS, '.jest.json');
const audit = path.join(RESULTS, '.poc2-audit.txt');
fs.rmSync(audit, { force: true });

const tsc = run('npx', ['tsc', '--noEmit']).trim();
const started = Date.now();
run('npx', ['jest', '--json', `--outputFile=${json}`, '--silent', ...wanted.map((n) => `__tests__/poc${n}-`)], {
  ...process.env,
  POC_AUDIT_FILE: audit,
});
const elapsed = ((Date.now() - started) / 1000).toFixed(1);
const res = JSON.parse(fs.readFileSync(json, 'utf8'));
fs.rmSync(json);

let failures = 0;
for (const n of wanted) {
  const poc = POCS[n];
  const lines = [];
  let failed = 0;
  const log = (line = '') => {
    console.log(line);
    lines.push(line);
  };
  const check = (label, ok, detail = '') => {
    if (!ok) failed += 1;
    log(`[${ok ? 'OK' : 'ÉCHEC'}] ${label}${detail ? ` : ${detail}` : ''}`);
  };

  log(`# ${poc.title}`);
  log(`Date (UTC)     : ${new Date().toISOString().replace('T', ' ').slice(0, 19)}`);
  log(`Machine        : ${os.type()} ${os.release()} ${os.arch()}, ${os.cpus().length} CPU, ${Math.round(os.totalmem() / 2 ** 30)} Go RAM`);
  log(`Versions       : Node ${process.version}, Expo SDK ${version('expo')}, React Native ${version('react-native')}, Jest ${version('jest')}`);
  log(`Durée          : ${elapsed} s pour les ${wanted.length} POC demandés`);
  log();

  if (n === '1') check('Le code compile sans erreur TypeScript (tsc --noEmit)', tsc === '', tsc.split('\n')[0]);
  const suite = res.testResults.find((s) => path.basename(s.name).startsWith(`poc${n}-`));
  if (!suite) check('Suite de tests trouvée', false, `__tests__/poc${n}-*.test.tsx`);
  else if (suite.assertionResults.length === 0) check('La suite démarre', false, (suite.failureMessage ?? '').split('\n')[0]);
  for (const t of suite?.assertionResults ?? []) {
    const detail = t.status === 'passed' ? '' : (t.failureMessages[0] ?? '').split('\n').slice(0, 3).join(' ').replace(/\x1b\[[0-9;]*m/g, '');
    check(t.title, t.status === 'passed', detail);
  }
  if (n === '2' && fs.existsSync(audit)) {
    log();
    log('Éléments que TalkBack peut focaliser, par écran :');
    fs.readFileSync(audit, 'utf8').trim().split('\n').forEach((l) => log(`   ${l}`));
  }
  if (n === '3') {
    log();
    log('Note : sous Node, SecureStore est une doublure en mémoire. Ces tests prouvent OÙ l’app');
    log('écrit le token, pas que le Keystore Android le chiffre.');
  }

  log();
  log(`Bilan : ${failed === 0 ? 'tous les contrôles passent' : `${failed} contrôle(s) en échec`}`);
  fs.writeFileSync(path.join(RESULTS, `${poc.file}.txt`), lines.join('\n') + '\n');
  console.log(`(rapport écrit dans results/${poc.file}.txt)\n`);
  failures += failed;
}
fs.rmSync(audit, { force: true });
process.exit(failures ? 1 : 0);
