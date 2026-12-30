import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MongoClient } from 'mongodb';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

const testMongoUri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017';
const testDbName = `skillsetu_phase46_verify_${Date.now()}`;

const sharedMongoEnv = {
  ...process.env,
  NODE_ENV: 'test',
  RUN_MONGO_INTEGRATION_TESTS: 'true',
  AUTH_DEV_SHOW_OTP: 'true',
  MONGODB_URI: testMongoUri,
  MONGO_URI: '',
  MONGODB_DB_NAME: testDbName,
  DATABASE_URL: '',
  JWT_ACCESS_SECRET: 'phase46-local-mongo-test-access-secret-32chars',
  JWT_REFRESH_SECRET: 'phase46-local-mongo-test-refresh-secret-32chars',
};

async function canReachLocalMongo() {
  const probeClient = new MongoClient(testMongoUri, { serverSelectionTimeoutMS: 2000 });
  try {
    await probeClient.connect();
    await probeClient.db(testDbName).command({ ping: 1 });
    return true;
  } catch {
    return false;
  } finally {
    await probeClient.close().catch(() => {});
  }
}

async function runPhaseScriptInChild(scriptBody) {
  const { stdout, stderr } = await execFileAsync(
    process.execPath,
    ['--input-type=module', '-e', scriptBody],
    {
      cwd: rootDir,
      env: sharedMongoEnv,
      timeout: 30000,
    }
  );
  if (stderr && stderr.trim()) {
    // Only surface non-JSON stderr if child threw
  }
  const lines = stdout.trim().split('\n');
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    try {
      return JSON.parse(lines[i]);
    } catch {
      // skip log lines
    }
  }
  throw new Error(`No JSON output from child process:\n${stdout}\n${stderr}`);
}

console.log('===============================================================');
console.log('PHASE 46 — ISOLATED REAL MONGODB PERSISTENCE & RESTART SUITE');
console.log('===============================================================');

const reachable = await canReachLocalMongo();
if (!reachable) {
  console.log('SKIPPED: No local MongoDB instance reachable for isolated integration testing.');
  process.exit(0);
}

const appUrl = JSON.stringify(pathToFileURL(path.join(rootDir, 'backend/src/app.js')).href);
const envUrl = JSON.stringify(pathToFileURL(path.join(rootDir, 'backend/src/config/env.js')).href);
const mongoStoreUrl = JSON.stringify(pathToFileURL(path.join(rootDir, 'backend/src/config/mongoStore.js')).href);

let passed = 0;
let failed = 0;

