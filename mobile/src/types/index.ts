export type SharingMode = 'GHOST' | 'EVERYONE' | 'SELECTED' | 'EXCEPT';

export interface User {
  id: string;
  email: string;
  username: string;
  avatarUrl: string | null;
  createdAt?: string;
}

export interface FriendRelation {
  friendshipId: string;
  user: User;
  since: string;
  sharingMode?: SharingMode;
  isSharingWithYou?: boolean;
}

export interface FriendRequest {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  createdAt: string;
  requester?: User;
  addressee?: User;
}

export interface LocationData {
  userId: string;
  username: string;
  avatarUrl: string | null;
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: string;
  isStale?: boolean;
  relativeTime?: string;
}

export interface LocationSetting {
  id: string;
  userId: string;
  mode: SharingMode;
  allowList: string[];
  blockList: string[];
}

export interface HistoryPoint {
  id: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: string;
}
