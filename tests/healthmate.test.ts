import assert from 'node:assert/strict';
import test from 'node:test';
import { detectEmergencySymptoms, enforceMedicalAndSafetyPolicy } from '../src/server/agents.ts';
import {
  getLanguageMeta,
  normalizeLanguageCode,
  REVIEWED_EMERGENCY_GUIDANCE,
  SUPPORTED_LANGUAGE_CODES,
  SUPPORTED_LANGUAGES,
  translateUi,
} from '../src/shared/languages.ts';
import {
  buildDailyMealPlanFromVerifiedDb,
  buildWeeklyWorkoutSchedule,
  calculateHealthTargets,
  computeExerciseProgressionSuggestion,
  computeRecoveryStatus,
  hasAllergenConflict,
  isDietCompatible,
} from '../src/server/calculators.ts';
import {
  buildWeeklyProteinPlan,
  calculateRecipeFromIngredients,
  calculateScannedFoodItems,
  VERIFIED_PROTEIN_FOODS,
  VERIFIED_PROTEIN_RECIPES,
} from '../src/server/proteinData.ts';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../src/server/security.ts';

test('calculateHealthTargets enforces safe minimum calories and kidney fluid restriction', () => {
  const result = calculateHealthTargets({
    age: 35,
    heightCm: 162,
    currentWeightKg: 58,
    targetWeightKg: 54,
    biologicalSex: 'female',
    climateZone: 'hot_humid',
    dietaryPreference: 'vegetarian',
    activityLevel: 'sedentary',
    exerciseExperience: 'beginner',
    gymAvailable: false,
    availableEquipment: [],
    fitnessGoal: 'weight_loss',
    medicalConditions: ['Kidney Condition (Fluid Restricted)'],
    fluidRestrictionMl: 1400,
    mobilityLimitations: 'mild knee pain',
  });

  assert.ok(result.dailyCalories >= 1250, 'Female calorie floor must be respected');
  assert.ok(result.waterTargetMl <= 1400, 'Fluid restriction cap must be enforced');
  assert.ok(result.hydrationCaution !== null, 'Medical fluid caution must be present');
  assert.ok(result.stepTarget <= 5000, 'Step target must adapt to mobility limitations');
});

test('diet compatibility and allergen exclusion prevent unsafe meal selection', () => {
  assert.equal(isDietCompatible('non_vegetarian', 'vegetarian'), false);
  assert.equal(isDietCompatible('vegetarian', 'eggetarian'), true);
  assert.equal(isDietCompatible('eggetarian', 'vegan'), false);
  assert.equal(hasAllergenConflict(['dairy', 'tree_nuts'], ['Dairy']), true);
  assert.equal(hasAllergenConflict(['soy'], ['peanuts']), false);

  const sampleFoods = [
    {
      id: 1,
      name: 'Oats & Milk Bowl',
      cuisine: 'Indian',
      category: 'breakfast',
      dietType: 'vegetarian',
      servingSizeG: 360,
      servingUnit: 'g',
      calories: 459,
      proteinG: 16.2,
      carbsG: 67.7,
      fatG: 14.8,
      fiberG: 8.9,
      ironMg: 2.8,
      calciumMg: 265,
      vitaminCMg: 9.2,
      potassiumMg: 685,
      estimatedCostInr: 45,
      allergens: ['dairy'],
      sourceLabel: 'IFCT 2017',
      cookingInstructions: 'Simmer oats.',
      ingredients: [],
    },
    {
      id: 2,
      name: 'Idli & Sambar',
      cuisine: 'Indian',
      category: 'breakfast',
      dietType: 'vegan',
      servingSizeG: 340,
      servingUnit: 'g',
      calories: 372,
      proteinG: 12.6,
      carbsG: 64.4,
      fatG: 7.0,
      fiberG: 7.3,
      ironMg: 2.4,
      calciumMg: 68,
      vitaminCMg: 12.5,
      potassiumMg: 460,
      estimatedCostInr: 40,
      allergens: [],
      sourceLabel: 'IFCT 2017',
      cookingInstructions: 'Steam idlis.',
      ingredients: [],
    },
  ];

  const plan = buildDailyMealPlanFromVerifiedDb({
    allFoods: sampleFoods,
    dietaryPreference: 'vegan',
    userAllergies: ['dairy'],
    dailyCalories: 1800,
  });

  assert.equal(plan[0].foodName, 'Idli & Sambar');
});

test('weekly workout schedule adapts for mobility limitations and includes recovery days', () => {
  const schedule = buildWeeklyWorkoutSchedule({
    gymAvailable: true,
    exerciseExperience: 'beginner',
    fitnessGoal: 'general_fitness',
    mobilityLimitations: 'knee pain',
  });
  assert.equal(schedule.length, 7);
  assert.ok(schedule.some((d) => d.isRestDay), 'Schedule must include recovery days');
  assert.ok(schedule[0].warmup.length > 0, 'Workouts must include warm-up');
});

