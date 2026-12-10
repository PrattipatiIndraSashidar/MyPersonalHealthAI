import crypto from 'node:crypto';
import { and, desc, eq, gte, inArray, isNull, or } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  allergies,
  bodyMeasurements,
  consentAuditRecords,
  dietaryPreferences,
  exerciseSetLogs,
  exercises,
  foodIngredients,
  foodScans,
  foods,
  healthConversations,
  healthProfiles,
  labReports,
  mealItems,
  mealPlans,
  notifications,
  nutritionalRecords,
  progressReports,
  proteinFoods,
  proteinRecipes,
  shoppingListItems,
  sleepRecords,
  userAiMemories,
  userGoals,
  userPreferences,
  users,
  walkingActivity,
  waterIntake,
  weeklyProteinPlans,
  workoutPlans,
  workoutSessions,
} from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  normalizeLanguageCode,
  SUPPORTED_LANGUAGE_CODES,
} from '../shared/languages.ts';
import {
  analyzeExercisePostureWithAI,
  analyzeFoodPhotoWithAI,
  analyzeLabReportWithAI,
  generateCustomProteinRecipeWithAI,
  runMultiAgentCoordinator,
  runProteinRecipeChatAgent,
  synthesizeSpeechWithAI,
  transcribeAudioWithAI,
  translateHealthContentWithAI,
} from './agents.ts';
import {
  buildWeeklyProteinPlan,
  calculateRecipeFromIngredients,
  calculateScannedFoodItems,
  ensureProteinDataSeeded,
} from './proteinData.ts';
import {
  type AuthRequest,
  getOrCreateFirebaseUser,
  provisionDefaultUserData,
  requireAuth,
} from './authMiddleware.ts';
import {
  buildDailyMealPlanFromVerifiedDb,
  buildWeeklyWorkoutSchedule,
  calculateHealthTargets,
  computeExerciseProgressionSuggestion,
  computeRecoveryStatus,
  type FoodWithIngredients,
  scaleFoodToSlot,
} from './calculators.ts';
import {
  generateNumericCode,
  hashPassword,
  recordAuditEvent,
  sha256Hash,
  signSessionToken,
  verifyPassword,
} from './security.ts';
import { ensureReferenceDataSeeded } from './seedData.ts';

const router = Router();

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function getCurrentDayOfWeek(): string {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  return days[new Date().getDay()];
}

async function loadAllFoodsForUser(userId: number): Promise<FoodWithIngredients[]> {
  await ensureReferenceDataSeeded();
  const foodRows = await db
    .select()
    .from(foods)
    .where(or(isNull(foods.userId), eq(foods.userId, userId)));

  const ingredientRows = await db.select().from(foodIngredients);
  const byFoodId = new Map<number, typeof ingredientRows>();
  for (const row of ingredientRows) {
    const arr = byFoodId.get(row.foodId) ?? [];
    arr.push(row);
    byFoodId.set(row.foodId, arr);
  }

  return foodRows.map((f) => ({
    id: f.id,
    name: f.name,
    cuisine: f.cuisine,
    category: f.category,
    dietType: f.dietType,
    servingSizeG: f.servingSizeG,
    servingUnit: f.servingUnit,
    calories: f.calories,
    proteinG: f.proteinG,
    carbsG: f.carbsG,
    fatG: f.fatG,
    fiberG: f.fiberG,
    ironMg: f.ironMg,
    calciumMg: f.calciumMg,
    vitaminCMg: f.vitaminCMg,
    potassiumMg: f.potassiumMg,
    estimatedCostInr: f.estimatedCostInr,
    allergens: f.allergens,
    sourceLabel: f.sourceLabel,
    cookingInstructions: f.cookingInstructions,
    ingredients: (byFoodId.get(f.id) ?? []).map((i) => ({
      name: i.ingredientName,
      quantity: i.quantity,
      unit: i.unit,
      calories: i.calories,
      proteinG: i.proteinG,
      carbsG: i.carbsG,
      fatG: i.fatG,
      fiberG: i.fiberG,
    })),
  }));
}

async function syncDailyNutritionRecord(userId: number, dateStr: string, mealPlanId: number): Promise<void> {
  const items = await db.select().from(mealItems).where(eq(mealItems.mealPlanId, mealPlanId));
  const completedTotals = items
    .filter((i) => i.completed)
    .reduce(
      (acc, i) => ({
        calories: acc.calories + i.calories,
        proteinG: acc.proteinG + i.proteinG,
        carbsG: acc.carbsG + i.carbsG,
        fatG: acc.fatG + i.fatG,
        fiberG: acc.fiberG + i.fiberG,
      }),
      { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
    );

  const [existing] = await db
    .select()
    .from(nutritionalRecords)
    .where(and(eq(nutritionalRecords.userId, userId), eq(nutritionalRecords.recordDate, dateStr)));

  if (existing) {
    await db
      .update(nutritionalRecords)
      .set({
        calories: Math.round(completedTotals.calories),
        proteinG: Number(completedTotals.proteinG.toFixed(1)),
        carbsG: Number(completedTotals.carbsG.toFixed(1)),
        fatG: Number(completedTotals.fatG.toFixed(1)),
        fiberG: Number(completedTotals.fiberG.toFixed(1)),
      })
      .where(eq(nutritionalRecords.id, existing.id));
  } else {
    const [profile] = await db
      .select({ currentWeightKg: healthProfiles.currentWeightKg })
      .from(healthProfiles)
      .where(eq(healthProfiles.userId, userId));

    await db.insert(nutritionalRecords).values({
      userId,
      recordDate: dateStr,
      calories: Math.round(completedTotals.calories),
      proteinG: Number(completedTotals.proteinG.toFixed(1)),
      carbsG: Number(completedTotals.carbsG.toFixed(1)),
      fatG: Number(completedTotals.fatG.toFixed(1)),
      fiberG: Number(completedTotals.fiberG.toFixed(1)),
      weightKg: profile?.currentWeightKg ?? null,
    });
  }
}

async function ensureTodayMealPlan(userId: number, dateStr: string, forceRegenerate = false) {
  const existingPlans = await db
    .select()
    .from(mealPlans)
    .where(and(eq(mealPlans.userId, userId), eq(mealPlans.planDate, dateStr)))
    .orderBy(desc(mealPlans.createdAt))
    .limit(1);

  if (existingPlans.length > 0 && !forceRegenerate) {
    const items = await db.select().from(mealItems).where(eq(mealItems.mealPlanId, existingPlans[0].id));
    if (items.length > 0) {
      return { plan: existingPlans[0], items };
    }
  }

  if (existingPlans.length > 0 && forceRegenerate) {
    await db.delete(mealPlans).where(eq(mealPlans.id, existingPlans[0].id));
  }

  const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
  const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
  const userAllergies = await db.select().from(allergies).where(eq(allergies.userId, userId));
  const allFoods = await loadAllFoodsForUser(userId);

  const generatedSlots = buildDailyMealPlanFromVerifiedDb({
    allFoods,
    dietaryPreference: profile?.dietaryPreference ?? 'vegetarian',
    userAllergies: userAllergies.map((a) => a.substance),
    dailyCalories: goals?.dailyCalories ?? 2000,
    offsetSeed: forceRegenerate ? Math.floor(Math.random() * 10) : 0,
  });

  const totals = generatedSlots.reduce(
    (acc, s) => ({
      calories: acc.calories + s.calories,
      proteinG: acc.proteinG + s.proteinG,
      carbsG: acc.carbsG + s.carbsG,
      fatG: acc.fatG + s.fatG,
      fiberG: acc.fiberG + s.fiberG,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
  );

  const [newPlan] = await db
    .insert(mealPlans)
    .values({
      userId,
      planDate: dateStr,
      totalCalories: Math.round(totals.calories),
      totalProteinG: Number(totals.proteinG.toFixed(1)),
      totalCarbsG: Number(totals.carbsG.toFixed(1)),
      totalFatG: Number(totals.fatG.toFixed(1)),
      totalFiberG: Number(totals.fiberG.toFixed(1)),
    })
    .returning();

  const insertedItems = await db
    .insert(mealItems)
    .values(
      generatedSlots.map((slot) => ({
        mealPlanId: newPlan.id,
        userId,
        slot: slot.slot,
        foodId: slot.foodId,
        foodName: slot.foodName,
        servings: slot.servings,
        ingredients: slot.ingredients,
        cookingInstructions: slot.cookingInstructions,
        calories: slot.calories,
        proteinG: slot.proteinG,
        carbsG: slot.carbsG,
        fatG: slot.fatG,
        fiberG: slot.fiberG,
        micronutrients: slot.micronutrients,
        estimatedCostInr: slot.estimatedCostInr,
        completed: false,
        isFavorite: false,
      }))
    )
    .returning();

  return { plan: newPlan, items: insertedItems };
}

async function ensureWeeklyWorkoutPlan(userId: number, forceRegenerate = false) {
  await ensureReferenceDataSeeded();
  const existing = await db.select().from(workoutPlans).where(eq(workoutPlans.userId, userId));
  if (existing.length === 7 && !forceRegenerate) {
    return existing;
  }

  if (existing.length > 0 && forceRegenerate) {
    await db.delete(workoutPlans).where(eq(workoutPlans.userId, userId));
  }

  const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
  const templates = buildWeeklyWorkoutSchedule({
    gymAvailable: profile?.gymAvailable ?? false,
    exerciseExperience: profile?.exerciseExperience ?? 'beginner',
    fitnessGoal: profile?.fitnessGoal ?? 'general_fitness',
    mobilityLimitations: profile?.mobilityLimitations ?? '',
  });

  const inserted = await db
    .insert(workoutPlans)
    .values(
      templates.map((t) => ({
        userId,
        dayOfWeek: t.dayOfWeek,
        title: t.title,
        focusArea: t.focusArea,
        isRestDay: t.isRestDay,
        warmup: t.warmup,
        cooldown: t.cooldown,
        exercisesList: t.exercisesList,
      }))
    )
    .returning();

  return inserted;
}

// ---------------- HEALTH CHECK ----------------
router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'HealthMate AI' });
});

// ---------------- AUTH ROUTES ----------------
const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
  preferredLanguage: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
});

