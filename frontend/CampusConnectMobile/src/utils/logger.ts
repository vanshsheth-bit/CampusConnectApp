// src/utils/logger.ts
// Lightweight logger wrapper. In production, debug/info are no-ops; warn/error always log.
export const debug = (...args: any[]) => {
  if (__DEV__) {
    // eslint-disable-next-line no-console
    console.log(...args);
  }
};

export const info = (...args: any[]) => {
  if (__DEV__) {
    // eslint-disable-next-line no-console
    console.log(...args);
  }
};

export const warn = (...args: any[]) => {
  // eslint-disable-next-line no-console
  console.warn(...args);
};

export const error = (...args: any[]) => {
  // eslint-disable-next-line no-console
  console.error(...args);
};
