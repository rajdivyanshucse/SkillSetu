import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MongoClient } from 'mongodb';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const ts = Date.now();
const testDbName = `skillsetu_phase47_verify_${ts}`;
const testMongoUri = process.env.LOCAL_TEST_MONGO_URI || 'mongodb://127.0.0.1:27017';

console.log('\n===============================================================');
console.log('PHASE 47 — E2E USER JOURNEY & COLD-RESTART MONGODB VERIFICATION');
console.log('===============================================================');

const appUrl = JSON.stringify(pathToFileURL(path.resolve('backend/src/app.js')).href);
const mongoStoreUrl = JSON.stringify(pathToFileURL(path.resolve('backend/src/config/mongoStore.js')).href);
const envUrl = JSON.stringify(pathToFileURL(path.resolve('backend/src/config/env.js')).href);
const aiClientUrl = JSON.stringify(pathToFileURL(path.resolve('backend/src/services/aiClient.service.js')).href);

const runChild = async (scriptBody) => {
  const { stdout } = await execFileAsync(
    process.execPath,
    ['--input-type=module', '-e', scriptBody],
    {
      cwd: path.resolve('.'),
      env: {
        ...process.env,
        NODE_ENV: 'test',
        RUN_MONGO_INTEGRATION_TESTS: 'true',
        AUTH_DEV_SHOW_OTP: 'true',
        AUTH_RATE_LIMIT_MAX: '500',
        RATE_LIMIT_MAX: '2000',
        MONGODB_URI: testMongoUri,
        MONGO_URI: testMongoUri,
        MONGODB_DB_NAME: testDbName,
        DATABASE_URL: '',
      },
      maxBuffer: 1024 * 1024 * 8,
    }
  );
  const lines = stdout.trim().split(/\r?\n/);
  return JSON.parse(lines[lines.length - 1]);
};

let passed = 0;
let failed = 0;

const verify = (label, fn) => {
  try {
    fn();
    console.log(`  PASS: ${label}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL: ${label} -> ${err.message}`);
    failed++;
  }
};

