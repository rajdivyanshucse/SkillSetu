import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';
import env from './env.js';

const globalForMongo = globalThis;

const SEEDED_COLLECTIONS = new Set([
  'users',
  'individualProfiles',
  'organizations',
  'organizationMembers',
  'departments',
  'userSkills',
  'experiences',
  'educations',
  'organizationSkills',
  'futureSkills',
  'talentShortlists',
  'planningScenarios',
  'planningRoadmapActions',
  'organizationLearningPrograms',
]);

const MUTABLE_MAP_COLLECTIONS = [
  'users',
  'individualProfiles',
  'organizations',
  'organizationMembers',
  'departments',
  'userSkills',
  'experiences',
  'educations',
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
  'recommendationFeedback',
  'organizationSkills',
  'futureSkills',
  'talentShortlists',
  'planningScenarios',
  'planningRoadmapActions',
  'organizationLearningPrograms',
];

const ALL_PERSISTED_KEYS = [...MUTABLE_MAP_COLLECTIONS, 'authAuditLogs'];

const MODEL_TO_COLLECTIONS = {
  user: ['users', 'individualProfiles', 'organizations', 'organizationMembers'],
  individualProfile: ['individualProfiles', 'users', 'userSkills', 'experiences', 'educations'],
  userSkill: ['userSkills', 'individualProfiles'],
  experience: ['experiences', 'individualProfiles'],
  education: ['educations', 'individualProfiles'],
  organization: ['organizations', 'organizationMembers', 'departments'],
  organizationMember: ['organizationMembers', 'organizations', 'users'],
  department: ['departments', 'organizations'],
  organizationSkill: ['organizationSkills', 'organizations'],
  futureSkill: ['futureSkills', 'organizations'],
  talentShortlist: ['talentShortlists', 'organizations'],
  planningScenario: ['planningScenarios', 'organizations'],
  planningRoadmapAction: ['planningRoadmapActions', 'planningScenarios'],
  organizationLearningProgram: ['organizationLearningPrograms', 'organizations'],
  authSession: ['authSessions', 'users', 'individualProfiles', 'organizations', 'organizationMembers'],
  emailVerificationToken: ['emailVerificationTokens', 'users'],
  passwordResetToken: ['passwordResetTokens', 'users'],
  authOtp: ['authOtps'],
  authAuditLog: ['authAuditLogs'],
  savedOpportunity: ['savedOpportunities'],
  application: ['applications'],
  growthMilestone: ['growthMilestones'],
  growthProject: ['growthProjects'],
  learningProgress: ['learningProgress'],
  capabilityEvidence: ['capabilityEvidences'],
  developmentRoadmap: ['developmentRoadmaps'],
  capabilityDevelopmentPlan: ['capabilityDevelopmentPlans'],
  roadmapStageProgress: ['roadmapStageProgresses'],
  roadmapReevaluation: ['roadmapReevaluations'],
  recommendationFeedback: ['recommendationFeedback'],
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

const captureSeedIds = (store) => {
  if (seedIdsByCollection) return seedIdsByCollection;
  seedIdsByCollection = {};
  for (const key of MUTABLE_MAP_COLLECTIONS) {
    const map = store[key];
    seedIdsByCollection[key] = new Set(map instanceof Map ? map.keys() : []);
  }
  return seedIdsByCollection;
};

const sanitizeMongoDoc = (doc) => {
  if (!doc) return doc;
  const { _id, ...rest } = doc;
  if (!rest.id && _id) {
    rest.id = String(_id);
  }
  return rest;
};

const syncCollectionsFromMongo = async (db, store, keys) => {
  const seedIdsMap = captureSeedIds(store);
  const persistedKeys = keys.filter((k) => ALL_PERSISTED_KEYS.includes(k));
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
          const clean = sanitizeMongoDoc(rawDoc);
          if (clean?.id) byId.set(clean.id, clean);
        }
        store.authAuditLogs = Array.from(byId.values());
        return;
      }

      const targetMap = store[key];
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
        const clean = sanitizeMongoDoc(rawDoc);
        if (clean?.id) {
          targetMap.set(clean.id, clean);
        }
      }
    })
  );
};

const persistCollectionsToMongo = async (db, store, keys) => {
  const persistedKeys = keys.filter((k) => ALL_PERSISTED_KEYS.includes(k));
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

      const targetMap = store[key];
      if (!(targetMap instanceof Map)) return;

      const isSeeded = SEEDED_COLLECTIONS.has(key);
      const allIds = [];
      const ops = [];

      for (const [id, record] of targetMap.entries()) {
        allIds.push(id);
        ops.push({
          replaceOne: {
            filter: { _id: id },
            replacement: { _id: id, ...record, id },
            upsert: true,
          },
        });
      }

      if (!isSeeded) {
        ops.push({
          deleteMany: {
            filter: { _id: { $nin: allIds } },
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
    return execFn();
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
    await syncCollectionsFromMongo(db, store, coreTxKeys);
    const result = await execFn();
    await persistCollectionsToMongo(db, store, coreTxKeys);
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
