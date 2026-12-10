import type { LanguageCode } from '../shared/languages.ts';
export type { LanguageCode };

export type ThemePreference = 'system' | 'light' | 'dark';

export type PageRoute =
  | 'landing'
  | 'auth'
  | 'onboarding'
  | 'dashboard'
  | 'nutrition'
  | 'food-scanner'
  | 'protein'
  | 'foods'
  | 'macros'
  | 'workouts'
  | 'exercises'
  | 'hydration'
  | 'walking'
  | 'assistant'
  | 'reports'
  | 'notifications'
  | 'memory'
  | 'profile'
  | 'privacy';

export interface UserPreferencesInfo {
  preferredUnits: string;
  preferredLanguage: LanguageCode;
  themePreference: ThemePreference;
  personalizationEnabled: boolean;
  timezone: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  aiMemoryNotes: string[];
  preferredRecipeIds: number[];
  voiceEnabled: boolean;
}

export interface UserInfo {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: string;
  emailVerified: boolean;
  authProvider: string;
}

export interface HealthProfile {
  id: number;
  userId: number;
  age: number;
  dateOfBirth: string;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  biologicalSex: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  country: string;
  location: string;
  climateZone: 'cool' | 'moderate' | 'warm' | 'hot_humid';
  dietaryPreference: 'vegetarian' | 'vegan' | 'eggetarian' | 'non_vegetarian';
  activityLevel: 'sedentary' | 'lightly_active' | 'moderately_active' | 'very_active' | 'athlete';
  exerciseExperience: 'beginner' | 'intermediate' | 'advanced';
  gymAvailable: boolean;
  availableEquipment: string[];
  sleepTargetHours: number;
  bedtime: string;
  wakeTime: string;
  fitnessGoal:
    | 'weight_gain'
    | 'weight_loss'
    | 'muscle_building'
    | 'fat_loss'
    | 'strength_improvement'
    | 'general_fitness'
    | 'maintaining_weight';
  medicalConditions: string[];
  fluidRestrictionMl: number | null;
  medications: string;
  mobilityLimitations: string;
  onboardingCompleted: boolean;
}

export interface UserGoals {
  id: number;
  userId: number;
  dailyCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  waterTargetMl: number;
  stepTarget: number;
  activeMinutesTarget: number;
  formulaNotes: string;
}

export interface AllergyItem {
  id?: number;
  substance: string;
  kind: 'allergy' | 'intolerance';
}

