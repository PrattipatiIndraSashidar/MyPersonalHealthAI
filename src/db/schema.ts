import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface MealIngredientItem {
  name: string;
  quantity: number;
  unit: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface MicronutrientSummary {
  ironMg: number;
  calciumMg: number;
  vitaminCMg: number;
  potassiumMg: number;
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

export interface ExerciseVariations {
  beginner: string;
  intermediate: string;
  advanced: string;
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

export interface ScannedFoodItemDetail {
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

export interface LoggedExerciseSetDetail {
  setNumber: number;
  reps: number;
  weightKg: number;
}

export interface LabMarkerDetail {
  name: string;
  observedValue: string;
  referenceRange: string;
  status: 'within_range' | 'borderline' | 'out_of_range' | 'unclear';
  plainMeaning: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull().default('member'),
  authProvider: text('auth_provider').notNull().default('google'),
  passwordHash: text('password_hash'),
  emailVerified: boolean('email_verified').notNull().default(false),
  verificationCodeHash: text('verification_code_hash'),
  verificationExpiresAt: timestamp('verification_expires_at'),
  resetTokenHash: text('reset_token_hash'),
  resetExpiresAt: timestamp('reset_expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const healthProfiles = pgTable('user_health_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  age: integer('age').notNull().default(28),
  dateOfBirth: text('date_of_birth').notNull().default('1998-05-14'),
  heightCm: real('height_cm').notNull().default(170),
  currentWeightKg: real('current_weight_kg').notNull().default(70),
  targetWeightKg: real('target_weight_kg').notNull().default(66),
  biologicalSex: text('biological_sex').notNull().default('male'),
  country: text('country').notNull().default('India'),
  location: text('location').notNull().default('Bengaluru'),
  climateZone: text('climate_zone').notNull().default('warm'),
  dietaryPreference: text('dietary_preference').notNull().default('vegetarian'),
  activityLevel: text('activity_level').notNull().default('moderately_active'),
  exerciseExperience: text('exercise_experience').notNull().default('beginner'),
  gymAvailable: boolean('gym_available').notNull().default(false),
  availableEquipment: jsonb('available_equipment').$type<string[]>().notNull().default([]),
  sleepTargetHours: real('sleep_target_hours').notNull().default(7.5),
  bedtime: text('bedtime').notNull().default('22:30'),
  wakeTime: text('wake_time').notNull().default('06:30'),
  fitnessGoal: text('fitness_goal').notNull().default('general_fitness'),
  medicalConditions: jsonb('medical_conditions').$type<string[]>().notNull().default([]),
  fluidRestrictionMl: integer('fluid_restriction_ml'),
  medications: text('medications').notNull().default(''),
  mobilityLimitations: text('mobility_limitations').notNull().default(''),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userGoals = pgTable('user_goals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  dailyCalories: integer('daily_calories').notNull(),
  proteinG: integer('protein_g').notNull(),
  carbsG: integer('carbs_g').notNull(),
  fatG: integer('fat_g').notNull(),
  fiberG: integer('fiber_g').notNull(),
  waterTargetMl: integer('water_target_ml').notNull(),
  stepTarget: integer('step_target').notNull(),
  activeMinutesTarget: integer('active_minutes_target').notNull(),
  formulaNotes: text('formula_notes').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const allergies = pgTable(
  'allergies',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    substance: text('substance').notNull(),
    kind: text('kind').notNull().default('allergy'),
    severity: text('severity').notNull().default('moderate'),
  },
  (table) => [index('allergies_user_idx').on(table.userId)]
);

export const dietaryPreferences = pgTable(
  'dietary_preferences',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    preferenceKey: text('preference_key').notNull(),
    preferenceValue: text('preference_value').notNull(),
  },
  (table) => [index('diet_prefs_user_idx').on(table.userId)]
);

export const foods = pgTable(
  'food_database',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    cuisine: text('cuisine').notNull().default('Indian'),
    category: text('category').notNull().default('lunch'),
    dietType: text('diet_type').notNull().default('vegetarian'),
    servingSizeG: real('serving_size_g').notNull().default(100),
    servingUnit: text('serving_unit').notNull().default('g'),
    calories: real('calories').notNull(),
    proteinG: real('protein_g').notNull(),
    carbsG: real('carbs_g').notNull(),
    fatG: real('fat_g').notNull(),
    fiberG: real('fiber_g').notNull(),
    ironMg: real('iron_mg').notNull().default(0),
    calciumMg: real('calcium_mg').notNull().default(0),
    vitaminCMg: real('vitamin_c_mg').notNull().default(0),
    potassiumMg: real('potassium_mg').notNull().default(0),
    estimatedCostInr: integer('estimated_cost_inr').notNull().default(35),
    allergens: jsonb('allergens').$type<string[]>().notNull().default([]),
    sourceLabel: text('source_label').notNull().default('IFCT 2017 / USDA Verified'),
    cookingInstructions: text('cooking_instructions').notNull().default(''),
    isFavorite: boolean('is_favorite').notNull().default(false),
  },
  (table) => [index('foods_cuisine_diet_idx').on(table.cuisine, table.dietType)]
);

export const foodIngredients = pgTable(
  'food_ingredients',
  {
    id: serial('id').primaryKey(),
    foodId: integer('food_id')
      .references(() => foods.id, { onDelete: 'cascade' })
      .notNull(),
    ingredientName: text('ingredient_name').notNull(),
    quantity: real('quantity').notNull(),
    unit: text('unit').notNull().default('g'),
    calories: real('calories').notNull(),
    proteinG: real('protein_g').notNull(),
    carbsG: real('carbs_g').notNull(),
    fatG: real('fat_g').notNull(),
    fiberG: real('fiber_g').notNull(),
  },
  (table) => [index('food_ingredients_food_idx').on(table.foodId)]
);

export const mealPlans = pgTable(
  'meal_plans',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    planDate: text('plan_date').notNull(),
    totalCalories: real('total_calories').notNull().default(0),
    totalProteinG: real('total_protein_g').notNull().default(0),
    totalCarbsG: real('total_carbs_g').notNull().default(0),
    totalFatG: real('total_fat_g').notNull().default(0),
    totalFiberG: real('total_fiber_g').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('meal_plans_user_date_idx').on(table.userId, table.planDate)]
);

export const mealItems = pgTable(
  'meal_items',
  {
    id: serial('id').primaryKey(),
    mealPlanId: integer('meal_plan_id')
      .references(() => mealPlans.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    slot: text('slot').notNull(),
    foodId: integer('food_id').references(() => foods.id, { onDelete: 'set null' }),
    foodName: text('food_name').notNull(),
    servings: real('servings').notNull().default(1),
    ingredients: jsonb('ingredients').$type<MealIngredientItem[]>().notNull().default([]),
    cookingInstructions: text('cooking_instructions').notNull().default(''),
    calories: real('calories').notNull(),
    proteinG: real('protein_g').notNull(),
    carbsG: real('carbs_g').notNull(),
    fatG: real('fat_g').notNull(),
    fiberG: real('fiber_g').notNull(),
    micronutrients: jsonb('micronutrients').$type<MicronutrientSummary>().notNull(),
    estimatedCostInr: integer('estimated_cost_inr').notNull().default(40),
    completed: boolean('completed').notNull().default(false),
    isFavorite: boolean('is_favorite').notNull().default(false),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('meal_items_plan_idx').on(table.mealPlanId)]
);

export const nutritionalRecords = pgTable(
  'nutritional_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    recordDate: text('record_date').notNull(),
    calories: real('calories').notNull().default(0),
    proteinG: real('protein_g').notNull().default(0),
    carbsG: real('carbs_g').notNull().default(0),
    fatG: real('fat_g').notNull().default(0),
    fiberG: real('fiber_g').notNull().default(0),
    weightKg: real('weight_kg'),
  },
  (table) => [index('nutritional_records_user_date_idx').on(table.userId, table.recordDate)]
);

export const waterIntake = pgTable(
  'water_intake',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    logDate: text('log_date').notNull(),
    amountMl: integer('amount_ml').notNull(),
    note: text('note').notNull().default(''),
    loggedAt: timestamp('logged_at').defaultNow().notNull(),
  },
  (table) => [index('water_user_date_idx').on(table.userId, table.logDate)]
);

export const exercises = pgTable(
  'exercises',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    bodyPart: text('body_part').notNull(),
    targetMuscle: text('target_muscle').notNull(),
    equipment: text('equipment').notNull(),
    difficulty: text('difficulty').notNull(),
    startingPosition: text('starting_position').notNull(),
    steps: jsonb('steps').$type<string[]>().notNull().default([]),
    defaultSets: integer('default_sets').notNull().default(3),
    defaultReps: text('default_reps').notNull().default('10-12'),
    restSeconds: integer('rest_seconds').notNull().default(60),
    commonMistakes: jsonb('common_mistakes').$type<string[]>().notNull().default([]),
    safetyPrecautions: jsonb('safety_precautions').$type<string[]>().notNull().default([]),
    variations: jsonb('variations').$type<ExerciseVariations>().notNull(),
  },
  (table) => [index('exercises_body_part_idx').on(table.bodyPart)]
);

export const workoutPlans = pgTable(
  'workout_plans',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    dayOfWeek: text('day_of_week').notNull(),
    title: text('title').notNull(),
    focusArea: text('focus_area').notNull(),
    isRestDay: boolean('is_rest_day').notNull().default(false),
    warmup: jsonb('warmup').$type<string[]>().notNull().default([]),
    cooldown: jsonb('cooldown').$type<string[]>().notNull().default([]),
    exercisesList: jsonb('exercises_list').$type<ScheduledWorkoutExercise[]>().notNull().default([]),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('workout_plans_user_day_idx').on(table.userId, table.dayOfWeek)]
);

