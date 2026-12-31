import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

let passed = 0;
let failed = 0;

async function runCheck(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL: ${name} -> ${err.message}`);
  }
}

async function runInlineNode(script, extraEnv = {}) {
  const cleanEnv = {
    ...process.env,
    MONGODB_URI: '',
    MONGO_URI: '',
    MONGODB_DB_NAME: '',
    DATABASE_URL: '',
    JWT_ACCESS_SECRET: '',
    JWT_REFRESH_SECRET: '',
    AI_SERVICE_API_KEY: '',
    RUN_MONGO_INTEGRATION_TESTS: 'false',
    ...extraEnv,
  };

  const { stdout } = await execFileAsync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: rootDir,
    env: cleanEnv,
    timeout: 15000,
  });
  return JSON.parse(stdout.trim().split('\n').pop());
}

console.log('===============================================================');
console.log('PHASE 46 — PRODUCTION DB GUARD, HEALTH & CONFIG VERIFICATION');
console.log('===============================================================');

await runCheck('1. Production mode removes hardcoded JWT and AI fallback secrets when env is unset', async () => {
  const envUrl = pathToFileURL(path.join(rootDir, 'backend/src/config/env.js')).href;
  const out = await runInlineNode(
    `
      const mod = await import(${JSON.stringify(envUrl)});
      const e = mod.default;
      console.log(JSON.stringify({
        isProduction: e.isProduction,
        hasAccess: Boolean(e.jwt.accessSecret),
        hasRefresh: Boolean(e.jwt.refreshSecret),
        hasAiKey: Boolean(e.aiService.apiKey),
        smtpFrom: e.smtp.from,
        errors: mod.getProductionConfigErrors(),
      }));
    `,
    { NODE_ENV: 'production', SMTP_FROM: 'SkillSetu Auth <auth@skillsetu.example>' }
  );
  assert.equal(out.isProduction, true);
  assert.equal(out.hasAccess, false);
  assert.equal(out.hasRefresh, false);
  assert.equal(out.hasAiKey, false);
  assert.equal(out.smtpFrom, 'SkillSetu Auth <auth@skillsetu.example>');
  assert.equal(out.errors.length, 3);
});

await runCheck('2. Mongo URI accidentally placed in DATABASE_URL auto-routes to Mongo adapter without treating it as Postgres', async () => {
  const envUrl = pathToFileURL(path.join(rootDir, 'backend/src/config/env.js')).href;
  const out = await runInlineNode(
    `
      const mod = await import(${JSON.stringify(envUrl)});
      const e = mod.default;
      console.log(JSON.stringify({
        hasMongoUri: e.mongodbUri.startsWith('mongodb+srv://'),
        postgresUrl: e.databaseUrl,
        flag: e.databaseUrlMisconfiguredAsMongo,
      }));
    `,
    {
      NODE_ENV: 'development',
      DATABASE_URL: 'mongodb+srv://sample-user:sample-pass@cluster0.example.invalid/skillsetu',
      MONGODB_URI: '',
    }
  );
  assert.equal(out.hasMongoUri, true);
  assert.equal(out.postgresUrl, '');
  assert.equal(out.flag, true);
});

await runCheck('3. Production mode blocks silent MemoryStore fallback (503 DATABASE_UNAVAILABLE) while /health returns degraded & /ready returns 503', async () => {
  const appUrl = pathToFileURL(path.join(rootDir, 'backend/src/app.js')).href;
  const out = await runInlineNode(
    `
      const { default: app } = await import(${JSON.stringify(appUrl)});
      const server = app.listen(0);
      const port = server.address().port;
      const base = 'http://127.0.0.1:' + port;
      try {
        const corsBad = await fetch(base + '/api/v1/health', {
          method: 'OPTIONS',
          headers: { Origin: 'https://unauthorized.example.com', 'Access-Control-Request-Method': 'GET' },
        });
        const corsBadJson = await corsBad.json().catch(() => null);
        const h = await fetch(base + '/api/v1/health');
        const hJson = await h.json();
        const r = await fetch(base + '/api/v1/health/ready');
        const rJson = await r.json();
        const reg = await fetch(base + '/api/v1/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'prodguard@example.com',
            password: 'Password123!',
            accountType: 'INDIVIDUAL',
            fullName: 'Prod Guard',
          }),
        });
        const regJson = await reg.json();
        console.log(JSON.stringify({
          corsBadStatus: corsBad.status,
          corsBadCode: corsBadJson?.error?.code,
          healthStatus: h.status,
          healthOverall: hJson?.data?.status,
          dbPersistent: hJson?.data?.database?.persistent,
          persistenceMode: hJson?.data?.database?.persistenceMode,
          readyStatus: r.status,
          readyCode: rJson?.error?.code,
          regStatus: reg.status,
          regCode: regJson?.error?.code,
        }));
      } finally {
        server.closeAllConnections?.();
        server.close();
      }
    `,
    {
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'test-prod-access-secret-32-chars-minimum',
      JWT_REFRESH_SECRET: 'test-prod-refresh-secret-32-chars-minimum',
    }
  );
  assert.equal(out.corsBadStatus, 403);
  assert.equal(out.corsBadCode, 'CORS_ORIGIN_NOT_ALLOWED');
  assert.equal(out.healthStatus, 200);
  assert.equal(out.healthOverall, 'degraded');
  assert.equal(out.dbPersistent, false);
  assert.equal(out.persistenceMode, 'unconfigured');
  assert.equal(out.readyStatus, 503);
  assert.equal(out.readyCode, 'SYSTEM_NOT_READY');
  assert.equal(out.regStatus, 503);
  assert.equal(out.regCode, 'DATABASE_UNAVAILABLE');
});

await runCheck('4. Test/Dev mode without live DB continues running against ephemeral MemoryStore cleanly', async () => {
  const appUrl = pathToFileURL(path.join(rootDir, 'backend/src/app.js')).href;
  const out = await runInlineNode(
    `
      const { default: app } = await import(${JSON.stringify(appUrl)});
      const server = app.listen(0);
      const port = server.address().port;
      const base = 'http://127.0.0.1:' + port;
      try {
        const h = await fetch(base + '/api/v1/health');
        const hJson = await h.json();
        const r = await fetch(base + '/api/v1/health/ready');
        const rJson = await r.json();
        console.log(JSON.stringify({
          healthStatus: h.status,
          healthOverall: hJson?.data?.status,
          persistenceMode: hJson?.data?.database?.persistenceMode,
          readyStatus: r.status,
          ready: rJson?.data?.ready,
        }));
      } finally {
        server.close();
      }
    `,
    { NODE_ENV: 'test' }
  );
  assert.equal(out.healthStatus, 200);
  assert.equal(out.healthOverall, 'healthy');
  assert.equal(out.persistenceMode, 'ephemeral_memory');
  assert.equal(out.readyStatus, 200);
  assert.equal(out.ready, true);
});

console.log(`\nPhase 46 Guard Summary: Passed ${passed}, Failed ${failed}`);
process.exitCode = failed > 0 ? 1 : 0;
