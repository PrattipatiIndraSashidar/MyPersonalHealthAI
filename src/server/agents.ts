import { GoogleGenAI, Type } from '@google/genai';
import { desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  allergies,
  bodyMeasurements,
  consentAuditRecords,
  exerciseSetLogs,
  healthConversations,
  healthProfiles,
  type LabMarkerDetail,
  mealItems,
  mealPlans,
  proteinRecipes,
  sleepRecords,
  userAiMemories,
  userGoals,
  userPreferences,
  walkingActivity,
  waterIntake,
  workoutPlans,
} from '../db/schema.ts';
import { z } from 'zod';
import {
  getLanguageMeta,
  type LanguageCode,
  normalizeLanguageCode,
  REVIEWED_EMERGENCY_GUIDANCE,
} from '../shared/languages.ts';
import { calculateScannedFoodItems } from './proteinData.ts';

export type SpecialistAgentName =
  | 'Main Coordinator Agent'
  | 'Nutrition Agent'
  | 'Protein Food & Recipe Agent'
  | 'Food Image Recognition Agent'
  | 'Calorie & Macro Calculation Agent'
  | 'Workout Planning Agent'
  | 'Exercise Vision & Form Analysis Agent'
  | 'Hydration Agent'
  | 'Walking & Activity Agent'
  | 'Sleep & Wellness Agent'
  | 'General Health Information Agent'
  | 'Medical Report Explanation Agent'
  | 'Progress Analysis Agent'
  | 'Personal Memory Agent'
  | 'Multilingual Communication Agent'
  | 'Reminder & Notification Agent';

export interface CoordinatedAgentResponse {
  coordinatorSummary: string;
  routedAgents: SpecialistAgentName[];
  safetyFlags: string[];
  medicalEscalation: boolean;
  suggestedFollowUps: string[];
  memoryNoteToSave: string | null;
  languageUsed?: LanguageCode;
  actionHint:
    | 'none'
    | 'open_nutrition'
    | 'open_protein'
    | 'open_macros'
    | 'open_workout'
    | 'open_hydration'
    | 'open_walking'
    | 'open_reports';
}

const VALID_ACTIONS = new Set([
  'none',
  'open_nutrition',
  'open_protein',
  'open_macros',
  'open_workout',
  'open_hydration',
  'open_walking',
  'open_reports',
]);

const coordinatorOutputSchema = z.object({
  coordinatorSummary: z.string().min(1),
  routedAgents: z.array(z.string()).default(['Main Coordinator Agent']),
  safetyFlags: z.array(z.string()).default([]),
  medicalEscalation: z.boolean().default(false),
  suggestedFollowUps: z.array(z.string()).default([]),
  memoryNoteToSave: z.string().nullable().optional(),
  actionHint: z.string().default('none'),
});

const EMERGENCY_KEYWORDS = [
  'chest pain',
  'chest tightness',
  'shortness of breath',
  'difficulty breathing',
  "can't breathe",
  'cannot breathe',
  'fainting',
  'passed out',
  'unconscious',
  'slurred speech',
  'face drooping',
  'one-sided weakness',
  'severe allergic',
  'anaphylaxis',
  'suicidal',
  'self-harm',
  'kill myself',
  'coughing blood',
  'severe bleeding',
];

export function detectEmergencySymptoms(message: string): string | null {
  const lower = message.toLowerCase();
  const matched = EMERGENCY_KEYWORDS.find((kw) => lower.includes(kw));
  return matched ?? null;
}

export function enforceMedicalAndSafetyPolicy(params: {
  summary: string;
  safetyFlags: string[];
  medicalEscalation: boolean;
  fluidRestrictionMl: number | null;
  allergiesCount: number;
  language: LanguageCode;
}): { safetyFlags: string[]; medicalEscalation: boolean } {
  const flags = new Set(params.safetyFlags);
  if (params.fluidRestrictionMl) {
    flags.add('FLUID_RESTRICTION_CHECKED');
  }
  if (params.allergiesCount > 0) {
    flags.add('ALLERGY_FILTER_ACTIVE');
  }
  if (params.language !== 'en-IN') {
    flags.add(`MULTILINGUAL_${params.language}`);
  }
  const lowerSummary = params.summary.toLowerCase();
  const claimsCure =
    lowerSummary.includes('cures diabetes') ||
    lowerSummary.includes('cures heart disease') ||
    lowerSummary.includes('replaces your doctor');
  if (claimsCure) {
    flags.add('SAFETY_MEDICAL_DISCLAIMER');
  }
  return {
    safetyFlags: Array.from(flags),
    medicalEscalation: params.medicalEscalation,
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length === 0) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTtsGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length === 0) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function assertAiConsent(userId: number): Promise<boolean> {
  const [latestConsent] = await db
    .select()
    .from(consentAuditRecords)
    .where(eq(consentAuditRecords.userId, userId))
    .orderBy(desc(consentAuditRecords.createdAt))
    .limit(1);
  return latestConsent ? latestConsent.aiProcessingConsent : true;
}

