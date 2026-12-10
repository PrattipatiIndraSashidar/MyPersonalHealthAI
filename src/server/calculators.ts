import type {
  MealIngredientItem,
  MicronutrientSummary,
  ScheduledWorkoutExercise,
} from '../db/schema.ts';

export interface ProfileInput {
  age: number;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  biologicalSex: string;
  climateZone: string;
  dietaryPreference: string;
  activityLevel: string;
  exerciseExperience: string;
  gymAvailable: boolean;
  availableEquipment: string[];
  fitnessGoal: string;
  medicalConditions: string[];
  fluidRestrictionMl: number | null;
  mobilityLimitations: string;
}

export interface CalculatedTargets {
  dailyCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  waterTargetMl: number;
  hydrationCaution: string | null;
  stepTarget: number;
  activeMinutesTarget: number;
  formulaNotes: string;
  bmr: number;
  tdee: number;
}

const ACTIVITY_MULTIPLIERS: Record<string, number> = {
  sedentary: 1.2,
  lightly_active: 1.375,
  moderately_active: 1.55,
  very_active: 1.725,
  athlete: 1.9,
};

export function calculateHealthTargets(profile: ProfileInput): CalculatedTargets {
  const weight = Math.max(35, Math.min(250, profile.currentWeightKg || 70));
  const height = Math.max(120, Math.min(230, profile.heightCm || 170));
  const age = Math.max(14, Math.min(100, profile.age || 28));

  // Mifflin-St Jeor Equation
  let sexOffset = -78;
  if (profile.biologicalSex === 'male') sexOffset = 5;
  else if (profile.biologicalSex === 'female') sexOffset = -161;

  const bmr = Math.round(10 * weight + 6.25 * height - 5 * age + sexOffset);
  const multiplier = ACTIVITY_MULTIPLIERS[profile.activityLevel] ?? 1.55;
  const tdee = Math.round(bmr * multiplier);

  // Sensible goal calorie offset (no aggressive restriction!)
  let rawCalorieTarget = tdee;
  if (profile.fitnessGoal === 'weight_loss' || profile.fitnessGoal === 'fat_loss') {
    rawCalorieTarget = Math.round(tdee - 400);
  } else if (profile.fitnessGoal === 'weight_gain' || profile.fitnessGoal === 'muscle_building') {
    rawCalorieTarget = Math.round(tdee + 300);
  }

  // Safety floor & ceiling
  const minSafeCalories = profile.biologicalSex === 'female' ? 1250 : 1450;
  const dailyCalories = Math.max(minSafeCalories, Math.min(4000, rawCalorieTarget));

  // Protein calculation with sensible upper cap (never excessive)
  let proteinPerKg = 1.1;
  if (profile.fitnessGoal === 'muscle_building' || profile.fitnessGoal === 'strength_improvement') {
    proteinPerKg = 1.6;
  } else if (profile.fitnessGoal === 'fat_loss' || profile.fitnessGoal === 'weight_loss') {
    proteinPerKg = 1.4;
  } else if (profile.fitnessGoal === 'weight_gain') {
    proteinPerKg = 1.4;
  }

  const hasKidneyCondition = profile.medicalConditions.some((c) =>
    c.toLowerCase().includes('kidney') || c.toLowerCase().includes('renal')
  );
  if (hasKidneyCondition) {
    proteinPerKg = Math.min(proteinPerKg, 0.85);
  }

  const proteinG = Math.round(Math.min(weight * 2.0, weight * proteinPerKg));
  const fatCalories = Math.round(dailyCalories * 0.27);
  const fatG = Math.max(40, Math.round(fatCalories / 9));
  const remainingCalories = Math.max(200, dailyCalories - proteinG * 4 - fatG * 9);
  const carbsG = Math.round(remainingCalories / 4);
  const fiberG = Math.max(25, Math.min(38, Math.round((dailyCalories / 1000) * 14)));

  // Hydration: individualized by weight, activity, climate, and medical fluid restrictions
  const hasHeartOrKidney = profile.medicalConditions.some((c) => {
    const lower = c.toLowerCase();
    return lower.includes('kidney') || lower.includes('heart') || lower.includes('fluid');
  });

  let waterMl = Math.round(weight * 33);
  if (profile.activityLevel === 'very_active' || profile.activityLevel === 'athlete') {
    waterMl += 500;
  } else if (profile.activityLevel === 'moderately_active') {
    waterMl += 250;
  }
  if (profile.climateZone === 'hot_humid') waterMl += 450;
  else if (profile.climateZone === 'warm') waterMl += 200;

  let hydrationCaution: string | null = null;
  if (hasHeartOrKidney || (profile.fluidRestrictionMl && profile.fluidRestrictionMl > 0)) {
    const safeLimit = profile.fluidRestrictionMl && profile.fluidRestrictionMl > 0 ? profile.fluidRestrictionMl : 1500;
    waterMl = Math.min(waterMl, safeLimit);
    hydrationCaution =
      'Medical fluid guidance active: Your profile notes a kidney, heart, or fluid-restricted condition. Always follow your nephrologist or cardiologist’s exact daily fluid allowance rather than standard hydration formulas.';
  } else {
    waterMl = Math.max(1600, Math.min(4200, waterMl));
  }

  // Personalized walking goal (never one-size-fits-all!)
  let stepTarget = 7500;
  if (profile.activityLevel === 'sedentary') stepTarget = 5500;
  else if (profile.activityLevel === 'lightly_active') stepTarget = 7000;
  else if (profile.activityLevel === 'moderately_active') stepTarget = 8500;
  else if (profile.activityLevel === 'very_active' || profile.activityLevel === 'athlete') stepTarget = 10000;

  if (profile.fitnessGoal === 'fat_loss' || profile.fitnessGoal === 'weight_loss') {
    stepTarget += 1000;
  }
  if (profile.mobilityLimitations && profile.mobilityLimitations.trim().length > 0) {
    stepTarget = Math.min(stepTarget, 5000);
  }

  const activeMinutesTarget = profile.mobilityLimitations ? 20 : profile.activityLevel === 'sedentary' ? 25 : 35;

  const formulaNotes = `Estimated via Mifflin-St Jeor (BMR ${bmr} kcal × ${multiplier} activity factor = ${tdee} kcal TDEE). Safe minimum floors and protein limits are enforced.`;

  return {
    dailyCalories,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    waterTargetMl: waterMl,
    hydrationCaution,
    stepTarget,
    activeMinutesTarget,
    formulaNotes,
    bmr,
    tdee,
  };
}

