import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';
import env from './env.js';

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
  department: ['departments', 'organizations'],
  organizationSkill: ['organizationSkills', 'organizations', 'skills'],
  futureSkill: ['futureSkills', 'organizations', 'skills'],
  talentShortlist: ['talentShortlists', 'organizations', 'users'],
  planningScenario: ['planningScenarios', 'organizations', 'planningRoadmapActions'],
  planningRoadmapAction: ['planningRoadmapActions', 'planningScenarios'],
  organizationLearningProgram: ['organizationLearningPrograms', 'organizations'],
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
let mongoQueue = Promise.resolve();

const enqueueMongoOp = (task) => {
  const next = mongoQueue.then(task, task);
  mongoQueue = next.catch(() => {});
  return next;
};

export const isMongoConfigured = () => Boolean(env.mongodbUri) && !env.isTest;

export const getPersistedCollectionNames = () => [...ALL_PERSISTED_KEYS];

export const getCollectionsForModel = (modelName) => MODEL_TO_COLLECTIONS[modelName] || [];

const getMongoDb = async () => {
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is not configured');
  }

  if (!globalForMongo.__skillsetuMongoClientPromise) {
    const client = new MongoClient(env.mongodbUri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 10,
    });
    globalForMongo.__skillsetuMongoClientPromise = client.connect().catch((err) => {
      globalForMongo.__skillsetuMongoClientPromise = null;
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

      for (const rawDoc of docs) {
        const { mapKey, record } = sanitizeMongoDoc(rawDoc);
        if (mapKey) {
          targetMap.set(mapKey, record);
        }
      }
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

      const isSeeded = SEEDED_COLLECTIONS.has(key);
      const allMapKeys = [];
      const ops = [];

      for (const [mapKey, record] of targetMap.entries()) {
        const keyStr = String(mapKey);
        allMapKeys.push(keyStr);
        // Store composite/lookup Map key in _id while preserving the original entity record.id (e.g., UUID)
        ops.push({
          replaceOne: {
            filter: { _id: keyStr },
            replacement: { _id: keyStr, ...record },
            upsert: true,
          },
        });
      }

      if (!isSeeded) {
        ops.push({
          deleteMany: {
            filter: { _id: { $nin: allMapKeys } },
          },
        });
      }

      if (ops.length > 0) {
        await collection.bulkWrite(ops, { ordered: false });
      }
    })
  );
};

export const runWithMongoSync = async (store, modelName, methodName, execFn) => {
  const keys = MODEL_TO_COLLECTIONS[modelName] || [];
  if (keys.length === 0 || !isMongoConfigured()) {
    return execFn();
  }

  return enqueueMongoOp(async () => {
    const db = await getMongoDb();
    await syncCollectionsFromMongo(db, store, keys);
    const result = await execFn();
    if (WRITE_METHODS.has(methodName)) {
      await persistCollectionsToMongo(db, store, keys);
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
    const db = await getMongoDb();
    const touchedKeys = new Set(coreTxKeys);

    // Sync baseline core auth/profile collections first, then sync any domain collection accessed inside tx lazily if needed
    await syncCollectionsFromMongo(db, store, coreTxKeys);

    const txProxy = new Proxy(store, {
      get(target, prop) {
        if (typeof prop === 'string' && MODEL_TO_COLLECTIONS[prop]) {
          for (const col of MODEL_TO_COLLECTIONS[prop]) {
            touchedKeys.add(col);
          }
        }
        return target[prop];
      },
    });

    const result = await execFn(txProxy);
    await persistCollectionsToMongo(db, store, Array.from(touchedKeys));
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