router.post('/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide a valid name, email, and password (8+ chars).' });
  }

  const emailLower = parsed.data.email.toLowerCase();
  try {
    const existing = await db.select().from(users).where(eq(users.email, emailLower));
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const verificationCode = generateNumericCode(6);
    const uid = `local_${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: emailLower,
        name: parsed.data.name,
        role: 'member',
        authProvider: 'password',
        passwordHash: hashPassword(parsed.data.password),
        emailVerified: false,
        verificationCodeHash: sha256Hash(verificationCode),
        verificationExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      })
      .returning();

    await provisionDefaultUserData(created.id, parsed.data.preferredLanguage);
    const token = signSessionToken({
      userId: created.id,
      uid: created.uid,
      email: created.email,
      role: created.role,
    });

    await recordAuditEvent({
      userId: created.id,
      eventType: 'account_created',
      details: 'Registered via email and password.',
    });

    res.status(201).json({
      token,
      user: {
        id: created.id,
        uid: created.uid,
        email: created.email,
        name: created.name,
        role: created.role,
        emailVerified: created.emailVerified,
        authProvider: created.authProvider,
      },
      verificationDelivery: 'preview_code',
      previewVerificationCode: verificationCode,
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

router.post('/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter both email and password.' });
  }

  const emailLower = parsed.data.email.toLowerCase();
  try {
    const [user] = await db.select().from(users).where(eq(users.email, emailLower));
    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await provisionDefaultUserData(user.id);
    const token = signSessionToken({
      userId: user.id,
      uid: user.uid,
      email: user.email,
      role: user.role,
    });

    await recordAuditEvent({
      userId: user.id,
      eventType: 'login',
      details: 'Signed in using email and password.',
    });

    res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
        authProvider: user.authProvider,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

router.post('/auth/firebase-session', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing Firebase ID token.' });
  }
  const idToken = authHeader.slice('Bearer '.length).trim();

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email) {
      return res.status(400).json({ error: 'Google account has no email address.' });
    }

    const synced = await getOrCreateFirebaseUser({
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name,
      emailVerified: decoded.email_verified,
    });

    await recordAuditEvent({
      userId: synced.id,
      eventType: 'login',
      details: 'Signed in via Google / Firebase Authentication.',
    });

    const [profile] = await db
      .select()
      .from(healthProfiles)
      .where(eq(healthProfiles.userId, synced.id));

    res.json({
      user: synced,
      onboardingCompleted: profile?.onboardingCompleted ?? false,
    });
  } catch (error) {
    console.error('Firebase session error:', error);
    res.status(401).json({ error: 'Unable to verify Google sign-in token.' });
  }
});

router.post('/auth/verify-email', requireAuth, async (req: AuthRequest, res) => {
  const code = String(req.body?.code ?? '').trim();
  if (!code) {
    return res.status(400).json({ error: 'Verification code is required.' });
  }

  try {
    const [user] = await db.select().from(users).where(eq(users.id, req.authUser!.id));
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    if (user.emailVerified) {
      return res.json({ verified: true, message: 'Email is already verified.' });
    }
    if (
      !user.verificationCodeHash ||
      !user.verificationExpiresAt ||
      user.verificationExpiresAt < new Date() ||
      sha256Hash(code) !== user.verificationCodeHash
    ) {
      return res.status(400).json({ error: 'Invalid or expired verification code.' });
    }

    await db
      .update(users)
      .set({
        emailVerified: true,
        verificationCodeHash: null,
        verificationExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    res.json({ verified: true, message: 'Email verified successfully.' });
  } catch (error) {
    console.error('Verify email error:', error);
    res.status(500).json({ error: 'Verification failed.' });
  }
});

router.post('/auth/resend-verification', requireAuth, async (req: AuthRequest, res) => {
  try {
    const code = generateNumericCode(6);
    await db
      .update(users)
      .set({
        verificationCodeHash: sha256Hash(code),
        verificationExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      })
      .where(eq(users.id, req.authUser!.id));

    res.json({
      verificationDelivery: 'preview_code',
      previewVerificationCode: code,
    });
  } catch (error) {
    console.error('Resend verification error:', error);
    res.status(500).json({ error: 'Failed to issue verification code.' });
  }
});

router.post('/auth/forgot-password', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!email) {
    return res.status(400).json({ error: 'Please enter your account email.' });
  }

  try {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    if (!user || user.authProvider !== 'password') {
      return res.json({
        message: 'If a password-based account exists for that email, reset instructions have been prepared.',
      });
    }

    const resetCode = generateNumericCode(6);
    await db
      .update(users)
      .set({
        resetTokenHash: sha256Hash(resetCode),
        resetExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      })
      .where(eq(users.id, user.id));

    res.json({
      message: 'Password reset code generated.',
      resetDelivery: 'preview_code',
      previewResetCode: resetCode,
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Unable to initiate password reset.' });
  }
});

const resetPasswordSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().min(4),
  newPassword: z.string().min(8).max(128),
});

router.post('/auth/reset-password', async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide email, reset code, and a new password (8+ chars).' });
  }

  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, parsed.data.email.toLowerCase()));

    if (
      !user ||
      !user.resetTokenHash ||
      !user.resetExpiresAt ||
      user.resetExpiresAt < new Date() ||
      sha256Hash(parsed.data.code) !== user.resetTokenHash
    ) {
      return res.status(400).json({ error: 'Invalid or expired password reset code.' });
    }

    await db
      .update(users)
      .set({
        passwordHash: hashPassword(parsed.data.newPassword),
        resetTokenHash: null,
        resetExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    await recordAuditEvent({
      userId: user.id,
      eventType: 'password_reset',
      details: 'Password updated via reset flow.',
    });

    res.json({ message: 'Password reset successful. You can now sign in.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Unable to reset password.' });
  }
});

router.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
    const userAllergyRows = await db.select().from(allergies).where(eq(allergies.userId, userId));
    const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    const [latestConsent] = await db
      .select()
      .from(consentAuditRecords)
      .where(eq(consentAuditRecords.userId, userId))
      .orderBy(desc(consentAuditRecords.createdAt))
      .limit(1);

    res.json({
      user: req.authUser,
      profile,
      goals,
      allergies: userAllergyRows,
      preferences: prefs,
      consent: {
        aiProcessingConsent: latestConsent?.aiProcessingConsent ?? true,
        healthDataConsent: latestConsent?.healthDataConsent ?? true,
      },
    });
  } catch (error) {
    console.error('Get /auth/me error:', error);
    res.status(500).json({ error: 'Failed to load user profile.' });
  }
});

// ---------------- PROFILE & ONBOARDING ----------------
const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  age: z.number().int().min(13).max(110),
  dateOfBirth: z.string().trim().min(4).max(20),
  heightCm: z.number().min(100).max(240),
  currentWeightKg: z.number().min(30).max(260),
  targetWeightKg: z.number().min(30).max(260),
  biologicalSex: z.enum(['male', 'female', 'other', 'prefer_not_to_say']),
  country: z.string().trim().min(2).max(80),
  location: z.string().trim().max(120),
  climateZone: z.enum(['cool', 'moderate', 'warm', 'hot_humid']),
  dietaryPreference: z.enum(['vegetarian', 'vegan', 'eggetarian', 'non_vegetarian']),
  activityLevel: z.enum(['sedentary', 'lightly_active', 'moderately_active', 'very_active', 'athlete']),
  exerciseExperience: z.enum(['beginner', 'intermediate', 'advanced']),
  gymAvailable: z.boolean(),
  availableEquipment: z.array(z.string()).default([]),
  sleepTargetHours: z.number().min(4).max(12),
  bedtime: z.string().trim().min(4).max(10),
  wakeTime: z.string().trim().min(4).max(10),
  fitnessGoal: z.enum([
    'weight_gain',
    'weight_loss',
    'muscle_building',
    'fat_loss',
    'strength_improvement',
    'general_fitness',
    'maintaining_weight',
  ]),
  medicalConditions: z.array(z.string()).default([]),
  fluidRestrictionMl: z.number().int().min(500).max(5000).nullable().optional(),
  medications: z.string().max(400).default(''),
  mobilityLimitations: z.string().max(400).default(''),
  allergiesList: z.array(z.object({ substance: z.string().trim().min(1), kind: z.enum(['allergy', 'intolerance']) })).default([]),
  dietaryTags: z.array(z.string()).default([]),
  preferredLanguage: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
  onboardingCompleted: z.boolean().optional(),
});

router.put('/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid profile values provided.', details: parsed.error.flatten() });
  }

  const userId = req.authUser!.id;
  const data = parsed.data;

  try {
    if (data.name) {
      await db
        .update(users)
        .set({ name: data.name, updatedAt: new Date() })
        .where(eq(users.id, userId));
    }

    if (data.preferredLanguage) {
      await db
        .update(userPreferences)
        .set({ preferredLanguage: data.preferredLanguage })
        .where(eq(userPreferences.userId, userId));
    }

    const [updatedProfile] = await db
      .update(healthProfiles)
      .set({
        age: data.age,
        dateOfBirth: data.dateOfBirth,
        heightCm: data.heightCm,
        currentWeightKg: data.currentWeightKg,
        targetWeightKg: data.targetWeightKg,
        biologicalSex: data.biologicalSex,
        country: data.country,
        location: data.location,
        climateZone: data.climateZone,
        dietaryPreference: data.dietaryPreference,
        activityLevel: data.activityLevel,
        exerciseExperience: data.exerciseExperience,
        gymAvailable: data.gymAvailable,
        availableEquipment: data.availableEquipment,
        sleepTargetHours: data.sleepTargetHours,
        bedtime: data.bedtime,
        wakeTime: data.wakeTime,
        fitnessGoal: data.fitnessGoal,
        medicalConditions: data.medicalConditions,
        fluidRestrictionMl: data.fluidRestrictionMl ?? null,
        medications: data.medications,
        mobilityLimitations: data.mobilityLimitations,
        onboardingCompleted: data.onboardingCompleted ?? true,
        updatedAt: new Date(),
      })
      .where(eq(healthProfiles.userId, userId))
      .returning();

    // Update allergies
    await db.delete(allergies).where(eq(allergies.userId, userId));
    if (data.allergiesList.length > 0) {
      await db.insert(allergies).values(
        data.allergiesList.map((a) => ({
          userId,
          substance: a.substance,
          kind: a.kind,
          severity: 'moderate',
        }))
      );
    }

    // Update extra dietary preferences
    await db.delete(dietaryPreferences).where(eq(dietaryPreferences.userId, userId));
    if (data.dietaryTags.length > 0) {
      await db.insert(dietaryPreferences).values(
        data.dietaryTags.map((tag) => ({
          userId,
          preferenceKey: 'tag',
          preferenceValue: tag,
        }))
      );
    }

    // Recalculate targets
    const targets = calculateHealthTargets({
      age: data.age,
      heightCm: data.heightCm,
      currentWeightKg: data.currentWeightKg,
      targetWeightKg: data.targetWeightKg,
      biologicalSex: data.biologicalSex,
      climateZone: data.climateZone,
      dietaryPreference: data.dietaryPreference,
      activityLevel: data.activityLevel,
      exerciseExperience: data.exerciseExperience,
      gymAvailable: data.gymAvailable,
      availableEquipment: data.availableEquipment,
      fitnessGoal: data.fitnessGoal,
      medicalConditions: data.medicalConditions,
      fluidRestrictionMl: data.fluidRestrictionMl ?? null,
      mobilityLimitations: data.mobilityLimitations,
    });

    const [updatedGoals] = await db
      .update(userGoals)
      .set({
        dailyCalories: targets.dailyCalories,
        proteinG: targets.proteinG,
        carbsG: targets.carbsG,
        fatG: targets.fatG,
        fiberG: targets.fiberG,
        waterTargetMl: targets.waterTargetMl,
        stepTarget: targets.stepTarget,
        activeMinutesTarget: targets.activeMinutesTarget,
        formulaNotes: targets.formulaNotes,
        updatedAt: new Date(),
      })
      .where(eq(userGoals.userId, userId))
      .returning();

    // Refresh today's meal plan and weekly workout plan to adapt to updated profile!
    await ensureTodayMealPlan(userId, todayIso(), true);
    await ensureWeeklyWorkoutPlan(userId, true);

    await recordAuditEvent({
      userId,
      eventType: 'profile_updated',
      details: `Updated health profile (${data.fitnessGoal}, ${data.dietaryPreference}).`,
    });

    res.json({
      profile: updatedProfile,
      goals: updatedGoals,
      hydrationCaution: targets.hydrationCaution,
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update health profile.' });
  }
});

// ---------------- DASHBOARD ----------------
router.get('/dashboard', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const today = todayIso();
  const currentDay = getCurrentDayOfWeek();

  try {
    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
    const { plan, items: todayMeals } = await ensureTodayMealPlan(userId, today);
    const weeklyWorkouts = await ensureWeeklyWorkoutPlan(userId);
    const todayWorkout = weeklyWorkouts.find((w) => w.dayOfWeek === currentDay) ?? weeklyWorkouts[0];

    const todayWaterRows = await db
      .select()
      .from(waterIntake)
      .where(and(eq(waterIntake.userId, userId), eq(waterIntake.logDate, today)));
    const waterConsumedMl = todayWaterRows.reduce((s, r) => s + r.amountMl, 0);

    const [todayWalk] = await db
      .select()
      .from(walkingActivity)
      .where(and(eq(walkingActivity.userId, userId), eq(walkingActivity.activityDate, today)));

    const [latestSleep] = await db
      .select()
      .from(sleepRecords)
      .where(eq(sleepRecords.userId, userId))
      .orderBy(desc(sleepRecords.sleepDate))
      .limit(1);

    const nutritionHistory = await db
      .select()
      .from(nutritionalRecords)
      .where(and(eq(nutritionalRecords.userId, userId), gte(nutritionalRecords.recordDate, daysAgoIso(14))))
      .orderBy(nutritionalRecords.recordDate);

    const waterHistoryRows = await db
      .select()
      .from(waterIntake)
      .where(and(eq(waterIntake.userId, userId), gte(waterIntake.logDate, daysAgoIso(7))));

    const walkHistory = await db
      .select()
      .from(walkingActivity)
      .where(and(eq(walkingActivity.userId, userId), gte(walkingActivity.activityDate, daysAgoIso(7))))
      .orderBy(walkingActivity.activityDate);

    const workoutSessionsRows = await db
      .select()
      .from(workoutSessions)
      .where(and(eq(workoutSessions.userId, userId), gte(workoutSessions.sessionDate, daysAgoIso(7))));

    const setLogs7d = await db
      .select()
      .from(exerciseSetLogs)
      .where(and(eq(exerciseSetLogs.userId, userId), gte(exerciseSetLogs.sessionDate, daysAgoIso(7))));

    const [latestMeasurement] = await db
      .select()
      .from(bodyMeasurements)
      .where(eq(bodyMeasurements.userId, userId))
      .orderBy(desc(bodyMeasurements.measureDate), desc(bodyMeasurements.createdAt))
      .limit(1);

    const weeklyVolumeKg = Math.round(setLogs7d.reduce((s, r) => s + r.totalVolumeKg, 0));
    const recoveryStatus = computeRecoveryStatus({
      sessionDates7d: Array.from(
        new Set([
          ...workoutSessionsRows.map((s) => s.sessionDate),
          ...setLogs7d.map((l) => l.sessionDate),
        ])
      ),
      recentRpes: setLogs7d.map((l) => l.rpe),
      latestSleepHours: latestSleep?.hoursSlept ?? null,
    });

    const consumed = todayMeals
      .filter((m) => m.completed)
      .reduce(
        (acc, m) => ({
          calories: acc.calories + m.calories,
          proteinG: acc.proteinG + m.proteinG,
          carbsG: acc.carbsG + m.carbsG,
          fatG: acc.fatG + m.fatG,
          fiberG: acc.fiberG + m.fiberG,
        }),
        { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
      );

    // Build 7-day hydration chart
    const waterMap = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
      waterMap.set(daysAgoIso(i), 0);
    }
    for (const row of waterHistoryRows) {
      if (waterMap.has(row.logDate)) {
        waterMap.set(row.logDate, (waterMap.get(row.logDate) ?? 0) + row.amountMl);
      }
    }

    const mealsCompletedCount = todayMeals.filter((m) => m.completed).length;
    const workoutCompletedToday = workoutSessionsRows.some((s) => s.sessionDate === today && s.completed);
    const hydrationPct = goals ? Math.min(100, Math.round((waterConsumedMl / goals.waterTargetMl) * 100)) : 0;
    const stepsPct = goals ? Math.min(100, Math.round(((todayWalk?.steps ?? 0) / goals.stepTarget) * 100)) : 0;
    const mealsPct = todayMeals.length > 0 ? Math.round((mealsCompletedCount / todayMeals.length) * 100) : 0;
    const workoutPct = todayWorkout?.isRestDay ? 100 : workoutCompletedToday ? 100 : 0;
    const dailyCompletionPct = Math.round((mealsPct + hydrationPct + stepsPct + workoutPct) / 4);

    const calc = profile
      ? calculateHealthTargets({
          age: profile.age,
          heightCm: profile.heightCm,
          currentWeightKg: profile.currentWeightKg,
          targetWeightKg: profile.targetWeightKg,
          biologicalSex: profile.biologicalSex,
          climateZone: profile.climateZone,
          dietaryPreference: profile.dietaryPreference,
          activityLevel: profile.activityLevel,
          exerciseExperience: profile.exerciseExperience,
          gymAvailable: profile.gymAvailable,
          availableEquipment: profile.availableEquipment,
          fitnessGoal: profile.fitnessGoal,
          medicalConditions: profile.medicalConditions,
          fluidRestrictionMl: profile.fluidRestrictionMl,
          mobilityLimitations: profile.mobilityLimitations,
        })
      : null;

    const [prefs] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));

    const userReminders = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.enabled, true)))
      .orderBy(notifications.scheduledTime);

    const remainingProteinG = goals ? Math.max(0, Math.round(goals.proteinG - consumed.proteinG)) : 0;
    const remainingWaterMl = goals ? Math.max(0, goals.waterTargetMl - waterConsumedMl) : 0;
    const remainingSteps = goals ? Math.max(0, goals.stepTarget - (todayWalk?.steps ?? 0)) : 0;

    const aiSuggestions: Array<{ title: string; detail: string; route: string }> = [];
    if (remainingProteinG > 15) {
      aiSuggestions.push({
        title: `${remainingProteinG}g protein left today`,
        detail: 'Explore paneer, soya chunks, sprouts, or grilled chicken high-protein recipes.',
        route: 'protein',
      });
    }
    if (remainingWaterMl > 400) {
      aiSuggestions.push({
        title: `${remainingWaterMl} ml hydration remaining`,
        detail: calc?.hydrationCaution
          ? 'Follow your medical fluid cap with steady small sips.'
          : 'Sip 250 ml steadily over the next 2 hours rather than drinking late at night.',
        route: 'hydration',
      });
    }
    if (remainingSteps > 1200) {
      aiSuggestions.push({
        title: `${remainingSteps.toLocaleString()} steps to daily target`,
        detail: 'A 10-minute post-meal walk adds ~1,000 steps and supports digestion.',
        route: 'walking',
      });
    }
    if (!workoutCompletedToday && todayWorkout && !todayWorkout.isRestDay) {
      aiSuggestions.push({
        title: `Ready for ${todayWorkout.title}`,
        detail: `${todayWorkout.exercisesList.length} exercises scheduled · Recovery status: ${recoveryStatus.status.replace('_', ' ')}.`,
        route: 'workouts',
      });
    }
    if (aiSuggestions.length === 0) {
      aiSuggestions.push({
        title: 'Strong daily momentum',
        detail: 'Your nutrition, movement, and hydration targets are well on track today.',
        route: 'reports',
      });
    }

    res.json({
      date: today,
      profile,
      goals,
      preferences: prefs ?? null,
      hydrationCaution: calc?.hydrationCaution ?? null,
      consumed: {
        calories: Math.round(consumed.calories),
        proteinG: Number(consumed.proteinG.toFixed(1)),
        carbsG: Number(consumed.carbsG.toFixed(1)),
        fatG: Number(consumed.fatG.toFixed(1)),
        fiberG: Number(consumed.fiberG.toFixed(1)),
      },
      waterConsumedMl,
      todaySteps: todayWalk?.steps ?? 0,
      todayActiveMinutes: todayWalk?.activeMinutes ?? 0,
      todayMeals,
      mealPlanId: plan.id,
      todayWorkout,
      workoutCompletedToday,
      latestSleep: latestSleep ?? null,
      latestMeasurement: latestMeasurement ?? null,
      weeklyVolumeKg,
      recoveryStatus,
      dailyCompletionPct,
      upcomingReminders: userReminders.slice(0, 5),
      aiSuggestions: aiSuggestions.slice(0, 3),
      charts: {
        nutritionHistory,
        hydration7d: Array.from(waterMap.entries()).map(([date, ml]) => ({ date: date.slice(5), ml })),
        walk7d: walkHistory.map((w) => ({ date: w.activityDate.slice(5), steps: w.steps })),
        workoutSessions7d: workoutSessionsRows,
      },
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Failed to load dashboard summary.' });
  }
});

// ---------------- NUTRITION & FOOD DATABASE ----------------
router.get('/nutrition/plan', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const dateStr = typeof req.query.date === 'string' ? req.query.date : todayIso();
  try {
    const { plan, items } = await ensureTodayMealPlan(userId, dateStr);
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
    res.json({ plan, items, goals });
  } catch (error) {
    console.error('Get meal plan error:', error);
    res.status(500).json({ error: 'Failed to load meal plan.' });
  }
});

router.post('/nutrition/plan/generate', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const dateStr = typeof req.body?.date === 'string' ? req.body.date : todayIso();
  try {
    const { plan, items } = await ensureTodayMealPlan(userId, dateStr, true);
    res.json({ plan, items });
  } catch (error) {
    console.error('Regenerate meal plan error:', error);
    res.status(500).json({ error: 'Failed to regenerate meal plan.' });
  }
});

router.post('/nutrition/items/:id/toggle-complete', requireAuth, async (req: AuthRequest, res) => {
  const itemId = Number(req.params.id);
  const userId = req.authUser!.id;
  if (!Number.isFinite(itemId)) return res.status(400).json({ error: 'Invalid meal item ID.' });

  try {
    const [item] = await db
      .select()
      .from(mealItems)
      .where(and(eq(mealItems.id, itemId), eq(mealItems.userId, userId)));
    if (!item) return res.status(404).json({ error: 'Meal item not found.' });

    const nextCompleted = !item.completed;
    const [updated] = await db
      .update(mealItems)
      .set({ completed: nextCompleted, completedAt: nextCompleted ? new Date() : null })
      .where(eq(mealItems.id, item.id))
      .returning();

    const [plan] = await db.select().from(mealPlans).where(eq(mealPlans.id, item.mealPlanId));
    if (plan) {
      await syncDailyNutritionRecord(userId, plan.planDate, plan.id);
    }

    res.json({ item: updated });
  } catch (error) {
    console.error('Toggle meal complete error:', error);
    res.status(500).json({ error: 'Failed to update meal status.' });
  }
});

router.post('/nutrition/items/:id/toggle-favorite', requireAuth, async (req: AuthRequest, res) => {
  const itemId = Number(req.params.id);
  const userId = req.authUser!.id;
  if (!Number.isFinite(itemId)) return res.status(400).json({ error: 'Invalid meal item ID.' });

  try {
    const [item] = await db
      .select()
      .from(mealItems)
      .where(and(eq(mealItems.id, itemId), eq(mealItems.userId, userId)));
    if (!item) return res.status(404).json({ error: 'Meal item not found.' });

    const [updated] = await db
      .update(mealItems)
      .set({ isFavorite: !item.isFavorite })
      .where(eq(mealItems.id, item.id))
      .returning();

    if (item.foodId) {
      await db.update(foods).set({ isFavorite: updated.isFavorite }).where(eq(foods.id, item.foodId));
    }

    res.json({ item: updated });
  } catch (error) {
    console.error('Toggle favorite error:', error);
    res.status(500).json({ error: 'Failed to update favorite status.' });
  }
});

router.post('/nutrition/items/:id/replace', requireAuth, async (req: AuthRequest, res) => {
  const itemId = Number(req.params.id);
  const userId = req.authUser!.id;
  const targetFoodId = req.body?.foodId ? Number(req.body.foodId) : null;
  if (!Number.isFinite(itemId)) return res.status(400).json({ error: 'Invalid meal item ID.' });

  try {
    const [existing] = await db
      .select()
      .from(mealItems)
      .where(and(eq(mealItems.id, itemId), eq(mealItems.userId, userId)));
    if (!existing) return res.status(404).json({ error: 'Meal item not found.' });

    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const userAllergies = await db.select().from(allergies).where(eq(allergies.userId, userId));
    const allFoods = await loadAllFoodsForUser(userId);

    let chosenFood = targetFoodId ? allFoods.find((f) => f.id === targetFoodId) : undefined;
    if (!chosenFood) {
      const slotCategories =
        existing.slot === 'mid_morning_snack' || existing.slot === 'evening_snack'
          ? ['snack', 'beverage']
          : [existing.slot];
      const candidates = allFoods.filter(
        (f) =>
          f.id !== existing.foodId &&
          slotCategories.includes(f.category) &&
          (!profile ||
            (f.dietType === 'vegan' ||
              profile.dietaryPreference === 'non_vegetarian' ||
              (profile.dietaryPreference === 'eggetarian' && f.dietType !== 'non_vegetarian') ||
              (profile.dietaryPreference === 'vegetarian' &&
                (f.dietType === 'vegetarian' || f.dietType === 'vegan')))) &&
          !userAllergies.some((a) =>
            f.allergens.some((fa) => fa.toLowerCase().includes(a.substance.toLowerCase()))
          )
      );
      const pool = candidates.length > 0 ? candidates : allFoods.filter((f) => f.id !== existing.foodId);
      chosenFood = pool[Math.floor(Math.random() * pool.length)] ?? allFoods[0];
    }

    const scaled = scaleFoodToSlot(
      chosenFood,
      existing.slot as 'breakfast' | 'mid_morning_snack' | 'lunch' | 'evening_snack' | 'dinner',
      existing.calories || 400
    );

    const [updated] = await db
      .update(mealItems)
      .set({
        foodId: scaled.foodId,
        foodName: scaled.foodName,
        servings: scaled.servings,
        ingredients: scaled.ingredients,
        cookingInstructions: scaled.cookingInstructions,
        calories: scaled.calories,
        proteinG: scaled.proteinG,
        carbsG: scaled.carbsG,
        fatG: scaled.fatG,
        fiberG: scaled.fiberG,
        micronutrients: scaled.micronutrients,
        estimatedCostInr: scaled.estimatedCostInr,
        completed: false,
        completedAt: null,
      })
      .where(eq(mealItems.id, existing.id))
      .returning();

    const [plan] = await db.select().from(mealPlans).where(eq(mealPlans.id, existing.mealPlanId));
    if (plan) {
      await syncDailyNutritionRecord(userId, plan.planDate, plan.id);
    }

    res.json({ item: updated });
  } catch (error) {
    console.error('Replace meal error:', error);
    res.status(500).json({ error: 'Failed to replace meal item.' });
  }
});

router.get('/foods', requireAuth, async (req: AuthRequest, res) => {
  try {
    const allFoods = await loadAllFoodsForUser(req.authUser!.id);
    res.json({ foods: allFoods });
  } catch (error) {
    console.error('Get foods error:', error);
    res.status(500).json({ error: 'Failed to fetch food database.' });
  }
});

const customFoodSchema = z.object({
  name: z.string().trim().min(2).max(100),
  cuisine: z.enum(['Indian', 'International']),
  category: z.enum(['breakfast', 'snack', 'lunch', 'dinner', 'beverage']),
  dietType: z.enum(['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian']),
  servingSizeG: z.number().min(10).max(2000),
  servingUnit: z.enum(['g', 'ml']),
  calories: z.number().min(1).max(3000),
  proteinG: z.number().min(0).max(250),
  carbsG: z.number().min(0).max(400),
  fatG: z.number().min(0).max(200),
  fiberG: z.number().min(0).max(100),
  estimatedCostInr: z.number().int().min(0).max(5000).default(50),
  cookingInstructions: z.string().max(600).default(''),
  addToTodaySlot: z
    .enum(['breakfast', 'mid_morning_snack', 'lunch', 'evening_snack', 'dinner'])
    .optional(),
});

router.post('/foods', requireAuth, async (req: AuthRequest, res) => {
  const parsed = customFoodSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid food values provided.' });
  }

  const userId = req.authUser!.id;
  const d = parsed.data;
  try {
    const [createdFood] = await db
      .insert(foods)
      .values({
        userId,
        name: d.name,
        cuisine: d.cuisine,
        category: d.category,
        dietType: d.dietType,
        servingSizeG: d.servingSizeG,
        servingUnit: d.servingUnit,
        calories: d.calories,
        proteinG: d.proteinG,
        carbsG: d.carbsG,
        fatG: d.fatG,
        fiberG: d.fiberG,
        estimatedCostInr: d.estimatedCostInr,
        sourceLabel: 'User Custom Entry',
        cookingInstructions: d.cookingInstructions,
      })
      .returning();

    await db.insert(foodIngredients).values({
      foodId: createdFood.id,
      ingredientName: d.name,
      quantity: d.servingSizeG,
      unit: d.servingUnit,
      calories: d.calories,
      proteinG: d.proteinG,
      carbsG: d.carbsG,
      fatG: d.fatG,
      fiberG: d.fiberG,
    });

    if (d.addToTodaySlot) {
      const { plan } = await ensureTodayMealPlan(userId, todayIso());
      await db.insert(mealItems).values({
        mealPlanId: plan.id,
        userId,
        slot: d.addToTodaySlot,
        foodId: createdFood.id,
        foodName: createdFood.name,
        servings: 1,
        ingredients: [
          {
            name: d.name,
            quantity: d.servingSizeG,
            unit: d.servingUnit,
            calories: d.calories,
            proteinG: d.proteinG,
            carbsG: d.carbsG,
            fatG: d.fatG,
            fiberG: d.fiberG,
          },
        ],
        cookingInstructions: d.cookingInstructions,
        calories: d.calories,
        proteinG: d.proteinG,
        carbsG: d.carbsG,
        fatG: d.fatG,
        fiberG: d.fiberG,
        micronutrients: { ironMg: 0, calciumMg: 0, vitaminCMg: 0, potassiumMg: 0 },
        estimatedCostInr: d.estimatedCostInr,
        completed: true,
        completedAt: new Date(),
      });
      await syncDailyNutritionRecord(userId, todayIso(), plan.id);
    }

    res.status(201).json({ food: createdFood });
  } catch (error) {
    console.error('Create custom food error:', error);
    res.status(500).json({ error: 'Failed to save custom food.' });
  }
});

// ---------------- MACRO CALCULATOR & REPORTS ----------------
router.get('/macros/summary', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const today = todayIso();
  try {
    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
    const { items } = await ensureTodayMealPlan(userId, today);
    const records30d = await db
      .select()
      .from(nutritionalRecords)
      .where(and(eq(nutritionalRecords.userId, userId), gte(nutritionalRecords.recordDate, daysAgoIso(30))))
      .orderBy(nutritionalRecords.recordDate);

    const consumed = items
      .filter((i) => i.completed)
      .reduce(
        (acc, i) => ({
          calories: acc.calories + i.calories,
          proteinG: acc.proteinG + i.proteinG,
          carbsG: acc.carbsG + i.carbsG,
          fatG: acc.fatG + i.fatG,
          fiberG: acc.fiberG + i.fiberG,
          ironMg: acc.ironMg + (i.micronutrients?.ironMg ?? 0),
          calciumMg: acc.calciumMg + (i.micronutrients?.calciumMg ?? 0),
          vitaminCMg: acc.vitaminCMg + (i.micronutrients?.vitaminCMg ?? 0),
          potassiumMg: acc.potassiumMg + (i.micronutrients?.potassiumMg ?? 0),
        }),
        { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, ironMg: 0, calciumMg: 0, vitaminCMg: 0, potassiumMg: 0 }
      );

    res.json({ profile, goals, consumed, records30d });
  } catch (error) {
    console.error('Macro summary error:', error);
    res.status(500).json({ error: 'Failed to load macro summary.' });
  }
});

router.post('/macros/simulate', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    age: z.number().int().min(13).max(110),
    heightCm: z.number().min(100).max(240),
    currentWeightKg: z.number().min(30).max(260),
    targetWeightKg: z.number().min(30).max(260),
    biologicalSex: z.string(),
    activityLevel: z.string(),
    fitnessGoal: z.string(),
    climateZone: z.string().default('warm'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid parameters for macro calculator.' });

  const calc = calculateHealthTargets({
    ...parsed.data,
    dietaryPreference: 'vegetarian',
    exerciseExperience: 'beginner',
    gymAvailable: false,
    availableEquipment: [],
    medicalConditions: [],
    fluidRestrictionMl: null,
    mobilityLimitations: '',
  });
  res.json({ calculated: calc });
});

// ---------------- HYDRATION ----------------
router.get('/hydration', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const today = todayIso();
  try {
    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
    const logs = await db
      .select()
      .from(waterIntake)
      .where(and(eq(waterIntake.userId, userId), gte(waterIntake.logDate, daysAgoIso(7))))
      .orderBy(desc(waterIntake.loggedAt));

    const todayLogs = logs.filter((l) => l.logDate === today);
    const totalTodayMl = todayLogs.reduce((s, l) => s + l.amountMl, 0);

    const calc = profile
      ? calculateHealthTargets({
          age: profile.age,
          heightCm: profile.heightCm,
          currentWeightKg: profile.currentWeightKg,
          targetWeightKg: profile.targetWeightKg,
          biologicalSex: profile.biologicalSex,
          climateZone: profile.climateZone,
          dietaryPreference: profile.dietaryPreference,
          activityLevel: profile.activityLevel,
          exerciseExperience: profile.exerciseExperience,
          gymAvailable: profile.gymAvailable,
          availableEquipment: profile.availableEquipment,
          fitnessGoal: profile.fitnessGoal,
          medicalConditions: profile.medicalConditions,
          fluidRestrictionMl: profile.fluidRestrictionMl,
          mobilityLimitations: profile.mobilityLimitations,
        })
      : null;

    const weeklyMap = new Map<string, number>();
    for (let i = 6; i >= 0; i--) weeklyMap.set(daysAgoIso(i), 0);
    for (const l of logs) {
      if (weeklyMap.has(l.logDate)) {
        weeklyMap.set(l.logDate, (weeklyMap.get(l.logDate) ?? 0) + l.amountMl);
      }
    }

    res.json({
      targetMl: goals?.waterTargetMl ?? 2500,
      totalTodayMl,
      todayLogs,
      weeklySeries: Array.from(weeklyMap.entries()).map(([date, ml]) => ({ date: date.slice(5), ml })),
      hydrationCaution: calc?.hydrationCaution ?? null,
    });
  } catch (error) {
    console.error('Get hydration error:', error);
    res.status(500).json({ error: 'Failed to load hydration logs.' });
  }
});

router.post('/hydration', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    amountMl: z.number().int().min(25).max(2000),
    note: z.string().max(120).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter water amount between 25 ml and 2000 ml.' });

  try {
    const [inserted] = await db
      .insert(waterIntake)
      .values({
        userId: req.authUser!.id,
        logDate: todayIso(),
        amountMl: parsed.data.amountMl,
        note: parsed.data.note,
      })
      .returning();
    res.status(201).json({ entry: inserted });
  } catch (error) {
    console.error('Log water error:', error);
    res.status(500).json({ error: 'Failed to log water intake.' });
  }
});

router.delete('/hydration/:id', requireAuth, async (req: AuthRequest, res) => {
  const entryId = Number(req.params.id);
  if (!Number.isFinite(entryId)) return res.status(400).json({ error: 'Invalid entry ID.' });
  try {
    await db
      .delete(waterIntake)
      .where(and(eq(waterIntake.id, entryId), eq(waterIntake.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete water error:', error);
    res.status(500).json({ error: 'Failed to delete water entry.' });
  }
});

// ---------------- WORKOUTS & EXERCISE LIBRARY ----------------
router.get('/exercises', requireAuth, async (_req, res) => {
  try {
    await ensureReferenceDataSeeded();
    const list = await db.select().from(exercises).orderBy(exercises.bodyPart, exercises.name);
    res.json({ exercises: list });
  } catch (error) {
    console.error('Get exercises error:', error);
    res.status(500).json({ error: 'Failed to load exercise library.' });
  }
});

router.get('/workouts/schedule', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  try {
    const plans = await ensureWeeklyWorkoutPlan(userId);
    const sessions = await db
      .select()
      .from(workoutSessions)
      .where(and(eq(workoutSessions.userId, userId), gte(workoutSessions.sessionDate, daysAgoIso(14))))
      .orderBy(desc(workoutSessions.loggedAt));
    res.json({ plans, sessions, currentDay: getCurrentDayOfWeek() });
  } catch (error) {
    console.error('Get workout schedule error:', error);
    res.status(500).json({ error: 'Failed to load workout schedule.' });
  }
});

router.post('/workouts/schedule/regenerate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const plans = await ensureWeeklyWorkoutPlan(req.authUser!.id, true);
    res.json({ plans });
  } catch (error) {
    console.error('Regenerate workout error:', error);
    res.status(500).json({ error: 'Failed to regenerate workout schedule.' });
  }
});

router.post('/workouts/schedule/:planId/toggle-exercise', requireAuth, async (req: AuthRequest, res) => {
  const planId = Number(req.params.planId);
  const exerciseSlug = String(req.body?.exerciseSlug ?? '');
  if (!Number.isFinite(planId) || !exerciseSlug) {
    return res.status(400).json({ error: 'Invalid workout update request.' });
  }

  try {
    const [plan] = await db
      .select()
      .from(workoutPlans)
      .where(and(eq(workoutPlans.id, planId), eq(workoutPlans.userId, req.authUser!.id)));
    if (!plan) return res.status(404).json({ error: 'Workout day not found.' });

    const updatedExercises = plan.exercisesList.map((ex) =>
      ex.exerciseSlug === exerciseSlug ? { ...ex, completed: !ex.completed } : ex
    );

    const [updated] = await db
      .update(workoutPlans)
      .set({ exercisesList: updatedExercises, updatedAt: new Date() })
      .where(eq(workoutPlans.id, plan.id))
      .returning();

    res.json({ plan: updated });
  } catch (error) {
    console.error('Toggle exercise error:', error);
    res.status(500).json({ error: 'Failed to update exercise completion.' });
  }
});

router.post('/workouts/sessions', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    dayOfWeek: z.string().min(3),
    title: z.string().min(2),
    durationMinutes: z.number().int().min(5).max(240).default(35),
    notes: z.string().max(300).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid workout session details.' });

  try {
    const [session] = await db
      .insert(workoutSessions)
      .values({
        userId: req.authUser!.id,
        sessionDate: todayIso(),
        dayOfWeek: parsed.data.dayOfWeek,
        title: parsed.data.title,
        durationMinutes: parsed.data.durationMinutes,
        completed: true,
        notes: parsed.data.notes,
      })
      .returning();
    res.status(201).json({ session });
  } catch (error) {
    console.error('Log workout session error:', error);
    res.status(500).json({ error: 'Failed to log workout session.' });
  }
});

// ---------------- WALKING & ACTIVITY ----------------
router.get('/walking', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const today = todayIso();
  try {
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
    const logs = await db
      .select()
      .from(walkingActivity)
      .where(and(eq(walkingActivity.userId, userId), gte(walkingActivity.activityDate, daysAgoIso(14))))
      .orderBy(walkingActivity.activityDate);

    const todayRow = logs.find((l) => l.activityDate === today);
    res.json({
      stepTarget: goals?.stepTarget ?? 8000,
      activeMinutesTarget: goals?.activeMinutesTarget ?? 30,
      today: todayRow ?? { activityDate: today, steps: 0, activeMinutes: 0, distanceKm: 0, source: 'manual' },
      history: logs,
    });
  } catch (error) {
    console.error('Get walking error:', error);
    res.status(500).json({ error: 'Failed to load walking tracker.' });
  }
});

router.post('/walking', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    steps: z.number().int().min(0).max(80000),
    activeMinutes: z.number().int().min(0).max(600),
    mode: z.enum(['add', 'set']).default('add'),
    source: z.string().max(40).default('manual'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Please enter valid steps and active minutes.' });

  const userId = req.authUser!.id;
  const today = todayIso();
  try {
    const [existing] = await db
      .select()
      .from(walkingActivity)
      .where(and(eq(walkingActivity.userId, userId), eq(walkingActivity.activityDate, today)));

    const totalSteps = parsed.data.mode === 'add' ? (existing?.steps ?? 0) + parsed.data.steps : parsed.data.steps;
    const totalMinutes =
      parsed.data.mode === 'add'
        ? (existing?.activeMinutes ?? 0) + parsed.data.activeMinutes
        : parsed.data.activeMinutes;
    const distanceKm = Number(((totalSteps * 0.76) / 1000).toFixed(2));

    if (existing) {
      const [updated] = await db
        .update(walkingActivity)
        .set({
          steps: totalSteps,
          activeMinutes: totalMinutes,
          distanceKm,
          source: parsed.data.source,
          updatedAt: new Date(),
        })
        .where(eq(walkingActivity.id, existing.id))
        .returning();
      return res.json({ entry: updated });
    }

    const [created] = await db
      .insert(walkingActivity)
      .values({
        userId,
        activityDate: today,
        steps: totalSteps,
        activeMinutes: totalMinutes,
        distanceKm,
        source: parsed.data.source,
      })
      .returning();
    res.status(201).json({ entry: created });
  } catch (error) {
    console.error('Save walking error:', error);
    res.status(500).json({ error: 'Failed to log walking activity.' });
  }
});

// ---------------- SLEEP & WEIGHT LOGGING ----------------
router.post('/sleep', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    hoursSlept: z.number().min(1).max(16),
    qualityScore: z.number().int().min(1).max(5),
    bedtime: z.string().default('22:30'),
    wakeTime: z.string().default('06:30'),
    notes: z.string().max(240).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid sleep record values.' });

  try {
    const [created] = await db
      .insert(sleepRecords)
      .values({
        userId: req.authUser!.id,
        sleepDate: todayIso(),
        ...parsed.data,
      })
      .returning();
    res.status(201).json({ sleep: created });
  } catch (error) {
    console.error('Log sleep error:', error);
    res.status(500).json({ error: 'Failed to log sleep record.' });
  }
});

router.post('/weight', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({ weightKg: z.number().min(30).max(260) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid weight value.' });

  const userId = req.authUser!.id;
  const today = todayIso();
  try {
    await db
      .update(healthProfiles)
      .set({ currentWeightKg: parsed.data.weightKg, updatedAt: new Date() })
      .where(eq(healthProfiles.userId, userId));

    const [existing] = await db
      .select()
      .from(nutritionalRecords)
      .where(and(eq(nutritionalRecords.userId, userId), eq(nutritionalRecords.recordDate, today)));

    if (existing) {
      await db
        .update(nutritionalRecords)
        .set({ weightKg: parsed.data.weightKg })
        .where(eq(nutritionalRecords.id, existing.id));
    } else {
      await db.insert(nutritionalRecords).values({
        userId,
        recordDate: today,
        calories: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        fiberG: 0,
        weightKg: parsed.data.weightKg,
      });
    }

    res.json({ weightKg: parsed.data.weightKg });
  } catch (error) {
    console.error('Log weight error:', error);
    res.status(500).json({ error: 'Failed to save weight log.' });
  }
});

// ---------------- AI MULTI-AGENT CHAT ----------------
router.get('/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const messages = await db
      .select()
      .from(healthConversations)
      .where(eq(healthConversations.userId, req.authUser!.id))
      .orderBy(healthConversations.createdAt);
    res.json({ messages });
  } catch (error) {
    console.error('Load chat history error:', error);
    res.status(500).json({ error: 'Failed to load conversation history.' });
  }
});

router.post('/chat', requireAuth, async (req: AuthRequest, res) => {
  const message = String(req.body?.message ?? '').trim();
  const regenerate = Boolean(req.body?.regenerate);
  const requestedLanguage = req.body?.language;
  if (!message || message.length > 2000) {
    return res.status(400).json({ error: 'Please enter a health or fitness question (under 2000 chars).' });
  }

  const userId = req.authUser!.id;
  try {
    const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    const language = normalizeLanguageCode(requestedLanguage || prefs?.preferredLanguage);

    if (!regenerate) {
      await db.insert(healthConversations).values({
        userId,
        role: 'user',
        agentName: 'User',
        content: message,
        structuredMeta: null,
      });
    }

    const agentResponse = await runMultiAgentCoordinator({
      userId,
      userName: req.authUser!.name,
      userMessage: message,
      language,
    });

    const [assistantMsg] = await db
      .insert(healthConversations)
      .values({
        userId,
        role: 'assistant',
        agentName: agentResponse.routedAgents.join(' → '),
        content: agentResponse.coordinatorSummary,
        structuredMeta: agentResponse as unknown as Record<string, unknown>,
      })
      .returning();

    res.json({ message: assistantMsg, meta: agentResponse, language });
  } catch (error: unknown) {
    console.error('Multi-agent chat error:', error);
    const errMsg = error instanceof Error ? error.message : 'Unable to reach AI coordinator.';
    res.status(502).json({ error: errMsg });
  }
});

router.delete('/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db.delete(healthConversations).where(eq(healthConversations.userId, req.authUser!.id));
    res.json({ cleared: true });
  } catch (error) {
    console.error('Clear chat error:', error);
    res.status(500).json({ error: 'Failed to clear chat history.' });
  }
});

// ---------------- NOTIFICATIONS ----------------
router.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const today = todayIso();
  try {
    const list = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(notifications.scheduledTime);

    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
    const { items: todayMeals } = await ensureTodayMealPlan(userId, today);
    const waterRows = await db
      .select()
      .from(waterIntake)
      .where(and(eq(waterIntake.userId, userId), eq(waterIntake.logDate, today)));
    const [walkRow] = await db
      .select()
      .from(walkingActivity)
      .where(and(eq(walkingActivity.userId, userId), eq(walkingActivity.activityDate, today)));
    const [todaySession] = await db
      .select()
      .from(workoutSessions)
      .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.sessionDate, today)));
    const [latestSleep] = await db
      .select()
      .from(sleepRecords)
      .where(eq(sleepRecords.userId, userId))
      .orderBy(desc(sleepRecords.sleepDate))
      .limit(1);

    const mealsCompleted = todayMeals.filter((m) => m.completed).length;
    const proteinConsumedG = Number(
      todayMeals
        .filter((m) => m.completed)
        .reduce((s, m) => s + m.proteinG, 0)
        .toFixed(1)
    );
    const waterConsumedMl = waterRows.reduce((s, r) => s + r.amountMl, 0);
    const stepsCompleted = walkRow?.steps ?? 0;

    const [prefs] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));

    res.json({
      notifications: list,
      preferences: {
        preferredLanguage: prefs?.preferredLanguage ?? 'en-IN',
        timezone: prefs?.timezone ?? 'Asia/Kolkata',
        quietHoursStart: prefs?.quietHoursStart ?? '22:30',
        quietHoursEnd: prefs?.quietHoursEnd ?? '06:30',
      },
      dailySummary: {
        date: today,
        mealsCompleted,
        mealsTotal: todayMeals.length,
        proteinConsumedG,
        proteinRemainingG: Math.max(0, Number(((goals?.proteinG ?? 90) - proteinConsumedG).toFixed(1))),
        waterConsumedMl,
        waterRemainingMl: Math.max(0, (goals?.waterTargetMl ?? 2500) - waterConsumedMl),
        stepsCompleted,
        stepsRemaining: Math.max(0, (goals?.stepTarget ?? 8000) - stepsCompleted),
        workoutDoneToday: Boolean(todaySession?.completed),
        latestSleepHours: latestSleep?.hoursSlept ?? null,
      },
    });
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ error: 'Failed to load reminders.' });
  }
});

router.patch('/notifications/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    enabled: z.boolean().optional(),
    scheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    title: z.string().min(2).max(100).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!Number.isFinite(id) || !parsed.success) {
    return res.status(400).json({ error: 'Invalid reminder update.' });
  }

  try {
    const [updated] = await db
      .update(notifications)
      .set(parsed.data)
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser!.id)))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Reminder not found.' });
    res.json({ notification: updated });
  } catch (error) {
    console.error('Update notification error:', error);
    res.status(500).json({ error: 'Failed to update reminder.' });
  }
});

router.post('/notifications', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    kind: z.enum(['meal', 'water', 'walking', 'workout', 'sleep', 'weekly_summary']),
    title: z.string().trim().min(2).max(100),
    scheduledTime: z.string().regex(/^\d{2}:\d{2}$/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid reminder fields.' });

  try {
    const [created] = await db
      .insert(notifications)
      .values({
        userId: req.authUser!.id,
        kind: parsed.data.kind,
        title: parsed.data.title,
        scheduledTime: parsed.data.scheduledTime,
        enabled: true,
        channel: 'browser',
      })
      .returning();
    res.status(201).json({ notification: created });
  } catch (error) {
    console.error('Create notification error:', error);
    res.status(500).json({ error: 'Failed to create reminder.' });
  }
});

router.delete('/notifications/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid reminder ID.' });
  try {
    await db
      .delete(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete notification error:', error);
    res.status(500).json({ error: 'Failed to delete reminder.' });
  }
});

router.post('/notifications/:id/snooze', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    minutes: z.number().int().min(5).max(240).optional(),
    clear: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body ?? {});
  if (!Number.isFinite(id) || !parsed.success) {
    return res.status(400).json({ error: 'Invalid snooze request.' });
  }

  const snoozedUntil = parsed.data.clear
    ? null
    : new Date(Date.now() + (parsed.data.minutes ?? 30) * 60_000);

  try {
    const [updated] = await db
      .update(notifications)
      .set({ snoozedUntil })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser!.id)))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Reminder not found.' });
    res.json({ notification: updated });
  } catch (error) {
    console.error('Snooze notification error:', error);
    res.status(500).json({ error: 'Failed to snooze reminder.' });
  }
});

// ---------------- REPORTS & DEMO HISTORY ----------------
router.get('/reports', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const period = req.query.period === 'monthly' ? 'monthly' : 'weekly';
  const daysBack = period === 'monthly' ? 30 : 7;
  const start = daysAgoIso(daysBack - 1);
  const end = todayIso();

  try {
    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));

    const nutritionRows = await db
      .select()
      .from(nutritionalRecords)
      .where(and(eq(nutritionalRecords.userId, userId), gte(nutritionalRecords.recordDate, start)))
      .orderBy(nutritionalRecords.recordDate);

    const waterRows = await db
      .select()
      .from(waterIntake)
      .where(and(eq(waterIntake.userId, userId), gte(waterIntake.logDate, start)));

    const walkRows = await db
      .select()
      .from(walkingActivity)
      .where(and(eq(walkingActivity.userId, userId), gte(walkingActivity.activityDate, start)))
      .orderBy(walkingActivity.activityDate);

    const sleepRows = await db
      .select()
      .from(sleepRecords)
      .where(and(eq(sleepRecords.userId, userId), gte(sleepRecords.sleepDate, start)))
      .orderBy(sleepRecords.sleepDate);

    const workoutRows = await db
      .select()
      .from(workoutSessions)
      .where(and(eq(workoutSessions.userId, userId), gte(workoutSessions.sessionDate, start)))
      .orderBy(workoutSessions.sessionDate);

    const avgCalories = nutritionRows.length
      ? Math.round(nutritionRows.reduce((s, r) => s + r.calories, 0) / nutritionRows.length)
      : 0;
    const avgProtein = nutritionRows.length
      ? Number((nutritionRows.reduce((s, r) => s + r.proteinG, 0) / nutritionRows.length).toFixed(1))
      : 0;
    const totalWaterMl = waterRows.reduce((s, r) => s + r.amountMl, 0);
    const waterDaysCount = new Set(waterRows.map((r) => r.logDate)).size || 1;
    const avgWaterMl = Math.round(totalWaterMl / waterDaysCount);
    const avgSteps = walkRows.length
      ? Math.round(walkRows.reduce((s, r) => s + r.steps, 0) / walkRows.length)
      : 0;
    const avgSleepHours = sleepRows.length
      ? Number((sleepRows.reduce((s, r) => s + r.hoursSlept, 0) / sleepRows.length).toFixed(1))
      : 0;

    const summaryData = {
      period,
      startDate: start,
      endDate: end,
      avgCalories,
      avgProtein,
      avgWaterMl,
      avgSteps,
      avgSleepHours,
      workoutsCompleted: workoutRows.filter((w) => w.completed).length,
      currentWeightKg: profile?.currentWeightKg ?? null,
      targetWeightKg: profile?.targetWeightKg ?? null,
    };

    await db.insert(progressReports).values({
      userId,
      period,
      startDate: start,
      endDate: end,
      summaryData,
    });

    res.json({
      summary: summaryData,
      goals,
      series: {
        nutrition: nutritionRows,
        walking: walkRows,
        sleep: sleepRows,
        workouts: workoutRows,
      },
      disclaimer:
        'Objective tracking summary only. Trends reflect logged habits over time and do not constitute medical diagnosis or proof of clinical outcome.',
    });
  } catch (error) {
    console.error('Get reports error:', error);
    res.status(500).json({ error: 'Failed to generate progress report.' });
  }
});

// Clearly-labeled demo data loader for testing charts & reports
router.post('/demo/load-sample-history', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  try {
    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
    const baseWeight = profile?.currentWeightKg ?? 70;
    const calTarget = goals?.dailyCalories ?? 2000;
    const protTarget = goals?.proteinG ?? 95;

    for (let i = 6; i >= 1; i--) {
      const dateStr = daysAgoIso(i);
      const [existingNutr] = await db
        .select({ id: nutritionalRecords.id })
        .from(nutritionalRecords)
        .where(and(eq(nutritionalRecords.userId, userId), eq(nutritionalRecords.recordDate, dateStr)));

      if (!existingNutr) {
        await db.insert(nutritionalRecords).values({
          userId,
          recordDate: dateStr,
          calories: Math.round(calTarget * (0.86 + (i % 3) * 0.06)),
          proteinG: Math.round(protTarget * (0.82 + (i % 3) * 0.08)),
          carbsG: Math.round((goals?.carbsG ?? 220) * 0.92),
          fatG: Math.round((goals?.fatG ?? 60) * 0.9),
          fiberG: 28 + (i % 5),
          weightKg: Number((baseWeight + i * 0.1).toFixed(1)),
        });
      }

      const [existingWater] = await db
        .select({ id: waterIntake.id })
        .from(waterIntake)
        .where(and(eq(waterIntake.userId, userId), eq(waterIntake.logDate, dateStr)));

      if (!existingWater) {
        await db.insert(waterIntake).values({
          userId,
          logDate: dateStr,
          amountMl: Math.min(goals?.waterTargetMl ?? 2500, 1800 + (i % 4) * 250),
          note: 'Demo sample log',
        });
      }

      const [existingWalk] = await db
        .select({ id: walkingActivity.id })
        .from(walkingActivity)
        .where(and(eq(walkingActivity.userId, userId), eq(walkingActivity.activityDate, dateStr)));

      if (!existingWalk) {
        const steps = 6200 + (6 - i) * 480;
        await db.insert(walkingActivity).values({
          userId,
          activityDate: dateStr,
          steps,
          activeMinutes: 25 + (6 - i) * 4,
          distanceKm: Number(((steps * 0.76) / 1000).toFixed(2)),
          source: 'demo_sample',
        });
      }

      const [existingSleep] = await db
        .select({ id: sleepRecords.id })
        .from(sleepRecords)
        .where(and(eq(sleepRecords.userId, userId), eq(sleepRecords.sleepDate, dateStr)));

      if (!existingSleep) {
        await db.insert(sleepRecords).values({
          userId,
          sleepDate: dateStr,
          hoursSlept: Number((6.8 + (i % 3) * 0.4).toFixed(1)),
          qualityScore: 3 + (i % 3),
          bedtime: '22:45',
          wakeTime: '06:30',
          notes: 'Demo sample sleep log',
        });
      }
    }

    res.json({ loaded: true, label: '7-day sample demo data loaded' });
  } catch (error) {
    console.error('Demo load error:', error);
    res.status(500).json({ error: 'Failed to load demo sample history.' });
  }
});

// ---------------- PRIVACY, CONSENT, EXPORT & DELETION ----------------
router.get('/privacy', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  try {
    const records = await db
      .select()
      .from(consentAuditRecords)
      .where(eq(consentAuditRecords.userId, userId))
      .orderBy(desc(consentAuditRecords.createdAt))
      .limit(25);
    const [latest] = records;
    res.json({
      aiProcessingConsent: latest?.aiProcessingConsent ?? true,
      healthDataConsent: latest?.healthDataConsent ?? true,
      auditLogs: records,
    });
  } catch (error) {
    console.error('Get privacy error:', error);
    res.status(500).json({ error: 'Failed to load privacy settings.' });
  }
});

router.post('/privacy/consent', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    aiProcessingConsent: z.boolean(),
    healthDataConsent: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid consent payload.' });

  await recordAuditEvent({
    userId: req.authUser!.id,
    eventType: 'ai_share_toggled',
    aiProcessingConsent: parsed.data.aiProcessingConsent,
    healthDataConsent: parsed.data.healthDataConsent,
    details: `Consent updated: AI processing=${parsed.data.aiProcessingConsent}, Health storage=${parsed.data.healthDataConsent}`,
  });

  res.json({ updated: true, ...parsed.data });
});

router.get('/privacy/export', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  try {
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId));
    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
    const userAllergies = await db.select().from(allergies).where(eq(allergies.userId, userId));
    const meals = await db.select().from(mealItems).where(eq(mealItems.userId, userId));
    const water = await db.select().from(waterIntake).where(eq(waterIntake.userId, userId));
    const walks = await db.select().from(walkingActivity).where(eq(walkingActivity.userId, userId));
    const sleeps = await db.select().from(sleepRecords).where(eq(sleepRecords.userId, userId));
    const workouts = await db.select().from(workoutSessions).where(eq(workoutSessions.userId, userId));

    await recordAuditEvent({
      userId,
      eventType: 'data_exported',
      details: 'User exported personal health records JSON.',
    });

    res.json({
      exportedAt: new Date().toISOString(),
      user,
      profile,
      goals,
      allergies: userAllergies,
      meals,
      water,
      walks,
      sleeps,
      workouts,
    });
  } catch (error) {
    console.error('Export data error:', error);
    res.status(500).json({ error: 'Failed to export user data.' });
  }
});

router.delete('/privacy/account', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db.delete(users).where(eq(users.id, req.authUser!.id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ error: 'Failed to delete account.' });
  }
});

// ---------------- SECTION 20: AI PROTEIN FOOD DISCOVERY & SMART RECIPE AGENT ----------------
router.get('/protein/overview', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const today = todayIso();
  try {
    await ensureProteinDataSeeded();
    const allFoods = await db.select().from(proteinFoods).orderBy(desc(proteinFoods.proteinPer100g));
    const allRecipes = await db
      .select()
      .from(proteinRecipes)
      .where(or(isNull(proteinRecipes.userId), eq(proteinRecipes.userId, userId)))
      .orderBy(desc(proteinRecipes.createdAt));

    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));
    const userAllergyRows = await db.select().from(allergies).where(eq(allergies.userId, userId));

    const { items: todayMeals } = await ensureTodayMealPlan(userId, today);
    const consumedProteinTodayG = Number(
      todayMeals
        .filter((m) => m.completed)
        .reduce((s, m) => s + m.proteinG, 0)
        .toFixed(1)
    );
    const targetProteinG = goals?.proteinG ?? 90;
    const remainingProteinTodayG = Math.max(0, Number((targetProteinG - consumedProteinTodayG).toFixed(1)));

    const [latestWeeklyPlan] = await db
      .select()
      .from(weeklyProteinPlans)
      .where(eq(weeklyProteinPlans.userId, userId))
      .orderBy(desc(weeklyProteinPlans.createdAt))
      .limit(1);

    const shoppingList = await db
      .select()
      .from(shoppingListItems)
      .where(eq(shoppingListItems.userId, userId))
      .orderBy(shoppingListItems.category, shoppingListItems.ingredientName);

    const [prefs] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));

    res.json({
      foods: allFoods,
      recipes: allRecipes,
      profile,
      goals,
      allergies: userAllergyRows,
      consumedProteinTodayG,
      targetProteinG,
      remainingProteinTodayG,
      weeklyPlan: latestWeeklyPlan ?? null,
      shoppingList,
      preferredRecipeIds: prefs?.preferredRecipeIds ?? [],
    });
  } catch (error) {
    console.error('Protein overview error:', error);
    res.status(500).json({ error: 'Failed to load Protein Food Discovery & Recipe Agent data.' });
  }
});

const generateRecipeSchema = z.object({
  prompt: z.string().trim().min(3).max(400),
  mealSlot: z.enum(['breakfast', 'lunch', 'dinner', 'snack']).default('lunch'),
  cuisine: z.enum(['Indian', 'International']).default('Indian'),
  budgetFriendly: z.boolean().default(true),
  availableIngredients: z.array(z.string().trim().min(1)).max(15).default([]),
});

router.post('/protein/recipes/generate', requireAuth, async (req: AuthRequest, res) => {
  const parsed = generateRecipeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please describe the protein recipe you want (3–400 chars).' });
  }

  const userId = req.authUser!.id;
  try {
    await ensureProteinDataSeeded();
    const draft = await generateCustomProteinRecipeWithAI({
      userId,
      prompt: parsed.data.prompt,
      mealSlot: parsed.data.mealSlot,
      cuisine: parsed.data.cuisine,
      budgetFriendly: parsed.data.budgetFriendly,
      availableIngredients: parsed.data.availableIngredients,
    });

    const calculated = calculateRecipeFromIngredients(draft.rawIngredients, draft.servings);

    const imageByContext =
      draft.dietType === 'non_vegetarian'
        ? '/src/assets/images/recipe_tandoori_chicken_bowl_1796494680686.jpg'
        : draft.mealSlot === 'breakfast'
        ? '/src/assets/images/recipe_paneer_moong_chilla_1796494679540.jpg'
        : draft.mealSlot === 'snack'
        ? '/src/assets/images/recipe_sprouts_chana_chaat_1796494680199.jpg'
        : '/src/assets/images/recipe_soya_chunks_curry_1796494679359.jpg';

    const slug = `custom-${userId}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const [created] = await db
      .insert(proteinRecipes)
      .values({
        userId,
        slug,
        name: draft.name,
        imageUrl: imageByContext,
        cuisine: draft.cuisine,
        mealSlot: draft.mealSlot,
        dietType: draft.dietType,
        goalTags: draft.goalTags,
        prepMinutes: draft.prepMinutes,
        cookMinutes: draft.cookMinutes,
        servings: draft.servings,
        cookingTemp: draft.cookingTemp,
        ingredients: calculated.ingredients,
        steps: draft.steps,
        ingredientBenefits: draft.ingredientBenefits,
        ingredientLimitations: draft.ingredientLimitations,
        storageInstructions: draft.storageInstructions,
        safetyPrecautions: draft.safetyPrecautions,
        caloriesPerServing: calculated.caloriesPerServing,
        proteinPerServing: calculated.proteinPerServing,
        carbsPerServing: calculated.carbsPerServing,
        fatPerServing: calculated.fatPerServing,
        fiberPerServing: calculated.fiberPerServing,
        estimatedCostInr: calculated.estimatedCostInr,
        sourceLabel: 'AI Chef + IFCT/USDA Verified Calculation',
      })
      .returning();

    res.status(201).json({ recipe: created });
  } catch (error: unknown) {
    console.error('Generate protein recipe error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Unable to generate custom protein recipe.',
    });
  }
});

