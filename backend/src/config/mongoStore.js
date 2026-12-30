import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';
import env from './env.js';
import { ApiError } from '../utils/apiError.js';

const globalForMongo = globalThis;

// Collections pre-populated in MemoryStore._seedInitialCatalog();
// Mongo sync preserves seeded entries while merging/updating persisted DB additions.
const SEEDED_COLLECTIONS = new Set([
  'users',
  'individualProfiles',
  'organizations',
  'organizationMembers',
  'departments',
  'skills',
  'roles',
  'roleSkills',
  'opportunities',
  'advertisedCompensations',
  'learningPaths',
  'learningResources',
  'userSkills',
  'experiences',
  'educations',
  'organizationSkills',
  'futureSkills',
  'talentShortlists',
  'planningScenarios',
  'planningRoadmapActions',
  'organizationLearningPrograms',
  'skillDemandObservations',
  'roleDemandObservations',
]);

// Complete 53-model MongoDB adapter collection inventory (52 Map collections + authAuditLogs array)
const MUTABLE_MAP_COLLECTIONS = [
  'users',
  'individualProfiles',
  'organizations',
  'organizationMembers',
  'departments',
  'skills',
  'roles',
  'roleSkills',
  'skillEmbeddings',
  'userSkills',
  'experiences',
  'educations',
  'opportunities',
  'opportunitySkills',
  'advertisedCompensations',
  'learningPaths',
  'learningModules',
  'learningResources',
  'authSessions',
  'authOtps',
  'emailVerificationTokens',
  'passwordResetTokens',
  'savedOpportunities',
  'applications',
  'growthMilestones',
  'growthProjects',
  'learningProgress',
  'capabilityEvidences',
  'developmentRoadmaps',
  'capabilityDevelopmentPlans',
  'roadmapStageProgresses',
  'roadmapReevaluations',
  'skillDemandObservations',
  'roleDemandObservations',
  'demandForecasts',
  'demandTrendSnapshots',
  'recommendations',
  'recommendationFeedback',
  'organizationSkills',
  'futureSkills',
  'talentShortlists',
  'planningScenarios',
  'planningRoadmapActions',
  'organizationLearningPrograms',
  'dataSources',
  'datasets',
  'datasetVersions',
  'ingestionJobRecords',
  'ingestionRecords',
  'dataQualityReports',
  'quarantinedRecords',
  'externalTaxonomyMappings',
];

const ALL_PERSISTED_KEYS = [...MUTABLE_MAP_COLLECTIONS, 'authAuditLogs'];