export function isDietCompatible(foodDiet: string, userDiet: string): boolean {
  if (userDiet === 'non_vegetarian') return true;
  if (userDiet === 'eggetarian') return foodDiet === 'vegan' || foodDiet === 'vegetarian' || foodDiet === 'eggetarian';
  if (userDiet === 'vegetarian') return foodDiet === 'vegan' || foodDiet === 'vegetarian';
  if (userDiet === 'vegan') return foodDiet === 'vegan';
  return true;
}

export function hasAllergenConflict(foodAllergens: string[], userAllergies: string[]): boolean {
  if (!userAllergies.length || !foodAllergens.length) return false;
  const normalizedUser = userAllergies.map((a) => a.toLowerCase().trim());
  return foodAllergens.some((fa) =>
    normalizedUser.some((ua) => fa.toLowerCase().includes(ua) || ua.includes(fa.toLowerCase()))
  );
}

export interface FoodWithIngredients {
  id: number;
  name: string;
  cuisine: string;
  category: string;
  dietType: string;
  servingSizeG: number;
  servingUnit: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  ironMg: number;
  calciumMg: number;
  vitaminCMg: number;
  potassiumMg: number;
  estimatedCostInr: number;
  allergens: string[];
  sourceLabel: string;
  cookingInstructions: string;
  ingredients: MealIngredientItem[];
}

export interface GeneratedMealSlot {
  slot: 'breakfast' | 'mid_morning_snack' | 'lunch' | 'evening_snack' | 'dinner';
  foodId: number;
  foodName: string;
  servings: number;
  ingredients: MealIngredientItem[];
  cookingInstructions: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  micronutrients: MicronutrientSummary;
  estimatedCostInr: number;
}

