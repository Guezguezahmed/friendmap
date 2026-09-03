import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { User } from '../types';
import { authApi, setStoredToken, removeStoredToken, getStoredToken } from '../api/client';
import { socketService } from '../socket/socket';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  error: string | null;
  login: (identifier: string, pass: string) => Promise<boolean>;
  register: (email: string, username: string, pass: string) => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    bootstrapAuth();
  }, []);

  const bootstrapAuth = async () => {
    try {
      const savedToken = await getStoredToken();
      if (savedToken) {
        setToken(savedToken);
        const res = await authApi.getMe();
        setUser(res.data);
        socketService.connect(savedToken);
      }
    } catch {
      await removeStoredToken();
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (identifier: string, pass: string): Promise<boolean> => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await authApi.login({ identifier, password: pass });
      const { accessToken, user: userData } = res.data;

      await setStoredToken(accessToken);
      setToken(accessToken);
      setUser(userData);
      socketService.connect(accessToken);
      return true;
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Login failed. Please check your credentials.';
      setError(msg);
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (email: string, username: string, pass: string): Promise<boolean> => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await authApi.register({ email, username, password: pass });
      const { accessToken, user: userData } = res.data;

      await setStoredToken(accessToken);
      setToken(accessToken);
      setUser(userData);
      socketService.connect(accessToken);
      return true;
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Registration failed. Please try again.';
      setError(msg);
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    socketService.disconnect();
    await removeStoredToken();
    setToken(null);
    setUser(null);
  };

  const clearError = () => setError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        error,
        login,
        register,
        logout,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