router.post('/protein/recipes/:id/log-to-today', requireAuth, async (req: AuthRequest, res) => {
  const recipeId = Number(req.params.id);
  const slotSchema = z.object({
    slot: z.enum(['breakfast', 'mid_morning_snack', 'lunch', 'evening_snack', 'dinner']).optional(),
  });
  const parsed = slotSchema.safeParse(req.body ?? {});
  if (!Number.isFinite(recipeId) || !parsed.success) {
    return res.status(400).json({ error: 'Invalid recipe or meal slot.' });
  }

  const userId = req.authUser!.id;
  try {
    const [recipe] = await db
      .select()
      .from(proteinRecipes)
      .where(
        and(
          eq(proteinRecipes.id, recipeId),
          or(isNull(proteinRecipes.userId), eq(proteinRecipes.userId, userId))
        )
      );

    if (!recipe) return res.status(404).json({ error: 'Protein recipe not found.' });

    const fallbackSlot =
      recipe.mealSlot === 'breakfast'
        ? 'breakfast'
        : recipe.mealSlot === 'snack'
        ? 'evening_snack'
        : recipe.mealSlot === 'dinner'
        ? 'dinner'
        : 'lunch';
    const targetSlot = parsed.data.slot ?? fallbackSlot;

    const today = todayIso();
    const { plan } = await ensureTodayMealPlan(userId, today);

    const [createdItem] = await db
      .insert(mealItems)
      .values({
        mealPlanId: plan.id,
        userId,
        slot: targetSlot,
        foodId: null,
        foodName: recipe.name,
        servings: 1,
        ingredients: recipe.ingredients.map((i) => ({
          name: `${i.name} (${i.state})`,
          quantity: i.quantity,
          unit: i.unit,
          calories: i.calories,
          proteinG: i.proteinG,
          carbsG: i.carbsG,
          fatG: i.fatG,
          fiberG: i.fiberG,
        })),
        cookingInstructions: recipe.steps.join(' '),
        calories: recipe.caloriesPerServing,
        proteinG: recipe.proteinPerServing,
        carbsG: recipe.carbsPerServing,
        fatG: recipe.fatPerServing,
        fiberG: recipe.fiberPerServing,
        micronutrients: { ironMg: 2.5, calciumMg: 85, vitaminCMg: 8, potassiumMg: 320 },
        estimatedCostInr: recipe.estimatedCostInr,
        completed: true,
        completedAt: new Date(),
      })
      .returning();

    await syncDailyNutritionRecord(userId, today, plan.id);
    res.status(201).json({ logged: true, item: createdItem });
  } catch (error) {
    console.error('Log protein recipe error:', error);
    res.status(500).json({ error: 'Failed to log recipe to today’s nutrition plan.' });
  }
});