const MODEL_TO_COLLECTIONS = {
  user: ['users', 'individualProfiles', 'organizations', 'organizationMembers', 'userSkills', 'skills'],
  individualProfile: ['individualProfiles', 'users', 'roles', 'userSkills', 'skills', 'experiences', 'educations', 'growthMilestones', 'growthProjects'],
  skill: ['skills', 'skillEmbeddings', 'roleSkills', 'userSkills'],
  role: ['roles', 'roleSkills', 'skills'],
  roleSkill: ['roleSkills', 'roles', 'skills'],
  skillEmbedding: ['skillEmbeddings', 'skills'],
  userSkill: ['userSkills', 'individualProfiles', 'skills'],
  experience: ['experiences', 'individualProfiles'],
  education: ['educations', 'individualProfiles'],
  opportunity: ['opportunities', 'opportunitySkills', 'skills', 'advertisedCompensations', 'organizations'],
  opportunitySkill: ['opportunitySkills', 'opportunities', 'skills'],
  advertisedCompensation: ['advertisedCompensations', 'opportunities', 'roles'],
  organization: ['organizations', 'organizationMembers', 'departments', 'organizationSkills', 'skills'],
  organizationMember: ['organizationMembers', 'organizations', 'users', 'individualProfiles'],
  department: ['departments', 'organizations', 'roles', 'planningRoadmapActions'],
  organizationSkill: ['organizationSkills', 'organizations', 'skills'],
  futureSkill: ['futureSkills', 'organizations', 'skills'],
  talentShortlist: ['talentShortlists', 'organizations', 'users', 'individualProfiles', 'userSkills', 'skills', 'experiences'],
  planningScenario: ['planningScenarios', 'organizations', 'planningRoadmapActions'],
  planningRoadmapAction: ['planningRoadmapActions', 'planningScenarios', 'skills', 'departments'],
  organizationLearningProgram: ['organizationLearningPrograms', 'organizations', 'skills'],
  authSession: ['authSessions', 'users', 'individualProfiles', 'organizations', 'organizationMembers'],
  emailVerificationToken: ['emailVerificationTokens', 'users'],
  passwordResetToken: ['passwordResetTokens', 'users'],
  authOtp: ['authOtps'],
  authAuditLog: ['authAuditLogs'],
  savedOpportunity: ['savedOpportunities', 'opportunities', 'advertisedCompensations'],
  application: ['applications', 'opportunities', 'advertisedCompensations'],
  growthMilestone: ['growthMilestones', 'individualProfiles'],
  growthProject: ['growthProjects', 'individualProfiles'],
  learningPath: ['learningPaths', 'learningModules', 'learningResources'],
  learningModule: ['learningModules', 'learningPaths', 'learningResources'],
  learningResource: ['learningResources', 'learningPaths', 'learningModules', 'skills'],
  learningProgress: ['learningProgress', 'learningResources', 'learningPaths', 'skills'],
  capabilityEvidence: ['capabilityEvidences', 'individualProfiles', 'skills'],
  developmentRoadmap: ['developmentRoadmaps', 'capabilityDevelopmentPlans', 'roadmapStageProgresses', 'roadmapReevaluations'],
  capabilityDevelopmentPlan: ['capabilityDevelopmentPlans', 'developmentRoadmaps', 'skills'],
  roadmapStageProgress: ['roadmapStageProgresses', 'developmentRoadmaps'],
  roadmapReevaluation: ['roadmapReevaluations', 'developmentRoadmaps'],
  skillDemandObservation: ['skillDemandObservations', 'skills'],
  roleDemandObservation: ['roleDemandObservations', 'roles'],
  demandForecast: ['demandForecasts', 'skills', 'roles'],
  demandTrendSnapshot: ['demandTrendSnapshots', 'skills'],
  recommendation: ['recommendations', 'users', 'skills', 'roles'],
  recommendationFeedback: ['recommendationFeedback', 'recommendations'],
  dataSource: ['dataSources', 'datasets'],
  dataset: ['datasets', 'dataSources', 'datasetVersions'],
  datasetVersion: ['datasetVersions', 'datasets', 'dataSources'],
  ingestionJobRecord: ['ingestionJobRecords', 'datasetVersions'],
  ingestionRecord: ['ingestionRecords', 'datasetVersions'],
  dataQualityReport: ['dataQualityReports', 'datasetVersions'],
  quarantinedRecord: ['quarantinedRecords', 'datasetVersions'],
  externalTaxonomyMapping: ['externalTaxonomyMappings', 'skills', 'roles'],
};

const WRITE_METHODS = new Set([
  'create',
  'createMany',
  'update',
  'updateMany',
  'upsert',
  'delete',
  'deleteMany',
]);

let seedIdsByCollection = null;
const lastSyncedKeysByCollection = new Map();
let mongoQueue = Promise.resolve();

const enqueueMongoOp = (task) => {
  const next = mongoQueue.then(task, task);
  mongoQueue = next.catch(() => {});
  return next;
};

export const isMongoConfigured = () => Boolean(env.mongodbUri) && (!env.isTest || env.enableTestMongo);

export const getPersistedCollectionNames = () => [...ALL_PERSISTED_KEYS];

export const getCollectionsForModel = (modelName) => MODEL_TO_COLLECTIONS[modelName] || [];