export async function runMultiAgentCoordinator(params: {
  userId: number;
  userName: string;
  userMessage: string;
  language?: LanguageCode | string;
}): Promise<CoordinatedAgentResponse> {
  const today = new Date().toISOString().slice(0, 10);
  const responseLanguage = normalizeLanguageCode(params.language);
  const langMeta = getLanguageMeta(responseLanguage);

  // 1. Emergency triage overrides everything before calling any LLM agent (uses reviewed static translations)
  const emergencyMatch = detectEmergencySymptoms(params.userMessage);
  if (emergencyMatch) {
    const emergencyCopy = REVIEWED_EMERGENCY_GUIDANCE[responseLanguage] ?? REVIEWED_EMERGENCY_GUIDANCE['en-IN'];
    return {
      coordinatorSummary: `${emergencyCopy.headline} (${emergencyMatch})\n\n${emergencyCopy.body}`,
      routedAgents: [
        'Main Coordinator Agent',
        'General Health Information Agent',
        'Multilingual Communication Agent',
      ],
      safetyFlags: ['EMERGENCY_TRIAGE_TRIGGERED', 'REVIEWED_STATIC_SAFETY_NOTICE'],
      medicalEscalation: true,
      suggestedFollowUps: emergencyCopy.followUps,
      memoryNoteToSave: null,
      languageUsed: responseLanguage,
      actionHint: 'none',
    };
  }

  // 2. Check user privacy & AI consent in PostgreSQL
  const [latestConsent] = await db
    .select()
    .from(consentAuditRecords)
    .where(eq(consentAuditRecords.userId, params.userId))
    .orderBy(desc(consentAuditRecords.createdAt))
    .limit(1);

  const aiConsentGranted = latestConsent ? latestConsent.aiProcessingConsent : true;
  if (!aiConsentGranted) {
    return {
      coordinatorSummary:
        'External AI processing is currently paused in your Privacy & Security settings. You can still use all deterministic meal planning, verified nutrition lookups, macro targets, hydration logging, workout schedules, and progress reports locally, or re-enable AI Assistant consent in Privacy & Security whenever you wish.',
      routedAgents: ['Main Coordinator Agent'],
      safetyFlags: ['AI_CONSENT_PAUSED'],
      medicalEscalation: false,
      suggestedFollowUps: ['Open Privacy & Security Settings'],
      memoryNoteToSave: null,
      actionHint: 'none',
    };
  }

  // 3. Retrieve permitted user context from PostgreSQL (strictly isolated to userId)
  const [profile] = await db
    .select()
    .from(healthProfiles)
    .where(eq(healthProfiles.userId, params.userId));
  const [goals] = await db
    .select()
    .from(userGoals)
    .where(eq(userGoals.userId, params.userId));
  const userAllergyRows = await db
    .select()
    .from(allergies)
    .where(eq(allergies.userId, params.userId));
  const [prefs] = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, params.userId));

  const [todayPlan] = await db
    .select()
    .from(mealPlans)
    .where(eq(mealPlans.userId, params.userId))
    .orderBy(desc(mealPlans.createdAt))
    .limit(1);

  const todayMeals = todayPlan
    ? await db.select().from(mealItems).where(eq(mealItems.mealPlanId, todayPlan.id))
    : [];

  const waterLogs = await db
    .select()
    .from(waterIntake)
    .where(eq(waterIntake.userId, params.userId))
    .orderBy(desc(waterIntake.loggedAt))
    .limit(12);

  const todayWaterMl = waterLogs
    .filter((w) => w.logDate === today)
    .reduce((sum, w) => sum + w.amountMl, 0);

  const recentWalks = await db
    .select()
    .from(walkingActivity)
    .where(eq(walkingActivity.userId, params.userId))
    .orderBy(desc(walkingActivity.activityDate))
    .limit(7);

  const recentSleep = await db
    .select()
    .from(sleepRecords)
    .where(eq(sleepRecords.userId, params.userId))
    .orderBy(desc(sleepRecords.sleepDate))
    .limit(7);

  const weeklyWorkouts = await db
    .select()
    .from(workoutPlans)
    .where(eq(workoutPlans.userId, params.userId));

  const recentHistory = await db
    .select()
    .from(healthConversations)
    .where(eq(healthConversations.userId, params.userId))
    .orderBy(desc(healthConversations.createdAt))
    .limit(6);

  const structuredMemories = await db
    .select()
    .from(userAiMemories)
    .where(eq(userAiMemories.userId, params.userId))
    .orderBy(desc(userAiMemories.updatedAt))
    .limit(20);

  const recentSetLogs = await db
    .select()
    .from(exerciseSetLogs)
    .where(eq(exerciseSetLogs.userId, params.userId))
    .orderBy(desc(exerciseSetLogs.createdAt))
    .limit(6);

  const [latestMeasurement] = await db
    .select()
    .from(bodyMeasurements)
    .where(eq(bodyMeasurements.userId, params.userId))
    .orderBy(desc(bodyMeasurements.measureDate))
    .limit(1);

  const preferredRecipeRows =
    prefs?.preferredRecipeIds && prefs.preferredRecipeIds.length > 0
      ? await db
          .select({ name: proteinRecipes.name })
          .from(proteinRecipes)
          .where(inArray(proteinRecipes.id, prefs.preferredRecipeIds))
      : [];

  const consumedStats = todayMeals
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

  const personalizationEnabled = prefs?.personalizationEnabled !== false;
  const measurementDaysOld = latestMeasurement
    ? Math.max(
        0,
        Math.round(
          (new Date(today).getTime() - new Date(latestMeasurement.measureDate).getTime()) /
            (1000 * 60 * 60 * 24)
        )
      )
    : null;

  const sanitizedContext = {
    firstName: params.userName.split(' ')[0],
    preferredLanguage: `${langMeta.name} (${langMeta.nativeName}, ${langMeta.code})`,
    personalizationEnabled,
    goal: profile?.fitnessGoal ?? 'general_fitness',
    dietaryPreference: profile?.dietaryPreference ?? 'vegetarian',
    allergies: userAllergyRows.map((a) => `${a.substance} (${a.kind})`),
    medicalConditions: profile?.medicalConditions ?? [],
    fluidRestrictionMl: profile?.fluidRestrictionMl ?? null,
    mobilityLimitations: profile?.mobilityLimitations ?? '',
    exerciseExperience: profile?.exerciseExperience ?? 'beginner',
    gymAvailable: profile?.gymAvailable ?? false,
    country: profile?.country ?? 'India',
    targets: goals
      ? {
          calories: goals.dailyCalories,
          proteinG: goals.proteinG,
          carbsG: goals.carbsG,
          fatG: goals.fatG,
          fiberG: goals.fiberG,
          waterTargetMl: goals.waterTargetMl,
          stepTarget: goals.stepTarget,
        }
      : null,
    todayProgress: {
      date: today,
      consumedCalories: Math.round(consumedStats.calories),
      consumedProteinG: Number(consumedStats.proteinG.toFixed(1)),
      consumedCarbsG: Number(consumedStats.carbsG.toFixed(1)),
      consumedFatG: Number(consumedStats.fatG.toFixed(1)),
      waterMl: todayWaterMl,
      plannedMeals: todayMeals.map((m) => ({
        slot: m.slot,
        foodName: m.foodName,
        calories: m.calories,
        proteinG: m.proteinG,
        completed: m.completed,
      })),
      recentSteps: recentWalks.slice(0, 3).map((w) => ({ date: w.activityDate, steps: w.steps })),
      recentSleepHours: recentSleep.slice(0, 3).map((s) => ({ date: s.sleepDate, hours: s.hoursSlept })),
      workoutDaysCount: weeklyWorkouts.length,
      recentLoggedExercises: recentSetLogs.map((l) => ({
        date: l.sessionDate,
        exercise: l.exerciseName,
        maxWeightKg: l.maxWeightKg,
        totalVolumeKg: l.totalVolumeKg,
      })),
      latestBodyMeasurements: latestMeasurement
        ? {
            recordedOnDate: latestMeasurement.measureDate,
            daysOld: measurementDaysOld,
            waistCm: latestMeasurement.waistCm,
            bodyFatPct: latestMeasurement.bodyFatPct,
          }
        : null,
    },
    longTermMemories: personalizationEnabled
      ? [
          ...(prefs?.aiMemoryNotes ?? []),
          ...structuredMemories.map((m) => `[${m.category}] ${m.content}`),
        ]
      : [],
    preferredRecipes: personalizationEnabled ? preferredRecipeRows.map((r) => r.name) : [],
    recentConversation: recentHistory
      .reverse()
      .map((h) => `${h.role}: ${h.content.slice(0, 220)}`),
  };

  // 4. Call Gemini Multi-Agent Coordinator (server-side)
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured in environment secrets. Please configure GEMINI_API_KEY in Settings > Secrets to enable the live Gemini multi-agent assistant.'
    );
  }

  const languageRule =
    responseLanguage === 'en-IN'
      ? `\n- LANGUAGE REQUIREMENT: Write "coordinatorSummary" and "suggestedFollowUps" in clear, natural Indian/International English.`
      : `\n- LANGUAGE REQUIREMENT: Write "coordinatorSummary" and "suggestedFollowUps" fluently and naturally in ${langMeta.name} (${langMeta.nativeName}, ${langMeta.scriptName} script).${langMeta.rtl ? ' Use natural right-to-left Urdu phrasing.' : ''} Keep numeric measurement units (g, kcal, ml, kg, hrs) clear and easy to scan.`;

  const systemInstruction = `You are the HealthMate AI Main Coordinator Agent executing a structured multi-stage pipeline across 16 specialist agents:
1. Main Coordinator Agent (intent routing, conflict resolution, unified response synthesis)
2. Nutrition Agent (Indian & international meals, verified IFCT/USDA portions, allergies & diet rules)
3. Protein Food & Recipe Agent (affordable Indian & global high-protein foods, raw/dry/cooked protein density, paneer/tofu/soya swaps, recipes & grocery lists)
4. Food Image Recognition Agent (meal photo ingredient & portion uncertainty transparency)
5. Calorie & Macro Calculation Agent (calories, protein, carbs, fats, fiber progress using stored targets & logged meals)
6. Workout Planning Agent (exercises by body part, sets, reps, warm-up, cool-down, progressive overload, mobility limits)
7. Exercise Vision & Form Analysis Agent (joint alignment cues, posture safety tips)
8. Hydration Agent (water timing & intake, STRICTLY respecting kidney/heart medical fluid restrictions)
9. Walking & Activity Agent (personalized step targets, sedentary breaks, stretching)
10. Sleep & Wellness Agent (sleep hygiene, schedule alignment, stress recovery)
11. General Health Information Agent (plain-language WHO/NIH/ICMR public-health education, uncertainty transparency, doctor visit questions, NEVER diagnoses or prescribes)
12. Medical Report Explanation Agent (plain-language lab reference range education, never diagnoses or changes meds)
13. Progress Analysis Agent (objective multi-day trend synthesis across logs & dated body measurements without claiming medical causation)
14. Personal Memory Agent (respects longTermMemories and preferredRecipes ONLY when personalizationEnabled is true)
15. Multilingual Communication Agent (natural, respectful culturally adapted Indian & global language clarity across 12 languages)
16. Reminder & Notification Agent (actionable habit timing respecting quiet hours)

CRITICAL POLICY & DATA FRESHNESS RULES:
- Never let any specialist agent override medical safety rules (allergies, fluid restrictions, mobility limitations, no extreme calorie deficits).
- Never claim a food cures any disease or guarantees muscle growth, and never claim correlation proves medical causation.
- MEASUREMENT FRESHNESS GUARD: Always cite the exact recordedOnDate when referencing latestBodyMeasurements; NEVER describe measurements older than 7 days as "current today".
- Always report real numbers from USER_CONTEXT; if a logged intake is 0, report 0 honestly.
- If personalizationEnabled is false, set memoryNoteToSave to null and do not save personal preference notes.${languageRule}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `USER_CONTEXT (anonymized permitted profile & logs):\n${JSON.stringify(sanitizedContext)}\n\nUSER_REQUEST:\n${params.userMessage}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          coordinatorSummary: {
            type: Type.STRING,
            description: 'Clear, helpful, well-structured response synthesized from the relevant specialist agents.',
          },
          routedAgents: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Names of the specialist agents consulted plus Main Coordinator Agent.',
          },
          safetyFlags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Any safety or medical checks applied.',
          },
          medicalEscalation: {
            type: Type.BOOLEAN,
            description: 'True if the user should consult a healthcare professional about a symptom.',
          },
          suggestedFollowUps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 concise follow-up questions the user might ask next.',
          },
          memoryNoteToSave: {
            type: Type.STRING,
            nullable: true,
            description: 'Optional brief non-sensitive preference note to remember long-term (or null).',
          },
          actionHint: {
            type: Type.STRING,
            description: 'One of: none, open_nutrition, open_protein, open_macros, open_workout, open_hydration, open_walking, open_reports',
          },
        },
        required: [
          'coordinatorSummary',
          'routedAgents',
          'safetyFlags',
          'medicalEscalation',
          'suggestedFollowUps',
          'actionHint',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Empty response received from Gemini coordinator.');
  }

  const rawJson = JSON.parse(rawText);
  const zodParsed = coordinatorOutputSchema.safeParse(rawJson);
  const parsed = zodParsed.success
    ? zodParsed.data
    : {
        coordinatorSummary: String(rawJson?.coordinatorSummary || 'I checked your health profile and updated guidance is ready.'),
        routedAgents: Array.isArray(rawJson?.routedAgents) ? rawJson.routedAgents : ['Main Coordinator Agent'],
        safetyFlags: Array.isArray(rawJson?.safetyFlags) ? rawJson.safetyFlags : [],
        medicalEscalation: Boolean(rawJson?.medicalEscalation),
        suggestedFollowUps: Array.isArray(rawJson?.suggestedFollowUps) ? rawJson.suggestedFollowUps : [],
        memoryNoteToSave: typeof rawJson?.memoryNoteToSave === 'string' ? rawJson.memoryNoteToSave : null,
        actionHint: String(rawJson?.actionHint || 'none'),
      };

  const memoryNote =
    personalizationEnabled &&
    typeof parsed.memoryNoteToSave === 'string' &&
    parsed.memoryNoteToSave.trim().length > 0
      ? parsed.memoryNoteToSave.trim().slice(0, 140)
      : null;

  if (memoryNote && personalizationEnabled) {
    if (prefs) {
      const updatedNotes = Array.from(new Set([...(prefs.aiMemoryNotes || []), memoryNote])).slice(-12);
      await db
        .update(userPreferences)
        .set({ aiMemoryNotes: updatedNotes })
        .where(eq(userPreferences.userId, params.userId));
    }
    const existingMem = await db
      .select({ content: userAiMemories.content })
      .from(userAiMemories)
      .where(eq(userAiMemories.userId, params.userId));
    const alreadyExists = existingMem.some(
      (m) => m.content.toLowerCase() === memoryNote.toLowerCase()
    );
    if (!alreadyExists) {
      await db.insert(userAiMemories).values({
        userId: params.userId,
        category: 'food_preference',
        content: memoryNote,
        source: 'ai_learned',
      });
    }
  }

  const policy = enforceMedicalAndSafetyPolicy({
    summary: parsed.coordinatorSummary,
    safetyFlags: parsed.safetyFlags,
    medicalEscalation: parsed.medicalEscalation,
    fluidRestrictionMl: profile?.fluidRestrictionMl ?? null,
    allergiesCount: userAllergyRows.length,
    language: responseLanguage,
  });

  const routed = new Set<SpecialistAgentName>(
    (parsed.routedAgents.length ? parsed.routedAgents : ['Main Coordinator Agent']) as SpecialistAgentName[]
  );
  if (responseLanguage !== 'en-IN') {
    routed.add('Multilingual Communication Agent');
  }

  return {
    coordinatorSummary: parsed.coordinatorSummary,
    routedAgents: Array.from(routed),
    safetyFlags: policy.safetyFlags,
    medicalEscalation: policy.medicalEscalation,
    suggestedFollowUps: parsed.suggestedFollowUps.slice(0, 3),
    memoryNoteToSave: memoryNote,
    languageUsed: responseLanguage,
    actionHint: VALID_ACTIONS.has(parsed.actionHint)
      ? (parsed.actionHint as CoordinatedAgentResponse['actionHint'])
      : 'none',
  };
}