router.post('/protein/weekly-plan/generate', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const budgetFriendlyOnly = Boolean(req.body?.budgetFriendlyOnly);
  try {
    await ensureProteinDataSeeded();
    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const userAllergyRows = await db.select().from(allergies).where(eq(allergies.userId, userId));
    const allRecipes = await db
      .select()
      .from(proteinRecipes)
      .where(or(isNull(proteinRecipes.userId), eq(proteinRecipes.userId, userId)));

    const generated = buildWeeklyProteinPlan({
      recipes: allRecipes,
      dietaryPreference: profile?.dietaryPreference ?? 'vegetarian',
      userAllergies: userAllergyRows.map((a) => a.substance),
      budgetFriendlyOnly,
    });

    await db.delete(weeklyProteinPlans).where(eq(weeklyProteinPlans.userId, userId));
    await db.delete(shoppingListItems).where(eq(shoppingListItems.userId, userId));

    const [createdPlan] = await db
      .insert(weeklyProteinPlans)
      .values({
        userId,
        weekStartDate: todayIso(),
        days: generated.days,
      })
      .returning();

    const createdShopping =
      generated.shoppingItems.length > 0
        ? await db
            .insert(shoppingListItems)
            .values(
              generated.shoppingItems.map((item) => ({
                userId,
                weeklyPlanId: createdPlan.id,
                ingredientName: item.ingredientName,
                quantityText: item.quantityText,
                category: item.category,
                estimatedPriceInr: item.estimatedPriceInr,
                purchased: false,
              }))
            )
            .returning()
        : [];

    res.status(201).json({
      weeklyPlan: createdPlan,
      shoppingList: createdShopping,
      weeklyCostInr: generated.weeklyCostInr,
      avgDailyProteinG: generated.avgDailyProteinG,
    });
  } catch (error) {
    console.error('Generate weekly protein plan error:', error);
    res.status(500).json({ error: 'Failed to generate 7-day protein meal plan.' });
  }
});

