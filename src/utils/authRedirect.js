/**
 * Post-authentication navigation resolver.
 * Routes ORGANIZATION accounts to /organization, new/uncalibrated INDIVIDUAL
 * accounts to /onboarding/start, and calibrated INDIVIDUAL accounts to /dashboard.
 */
export const resolvePostLoginRoute = (user, { isNewUser = false } = {}) => {
  if (!user) return '/login';
  if (user.accountType === 'ORGANIZATION') {
    return '/organization';
  }

  const profile = user.profile;
  if (!profile) {
    return isNewUser ? '/onboarding/start' : '/dashboard';
  }

  if (profile.onboardingCompleted === true) {
    return '/dashboard';
  }

  const completeness = Number(profile.completeness || 0);
  if (completeness >= 60 && profile.targetRoleId) {
    return '/dashboard';
  }

  if (isNewUser || completeness < 45) {
    return '/onboarding/start';
  }

  return '/dashboard';
};

export default resolvePostLoginRoute;
