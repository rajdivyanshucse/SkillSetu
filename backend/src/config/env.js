import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from backend root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const rawDatabaseUrl = (process.env.DATABASE_URL || '').replace(/^["']|["']$/g, '').trim();
const explicitMongoUri = (process.env.MONGODB_URI || process.env.MONGO_URI || '').replace(/^["']|["']$/g, '').trim();
const isMongoInDatabaseUrl = /^mongodb(\+srv)?:\/\//i.test(rawDatabaseUrl);
const effectiveMongoUri = explicitMongoUri || (isMongoInDatabaseUrl ? rawDatabaseUrl : '');
const effectivePostgresUrl = isMongoInDatabaseUrl ? '' : rawDatabaseUrl;
const isProductionEnv = process.env.NODE_ENV === 'production';

if (isMongoInDatabaseUrl && !explicitMongoUri && process.env.NODE_ENV !== 'test') {
  console.warn(
    '[Config] Detected MongoDB URI in DATABASE_URL; routing persistence to MongoDB adapter. Set MONGODB_URI directly and reserve DATABASE_URL for PostgreSQL to avoid Prisma CLI validation warnings.'
  );
}

const env = {
  port: Number.parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: isProductionEnv,
  isDevelopment: (process.env.NODE_ENV || 'development') === 'development',
  isTest: process.env.NODE_ENV === 'test',
  enableTestMongo: process.env.RUN_MONGO_INTEGRATION_TESTS === 'true',
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '').trim(),
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.replace(/\/+$/, '').trim())
    .filter(Boolean),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  databaseUrl: effectivePostgresUrl,
  mongodbUri: effectiveMongoUri,
  mongodbDbName: (process.env.MONGODB_DB_NAME || '').replace(/^["']|["']$/g, '').trim(),
  databaseUrlMisconfiguredAsMongo: isMongoInDatabaseUrl && !explicitMongoUri,

  // JWT & Auth Configuration (no fallback defaults allowed in production)
  jwt: {
    accessSecret:
      process.env.JWT_ACCESS_SECRET ||
      (isProductionEnv ? '' : 'skillsetu_jwt_access_fallback_secret_key_2026'),
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshSecret:
      process.env.JWT_REFRESH_SECRET ||
      (isProductionEnv ? '' : 'skillsetu_jwt_refresh_fallback_secret_key_2026'),
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  // Token Expirations (Minutes)
  emailVerificationExpiresMinutes: Number.parseInt(process.env.EMAIL_VERIFICATION_EXPIRES_MINUTES || '1440', 10),
  passwordResetExpiresMinutes: Number.parseInt(process.env.PASSWORD_RESET_EXPIRES_MINUTES || '60', 10),
  authCookieSecure: process.env.AUTH_COOKIE_SECURE === 'true',

  // Google OAuth Configuration
  google: {
    clientId: (process.env.GOOGLE_CLIENT_ID || '').replace(/^["']|["']$/g, '').trim(),
    clientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').replace(/^["']|["']$/g, '').trim(),
  },

  // SMTP Email Configuration (Nodemailer)
  smtp: {
    service: (process.env.SMTP_SERVICE || '').replace(/^["']|["']$/g, '').trim(),
    host: (process.env.SMTP_HOST || '').replace(/^["']|["']$/g, '').trim().replace(/^smpt\.gmail\.com$/i, 'smtp.gmail.com'),
    port: Number.parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    user: (process.env.SMTP_USER || '').replace(/^["']|["']$/g, '').trim(),
    pass: (process.env.SMTP_PASS || '').replace(/^["']|["']$/g, '').trim(),
    from: (process.env.SMTP_FROM || process.env.EMAIL_FROM || 'SkillSetu Security <no-reply@skillsetu.com>').replace(/^["']|["']$/g, '').trim(),
  },

  // OTP Configuration
  otp: {
    expiresMinutes: Number.parseInt(process.env.OTP_EXPIRES_MINUTES || process.env.OTP_EXPIRY_MINUTES || '10', 10),
    maxAttempts: Number.parseInt(process.env.OTP_MAX_ATTEMPTS || '5', 10),
    resendCooldownSeconds: Number.parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '60', 10),
  },

  // Development Helpers
  authDevShowOtp: process.env.AUTH_DEV_SHOW_OTP === 'true',

  // Rate Limiting
  rateLimit: {
    windowMs: Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    max: Number.parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
  },
  authRateLimit: {
    windowMs: Number.parseInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS || '900000', 10),
    max: Number.parseInt(process.env.AUTH_RATE_LIMIT_MAX || '20', 10),
  },
  bodySizeLimit: process.env.BODY_SIZE_LIMIT || '1mb',

  // AI Service Configuration (FastAPI)
  aiService: {
    url: process.env.AI_SERVICE_URL || 'http://127.0.0.1:8001',
    apiKey:
      process.env.AI_SERVICE_API_KEY ||
      (isProductionEnv ? '' : 'sk-skillsetu-ai-dev-secret-key'),
    timeoutMs: Number.parseInt(process.env.AI_TIMEOUT_MS || '5000', 10),
  },

  // Semantic & Embedding Configuration (Phase 34)
  embedding: {
    mode: process.env.EMBEDDING_MODE || 'MULTILINGUAL',
    model: process.env.EMBEDDING_MODEL || 'paraphrase-multilingual-MiniLM-L12-v2',
    englishModel: 'all-MiniLM-L6-v2',
    multilingualModel: 'paraphrase-multilingual-MiniLM-L12-v2',
    dimension: Number.parseInt(process.env.EMBEDDING_DIMENSION || '384', 10),
    supportedLanguages: ['en', 'hi', 'de', 'fr', 'es', 'pa'],
    testedLanguages: ['en', 'hi', 'de', 'fr', 'es'],
  },
};

// Runtime validation
if (Number.isNaN(env.port)) {
  console.warn('[Config] Invalid PORT specified in environment. Defaulting to 5000.');
  env.port = 5000;
}

export const getProductionConfigErrors = () => {
  if (!env.isProduction) return [];
  const missingCritical = [];
  const hasPostgres = /^postgres(ql)?:\/\//i.test(env.databaseUrl);
  const isLoopbackPostgres =
    hasPostgres && (env.databaseUrl.includes('localhost') || env.databaseUrl.includes('127.0.0.1'));
  if (!env.mongodbUri && (!hasPostgres || isLoopbackPostgres)) {
    missingCritical.push('MONGODB_URI or non-local PostgreSQL DATABASE_URL');
  }
  if (!env.jwt.accessSecret) missingCritical.push('JWT_ACCESS_SECRET');
  if (!env.jwt.refreshSecret) missingCritical.push('JWT_REFRESH_SECRET');
  return missingCritical;
};

// Production configuration integrity assertion
if (env.isProduction) {
  const missingCritical = getProductionConfigErrors();

  if (missingCritical.length > 0) {
    console.error(`[Config CRITICAL] Missing required environment variables in production: ${missingCritical.join(', ')}`);
  }
}

export default env;
