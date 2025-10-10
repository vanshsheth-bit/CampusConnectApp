export type RootStackParamList = {
  Login: undefined;
  Signup: undefined;
  Profile: undefined;
  SwipeScreen: undefined;
  Tabs: undefined;
  AdminTools: undefined;
  Settings: undefined;
  UserProfileDetail: { userId: number; username?: string };
  Chat: { userId: number; username?: string; photo?: string | null };
  ChatRoom: { matchId: number; userId: number; username?: string; photo?: string | null };
  BlockedUsers: undefined;
  ReferredUsers: { referredUsers: string[] };
  PaymentHistory: undefined;
  XpHistory: undefined;
  Notifications: undefined;
  WhoLikedYou: { highlightUserId?: number };
  LegalDoc: {
    documentType: 'terms' | 'privacy' | 'guidelines' | 'deletion';
  };
  Faq: undefined;
};