const MONGODB_INDEX_SPECS = [
  ['users', { email: 1 }, { unique: true, name: 'idx_users_email_unique' }],
  ['users', { googleId: 1 }, { sparse: true, name: 'idx_users_google_id' }],
  ['individualProfiles', { userId: 1 }, { unique: true, name: 'idx_individual_profiles_user_unique' }],
  ['organizations', { name: 1 }, { name: 'idx_organizations_name' }],
  ['organizationMembers', { organizationId: 1, userId: 1 }, { unique: true, name: 'idx_org_members_org_user_unique' }],
  ['organizationMembers', { userId: 1, status: 1 }, { name: 'idx_org_members_user_status' }],
  ['departments', { organizationId: 1 }, { name: 'idx_departments_org' }],
  ['organizationSkills', { organizationId: 1, skillId: 1 }, { unique: true, name: 'idx_org_skills_org_skill_unique' }],
  ['futureSkills', { organizationId: 1, skillId: 1, planningHorizon: 1 }, { unique: true, name: 'idx_future_skills_org_skill_horizon_unique' }],
  ['talentShortlists', { organizationId: 1, candidateId: 1 }, { unique: true, name: 'idx_talent_shortlist_org_cand_unique' }],
  ['planningScenarios', { organizationId: 1, status: 1 }, { name: 'idx_planning_scenarios_org_status' }],
  ['planningRoadmapActions', { organizationId: 1 }, { name: 'idx_planning_actions_org' }],
  ['organizationLearningPrograms', { organizationId: 1, status: 1 }, { name: 'idx_org_learning_programs_org_status' }],
  ['authSessions', { userId: 1 }, { name: 'idx_auth_sessions_user' }],
  ['authSessions', { refreshTokenHash: 1 }, { name: 'idx_auth_sessions_refresh_hash' }],
  ['authOtps', { email: 1, purpose: 1, createdAt: -1 }, { name: 'idx_auth_otps_email_purpose_created' }],
  ['emailVerificationTokens', { tokenHash: 1 }, { name: 'idx_email_verif_hash' }],
  ['passwordResetTokens', { tokenHash: 1 }, { name: 'idx_pwd_reset_hash' }],
  ['savedOpportunities', { userId: 1, opportunityId: 1 }, { unique: true, name: 'idx_saved_opps_user_opp_unique' }],
  ['applications', { userId: 1, opportunityId: 1 }, { name: 'idx_applications_user_opp' }],
  ['userSkills', { profileId: 1, skillId: 1 }, { unique: true, name: 'idx_user_skills_profile_skill_unique' }],
  ['capabilityEvidences', { userId: 1, skillId: 1 }, { name: 'idx_capability_evidences_user_skill' }],
  ['developmentRoadmaps', { userId: 1 }, { name: 'idx_dev_roadmaps_user' }],
  ['learningProgress', { userId: 1, resourceId: 1 }, { name: 'idx_learning_progress_user_resource' }],
  ['recommendations', { userId: 1, status: 1 }, { name: 'idx_recommendations_user_status' }],
  ['recommendations', { organizationId: 1, status: 1 }, { name: 'idx_recommendations_org_status' }],
  ['authAuditLogs', { userId: 1, createdAt: -1 }, { name: 'idx_auth_audit_logs_user_created' }],
];

export const ensureMongoIndexes = async (db) => {
  if (globalForMongo.__skillsetuMongoIndexesPromise) {
    return globalForMongo.__skillsetuMongoIndexesPromise;
  }

  globalForMongo.__skillsetuMongoIndexesPromise = (async () => {
    const results = await Promise.allSettled(
      MONGODB_INDEX_SPECS.map(([collectionName, keys, options]) =>
        db.collection(collectionName).createIndex(keys, { background: true, ...options })
      )
    );
    return {
      attempted: MONGODB_INDEX_SPECS.length,
      succeeded: results.filter((r) => r.status === 'fulfilled').length,
      warnings: results
        .filter((r) => r.status === 'rejected')
        .map((r) => r.reason?.message || 'Index creation warning'),
    };
  })().catch((err) => {
    globalForMongo.__skillsetuMongoIndexesPromise = null;
    return { attempted: MONGODB_INDEX_SPECS.length, succeeded: 0, warnings: [err.message] };
  });

  return globalForMongo.__skillsetuMongoIndexesPromise;
};

const resetCachedClient = () => {
  globalForMongo.__skillsetuMongoClientPromise = null;
  globalForMongo.__skillsetuMongoIndexesPromise = null;
};

export const closeMongoConnection = async () => {
  const clientPromise = globalForMongo.__skillsetuMongoClientPromise;
  resetCachedClient();
  lastSyncedKeysByCollection.clear();
  if (!clientPromise) return;
  try {
    const client = await clientPromise;
    await client.close();
  } catch {
    // Ignore close errors on already-failed client
  }
};

const getMongoDb = async () => {
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is not configured');
  }

  if (!globalForMongo.__skillsetuMongoClientPromise) {
    const client = new MongoClient(env.mongodbUri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 20000,
      maxPoolSize: 10,
      retryWrites: true,
    });
    client.on('topologyClosed', resetCachedClient);
    globalForMongo.__skillsetuMongoClientPromise = client
      .connect()
      .then(async (connected) => {
        const db = env.mongodbDbName ? connected.db(env.mongodbDbName) : connected.db('skillsetu');
        await ensureMongoIndexes(db);
        return connected;
      })
      .catch((err) => {
        resetCachedClient();
        throw err;
      });
  }

  const client = await globalForMongo.__skillsetuMongoClientPromise;
  return env.mongodbDbName ? client.db(env.mongodbDbName) : client.db('skillsetu');
};