export interface GeneratedProteinRecipeDraft {
  name: string;
  cuisine: 'Indian' | 'International';
  mealSlot: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  dietType: 'vegan' | 'vegetarian' | 'eggetarian' | 'non_vegetarian';
  goalTags: string[];
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  cookingTemp: string;
  rawIngredients: Array<{
    name: string;
    quantity: number;
    unit: 'g' | 'ml';
    stateOverride: 'raw' | 'dry' | 'cooked' | 'liquid' | 'spice';
  }>;
  steps: string[];
  ingredientBenefits: string;
  ingredientLimitations: string;
  storageInstructions: string;
  safetyPrecautions: string;
}

export async function generateCustomProteinRecipeWithAI(params: {
  userId: number;
  prompt: string;
  mealSlot: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  cuisine: 'Indian' | 'International';
  budgetFriendly: boolean;
  availableIngredients: string[];
}): Promise<GeneratedProteinRecipeDraft> {
  const [latestConsent] = await db
    .select()
    .from(consentAuditRecords)
    .where(eq(consentAuditRecords.userId, params.userId))
    .orderBy(desc(consentAuditRecords.createdAt))
    .limit(1);

  if (latestConsent && !latestConsent.aiProcessingConsent) {
    throw new Error('AI processing consent is paused in Privacy & Security settings. Re-enable AI consent to generate custom AI recipes.');
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  const [profile] = await db
    .select()
    .from(healthProfiles)
    .where(eq(healthProfiles.userId, params.userId));
  const [goals] = await db
    .select()
    .from(userGoals)
    .where(eq(userGoals.userId, params.userId));
  const userAllergies = await db
    .select()
    .from(allergies)
    .where(eq(allergies.userId, params.userId));

  const dietPref = profile?.dietaryPreference ?? 'vegetarian';
  const allergyNames = userAllergies.map((a) => `${a.substance} (${a.kind})`);

  const systemInstruction = `You are the HealthMate AI Protein Recipe Chef & Nutrition Architect.
Create a realistic, home-cookable, high-protein recipe with EXACT ingredient quantities in grams (g) or millilitres (ml).
STRICT RULES:
1. Strictly obey dietary preference (${dietPref}) and EXCLUDE all allergens (${allergyNames.join(', ') || 'none'}).
2. Use realistic Indian or International pantry ingredients (e.g. Soya Chunks, Paneer, Firm Tofu, Moong Dal, Lentils, Chickpeas, Rajma, Roasted Chana, Oats, Milk, Curd, Greek Yogurt, Peanuts, Almonds, Chia Seeds, Pumpkin Seeds, Eggs, Chicken Breast, Fish, Tuna, Prawns, Lean Meat, Onion, Tomato, Spinach, Brown Rice, Whole Wheat Chapati, Cooking Oil).
3. Clearly mark each ingredient's stateOverride: 'dry' (uncooked grains/dal/soya chunks/oats), 'raw' (fresh paneer/tofu/meat/veggies/sprouts), 'cooked' (boiled chickpeas/rajma/rice), 'liquid' (milk/water/oil), or 'spice'.
4. Do NOT output calorie or macro numbers—our verified IFCT/USDA server database calculates exact nutrition from your gram/ml quantities.
5. Include practical step-by-step instructions, cooking temperature/heat level, ingredient benefits & limitations, storage instructions, and food safety precautions. Never claim a food cures diseases or guarantees muscle growth.`;

  const userPayload = {
    request: params.prompt,
    mealSlot: params.mealSlot,
    cuisine: params.cuisine,
    budgetFriendly: params.budgetFriendly,
    availableIngredients: params.availableIngredients,
    fitnessGoal: profile?.fitnessGoal ?? 'general_fitness',
    dailyProteinTargetG: goals?.proteinG ?? 90,
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `RECIPE_SPEC:\n${JSON.stringify(userPayload)}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          cuisine: { type: Type.STRING },
          mealSlot: { type: Type.STRING },
          dietType: { type: Type.STRING },
          goalTags: { type: Type.ARRAY, items: { type: Type.STRING } },
          prepMinutes: { type: Type.INTEGER },
          cookMinutes: { type: Type.INTEGER },
          servings: { type: Type.INTEGER },
          cookingTemp: { type: Type.STRING },
          rawIngredients: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                quantity: { type: Type.NUMBER },
                unit: { type: Type.STRING },
                stateOverride: { type: Type.STRING },
              },
              required: ['name', 'quantity', 'unit', 'stateOverride'],
            },
          },
          steps: { type: Type.ARRAY, items: { type: Type.STRING } },
          ingredientBenefits: { type: Type.STRING },
          ingredientLimitations: { type: Type.STRING },
          storageInstructions: { type: Type.STRING },
          safetyPrecautions: { type: Type.STRING },
        },
        required: [
          'name',
          'cuisine',
          'mealSlot',
          'dietType',
          'goalTags',
          'prepMinutes',
          'cookMinutes',
          'servings',
          'cookingTemp',
          'rawIngredients',
          'steps',
          'ingredientBenefits',
          'ingredientLimitations',
          'storageInstructions',
          'safetyPrecautions',
        ],
      },
    },
  });

  const raw = (response.text ?? '').trim();
  if (!raw) throw new Error('Gemini returned an empty recipe draft.');
  const draft = JSON.parse(raw) as GeneratedProteinRecipeDraft;

  const validUnits = new Set(['g', 'ml']);
  const validStates = new Set(['raw', 'dry', 'cooked', 'liquid', 'spice']);
  const validDiets = new Set(['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian']);

  return {
    name: String(draft.name || 'Custom High-Protein Dish').slice(0, 110),
    cuisine: draft.cuisine === 'International' ? 'International' : 'Indian',
    mealSlot: params.mealSlot,
    dietType: validDiets.has(draft.dietType) ? draft.dietType : (dietPref as GeneratedProteinRecipeDraft['dietType']),
    goalTags: Array.isArray(draft.goalTags) && draft.goalTags.length > 0 ? draft.goalTags : ['high_protein'],
    prepMinutes: Math.max(2, Math.min(90, Number(draft.prepMinutes) || 10)),
    cookMinutes: Math.max(0, Math.min(90, Number(draft.cookMinutes) || 12)),
    servings: Math.max(1, Math.min(6, Number(draft.servings) || 1)),
    cookingTemp: String(draft.cookingTemp || 'Medium stovetop heat (170°C)'),
    rawIngredients: (draft.rawIngredients || []).slice(0, 12).map((ing) => ({
      name: String(ing.name),
      quantity: Math.max(1, Math.min(1000, Number(ing.quantity) || 50)),
      unit: validUnits.has(ing.unit) ? ing.unit : 'g',
      stateOverride: validStates.has(ing.stateOverride) ? ing.stateOverride : 'raw',
    })),
    steps: (draft.steps || []).slice(0, 12),
    ingredientBenefits: String(draft.ingredientBenefits || 'Balanced amino acids and micronutrients.'),
    ingredientLimitations: String(draft.ingredientLimitations || 'Check personal allergies before preparing.'),
    storageInstructions: String(draft.storageInstructions || 'Refrigerate in a sealed container up to 48 hours.'),
    safetyPrecautions: String(draft.safetyPrecautions || 'Wash fresh produce and cook proteins thoroughly before eating.'),
  };
}

export async function runProteinRecipeChatAgent(params: {
  userId: number;
  userMessage: string;
  verifiedFoodsSummary: Array<{
    name: string;
    category: string;
    stateLabel: string;
    proteinPer100g: number;
    caloriesPer100g: number;
    estimatedPriceInr: number;
    priceUnitLabel: string;
    isAffordableIndian: boolean;
  }>;
}): Promise<{ answer: string; followUps: string[] }> {
  const [latestConsent] = await db
    .select()
    .from(consentAuditRecords)
    .where(eq(consentAuditRecords.userId, params.userId))
    .orderBy(desc(consentAuditRecords.createdAt))
    .limit(1);

  if (latestConsent && !latestConsent.aiProcessingConsent) {
    return {
      answer:
        'AI processing is currently paused in Privacy & Security settings. You can still browse all verified IFCT/USDA protein foods, compare Paneer vs Soya Chunks, filter recipes, and generate a 7-day protein meal plan & shopping list directly in the tabs above.',
      followUps: [],
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  const [profile] = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, params.userId));
  const [goals] = await db.select().from(userGoals).where(eq(userGoals.userId, params.userId));
  const userAllergies = await db.select().from(allergies).where(eq(allergies.userId, params.userId));

  const [todayPlan] = await db
    .select()
    .from(mealPlans)
    .where(eq(mealPlans.userId, params.userId))
    .orderBy(desc(mealPlans.createdAt))
    .limit(1);

  const todayMeals = todayPlan
    ? await db.select().from(mealItems).where(eq(mealItems.mealPlanId, todayPlan.id))
    : [];

  const consumedProteinG = Number(
    todayMeals
      .filter((m) => m.completed)
      .reduce((s, m) => s + m.proteinG, 0)
      .toFixed(1)
  );
  const targetProteinG = goals?.proteinG ?? 90;
  const remainingProteinG = Math.max(0, Number((targetProteinG - consumedProteinG).toFixed(1)));

  const contextPayload = {
    dietaryPreference: profile?.dietaryPreference ?? 'vegetarian',
    fitnessGoal: profile?.fitnessGoal ?? 'general_fitness',
    weightKg: profile?.currentWeightKg ?? 70,
    allergies: userAllergies.map((a) => `${a.substance} (${a.kind})`),
    medicalConditions: profile?.medicalConditions ?? [],
    dailyProteinTargetG: targetProteinG,
    consumedProteinTodayG: consumedProteinG,
    remainingProteinTodayG: remainingProteinG,
    verifiedProteinFoods: params.verifiedFoodsSummary,
  };

  const systemInstruction = `You are the HealthMate AI Protein Food & Smart Recipe Instructor.
Answer the user's question using ONLY the verified food nutrition & INR price data provided in CONTEXT.
RULES:
1. Always tailor suggestions to the user's dietaryPreference, allergies, fitnessGoal, and remainingProteinTodayG (${remainingProteinG} g left today out of ${targetProteinG} g).
2. Explicitly clarify raw, dry, or cooked states whenever citing protein per 100 g (e.g., Soya Chunks 52 g/100g DRY vs Paneer 18.3 g/100g RAW vs Dal 5.2 g/100g COOKED).
3. Explain protein completeness, benefits, suitable portions, and ingredient swaps clearly (e.g., Paneer vs Tofu or Soya Chunks).
4. Never claim any food independently cures diseases or guarantees muscle growth.
5. Keep formatting crisp with numbered steps or clean bullet lines for Indian and international users.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `CONTEXT:\n${JSON.stringify(contextPayload)}\n\nUSER_QUESTION:\n${params.userMessage}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: { type: Type.STRING },
          followUps: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['answer', 'followUps'],
      },
    },
  });

  const raw = (response.text ?? '').trim();
  if (!raw) throw new Error('Empty response from Protein Recipe AI Instructor.');
  const parsed = JSON.parse(raw) as { answer?: string; followUps?: string[] };
  return {
    answer: parsed.answer || 'Here are your personalized protein food options.',
    followUps: (parsed.followUps || []).slice(0, 3),
  };
}

// ---------------- FOOD PHOTO SCANNER AGENT ----------------
export async function analyzeFoodPhotoWithAI(params: {
  userId: number;
  imageBase64: string;
  mimeType: string;
  hintText?: string;
}) {
  if (!(await assertAiConsent(params.userId))) {
    throw new Error('AI processing consent is paused in Privacy & Security settings. Re-enable AI consent to scan food photos.');
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  const systemInstruction = `You are the HealthMate AI Food Vision & Portion Estimator.
Analyze the food photograph carefully for Indian and international dishes.
RULES:
1. Identify each distinct food item or visible ingredient in the meal (e.g., Cooked Rice, Yellow Dal, Paneer Curry, Whole Wheat Chapati, Boiled Eggs, Cooking Oil/Ghee estimate if visibly glossy).
2. Estimate realistic cooked/served gram (g) or millilitre (ml) weights for a standard plate/katori/bowl.
3. Explicitly rate confidence ('high' | 'medium' | 'low') per item and overall.
4. Provide a transparent, honest uncertaintyNote explaining visual limitations (e.g., hidden cooking oil/ghee, bowl depth, gravy thickness, hidden fillings) and reminding the user they can edit any item name or gram quantity below before logging.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.imageBase64,
          },
        },
        {
          text: params.hintText
            ? `Identify the food items and estimate portions in this photo. User note: ${params.hintText}`
            : 'Identify all visible food items and ingredients in this meal photo and estimate realistic gram/ml portions.',
        },
      ],
    },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          mealName: { type: Type.STRING },
          overallConfidence: { type: Type.STRING },
          uncertaintyNote: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                state: { type: Type.STRING },
                quantity: { type: Type.NUMBER },
                unit: { type: Type.STRING },
                confidence: { type: Type.STRING },
              },
              required: ['name', 'state', 'quantity', 'unit', 'confidence'],
            },
          },
        },
        required: ['mealName', 'overallConfidence', 'uncertaintyNote', 'items'],
      },
    },
  });

  const raw = (response.text ?? '').trim();
  if (!raw) throw new Error('Empty response from Food Scanner AI.');

  const parsed = JSON.parse(raw) as {
    mealName?: string;
    overallConfidence?: string;
    uncertaintyNote?: string;
    items?: Array<{
      name: string;
      state: string;
      quantity: number;
      unit: string;
      confidence: string;
    }>;
  };

  const validStates = new Set(['raw', 'dry', 'cooked', 'liquid', 'spice']);
  const validConf = new Set(['high', 'medium', 'low']);

  const calculated = calculateScannedFoodItems(
    (parsed.items || []).slice(0, 15).map((item, i) => ({
      id: `scan-${Date.now()}-${i}`,
      name: String(item.name || 'Food Item'),
      state: validStates.has(item.state)
        ? (item.state as 'raw' | 'dry' | 'cooked' | 'liquid' | 'spice')
        : 'cooked',
      quantity: Math.max(1, Math.min(2000, Number(item.quantity) || 100)),
      unit: item.unit === 'ml' ? 'ml' : 'g',
      confidence: validConf.has(item.confidence)
        ? (item.confidence as 'high' | 'medium' | 'low')
        : 'medium',
    }))
  );

  const overallConfidence = validConf.has(parsed.overallConfidence || '')
    ? (parsed.overallConfidence as 'high' | 'medium' | 'low')
    : 'medium';

  return {
    mealName: String(parsed.mealName || 'Scanned Meal').slice(0, 120),
    overallConfidence,
    uncertaintyNote: String(
      parsed.uncertaintyNote ||
        'Portion weights from a single photograph are visual estimates; hidden oils, ghee, and bowl depth can shift calories by ±15–25%. Adjust any ingredient or gram amount below before saving.'
    ),
    ...calculated,
  };
}