export const workoutSessions = pgTable(
  'workout_sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    sessionDate: text('session_date').notNull(),
    dayOfWeek: text('day_of_week').notNull(),
    title: text('title').notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(35),
    completed: boolean('completed').notNull().default(false),
    notes: text('notes').notNull().default(''),
    loggedAt: timestamp('logged_at').defaultNow().notNull(),
  },
  (table) => [index('workout_sessions_user_date_idx').on(table.userId, table.sessionDate)]
);

export const walkingActivity = pgTable(
  'walking_activity',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    activityDate: text('activity_date').notNull(),
    steps: integer('steps').notNull().default(0),
    activeMinutes: integer('active_minutes').notNull().default(0),
    distanceKm: real('distance_km').notNull().default(0),
    source: text('source').notNull().default('manual'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('walking_user_date_idx').on(table.userId, table.activityDate)]
);

export const sleepRecords = pgTable(
  'sleep_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    sleepDate: text('sleep_date').notNull(),
    hoursSlept: real('hours_slept').notNull(),
    qualityScore: integer('quality_score').notNull().default(4),
    bedtime: text('bedtime').notNull().default('22:30'),
    wakeTime: text('wake_time').notNull().default('06:30'),
    notes: text('notes').notNull().default(''),
  },
  (table) => [index('sleep_user_date_idx').on(table.userId, table.sleepDate)]
);

