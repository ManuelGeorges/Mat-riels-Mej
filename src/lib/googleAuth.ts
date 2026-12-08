import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_SHEETS_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
];

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_SHEETS_SCOPES) {
  provider.addScope(scope);
}

// Strictly in-memory token cache (never stored in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

const SPREADSHEET_ID_KEY = 'mej_connected_spreadsheet_id';
const AUTOSYNC_ENABLED_KEY = 'mej_sheets_autosync_enabled';

export function getStoredSpreadsheetId(): string {
  return localStorage.getItem(SPREADSHEET_ID_KEY) || '';
}

export function setStoredSpreadsheetId(id: string): void {
  if (id) {
    localStorage.setItem(SPREADSHEET_ID_KEY, id);
  } else {
    localStorage.removeItem(SPREADSHEET_ID_KEY);
  }
}

export function clearStoredSpreadsheetId(): void {
  localStorage.removeItem(SPREADSHEET_ID_KEY);
}

export function isSheetsAutoSyncEnabled(): boolean {
  return localStorage.getItem(AUTOSYNC_ENABLED_KEY) === 'true';
}

export function setSheetsAutoSyncEnabled(enabled: boolean): void {
  localStorage.setItem(AUTOSYNC_ENABLED_KEY, enabled ? 'true' : 'false');
}

export const initGoogleAuth = (
  onAuthSuccess?: (user: FirebaseUser, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: FirebaseUser | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) {
        cachedAccessToken = null;
      }
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: FirebaseUser;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to obtain Google Sheets access token from sign-in.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const getGoogleUser = (): FirebaseUser | null => {
  return auth.currentUser;
};

export const googleLogout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};
