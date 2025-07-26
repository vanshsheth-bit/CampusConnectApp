import React, { createContext, useReducer, useContext, ReactNode } from 'react';

type BlockState = {
  [userId: string]: { isBlockedByMe: boolean; hasBlockedMe: boolean };
};

type BlockAction =
  | { type: 'SET_BLOCK_STATUS'; userId: string; isBlockedByMe: boolean; hasBlockedMe: boolean }
  | { type: 'RESET' };

const BlockContext = createContext<{
  state: BlockState;
  dispatch: React.Dispatch<BlockAction>;
}>({ state: {}, dispatch: () => {} });

function blockReducer(state: BlockState, action: BlockAction): BlockState {
  switch (action.type) {
    case 'SET_BLOCK_STATUS':
      return {
        ...state,
        [action.userId]: {
          isBlockedByMe: action.isBlockedByMe,
          hasBlockedMe: action.hasBlockedMe,
        },
      };
    case 'RESET':
      return {};
    default:
      return state;
  }
}

export const BlockProvider = ({ children }: { children: ReactNode }) => {
  const [state, dispatch] = useReducer(blockReducer, {});
  return (
    <BlockContext.Provider value={{ state, dispatch }}>
      {children}
    </BlockContext.Provider>
  );
};

export const useBlock = () => useContext(BlockContext); 