export const healthConversations = pgTable(
  'health_conversations',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(),
    agentName: text('agent_name').notNull().default('Main Coordinator'),
    content: text('content').notNull(),
    structuredMeta: jsonb('structured_meta').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('conversations_user_idx').on(table.userId)]
);

export const userPreferences = pgTable('user_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  preferredUnits: text('preferred_units').notNull().default('metric'),
  preferredLanguage: text('preferred_language').notNull().default('en-IN'),
  themePreference: text('theme_preference').notNull().default('system'),
  personalizationEnabled: boolean('personalization_enabled').notNull().default(true),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  quietHoursStart: text('quiet_hours_start').notNull().default('22:30'),
  quietHoursEnd: text('quiet_hours_end').notNull().default('06:30'),
  aiMemoryNotes: jsonb('ai_memory_notes').$type<string[]>().notNull().default([]),
  preferredRecipeIds: jsonb('preferred_recipe_ids').$type<number[]>().notNull().default([]),
  voiceEnabled: boolean('voice_enabled').notNull().default(true),
});

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    scheduledTime: text('scheduled_time').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    channel: text('channel').notNull().default('browser'),
    snoozedUntil: timestamp('snoozed_until'),
  },
  (table) => [index('notifications_user_idx').on(table.userId)]
);

export const progressReports = pgTable(
  'progress_reports',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    period: text('period').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    summaryData: jsonb('summary_data').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('progress_reports_user_idx').on(table.userId)]
);

