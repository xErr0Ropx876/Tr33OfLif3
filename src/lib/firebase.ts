/// <reference types="vite/client" />
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';

const metaEnv = (import.meta as any).env || {};

const firebaseConfig = {
  apiKey: metaEnv.VITE_FIREBASE_API_KEY || 'AIzaSyD61MEZZyV46DOi6l4_Yh9VxNO-Yen57x0',
  authDomain: metaEnv.VITE_FIREBASE_AUTH_DOMAIN || 'treeoflife-e1838.firebaseapp.com',
  projectId: metaEnv.VITE_FIREBASE_PROJECT_ID || 'treeoflife-e1838',
  storageBucket: metaEnv.VITE_FIREBASE_STORAGE_BUCKET || 'treeoflife-e1838.firebasestorage.app',
  messagingSenderId: metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || '947100543381',
  appId: metaEnv.VITE_FIREBASE_APP_ID || '1:947100543381:android:3ee937152b8ae94487ae9c'
};

export const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);

export const IS_DEV_ENV = Boolean(metaEnv.DEV);

/**
 * Retrieves an ID token from the existing authenticated Firebase session.
 * Production builds never return a static demo bearer token.
 */
export async function getAuthToken(forceRefresh = false): Promise<string | null> {
  try {
    if (auth.currentUser) {
      return await auth.currentUser.getIdToken(forceRefresh);
    }
    if (IS_DEV_ENV) {
      const cred = await signInAnonymously(auth);
      return await cred.user.getIdToken();
    }
    return null;
  } catch {
    return IS_DEV_ENV ? 'demo_bearer_token_haveri' : null;
  }
}

export async function getAppCheckToken(): Promise<string | null> {
  try {
    const tokenProvider = (window as any).__TOL_APP_CHECK_PROVIDER__;
    if (typeof tokenProvider === 'function') {
      return await tokenProvider();
    }
    return null;
  } catch {
    return null;
  }
}
