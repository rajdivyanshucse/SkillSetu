import env from '../config/env.js';
import { checkDbConnection } from '../config/db.js';
import aiClient from './aiClient.service.js';
import metricsService from './metrics.service.js';

/**
 * Health check business service
 */
export const getSystemHealth = async () => {
  const uptimeSeconds = Math.floor(process.uptime());
  const memoryUsage = process.memoryUsage();
  const dbHealth = await checkDbConnection();

  // Non-blocking AI microservice probe
  let aiStatus = { status: 'unknown', available: false };
  try {
    const aiHealth = await aiClient.checkHealth();
    aiStatus = {
      status: aiHealth?.status === 'healthy' ? 'healthy' : 'online',
      available: true,
      service: aiHealth?.service || 'skillsetu-ai',
      version: aiHealth?.version || '1.0.0',
    };
  } catch (err) {
    aiStatus = {
      status: 'offline',
      available: false,
      circuitState: aiClient.getCircuitState()?.state || 'CLOSED',
      message: err.message || 'AI service is offline',
    };
  }

  // System overall health classification: production requires a real connected DB (never silent MemoryStore)
  const isDbPersistent = dbHealth.status === 'connected';
  const isHealthy = isDbPersistent || (!env.isProduction && (env.isDevelopment || env.isTest));
  const persistenceMode = isDbPersistent
    ? dbHealth.provider || 'database'
    : env.isProduction
      ? dbHealth.status === 'disconnected'
        ? 'disconnected'
        : 'unconfigured'
      : 'ephemeral_memory';

  return {
    status: isHealthy ? 'healthy' : 'degraded',
    service: 'SkillSetu Core API',
    version: '1.0.0',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
    uptime: {
      seconds: uptimeSeconds,
      formatted: `${Math.floor(uptimeSeconds / 3600)}h ${Math.floor((uptimeSeconds % 3600) / 60)}m ${uptimeSeconds % 60}s`,
    },
    database: {
      provider: dbHealth.provider || 'postgresql',
      status: dbHealth.status,
      persistent: isDbPersistent,
      persistenceMode,
      ...(dbHealth.latencyMs !== undefined && { latencyMs: dbHealth.latencyMs }),
      ...(dbHealth.message && { message: dbHealth.message }),
      ...(dbHealth.error && { message: dbHealth.error }),
      pgvector: {
        available: (dbHealth.provider || 'postgresql') === 'postgresql' && isDbPersistent,
        dimension: 384,
      },
    },
    aiService: aiStatus,
    metrics: {
      totalRequests: metricsService.totalRequests,
      slowRequests: metricsService.slowRequests,
      activeBackgroundJobs: metricsService.jobMetrics.running,
    },
    system: {
      nodeVersion: process.version,
      platform: process.platform,
      memory: {
        rssMb: (memoryUsage.rss / 1024 / 1024).toFixed(2),
        heapUsedMb: (memoryUsage.heapUsed / 1024 / 1024).toFixed(2),
        heapTotalMb: (memoryUsage.heapTotal / 1024 / 1024).toFixed(2),
      },
    },
  };
};

/**
 * Readiness probe business logic
 */
export const getSystemReadiness = async () => {
  const dbHealth = await checkDbConnection();
  const isDbPersistent = dbHealth.status === 'connected';
  const isDbReady = isDbPersistent || (!env.isProduction && (env.isDevelopment || env.isTest));
  const persistenceMode = isDbPersistent
    ? dbHealth.provider || 'database'
    : env.isProduction
      ? dbHealth.status === 'disconnected'
        ? 'disconnected'
        : 'unconfigured'
      : 'ephemeral_memory';

  return {
    ready: isDbReady,
    status: isDbReady ? 'ready' : 'not_ready',
    timestamp: new Date().toISOString(),
    dependencies: {
      database: dbHealth.status,
      provider: dbHealth.provider || 'postgresql',
      persistent: isDbPersistent,
      persistenceMode,
      aiService: aiClient.getCircuitState()?.state || 'CLOSED',
    },
  };
};

export default {
  getSystemHealth,
  getSystemReadiness,
};