export const consentAuditRecords = pgTable(
  'consent_and_audit_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    eventType: text('event_type').notNull(),
    aiProcessingConsent: boolean('ai_processing_consent').notNull().default(true),
    healthDataConsent: boolean('health_data_consent').notNull().default(true),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_user_idx').on(table.userId)]
);

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(healthProfiles, {
    fields: [users.id],
    references: [healthProfiles.userId],
  }),
  goals: one(userGoals, {
    fields: [users.id],
    references: [userGoals.userId],
  }),
  preferences: one(userPreferences, {
    fields: [users.id],
    references: [userPreferences.userId],
  }),
  allergies: many(allergies),
  mealPlans: many(mealPlans),
  waterIntake: many(waterIntake),
  workoutPlans: many(workoutPlans),
  walkingActivity: many(walkingActivity),
  sleepRecords: many(sleepRecords),
  conversations: many(healthConversations),
  notifications: many(notifications),
}));

export const mealPlansRelations = relations(mealPlans, ({ one, many }) => ({
  user: one(users, {
    fields: [mealPlans.userId],
    references: [users.id],
  }),
  items: many(mealItems),
}));

export const mealItemsRelations = relations(mealItems, ({ one }) => ({
  mealPlan: one(mealPlans, {
    fields: [mealItems.mealPlanId],
    references: [mealPlans.id],
  }),
}));

export const foodsRelations = relations(foods, ({ many }) => ({
  ingredients: many(foodIngredients),
}));

export const foodIngredientsRelations = relations(foodIngredients, ({ one }) => ({
  food: one(foods, {
    fields: [foodIngredients.foodId],
    references: [foods.id],
  }),
}));

export const proteinFoods = pgTable(
  'protein_foods',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    category: text('category').notNull(), // 'vegetarian' | 'non_vegetarian'
    dietType: text('diet_type').notNull(), // 'vegan' | 'vegetarian' | 'eggetarian' | 'non_vegetarian'
    stateLabel: text('state_label').notNull(), // 'raw' | 'dry' | 'cooked'
    servingSizeG: real('serving_size_g').notNull().default(100),
    proteinPer100g: real('protein_per_100g').notNull(),
    caloriesPer100g: real('calories_per_100g').notNull(),
    carbsPer100g: real('carbs_per_100g').notNull(),
    fatPer100g: real('fat_per_100g').notNull(),
    fiberPer100g: real('fiber_per_100g').notNull(),
    vitaminsMinerals: jsonb('vitamins_minerals').$type<string[]>().notNull().default([]),
    estimatedPriceInr: integer('estimated_price_inr').notNull(),
    priceUnitLabel: text('price_unit_label').notNull().default('per 100g'),
    isAffordableIndian: boolean('is_affordable_indian').notNull().default(false),
    proteinCompleteness: text('protein_completeness').notNull(),
    benefitsSummary: text('benefits_summary').notNull(),
    muscleSupportNote: text('muscle_support_note').notNull(),
    weightGoalFit: text('weight_goal_fit').notNull(),
    allergiesAndRestrictions: text('allergies_and_restrictions').notNull(),
    sourceLabel: text('source_label').notNull().default('IFCT 2017 / USDA Verified'),
  },
  (table) => [index('protein_foods_cat_idx').on(table.category, table.isAffordableIndian)]
);

export const proteinRecipes = pgTable(
  'protein_recipes',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    imageUrl: text('image_url').notNull(),
    cuisine: text('cuisine').notNull().default('Indian'),
    mealSlot: text('meal_slot').notNull(), // 'breakfast' | 'lunch' | 'dinner' | 'snack'
    dietType: text('diet_type').notNull(),
    goalTags: jsonb('goal_tags').$type<string[]>().notNull().default([]),
    prepMinutes: integer('prep_minutes').notNull(),
    cookMinutes: integer('cook_minutes').notNull(),
    servings: integer('servings').notNull().default(1),
    cookingTemp: text('cooking_temp').notNull(),
    ingredients: jsonb('ingredients').$type<RecipeIngredientDetail[]>().notNull().default([]),
    steps: jsonb('steps').$type<string[]>().notNull().default([]),
    ingredientBenefits: text('ingredient_benefits').notNull(),
    ingredientLimitations: text('ingredient_limitations').notNull(),
    storageInstructions: text('storage_instructions').notNull(),
    safetyPrecautions: text('safety_precautions').notNull(),
    caloriesPerServing: real('calories_per_serving').notNull(),
    proteinPerServing: real('protein_per_serving').notNull(),
    carbsPerServing: real('carbs_per_serving').notNull(),
    fatPerServing: real('fat_per_serving').notNull(),
    fiberPerServing: real('fiber_per_serving').notNull(),
    estimatedCostInr: integer('estimated_cost_inr').notNull(),
    sourceLabel: text('source_label').notNull().default('IFCT 2017 / USDA Verified'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('protein_recipes_slot_diet_idx').on(table.mealSlot, table.dietType)]
);

