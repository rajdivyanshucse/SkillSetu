-- Phase 45: Organization Onboarding & Metadata Persistence
ALTER TABLE "organizations"
  ADD COLUMN IF NOT EXISTS "organizationType" TEXT,
  ADD COLUMN IF NOT EXISTS "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "onboardingCompletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "onboardingMetadata" JSONB;
