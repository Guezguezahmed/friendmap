import axios from 'axios';
import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SharingMode } from '../types';

const TOKEN_KEY = 'friendmap_token';

export const getStoredToken = async (): Promise<string | null> => {
  return AsyncStorage.getItem(TOKEN_KEY);
};

export const setStoredToken = async (token: string): Promise<void> => {
  return AsyncStorage.setItem(TOKEN_KEY, token);
};

export const removeStoredToken = async (): Promise<void> => {
  return AsyncStorage.removeItem(TOKEN_KEY);
};

// Auto-detect backend host for physical phone (Expo Go LAN IP) vs iOS Simulator vs Android Emulator
const resolveBaseUrl = (): string => {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  // When running on a physical phone via Expo Go, Metro host URI contains the host machine's LAN IP
  const scriptURL = NativeModules.SourceCode?.scriptURL;
  if (scriptURL) {
    const match = scriptURL.match(/^https?:\/\/([^:/]+)/);
    if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
      return `http://${match[1]}:3000`;
    }
  }
  return Platform.select({
    android: 'http://10.0.2.2:3000',
    ios: 'http://localhost:3000',
    default: 'http://localhost:3000',
  }) as string;
};

export const DEFAULT_API_URL = resolveBaseUrl();

export const apiClient = axios.create({
  baseURL: DEFAULT_API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

apiClient.interceptors.request.use(async (config) => {
  try {
    const token = await getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (err) {
    console.warn('Error reading token from storage', err);
  }
  return config;
});

export const authApi = {
  register: (data: { email: string; username: string; password: string }) =>
    apiClient.post('/auth/register', data),
  login: (data: { identifier: string; password: string }) =>
    apiClient.post('/auth/login', data),
  getMe: () => apiClient.get('/auth/me'),
};

export const usersApi = {
  search: (q: string) => apiClient.get(`/users/search?q=${encodeURIComponent(q)}`),
  listAll: () => apiClient.get('/users/all'),
  getById: (id: string) => apiClient.get(`/users/${id}`),
};

export const friendsApi = {
  getFriends: () => apiClient.get('/friends'),
  getRequests: () => apiClient.get('/friends/requests'),
  sendRequest: (identifier: string) => apiClient.post('/friends/request', { identifier }),
  acceptRequest: (requestId: string) => apiClient.post(`/friends/request/${requestId}/accept`),
  rejectRequest: (requestId: string) => apiClient.post(`/friends/request/${requestId}/reject`),
  removeFriend: (friendId: string) => apiClient.delete(`/friends/${friendId}`),
};

export const locationApi = {
  getSettings: () => apiClient.get('/location/settings'),
  updateSettings: (data: { mode: SharingMode; allowList?: string[]; blockList?: string[] }) =>
    apiClient.put('/location/settings', data),
  getOwnHistory: (hours = 24) => apiClient.get(`/location/history?hours=${hours}`),
  getVisibleFriends: () => apiClient.get('/location/friends'),
  publishLocation: (data: { latitude: number; longitude: number; accuracy: number; timestamp: string }) =>
    apiClient.post('/location/publish', data),
};