const getStoreMap = (store, key) => {
  if (key === 'learningProgress') return store.learningProgressStore;
  return store[key];
};

const captureSeedIds = (store) => {
  if (seedIdsByCollection) return seedIdsByCollection;
  seedIdsByCollection = {};
  for (const key of MUTABLE_MAP_COLLECTIONS) {
    const map = getStoreMap(store, key);
    seedIdsByCollection[key] = new Set(map instanceof Map ? map.keys() : []);
  }
  return seedIdsByCollection;
};

const sanitizeMongoDoc = (doc) => {
  if (!doc) return { mapKey: null, record: doc };
  const { _id, _mapKey, ...rest } = doc;
  const mapKey = _mapKey ? String(_mapKey) : (_id !== undefined && _id !== null ? String(_id) : (rest.id ? String(rest.id) : null));
  if (!rest.id && mapKey) {
    rest.id = mapKey;
  }
  return { mapKey, record: rest };
};

const syncCollectionsFromMongo = async (db, store, keys) => {
  const seedIdsMap = captureSeedIds(store);
  const persistedKeys = Array.from(new Set(keys)).filter((k) => ALL_PERSISTED_KEYS.includes(k));
  if (persistedKeys.length === 0) return;

  await Promise.all(
    persistedKeys.map(async (key) => {
      const docs = await db.collection(key).find({}).toArray();

      if (key === 'authAuditLogs') {
        const byId = new Map();
        for (const existing of store.authAuditLogs || []) {
          if (existing?.id) byId.set(existing.id, existing);
        }
        for (const rawDoc of docs) {
          const { record } = sanitizeMongoDoc(rawDoc);
          if (record?.id) byId.set(record.id, record);
        }
        store.authAuditLogs = Array.from(byId.values());
        return;
      }

      const targetMap = getStoreMap(store, key);
      if (!(targetMap instanceof Map)) return;

      const seedIds = seedIdsMap[key] || new Set();
      const isSeeded = SEEDED_COLLECTIONS.has(key);

      if (!isSeeded) {
        targetMap.clear();
      } else {
        for (const id of Array.from(targetMap.keys())) {
          if (!seedIds.has(id)) {
            targetMap.delete(id);
          }
        }
      }

      const syncedKeys = new Set();
      for (const rawDoc of docs) {
        const { mapKey, record } = sanitizeMongoDoc(rawDoc);
        if (mapKey) {
          targetMap.set(mapKey, record);
          syncedKeys.add(mapKey);
        }
      }
      lastSyncedKeysByCollection.set(key, syncedKeys);
    })
  );
};

const persistCollectionsToMongo = async (db, store, keys) => {
  const persistedKeys = Array.from(new Set(keys)).filter((k) => ALL_PERSISTED_KEYS.includes(k));
  if (persistedKeys.length === 0) return;

  await Promise.all(
    persistedKeys.map(async (key) => {
      const collection = db.collection(key);

      if (key === 'authAuditLogs') {
        const entries = store.authAuditLogs || [];
        if (entries.length === 0) return;
        const ops = entries.map((entry) => {
          const id = entry.id || crypto.randomUUID();
          return {
            replaceOne: {
              filter: { _id: id },
              replacement: { _id: id, ...entry, id },
              upsert: true,
            },
          };
        });
        await collection.bulkWrite(ops, { ordered: false });
        return;
      }

      const targetMap = getStoreMap(store, key);
      if (!(targetMap instanceof Map)) return;

      const prevSyncedKeys = lastSyncedKeysByCollection.get(key) || new Set();
      const allMapKeys = [];
      const ops = [];

      for (const [mapKey, record] of targetMap.entries()) {
        const keyStr = String(mapKey);
        allMapKeys.push(keyStr);
        // Preserve composite/lookup Map key in _id and _mapKey while keeping the domain record.id UUID intact
        ops.push({
          replaceOne: {
            filter: { _id: keyStr },
            replacement: { _id: keyStr, _mapKey: keyStr, ...record },
            upsert: true,
          },
        });
      }

      const deletedKeys = Array.from(prevSyncedKeys).filter((id) => !targetMap.has(id));
      if (deletedKeys.length > 0) {
        ops.push({
          deleteMany: {
            filter: { _id: { $in: deletedKeys } },
          },
        });
      }

      if (ops.length > 0) {
        await collection.bulkWrite(ops, { ordered: false });
      }
      lastSyncedKeysByCollection.set(key, new Set(allMapKeys));
    })
  );
};