export const weeklyProteinPlans = pgTable(
  'weekly_protein_plans',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    weekStartDate: text('week_start_date').notNull(),
    days: jsonb('days').$type<WeeklyProteinDay[]>().notNull().default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('weekly_protein_plans_user_idx').on(table.userId)]
);

export const shoppingListItems = pgTable(
  'shopping_list_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    weeklyPlanId: integer('weekly_plan_id').references(() => weeklyProteinPlans.id, {
      onDelete: 'cascade',
    }),
    ingredientName: text('ingredient_name').notNull(),
    quantityText: text('quantity_text').notNull(),
    category: text('category').notNull(),
    estimatedPriceInr: integer('estimated_price_inr').notNull(),
    purchased: boolean('purchased').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('shopping_list_user_idx').on(table.userId)]
);

export const foodScans = pgTable(
  'food_scans',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mealName: text('meal_name').notNull(),
    imageDataUrl: text('image_data_url').notNull().default(''),
    detectedItems: jsonb('detected_items').$type<ScannedFoodItemDetail[]>().notNull().default([]),
    totalCalories: real('total_calories').notNull().default(0),
    totalProteinG: real('total_protein_g').notNull().default(0),
    totalCarbsG: real('total_carbs_g').notNull().default(0),
    totalFatG: real('total_fat_g').notNull().default(0),
    totalFiberG: real('total_fiber_g').notNull().default(0),
    uncertaintyNote: text('uncertainty_note').notNull().default(''),
    overallConfidence: text('overall_confidence').notNull().default('medium'),
    loggedSlot: text('logged_slot'),
    loggedToMealItemId: integer('logged_to_meal_item_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('food_scans_user_idx').on(table.userId)]
);

export const exerciseSetLogs = pgTable(
  'exercise_set_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    sessionDate: text('session_date').notNull(),
    exerciseSlug: text('exercise_slug').notNull(),
    exerciseName: text('exercise_name').notNull(),
    bodyPart: text('body_part').notNull(),
    setsData: jsonb('sets_data').$type<LoggedExerciseSetDetail[]>().notNull().default([]),
    totalVolumeKg: real('total_volume_kg').notNull().default(0),
    maxWeightKg: real('max_weight_kg').notNull().default(0),
    rpe: real('rpe').notNull().default(7.5),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('exercise_set_logs_user_slug_idx').on(table.userId, table.exerciseSlug)]
);

export const bodyMeasurements = pgTable(
  'body_measurements',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    measureDate: text('measure_date').notNull(),
    waistCm: real('waist_cm'),
    chestCm: real('chest_cm'),
    hipsCm: real('hips_cm'),
    armCm: real('arm_cm'),
    thighCm: real('thigh_cm'),
    neckCm: real('neck_cm'),
    bodyFatPct: real('body_fat_pct'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('body_measurements_user_date_idx').on(table.userId, table.measureDate)]
);

export const labReports = pgTable(
  'lab_reports',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    reportDate: text('report_date').notNull(),
    language: text('language').notNull().default('en-IN'),
    plainSummary: text('plain_summary').notNull(),
    markers: jsonb('markers').$type<LabMarkerDetail[]>().notNull().default([]),
    warningSigns: jsonb('warning_signs').$type<string[]>().notNull().default([]),
    doctorQuestions: jsonb('doctor_questions').$type<string[]>().notNull().default([]),
    safetyDisclaimer: text('safety_disclaimer').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('lab_reports_user_idx').on(table.userId)]
);

export const userAiMemories = pgTable(
  'user_ai_memories',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull().default('food_preference'),
    content: text('content').notNull(),
    source: text('source').notNull().default('user'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('user_ai_memories_user_idx').on(table.userId)]
);


