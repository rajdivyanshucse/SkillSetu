import React, { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from '../../router/Router';

export const ProtectedRoute = ({
  children,
  allowedAccountType = null,
  allowedRoles = null,
}) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { navigate, currentPath } = useRouter();

  const normalizedRole = String(user?.role || '').toUpperCase();
  const hasRequiredRole =
    !allowedRoles ||
    allowedRoles.length === 0 ||
    allowedRoles.some((r) => String(r).toUpperCase() === normalizedRole);

  const hasRequiredAccountType =
    !allowedAccountType || !user?.accountType || user.accountType === allowedAccountType;

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    if (allowedAccountType && !hasRequiredAccountType) {
      navigate(user?.accountType === 'ORGANIZATION' ? '/organization' : '/dashboard');
    }
  }, [isLoading, isAuthenticated, allowedAccountType, hasRequiredAccountType, user?.accountType, navigate, currentPath]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-brand-500 border-t-transparent animate-spin" />
          <p className="text-body-sm text-charcoal-500 font-medium">Authenticating session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (allowedRoles && allowedRoles.length > 0 && !hasRequiredRole) {
    const fallbackRoute = user?.accountType === 'ORGANIZATION' ? '/organization' : '/dashboard';
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center px-6">
        <div className="max-w-md w-full bg-white border border-sand-200 rounded-2xl p-8 text-center shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-rose-700 mb-2">
            Access Restricted (403)
          </p>
          <h1 className="text-xl font-bold text-charcoal-900 mb-2">
            Administrator Privileges Required
          </h1>
          <p className="text-sm text-charcoal-500 mb-6">
            Your account does not have platform administrator permissions to access this page.
          </p>
          <button
            type="button"
            onClick={() => navigate(fallbackRoute)}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-charcoal-900 text-white text-sm font-semibold hover:bg-charcoal-800 transition-colors"
          >
            Return to Workspace
          </button>
        </div>
      </div>
    );
  }

  if (!hasRequiredAccountType) {
    return null;
  }

  return children;
};

export default ProtectedRoute;
