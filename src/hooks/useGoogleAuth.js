import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../router/Router';
import { useToast } from '../components/ui/Toast';

// Module-level GIS singleton tracking to guarantee initialize() is only called once per clientId
// (prevents React StrictMode double-init warnings and stale closures across route changes).
let initializedClientId = null;
let activeCredentialHandler = null;

export const useGoogleAuth = ({ accountType = 'INDIVIDUAL', buttonText = 'continue_with' } = {}) => {
  const { loginWithGoogle } = useAuth();
  const { navigate } = useRouter();
  const { addToast } = useToast();
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isGsiReady, setIsGsiReady] = useState(false);
  const hiddenButtonRef = useRef(null);

  const rawClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const clientId = rawClientId ? String(rawClientId).replace(/^["']|["']$/g, '').trim() : '';

  const handleCredentialResponse = useCallback(
    async (response) => {
      if (!response?.credential) {
        setIsGoogleLoading(false);
        addToast({
          title: 'Google Sign-In Cancelled',
          message: 'No credential was received from Google Identity Services.',
          type: 'warning',
        });
        return;
      }

      setIsGoogleLoading(true);
      try {
        const result = await loginWithGoogle({
          credential: response.credential,
          accountType,
        });

        if (result?.requiresOtp) {
          try {
            sessionStorage.setItem(
              'skillsetu_pending_login',
              JSON.stringify({
                email: result.email,
                loginToken: result.loginToken,
                purpose: result.purpose || 'LOGIN_OTP',
                provider: result.provider || 'GOOGLE',
                isNewUser: Boolean(result.isNewUser),
              })
            );
          } catch {
            // ignore storage errors
          }

          addToast({
            title: 'Verification Code Sent',
            message: `Enter the 6-digit OTP sent to ${result.email} to complete Google Sign-In.`,
            type: 'info',
          });

          navigate(`/verify-email?mode=login&provider=google&email=${encodeURIComponent(result.email)}`);
          return;
        }

        addToast({
          title: 'Authentication Successful',
          message: result.isNewUser ? 'Welcome to SkillSetu!' : 'Welcome back!',
          type: 'success',
        });

        // Redirect based on user account type
        const user = result.user;
        if (user?.accountType === 'ORGANIZATION') {
          navigate('/organization');
        } else {
          navigate('/dashboard');
        }
      } catch (err) {
        addToast({
          title: 'Google Sign-In Failed',
          message: err.message || 'Unable to authenticate with Google. Please try again.',
          type: 'error',
        });
      } finally {
        setIsGoogleLoading(false);
      }
    },
    [accountType, addToast, loginWithGoogle, navigate]
  );

  // Keep active callback synchronized with the currently mounted auth page
  useEffect(() => {
    activeCredentialHandler = handleCredentialResponse;
    return () => {
      if (activeCredentialHandler === handleCredentialResponse) {
        activeCredentialHandler = null;
      }
    };
  }, [handleCredentialResponse]);

  // Initialize Google Identity Services once and render official button when script loads
  useEffect(() => {
    if (!clientId) return;

    let isMounted = true;
    let rendered = false;

    const setupGsi = () => {
      if (!isMounted || rendered) return false;
      if (typeof window === 'undefined' || !window.google?.accounts?.id) return false;

      try {
        if (initializedClientId !== clientId) {
          window.google.accounts.id.initialize({
            client_id: clientId,
            callback: (response) => {
              if (activeCredentialHandler) {
                activeCredentialHandler(response);
              }
            },
            auto_select: false,
            cancel_on_tap_outside: true,
            use_fedcm_for_prompt: true,
          });
          initializedClientId = clientId;
        }

        if (hiddenButtonRef.current) {
          const containerWidth = hiddenButtonRef.current.offsetWidth || 380;
          const buttonWidth = Math.min(400, Math.max(240, containerWidth));
          hiddenButtonRef.current.innerHTML = '';
          window.google.accounts.id.renderButton(hiddenButtonRef.current, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: buttonText,
            shape: 'rectangular',
            logo_alignment: 'center',
            width: buttonWidth,
          });
        }

        rendered = true;
        if (isMounted) setIsGsiReady(true);
        return true;
      } catch (e) {
        console.warn('[GoogleAuth] Failed to initialize Google Identity Services:', e);
        return false;
      }
    };

    if (setupGsi()) return undefined;

    const interval = setInterval(() => {
      if (setupGsi()) {
        clearInterval(interval);
      }
    }, 250);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [clientId, buttonText]);

  const triggerGoogleSignIn = useCallback(() => {
    if (!clientId) {
      addToast({
        title: 'Google Sign-In Configuration Required',
        message: 'VITE_GOOGLE_CLIENT_ID is not configured in your environment. See docs/google-auth-setup.md.',
        type: 'warning',
      });
      return;
    }

    if (typeof window !== 'undefined' && window.google?.accounts?.id) {
      try {
        window.google.accounts.id.prompt();
      } catch (err) {
        console.warn('[GoogleAuth] Prompt failed:', err);
        addToast({
          title: 'Google Sign-In Unavailable',
          message: 'Please click the official Google button or check popup/origin settings.',
          type: 'warning',
        });
      }
    } else {
      addToast({
        title: 'Google Services Unavailable',
        message: 'Google Identity Services could not be loaded. Check your network connection.',
        type: 'error',
      });
    }
  }, [clientId, addToast]);

  return {
    isGoogleLoading,
    isGsiReady,
    triggerGoogleSignIn,
    hiddenButtonRef,
    hasClientId: Boolean(clientId),
  };
};

export default useGoogleAuth;