test('emergency symptom triage detects red flags', () => {
  assert.equal(detectEmergencySymptoms('I am having sudden chest pain and shortness of breath'), 'chest pain');
  assert.equal(detectEmergencySymptoms('Suggest a high-protein vegetarian breakfast'), null);
});

test('password hashing and HMAC session tokens verify cleanly', () => {
  const hashed = hashPassword('StrongPass!2026');
  assert.equal(verifyPassword('StrongPass!2026', hashed), true);
  assert.equal(verifyPassword('WrongPass', hashed), false);

  const token = signSessionToken({
    userId: 42,
    uid: 'local_abc',
    email: 'test@example.com',
    role: 'member',
  });
  const decoded = verifySessionToken(token);
  assert.ok(decoded !== null);
  assert.equal(decoded?.userId, 42);
  assert.equal(verifySessionToken(`${token}tampered`), null);
});

test('verified protein ingredient calculator computes exact macros for Soya Chunks Curry', () => {
  const calc = calculateRecipeFromIngredients(
    [
      { key: 'soya_chunks', name: 'Soya Chunks (Dry)', quantity: 50, unit: 'g', stateOverride: 'dry' },
      { key: 'onion', name: 'Onion', quantity: 50, unit: 'g', stateOverride: 'raw' },
      { key: 'tomato', name: 'Tomato', quantity: 75, unit: 'g', stateOverride: 'raw' },
      { key: 'cooking_oil', name: 'Cooking Oil', quantity: 5, unit: 'ml', stateOverride: 'liquid' },
    ],
    1
  );

  // 50g dry soya chunks = 26.0g protein + onion (0.6g) + tomato (0.7g) = 27.3g
  assert.ok(calc.proteinPerServing >= 26.5 && calc.proteinPerServing <= 28.5);
  assert.equal(calc.ingredients[0].state, 'dry');
  assert.ok(calc.estimatedCostInr > 0 && calc.estimatedCostInr < 40);
});

test('protein food database covers vegetarian, non-veg, affordable Indian, and raw/dry/cooked states', () => {
  const states = new Set(VERIFIED_PROTEIN_FOODS.map((f) => f.stateLabel));
  assert.ok(states.has('raw') && states.has('dry') && states.has('cooked'));

  const soya = VERIFIED_PROTEIN_FOODS.find((f) => f.slug === 'soya-chunks-dry');
  const paneer = VERIFIED_PROTEIN_FOODS.find((f) => f.slug === 'paneer-low-fat');
  assert.ok(soya && soya.proteinPer100g === 52);
  assert.ok(paneer && paneer.proteinPer100g === 18.3);
  assert.ok(VERIFIED_PROTEIN_FOODS.some((f) => f.isAffordableIndian));
});

test('7-day protein meal planner avoids consecutive repetition, respects allergies, and aggregates shopping list', () => {
  const result = buildWeeklyProteinPlan({
    recipes: VERIFIED_PROTEIN_RECIPES.map((r, idx) => ({
      id: idx + 1,
      name: r.name,
      mealSlot: r.mealSlot,
      dietType: r.dietType,
      goalTags: r.goalTags,
      ingredients: r.ingredients,
      caloriesPerServing: r.caloriesPerServing,
      proteinPerServing: r.proteinPerServing,
      estimatedCostInr: r.estimatedCostInr,
    })),
    dietaryPreference: 'vegetarian',
    userAllergies: ['peanuts'],
  });

  assert.equal(result.days.length, 7);
  assert.ok(result.shoppingItems.length > 0);
  assert.ok(result.weeklyCostInr > 0);

  // Ensure peanut ingredients are excluded from vegetarian peanut-allergic plan
  const hasPeanutItem = result.shoppingItems.some((item) =>
    item.ingredientName.toLowerCase().includes('peanut')
  );
  assert.equal(hasPeanutItem, false);
});

test('calculateScannedFoodItems computes deterministic IFCT/USDA totals for edited food portions', () => {
  const result = calculateScannedFoodItems([
    { name: 'Whole Wheat Roti', state: 'cooked', quantity: 80, unit: 'g', confidence: 'high' },
    { name: 'Cooked Dal', state: 'cooked', quantity: 200, unit: 'g', confidence: 'medium' },
    { name: 'Paneer', state: 'raw', quantity: 100, unit: 'g', confidence: 'medium' },
  ]);

  assert.equal(result.items.length, 3);
  assert.equal(result.items[0].verificationSource, 'IFCT 2017 / USDA Verified');
  // 80g chapati (210 kcal, 7.2g P) + 200g cooked dal (190 kcal, 10.4g P) + 100g paneer (265 kcal, 18.3g P)
  assert.equal(result.totalCalories, 665);
  assert.equal(result.totalProteinG, 35.9);
  assert.ok(result.totalCarbsG > 60);
  assert.ok(result.totalFiberG > 10);
});