function verify(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL: ${name} -> ${err.message}`);
  }
}

try {
  // CHILD PROCESS 1: Bootstrap, write individual + org A + org B records, test updates & deletes
  const phase1Script = `
    import assert from 'node:assert/strict';
    const { default: env } = await import(${envUrl});
    const { default: app } = await import(${appUrl});
    const { closeMongoConnection } = await import(${mongoStoreUrl});

    assert.equal(env.mongodbUri, ${JSON.stringify(testMongoUri)});
    assert.equal(env.mongodbDbName, ${JSON.stringify(testDbName)});

    const server = app.listen(0);
    const port = server.address().port;
    const base = 'http://127.0.0.1:' + port + '/api/v1';

    async function req(ep, { method = 'GET', token = null, body = null, headers: extraHeaders = {} } = {}) {
      const headers = { 'Content-Type': 'application/json', ...extraHeaders };
      if (token) headers.Authorization = 'Bearer ' + token;
      const res = await fetch(base + ep, {
        method,
        headers,
        ...(body !== null ? { body: JSON.stringify(body) } : {}),
      });
      const json = await res.json().catch(() => null);
      return { status: res.status, json };
    }

    async function regAndLogin({ email, accountType, fullName, organizationName }) {
      const password = 'Password123!';
      const reg = await req('/auth/register', {
        method: 'POST',
        body: { email, password, accountType, fullName, ...(organizationName ? { organizationName } : {}) },
      });
      assert.equal(reg.status, 201);
      const ve = await req('/auth/otp/verify-email', {
        method: 'POST',
        body: { email, otp: reg.json.data.devOtp },
      });
      assert.equal(ve.status, 200);
      const lg = await req('/auth/login', { method: 'POST', body: { email, password } });
      assert.equal(lg.status, 200);
      const vl = await req('/auth/otp/verify-login', {
        method: 'POST',
        body: { email, otp: lg.json.data.devOtp, loginToken: lg.json.data.loginToken },
      });
      assert.equal(vl.status, 200);
      return { email, password, user: vl.json.data.user, token: vl.json.data.tokens.accessToken };
    }

    try {
      const h = await req('/health');
      const r = await req('/health/ready');
      assert.equal(h.status, 200);
      assert.equal(h.json.data.database.provider, 'mongodb');
      assert.equal(h.json.data.database.status, 'connected');
      assert.equal(h.json.data.database.persistent, true);
      assert.equal(r.status, 200);
      assert.equal(r.json.data.ready, true);

      const ts = Date.now();
      const ind = await regAndLogin({
        email: 'm46.ind.' + ts + '@example.com',
        accountType: 'INDIVIDUAL',
        fullName: 'Mongo Individual',
      });
      const orgA = await regAndLogin({
        email: 'm46.orga.' + ts + '@example.com',
        accountType: 'ORGANIZATION',
        fullName: 'Org A Lead',
        organizationName: 'Mongo Alpha Inc',
      });
      const orgB = await regAndLogin({
        email: 'm46.orgb.' + ts + '@example.com',
        accountType: 'ORGANIZATION',
        fullName: 'Org B Lead',
        organizationName: 'Mongo Beta Inc',
      });
      const viewer = await regAndLogin({
        email: 'm46.viewer.' + ts + '@example.com',
        accountType: 'ORGANIZATION',
        fullName: 'Org A Viewer',
        organizationName: 'Viewer Placeholder Org',
      });

      // Individual updates + skills + saved opportunity
      const patchInd = await req('/profile', {
        method: 'PATCH',
        token: ind.token,
        body: { headline: 'Distributed Systems Engineer', onboardingCompleted: true },
      });
      assert.equal(patchInd.status, 200);
      assert.equal(patchInd.json.data.profile.onboardingCompleted, true, 'Child1 PATCH /profile onboardingCompleted');
      const catalogSkills = await req('/skills', { token: ind.token });
      const firstSkill = catalogSkills.json?.data?.skills?.[0] || catalogSkills.json?.data?.items?.[0];
      assert.ok(firstSkill?.id, 'Expected catalog skill ID');
      const sk = await req('/profile/skills', {
        method: 'POST',
        token: ind.token,
        body: { skillId: firstSkill.id, proficiency: 'ADVANCED', yearsOfExperience: 3 },
      });
      assert.equal(sk.status, 201);

      const opps = await req('/opportunities', { token: ind.token });
      const firstOppId = (opps.json?.data?.opportunities || opps.json?.data?.items || [])[0]?.id;
      if (firstOppId) {
        const sv = await req('/opportunities/' + firstOppId + '/save', { method: 'POST', token: ind.token });
        assert.equal(sv.status, 201);
      }

      // Org A onboarding + department (create 2, delete 1 to verify zombie-delete fix) + member invite
      const profPatch = await req('/organization/profile', {
        method: 'PATCH',
        token: orgA.token,
        body: {
          name: 'Mongo Alpha Inc',
          organizationType: 'Enterprise Tech',
          industry: 'Cloud Platforms',
          onboardingCompleted: true,
          onboardingMetadata: { targetHorizon: '24 Months' },
        },
      });
      assert.equal(profPatch.status, 200);

      const invViewer = await req('/organization/members', {
        method: 'POST',
        token: orgA.token,
        body: { email: viewer.email, role: 'Viewer', status: 'PENDING', sendInvite: true },
      });
      assert.equal(invViewer.status, 201);
      const viewerMembershipId = invViewer.json.data.member.id;
      const accViewer = await req('/organization/members/invitations/' + viewerMembershipId + '/accept', {
        method: 'POST',
        token: viewer.token,
      });
      assert.equal(accViewer.status, 200);

      const dKeep = await req('/organization/departments', {
        method: 'POST',
        token: orgA.token,
        body: { name: 'Core Infrastructure', headcount: 24 },
      });
      const dDel = await req('/organization/departments', {
        method: 'POST',
        token: orgA.token,
        body: { name: 'Temporary Taskforce', headcount: 5 },
      });
      assert.equal(dKeep.status, 201);
      assert.equal(dDel.status, 201);
      const keepDeptId = dKeep.json.data.department.id;
      const delDeptId = dDel.json.data.department.id;

      const delRes = await req('/organization/departments/' + delDeptId, { method: 'DELETE', token: orgA.token });
      assert.equal(delRes.status, 200);

      const wfKeep = await req('/organization/workforce/skills', {
        method: 'POST',
        token: orgA.token,
        body: { skillName: 'Kubernetes', category: 'Cloud', currentCapability: 70, targetCapability: 90, workforceCount: 15 },
      });
      assert.equal(wfKeep.status, 201);

      const sl = await req('/organization/talent/' + ind.user.profile.id + '/shortlist', {
        method: 'POST',
        token: orgA.token,
        body: { notes: 'Persisted across restart' },
      });
      assert.equal(sl.status, 201);

      const prog = await req('/organization/learning/programs', {
        method: 'POST',
        token: orgA.token,
        body: { title: 'Platform Upskilling Wave 1', targetCapability: 88, enrolledCount: 10, completedCount: 3 },
      });
      assert.equal(prog.status, 201);

      console.log(JSON.stringify({
        ok: true,
        indEmail: ind.email,
        orgAEmail: orgA.email,
        orgBEmail: orgB.email,
        viewerEmail: viewer.email,
        orgAId: profPatch.json.data.profile.id,
        viewerMembershipId,
        keepDeptId,
        delDeptId,
        firstOppId: firstOppId || null,
        firstSkillName: firstSkill.name,
        indProfileId: ind.user.profile.id,
        programId: prog.json.data.program.id,
      }));
    } finally {
      server.close();
      await closeMongoConnection();
    }
  `;

  const p1 = await runPhaseScriptInChild(phase1Script);
  verify('1. Child Process 1: Health/readiness & initial Individual + Org writes to real MongoDB succeed', () => {
    assert.equal(p1.ok, true);
  });

  // Verify indexes in MongoDB directly
  const inspectClient = new MongoClient(testMongoUri);
  await inspectClient.connect();
  const inspectDb = inspectClient.db(testDbName);
  const [userIdx, memberIdx, deptDocs] = await Promise.all([
    inspectDb.collection('users').indexes(),
    inspectDb.collection('organizationMembers').indexes(),
    inspectDb.collection('departments').find({}).toArray(),
  ]);
  await inspectClient.close();

  verify('2. MongoDB collections contain required unique/query indexes and non-zombie delete removal', () => {
    assert.ok(userIdx.some((i) => i.name === 'idx_users_email_unique' && i.unique === true));
    assert.ok(memberIdx.some((i) => i.name === 'idx_org_members_org_user_unique' && i.unique === true));
    assert.ok(deptDocs.some((d) => d.id === p1.keepDeptId));
    assert.ok(!deptDocs.some((d) => d.id === p1.delDeptId), 'Deleted department must not exist in MongoDB');
  });

  // CHILD PROCESS 2: Completely fresh Node process + MemoryStore reading ONLY from MongoDB
  const phase2Script = `
    import assert from 'node:assert/strict';
    const { default: app } = await import(${appUrl});
    const { closeMongoConnection } = await import(${mongoStoreUrl});

    const server = app.listen(0);
    const port = server.address().port;
    const base = 'http://127.0.0.1:' + port + '/api/v1';

    async function req(ep, { method = 'GET', token = null, body = null, headers: extraHeaders = {} } = {}) {
      const headers = { 'Content-Type': 'application/json', ...extraHeaders };
      if (token) headers.Authorization = 'Bearer ' + token;
      const res = await fetch(base + ep, {
        method,
        headers,
        ...(body !== null ? { body: JSON.stringify(body) } : {}),
      });
      const json = await res.json().catch(() => null);
      return { status: res.status, json };
    }

    async function loginAfterRestart(email) {
      const lg = await req('/auth/login', { method: 'POST', body: { email, password: 'Password123!' } });
      assert.equal(lg.status, 200, 'Login after restart failed for ' + email);
      const vl = await req('/auth/otp/verify-login', {
        method: 'POST',
        body: { email, otp: lg.json.data.devOtp, loginToken: lg.json.data.loginToken },
      });
      assert.equal(vl.status, 200, 'OTP verify after restart failed for ' + email);
      return vl.json.data.tokens.accessToken;
    }

    try {
      const indToken = await loginAfterRestart(${JSON.stringify(p1.indEmail)});
      const orgAToken = await loginAfterRestart(${JSON.stringify(p1.orgAEmail)});
      const orgBToken = await loginAfterRestart(${JSON.stringify(p1.orgBEmail)});
      const viewerToken = await loginAfterRestart(${JSON.stringify(p1.viewerEmail)});

      // Verify Individual records survived cold process restart
      const [indProf, indSkills, savedOpps] = await Promise.all([
        req('/profile', { token: indToken }),
        req('/profile/skills', { token: indToken }),
        req('/opportunities/saved', { token: indToken }),
      ]);
      assert.equal(indProf.status, 200);
      assert.equal(indProf.json.data.profile.headline, 'Distributed Systems Engineer', 'indProf headline');
      assert.equal(indProf.json.data.profile.onboardingCompleted, true, 'indProf onboardingCompleted');
      assert.ok(
        (indSkills.json.data.skills || []).some((s) => (s.skill?.name || s.skillName || s.name) === ${JSON.stringify(p1.firstSkillName)}),
        'indSkills',
      );
      if (${JSON.stringify(p1.firstOppId)}) {
        const savedList = savedOpps.json.data.savedOpportunities || savedOpps.json.data.items || [];
        assert.ok(
          savedList.some((o) => o.opportunityId === ${JSON.stringify(p1.firstOppId)} || o.id === ${JSON.stringify(p1.firstOppId)}),
          'savedOpps',
        );
      }

      // Verify Org A records survived & deleted department stayed deleted
      const [orgAProf, orgADepts, orgADelDept, orgAWf, orgAShortlist, orgALearning] = await Promise.all([
        req('/organization/profile', { token: orgAToken }),
        req('/organization/departments', { token: orgAToken }),
        req('/organization/departments/' + ${JSON.stringify(p1.delDeptId)}, { token: orgAToken }),
        req('/organization/workforce', { token: orgAToken }),
        req('/organization/talent/shortlist', { token: orgAToken }),
        req('/organization/learning/programs', { token: orgAToken }),
      ]);

      assert.equal(orgAProf.status, 200);
      assert.equal(orgAProf.json.data.profile.onboardingCompleted, true, 'orgAProf onboardingCompleted');
      assert.equal(orgAProf.json.data.profile.organizationType, 'Enterprise Tech', 'orgAProf orgType');
      assert.equal(orgAProf.json.data.profile.onboardingMetadata.targetHorizon, '24 Months', 'orgAProf metadata');
      assert.ok((orgADepts.json.data.departments || []).some((d) => d.id === ${JSON.stringify(p1.keepDeptId)}));
      assert.equal(orgADelDept.status, 404, 'Deleted department must return 404 after restart');
      assert.ok((orgAWf.json.data.skills || []).some((s) => (s.skillName || s.name) === 'Kubernetes'));
      assert.ok((orgAShortlist.json.data.items || orgAShortlist.json.data.shortlist || []).some((i) => i.candidateId === ${JSON.stringify(p1.indProfileId)} && i.skillsCount >= 1));
      assert.ok((orgALearning.json.data.items || orgALearning.json.data.programs || []).some((p) => p.id === ${JSON.stringify(p1.programId)}));

      // Verify Viewer RBAC against Org A persisted across restart, then revoke membership & verify immediate access loss
      const viewerOrgHeaders = { 'x-organization-id': ${JSON.stringify(p1.orgAId)} };
      const [vReadDepts, vCreateDept, vDelProg] = await Promise.all([
        req('/organization/departments', { token: viewerToken, headers: viewerOrgHeaders }),
        req('/organization/departments', { method: 'POST', token: viewerToken, headers: viewerOrgHeaders, body: { name: 'Forbidden Dept', headcount: 1 } }),
        req('/organization/learning/programs/' + ${JSON.stringify(p1.programId)}, { method: 'DELETE', token: viewerToken, headers: viewerOrgHeaders }),
      ]);
      assert.equal(vReadDepts.status, 200, 'Accepted Viewer can read org departments after restart');
      assert.equal(vCreateDept.status, 403, 'Viewer cannot create departments');
      assert.equal(vDelProg.status, 403, 'Viewer cannot delete learning programs');

      const revokeViewer = await req('/organization/members/' + ${JSON.stringify(p1.viewerMembershipId)}, {
        method: 'DELETE',
        token: orgAToken,
      });
      assert.equal(revokeViewer.status, 200, 'Owner can remove member');
      const vAfterRevoke = await req('/organization/departments', { token: viewerToken, headers: viewerOrgHeaders });
      assert.equal(vAfterRevoke.status, 403, 'Removed member immediately loses org access');

      // Verify strict cross-tenant isolation against real MongoDB after restart
      const [bDepts, bCrossDept, bCrossDelProg, indBlockedOrg, orgAdminBlocked] = await Promise.all([
        req('/organization/departments', { token: orgBToken }),
        req('/organization/departments/' + ${JSON.stringify(p1.keepDeptId)}, { token: orgBToken }),
        req('/organization/learning/programs/' + ${JSON.stringify(p1.programId)}, { method: 'DELETE', token: orgBToken }),
        req('/organization/profile', { token: indToken }),
        req('/admin/metrics', { token: orgAToken }),
      ]);

      assert.equal((bDepts.json.data.departments || []).length, 0);
      assert.equal(bCrossDept.status, 404);
      assert.equal(bCrossDelProg.status, 404);
      assert.equal(indBlockedOrg.status, 403);
      assert.equal(orgAdminBlocked.status, 403);

      console.log(JSON.stringify({ ok: true }));
    } finally {
      server.close();
      await closeMongoConnection();
    }
  `;

  const p2 = await runPhaseScriptInChild(phase2Script);
  verify('3. Child Process 2 (Cold Restart): Individual + Org records, deletes & multi-tenant isolation persist in MongoDB', () => {
    assert.equal(p2.ok, true);
  });
} finally {
  // Always clean up the temporary Phase 46 test database
  const cleanupClient = new MongoClient(testMongoUri);
  try {
    await cleanupClient.connect();
    await cleanupClient.db(testDbName).dropDatabase();
  } catch {
    // ignore cleanup error
  } finally {
    await cleanupClient.close().catch(() => {});
  }
}

console.log(`\nPhase 46 Local MongoDB Summary: Passed ${passed}, Failed ${failed}`);
process.exitCode = failed > 0 ? 1 : 0;
