import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, setFirebaseTokenResolver, setInMemoryToken } from '../lib/api.ts';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { type LanguageCode, normalizeLanguageCode } from '../shared/languages.ts';
import type {
  AllergyItem,
  HealthProfile,
  UserGoals,
  UserInfo,
  UserPreferencesInfo,
} from '../types/health.ts';

interface AuthContextValue {
  loading: boolean;
  user: UserInfo | null;
  profile: HealthProfile | null;
  goals: UserGoals | null;
  allergies: AllergyItem[];
  preferences: UserPreferencesInfo | null;
  preferredLanguage: LanguageCode;
  consent: { aiProcessingConsent: boolean; healthDataConsent: boolean };
  previewVerificationCode: string | null;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (
    name: string,
    email: string,
    password: string,
    preferredLanguage?: LanguageCode
  ) => Promise<string | null>;
  verifyEmailCode: (code: string) => Promise<void>;
  resendVerificationCode: () => Promise<string | null>;
  updatePreferences: (patch: Partial<UserPreferencesInfo>) => Promise<UserPreferencesInfo | null>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserInfo | null>(null);
  const [profile, setProfile] = useState<HealthProfile | null>(null);
  const [goals, setGoals] = useState<UserGoals | null>(null);
  const [allergies, setAllergies] = useState<AllergyItem[]>([]);
  const [preferences, setPreferences] = useState<UserPreferencesInfo | null>(null);
  const [consent, setConsent] = useState({ aiProcessingConsent: true, healthDataConsent: true });
  const [previewVerificationCode, setPreviewVerificationCode] = useState<string | null>(null);

  const loadMe = useCallback(async () => {
    try {
      const data = await apiFetch<{
        user: UserInfo;
        profile: HealthProfile;
        goals: UserGoals;
        allergies: AllergyItem[];
        preferences: UserPreferencesInfo | null;
        consent: { aiProcessingConsent: boolean; healthDataConsent: boolean };
      }>('/api/auth/me');
      setUser(data.user);
      setProfile(data.profile);
      setGoals(data.goals);
      setAllergies(data.allergies || []);
      setPreferences(data.preferences ?? null);
      setConsent(data.consent || { aiProcessingConsent: true, healthDataConsent: true });
    } catch {
      setUser(null);
      setProfile(null);
      setGoals(null);
      setPreferences(null);
    }
  }, []);

  useEffect(() => {
    setFirebaseTokenResolver(async () => {
      if (!auth.currentUser) return null;
      return auth.currentUser.getIdToken();
    });

    const unsub = onAuthStateChanged(auth, async (firebaseAccount) => {
      setFbUser(firebaseAccount);
      if (firebaseAccount) {
        setInMemoryToken(null);
        await loadMe();
      } else if (!fbUser) {
        // Keep custom in-memory session if present
      }
      setLoading(false);
    });

    return () => unsub();
  }, [loadMe]);

  const signInWithGoogle = async (): Promise<boolean> => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await cred.user.getIdToken();
    setInMemoryToken(null);
    await apiFetch('/api/auth/firebase-session', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    await loadMe();
    return true;
  };

  const signInWithEmail = async (email: string, password: string) => {
    const res = await apiFetch<{ token: string; user: UserInfo }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setInMemoryToken(res.token);
    await loadMe();
  };

  const registerWithEmail = async (
    name: string,
    email: string,
    password: string,
    preferredLanguage?: LanguageCode
  ) => {
    const res = await apiFetch<{
      token: string;
      user: UserInfo;
      previewVerificationCode?: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, preferredLanguage }),
    });
    setInMemoryToken(res.token);
    setPreviewVerificationCode(res.previewVerificationCode ?? null);
    await loadMe();
    return res.previewVerificationCode ?? null;
  };

  const verifyEmailCode = async (code: string) => {
    await apiFetch('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    setPreviewVerificationCode(null);
    await loadMe();
  };

  const resendVerificationCode = async () => {
    const res = await apiFetch<{ previewVerificationCode?: string }>(
      '/api/auth/resend-verification',
      { method: 'POST' }
    );
    setPreviewVerificationCode(res.previewVerificationCode ?? null);
    return res.previewVerificationCode ?? null;
  };

  const updatePreferences = async (patch: Partial<UserPreferencesInfo>) => {
    const res = await apiFetch<{ preferences: UserPreferencesInfo }>('/api/preferences/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setPreferences(res.preferences);
    return res.preferences;
  };

  const logout = async () => {
    setInMemoryToken(null);
    setPreviewVerificationCode(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
    setUser(null);
    setProfile(null);
    setGoals(null);
    setAllergies([]);
    setPreferences(null);
  };

  const preferredLanguage = normalizeLanguageCode(preferences?.preferredLanguage);

  return (
    <AuthContext.Provider
      value={{
        loading,
        user,
        profile,
        goals,
        allergies,
        preferences,
        preferredLanguage,
        consent,
        previewVerificationCode,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        verifyEmailCode,
        resendVerificationCode,
        updatePreferences,
        logout,
        refreshSession: loadMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
