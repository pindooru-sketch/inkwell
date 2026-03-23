export interface UserProfile {
  uid: string;
  email: string;
  preferredTopics: string[];
  lastRecommendationDate?: string;
  currentStreak: number;
  longestStreak: number;
  lastReadDate?: string;
}

export interface Recommendation {
  id?: string;
  userId: string;
  title: string;
  url: string;
  summary: string;
  publication: string;
  author?: string;
  publishedDate?: string;
  date: string;
  liked?: boolean;
  topic?: string;
}

export interface ReadingListItem {
  id?: string;
  userId: string;
  title: string;
  url: string;
  summary: string;
  publication: string;
  author?: string;
  publishedDate?: string;
  addedAt: string;
  topic?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  errorCode?: string;
  userFriendlyMessage?: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}