const wrapMongoInfraError = (err) => {
  if (err instanceof ApiError) {
    throw err;
  }
  const rawMsg = String(err?.message || 'Unknown MongoDB error').replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[REDACTED_URI]');
  const msg = rawMsg.toLowerCase();
  if (!env.isProduction) {
    console.error(`[MongoStore] Operation error: ${rawMsg}`);
  }
  if (
    msg.includes('topology') ||
    msg.includes('server selection') ||
    msg.includes('econnrefused') ||
    msg.includes('timeout') ||
    msg.includes('socket')
  ) {
    resetCachedClient();
  }
  throw ApiError.serviceUnavailable(
    'Persistent MongoDB operation failed; verify database connectivity and configuration.',
    'DATABASE_UNAVAILABLE'
  );
};

export const runWithMongoSync = async (store, modelName, methodName, execFn) => {
  const keys = MODEL_TO_COLLECTIONS[modelName] || [];
  if (keys.length === 0 || !isMongoConfigured()) {
    return execFn();
  }

  return enqueueMongoOp(async () => {
    let db;
    try {
      db = await getMongoDb();
      await syncCollectionsFromMongo(db, store, keys);
    } catch (err) {
      wrapMongoInfraError(err);
    }

    const result = await execFn();

    if (WRITE_METHODS.has(methodName)) {
      try {
        await persistCollectionsToMongo(db, store, keys);
      } catch (err) {
        wrapMongoInfraError(err);
      }
    }
    return result;
  });
};

export const runTransactionWithMongoSync = async (store, execFn) => {
  if (!isMongoConfigured()) {
    return execFn(store);
  }

  const coreTxKeys = [
    'users',
    'individualProfiles',
    'organizations',
    'organizationMembers',
    'authSessions',
    'authOtps',
    'emailVerificationTokens',
    'passwordResetTokens',
    'authAuditLogs',
  ];

  return enqueueMongoOp(async () => {
    let db;
    try {
      db = await getMongoDb();
      await syncCollectionsFromMongo(db, store, coreTxKeys);
    } catch (err) {
      wrapMongoInfraError(err);
    }

    const syncedCols = new Set(coreTxKeys);
    const touchedKeys = new Set(coreTxKeys);

    const txProxy = new Proxy(store, {
      get(target, prop) {
        const value = target[prop];
        if (typeof prop !== 'string' || !MODEL_TO_COLLECTIONS[prop] || !value || typeof value !== 'object') {
          return value;
        }
        const modelCols = MODEL_TO_COLLECTIONS[prop];
        for (const col of modelCols) {
          touchedKeys.add(col);
        }
        return new Proxy(value, {
          get(modelTarget, methodProp) {
            const fn = modelTarget[methodProp];
            if (typeof fn !== 'function') return fn;
            return async (...args) => {
              const missingCols = modelCols.filter((c) => !syncedCols.has(c));
              if (missingCols.length > 0) {
                try {
                  await syncCollectionsFromMongo(db, store, missingCols);
                  missingCols.forEach((c) => syncedCols.add(c));
                } catch (err) {
                  wrapMongoInfraError(err);
                }
              }
              return fn.apply(modelTarget, args);
            };
          },
        });
      },
    });

    const result = await execFn(txProxy);
    try {
      await persistCollectionsToMongo(db, store, Array.from(touchedKeys));
    } catch (err) {
      wrapMongoInfraError(err);
    }
    return result;
  });
};

export const checkMongoConnection = async () => {
  if (!env.mongodbUri) {
    return {
      provider: 'mongodb',
      status: 'unconfigured',
      message: 'MONGODB_URI is not configured in environment',
    };
  }

  const start = Date.now();
  try {
    const db = await getMongoDb();
    await db.command({ ping: 1 });
    return {
      provider: 'mongodb',
      status: 'connected',
      latencyMs: Date.now() - start,
    };
  } catch (error) {
    return {
      provider: 'mongodb',
      status: 'disconnected',
      error: error.message || 'Unable to establish MongoDB connection',
    };
  }
};