router.patch('/protein/shopping-list/:id/toggle', requireAuth, async (req: AuthRequest, res) => {
  const itemId = Number(req.params.id);
  const userId = req.authUser!.id;
  if (!Number.isFinite(itemId)) return res.status(400).json({ error: 'Invalid shopping item ID.' });

  try {
    const [existing] = await db
      .select()
      .from(shoppingListItems)
      .where(and(eq(shoppingListItems.id, itemId), eq(shoppingListItems.userId, userId)));
    if (!existing) return res.status(404).json({ error: 'Shopping list item not found.' });

    const [updated] = await db
      .update(shoppingListItems)
      .set({ purchased: !existing.purchased })
      .where(eq(shoppingListItems.id, existing.id))
      .returning();

    res.json({ item: updated });
  } catch (error) {
    console.error('Toggle shopping item error:', error);
    res.status(500).json({ error: 'Failed to update shopping list item.' });
  }
});

router.delete('/protein/shopping-list/:id', requireAuth, async (req: AuthRequest, res) => {
  const itemId = Number(req.params.id);
  const userId = req.authUser!.id;
  if (!Number.isFinite(itemId)) return res.status(400).json({ error: 'Invalid shopping item ID.' });

  try {
    await db
      .delete(shoppingListItems)
      .where(and(eq(shoppingListItems.id, itemId), eq(shoppingListItems.userId, userId)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete shopping item error:', error);
    res.status(500).json({ error: 'Failed to remove shopping item.' });
  }
});

router.post('/protein/chat', requireAuth, async (req: AuthRequest, res) => {
  const message = String(req.body?.message ?? '').trim();
  if (!message || message.length > 1500) {
    return res.status(400).json({ error: 'Please ask a protein food or recipe question (under 1500 chars).' });
  }

  try {
    await ensureProteinDataSeeded();
    const allFoods = await db.select().from(proteinFoods);
    const result = await runProteinRecipeChatAgent({
      userId: req.authUser!.id,
      userMessage: message,
      verifiedFoodsSummary: allFoods.map((f) => ({
        name: f.name,
        category: f.category,
        stateLabel: f.stateLabel,
        proteinPer100g: f.proteinPer100g,
        caloriesPer100g: f.caloriesPer100g,
        estimatedPriceInr: f.estimatedPriceInr,
        priceUnitLabel: f.priceUnitLabel,
        isAffordableIndian: f.isAffordableIndian,
      })),
    });
    res.json(result);
  } catch (error: unknown) {
    console.error('Protein chat error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Unable to reach AI Recipe Instructor.',
    });
  }
});

// ---------------- VOICE ASSISTANT (12-LANGUAGE STT / TTS) ----------------
router.post('/assistant/transcribe', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    audioBase64: z.string().min(20).max(10_500_000),
    mimeType: z.enum(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/mpeg']),
    language: z.enum(SUPPORTED_LANGUAGE_CODES).default('en-IN'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide a valid audio recording (max 8 MB).' });
  }

  try {
    const transcript = await transcribeAudioWithAI({
      userId: req.authUser!.id,
      audioBase64: parsed.data.audioBase64,
      mimeType: parsed.data.mimeType,
      language: parsed.data.language,
    });
    res.json({ transcript });
  } catch (error: unknown) {
    console.error('Transcribe error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Unable to transcribe voice recording.',
    });
  }
});