// ---------------- EXERCISE POSTURE CAMERA ANALYSIS AGENT ----------------
export async function analyzeExercisePostureWithAI(params: {
  userId: number;
  exerciseName: string;
  imageBase64: string;
  mimeType: string;
}) {
  if (!(await assertAiConsent(params.userId))) {
    throw new Error('AI processing consent is paused in Privacy & Security settings.');
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  const systemInstruction = `You are the HealthMate AI Exercise Form & Posture Coach.
Inspect the user's exercise snapshot for "${params.exerciseName}".
RULES:
1. Evaluate visible posture cues (spine neutrality, knee tracking, shoulder stability, head alignment, elbow angle).
2. Set overallAlignment to 'good', 'needs_adjustment', or 'stop_and_reset'.
3. If the image is unclear or does not clearly show an exercise posture, state that honestly in observedJointPositions and uncertaintyNote without guessing.
4. Provide safe, actionable corrections and a concise safetyTip. Never claim medical clearance.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        { inlineData: { mimeType: params.mimeType, data: params.imageBase64 } },
        { text: `Analyze my exercise form and posture for: ${params.exerciseName}` },
      ],
    },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overallAlignment: { type: Type.STRING },
          observedJointPositions: { type: Type.ARRAY, items: { type: Type.STRING } },
          corrections: { type: Type.ARRAY, items: { type: Type.STRING } },
          safetyTip: { type: Type.STRING },
          uncertaintyNote: { type: Type.STRING },
        },
        required: [
          'overallAlignment',
          'observedJointPositions',
          'corrections',
          'safetyTip',
          'uncertaintyNote',
        ],
      },
    },
  });

  const raw = (response.text ?? '').trim();
  if (!raw) throw new Error('Empty response from Exercise Posture AI.');
  const parsed = JSON.parse(raw) as {
    overallAlignment?: string;
    observedJointPositions?: string[];
    corrections?: string[];
    safetyTip?: string;
    uncertaintyNote?: string;
  };

  const validAlign = new Set(['good', 'needs_adjustment', 'stop_and_reset']);
  return {
    overallAlignment: validAlign.has(parsed.overallAlignment || '')
      ? (parsed.overallAlignment as 'good' | 'needs_adjustment' | 'stop_and_reset')
      : 'needs_adjustment',
    observedJointPositions: (parsed.observedJointPositions || []).slice(0, 5),
    corrections: (parsed.corrections || []).slice(0, 5),
    safetyTip: String(parsed.safetyTip || 'Keep core braced and stop immediately if you feel sharp joint pain.'),
    uncertaintyNote: String(
      parsed.uncertaintyNote ||
        'Camera posture analysis is a 2D visual estimate and depends on camera angle and lighting.'
    ),
  };
}

// ---------------- LAB REPORT HEALTH INFORMATION INTERPRETER ----------------
export async function analyzeLabReportWithAI(params: {
  userId: number;
  title?: string;
  reportText?: string;
  fileBase64?: string;
  mimeType?: string;
  language: LanguageCode | string;
}) {
  if (!(await assertAiConsent(params.userId))) {
    throw new Error('AI processing consent is paused in Privacy & Security settings.');
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  const langCode = normalizeLanguageCode(params.language);
  const langMeta = getLanguageMeta(langCode);
  const langInstruction =
    langCode === 'en-IN'
      ? 'Write all explanations in clear, accessible plain English.'
      : `Write title, plainSummary, plainMeaning, warningSigns, doctorQuestions, and safetyDisclaimer in clear, accessible ${langMeta.name} (${langMeta.nativeName}, ${langMeta.scriptName} script) while keeping standard lab marker names recognizable.`;

  const systemInstruction = `You are the HealthMate AI Medical Report Explanation Agent.
STRICT MEDICAL SAFETY RULES:
1. NEVER diagnose any disease or condition.
2. NEVER prescribe, start, stop, or alter any medication or supplement dosage.
3. Explain what common lab markers generally measure, compare observed numbers against the lab's printed reference range (or note 'unclear' if missing), and highlight questions the user can ask their qualified doctor.
4. Explain warning signs that merit prompt medical review without causing panic.
5. ${langInstruction}`;

  const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
  if (params.fileBase64 && params.mimeType) {
    parts.push({ inlineData: { mimeType: params.mimeType, data: params.fileBase64 } });
  }
  parts.push({
    text: params.reportText?.trim()
      ? `Interpret this laboratory report in plain language for educational understanding and doctor visit preparation.\nTitle hint: ${params.title || 'Lab Report'}\nReport Text:\n${params.reportText}`
      : `Interpret the attached laboratory report image/document in plain language for educational understanding and doctor visit preparation. Title hint: ${params.title || 'Lab Report'}`,
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          plainSummary: { type: Type.STRING },
          markers: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                observedValue: { type: Type.STRING },
                referenceRange: { type: Type.STRING },
                status: { type: Type.STRING },
                plainMeaning: { type: Type.STRING },
              },
              required: ['name', 'observedValue', 'referenceRange', 'status', 'plainMeaning'],
            },
          },
          warningSigns: { type: Type.ARRAY, items: { type: Type.STRING } },
          doctorQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          safetyDisclaimer: { type: Type.STRING },
        },
        required: [
          'title',
          'plainSummary',
          'markers',
          'warningSigns',
          'doctorQuestions',
          'safetyDisclaimer',
        ],
      },
    },
  });

  const raw = (response.text ?? '').trim();
  if (!raw) throw new Error('Empty response from Lab Report AI.');

  const parsed = JSON.parse(raw) as {
    title?: string;
    plainSummary?: string;
    markers?: LabMarkerDetail[];
    warningSigns?: string[];
    doctorQuestions?: string[];
    safetyDisclaimer?: string;
  };

  const validStatuses = new Set(['within_range', 'borderline', 'out_of_range', 'unclear']);
  return {
    title: String(parsed.title || params.title || 'Laboratory Report Summary').slice(0, 120),
    plainSummary: String(parsed.plainSummary || ''),
    markers: (parsed.markers || []).slice(0, 30).map((m) => ({
      name: String(m.name || 'Marker'),
      observedValue: String(m.observedValue || '—'),
      referenceRange: String(m.referenceRange || 'See lab sheet'),
      status: validStatuses.has(m.status)
        ? (m.status as LabMarkerDetail['status'])
        : 'unclear',
      plainMeaning: String(m.plainMeaning || ''),
    })),
    warningSigns: (parsed.warningSigns || []).slice(0, 8),
    doctorQuestions: (parsed.doctorQuestions || []).slice(0, 8),
    safetyDisclaimer: String(
      parsed.safetyDisclaimer ||
        'Educational summary only. HealthMate AI does not diagnose medical conditions or prescribe treatments. Discuss these results with a qualified physician.'
    ),
  };
}

// ---------------- MULTILINGUAL CONTENT TRANSLATION AGENT ----------------
export async function translateHealthContentWithAI(params: {
  userId: number;
  items: string[];
  targetLanguage: LanguageCode | string;
  domain?: 'recipe' | 'meal' | 'exercise' | 'notification' | 'general';
}): Promise<string[]> {
  const targetLang = normalizeLanguageCode(params.targetLanguage);
  if (targetLang === 'en-IN') {
    return params.items;
  }
  if (!(await assertAiConsent(params.userId))) {
    throw new Error('AI processing consent is paused in Privacy & Security settings.');
  }
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  const langMeta = getLanguageMeta(targetLang);
  const systemInstruction = `You are the HealthMate AI Multilingual Communication Agent.
Translate each item in the array accurately into ${langMeta.name} (${langMeta.nativeName}, ${langMeta.scriptName} script).
RULES:
1. Return the EXACT SAME number of items in the same order.
2. Preserve numbers, grams (g), millilitres (ml), calories (kcal), temperature (°C), sets, reps, and timings cleanly.
3. Keep safety cautions accurate and respectful; never add exaggerated health claims.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `DOMAIN: ${params.domain || 'general'}\nITEMS_JSON:\n${JSON.stringify(params.items.slice(0, 24))}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          translations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['translations'],
      },
    },
  });

  const raw = (response.text ?? '').trim();
  if (!raw) throw new Error('Empty translation received from AI.');
  const parsed = JSON.parse(raw) as { translations?: string[] };
  if (!Array.isArray(parsed.translations) || parsed.translations.length === 0) {
    return params.items;
  }
  return params.items.map((orig, idx) => parsed.translations?.[idx] || orig);
}

// ---------------- MULTILINGUAL AUDIO TRANSCRIPTION & SPEECH SYNTHESIS ----------------
export async function transcribeAudioWithAI(params: {
  userId: number;
  audioBase64: string;
  mimeType: string;
  language: LanguageCode | string;
}): Promise<string> {
  if (!(await assertAiConsent(params.userId))) {
    throw new Error('AI processing consent is paused in Privacy & Security settings.');
  }
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  const langCode = normalizeLanguageCode(params.language);
  const langMeta = getLanguageMeta(langCode);
  const prompt =
    langCode === 'en-IN'
      ? 'Transcribe this spoken health or fitness question accurately. Return only the transcript.'
      : `Transcribe this spoken ${langMeta.name} (${langMeta.nativeName}) or English health question accurately in ${langMeta.scriptName} script (or English if spoken in English). Return only the transcript.`;

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        { inlineData: { mimeType: params.mimeType, data: params.audioBase64 } },
        { text: prompt },
      ],
    },
  });

  return (response.text ?? '').trim();
}

export async function synthesizeSpeechWithAI(params: {
  userId: number;
  text: string;
  language: LanguageCode | string;
}): Promise<string | null> {
  if (!(await assertAiConsent(params.userId))) {
    throw new Error('AI processing consent is paused in Privacy & Security settings.');
  }
  const ttsAi = getTtsGeminiClient();
  if (!ttsAi) return null;

  const langCode = normalizeLanguageCode(params.language);
  const langMeta = getLanguageMeta(langCode);
  const trimmed = params.text.slice(0, 900);
  const style =
    langCode === 'en-IN'
      ? 'Warm, calm, articulate Indian English health wellness coach'
      : `Warm, calm, clear ${langMeta.name}-speaking health wellness coach`;

  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: trimmed,
            speechMetadata: {
              style,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? null;
  return base64Audio;
}