const SLOT_CALORIE_SHARES: Array<{
  slot: GeneratedMealSlot['slot'];
  categories: string[];
  share: number;
}> = [
  { slot: 'breakfast', categories: ['breakfast'], share: 0.25 },
  { slot: 'mid_morning_snack', categories: ['snack', 'beverage'], share: 0.1 },
  { slot: 'lunch', categories: ['lunch'], share: 0.3 },
  { slot: 'evening_snack', categories: ['snack', 'beverage'], share: 0.1 },
  { slot: 'dinner', categories: ['dinner'], share: 0.25 },
];

export function scaleFoodToSlot(
  food: FoodWithIngredients,
  slot: GeneratedMealSlot['slot'],
  targetSlotCalories: number
): GeneratedMealSlot {
  const rawRatio = food.calories > 0 ? targetSlotCalories / food.calories : 1;
  // Keep portion multipliers realistic (0.7x to 1.6x, rounded to nearest 0.1)
  const servings = Math.max(0.7, Math.min(1.6, Math.round(rawRatio * 10) / 10));

  const scaledIngredients: MealIngredientItem[] = food.ingredients.map((ing) => ({
    name: ing.name,
    quantity: Math.round(ing.quantity * servings),
    unit: ing.unit,
    calories: Math.round(ing.calories * servings),
    proteinG: Number((ing.proteinG * servings).toFixed(1)),
    carbsG: Number((ing.carbsG * servings).toFixed(1)),
    fatG: Number((ing.fatG * servings).toFixed(1)),
    fiberG: Number((ing.fiberG * servings).toFixed(1)),
  }));

  return {
    slot,
    foodId: food.id,
    foodName: food.name,
    servings,
    ingredients: scaledIngredients,
    cookingInstructions: food.cookingInstructions,
    calories: Math.round(food.calories * servings),
    proteinG: Number((food.proteinG * servings).toFixed(1)),
    carbsG: Number((food.carbsG * servings).toFixed(1)),
    fatG: Number((food.fatG * servings).toFixed(1)),
    fiberG: Number((food.fiberG * servings).toFixed(1)),
    micronutrients: {
      ironMg: Number((food.ironMg * servings).toFixed(1)),
      calciumMg: Math.round(food.calciumMg * servings),
      vitaminCMg: Number((food.vitaminCMg * servings).toFixed(1)),
      potassiumMg: Math.round(food.potassiumMg * servings),
    },
    estimatedCostInr: Math.round(food.estimatedCostInr * servings),
  };
}

export function buildDailyMealPlanFromVerifiedDb(params: {
  allFoods: FoodWithIngredients[];
  dietaryPreference: string;
  userAllergies: string[];
  dailyCalories: number;
  offsetSeed?: number;
}): GeneratedMealSlot[] {
  const safeFoods = params.allFoods.filter(
    (f) =>
      isDietCompatible(f.dietType, params.dietaryPreference) &&
      !hasAllergenConflict(f.allergens, params.userAllergies)
  );
  const pool = safeFoods.length > 0 ? safeFoods : params.allFoods;
  const usedIds = new Set<number>();
  const seed = params.offsetSeed ?? 0;

  return SLOT_CALORIE_SHARES.map(({ slot, categories, share }, idx) => {
    const candidates = pool.filter((f) => categories.includes(f.category) && !usedIds.has(f.id));
    const fallbackCandidates = pool.filter((f) => !usedIds.has(f.id));
    const list = candidates.length > 0 ? candidates : fallbackCandidates.length > 0 ? fallbackCandidates : pool;
    const chosen = list[(idx + seed) % list.length];
    usedIds.add(chosen.id);
    return scaleFoodToSlot(chosen, slot, params.dailyCalories * share);
  });
}

export interface DayWorkoutTemplate {
  dayOfWeek: string;
  title: string;
  focusArea: string;
  isRestDay: boolean;
  warmup: string[];
  cooldown: string[];
  exercisesList: ScheduledWorkoutExercise[];
}

