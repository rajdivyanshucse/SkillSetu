import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

const USER_STORAGE_KEY = 'skillsetu_user';
const TOKEN_STORAGE_KEY = 'skillsetu_token';
const REFRESH_STORAGE_KEY = 'skillsetu_refresh_token';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    if (typeof localStorage === 'undefined') return null;
    try {
      const stored = localStorage.getItem(USER_STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(() => {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(TOKEN_STORAGE_KEY) || null;
  });

  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const userRef = useRef(user);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  /**
   * Save authenticated session into state and storage
   */
  const setSession = useCallback((userData, tokens) => {
    setUser(userData);
    setToken(tokens?.accessToken || null);

    if (typeof localStorage !== 'undefined') {
      if (userData) {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userData));
      } else {
        localStorage.removeItem(USER_STORAGE_KEY);
      }

      if (tokens?.accessToken) {
        localStorage.setItem(TOKEN_STORAGE_KEY, tokens.accessToken);
        api.setToken(tokens.accessToken);
      } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        api.setToken(null);
      }

      if (tokens?.refreshToken) {
        localStorage.setItem(REFRESH_STORAGE_KEY, tokens.refreshToken);
      } else {
        localStorage.removeItem(REFRESH_STORAGE_KEY);
      }
    }
  }, []);

  /**
   * Clears session upon logout or invalid token
   */
  const clearSession = useCallback(() => {
    setUser(null);
    setToken(null);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(USER_STORAGE_KEY);
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(REFRESH_STORAGE_KEY);
    }
    api.setToken(null);
  }, []);

  /**
   * Initialize and restore session once on application mount
   */
  useEffect(() => {
    let isMounted = true;

    const initializeAuth = async () => {
      const storedToken = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_STORAGE_KEY) : null;

      if (!storedToken) {
        if (isMounted) setIsLoading(false);
        return;
      }

      api.setToken(storedToken);

      try {
        const response = await api.auth.getMe();
        if (isMounted && response?.data?.user) {
          setUser(response.data.user);
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(response.data.user));
          }
        }
      } catch {
        // Access token might be expired, attempt refresh
        const storedRefreshToken = typeof localStorage !== 'undefined' ? localStorage.getItem(REFRESH_STORAGE_KEY) : null;
        if (storedRefreshToken) {
          try {
            const refreshRes = await api.auth.refresh({ refreshToken: storedRefreshToken });
            if (isMounted && refreshRes?.data?.accessToken) {
              setSession(userRef.current, {
                accessToken: refreshRes.data.accessToken,
                refreshToken: refreshRes.data.refreshToken || storedRefreshToken,
              });
              const meRes = await api.auth.getMe();
              if (isMounted && meRes?.data?.user) {
                setUser(meRes.data.user);
              }
            } else if (isMounted) {
              clearSession();
            }
          } catch {
            if (isMounted) clearSession();
          }
        } else if (isMounted) {
          clearSession();
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    initializeAuth();
    return () => {
      isMounted = false;
    };
  }, [clearSession, setSession]);

  /**
   * 1. Email + Password Login (Step 1: verifies password and sends OTP unless demo sandbox)
   */
  const login = useCallback(async ({ email, password }) => {
    setAuthError(null);
    try {
      const res = await api.auth.login({ email, password });
      if (!res.data?.requiresOtp && res.data?.tokens && res.data?.user) {
        setSession(res.data.user, res.data.tokens);
      }
      return res.data;
    } catch (err) {
      setAuthError(err.message || 'Login failed');
      throw err;
    }
  }, [setSession]);

  /**
   * 2. Email + Password Registration
   */
  const register = useCallback(async (userData) => {
    setAuthError(null);
    try {
      const res = await api.auth.register(userData);
      return res.data;
    } catch (err) {
      setAuthError(err.message || 'Registration failed');
      throw err;
    }
  }, []);

  /**
   * 3. Google Sign-In / Registration (Step 1: verifies Google token and sends OTP to Google email)
   */
  const loginWithGoogle = useCallback(async ({ credential, accountType = 'INDIVIDUAL' }) => {
    setAuthError(null);
    try {
      const res = await api.auth.googleLogin({ credential, accountType });
      if (!res.data?.requiresOtp && res.data?.tokens && res.data?.user) {
        setSession(res.data.user, res.data.tokens);
      }
      return res.data;
    } catch (err) {
      setAuthError(err.message || 'Google sign-in failed');
      throw err;
    }
  }, [setSession]);

  /**
   * 4. Verify Email OTP (Registration)
   */
  const verifyEmailOtp = useCallback(async ({ email, otp }) => {
    setAuthError(null);
    try {
      const res = await api.auth.verifyEmailOtp({ email, otp });
      const { user: authedUser, tokens } = res.data;
      if (tokens) {
        setSession(authedUser, tokens);
      } else if (authedUser) {
        setUser(authedUser);
      }
      return res.data;
    } catch (err) {
      setAuthError(err.message || 'OTP verification failed');
      throw err;
    }
  }, [setSession]);

  /**
   * 4b. Verify Login OTP (Email/Password & Google Sign-In Step 2)
   */
  const verifyLoginOtp = useCallback(async ({ email, otp, loginToken }) => {
    setAuthError(null);
    try {
      const res = await api.auth.verifyLoginOtp({ email, otp, loginToken });
      const { user: authedUser, tokens } = res.data;
      if (tokens && authedUser) {
        setSession(authedUser, tokens);
      }
      return res.data;
    } catch (err) {
      setAuthError(err.message || 'Login OTP verification failed');
      throw err;
    }
  }, [setSession]);

  /**
   * 5. Resend OTP
   */
  const resendOtp = useCallback(async ({ email, purpose, loginToken }) => {
    setAuthError(null);
    try {
      const res = await api.auth.resendOtp({
        email,
        purpose,
        ...(loginToken && { loginToken }),
      });
      return res.data;
    } catch (err) {
      setAuthError(err.message || 'Failed to resend code');
      throw err;
    }
  }, []);

  /**
   * 6. Forgot Password
   */
  const forgotPassword = useCallback(async ({ email }) => {
    setAuthError(null);
    try {
      const res = await api.auth.forgotPassword({ email });
      return res;
    } catch (err) {
      setAuthError(err.message || 'Password reset request failed');
      throw err;
    }
  }, []);

  /**
   * 7. Verify Password Reset OTP
   */
  const verifyPasswordResetOtp = useCallback(async ({ email, otp }) => {
    setAuthError(null);
    try {
      const res = await api.auth.verifyPasswordResetOtp({ email, otp });
      return res.data;
    } catch (err) {
      setAuthError(err.message || 'Invalid verification code');
      throw err;
    }
  }, []);

  /**
   * 8. Reset Password
   */
  const resetPassword = useCallback(async ({ token: resetToken, newPassword }) => {
    setAuthError(null);
    try {
      const res = await api.auth.resetPassword({ token: resetToken, newPassword });
      return res;
    } catch (err) {
      setAuthError(err.message || 'Password reset failed');
      throw err;
    }
  }, []);

  /**
   * 9. Refresh authenticated user state from backend (/auth/me)
   */
  const refreshUser = useCallback(async () => {
    if (!api.getToken()) return null;
    try {
      const res = await api.auth.getMe();
      if (res?.data?.user) {
        setUser(res.data.user);
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.data.user));
        }
        return res.data.user;
      }
      return null;
    } catch (err) {
      console.warn('[AuthContext] Refresh user failed:', err.message);
      return null;
    }
  }, []);

  /**
   * 10. Logout
   */
  const logout = useCallback(async () => {
    try {
      const storedRefreshToken = typeof localStorage !== 'undefined' ? localStorage.getItem(REFRESH_STORAGE_KEY) : null;
      await api.auth.logout({ refreshToken: storedRefreshToken });
    } catch (err) {
      console.warn('[AuthContext] Remote logout failed:', err.message);
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(() => ({
    user,
    token,
    isAuthenticated: Boolean(token && user),
    isLoading,
    authError,
    login,
    register,
    loginWithGoogle,
    verifyEmailOtp,
    verifyLoginOtp,
    resendOtp,
    forgotPassword,
    verifyPasswordResetOtp,
    resetPassword,
    refreshUser,
    logout,
  }), [
    user,
    token,
    isLoading,
    authError,
    login,
    register,
    loginWithGoogle,
    verifyEmailOtp,
    verifyLoginOtp,
    resendOtp,
    forgotPassword,
    verifyPasswordResetOtp,
    resetPassword,
    refreshUser,
    logout,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