router.post('/assistant/tts', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    text: z.string().trim().min(1).max(900),
    language: z.enum(SUPPORTED_LANGUAGE_CODES).default('en-IN'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide text (1–900 characters) for voice synthesis.' });
  }

  try {
    const audioBase64 = await synthesizeSpeechWithAI({
      userId: req.authUser!.id,
      text: parsed.data.text,
      language: parsed.data.language,
    });
    if (!audioBase64) {
      return res.status(503).json({ error: 'Voice TTS service is currently unavailable.' });
    }
    res.json({ audioBase64, mimeType: 'audio/wav' });
  } catch (error: unknown) {
    console.error('TTS error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Unable to generate spoken audio.',
    });
  }
});

// ---------------- AI FOOD SCANNER ----------------
router.get('/food-scanner', requireAuth, async (req: AuthRequest, res) => {
  try {
    const scans = await db
      .select()
      .from(foodScans)
      .where(eq(foodScans.userId, req.authUser!.id))
      .orderBy(desc(foodScans.createdAt))
      .limit(20);
    res.json({ scans });
  } catch (error) {
    console.error('List food scans error:', error);
    res.status(500).json({ error: 'Failed to load food scan history.' });
  }
});

router.post('/food-scanner/analyze', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    imageBase64: z.string().min(40).max(11_000_000),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    hintText: z.string().max(200).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please upload a valid JPEG, PNG, or WebP meal photo (under 8 MB).' });
  }

  const userId = req.authUser!.id;
  try {
    const analysis = await analyzeFoodPhotoWithAI({
      userId,
      imageBase64: parsed.data.imageBase64,
      mimeType: parsed.data.mimeType,
      hintText: parsed.data.hintText,
    });

    const dataUrl = `data:${parsed.data.mimeType};base64,${parsed.data.imageBase64}`;
    const storedImage = dataUrl.length <= 450_000 ? dataUrl : '';

    const [created] = await db
      .insert(foodScans)
      .values({
        userId,
        mealName: analysis.mealName,
        imageDataUrl: storedImage,
        detectedItems: analysis.items,
        totalCalories: analysis.totalCalories,
        totalProteinG: analysis.totalProteinG,
        totalCarbsG: analysis.totalCarbsG,
        totalFatG: analysis.totalFatG,
        totalFiberG: analysis.totalFiberG,
        uncertaintyNote: analysis.uncertaintyNote,
        overallConfidence: analysis.overallConfidence,
      })
      .returning();

    res.status(201).json({ scan: created });
  } catch (error: unknown) {
    console.error('Food scanner analyze error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Unable to analyze food photograph.',
    });
  }
});