export function buildWeeklyWorkoutSchedule(params: {
  gymAvailable: boolean;
  exerciseExperience: string;
  fitnessGoal: string;
  mobilityLimitations: string;
}): DayWorkoutTemplate[] {
  const isBeginner = params.exerciseExperience === 'beginner';
  const hasMobilityLimit = params.mobilityLimitations.trim().length > 0;
  const sets = isBeginner ? 3 : 4;
  const reps = params.fitnessGoal === 'strength_improvement' && !isBeginner ? '6-8' : '10-12';
  const rest = isBeginner ? 60 : 75;

  const standardWarmup = [
    '3 min brisk marching or light cycling',
    '10 arm circles forward & backward',
    '10 bodyweight hip hinges & gentle torso twists',
  ];
  const standardCooldown = [
    '3 min slow nasal breathing walk',
    '30 sec chest doorway stretch & upper back stretch',
    '30 sec hamstring & calf stretch per side',
  ];

  if (hasMobilityLimit) {
    return [
      {
        dayOfWeek: 'monday',
        title: 'Gentle Upper Body & Core',
        focusArea: 'Upper Body · Joint-Friendly',
        isRestDay: false,
        warmup: standardWarmup,
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'push-ups', name: 'Push-ups', bodyPart: 'chest', sets: 2, reps: '8-10 (Incline)', restSeconds: 75, completed: false },
          { exerciseSlug: 'dumbbell-row', name: 'Dumbbell Row', bodyPart: 'back', sets: 2, reps: '10', restSeconds: 75, completed: false },
          { exerciseSlug: 'dead-bug', name: 'Dead Bug', bodyPart: 'core', sets: 2, reps: '8 per side', restSeconds: 60, completed: false },
        ],
      },
      {
        dayOfWeek: 'tuesday',
        title: 'Low-Impact Walking & Mobility',
        focusArea: 'Cardio · Gentle Movement',
        isRestDay: false,
        warmup: ['2 min ankle & hip circles'],
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'walking', name: 'Brisk Walking', bodyPart: 'cardio', sets: 1, reps: '20 min gentle pace', restSeconds: 0, completed: false },
        ],
      },
      {
        dayOfWeek: 'wednesday',
        title: 'Active Recovery & Stretching',
        focusArea: 'Recovery',
        isRestDay: true,
        warmup: ['Light breathing & posture reset'],
        cooldown: ['Gentle seated neck and shoulder stretches'],
        exercisesList: [],
      },
      {
        dayOfWeek: 'thursday',
        title: 'Supported Lower Body & Posture',
        focusArea: 'Legs & Back · Modified',
        isRestDay: false,
        warmup: standardWarmup,
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'squats', name: 'Squats', bodyPart: 'legs', sets: 2, reps: '8-10 (Chair Box)', restSeconds: 75, completed: false },
          { exerciseSlug: 'back-extensions', name: 'Back Extensions', bodyPart: 'back', sets: 2, reps: '10', restSeconds: 60, completed: false },
          { exerciseSlug: 'plank', name: 'Forearm Plank', bodyPart: 'core', sets: 2, reps: '20-30 sec', restSeconds: 60, completed: false },
        ],
      },
      {
        dayOfWeek: 'friday',
        title: 'Seated Cycling or Pool Mobility',
        focusArea: 'Cardio · Zero Impact',
        isRestDay: false,
        warmup: ['3 min easy pedal spin'],
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'cycling', name: 'Stationary or Road Cycling', bodyPart: 'cardio', sets: 1, reps: '20 min easy spin', restSeconds: 0, completed: false },
        ],
      },
      {
        dayOfWeek: 'saturday',
        title: 'Upper Arms & Core Stability',
        focusArea: 'Shoulders, Arms & Core',
        isRestDay: false,
        warmup: standardWarmup,
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'lateral-raises', name: 'Lateral Raises', bodyPart: 'shoulders', sets: 2, reps: '10-12', restSeconds: 60, completed: false },
          { exerciseSlug: 'hammer-curls', name: 'Hammer Curls', bodyPart: 'biceps', sets: 2, reps: '10', restSeconds: 60, completed: false },
          { exerciseSlug: 'dead-bug', name: 'Dead Bug', bodyPart: 'core', sets: 2, reps: '8 per side', restSeconds: 60, completed: false },
        ],
      },
      {
        dayOfWeek: 'sunday',
        title: 'Rest & Sleep Recovery',
        focusArea: 'Rest Day',
        isRestDay: true,
        warmup: [],
        cooldown: [],
        exercisesList: [],
      },
    ];
  }

  if (params.gymAvailable) {
    return [
      {
        dayOfWeek: 'monday',
        title: 'Chest & Triceps Strength',
        focusArea: 'Chest · Triceps',
        isRestDay: false,
        warmup: standardWarmup,
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'bench-press', name: 'Bench Press', bodyPart: 'chest', sets, reps, restSeconds: rest, completed: false },
          { exerciseSlug: 'incline-dumbbell-press', name: 'Incline Dumbbell Press', bodyPart: 'chest', sets: 3, reps: '10-12', restSeconds: 60, completed: false },
          { exerciseSlug: 'cable-crossover', name: 'Cable Crossover', bodyPart: 'chest', sets: 3, reps: '12-15', restSeconds: 60, completed: false },
          { exerciseSlug: 'triceps-pushdowns', name: 'Triceps Pushdowns', bodyPart: 'triceps', sets: 3, reps: '12-15', restSeconds: 45, completed: false },
          { exerciseSlug: 'overhead-extensions', name: 'Overhead Triceps Extensions', bodyPart: 'triceps', sets: 3, reps: '10-12', restSeconds: 60, completed: false },
        ],
      },
      {
        dayOfWeek: 'tuesday',
        title: 'Back & Biceps Pull',
        focusArea: 'Back · Biceps',
        isRestDay: false,
        warmup: standardWarmup,
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'lat-pulldown', name: 'Lat Pulldown', bodyPart: 'back', sets, reps: '10-12', restSeconds: rest, completed: false },
          { exerciseSlug: 'seated-cable-row', name: 'Seated Cable Row', bodyPart: 'back', sets: 3, reps: '10-12', restSeconds: 60, completed: false },
          { exerciseSlug: 'dumbbell-row', name: 'Dumbbell Row', bodyPart: 'back', sets: 3, reps: '10 per side', restSeconds: 60, completed: false },
          { exerciseSlug: 'barbell-curls', name: 'Barbell Curls', bodyPart: 'biceps', sets: 3, reps: '10', restSeconds: 45, completed: false },
          { exerciseSlug: 'hammer-curls', name: 'Hammer Curls', bodyPart: 'biceps', sets: 3, reps: '12', restSeconds: 45, completed: false },
        ],
      },
      {
        dayOfWeek: 'wednesday',
        title: 'Active Recovery & Zone 2 Walk',
        focusArea: 'Recovery · Cardio',
        isRestDay: true,
        warmup: ['5 min slow mobility'],
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'walking', name: 'Brisk Walking', bodyPart: 'cardio', sets: 1, reps: '30 min', restSeconds: 0, completed: false },
        ],
      },
      {
        dayOfWeek: 'thursday',
        title: 'Legs & Lower Power',
        focusArea: 'Legs · Core',
        isRestDay: false,
        warmup: standardWarmup,
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'squats', name: 'Squats', bodyPart: 'legs', sets, reps, restSeconds: 90, completed: false },
          { exerciseSlug: 'leg-press', name: 'Leg Press', bodyPart: 'legs', sets: 3, reps: '10-12', restSeconds: 75, completed: false },
          { exerciseSlug: 'leg-curls', name: 'Leg Curls', bodyPart: 'legs', sets: 3, reps: '12', restSeconds: 60, completed: false },
          { exerciseSlug: 'calf-raises', name: 'Calf Raises', bodyPart: 'legs', sets: 3, reps: '15-20', restSeconds: 45, completed: false },
          { exerciseSlug: 'plank', name: 'Forearm Plank', bodyPart: 'core', sets: 3, reps: '40 sec', restSeconds: 45, completed: false },
        ],
      },
      {
        dayOfWeek: 'friday',
        title: 'Shoulders & Core Sculpt',
        focusArea: 'Shoulders · Core',
        isRestDay: false,
        warmup: standardWarmup,
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'shoulder-press', name: 'Overhead Shoulder Press', bodyPart: 'shoulders', sets, reps: '8-12', restSeconds: 75, completed: false },
          { exerciseSlug: 'lateral-raises', name: 'Lateral Raises', bodyPart: 'shoulders', sets: 3, reps: '12-15', restSeconds: 45, completed: false },
          { exerciseSlug: 'rear-delt-fly', name: 'Rear Delt Fly', bodyPart: 'shoulders', sets: 3, reps: '12-15', restSeconds: 45, completed: false },
          { exerciseSlug: 'dead-bug', name: 'Dead Bug', bodyPart: 'core', sets: 3, reps: '10 per side', restSeconds: 45, completed: false },
          { exerciseSlug: 'leg-raises', name: 'Lying Leg Raises', bodyPart: 'core', sets: 3, reps: '10-12', restSeconds: 45, completed: false },
        ],
      },
      {
        dayOfWeek: 'saturday',
        title: 'Cardio Conditioning & Full Mobility',
        focusArea: 'Cardio · Endurance',
        isRestDay: false,
        warmup: standardWarmup,
        cooldown: standardCooldown,
        exercisesList: [
          { exerciseSlug: 'cycling', name: 'Stationary or Road Cycling', bodyPart: 'cardio', sets: 1, reps: '30 min steady', restSeconds: 0, completed: false },
          { exerciseSlug: 'back-extensions', name: 'Back Extensions', bodyPart: 'back', sets: 3, reps: '12', restSeconds: 45, completed: false },
        ],
      },
      {
        dayOfWeek: 'sunday',
        title: 'Full Muscle Recovery Day',
        focusArea: 'Rest Day',
        isRestDay: true,
        warmup: [],
        cooldown: [],
        exercisesList: [],
      },
    ];
  }

  // Home / minimal equipment schedule
  return [
    {
      dayOfWeek: 'monday',
      title: 'Home Push: Chest, Shoulders & Triceps',
      focusArea: 'Upper Push',
      isRestDay: false,
      warmup: standardWarmup,
      cooldown: standardCooldown,
      exercisesList: [
        { exerciseSlug: 'push-ups', name: 'Push-ups', bodyPart: 'chest', sets, reps: '10-15', restSeconds: 60, completed: false },
        { exerciseSlug: 'shoulder-press', name: 'Overhead Shoulder Press', bodyPart: 'shoulders', sets: 3, reps: '10-12', restSeconds: 60, completed: false },
        { exerciseSlug: 'lateral-raises', name: 'Lateral Raises', bodyPart: 'shoulders', sets: 3, reps: '12-15', restSeconds: 45, completed: false },
        { exerciseSlug: 'close-grip-push-ups', name: 'Close-Grip Push-ups', bodyPart: 'triceps', sets: 3, reps: '8-12', restSeconds: 60, completed: false },
      ],
    },
    {
      dayOfWeek: 'tuesday',
      title: 'Home Legs & Glutes',
      focusArea: 'Lower Body',
      isRestDay: false,
      warmup: standardWarmup,
      cooldown: standardCooldown,
      exercisesList: [
        { exerciseSlug: 'squats', name: 'Squats', bodyPart: 'legs', sets, reps: '12-15', restSeconds: 60, completed: false },
        { exerciseSlug: 'lunges', name: 'Lunges', bodyPart: 'legs', sets: 3, reps: '10 per leg', restSeconds: 60, completed: false },
        { exerciseSlug: 'calf-raises', name: 'Calf Raises', bodyPart: 'legs', sets: 3, reps: '15-20', restSeconds: 45, completed: false },
        { exerciseSlug: 'plank', name: 'Forearm Plank', bodyPart: 'core', sets: 3, reps: '30-45 sec', restSeconds: 45, completed: false },
      ],
    },
    {
      dayOfWeek: 'wednesday',
      title: 'Active Recovery Walk',
      focusArea: 'Recovery',
      isRestDay: true,
      warmup: ['3 min gentle joint rotation'],
      cooldown: standardCooldown,
      exercisesList: [
        { exerciseSlug: 'walking', name: 'Brisk Walking', bodyPart: 'cardio', sets: 1, reps: '25 min', restSeconds: 0, completed: false },
      ],
    },
    {
      dayOfWeek: 'thursday',
      title: 'Home Pull: Back, Biceps & Posture',
      focusArea: 'Upper Pull',
      isRestDay: false,
      warmup: standardWarmup,
      cooldown: standardCooldown,
      exercisesList: [
        { exerciseSlug: 'dumbbell-row', name: 'Dumbbell Row', bodyPart: 'back', sets, reps: '10-12 per side', restSeconds: 60, completed: false },
        { exerciseSlug: 'back-extensions', name: 'Back Extensions', bodyPart: 'back', sets: 3, reps: '12-15', restSeconds: 45, completed: false },
        { exerciseSlug: 'rear-delt-fly', name: 'Rear Delt Fly', bodyPart: 'shoulders', sets: 3, reps: '12-15', restSeconds: 45, completed: false },
        { exerciseSlug: 'dumbbell-curls', name: 'Dumbbell Curls', bodyPart: 'biceps', sets: 3, reps: '10-12', restSeconds: 45, completed: false },
      ],
    },
    {
      dayOfWeek: 'friday',
      title: 'Core Stability & Brisk Cardio',
      focusArea: 'Core · Cardio',
      isRestDay: false,
      warmup: standardWarmup,
      cooldown: standardCooldown,
      exercisesList: [
        { exerciseSlug: 'jogging', name: 'Steady-State Jogging', bodyPart: 'cardio', sets: 1, reps: '20-25 min', restSeconds: 0, completed: false },
        { exerciseSlug: 'dead-bug', name: 'Dead Bug', bodyPart: 'core', sets: 3, reps: '10 per side', restSeconds: 45, completed: false },
        { exerciseSlug: 'crunches', name: 'Crunches', bodyPart: 'core', sets: 3, reps: '15', restSeconds: 45, completed: false },
      ],
    },
    {
      dayOfWeek: 'saturday',
      title: 'Full-Body Metabolic Circuit',
      focusArea: 'Full Body',
      isRestDay: false,
      warmup: standardWarmup,
      cooldown: standardCooldown,
      exercisesList: [
        { exerciseSlug: 'squats', name: 'Squats', bodyPart: 'legs', sets: 3, reps: '12', restSeconds: 45, completed: false },
        { exerciseSlug: 'push-ups', name: 'Push-ups', bodyPart: 'chest', sets: 3, reps: '10-12', restSeconds: 45, completed: false },
        { exerciseSlug: 'hammer-curls', name: 'Hammer Curls', bodyPart: 'biceps', sets: 3, reps: '12', restSeconds: 45, completed: false },
        { exerciseSlug: 'overhead-extensions', name: 'Overhead Triceps Extensions', bodyPart: 'triceps', sets: 3, reps: '12', restSeconds: 45, completed: false },
      ],
    },
    {
      dayOfWeek: 'sunday',
      title: 'Rest & Recovery Day',
      focusArea: 'Rest Day',
      isRestDay: true,
      warmup: [],
      cooldown: [],
      exercisesList: [],
    },
  ];
}

