import React, { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from '../../router/Router';

export const ProtectedRoute = ({ children, allowedAccountType = null }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { navigate, currentPath } = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate('/login');
    }
  }, [isLoading, isAuthenticated, navigate, currentPath]);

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

  if (allowedAccountType && user?.accountType && user.accountType !== allowedAccountType) {
    if (user.accountType === 'ORGANIZATION') {
      navigate('/organization');
    } else {
      navigate('/dashboard');
    }
    return null;
  }

  return children;
};

export default ProtectedRoute;
