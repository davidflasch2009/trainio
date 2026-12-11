import type { Persistence } from "firebase/auth";

// Metro loads @firebase/auth's React Native build, which has this; its public types leave it out.
declare module "firebase/auth" {
  export function getReactNativePersistence(storage: {
    setItem(key: string, value: string): Promise<void>;
    getItem(key: string): Promise<string | null>;
    removeItem(key: string): Promise<void>;
  }): Persistence;
}
