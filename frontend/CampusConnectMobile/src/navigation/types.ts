export type RootStackParamList = {
  Login: undefined;
  Signup: undefined;
  CashfreePayment: {
    amount: number;
    target_user_id?: number;
    purpose: 'unlock_chat' | 'buy_xp' | 'reveal_profile';
    target_username?: string;
  };
  // add more routes if needed
};