export interface MealIngredient {
  name: string;
  quantity: number;
  unit: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface Micronutrients {
  ironMg: number;
  calciumMg: number;
  vitaminCMg: number;
  potassiumMg: number;
}

export interface MealItemRecord {
  id: number;
  mealPlanId: number;
  slot: 'breakfast' | 'mid_morning_snack' | 'lunch' | 'evening_snack' | 'dinner';
  foodId: number | null;
  foodName: string;
  servings: number;
  ingredients: MealIngredient[];
  cookingInstructions: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  micronutrients: Micronutrients;
  estimatedCostInr: number;
  completed: boolean;
  isFavorite: boolean;
}

export interface FoodRecord {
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
  ingredients: MealIngredient[];
}

export interface ExerciseRecord {
  id: number;
  slug: string;
  name: string;
  bodyPart: 'chest' | 'back' | 'biceps' | 'triceps' | 'shoulders' | 'legs' | 'core' | 'cardio';
  targetMuscle: string;
  equipment: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  startingPosition: string;
  steps: string[];
  defaultSets: number;
  defaultReps: string;
  restSeconds: number;
  commonMistakes: string[];
  safetyPrecautions: string[];
  variations: {
    beginner: string;
    intermediate: string;
    advanced: string;
  };
}

export interface ScheduledWorkoutExercise {
  exerciseSlug: string;
  name: string;
  bodyPart: string;
  sets: number;
  reps: string;
  restSeconds: number;
  completed: boolean;
}

export interface WorkoutPlanDay {
  id: number;
  dayOfWeek: string;
  title: string;
  focusArea: string;
  isRestDay: boolean;
  warmup: string[];
  cooldown: string[];
  exercisesList: ScheduledWorkoutExercise[];
}

export interface NotificationItem {
  id: number;
  kind: 'meal' | 'water' | 'walking' | 'workout' | 'sleep' | 'weekly_summary';
  title: string;
  scheduledTime: string;
  enabled: boolean;
  channel: string;
  snoozedUntil?: string | null;
}

export interface ChatMessageRecord {
  id: number;
  role: 'user' | 'assistant';
  agentName: string;
  content: string;
  structuredMeta?: {
    routedAgents?: string[];
    safetyFlags?: string[];
    medicalEscalation?: boolean;
    suggestedFollowUps?: string[];
    actionHint?: string;
    languageUsed?: LanguageCode;
  } | null;
  createdAt: string;
}

export interface ProteinFoodRecord {
  id: number;
  slug: string;
  name: string;
  category: 'vegetarian' | 'non_vegetarian';
  dietType: 'vegan' | 'vegetarian' | 'eggetarian' | 'non_vegetarian';
  stateLabel: 'raw' | 'dry' | 'cooked';
  servingSizeG: number;
  proteinPer100g: number;
  caloriesPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  vitaminsMinerals: string[];
  estimatedPriceInr: number;
  priceUnitLabel: string;
  isAffordableIndian: boolean;
  proteinCompleteness: string;
  benefitsSummary: string;
  muscleSupportNote: string;
  weightGoalFit: string;
  allergiesAndRestrictions: string;
  sourceLabel: string;
}

export interface RecipeIngredientDetail {
  name: string;
  state: 'raw' | 'dry' | 'cooked' | 'liquid' | 'spice';
  quantity: number;
  unit: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  estimatedCostInr: number;
  category: string;
}

export interface ProteinRecipeRecord {
  id: number;
  userId: number | null;
  slug: string;
  name: string;
  imageUrl: string;
  cuisine: string;
  mealSlot: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  dietType: 'vegan' | 'vegetarian' | 'eggetarian' | 'non_vegetarian';
  goalTags: string[];
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  cookingTemp: string;
  ingredients: RecipeIngredientDetail[];
  steps: string[];
  ingredientBenefits: string;
  ingredientLimitations: string;
  storageInstructions: string;
  safetyPrecautions: string;
  caloriesPerServing: number;
  proteinPerServing: number;
  carbsPerServing: number;
  fatPerServing: number;
  fiberPerServing: number;
  estimatedCostInr: number;
  sourceLabel: string;
  createdAt: string;
}

export interface WeeklyProteinMealSlot {
  slot: 'Breakfast' | 'Lunch' | 'Evening Snack' | 'Dinner';
  recipeId: number;
  recipeName: string;
  proteinG: number;
  calories: number;
  estimatedCostInr: number;
}

export interface WeeklyProteinDay {
  day: string;
  meals: WeeklyProteinMealSlot[];
  totalProteinG: number;
  totalCalories: number;
  totalCostInr: number;
}

export interface WeeklyProteinPlanRecord {
  id: number;
  userId: number;
  weekStartDate: string;
  days: WeeklyProteinDay[];
  createdAt: string;
}

export interface ShoppingListItemRecord {
  id: number;
  userId: number;
  weeklyPlanId: number | null;
  ingredientName: string;
  quantityText: string;
  category: string;
  estimatedPriceInr: number;
  purchased: boolean;
  createdAt: string;
}

export interface ScannedFoodItem {
  id: string;
  name: string;
  state: 'raw' | 'dry' | 'cooked' | 'liquid' | 'spice';
  quantity: number;
  unit: 'g' | 'ml';
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  confidence: 'high' | 'medium' | 'low';
  verificationSource: string;
}

export interface FoodScanRecord {
  id: number;
  userId: number;
  mealName: string;
  imageDataUrl: string;
  detectedItems: ScannedFoodItem[];
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  totalFiberG: number;
  uncertaintyNote: string;
  overallConfidence: 'high' | 'medium' | 'low';
  loggedSlot: string | null;
  loggedToMealItemId: number | null;
  createdAt: string;
}

export interface LoggedExerciseSet {
  setNumber: number;
  reps: number;
  weightKg: number;
}

export interface ExerciseSetLogRecord {
  id: number;
  userId: number;
  sessionDate: string;
  exerciseSlug: string;
  exerciseName: string;
  bodyPart: string;
  setsData: LoggedExerciseSet[];
  totalVolumeKg: number;
  maxWeightKg: number;
  rpe: number;
  notes: string;
  createdAt: string;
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

export interface RecoveryStatusSummary {
  status: 'fresh' | 'moderate_load' | 'needs_recovery';
  sessionsLast7Days: number;
  avgRpe7d: number | null;
  guidance: string;
}

export interface PostureAnalysisResult {
  overallAlignment: 'good' | 'needs_adjustment' | 'stop_and_reset';
  observedJointPositions: string[];
  corrections: string[];
  safetyTip: string;
  uncertaintyNote: string;
}

export interface BodyMeasurementRecord {
  id: number;
  userId: number;
  measureDate: string;
  waistCm: number | null;
  chestCm: number | null;
  hipsCm: number | null;
  armCm: number | null;
  thighCm: number | null;
  neckCm: number | null;
  bodyFatPct: number | null;
  notes: string;
  createdAt: string;
}

export interface LabMarkerItem {
  name: string;
  observedValue: string;
  referenceRange: string;
  status: 'within_range' | 'borderline' | 'out_of_range' | 'unclear';
  plainMeaning: string;
}

export interface LabReportRecord {
  id: number;
  userId: number;
  title: string;
  reportDate: string;
  language: LanguageCode;
  plainSummary: string;
  markers: LabMarkerItem[];
  warningSigns: string[];
  doctorQuestions: string[];
  safetyDisclaimer: string;
  createdAt: string;
}

export interface AiMemoryRecord {
  id: number;
  userId: number;
  category:
    | 'food_preference'
    | 'recipe_preference'
    | 'fitness_goal'
    | 'workout_history'
    | 'nutrition_note'
    | 'wellness';
  content: string;
  source: 'user' | 'ai_learned';
  createdAt: string;
  updatedAt: string;
}

