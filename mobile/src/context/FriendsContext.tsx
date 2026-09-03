import React, { createContext, useContext, useState, useEffect } from 'react';
import { FriendRelation, FriendRequest, User } from '../types';
import { friendsApi, usersApi } from '../api/client';
import { useAuth } from './AuthContext';

interface FriendsContextType {
  friends: FriendRelation[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  allUsers: User[];
  isLoading: boolean;
  error: string | null;
  fetchFriends: () => Promise<void>;
  fetchRequests: () => Promise<void>;
  fetchAllUsers: () => Promise<void>;
  sendRequest: (identifier: string) => Promise<{ success: boolean; message?: string }>;
  acceptRequest: (requestId: string) => Promise<boolean>;
  rejectRequest: (requestId: string) => Promise<boolean>;
  removeFriend: (friendId: string) => Promise<boolean>;
}

const FriendsContext = createContext<FriendsContextType | undefined>(undefined);

export const FriendsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [friends, setFriends] = useState<FriendRelation[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchFriends();
      fetchRequests();
      fetchAllUsers();
    } else {
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
    }
  }, [user]);

  const fetchFriends = async () => {
    try {
      const res = await friendsApi.getFriends();
      setFriends(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch friends');
    }
  };

  const fetchRequests = async () => {
    try {
      const res = await friendsApi.getRequests();
      setIncomingRequests(res.data.incoming || []);
      setOutgoingRequests(res.data.outgoing || []);
    } catch (err) {
      console.warn('Failed to fetch friend requests:', err);
    }
  };

  const fetchAllUsers = async () => {
    try {
      const res = await usersApi.listAll();
      setAllUsers(res.data || []);
    } catch (err) {
      console.warn('Failed to fetch directory users:', err);
    }
  };

  const sendRequest = async (identifier: string) => {
    setIsLoading(true);
    setError(null);
    try {
      await friendsApi.sendRequest(identifier);
      await fetchRequests();
      await fetchFriends();
      return { success: true };
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to send friend request';
      setError(msg);
      return { success: false, message: msg };
    } finally {
      setIsLoading(false);
    }
  };

  const acceptRequest = async (requestId: string) => {
    try {
      await friendsApi.acceptRequest(requestId);
      await fetchRequests();
      await fetchFriends();
      return true;
    } catch {
      return false;
    }
  };

  const rejectRequest = async (requestId: string) => {
    try {
      await friendsApi.rejectRequest(requestId);
      await fetchRequests();
      return true;
    } catch {
      return false;
    }
  };

  const removeFriend = async (friendId: string) => {
    try {
      await friendsApi.removeFriend(friendId);
      await fetchFriends();
      return true;
    } catch {
      return false;
    }
  };

  return (
    <FriendsContext.Provider
      value={{
        friends,
        incomingRequests,
        outgoingRequests,
        allUsers,
        isLoading,
        error,
        fetchFriends,
        fetchRequests,
        fetchAllUsers,
        sendRequest,
        acceptRequest,
        rejectRequest,
        removeFriend,
      }}
    >
      {children}
    </FriendsContext.Provider>
  );
};

export const useFriends = () => {
  const context = useContext(FriendsContext);
  if (!context) throw new Error('useFriends must be used within a FriendsProvider');
  return context;
};
