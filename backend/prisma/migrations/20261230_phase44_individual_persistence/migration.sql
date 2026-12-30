-- Phase 44: Individual Onboarding Completion & Module-Level Learning Progress Alignment
ALTER TABLE "individual_profiles"
  ADD COLUMN IF NOT EXISTS "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "onboardingCompletedAt" TIMESTAMP(3);

ALTER TABLE "learning_progress"
  ADD COLUMN IF NOT EXISTS "moduleId" TEXT,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB;
