import { eq } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.ts';
import {
  consentAuditRecords,
  healthProfiles,
  notifications,
  userGoals,
  userPreferences,
  users,
} from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { normalizeLanguageCode } from '../shared/languages.ts';
import { calculateHealthTargets } from './calculators.ts';
import { recordAuditEvent, verifySessionToken } from './security.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: string;
  emailVerified: boolean;
  authProvider: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export async function provisionDefaultUserData(userId: number, preferredLanguage?: string): Promise<void> {
  try {
    const existingProfile = await db
      .select({ id: healthProfiles.id })
      .from(healthProfiles)
      .where(eq(healthProfiles.userId, userId));

    if (existingProfile.length === 0) {
      const defaults = {
        age: 28,
        heightCm: 170,
        currentWeightKg: 70,
        targetWeightKg: 66,
        biologicalSex: 'male',
        climateZone: 'warm',
        dietaryPreference: 'vegetarian',
        activityLevel: 'moderately_active',
        exerciseExperience: 'beginner',
        gymAvailable: false,
        availableEquipment: ['bodyweight', 'dumbbells'],
        fitnessGoal: 'general_fitness',
        medicalConditions: [] as string[],
        fluidRestrictionMl: null,
        mobilityLimitations: '',
      };

      await db
        .insert(healthProfiles)
        .values({
          userId,
          ...defaults,
          country: 'India',
          location: 'Bengaluru',
          onboardingCompleted: false,
        })
        .onConflictDoNothing();

      const targets = calculateHealthTargets(defaults);
      await db
        .insert(userGoals)
        .values({
          userId,
          dailyCalories: targets.dailyCalories,
          proteinG: targets.proteinG,
          carbsG: targets.carbsG,
          fatG: targets.fatG,
          fiberG: targets.fiberG,
          waterTargetMl: targets.waterTargetMl,
          stepTarget: targets.stepTarget,
          activeMinutesTarget: targets.activeMinutesTarget,
          formulaNotes: targets.formulaNotes,
        })
        .onConflictDoNothing();

      await db
        .insert(userPreferences)
        .values({
          userId,
          preferredUnits: 'metric',
          preferredLanguage: normalizeLanguageCode(preferredLanguage),
          themePreference: 'system',
          personalizationEnabled: true,
          timezone: 'Asia/Kolkata',
          quietHoursStart: '22:30',
          quietHoursEnd: '06:30',
          aiMemoryNotes: [],
          voiceEnabled: true,
        })
        .onConflictDoNothing();

      const existingNotifs = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(eq(notifications.userId, userId));

      if (existingNotifs.length === 0) {
        await db.insert(notifications).values([
          { userId, kind: 'water', title: 'Morning Hydration Reminder', scheduledTime: '07:30', enabled: true, channel: 'browser' },
          { userId, kind: 'meal', title: 'Balanced Breakfast Check-in', scheduledTime: '08:30', enabled: true, channel: 'browser' },
          { userId, kind: 'water', title: 'Afternoon Hydration Reminder', scheduledTime: '14:00', enabled: true, channel: 'browser' },
          { userId, kind: 'walking', title: 'Sedentary Break & 10-Min Walk', scheduledTime: '16:30', enabled: true, channel: 'browser' },
          { userId, kind: 'workout', title: 'Evening Workout Session', scheduledTime: '18:00', enabled: true, channel: 'browser' },
          { userId, kind: 'water', title: 'Evening Hydration Reminder', scheduledTime: '19:30', enabled: true, channel: 'browser' },
          { userId, kind: 'sleep', title: 'Wind-Down & Sleep Prep', scheduledTime: '22:00', enabled: true, channel: 'browser' },
          { userId, kind: 'weekly_summary', title: 'Weekly Health Report Ready', scheduledTime: '09:00', enabled: true, channel: 'browser' },
        ]);
      }

      const existingConsent = await db
        .select({ id: consentAuditRecords.id })
        .from(consentAuditRecords)
        .where(eq(consentAuditRecords.userId, userId));

      if (existingConsent.length === 0) {
        await recordAuditEvent({
          userId,
          eventType: 'consent_granted',
          aiProcessingConsent: true,
          healthDataConsent: true,
          details: 'Initial user account provisioned with default privacy controls.',
        });
      }
    }
  } catch (err) {
    console.error('Error provisioning default user data:', err);
  }
}

export async function getOrCreateFirebaseUser(params: {
  uid: string;
  email: string;
  name?: string;
  emailVerified?: boolean;
}): Promise<AuthenticatedUser> {
  const safeName = params.name?.trim() || params.email.split('@')[0] || 'HealthMate Member';

  try {
    const [existingByEmail] = await db.select().from(users).where(eq(users.email, params.email));

    if (existingByEmail) {
      const [updated] = await db
        .update(users)
        .set({
          uid: params.uid,
          emailVerified: params.emailVerified ?? existingByEmail.emailVerified,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByEmail.id))
        .returning();

      await provisionDefaultUserData(updated.id);
      return {
        id: updated.id,
        uid: updated.uid,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        emailVerified: updated.emailVerified,
        authProvider: updated.authProvider,
      };
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        name: safeName,
        role: 'member',
        authProvider: 'google',
        emailVerified: params.emailVerified ?? true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email,
          emailVerified: params.emailVerified ?? true,
          updatedAt: new Date(),
        },
      })
      .returning();

    await provisionDefaultUserData(created.id);
    return {
      id: created.id,
      uid: created.uid,
      email: created.email,
      name: created.name,
      role: created.role,
      emailVerified: created.emailVerified,
      authProvider: created.authProvider,
    };
  } catch (error) {
    console.error('getOrCreateFirebaseUser failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Missing bearer token.' });
  }

  // 1. Check custom HMAC session token first if prefixed with hm_
  if (token.startsWith('hm_')) {
    const payload = verifySessionToken(token);
    if (!payload) {
      return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    }
    try {
      const [userRow] = await db.select().from(users).where(eq(users.id, payload.userId));
      if (!userRow) {
        return res.status(401).json({ error: 'User account no longer exists.' });
      }
      req.authUser = {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        name: userRow.name,
        role: userRow.role,
        emailVerified: userRow.emailVerified,
        authProvider: userRow.authProvider,
      };
      return next();
    } catch (err) {
      console.error('Auth lookup error:', err);
      return res.status(500).json({ error: 'Unable to verify session right now.' });
    }
  }

  // 2. Otherwise verify Firebase ID token via firebase-admin
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) {
      return res.status(401).json({ error: 'Verified email missing from token.' });
    }
    const user = await getOrCreateFirebaseUser({
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name,
      emailVerified: decoded.email_verified,
    });
    req.authUser = user;
    return next();
  } catch (error) {
    console.error('Token verification failed:', error);
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};