export interface ExerciseProgressionAdvice {
  exerciseSlug: string;
  recommendation: string;
  nextTargetWeightKg: number | null;
  status: 'progress' | 'maintain' | 'deload' | 'baseline';
  lastSessionDate: string | null;
  lastMaxWeightKg: number | null;
  lastTotalVolumeKg: number | null;
}

export function computeExerciseProgressionSuggestion(params: {
  exerciseSlug: string;
  exerciseName: string;
  bodyPart: string;
  targetReps: string;
  recentLogs: Array<{
    sessionDate: string;
    setsData: Array<{ reps: number; weightKg: number }>;
    maxWeightKg: number;
    totalVolumeKg: number;
    rpe: number;
  }>;
}): ExerciseProgressionAdvice {
  if (!params.recentLogs.length) {
    return {
      exerciseSlug: params.exerciseSlug,
      recommendation: `Baseline session: Choose a controlled weight where you can complete ${params.targetReps} clean reps with 2–3 reps in reserve.`,
      nextTargetWeightKg: null,
      status: 'baseline',
      lastSessionDate: null,
      lastMaxWeightKg: null,
      lastTotalVolumeKg: null,
    };
  }

  const latest = params.recentLogs[0];
  const avgReps =
    latest.setsData.length > 0
      ? latest.setsData.reduce((s, st) => s + st.reps, 0) / latest.setsData.length
      : 0;
  const maxWeight = latest.maxWeightKg;

  // Parse upper bound of target reps like "10-12" or "12"
  const repMatches = params.targetReps.match(/\d+/g);
  const topTargetRep = repMatches ? Number(repMatches[repMatches.length - 1]) : 12;

  if (latest.rpe >= 9.3) {
    return {
      exerciseSlug: params.exerciseSlug,
      recommendation: `High exertion recorded (RPE ${latest.rpe}). Keep ${maxWeight > 0 ? `${maxWeight} kg` : 'current difficulty'} or take an extra recovery day before progressing.`,
      nextTargetWeightKg: maxWeight > 0 ? maxWeight : null,
      status: 'deload',
      lastSessionDate: latest.sessionDate,
      lastMaxWeightKg: maxWeight,
      lastTotalVolumeKg: latest.totalVolumeKg,
    };
  }

  const incrementKg = params.bodyPart === 'legs' || params.bodyPart === 'back' || params.bodyPart === 'chest' ? 2.5 : 1.25;

  if (avgReps >= topTargetRep && latest.rpe <= 8.5) {
    if (maxWeight > 0) {
      const nextWeight = Number((maxWeight + incrementKg).toFixed(2));
      return {
        exerciseSlug: params.exerciseSlug,
        recommendation: `Ready for gradual progression: You completed ~${Math.round(avgReps)} reps at ${maxWeight} kg (RPE ${latest.rpe}). Try ${nextWeight} kg (+${incrementKg} kg) next session.`,
        nextTargetWeightKg: nextWeight,
        status: 'progress',
        lastSessionDate: latest.sessionDate,
        lastMaxWeightKg: maxWeight,
        lastTotalVolumeKg: latest.totalVolumeKg,
      };
    }
    return {
      exerciseSlug: params.exerciseSlug,
      recommendation: `Bodyweight progression ready: Add +1 to +2 clean reps per set or slow the lowering phase to 3 seconds next session.`,
      nextTargetWeightKg: null,
      status: 'progress',
      lastSessionDate: latest.sessionDate,
      lastMaxWeightKg: maxWeight,
      lastTotalVolumeKg: latest.totalVolumeKg,
    };
  }

  return {
    exerciseSlug: params.exerciseSlug,
    recommendation: `Steady consolidation: Maintain ${maxWeight > 0 ? `${maxWeight} kg` : 'this movement'} and aim for +1 rep per set until you reach ${topTargetRep} reps cleanly.`,
    nextTargetWeightKg: maxWeight > 0 ? maxWeight : null,
    status: 'maintain',
    lastSessionDate: latest.sessionDate,
    lastMaxWeightKg: maxWeight,
    lastTotalVolumeKg: latest.totalVolumeKg,
  };
}