try {
  // Verify local MongoDB reachability before running child persistence suite
  const preCheck = new MongoClient(testMongoUri, { serverSelectionTimeoutMS: 3000 });
  await preCheck.connect();
  await preCheck.db('admin').command({ ping: 1 });
  await preCheck.close();

  const phase1Script = `
    import assert from 'node:assert/strict';
    const { default: app } = await import(${appUrl});
    const { closeMongoConnection } = await import(${mongoStoreUrl});
    const { default: env } = await import(${envUrl});
    const { default: aiClient } = await import(${aiClientUrl});

    const server = app.listen(0);
    const port = server.address().port;
    const base = 'http://127.0.0.1:' + port + '/api/v1';

    async function req(ep, { method = 'GET', token = null, body = null, headers: extra = {} } = {}) {
      const headers = { 'Content-Type': 'application/json', ...extra };
      if (token) headers.Authorization = 'Bearer ' + token;
      const res = await fetch(base + ep, {
        method,
        headers,
        ...(body !== null ? { body: JSON.stringify(body) } : {}),
      });
      const json = await res.json().catch(() => null);
      return { status: res.status, headers: res.headers, json };
    }

    async function registerVerifyAndLogin(payload) {
      const reg = await req('/auth/register', { method: 'POST', body: { ...payload, password: 'Password123!' } });
      assert.equal(reg.status, 201, 'Register failed for ' + payload.email);
      const otpVerify = await req('/auth/otp/verify-email', {
        method: 'POST',
        body: { email: payload.email, otp: reg.json.data.devOtp },
      });
      assert.equal(otpVerify.status, 200, 'Email OTP verification failed');
      assert.equal(otpVerify.json.data.user.emailVerified, true);

      const lg = await req('/auth/login', { method: 'POST', body: { email: payload.email, password: 'Password123!' } });
      assert.equal(lg.status, 200);
      assert.equal(lg.json.data.requiresOtp, true);
      const vl = await req('/auth/otp/verify-login', {
        method: 'POST',
        body: { email: payload.email, otp: lg.json.data.devOtp, loginToken: lg.json.data.loginToken },
      });
      assert.equal(vl.status, 200);
      return {
        token: vl.json.data.tokens.accessToken,
        refreshToken: vl.json.data.tokens.refreshToken,
        user: vl.json.data.user,
        email: payload.email,
      };
    }

    try {
      // 1. CORS Preflight must allow X-Organization-Id
      const corsRes = await fetch(base + '/organization/departments', {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://skill-setu-ten.vercel.app',
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'Authorization,Content-Type,X-Organization-Id',
        },
      });
      assert.ok(corsRes.status === 200 || corsRes.status === 204);
      const allowedHdrs = (corsRes.headers.get('access-control-allow-headers') || '').toLowerCase();
      assert.ok(allowedHdrs.includes('x-organization-id'), 'CORS preflight must allow X-Organization-Id');

      // 2. AiClient must NOT use dev fallback key when production mode has empty key
      const prevProd = env.isProduction;
      const prevKey = aiClient.apiKey;
      try {
        env.isProduction = true;
        aiClient.apiKey = '';
        let aiErrCode = null;
        try {
          await aiClient.post('/ai/v1/skills/extract', { text: 'TypeScript Docker' });
        } catch (err) {
          aiErrCode = err.code;
        }
        assert.equal(aiErrCode, 'AI_SERVICE_NOT_CONFIGURED');
      } finally {
        env.isProduction = prevProd;
        aiClient.apiKey = prevKey;
      }

      // 3. Individual 16-step Journey
      const ind = await registerVerifyAndLogin({
        email: 'p47.ind.' + ${ts} + '@example.com',
        accountType: 'INDIVIDUAL',
        fullName: 'Phase47 Individual',
      });
      const indDash1 = await req('/dashboard/individual', { token: ind.token });
      assert.equal(indDash1.status, 200);

      const patchProf = await req('/profile', {
        method: 'PATCH',
        token: ind.token,
        body: {
          headline: 'Principal Distributed Architect',
          location: 'Bengaluru',
          currentStatus: 'EMPLOYED',
          careerGoals: ['Lead cloud platform resilience'],
          onboardingCompleted: true,
        },
      });
      assert.equal(patchProf.status, 200);
      assert.equal(patchProf.json.data.profile.onboardingCompleted, true);

      const [skillsCatalog, careerRes, oppsRes, learningRecs] = await Promise.all([
        req('/skills?limit=20', { token: ind.token }),
        req('/intelligence/career', { token: ind.token }),
        req('/opportunities', { token: ind.token }),
        req('/intelligence/learning/recommendations', { token: ind.token }),
      ]);
      const catalogSkill = (skillsCatalog.json?.data?.skills || skillsCatalog.json?.data?.items || [])[0];
      assert.ok(catalogSkill?.id, 'Expected seeded catalog skill');
      const targetRole = (careerRes.json?.data?.availableRoles || [])[0];
      assert.ok(targetRole?.id, 'Expected seeded target role');
      const opp = (oppsRes.json?.data?.opportunities || oppsRes.json?.data?.items || [])[0];
      assert.ok(opp?.id, 'Expected seeded opportunity');
      const learningPathId = learningRecs.json?.data?.learningPaths?.[0]?.id || learningRecs.json?.data?.paths?.[0]?.id || null;

      // Add & update skill
      const addSk = await req('/profile/skills', {
        method: 'POST',
        token: ind.token,
        body: { skillId: catalogSkill.id, proficiency: 'INTERMEDIATE', yearsOfExperience: 2 },
      });
      assert.equal(addSk.status, 201);
      const updSk = await req('/profile/skills/' + catalogSkill.id, {
        method: 'PATCH',
        token: ind.token,
        body: { proficiency: 'EXPERT', yearsOfExperience: 5 },
      });
      assert.equal(updSk.status, 200);

      // Target role & skill gaps
      const setRole = await req('/profile/target-roles', {
        method: 'PUT',
        token: ind.token,
        body: { targetRoleId: targetRole.id },
      });
      assert.equal(setRole.status, 200);
      const gapsRes = await req('/intelligence/skill-gaps?roleId=' + targetRole.id, { token: ind.token });
      assert.equal(gapsRes.status, 200);

      // Fixed Phase 38 Capabilities API contract checks
      const [capInd, capEvLink] = await Promise.all([
        req('/capabilities', { token: ind.token }),
        req('/capabilities/evidence', {
          method: 'POST',
          token: ind.token,
          body: {
            skillId: catalogSkill.id,
            evidenceType: 'PROJECT',
            sourceEntityType: 'PORTFOLIO_BUILD',
            title: 'Production Multi-Region Queue',
            evidenceStrength: 'MODERATE',
            evidenceDepth: 'BUILT_WITH',
          },
        }),
      ]);
      assert.equal(capInd.status, 200);
      assert.equal(capEvLink.status, 201);

      // Recommendations generate + status persistence
      const genRec = await req('/recommendations/generate', { method: 'POST', token: ind.token, body: {} });
      assert.equal(genRec.status, 200);
      const listRec = await req('/recommendations', { token: ind.token });
      assert.equal(listRec.status, 200);
      const firstRecId = (listRec.json?.recommendations || [])[0]?.id;
      assert.ok(firstRecId, 'Expected generated recommendation ID');
      const acceptRec = await req('/recommendations/' + firstRecId + '/status', {
        method: 'PATCH',
        token: ind.token,
        body: { status: 'ACCEPTED' },
      });
      assert.equal(acceptRec.status, 200);

      // Save opportunity & track application
      const saveOpp = await req('/opportunities/' + opp.id + '/save', { method: 'POST', token: ind.token });
      assert.equal(saveOpp.status, 201);
      const applyOpp = await req('/applications', {
        method: 'POST',
        token: ind.token,
        body: { opportunityId: opp.id, status: 'APPLIED', notes: 'Phase 47 E2E application' },
      });
      assert.equal(applyOpp.status, 201);
      const appId = applyOpp.json.data.application.id;
      const updApp = await req('/applications/' + appId, {
        method: 'PATCH',
        token: ind.token,
        body: { status: 'INTERVIEW' },
      });
      assert.equal(updApp.status, 200);

      // Learning progress & roadmap
      const saveLearn = await req('/intelligence/learning/progress', {
        method: 'PUT',
        token: ind.token,
        body: {
          ...(learningPathId ? { pathId: learningPathId } : { moduleId: 'phase47-core-mod' }),
          status: 'IN_PROGRESS',
          progressPct: 65,
        },
      });
      assert.equal(saveLearn.status, 200);
      const [rmBase, rmActive] = await Promise.all([
        req('/intelligence/roadmap', { token: ind.token }),
        req('/intelligence/roadmap/active', { token: ind.token }),
      ]);
      assert.equal(rmBase.status, 200);
      assert.equal(rmActive.status, 200);

      // Logout + verify refresh token revoked, then keep a fresh re-login token for cross-role test
      const lgOut = await req('/auth/logout', {
        method: 'POST',
        token: ind.token,
        body: { refreshToken: ind.refreshToken },
      });
      assert.equal(lgOut.status, 200);
      const postLogoutRefresh = await req('/auth/refresh', {
        method: 'POST',
        body: { refreshToken: ind.refreshToken },
      });
      assert.ok(postLogoutRefresh.status === 401 || postLogoutRefresh.status === 403, 'Logged out refresh token must be rejected');

      const lgRe = await req('/auth/login', { method: 'POST', body: { email: ind.email, password: 'Password123!' } });
      assert.equal(lgRe.status, 200);
      const vlRe = await req('/auth/otp/verify-login', {
        method: 'POST',
        body: { email: ind.email, otp: lgRe.json.data.devOtp, loginToken: lgRe.json.data.loginToken },
      });
      assert.equal(vlRe.status, 200);
      ind.token = vlRe.json.data.tokens.accessToken;

      // 4. Organization 13-step Journey + RBAC
      const orgA = await registerVerifyAndLogin({
        email: 'p47.orga.' + ${ts} + '@example.com',
        accountType: 'ORGANIZATION',
        fullName: 'OrgA Owner',
        organizationName: 'Phase47 Alpha Corp',
      });
      const orgB = await registerVerifyAndLogin({
        email: 'p47.orgb.' + ${ts} + '@example.com',
        accountType: 'ORGANIZATION',
        fullName: 'OrgB Owner',
        organizationName: 'Phase47 Beta Corp',
      });
      const viewer = await registerVerifyAndLogin({
        email: 'p47.viewer.' + ${ts} + '@example.com',
        accountType: 'ORGANIZATION',
        fullName: 'OrgA Viewer',
        organizationName: 'Viewer Personal Org',
      });
      const rejectee = await registerVerifyAndLogin({
        email: 'p47.rejectee.' + ${ts} + '@example.com',
        accountType: 'ORGANIZATION',
        fullName: 'OrgA Rejectee',
        organizationName: 'Rejectee Personal Org',
      });

      const orgProf = await req('/organization/profile', {
        method: 'PATCH',
        token: orgA.token,
        body: {
          organizationType: 'Enterprise Technology',
          industry: 'Distributed Infrastructure',
          onboardingCompleted: true,
          onboardingMetadata: { targetHorizon: '18 Months' },
        },
      });
      assert.equal(orgProf.status, 200);
      const orgAId = orgProf.json.data.profile.id;

      // Invite viewer & rejectee
      const invViewer = await req('/organization/members', {
        method: 'POST',
        token: orgA.token,
        body: { email: viewer.email, role: 'Viewer', status: 'PENDING', sendInvite: true },
      });
      assert.equal(invViewer.status, 201);
      const delivery = invViewer.json.data.invitationDelivery || invViewer.json.data.member?.invitationDelivery;
      assert.equal(delivery?.sent, false, 'Must report honest DB-only delivery when SMTP not sent');
      const viewerMembershipId = invViewer.json.data.member.id;

      const invRejectee = await req('/organization/members', {
        method: 'POST',
        token: orgA.token,
        body: { email: rejectee.email, role: 'Editor', status: 'PENDING', sendInvite: true },
      });
      assert.equal(invRejectee.status, 201);
      const rejecteeMembershipId = invRejectee.json.data.member.id;

      const viewerMine = await req('/organization/members/invitations/mine', { token: viewer.token });
      assert.ok((viewerMine.json?.data?.invitations || []).some((i) => i.id === viewerMembershipId));
      const accRes = await req('/organization/members/invitations/' + viewerMembershipId + '/accept', {
        method: 'POST',
        token: viewer.token,
      });
      assert.equal(accRes.status, 200);

      const rejRes = await req('/organization/members/invitations/' + rejecteeMembershipId + '/reject', {
        method: 'POST',
        token: rejectee.token,
      });
      assert.equal(rejRes.status, 200);

      // Department, workforce, talent shortlist, planning, compensation, growth, learning
      const deptRes = await req('/organization/departments', {
        method: 'POST',
        token: orgA.token,
        body: { name: 'Reliability Engineering', headcount: 18 },
      });
      assert.equal(deptRes.status, 201);
      const deptId = deptRes.json.data.department.id;

      const wfRes = await req('/organization/workforce/skills', {
        method: 'POST',
        token: orgA.token,
        body: { skillName: 'Distributed Tracing', category: 'Observability', currentCapability: 65, targetCapability: 90, workforceCount: 14 },
      });
      assert.equal(wfRes.status, 201);

      const slRes = await req('/organization/talent/' + ind.user.profile.id + '/shortlist', {
        method: 'POST',
        token: orgA.token,
        body: { notes: 'Phase 47 shortlist candidate' },
      });
      assert.equal(slRes.status, 201);

      const scenRes = await req('/organization/planning/scenarios', {
        method: 'POST',
        token: orgA.token,
        body: { name: 'Phase 47 Cloud Expansion', planningHorizon: 'MONTHS_12', workforceGrowthPct: 20, skillDemandChangePct: 15 },
      });
      assert.equal(scenRes.status, 201);
      const scenId = scenRes.json.data.scenario.id;

      const [ownerComp, orgGrowth, progRes] = await Promise.all([
        req('/organization/compensation', { token: orgA.token }),
        req('/organization/growth', { token: orgA.token }),
        req('/organization/learning/programs', {
          method: 'POST',
          token: orgA.token,
          body: { title: 'Reliability Bootcamp', targetCapability: 92, enrolledCount: 12, completedCount: 4 },
        }),
      ]);
      assert.equal(ownerComp.status, 200);
      assert.equal(orgGrowth.status, 200);
      assert.equal(progRes.status, 201);
      const programId = progRes.json.data.program.id;

      // Cross-role & RBAC enforcement in Process 1
      const vHeaders = { 'x-organization-id': orgAId };
      const [
        indOrgBlocked,
        indFcWorkforceBlocked,
        orgBCrossDept,
        orgBCrossScen,
        viewerCompBlocked,
        viewerDashRedacted,
        orgAdminBlocked,
      ] = await Promise.all([
        req('/organization/profile', { token: ind.token }),
        req('/future-capabilities/workforce', { token: ind.token }),
        req('/organization/departments/' + deptId, { token: orgB.token }),
        req('/organization/planning/scenarios/' + scenId, { token: orgB.token }),
        req('/organization/compensation', { token: viewer.token, headers: vHeaders }),
        req('/dashboard/organization', { token: viewer.token, headers: vHeaders }),
        req('/admin/metrics', { token: orgA.token }),
      ]);
      assert.equal(indOrgBlocked.status, 403);
      assert.equal(indFcWorkforceBlocked.status, 403);
      assert.equal(orgBCrossDept.status, 404);
      assert.equal(orgBCrossScen.status, 404);
      assert.equal(viewerCompBlocked.status, 403);
      assert.equal(viewerDashRedacted.status, 200);
      assert.equal(viewerDashRedacted.json.data.compensation, null);
      assert.equal(viewerDashRedacted.json.data.compensationAccessRestricted, true);
      assert.equal(orgAdminBlocked.status, 403);

      console.log(JSON.stringify({
        ok: true,
        indEmail: ind.email,
        orgAEmail: orgA.email,
        orgBEmail: orgB.email,
        viewerEmail: viewer.email,
        rejecteeEmail: rejectee.email,
        orgAId,
        catalogSkillId: catalogSkill.id,
        targetRoleId: targetRole.id,
        firstRecId,
        oppId: opp.id,
        appId,
        deptId,
        scenId,
        programId,
        viewerMembershipId,
        indProfileId: ind.user.profile.id,
      }));
    } finally {
      await new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections?.();
      });
      await closeMongoConnection();
    }
  `;

  const p1 = await runChild(phase1Script);
  verify('1. Cold-Process 1: Individual 16-step + Org 13-step + CORS + AiClient guard + RBAC succeed against local MongoDB', () => {
    assert.equal(p1.ok, true);
  });

  const phase2Script = `
    import assert from 'node:assert/strict';
    const { default: app } = await import(${appUrl});
    const { closeMongoConnection } = await import(${mongoStoreUrl});

    const server = app.listen(0);
    const port = server.address().port;
    const base = 'http://127.0.0.1:' + port + '/api/v1';

    async function req(ep, { method = 'GET', token = null, body = null, headers: extra = {} } = {}) {
      const headers = { 'Content-Type': 'application/json', ...extra };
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
      assert.equal(lg.status, 200, 'Re-login failed for ' + email);
      const vl = await req('/auth/otp/verify-login', {
        method: 'POST',
        body: { email, otp: lg.json.data.devOtp, loginToken: lg.json.data.loginToken },
      });
      assert.equal(vl.status, 200);
      return vl.json.data.tokens.accessToken;
    }

    try {
      const [indToken, orgAToken, orgBToken, viewerToken, rejecteeToken] = await Promise.all([
        loginAfterRestart(${JSON.stringify(p1.indEmail)}),
        loginAfterRestart(${JSON.stringify(p1.orgAEmail)}),
        loginAfterRestart(${JSON.stringify(p1.orgBEmail)}),
        loginAfterRestart(${JSON.stringify(p1.viewerEmail)}),
        loginAfterRestart(${JSON.stringify(p1.rejecteeEmail)}),
      ]);

      // Verify Individual persistence after logout + cold restart
      const [profRes, skRes, recRes, savedRes, appsRes, learnRes, capEvRes] = await Promise.all([
        req('/profile', { token: indToken }),
        req('/profile/skills', { token: indToken }),
        req('/recommendations', { token: indToken }),
        req('/opportunities/saved', { token: indToken }),
        req('/applications', { token: indToken }),
        req('/intelligence/learning/progress', { token: indToken }),
        req('/capabilities/evidence', { token: indToken }),
      ]);

      assert.equal(profRes.json.data.profile.headline, 'Principal Distributed Architect');
      assert.equal(profRes.json.data.profile.onboardingCompleted, true);
      assert.equal(profRes.json.data.profile.targetRoleId, ${JSON.stringify(p1.targetRoleId)});
      const skillRow = (skRes.json.data.skills || []).find((s) => s.skillId === ${JSON.stringify(p1.catalogSkillId)});
      assert.equal(skillRow?.proficiency, 'EXPERT');
      const recRow = (recRes.json.recommendations || []).find((r) => r.id === ${JSON.stringify(p1.firstRecId)});
      assert.equal(recRow?.status, 'ACCEPTED');
      assert.ok((savedRes.json.data.savedOpportunities || []).some((o) => o.opportunityId === ${JSON.stringify(p1.oppId)} || o.id === ${JSON.stringify(p1.oppId)}));
      const appRow = (appsRes.json.data.applications || []).find((a) => a.id === ${JSON.stringify(p1.appId)});
      assert.equal(appRow?.status, 'INTERVIEW');
      assert.ok((learnRes.json.data.records || learnRes.json.data.progress || learnRes.json.data.items || []).some((lp) => lp.progressPct === 65));
      assert.ok((capEvRes.json.data.evidences || capEvRes.json.data.evidence || capEvRes.json.data.items || []).some((ev) => ev.title === 'Production Multi-Region Queue'));

      // Verify Organization persistence + rejectee blocked + removed member immediate revocation
      const [orgProfRes, orgDeptsRes, orgWfRes, orgSlRes, orgScenRes, orgLearnRes] = await Promise.all([
        req('/organization/profile', { token: orgAToken }),
        req('/organization/departments', { token: orgAToken }),
        req('/organization/workforce', { token: orgAToken }),
        req('/organization/talent/shortlist', { token: orgAToken }),
        req('/organization/planning/scenarios', { token: orgAToken }),
        req('/organization/learning/programs', { token: orgAToken }),
      ]);
      assert.equal(orgProfRes.json.data.profile.onboardingCompleted, true);
      assert.ok((orgDeptsRes.json.data.departments || []).some((d) => d.id === ${JSON.stringify(p1.deptId)}));
      assert.ok((orgWfRes.json.data.skills || []).some((s) => (s.skillName || s.name) === 'Distributed Tracing'));
      assert.ok((orgSlRes.json.data.items || []).some((i) => i.candidateId === ${JSON.stringify(p1.indProfileId)}));
      assert.ok((orgScenRes.json.data.items || []).some((sc) => sc.id === ${JSON.stringify(p1.scenId)}));
      assert.ok((orgLearnRes.json.data.items || []).some((p) => p.id === ${JSON.stringify(p1.programId)}));

      const vHeaders = { 'x-organization-id': ${JSON.stringify(p1.orgAId)} };
      const [rejAccess, orgBAccess, viewerBeforeRemove] = await Promise.all([
        req('/organization/departments', { token: rejecteeToken, headers: vHeaders }),
        req('/organization/departments', { token: orgBToken, headers: vHeaders }),
        req('/organization/departments', { token: viewerToken, headers: vHeaders }),
      ]);
      assert.equal(rejAccess.status, 403, 'Rejected invitee must not access Org A');
      assert.equal(orgBAccess.status, 403, 'Org B must not access Org A via x-organization-id');
      assert.equal(viewerBeforeRemove.status, 200, 'Accepted viewer retains read access across restart');

      const rmRes = await req('/organization/members/' + ${JSON.stringify(p1.viewerMembershipId)}, {
        method: 'DELETE',
        token: orgAToken,
      });
      assert.equal(rmRes.status, 200);
      const viewerAfterRemove = await req('/organization/departments', { token: viewerToken, headers: vHeaders });
      assert.equal(viewerAfterRemove.status, 403, 'Removed member immediately loses org session access');

      console.log(JSON.stringify({ ok: true }));
    } finally {
      await new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections?.();
      });
      await closeMongoConnection();
    }
  `;

  const p2 = await runChild(phase2Script);
  verify('2. Cold-Process 2: All Individual + Org state survives restart; rejectee & removed member revoked immediately', () => {
    assert.equal(p2.ok, true);
  });
} catch (err) {
  console.error('Phase 47 E2E Fatal Error:', err);
  failed++;
} finally {
  const cleanupClient = new MongoClient(testMongoUri);
  try {
    await cleanupClient.connect();
    await cleanupClient.db(testDbName).dropDatabase();
  } catch {
    // ignore cleanup errors
  } finally {
    await cleanupClient.close().catch(() => {});
  }
}

console.log(`\nPhase 47 E2E Local MongoDB Summary: Passed ${passed}, Failed ${failed}\n`);
process.exit(failed > 0 ? 1 : 0);