router.patch('/food-scanner/:id', requireAuth, async (req: AuthRequest, res) => {
  const scanId = Number(req.params.id);
  const schema = z.object({
    mealName: z.string().trim().min(2).max(120),
    detectedItems: z
      .array(
        z.object({
          id: z.string().optional(),
          name: z.string().trim().min(1).max(100),
          state: z.enum(['raw', 'dry', 'cooked', 'liquid', 'spice']).optional(),
          quantity: z.number().min(1).max(3000),
          unit: z.enum(['g', 'ml']).default('g'),
        })
      )
      .min(1)
      .max(20),
  });
  const parsed = schema.safeParse(req.body);
  if (!Number.isFinite(scanId) || !parsed.success) {
    return res.status(400).json({ error: 'Provide a meal name and at least one valid ingredient item.' });
  }

  const userId = req.authUser!.id;
  try {
    const [existing] = await db
      .select()
      .from(foodScans)
      .where(and(eq(foodScans.id, scanId), eq(foodScans.userId, userId)));
    if (!existing) return res.status(404).json({ error: 'Food scan not found.' });

    const recalculated = calculateScannedFoodItems(parsed.data.detectedItems);
    const [updated] = await db
      .update(foodScans)
      .set({
        mealName: parsed.data.mealName,
        detectedItems: recalculated.items,
        totalCalories: recalculated.totalCalories,
        totalProteinG: recalculated.totalProteinG,
        totalCarbsG: recalculated.totalCarbsG,
        totalFatG: recalculated.totalFatG,
        totalFiberG: recalculated.totalFiberG,
      })
      .where(eq(foodScans.id, existing.id))
      .returning();

    res.json({ scan: updated });
  } catch (error) {
    console.error('Update food scan error:', error);
    res.status(500).json({ error: 'Failed to recalculate food scan corrections.' });
  }
});

router.post('/food-scanner/:id/log-to-meal', requireAuth, async (req: AuthRequest, res) => {
  const scanId = Number(req.params.id);
  const schema = z.object({
    slot: z.enum(['breakfast', 'mid_morning_snack', 'lunch', 'evening_snack', 'dinner']).default('lunch'),
  });
  const parsed = schema.safeParse(req.body ?? {});
  if (!Number.isFinite(scanId) || !parsed.success) {
    return res.status(400).json({ error: 'Invalid food scan ID or meal slot.' });
  }

  const userId = req.authUser!.id;
  const today = todayIso();
  try {
    const [scan] = await db
      .select()
      .from(foodScans)
      .where(and(eq(foodScans.id, scanId), eq(foodScans.userId, userId)));
    if (!scan) return res.status(404).json({ error: 'Food scan not found.' });

    const { plan } = await ensureTodayMealPlan(userId, today);
    const [createdItem] = await db
      .insert(mealItems)
      .values({
        mealPlanId: plan.id,
        userId,
        slot: parsed.data.slot,
        foodId: null,
        foodName: `${scan.mealName} (Photo Scan)`,
        servings: 1,
        ingredients: scan.detectedItems.map((it) => ({
          name: `${it.name} (${it.state})`,
          quantity: it.quantity,
          unit: it.unit,
          calories: it.calories,
          proteinG: it.proteinG,
          carbsG: it.carbsG,
          fatG: it.fatG,
          fiberG: it.fiberG,
        })),
        cookingInstructions: scan.uncertaintyNote,
        calories: Math.round(scan.totalCalories),
        proteinG: Number(scan.totalProteinG.toFixed(1)),
        carbsG: Number(scan.totalCarbsG.toFixed(1)),
        fatG: Number(scan.totalFatG.toFixed(1)),
        fiberG: Number(scan.totalFiberG.toFixed(1)),
        micronutrients: { ironMg: 2.0, calciumMg: 75, vitaminCMg: 6, potassiumMg: 280 },
        estimatedCostInr: 70,
        completed: true,
        completedAt: new Date(),
      })
      .returning();

    await syncDailyNutritionRecord(userId, today, plan.id);

    const [updatedScan] = await db
      .update(foodScans)
      .set({
        loggedSlot: parsed.data.slot,
        loggedToMealItemId: createdItem.id,
      })
      .where(eq(foodScans.id, scan.id))
      .returning();

    res.status(201).json({ scan: updatedScan, item: createdItem });
  } catch (error) {
    console.error('Log food scan error:', error);
    res.status(500).json({ error: 'Failed to log scanned meal to today’s nutrition plan.' });
  }
});

router.delete('/food-scanner/:id', requireAuth, async (req: AuthRequest, res) => {
  const scanId = Number(req.params.id);
  if (!Number.isFinite(scanId)) return res.status(400).json({ error: 'Invalid food scan ID.' });
  try {
    await db
      .delete(foodScans)
      .where(and(eq(foodScans.id, scanId), eq(foodScans.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete food scan error:', error);
    res.status(500).json({ error: 'Failed to delete food scan.' });
  }
});

// ---------------- FITNESS TRAINER: SET/REP/WEIGHT LOGS, PROGRESSION & POSTURE ----------------
router.get('/workouts/logs', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  try {
    const logs = await db
      .select()
      .from(exerciseSetLogs)
      .where(and(eq(exerciseSetLogs.userId, userId), gte(exerciseSetLogs.sessionDate, daysAgoIso(30))))
      .orderBy(desc(exerciseSetLogs.sessionDate), desc(exerciseSetLogs.createdAt));

    const plans = await ensureWeeklyWorkoutPlan(userId);
    const sessions7d = await db
      .select()
      .from(workoutSessions)
      .where(and(eq(workoutSessions.userId, userId), gte(workoutSessions.sessionDate, daysAgoIso(7))));
    const [latestSleep] = await db
      .select()
      .from(sleepRecords)
      .where(eq(sleepRecords.userId, userId))
      .orderBy(desc(sleepRecords.sleepDate))
      .limit(1);

    const logs7d = logs.filter((l) => l.sessionDate >= daysAgoIso(7));
    const recoveryStatus = computeRecoveryStatus({
      sessionDates7d: Array.from(
        new Set([
          ...sessions7d.map((s) => s.sessionDate),
          ...logs7d.map((l) => l.sessionDate),
        ])
      ),
      recentRpes: logs7d.map((l) => l.rpe),
      latestSleepHours: latestSleep?.hoursSlept ?? null,
    });

    const progressionBySlug: Record<string, ReturnType<typeof computeExerciseProgressionSuggestion>> = {};
    for (const day of plans) {
      for (const ex of day.exercisesList) {
        if (!progressionBySlug[ex.exerciseSlug]) {
          progressionBySlug[ex.exerciseSlug] = computeExerciseProgressionSuggestion({
            exerciseSlug: ex.exerciseSlug,
            exerciseName: ex.name,
            bodyPart: ex.bodyPart,
            targetReps: ex.reps,
            recentLogs: logs.filter((l) => l.exerciseSlug === ex.exerciseSlug),
          });
        }
      }
    }

    res.json({ logs, progressionBySlug, recoveryStatus });
  } catch (error) {
    console.error('Get workout logs error:', error);
    res.status(500).json({ error: 'Failed to load exercise progression logs.' });
  }
});

router.post('/workouts/logs', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    exerciseSlug: z.string().trim().min(1).max(80),
    exerciseName: z.string().trim().min(1).max(100),
    bodyPart: z.string().trim().min(1).max(40),
    targetReps: z.string().max(40).default('10-12'),
    setsData: z
      .array(
        z.object({
          setNumber: z.number().int().min(1).max(20),
          reps: z.number().int().min(1).max(200),
          weightKg: z.number().min(0).max(500),
        })
      )
      .min(1)
      .max(12),
    rpe: z.number().min(1).max(10).default(7.5),
    notes: z.string().max(300).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide at least one valid set with reps and weight (kg).' });
  }

  const userId = req.authUser!.id;
  const today = todayIso();
  try {
    const d = parsed.data;
    const totalVolumeKg = Number(
      d.setsData.reduce((s, st) => s + st.reps * st.weightKg, 0).toFixed(1)
    );
    const maxWeightKg = d.setsData.reduce((mx, st) => Math.max(mx, st.weightKg), 0);

    const [created] = await db
      .insert(exerciseSetLogs)
      .values({
        userId,
        sessionDate: today,
        exerciseSlug: d.exerciseSlug,
        exerciseName: d.exerciseName,
        bodyPart: d.bodyPart,
        setsData: d.setsData,
        totalVolumeKg,
        maxWeightKg,
        rpe: d.rpe,
        notes: d.notes,
      })
      .returning();

    const slugLogs = await db
      .select()
      .from(exerciseSetLogs)
      .where(and(eq(exerciseSetLogs.userId, userId), eq(exerciseSetLogs.exerciseSlug, d.exerciseSlug)))
      .orderBy(desc(exerciseSetLogs.sessionDate), desc(exerciseSetLogs.createdAt))
      .limit(10);

    const progression = computeExerciseProgressionSuggestion({
      exerciseSlug: d.exerciseSlug,
      exerciseName: d.exerciseName,
      bodyPart: d.bodyPart,
      targetReps: d.targetReps,
      recentLogs: slugLogs,
    });

    const sessions7d = await db
      .select()
      .from(workoutSessions)
      .where(and(eq(workoutSessions.userId, userId), gte(workoutSessions.sessionDate, daysAgoIso(7))));
    const logs7d = await db
      .select()
      .from(exerciseSetLogs)
      .where(and(eq(exerciseSetLogs.userId, userId), gte(exerciseSetLogs.sessionDate, daysAgoIso(7))));
    const [latestSleep] = await db
      .select()
      .from(sleepRecords)
      .where(eq(sleepRecords.userId, userId))
      .orderBy(desc(sleepRecords.sleepDate))
      .limit(1);

    const recoveryStatus = computeRecoveryStatus({
      sessionDates7d: Array.from(
        new Set([...sessions7d.map((s) => s.sessionDate), ...logs7d.map((l) => l.sessionDate)])
      ),
      recentRpes: logs7d.map((l) => l.rpe),
      latestSleepHours: latestSleep?.hoursSlept ?? null,
    });

    res.status(201).json({ log: created, progression, recoveryStatus });
  } catch (error) {
    console.error('Create workout log error:', error);
    res.status(500).json({ error: 'Failed to save exercise sets.' });
  }
});

router.delete('/workouts/logs/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid workout log ID.' });
  try {
    await db
      .delete(exerciseSetLogs)
      .where(and(eq(exerciseSetLogs.id, id), eq(exerciseSetLogs.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete workout log error:', error);
    res.status(500).json({ error: 'Failed to delete workout log.' });
  }
});

router.post('/exercises/posture-check', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    exerciseName: z.string().trim().min(2).max(100),
    imageBase64: z.string().min(40).max(11_000_000),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide an exercise name and a valid JPEG/PNG/WebP snapshot.' });
  }

  try {
    const analysis = await analyzeExercisePostureWithAI({
      userId: req.authUser!.id,
      exerciseName: parsed.data.exerciseName,
      imageBase64: parsed.data.imageBase64,
      mimeType: parsed.data.mimeType,
    });
    res.json({ analysis });
  } catch (error: unknown) {
    console.error('Posture check error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Unable to analyze exercise posture snapshot.',
    });
  }
});

