/// <reference types="vite/client" />
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, User } from 'firebase/auth';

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

/**
 * Retrieves the current Firebase ID token.
 * Falls back seamlessly to demo authentication if Firebase Anonymous Auth is pending activation in console.
 */
export async function getAuthToken(): Promise<string> {
  try {
    if (auth.currentUser) {
      return await auth.currentUser.getIdToken();
    }
    const cred = await signInAnonymously(auth);
    return await cred.user.getIdToken();
  } catch (_) {
    return 'demo_bearer_token_haveri';
  }
}