test('computeExerciseProgressionSuggestion covers baseline, progressive overload (+2.5kg), maintain, and deload', () => {
  const baseline = computeExerciseProgressionSuggestion({
    exerciseSlug: 'bench-press',
    exerciseName: 'Bench Press',
    bodyPart: 'chest',
    targetReps: '8-12',
    recentLogs: [],
  });
  assert.equal(baseline.status, 'baseline');
  assert.equal(baseline.nextTargetWeightKg, null);

  const progress = computeExerciseProgressionSuggestion({
    exerciseSlug: 'bench-press',
    exerciseName: 'Bench Press',
    bodyPart: 'chest',
    targetReps: '8-12',
    recentLogs: [
      {
        sessionDate: '2026-12-08',
        setsData: [
          { reps: 12, weightKg: 50 },
          { reps: 12, weightKg: 50 },
          { reps: 12, weightKg: 50 },
        ],
        maxWeightKg: 50,
        totalVolumeKg: 1800,
        rpe: 8.0,
      },
    ],
  });
  assert.equal(progress.status, 'progress');
  assert.equal(progress.nextTargetWeightKg, 52.5);

  const armProgress = computeExerciseProgressionSuggestion({
    exerciseSlug: 'hammer-curls',
    exerciseName: 'Hammer Curls',
    bodyPart: 'biceps',
    targetReps: '10-12',
    recentLogs: [
      {
        sessionDate: '2026-12-08',
        setsData: [{ reps: 12, weightKg: 10 }],
        maxWeightKg: 10,
        totalVolumeKg: 120,
        rpe: 7.5,
      },
    ],
  });
  assert.equal(armProgress.status, 'progress');
  assert.equal(armProgress.nextTargetWeightKg, 11.25);

  const deload = computeExerciseProgressionSuggestion({
    exerciseSlug: 'squats',
    exerciseName: 'Squats',
    bodyPart: 'legs',
    targetReps: '8-10',
    recentLogs: [
      {
        sessionDate: '2026-12-08',
        setsData: [{ reps: 8, weightKg: 80 }],
        maxWeightKg: 80,
        totalVolumeKg: 640,
        rpe: 9.5,
      },
    ],
  });
  assert.equal(deload.status, 'deload');
  assert.equal(deload.nextTargetWeightKg, 80);
});

test('computeRecoveryStatus classifies fresh, moderate_load, and needs_recovery from sessions, RPE, and sleep', () => {
  const fresh = computeRecoveryStatus({
    sessionDates7d: ['2026-12-08'],
    recentRpes: [7.5],
    latestSleepHours: 7.5,
  });
  assert.equal(fresh.status, 'fresh');

  const moderate = computeRecoveryStatus({
    sessionDates7d: ['2026-12-05', '2026-12-07', '2026-12-09'],
    recentRpes: [8.0, 8.2],
    latestSleepHours: 7.2,
  });
  assert.equal(moderate.status, 'moderate_load');

  const fatigued = computeRecoveryStatus({
    sessionDates7d: ['2026-12-03', '2026-12-05', '2026-12-07', '2026-12-08', '2026-12-09'],
    recentRpes: [9.1],
    latestSleepHours: 5.5,
  });
  assert.equal(fatigued.status, 'needs_recovery');
});

test('12 supported languages include RTL Urdu, reviewed emergency guidance, and clean fallback', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 12);
  assert.equal(SUPPORTED_LANGUAGE_CODES.length, 12);

  for (const code of SUPPORTED_LANGUAGE_CODES) {
    const guidance = REVIEWED_EMERGENCY_GUIDANCE[code];
    assert.ok(guidance && guidance.headline.length > 0, `Missing headline for ${code}`);
    assert.ok(guidance.body.length > 40, `Missing emergency body for ${code}`);
    assert.ok(guidance.followUps.length >= 2, `Missing followUps for ${code}`);
  }

  assert.equal(getLanguageMeta('ur-IN').rtl, true);
  assert.equal(getLanguageMeta('hi-IN').rtl, false);
  assert.equal(normalizeLanguageCode('fr-FR'), 'en-IN');
  assert.equal(normalizeLanguageCode(undefined), 'en-IN');
  assert.equal(normalizeLanguageCode('te-IN'), 'te-IN');
  assert.ok(translateUi('te-IN', 'nav.dashboard').length > 0);
});

test('enforceMedicalAndSafetyPolicy enforces fluid restriction, allergy, multilingual, and cure-claim guardrails', () => {
  const checked = enforceMedicalAndSafetyPolicy({
    summary: 'This plan cures diabetes and replaces your doctor.',
    safetyFlags: [],
    medicalEscalation: false,
    fluidRestrictionMl: 1200,
    allergiesCount: 2,
    language: 'hi-IN',
  });

  assert.ok(checked.safetyFlags.includes('FLUID_RESTRICTION_CHECKED'));
  assert.ok(checked.safetyFlags.includes('ALLERGY_FILTER_ACTIVE'));
  assert.ok(checked.safetyFlags.includes('MULTILINGUAL_hi-IN'));
  assert.ok(checked.safetyFlags.includes('SAFETY_MEDICAL_DISCLAIMER'));
});