// ---------------- BODY MEASUREMENTS TRACKER ----------------
router.get('/measurements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await db
      .select()
      .from(bodyMeasurements)
      .where(eq(bodyMeasurements.userId, req.authUser!.id))
      .orderBy(desc(bodyMeasurements.measureDate), desc(bodyMeasurements.createdAt));
    res.json({ measurements: list });
  } catch (error) {
    console.error('List measurements error:', error);
    res.status(500).json({ error: 'Failed to load body measurements.' });
  }
});

router.post('/measurements', requireAuth, async (req: AuthRequest, res) => {
  const optCm = z.number().min(15).max(250).nullable().optional();
  const schema = z.object({
    measureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayIso()),
    waistCm: optCm,
    chestCm: optCm,
    hipsCm: optCm,
    armCm: optCm,
    thighCm: optCm,
    neckCm: optCm,
    bodyFatPct: z.number().min(3).max(65).nullable().optional(),
    notes: z.string().max(300).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter valid body measurement numbers in cm or %.' });
  }

  const d = parsed.data;
  const hasAnyMetric =
    d.waistCm != null ||
    d.chestCm != null ||
    d.hipsCm != null ||
    d.armCm != null ||
    d.thighCm != null ||
    d.neckCm != null ||
    d.bodyFatPct != null;
  if (!hasAnyMetric) {
    return res.status(400).json({ error: 'Enter at least one body measurement (e.g., waist or body fat %).' });
  }

  try {
    const [created] = await db
      .insert(bodyMeasurements)
      .values({
        userId: req.authUser!.id,
        measureDate: d.measureDate,
        waistCm: d.waistCm ?? null,
        chestCm: d.chestCm ?? null,
        hipsCm: d.hipsCm ?? null,
        armCm: d.armCm ?? null,
        thighCm: d.thighCm ?? null,
        neckCm: d.neckCm ?? null,
        bodyFatPct: d.bodyFatPct ?? null,
        notes: d.notes,
      })
      .returning();
    res.status(201).json({ measurement: created });
  } catch (error) {
    console.error('Save measurement error:', error);
    res.status(500).json({ error: 'Failed to save body measurement.' });
  }
});

router.delete('/measurements/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid measurement ID.' });
  try {
    await db
      .delete(bodyMeasurements)
      .where(and(eq(bodyMeasurements.id, id), eq(bodyMeasurements.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete measurement error:', error);
    res.status(500).json({ error: 'Failed to delete body measurement.' });
  }
});

// ---------------- PERSONAL AI MEMORY, PREFERENCES & PREFERRED RECIPES ----------------
router.get('/memory', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  try {
    await ensureProteinDataSeeded();
    const memories = await db
      .select()
      .from(userAiMemories)
      .where(eq(userAiMemories.userId, userId))
      .orderBy(desc(userAiMemories.updatedAt));

    const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, userId));
    const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, userId));

    const favIds = prefs?.preferredRecipeIds ?? [];
    const preferredRecipes =
      favIds.length > 0
        ? await db.select().from(proteinRecipes).where(inArray(proteinRecipes.id, favIds))
        : [];

    const recentWorkoutLogs = await db
      .select()
      .from(exerciseSetLogs)
      .where(eq(exerciseSetLogs.userId, userId))
      .orderBy(desc(exerciseSetLogs.sessionDate), desc(exerciseSetLogs.createdAt))
      .limit(10);

    const recentNutrition = await db
      .select()
      .from(nutritionalRecords)
      .where(eq(nutritionalRecords.userId, userId))
      .orderBy(desc(nutritionalRecords.recordDate))
      .limit(7);

    res.json({
      memories,
      preferredRecipeIds: favIds,
      preferredRecipes,
      preferences: {
        preferredLanguage: prefs?.preferredLanguage ?? 'en-IN',
        themePreference: prefs?.themePreference ?? 'system',
        personalizationEnabled: prefs?.personalizationEnabled ?? true,
        timezone: prefs?.timezone ?? 'Asia/Kolkata',
        quietHoursStart: prefs?.quietHoursStart ?? '22:30',
        quietHoursEnd: prefs?.quietHoursEnd ?? '06:30',
        voiceEnabled: prefs?.voiceEnabled ?? true,
        aiMemoryNotes: prefs?.aiMemoryNotes ?? [],
      },
      recentWorkoutLogs,
      recentNutrition,
      goalSummary: {
        fitnessGoal: profile?.fitnessGoal ?? 'general_fitness',
        dietaryPreference: profile?.dietaryPreference ?? 'vegetarian',
        dailyCalories: goals?.dailyCalories ?? 2000,
        proteinG: goals?.proteinG ?? 90,
      },
    });
  } catch (error) {
    console.error('Get AI memory error:', error);
    res.status(500).json({ error: 'Failed to load Personal AI Memory.' });
  }
});

router.post('/memory', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    category: z.enum([
      'food_preference',
      'recipe_preference',
      'fitness_goal',
      'workout_history',
      'nutrition_note',
      'wellness',
    ]),
    content: z.string().trim().min(2).max(240),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide a valid memory category and text (2–240 chars).' });
  }

  const userId = req.authUser!.id;
  try {
    const [created] = await db
      .insert(userAiMemories)
      .values({
        userId,
        category: parsed.data.category,
        content: parsed.data.content,
        source: 'user',
      })
      .returning();

    const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    if (prefs) {
      const updatedNotes = Array.from(new Set([...(prefs.aiMemoryNotes || []), parsed.data.content])).slice(-15);
      await db
        .update(userPreferences)
        .set({ aiMemoryNotes: updatedNotes })
        .where(eq(userPreferences.userId, userId));
    }

    res.status(201).json({ memory: created });
  } catch (error) {
    console.error('Create AI memory error:', error);
    res.status(500).json({ error: 'Failed to save AI memory.' });
  }
});

router.patch('/memory/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    category: z
      .enum([
        'food_preference',
        'recipe_preference',
        'fitness_goal',
        'workout_history',
        'nutrition_note',
        'wellness',
      ])
      .optional(),
    content: z.string().trim().min(2).max(240).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!Number.isFinite(id) || !parsed.success) {
    return res.status(400).json({ error: 'Invalid memory update payload.' });
  }

  try {
    const [updated] = await db
      .update(userAiMemories)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(userAiMemories.id, id), eq(userAiMemories.userId, req.authUser!.id)))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Memory item not found.' });
    res.json({ memory: updated });
  } catch (error) {
    console.error('Update AI memory error:', error);
    res.status(500).json({ error: 'Failed to update AI memory.' });
  }
});

router.delete('/memory/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const userId = req.authUser!.id;
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid memory ID.' });
  try {
    const [existing] = await db
      .select()
      .from(userAiMemories)
      .where(and(eq(userAiMemories.id, id), eq(userAiMemories.userId, userId)));
    if (!existing) return res.status(404).json({ error: 'Memory item not found.' });

    await db.delete(userAiMemories).where(eq(userAiMemories.id, existing.id));

    const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    if (prefs) {
      const nextNotes = (prefs.aiMemoryNotes || []).filter((n) => n !== existing.content);
      await db
        .update(userPreferences)
        .set({ aiMemoryNotes: nextNotes })
        .where(eq(userPreferences.userId, userId));
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete AI memory error:', error);
    res.status(500).json({ error: 'Failed to delete AI memory.' });
  }
});

router.patch('/preferences/language', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    preferredLanguage: z.enum(SUPPORTED_LANGUAGE_CODES),
    voiceEnabled: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid language preference.' });

  const userId = req.authUser!.id;
  try {
    const [updated] = await db
      .update(userPreferences)
      .set({
        preferredLanguage: parsed.data.preferredLanguage,
        ...(parsed.data.voiceEnabled !== undefined ? { voiceEnabled: parsed.data.voiceEnabled } : {}),
      })
      .where(eq(userPreferences.userId, userId))
      .returning();
    res.json({ preferences: updated });
  } catch (error) {
    console.error('Update language preference error:', error);
    res.status(500).json({ error: 'Failed to save language preference.' });
  }
});

router.patch('/preferences/settings', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    preferredLanguage: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
    themePreference: z.enum(['system', 'light', 'dark']).optional(),
    personalizationEnabled: z.boolean().optional(),
    timezone: z.string().trim().min(2).max(80).optional(),
    quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    voiceEnabled: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid preference settings.' });

  const userId = req.authUser!.id;
  try {
    const [updated] = await db
      .update(userPreferences)
      .set(parsed.data)
      .where(eq(userPreferences.userId, userId))
      .returning();
    res.json({ preferences: updated });
  } catch (error) {
    console.error('Update settings preference error:', error);
    res.status(500).json({ error: 'Failed to save user settings.' });
  }
});

router.post('/translate', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    items: z.array(z.string().min(1).max(2000)).min(1).max(24),
    targetLanguage: z.enum(SUPPORTED_LANGUAGE_CODES),
    domain: z.enum(['recipe', 'meal', 'exercise', 'notification', 'general']).default('general'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide 1–24 text items and a valid target language.' });
  }

  try {
    const translations = await translateHealthContentWithAI({
      userId: req.authUser!.id,
      items: parsed.data.items,
      targetLanguage: parsed.data.targetLanguage,
      domain: parsed.data.domain,
    });
    res.json({ translations, targetLanguage: parsed.data.targetLanguage });
  } catch (error: unknown) {
    console.error('Translate content error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Unable to translate content right now.',
    });
  }
});

router.post('/protein/recipes/:id/favorite', requireAuth, async (req: AuthRequest, res) => {
  const recipeId = Number(req.params.id);
  const userId = req.authUser!.id;
  if (!Number.isFinite(recipeId)) return res.status(400).json({ error: 'Invalid recipe ID.' });

  try {
    await ensureProteinDataSeeded();
    const [recipe] = await db
      .select()
      .from(proteinRecipes)
      .where(
        and(
          eq(proteinRecipes.id, recipeId),
          or(isNull(proteinRecipes.userId), eq(proteinRecipes.userId, userId))
        )
      );
    if (!recipe) return res.status(404).json({ error: 'Protein recipe not found.' });

    const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    const currentIds = prefs?.preferredRecipeIds ?? [];
    const alreadyPreferred = currentIds.includes(recipeId);
    const nextIds = alreadyPreferred
      ? currentIds.filter((id) => id !== recipeId)
      : [...currentIds, recipeId];

    if (prefs) {
      await db
        .update(userPreferences)
        .set({ preferredRecipeIds: nextIds })
        .where(eq(userPreferences.userId, userId));
    }

    const memText = `Preferred protein recipe: ${recipe.name} (${recipe.proteinPerServing}g protein)`;
    if (!alreadyPreferred) {
      const existingMems = await db
        .select()
        .from(userAiMemories)
        .where(eq(userAiMemories.userId, userId));
      if (!existingMems.some((m) => m.content === memText)) {
        await db.insert(userAiMemories).values({
          userId,
          category: 'recipe_preference',
          content: memText,
          source: 'ai_learned',
        });
      }
    } else {
      await db
        .delete(userAiMemories)
        .where(and(eq(userAiMemories.userId, userId), eq(userAiMemories.content, memText)));
    }

    res.json({ preferredRecipeIds: nextIds, isPreferred: !alreadyPreferred });
  } catch (error) {
    console.error('Toggle favorite protein recipe error:', error);
    res.status(500).json({ error: 'Failed to update preferred recipe.' });
  }
});

// ---------------- LAB REPORT & HEALTH INFORMATION INTERPRETER ----------------
router.get('/health-info/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reports = await db
      .select()
      .from(labReports)
      .where(eq(labReports.userId, req.authUser!.id))
      .orderBy(desc(labReports.createdAt))
      .limit(20);
    res.json({ reports });
  } catch (error) {
    console.error('List lab reports error:', error);
    res.status(500).json({ error: 'Failed to load saved lab report summaries.' });
  }
});

router.post('/health-info/analyze-report', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    title: z.string().trim().max(120).optional(),
    reportText: z.string().max(25_000).optional(),
    fileBase64: z.string().max(11_000_000).optional(),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']).optional(),
    language: z.enum(SUPPORTED_LANGUAGE_CODES).default('en-IN'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide lab report text or a valid image/PDF file (under 8 MB).' });
  }

  const d = parsed.data;
  if (!d.reportText?.trim() && (!d.fileBase64 || !d.mimeType)) {
    return res.status(400).json({ error: 'Paste lab report values or upload a JPEG, PNG, WebP, or PDF report.' });
  }

  try {
    const interpreted = await analyzeLabReportWithAI({
      userId: req.authUser!.id,
      title: d.title,
      reportText: d.reportText,
      fileBase64: d.fileBase64,
      mimeType: d.mimeType,
      language: d.language,
    });

    const [created] = await db
      .insert(labReports)
      .values({
        userId: req.authUser!.id,
        title: interpreted.title,
        reportDate: todayIso(),
        language: d.language,
        plainSummary: interpreted.plainSummary,
        markers: interpreted.markers,
        warningSigns: interpreted.warningSigns,
        doctorQuestions: interpreted.doctorQuestions,
        safetyDisclaimer: interpreted.safetyDisclaimer,
      })
      .returning();

    res.status(201).json({ report: created });
  } catch (error: unknown) {
    console.error('Analyze lab report error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Unable to analyze laboratory report.',
    });
  }
});

router.delete('/health-info/reports/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid report ID.' });
  try {
    await db
      .delete(labReports)
      .where(and(eq(labReports.id, id), eq(labReports.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete lab report error:', error);
    res.status(500).json({ error: 'Failed to delete lab report summary.' });
  }
});

export default router;