export interface RecoveryStatusSummary {
  status: 'fresh' | 'moderate_load' | 'needs_recovery';
  sessionsLast7Days: number;
  avgRpe7d: number | null;
  guidance: string;
}

export function computeRecoveryStatus(params: {
  sessionDates7d: string[];
  recentRpes: number[];
  latestSleepHours: number | null;
}): RecoveryStatusSummary {
  const uniqueDays = new Set(params.sessionDates7d).size;
  const avgRpe =
    params.recentRpes.length > 0
      ? Number((params.recentRpes.reduce((s, r) => s + r, 0) / params.recentRpes.length).toFixed(1))
      : null;

  if (uniqueDays >= 5 || (avgRpe !== null && avgRpe >= 9.0) || (params.latestSleepHours !== null && params.latestSleepHours < 6.0 && uniqueDays >= 3)) {
    return {
      status: 'needs_recovery',
      sessionsLast7Days: uniqueDays,
      avgRpe7d: avgRpe,
      guidance:
        'High recent training load or low sleep detected. Schedule an active recovery walk, mobility stretching, and 7.5+ hours sleep before your next heavy session.',
    };
  }

  if (uniqueDays >= 3) {
    return {
      status: 'moderate_load',
      sessionsLast7Days: uniqueDays,
      avgRpe7d: avgRpe,
      guidance:
        'Balanced training cadence this week. Keep 1–2 rest days spaced between heavy muscle groups for steady adaptation.',
    };
  }

  return {
    status: 'fresh',
    sessionsLast7Days: uniqueDays,
    avgRpe7d: avgRpe,
    guidance:
      'Recovery readiness is high. Focus on progressive technique and hitting your daily protein and hydration targets.',
  };
}

