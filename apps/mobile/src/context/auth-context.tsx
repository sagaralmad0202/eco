import React, { createContext, useContext, useState, useEffect } from 'react';
import { authApi, authStorage, User } from '@/services/auth-api';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signup: (payload: {
    fullName?: string;
    email: string;
    password: string;
    confirmPassword?: string;
    acceptPrivacy: true;
    confirmAdult: true;
    marketingOptIn?: boolean;
  }) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogleIdToken: (idToken: string) => Promise<{ success: boolean; error?: string }>;
  loginWithOAuthCode: (code: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  setUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  login: async () => ({ success: false }),
  signup: async () => ({ success: false }),
  loginWithGoogleIdToken: async () => ({ success: false }),
  loginWithOAuthCode: async () => ({ success: false }),
  logout: async () => {},
  setUser: () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      try {
        await authStorage.initialize();
        if (!authStorage.getRefreshToken()) return;

        await authApi.refreshSession();
        const response = await authApi.getMe();
        const restoredUser = response.data?.user || response.user;
        if (active && restoredUser) setUser(restoredUser);
      } catch (error: any) {
        // Keep credentials on transient network/server errors. Clear only a
        // refresh token the backend has rejected as no longer valid.
        if (error?.status === 401 || error?.status === 403) {
          await authStorage.clear();
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const response = await authApi.login({ email, password });
      if (response.data?.user) {
        setUser(response.data.user);
        return { success: true };
      }
      return { success: false, error: response.message || 'Login failed' };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Invalid credentials or server error',
      };
    } finally {
      setIsLoading(false);
    }
  };

  const signup = async (payload: {
    fullName?: string;
    email: string;
    password: string;
    confirmPassword?: string;
    acceptPrivacy: true;
    confirmAdult: true;
    marketingOptIn?: boolean;
  }) => {
    setIsLoading(true);
    try {
      const response = await authApi.register(payload);
      if (response.data?.user) {
        setUser(response.data.user);
        return { success: true };
      }
      return { success: false, error: response.message || 'Signup failed' };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Failed to create account. Please try again.',
      };
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogleIdToken = async (idToken: string) => {
    setIsLoading(true);
    try {
      const response = await authApi.loginWithGoogleIdToken(idToken);
      if (response.data?.user) {
        setUser(response.data.user);
        return { success: true };
      }
      return { success: false, error: response.message || 'Google login failed' };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Google login failed. Please try again.',
      };
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithOAuthCode = async (code: string) => {
    setIsLoading(true);
    try {
      const response = await authApi.exchangeOAuthCode(code);
      if (response.data?.user) {
        setUser(response.data.user);
        return { success: true };
      }
      return { success: false, error: response.message || 'OAuth exchange failed' };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Failed to exchange Google login credentials.',
      };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch (e) {
      // Ignore logout errors
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        signup,
        loginWithGoogleIdToken,
        loginWithOAuthCode,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  return useContext(AuthContext);
}
