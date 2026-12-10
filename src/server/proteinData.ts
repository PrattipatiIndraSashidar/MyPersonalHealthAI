import { sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  proteinFoods,
  proteinRecipes,
  type RecipeIngredientDetail,
  type WeeklyProteinDay,
  type WeeklyProteinMealSlot,
} from '../db/schema.ts';
import { hasAllergenConflict, isDietCompatible } from './calculators.ts';

export interface SeedProteinFood {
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

export const VERIFIED_PROTEIN_FOODS: SeedProteinFood[] = [
  // VEGETARIAN PROTEIN FOODS (Section 20.A)
  {
    slug: 'paneer-low-fat',
    name: 'Paneer (Fresh Cottage Cheese)',
    category: 'vegetarian',
    dietType: 'vegetarian',
    stateLabel: 'raw',
    servingSizeG: 100,
    proteinPer100g: 18.3,
    caloriesPer100g: 265,
    carbsPer100g: 3.6,
    fatPer100g: 20.8,
    fiberPer100g: 0,
    vitaminsMinerals: ['Calcium (208 mg)', 'Phosphorus (138 mg)', 'Vitamin B12', 'Selenium'],
    estimatedPriceInr: 45,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: false,
    proteinCompleteness: 'Complete animal-milk protein (contains all 9 essential amino acids, rich in slow-digesting casein).',
    benefitsSummary: 'Dense vegetarian dairy protein rich in bioavailable calcium for bone structure and sustained satiety.',
    muscleSupportNote: 'Slow-release casein amino acids supply steady nitrogen balance for muscle tissue repair when paired with resistance exercise.',
    weightGoalFit: 'Fits both weight gain (regular paneer) and fat-loss/muscle maintenance (moderate 60–100 g portions of low-fat paneer).',
    allergiesAndRestrictions: 'Contains dairy (milk casein/whey). Unsuitable for vegans, milk allergy, or severe lactose intolerance.',
    sourceLabel: 'IFCT 2017 Verified',
  },
  {
    slug: 'toned-milk',
    name: 'Toned Milk',
    category: 'vegetarian',
    dietType: 'vegetarian',
    stateLabel: 'raw',
    servingSizeG: 200,
    proteinPer100g: 3.1,
    caloriesPer100g: 59,
    carbsPer100g: 4.8,
    fatPer100g: 3.0,
    fiberPer100g: 0,
    vitaminsMinerals: ['Calcium (118 mg)', 'Vitamin B2 (Riboflavin)', 'Vitamin B12', 'Potassium (140 mg)'],
    estimatedPriceInr: 6,
    priceUnitLabel: 'per 100ml',
    isAffordableIndian: true,
    proteinCompleteness: 'Complete protein (80% casein, 20% fast-digesting whey).',
    benefitsSummary: 'Accessible everyday Indian hydration and protein base contributing calcium and B-vitamins.',
    muscleSupportNote: 'Combines fast whey and slower casein proteins, helping support post-activity muscle protein synthesis.',
    weightGoalFit: 'Useful for calorie-controlled weight loss (toned/skim) or smoothies for healthy weight gain.',
    allergiesAndRestrictions: 'Contains dairy lactose and milk proteins. Avoid in milk allergy or lactose intolerance.',
    sourceLabel: 'IFCT 2017 Verified',
  },
  {
    slug: 'curd-dahi',
    name: 'Curd (Homemade Dahi)',
    category: 'vegetarian',
    dietType: 'vegetarian',
    stateLabel: 'cooked',
    servingSizeG: 150,
    proteinPer100g: 3.6,
    caloriesPer100g: 61,
    carbsPer100g: 4.7,
    fatPer100g: 3.0,
    fiberPer100g: 0,
    vitaminsMinerals: ['Calcium (149 mg)', 'Live Probiotics', 'Vitamin B12', 'Phosphorus'],
    estimatedPriceInr: 8,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: true,
    proteinCompleteness: 'Complete fermented dairy protein.',
    benefitsSummary: 'Traditional Indian fermented dairy supporting gut flora balance, bone calcium, and cooling digestion.',
    muscleSupportNote: 'Fermentation mildly pre-digests milk proteins, making amino acids gentle to absorb alongside daily meals.',
    weightGoalFit: 'Low calorie density fits fat-loss meals and raitas; higher-fat curd aids weight gain.',
    allergiesAndRestrictions: 'Contains dairy. Often better tolerated than plain milk in mild lactose sensitivity, but avoid in milk allergy.',
    sourceLabel: 'IFCT 2017 Verified',
  },
  {
    slug: 'greek-yogurt',
    name: 'Greek Yogurt (Plain Unsweetened)',
    category: 'vegetarian',
    dietType: 'vegetarian',
    stateLabel: 'cooked',
    servingSizeG: 150,
    proteinPer100g: 9.9,
    caloriesPer100g: 78,
    carbsPer100g: 3.8,
    fatPer100g: 2.4,
    fiberPer100g: 0,
    vitaminsMinerals: ['Calcium (110 mg)', 'Vitamin B12', 'Zinc', 'Probiotic Cultures'],
    estimatedPriceInr: 42,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: false,
    proteinCompleteness: 'Complete concentrated milk protein (strained to roughly double curd protein).',
    benefitsSummary: 'High protein-to-calorie ratio fermented yogurt ideal for quick snacks, smoothies, and marinades.',
    muscleSupportNote: 'Delivers ~15 g complete protein in a single 150 g bowl with minimal excess calories.',
    weightGoalFit: 'Strong fit for weight loss and lean muscle retention due to high satiety per calorie.',
    allergiesAndRestrictions: 'Contains dairy; check for added sugars in flavored commercial varieties.',
    sourceLabel: 'USDA FoodData Central Verified',
  },
  {
    slug: 'soybeans-dry',
    name: 'Soybeans (Whole Dry)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'dry',
    servingSizeG: 50,
    proteinPer100g: 36.5,
    caloriesPer100g: 446,
    carbsPer100g: 30.2,
    fatPer100g: 19.9,
    fiberPer100g: 9.3,
    vitaminsMinerals: ['Iron (15.7 mg)', 'Potassium (1797 mg)', 'Folate', 'Magnesium (280 mg)'],
    estimatedPriceInr: 14,
    priceUnitLabel: 'per 100g dry',
    isAffordableIndian: true,
    proteinCompleteness: 'Complete plant protein containing all 9 essential amino acids (PDCAAS ~0.91–1.0).',
    benefitsSummary: 'One of the highest-protein plant legumes available, packed with iron, potassium, and dietary fiber.',
    muscleSupportNote: 'Complete amino acid spectrum supports muscle recovery for vegan and vegetarian athletes.',
    weightGoalFit: 'Weight-loss plans benefit from 30–40 g dry portions boiled well; larger portions add healthy calories for weight gain.',
    allergiesAndRestrictions: 'Contains soy allergen. Soak 8–10 hours and pressure-cook thoroughly to reduce antinutrients and bloating.',
    sourceLabel: 'USDA / IFCT 2017 Verified',
  },
  {
    slug: 'tofu-firm',
    name: 'Firm Tofu (Soybean Curd)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'raw',
    servingSizeG: 120,
    proteinPer100g: 12.6,
    caloriesPer100g: 120,
    carbsPer100g: 2.7,
    fatPer100g: 6.6,
    fiberPer100g: 1.3,
    vitaminsMinerals: ['Calcium (220 mg)', 'Iron (2.7 mg)', 'Manganese', 'Selenium'],
    estimatedPriceInr: 35,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: false,
    proteinCompleteness: 'Complete plant-based soy protein.',
    benefitsSummary: 'Dairy-free, cholesterol-free soy curd that absorbs Indian spices cleanly in curries, bhurji, and stir-fries.',
    muscleSupportNote: 'Lower fat and fewer calories than regular paneer while providing complete soy amino acids.',
    weightGoalFit: 'Ideal swap for paneer in fat-loss and vegan muscle-building diets.',
    allergiesAndRestrictions: 'Contains soy allergen. Safe for dairy-free and lactose-intolerant users.',
    sourceLabel: 'USDA FoodData Central Verified',
  },
  {
    slug: 'soya-chunks-dry',
    name: 'Soya Chunks (TVP, Dry)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'dry',
    servingSizeG: 50,
    proteinPer100g: 52.0,
    caloriesPer100g: 345,
    carbsPer100g: 33.0,
    fatPer100g: 0.5,
    fiberPer100g: 13.0,
    vitaminsMinerals: ['Iron (20 mg)', 'Calcium (350 mg)', 'Folate', 'Magnesium'],
    estimatedPriceInr: 16,
    priceUnitLabel: 'per 100g dry',
    isAffordableIndian: true,
    proteinCompleteness: 'Complete plant protein made from defatted soy flour.',
    benefitsSummary: 'Ultra-affordable Indian vegetarian protein powerhouse—50 g dry yields ~26 g protein for under ₹10.',
    muscleSupportNote: 'Very high leucine-containing plant protein density per rupee, useful for muscle repair and lean hypertrophy.',
    weightGoalFit: 'Excellent for fat loss (near-zero fat, high fiber) and budget muscle gain; keep dry portions to 40–60 g/day.',
    allergiesAndRestrictions: 'Contains soy allergen. Always boil and squeeze-rinse well before cooking for easy digestibility.',
    sourceLabel: 'IFCT / Packaged Soy Composition Verified',
  },
  {
    slug: 'lentils-dal-dry',
    name: 'Lentils / Toor & Masoor Dal (Dry)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'dry',
    servingSizeG: 50,
    proteinPer100g: 24.6,
    caloriesPer100g: 352,
    carbsPer100g: 60.1,
    fatPer100g: 1.1,
    fiberPer100g: 10.7,
    vitaminsMinerals: ['Folate (479 mcg)', 'Iron (6.5 mg)', 'Potassium (677 mg)', 'Zinc'],
    estimatedPriceInr: 15,
    priceUnitLabel: 'per 100g dry',
    isAffordableIndian: true,
    proteinCompleteness: 'Incomplete protein (low in methionine; becomes complete when paired with rice, chapati, or curd).',
    benefitsSummary: 'Staple Indian daily legume delivering steady complex carbs, soluble fiber, folate, and plant protein.',
    muscleSupportNote: 'Complements cereal grains (dal + rice/roti) to form a complete amino acid profile for tissue repair.',
    weightGoalFit: 'Supports weight loss via high fiber satiety; add extra cooked dal or ghee for weight gain.',
    allergiesAndRestrictions: 'Legume sensitivity rare; wash and soak 20 minutes to shorten pressure-cooking time.',
    sourceLabel: 'IFCT 2017 Verified',
  },
  {
    slug: 'dal-cooked',
    name: 'Cooked Yellow Dal (Toor / Moong)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'cooked',
    servingSizeG: 150,
    proteinPer100g: 5.2,
    caloriesPer100g: 95,
    carbsPer100g: 14.0,
    fatPer100g: 1.9,
    fiberPer100g: 3.0,
    vitaminsMinerals: ['Folate', 'Iron (1.8 mg)', 'Potassium (240 mg)', 'Magnesium'],
    estimatedPriceInr: 12,
    priceUnitLabel: 'per 100g cooked',
    isAffordableIndian: true,
    proteinCompleteness: 'Incomplete alone; complete when eaten alongside grains (chapati/rice) or dairy.',
    benefitsSummary: 'Hydrated cooked form (approx. 3x weight of dry dal)—distinguishes dry vs cooked protein density accurately.',
    muscleSupportNote: 'Provides hydrating, easily digestible plant amino acids in a 150–200 g bowl (~8–10 g protein).',
    weightGoalFit: 'Low calorie density fits calorie-deficit meals without hunger.',
    allergiesAndRestrictions: 'Generally hypoallergenic; watch added tadka ghee/oil quantities.',
    sourceLabel: 'IFCT 2017 Verified',
  },
  {
    slug: 'chickpeas-dry',
    name: 'Chickpeas / Kabuli Chana (Dry)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'dry',
    servingSizeG: 60,
    proteinPer100g: 20.5,
    caloriesPer100g: 378,
    carbsPer100g: 63.0,
    fatPer100g: 6.0,
    fiberPer100g: 12.2,
    vitaminsMinerals: ['Iron (6.2 mg)', 'Folate (557 mcg)', 'Manganese', 'Phosphorus'],
    estimatedPriceInr: 14,
    priceUnitLabel: 'per 100g dry',
    isAffordableIndian: true,
    proteinCompleteness: 'Incomplete plant protein (pair with grains or sesame/tahini for completeness).',
    benefitsSummary: 'Hearty Indian legume offering slow-digesting starch, fiber, and vegetarian iron.',
    muscleSupportNote: 'Provides sustained carbohydrate energy plus lysine-rich amino acids for active workouts.',
    weightGoalFit: '60 g dry (~150 g boiled) supports fat loss via fiber; larger salads/curries aid weight gain.',
    allergiesAndRestrictions: 'Soak overnight and discard soaking water before boiling to minimize digestive gas.',
    sourceLabel: 'IFCT 2017 / USDA Verified',
  },
  {
    slug: 'chickpeas-cooked',
    name: 'Boiled Chickpeas / Chana (Cooked)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'cooked',
    servingSizeG: 150,
    proteinPer100g: 8.9,
    caloriesPer100g: 164,
    carbsPer100g: 27.4,
    fatPer100g: 2.6,
    fiberPer100g: 7.6,
    vitaminsMinerals: ['Iron (2.9 mg)', 'Folate', 'Potassium (291 mg)', 'Zinc'],
    estimatedPriceInr: 10,
    priceUnitLabel: 'per 100g cooked',
    isAffordableIndian: true,
    proteinCompleteness: 'Incomplete alone; pair with rice, chapati, or seeds.',
    benefitsSummary: 'Ready-to-eat cooked state (absorbs ~2.2x water weight compared to dry chickpeas).',
    muscleSupportNote: '150 g cooked provides ~13.4 g protein and 11.4 g fiber for steady blood sugar and workout fuel.',
    weightGoalFit: 'Versatile for chana chaat, salads, and chana masala across weight-loss or maintenance plans.',
    allergiesAndRestrictions: 'Rare chickpea allergy; rinse canned chickpeas if used.',
    sourceLabel: 'USDA / IFCT 2017 Verified',
  },
  {
    slug: 'roasted-chana',
    name: 'Roasted Bengal Gram (Roasted Chana)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'dry',
    servingSizeG: 40,
    proteinPer100g: 22.5,
    caloriesPer100g: 369,
    carbsPer100g: 58.2,
    fatPer100g: 5.2,
    fiberPer100g: 16.8,
    vitaminsMinerals: ['Iron (5.3 mg)', 'Calcium (58 mg)', 'Magnesium', 'Folate'],
    estimatedPriceInr: 16,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: true,
    proteinCompleteness: 'Incomplete legume protein (best paired with milk, curd, or multigrain roti).',
    benefitsSummary: 'Zero-prep, ultra-budget Indian high-fiber crunchy snack or sattu flour base.',
    muscleSupportNote: 'A 40 g travel snack yields ~9 g protein and nearly 7 g fiber at roughly ₹6.',
    weightGoalFit: 'Great portion-controlled snack for weight loss; sattu shakes with banana/milk support weight gain.',
    allergiesAndRestrictions: 'Dry texture—drink water alongside roasted chana.',
    sourceLabel: 'IFCT 2017 Verified',
  },
  {
    slug: 'kidney-beans-rajma-dry',
    name: 'Kidney Beans / Rajma (Dry)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'dry',
    servingSizeG: 60,
    proteinPer100g: 22.9,
    caloriesPer100g: 337,
    carbsPer100g: 60.0,
    fatPer100g: 1.3,
    fiberPer100g: 15.2,
    vitaminsMinerals: ['Iron (6.7 mg)', 'Potassium (1406 mg)', 'Magnesium', 'Copper'],
    estimatedPriceInr: 17,
    priceUnitLabel: 'per 100g dry',
    isAffordableIndian: false,
    proteinCompleteness: 'Incomplete legume protein; classic Rajma-Chawal pairing forms a complete amino acid meal.',
    benefitsSummary: 'Rich in resistant starch, iron, and potassium for cardiovascular and digestive wellness.',
    muscleSupportNote: 'Combining rajma with rice supplies complementary methionine and lysine for recovery.',
    weightGoalFit: 'High fiber keeps hunger low in fat-loss plans; calorie-dense rice bowls support weight gain.',
    allergiesAndRestrictions: 'CRITICAL FOOD SAFETY: Never eat raw or undercooked rajma—always soak and boil vigorously for at least 15–20 minutes to destroy phytohaemagglutinin.',
    sourceLabel: 'IFCT 2017 / USDA Verified',
  },
  {
    slug: 'green-gram-moong-dry',
    name: 'Green Gram / Moong Whole (Dry)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'dry',
    servingSizeG: 50,
    proteinPer100g: 23.9,
    caloriesPer100g: 347,
    carbsPer100g: 62.6,
    fatPer100g: 1.2,
    fiberPer100g: 16.3,
    vitaminsMinerals: ['Folate (625 mcg)', 'Iron (6.7 mg)', 'Magnesium', 'Vitamin B1'],
    estimatedPriceInr: 16,
    priceUnitLabel: 'per 100g dry',
    isAffordableIndian: true,
    proteinCompleteness: 'Incomplete plant protein; complete when combined with grains, seeds, or paneer/curd.',
    benefitsSummary: 'Light, easy-to-digest Indian pulse suited for sprouting, chilla batters, and khichdi.',
    muscleSupportNote: 'Supports daily protein targets gently without digestive heaviness.',
    weightGoalFit: 'Suitable for fat loss (chilla, soup) and balanced maintenance.',
    allergiesAndRestrictions: 'Wash thoroughly before soaking/sprouting.',
    sourceLabel: 'IFCT 2017 Verified',
  },
  {
    slug: 'sprouts-moong-raw',
    name: 'Sprouted Green Moong (Fresh Sprouts)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'raw',
    servingSizeG: 100,
    proteinPer100g: 8.2,
    caloriesPer100g: 105,
    carbsPer100g: 17.5,
    fatPer100g: 0.5,
    fiberPer100g: 4.6,
    vitaminsMinerals: ['Vitamin C (13.2 mg)', 'Folate (61 mcg)', 'Iron (1.8 mg)', 'Potassium'],
    estimatedPriceInr: 10,
    priceUnitLabel: 'per 100g sprouts',
    isAffordableIndian: true,
    proteinCompleteness: 'Incomplete sprout protein (pair with peanuts, curd, or boiled egg).',
    benefitsSummary: 'Germination increases vitamin C and mineral bioavailability while slashing calorie density.',
    muscleSupportNote: 'Refreshing high-volume protein snack delivering hydration and micronutrients.',
    weightGoalFit: 'Excellent for weight loss due to low calories (~105 kcal per 100 g) and high crunch satiety.',
    allergiesAndRestrictions: 'Lightly steam sprouts for 2–3 minutes for children, pregnant individuals, or sensitive digestion to reduce microbial risk.',
    sourceLabel: 'IFCT 2017 Verified',
  },
  {
    slug: 'black-gram-urad-dry',
    name: 'Black Gram / Urad Dal (Dry)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'dry',
    servingSizeG: 50,
    proteinPer100g: 24.0,
    caloriesPer100g: 341,
    carbsPer100g: 59.6,
    fatPer100g: 1.4,
    fiberPer100g: 18.3,
    vitaminsMinerals: ['Calcium (138 mg)', 'Iron (7.5 mg)', 'Potassium (983 mg)', 'Magnesium'],
    estimatedPriceInr: 18,
    priceUnitLabel: 'per 100g dry',
    isAffordableIndian: false,
    proteinCompleteness: 'Incomplete pulse protein (pairs naturally with rice in idli/dosa fermentation).',
    benefitsSummary: 'Rich in soluble mucilaginous fiber, calcium, and iron; foundational to South Indian fermented batters.',
    muscleSupportNote: 'Contributes steady amino acids and potassium for electrolyte recovery.',
    weightGoalFit: 'Fermented idli/dosa portions aid balanced digestion; richer dal makhani preparations suit higher-calorie targets.',
    allergiesAndRestrictions: 'Fermenting and thorough pressure cooking improve digestibility.',
    sourceLabel: 'IFCT 2017 Verified',
  },
  {
    slug: 'peanuts-roasted',
    name: 'Roasted Peanuts (Groundnuts)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'cooked',
    servingSizeG: 30,
    proteinPer100g: 25.8,
    caloriesPer100g: 585,
    carbsPer100g: 16.1,
    fatPer100g: 49.2,
    fiberPer100g: 8.5,
    vitaminsMinerals: ['Niacin / Vitamin B3 (12 mg)', 'Vitamin E', 'Magnesium (176 mg)', 'Resveratrol'],
    estimatedPriceInr: 18,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: true,
    proteinCompleteness: 'Incomplete plant protein (pair with whole-grain bread, milk, or roasted chana).',
    benefitsSummary: 'Budget Indian source of monounsaturated fats, niacin, and dense plant protein.',
    muscleSupportNote: 'Useful for calorie surplus and post-workout smoothies when total daily calories are high.',
    weightGoalFit: 'Keep to 15–25 g for weight loss (high fat calorie density); 30–50 g helps healthy weight gain.',
    allergiesAndRestrictions: 'MAJOR ALLERGEN (peanuts). Avoid strictly if peanut allergy exists; store dry to prevent mold.',
    sourceLabel: 'IFCT 2017 / USDA Verified',
  },
  {
    slug: 'almonds-raw',
    name: 'Almonds (Raw)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'raw',
    servingSizeG: 20,
    proteinPer100g: 21.2,
    caloriesPer100g: 579,
    carbsPer100g: 21.6,
    fatPer100g: 49.9,
    fiberPer100g: 12.5,
    vitaminsMinerals: ['Vitamin E (25.6 mg)', 'Magnesium (270 mg)', 'Calcium (269 mg)', 'Riboflavin'],
    estimatedPriceInr: 90,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: false,
    proteinCompleteness: 'Incomplete tree-nut protein.',
    benefitsSummary: 'Rich in antioxidant Vitamin E, bone minerals, and heart-healthy monounsaturated lipids.',
    muscleSupportNote: 'Adds magnesium and micronutrients that support normal muscle contraction and energy metabolism.',
    weightGoalFit: '10–15 g (8–12 almonds) fits weight loss; 25–30 g fits weight gain.',
    allergiesAndRestrictions: 'TREE NUT ALLERGEN. Avoid in tree-nut allergy; soak overnight if skin causes mild gastric irritation.',
    sourceLabel: 'USDA / IFCT 2017 Verified',
  },
  {
    slug: 'pumpkin-seeds',
    name: 'Pumpkin Seeds (Pepitas, Shelled)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'raw',
    servingSizeG: 25,
    proteinPer100g: 30.2,
    caloriesPer100g: 559,
    carbsPer100g: 10.7,
    fatPer100g: 49.0,
    fiberPer100g: 6.0,
    vitaminsMinerals: ['Magnesium (592 mg)', 'Zinc (7.8 mg)', 'Iron (8.8 mg)', 'Potassium'],
    estimatedPriceInr: 75,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: false,
    proteinCompleteness: 'Incomplete seed protein (high in arginine and tryptophan).',
    benefitsSummary: 'Exceptionally concentrated in magnesium, zinc, and iron to top up plant-based meals.',
    muscleSupportNote: 'Zinc and magnesium support normal protein synthesis, electrolyte function, and recovery sleep.',
    weightGoalFit: '15–25 g topping adds ~5–8 g protein to oats, salads, or curd.',
    allergiesAndRestrictions: 'Generally low allergenicity; rare seed allergy possible.',
    sourceLabel: 'USDA FoodData Central Verified',
  },
  {
    slug: 'chia-seeds',
    name: 'Chia Seeds',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'dry',
    servingSizeG: 15,
    proteinPer100g: 16.5,
    caloriesPer100g: 486,
    carbsPer100g: 42.1,
    fatPer100g: 30.7,
    fiberPer100g: 34.4,
    vitaminsMinerals: ['Calcium (631 mg)', 'Omega-3 ALA (17.8 g)', 'Magnesium', 'Iron'],
    estimatedPriceInr: 65,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: false,
    proteinCompleteness: 'Complete-profile plant seed containing all essential amino acids in modest protein quantity.',
    benefitsSummary: 'Hydration-retaining soluble fiber seed delivering plant Omega-3 ALA and calcium.',
    muscleSupportNote: 'Best viewed as a fiber/Omega-3 booster alongside a primary protein like curd, milk, or oats.',
    weightGoalFit: '10–15 g soaked in curd or water increases fullness for weight management.',
    allergiesAndRestrictions: 'Always soak chia seeds in liquid for 15+ minutes before consuming to avoid choking or digestive discomfort.',
    sourceLabel: 'USDA FoodData Central Verified',
  },
  {
    slug: 'rolled-oats',
    name: 'Rolled Oats (Dry)',
    category: 'vegetarian',
    dietType: 'vegan',
    stateLabel: 'dry',
    servingSizeG: 50,
    proteinPer100g: 13.5,
    caloriesPer100g: 389,
    carbsPer100g: 66.3,
    fatPer100g: 6.9,
    fiberPer100g: 10.6,
    vitaminsMinerals: ['Beta-Glucan Fiber', 'Manganese', 'Iron (4.7 mg)', 'Phosphorus'],
    estimatedPriceInr: 22,
    priceUnitLabel: 'per 100g dry',
    isAffordableIndian: true,
    proteinCompleteness: 'Incomplete cereal protein (pair with milk, curd, soy milk, or eggs for complete amino profile).',
    benefitsSummary: 'Whole-grain cereal rich in soluble beta-glucan fiber for sustained morning energy and heart wellness.',
    muscleSupportNote: 'Provides slow carbohydrates to fuel training alongside 6.8 g protein per 50 g serving.',
    weightGoalFit: '40–50 g for fat loss; 70–80 g with milk, banana, and peanut butter for weight gain.',
    allergiesAndRestrictions: 'Contains avenin; choose certified gluten-free oats if celiac disease is present.',
    sourceLabel: 'USDA FoodData Central Verified',
  },

  // NON-VEGETARIAN PROTEIN FOODS (Section 20.A)
  {
    slug: 'boiled-eggs',
    name: 'Whole Eggs (Boiled)',
    category: 'non_vegetarian',
    dietType: 'eggetarian',
    stateLabel: 'cooked',
    servingSizeG: 100,
    proteinPer100g: 12.6,
    caloriesPer100g: 143,
    carbsPer100g: 0.7,
    fatPer100g: 9.5,
    fiberPer100g: 0,
    vitaminsMinerals: ['Choline (294 mg)', 'Vitamin B12', 'Vitamin D', 'Selenium'],
    estimatedPriceInr: 14,
    priceUnitLabel: 'per 2 eggs (100g)',
    isAffordableIndian: true,
    proteinCompleteness: 'Gold-standard complete protein (PDCAAS 1.0, high biological value).',
    benefitsSummary: 'Highly bioavailable, affordable protein (~₹7 per egg) delivering brain choline, lutein, and B-vitamins.',
    muscleSupportNote: 'Egg whites and yolks together yield stronger post-exercise muscle protein synthesis than whites alone.',
    weightGoalFit: '2 boiled eggs (143 kcal) fit weight loss easily; 3–4 eggs fit muscle gain.',
    allergiesAndRestrictions: 'EGG ALLERGEN. Cook thoroughly until whites and yolks are firm for food safety.',
    sourceLabel: 'IFCT 2017 / USDA Verified',
  },
  {
    slug: 'chicken-breast-cooked',
    name: 'Chicken Breast (Skinless, Cooked)',
    category: 'non_vegetarian',
    dietType: 'non_vegetarian',
    stateLabel: 'cooked',
    servingSizeG: 150,
    proteinPer100g: 29.5,
    caloriesPer100g: 165,
    carbsPer100g: 0,
    fatPer100g: 3.6,
    fiberPer100g: 0,
    vitaminsMinerals: ['Niacin / B3 (13.7 mg)', 'Vitamin B6', 'Phosphorus', 'Selenium'],
    estimatedPriceInr: 36,
    priceUnitLabel: 'per 100g raw eq.',
    isAffordableIndian: false,
    proteinCompleteness: 'Complete animal protein rich in branched-chain amino acids (leucine).',
    benefitsSummary: 'Very lean protein source delivering nearly 30 g protein per 100 g cooked with minimal fat.',
    muscleSupportNote: 'High leucine and rapid digestibility make it a benchmark lean protein for muscle repair.',
    weightGoalFit: 'Ideal for fat loss and high-protein calorie control; pair with rice/potatoes for muscle gain.',
    allergiesAndRestrictions: 'Cook to safe internal temperature of 74°C (165°F); store refrigerated and avoid cross-contamination.',
    sourceLabel: 'USDA FoodData Central Verified',
  },
  {
    slug: 'fish-fillet-cooked',
    name: 'Fish Fillet (Rohu / Salmon, Cooked)',
    category: 'non_vegetarian',
    dietType: 'non_vegetarian',
    stateLabel: 'cooked',
    servingSizeG: 140,
    proteinPer100g: 21.6,
    caloriesPer100g: 168,
    carbsPer100g: 0,
    fatPer100g: 8.5,
    fiberPer100g: 0,
    vitaminsMinerals: ['Omega-3 EPA/DHA', 'Vitamin D', 'Vitamin B12', 'Iodine'],
    estimatedPriceInr: 65,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: false,
    proteinCompleteness: 'Complete, easily digested marine/freshwater protein.',
    benefitsSummary: 'Supplies high-quality protein alongside anti-inflammatory Omega-3 fatty acids and Vitamin D.',
    muscleSupportNote: 'Gentle connective-tissue structure digests rapidly and supports joint and muscle recovery.',
    weightGoalFit: 'Fits both fat-loss and maintenance plans seamlessly.',
    allergiesAndRestrictions: 'FINFISH ALLERGEN. Check carefully for bones; cook until opaque and flaky (63°C / 145°F).',
    sourceLabel: 'IFCT 2017 / USDA Verified',
  },
  {
    slug: 'tuna-water-drained',
    name: 'Tuna (Canned in Water, Drained)',
    category: 'non_vegetarian',
    dietType: 'non_vegetarian',
    stateLabel: 'cooked',
    servingSizeG: 100,
    proteinPer100g: 25.5,
    caloriesPer100g: 116,
    carbsPer100g: 0,
    fatPer100g: 0.8,
    fiberPer100g: 0,
    vitaminsMinerals: ['Selenium (80 mcg)', 'Vitamin B12', 'Niacin', 'Omega-3'],
    estimatedPriceInr: 85,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: false,
    proteinCompleteness: 'Complete marine protein.',
    benefitsSummary: 'Ultra-lean pantry-ready protein providing 25.5 g protein in just 116 kcal.',
    muscleSupportNote: 'Convenient zero-cook protein option for quick post-workout salads and wraps.',
    weightGoalFit: 'Exceptional protein-per-calorie density for fat loss.',
    allergiesAndRestrictions: 'FINFISH ALLERGEN. Moderate weekly intake of tuna (2–3 servings/week) to keep mercury exposure low.',
    sourceLabel: 'USDA FoodData Central Verified',
  },
  {
    slug: 'prawns-cooked',
    name: 'Prawns / Shrimp (Steamed / Cooked)',
    category: 'non_vegetarian',
    dietType: 'non_vegetarian',
    stateLabel: 'cooked',
    servingSizeG: 120,
    proteinPer100g: 24.0,
    caloriesPer100g: 99,
    carbsPer100g: 0.2,
    fatPer100g: 0.3,
    fiberPer100g: 0,
    vitaminsMinerals: ['Selenium (49 mcg)', 'Vitamin B12', 'Iodine', 'Astaxanthin'],
    estimatedPriceInr: 75,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: false,
    proteinCompleteness: 'Complete shellfish protein.',
    benefitsSummary: 'Near-zero-fat shellfish packing 24 g protein per 100 g cooked along with iodine and selenium.',
    muscleSupportNote: 'Fast-cooking lean protein rich in amino acids for recovery meals.',
    weightGoalFit: 'Very low calories (<100 kcal/100 g) suit calorie-deficit fat-loss plans.',
    allergiesAndRestrictions: 'SHELLFISH ALLERGEN (crustacean—common severe allergen). Clean and devein thoroughly; refrigerate immediately.',
    sourceLabel: 'USDA / IFCT 2017 Verified',
  },
  {
    slug: 'lean-meat-cooked',
    name: 'Lean Meat (Lean Goat / Mutton / Turkey, Cooked)',
    category: 'non_vegetarian',
    dietType: 'non_vegetarian',
    stateLabel: 'cooked',
    servingSizeG: 120,
    proteinPer100g: 27.1,
    caloriesPer100g: 178,
    carbsPer100g: 0,
    fatPer100g: 7.0,
    fiberPer100g: 0,
    vitaminsMinerals: ['Heme Iron (3.7 mg)', 'Zinc (4.9 mg)', 'Vitamin B12', 'Creatine (natural)'],
    estimatedPriceInr: 95,
    priceUnitLabel: 'per 100g',
    isAffordableIndian: false,
    proteinCompleteness: 'Complete animal protein with naturally occurring creatine and heme iron.',
    benefitsSummary: 'Nutrient-dense lean red/poultry cut supporting hemoglobin iron stores and zinc immunity.',
    muscleSupportNote: 'Provides complete amino acids plus zinc and bioavailable heme iron for oxygen transport during training.',
    weightGoalFit: 'Trim visible fat before cooking; 100–120 g cooked portion fits muscle building and balanced nutrition.',
    allergiesAndRestrictions: 'Cook ground/minced meats thoroughly to 71–74°C; keep portions moderate for heart health.',
    sourceLabel: 'IFCT 2017 / USDA Verified',
  },
];

export interface VerifiedIngredientComposition {
  aliases: string[];
  state: 'raw' | 'dry' | 'cooked' | 'liquid' | 'spice';
  category: 'Proteins & Dairy' | 'Pulses, Grains & Seeds' | 'Vegetables & Produce' | 'Oils & Pantry';
  caloriesPer100: number;
  proteinPer100: number;
  carbsPer100: number;
  fatPer100: number;
  fiberPer100: number;
  inrPer100: number;
}

export const VERIFIED_INGREDIENT_DB: Record<string, VerifiedIngredientComposition> = {
  soya_chunks: {
    aliases: ['soya chunks', 'soy chunks', 'nutrela', 'tvp'],
    state: 'dry',
    category: 'Proteins & Dairy',
    caloriesPer100: 345,
    proteinPer100: 52.0,
    carbsPer100: 33.0,
    fatPer100: 0.5,
    fiberPer100: 13.0,
    inrPer100: 16,
  },
  paneer: {
    aliases: ['paneer', 'low-fat paneer', 'cottage cheese'],
    state: 'raw',
    category: 'Proteins & Dairy',
    caloriesPer100: 265,
    proteinPer100: 18.3,
    carbsPer100: 3.6,
    fatPer100: 20.8,
    fiberPer100: 0,
    inrPer100: 45,
  },
  tofu: {
    aliases: ['tofu', 'firm tofu', 'soy paneer'],
    state: 'raw',
    category: 'Proteins & Dairy',
    caloriesPer100: 120,
    proteinPer100: 12.6,
    carbsPer100: 2.7,
    fatPer100: 6.6,
    fiberPer100: 1.3,
    inrPer100: 35,
  },
  chicken_breast: {
    aliases: ['chicken breast', 'chicken', 'skinless chicken'],
    state: 'raw',
    category: 'Proteins & Dairy',
    caloriesPer100: 120,
    proteinPer100: 22.5,
    carbsPer100: 0,
    fatPer100: 2.6,
    fiberPer100: 0,
    inrPer100: 36,
  },
  eggs: {
    aliases: ['egg', 'eggs', 'whole eggs', 'boiled eggs'],
    state: 'raw',
    category: 'Proteins & Dairy',
    caloriesPer100: 143,
    proteinPer100: 12.6,
    carbsPer100: 0.7,
    fatPer100: 9.5,
    fiberPer100: 0,
    inrPer100: 14,
  },
  fish: {
    aliases: ['fish', 'fish fillet', 'rohu', 'salmon'],
    state: 'raw',
    category: 'Proteins & Dairy',
    caloriesPer100: 142,
    proteinPer100: 20.0,
    carbsPer100: 0,
    fatPer100: 6.3,
    fiberPer100: 0,
    inrPer100: 65,
  },
  tuna: {
    aliases: ['tuna', 'canned tuna'],
    state: 'cooked',
    category: 'Proteins & Dairy',
    caloriesPer100: 116,
    proteinPer100: 25.5,
    carbsPer100: 0,
    fatPer100: 0.8,
    fiberPer100: 0,
    inrPer100: 85,
  },
  prawns: {
    aliases: ['prawns', 'shrimp'],
    state: 'raw',
    category: 'Proteins & Dairy',
    caloriesPer100: 85,
    proteinPer100: 20.1,
    carbsPer100: 0.2,
    fatPer100: 0.5,
    fiberPer100: 0,
    inrPer100: 75,
  },
  lean_meat: {
    aliases: ['lean meat', 'keema', 'lean mutton', 'lean turkey'],
    state: 'raw',
    category: 'Proteins & Dairy',
    caloriesPer100: 143,
    proteinPer100: 21.5,
    carbsPer100: 0,
    fatPer100: 5.5,
    fiberPer100: 0,
    inrPer100: 95,
  },
  toned_milk: {
    aliases: ['milk', 'toned milk', 'skim milk'],
    state: 'liquid',
    category: 'Proteins & Dairy',
    caloriesPer100: 59,
    proteinPer100: 3.1,
    carbsPer100: 4.8,
    fatPer100: 3.0,
    fiberPer100: 0,
    inrPer100: 6,
  },
  curd: {
    aliases: ['curd', 'dahi', 'yogurt'],
    state: 'cooked',
    category: 'Proteins & Dairy',
    caloriesPer100: 61,
    proteinPer100: 3.6,
    carbsPer100: 4.7,
    fatPer100: 3.0,
    fiberPer100: 0,
    inrPer100: 8,
  },
  greek_yogurt: {
    aliases: ['greek yogurt', 'hung curd'],
    state: 'cooked',
    category: 'Proteins & Dairy',
    caloriesPer100: 78,
    proteinPer100: 9.9,
    carbsPer100: 3.8,
    fatPer100: 2.4,
    fiberPer100: 0,
    inrPer100: 42,
  },
  moong_dal_dry: {
    aliases: ['moong dal', 'yellow moong dal', 'green gram'],
    state: 'dry',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 347,
    proteinPer100: 23.9,
    carbsPer100: 62.6,
    fatPer100: 1.2,
    fiberPer100: 16.3,
    inrPer100: 16,
  },
  lentils_dry: {
    aliases: ['lentils', 'toor dal', 'masoor dal', 'dal'],
    state: 'dry',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 352,
    proteinPer100: 24.6,
    carbsPer100: 60.1,
    fatPer100: 1.1,
    fiberPer100: 10.7,
    inrPer100: 15,
  },
  sprouts_moong: {
    aliases: ['sprouts', 'sprouted moong', 'moong sprouts'],
    state: 'raw',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 105,
    proteinPer100: 8.2,
    carbsPer100: 17.5,
    fatPer100: 0.5,
    fiberPer100: 4.6,
    inrPer100: 10,
  },
  roasted_chana: {
    aliases: ['roasted chana', 'sattu', 'roasted bengal gram'],
    state: 'dry',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 369,
    proteinPer100: 22.5,
    carbsPer100: 58.2,
    fatPer100: 5.2,
    fiberPer100: 16.8,
    inrPer100: 16,
  },
  chickpeas_boiled: {
    aliases: ['boiled chickpeas', 'cooked chickpeas', 'kabuli chana'],
    state: 'cooked',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 164,
    proteinPer100: 8.9,
    carbsPer100: 27.4,
    fatPer100: 2.6,
    fiberPer100: 7.6,
    inrPer100: 10,
  },
  rajma_cooked: {
    aliases: ['boiled rajma', 'kidney beans', 'rajma'],
    state: 'cooked',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 127,
    proteinPer100: 8.7,
    carbsPer100: 22.8,
    fatPer100: 0.5,
    fiberPer100: 6.4,
    inrPer100: 12,
  },
  oats_dry: {
    aliases: ['oats', 'rolled oats'],
    state: 'dry',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 389,
    proteinPer100: 13.5,
    carbsPer100: 66.3,
    fatPer100: 6.9,
    fiberPer100: 10.6,
    inrPer100: 22,
  },
  brown_rice_cooked: {
    aliases: ['brown rice', 'cooked brown rice', 'steamed rice', 'rice'],
    state: 'cooked',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 123,
    proteinPer100: 2.7,
    carbsPer100: 25.6,
    fatPer100: 1.0,
    fiberPer100: 1.8,
    inrPer100: 8,
  },
  quinoa_cooked: {
    aliases: ['quinoa', 'cooked quinoa'],
    state: 'cooked',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 120,
    proteinPer100: 4.4,
    carbsPer100: 21.3,
    fatPer100: 1.9,
    fiberPer100: 2.8,
    inrPer100: 28,
  },
  whole_wheat_chapati: {
    aliases: ['chapati', 'whole wheat chapati', 'roti', 'phulka'],
    state: 'cooked',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 262,
    proteinPer100: 9.0,
    carbsPer100: 52.0,
    fatPer100: 2.4,
    fiberPer100: 7.8,
    inrPer100: 8,
  },
  peanuts: {
    aliases: ['peanuts', 'roasted peanuts', 'peanut butter'],
    state: 'cooked',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 585,
    proteinPer100: 25.8,
    carbsPer100: 16.1,
    fatPer100: 49.2,
    fiberPer100: 8.5,
    inrPer100: 18,
  },
  almonds: {
    aliases: ['almonds', 'badam'],
    state: 'raw',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 579,
    proteinPer100: 21.2,
    carbsPer100: 21.6,
    fatPer100: 49.9,
    fiberPer100: 12.5,
    inrPer100: 90,
  },
  chia_seeds: {
    aliases: ['chia seeds', 'chia'],
    state: 'dry',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 486,
    proteinPer100: 16.5,
    carbsPer100: 42.1,
    fatPer100: 30.7,
    fiberPer100: 34.4,
    inrPer100: 65,
  },
  pumpkin_seeds: {
    aliases: ['pumpkin seeds', 'pepitas'],
    state: 'raw',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 559,
    proteinPer100: 30.2,
    carbsPer100: 10.7,
    fatPer100: 49.0,
    fiberPer100: 6.0,
    inrPer100: 75,
  },
  onion: {
    aliases: ['onion', 'red onion'],
    state: 'raw',
    category: 'Vegetables & Produce',
    caloriesPer100: 40,
    proteinPer100: 1.1,
    carbsPer100: 9.3,
    fatPer100: 0.1,
    fiberPer100: 1.7,
    inrPer100: 5,
  },
  tomato: {
    aliases: ['tomato', 'tomatoes'],
    state: 'raw',
    category: 'Vegetables & Produce',
    caloriesPer100: 18,
    proteinPer100: 0.9,
    carbsPer100: 3.9,
    fatPer100: 0.2,
    fiberPer100: 1.2,
    inrPer100: 5,
  },
  capsicum_greens: {
    aliases: ['bell pepper', 'capsicum', 'spinach', 'broccoli', 'mixed vegetables', 'cucumber', 'greens'],
    state: 'raw',
    category: 'Vegetables & Produce',
    caloriesPer100: 26,
    proteinPer100: 2.0,
    carbsPer100: 4.5,
    fatPer100: 0.3,
    fiberPer100: 2.3,
    inrPer100: 9,
  },
  banana: {
    aliases: ['banana', 'ripe banana'],
    state: 'raw',
    category: 'Vegetables & Produce',
    caloriesPer100: 89,
    proteinPer100: 1.1,
    carbsPer100: 22.8,
    fatPer100: 0.3,
    fiberPer100: 2.6,
    inrPer100: 6,
  },
  lemon_herbs: {
    aliases: ['lemon juice', 'ginger-garlic paste', 'garlic', 'coriander', 'spices', 'turmeric'],
    state: 'spice',
    category: 'Oils & Pantry',
    caloriesPer100: 85,
    proteinPer100: 2.2,
    carbsPer100: 16.0,
    fatPer100: 0.8,
    fiberPer100: 3.0,
    inrPer100: 20,
  },
  cooking_oil: {
    aliases: ['cooking oil', 'olive oil', 'mustard oil', 'ghee', 'groundnut oil', 'butter'],
    state: 'liquid',
    category: 'Oils & Pantry',
    caloriesPer100: 884,
    proteinPer100: 0,
    carbsPer100: 0,
    fatPer100: 100,
    fiberPer100: 0,
    inrPer100: 22,
  },
  dal_cooked_scan: {
    aliases: ['cooked dal', 'tadka dal', 'sambar', 'yellow dal', 'moong dal curry', 'dal fry'],
    state: 'cooked',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 95,
    proteinPer100: 5.2,
    carbsPer100: 14.0,
    fatPer100: 1.9,
    fiberPer100: 3.0,
    inrPer100: 12,
  },
  idli_dosa_cooked: {
    aliases: ['idli', 'dosa', 'masala dosa', 'uttapam'],
    state: 'cooked',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 155,
    proteinPer100: 4.5,
    carbsPer100: 30.0,
    fatPer100: 1.8,
    fiberPer100: 1.6,
    inrPer100: 12,
  },
  whole_wheat_bread: {
    aliases: ['bread', 'whole wheat bread', 'toast', 'pav'],
    state: 'cooked',
    category: 'Pulses, Grains & Seeds',
    caloriesPer100: 250,
    proteinPer100: 9.2,
    carbsPer100: 47.0,
    fatPer100: 3.0,
    fiberPer100: 5.5,
    inrPer100: 14,
  },
  potato_cooked: {
    aliases: ['potato', 'aloo', 'boiled potato', 'sweet potato'],
    state: 'cooked',
    category: 'Vegetables & Produce',
    caloriesPer100: 87,
    proteinPer100: 1.9,
    carbsPer100: 20.1,
    fatPer100: 0.1,
    fiberPer100: 1.8,
    inrPer100: 5,
  },
};

export function lookupVerifiedIngredient(
  name: string,
  preferredState?: 'raw' | 'dry' | 'cooked' | 'liquid' | 'spice'
): VerifiedIngredientComposition {
  const lower = name.toLowerCase().trim();
  const entries = Object.values(VERIFIED_INGREDIENT_DB);

  // If caller or food name explicitly specifies cooked dal/lentils/sambar without "dry"/"raw", prefer cooked dal
  if (
    (preferredState === 'cooked' || lower.includes('cooked') || lower.includes('tadka') || lower.includes('curry')) &&
    (lower.includes('dal') || lower.includes('lentil') || lower.includes('sambar')) &&
    !lower.includes('dry') &&
    !lower.includes('raw')
  ) {
    return VERIFIED_INGREDIENT_DB.dal_cooked_scan;
  }

  // 1. Exact alias match
  for (const entry of entries) {
    if (entry.aliases.some((alias) => alias === lower)) {
      return entry;
    }
  }

  // 2. Longest substring alias match (so 'cooked dal' wins over 'dal', 'roast chana' wins over 'chana')
  let bestMatch: { entry: VerifiedIngredientComposition; aliasLen: number } | null = null;
  for (const entry of entries) {
    for (const alias of entry.aliases) {
      if (lower.includes(alias) || (lower.length >= 3 && alias.includes(lower))) {
        if (!bestMatch || alias.length > bestMatch.aliasLen) {
          bestMatch = { entry, aliasLen: alias.length };
        }
      }
    }
  }
  if (bestMatch) {
    return bestMatch.entry;
  }

  if (lower.includes('oil') || lower.includes('ghee') || lower.includes('butter')) return VERIFIED_INGREDIENT_DB.cooking_oil;
  if (lower.includes('milk')) return VERIFIED_INGREDIENT_DB.toned_milk;
  if (lower.includes('dal') || lower.includes('lentil') || lower.includes('sambar')) {
    return lower.includes('dry') || lower.includes('raw') || preferredState === 'dry'
      ? VERIFIED_INGREDIENT_DB.lentils_dry
      : VERIFIED_INGREDIENT_DB.dal_cooked_scan;
  }
  if (lower.includes('rice') || lower.includes('pulao') || lower.includes('biryani')) return VERIFIED_INGREDIENT_DB.brown_rice_cooked;
  if (lower.includes('roti') || lower.includes('chapati') || lower.includes('paratha') || lower.includes('naan')) {
    return VERIFIED_INGREDIENT_DB.whole_wheat_chapati;
  }
  if (lower.includes('spice') || lower.includes('masala') || lower.includes('paste')) {
    return VERIFIED_INGREDIENT_DB.lemon_herbs;
  }
  return VERIFIED_INGREDIENT_DB.capsicum_greens;
}

export interface RawRecipeIngredientInput {
  key?: keyof typeof VERIFIED_INGREDIENT_DB;
  name: string;
  quantity: number;
  unit: 'g' | 'ml';
  stateOverride?: 'raw' | 'dry' | 'cooked' | 'liquid' | 'spice';
}

export function calculateRecipeFromIngredients(
  inputs: RawRecipeIngredientInput[],
  servings: number
): {
  ingredients: RecipeIngredientDetail[];
  caloriesPerServing: number;
  proteinPerServing: number;
  carbsPerServing: number;
  fatPerServing: number;
  fiberPerServing: number;
  estimatedCostInr: number;
} {
  const safeServings = Math.max(1, servings);
  const detailed: RecipeIngredientDetail[] = inputs.map((item) => {
    const comp = item.key
      ? VERIFIED_INGREDIENT_DB[item.key]
      : lookupVerifiedIngredient(item.name, item.stateOverride);
    const factor = Math.max(0, item.quantity) / 100;
    return {
      name: item.name,
      state: item.stateOverride ?? comp.state,
      quantity: item.quantity,
      unit: item.unit,
      calories: Math.round(comp.caloriesPer100 * factor),
      proteinG: Number((comp.proteinPer100 * factor).toFixed(1)),
      carbsG: Number((comp.carbsPer100 * factor).toFixed(1)),
      fatG: Number((comp.fatPer100 * factor).toFixed(1)),
      fiberG: Number((comp.fiberPer100 * factor).toFixed(1)),
      estimatedCostInr: Math.max(1, Math.round(comp.inrPer100 * factor)),
      category: comp.category,
    };
  });

  const sums = detailed.reduce(
    (acc, ing) => ({
      calories: acc.calories + ing.calories,
      proteinG: acc.proteinG + ing.proteinG,
      carbsG: acc.carbsG + ing.carbsG,
      fatG: acc.fatG + ing.fatG,
      fiberG: acc.fiberG + ing.fiberG,
      cost: acc.cost + ing.estimatedCostInr,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, cost: 0 }
  );

  return {
    ingredients: detailed,
    caloriesPerServing: Math.round(sums.calories / safeServings),
    proteinPerServing: Number((sums.proteinG / safeServings).toFixed(1)),
    carbsPerServing: Number((sums.carbsG / safeServings).toFixed(1)),
    fatPerServing: Number((sums.fatG / safeServings).toFixed(1)),
    fiberPerServing: Number((sums.fiberG / safeServings).toFixed(1)),
    estimatedCostInr: Math.max(5, Math.round(sums.cost / safeServings)),
  };
}

export function calculateScannedFoodItems(
  inputs: Array<{
    id?: string;
    name: string;
    state?: 'raw' | 'dry' | 'cooked' | 'liquid' | 'spice';
    quantity: number;
    unit: 'g' | 'ml';
    confidence?: 'high' | 'medium' | 'low';
  }>
) {
  const items = inputs.map((item, idx) => {
    const comp = lookupVerifiedIngredient(item.name, item.state);
    const qty = Math.max(1, Math.min(3000, Number(item.quantity) || 100));
    const factor = qty / 100;
    return {
      id: item.id || `scan-item-${idx + 1}`,
      name: item.name.trim() || 'Detected Food Item',
      state: item.state ?? comp.state,
      quantity: Math.round(qty),
      unit: item.unit === 'ml' ? ('ml' as const) : ('g' as const),
      calories: Math.round(comp.caloriesPer100 * factor),
      proteinG: Number((comp.proteinPer100 * factor).toFixed(1)),
      carbsG: Number((comp.carbsPer100 * factor).toFixed(1)),
      fatG: Number((comp.fatPer100 * factor).toFixed(1)),
      fiberG: Number((comp.fiberPer100 * factor).toFixed(1)),
      confidence: item.confidence ?? ('medium' as const),
      verificationSource: 'IFCT 2017 / USDA Verified',
    };
  });

  const totals = items.reduce(
    (acc, it) => ({
      totalCalories: acc.totalCalories + it.calories,
      totalProteinG: acc.totalProteinG + it.proteinG,
      totalCarbsG: acc.totalCarbsG + it.carbsG,
      totalFatG: acc.totalFatG + it.fatG,
      totalFiberG: acc.totalFiberG + it.fiberG,
    }),
    { totalCalories: 0, totalProteinG: 0, totalCarbsG: 0, totalFatG: 0, totalFiberG: 0 }
  );

  return {
    items,
    totalCalories: Math.round(totals.totalCalories),
    totalProteinG: Number(totals.totalProteinG.toFixed(1)),
    totalCarbsG: Number(totals.totalCarbsG.toFixed(1)),
    totalFatG: Number(totals.totalFatG.toFixed(1)),
    totalFiberG: Number(totals.totalFiberG.toFixed(1)),
  };
}

export interface SeedProteinRecipe {
  slug: string;
  name: string;
  imageUrl: string;
  cuisine: 'Indian' | 'International';
  mealSlot: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  dietType: 'vegan' | 'vegetarian' | 'eggetarian' | 'non_vegetarian';
  goalTags: string[];
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  cookingTemp: string;
  rawIngredients: RawRecipeIngredientInput[];
  steps: string[];
  ingredientBenefits: string;
  ingredientLimitations: string;
  storageInstructions: string;
  safetyPrecautions: string;
}

const RAW_SEED_RECIPES: SeedProteinRecipe[] = [
  {
    slug: 'high-protein-soya-chunks-curry',
    name: 'High-Protein Soya Chunks Curry',
    imageUrl: '/src/assets/images/recipe_soya_chunks_curry_1796494679359.jpg',
    cuisine: 'Indian',
    mealSlot: 'lunch',
    dietType: 'vegan',
    goalTags: ['budget_friendly', 'high_protein', 'muscle_building', 'weight_loss'],
    prepMinutes: 8,
    cookMinutes: 14,
    servings: 1,
    cookingTemp: 'Medium flame (170°C) after initial rapid boil',
    rawIngredients: [
      { key: 'soya_chunks', name: 'Soya Chunks (Dry)', quantity: 50, unit: 'g', stateOverride: 'dry' },
      { key: 'onion', name: 'Finely Chopped Onion', quantity: 50, unit: 'g', stateOverride: 'raw' },
      { key: 'tomato', name: 'Chopped Tomato', quantity: 75, unit: 'g', stateOverride: 'raw' },
      { key: 'lemon_herbs', name: 'Ginger-Garlic Paste & Spices', quantity: 10, unit: 'g', stateOverride: 'spice' },
      { key: 'cooking_oil', name: 'Cooking Oil (1 tsp)', quantity: 5, unit: 'ml', stateOverride: 'liquid' },
    ],
    steps: [
      'Boil 400 ml water in a vessel, add 50 g dry soya chunks and a pinch of salt, and simmer 4–5 minutes until soft.',
      'Drain hot water, rinse chunks in cool water, and gently squeeze out excess moisture.',
      'Heat 5 ml (1 tsp) cooking oil on medium heat; sauté 50 g chopped onion until translucent.',
      'Stir in 10 g ginger-garlic paste, turmeric, coriander powder, and garam masala for 30 seconds.',
      'Add 75 g chopped tomatoes and cook 4 minutes until soft masala forms.',
      'Fold in the boiled soya chunks with 80 ml warm water and simmer covered for 5 minutes.',
      'Garnish with fresh coriander and serve hot with steamed rice or whole-wheat chapati.',
    ],
    ingredientBenefits: '50 g dry soya chunks deliver 26 g complete plant protein plus 6.5 g fiber and iron at very low cost (~₹15 per bowl). Onions and tomatoes add antioxidants and vitamin C to assist plant-iron absorption.',
    ingredientLimitations: 'Contains soy allergen; minimal vitamin B12 and low fat, so pair with a small portion of whole grain or curd if not vegan.',
    storageInstructions: 'Refrigerate in an airtight glass container for up to 48 hours; reheat gently with 2 tbsp water.',
    safetyPrecautions: 'Always boil and rinse dry soya chunks thoroughly before sautéing for easy digestion. Discard if left at room temperature over 2 hours.',
  },
  {
    slug: 'paneer-stuffed-moong-dal-chilla',
    name: 'Paneer Stuffed Moong Dal Chilla',
    imageUrl: '/src/assets/images/recipe_paneer_moong_chilla_1796494679540.jpg',
    cuisine: 'Indian',
    mealSlot: 'breakfast',
    dietType: 'vegetarian',
    goalTags: ['high_protein', 'muscle_building', 'weight_loss', 'budget_friendly'],
    prepMinutes: 10,
    cookMinutes: 10,
    servings: 1,
    cookingTemp: 'Medium-low tawa heat (165°C)',
    rawIngredients: [
      { key: 'moong_dal_dry', name: 'Yellow Moong Dal (Dry, soaked)', quantity: 55, unit: 'g', stateOverride: 'dry' },
      { key: 'paneer', name: 'Grated Fresh Paneer', quantity: 75, unit: 'g', stateOverride: 'raw' },
      { key: 'onion', name: 'Finely Diced Onion', quantity: 35, unit: 'g', stateOverride: 'raw' },
      { key: 'capsicum_greens', name: 'Capsicum & Coriander', quantity: 35, unit: 'g', stateOverride: 'raw' },
      { key: 'cooking_oil', name: 'Ghee / Cooking Oil (1 tsp)', quantity: 5, unit: 'ml', stateOverride: 'liquid' },
    ],
    steps: [
      'Soak 55 g yellow moong dal for 2 hours, drain, and blend with ginger and 60 ml water into a smooth pouring batter.',
      'Grate 75 g paneer and mix with 35 g finely diced onion, 35 g capsicum, coriander, and roasted cumin.',
      'Warm a non-stick tawa on medium-low heat and brush lightly with 5 ml oil/ghee.',
      'Pour batter in a thin circle, cook 2 minutes until edges set, then spread paneer filling on one half.',
      'Cook 1 more minute, fold cleanly, and serve hot with mint chutney.',
    ],
    ingredientBenefits: 'Combines complete dairy protein from paneer with pulse amino acids and fiber from moong dal for nearly 28 g breakfast protein.',
    ingredientLimitations: 'Contains dairy (lactose/casein); requires 2 hours soaking ahead or ready moong flour.',
    storageInstructions: 'Best eaten fresh; cooked chillas keep refrigerated up to 24 hours.',
    safetyPrecautions: 'Ensure dal batter is cooked through completely so the center is firm and piping hot.',
  },
  {
    slug: 'tandoori-chicken-brown-rice-bowl',
    name: 'Tandoori Chicken Breast & Brown Rice Bowl',
    imageUrl: '/src/assets/images/recipe_tandoori_chicken_bowl_1796494680686.jpg',
    cuisine: 'Indian',
    mealSlot: 'dinner',
    dietType: 'non_vegetarian',
    goalTags: ['high_protein', 'muscle_building', 'weight_loss'],
    prepMinutes: 12,
    cookMinutes: 16,
    servings: 1,
    cookingTemp: '200°C air-fryer / grill pan medium-high',
    rawIngredients: [
      { key: 'chicken_breast', name: 'Skinless Chicken Breast (Raw)', quantity: 160, unit: 'g', stateOverride: 'raw' },
      { key: 'curd', name: 'Thick Curd Marinade', quantity: 40, unit: 'g', stateOverride: 'cooked' },
      { key: 'brown_rice_cooked', name: 'Cooked Brown Rice', quantity: 140, unit: 'g', stateOverride: 'cooked' },
      { key: 'capsicum_greens', name: 'Cucumber, Onion & Greens', quantity: 100, unit: 'g', stateOverride: 'raw' },
      { key: 'cooking_oil', name: 'Oil Brush (1 tsp)', quantity: 5, unit: 'ml', stateOverride: 'liquid' },
    ],
    steps: [
      'Score 160 g skinless chicken breast and coat in 40 g curd, turmeric, Kashmiri chilli, cumin, lemon juice, and ginger-garlic.',
      'Marinate 15 minutes (or overnight refrigerated). Brush with 5 ml oil.',
      'Grill or air-fry at 200°C for 13–15 minutes, turning halfway until internal temperature reaches 74°C.',
      'Rest chicken 3 minutes before slicing over 140 g warm brown rice and 100 g crisp cucumber salad.',
    ],
    ingredientBenefits: 'Delivers ~43 g complete lean protein with moderate complex carbohydrates and gut-friendly curd marinade.',
    ingredientLimitations: 'Non-vegetarian and contains small dairy amount in marinade (swap curd for lemon-olive-oil if dairy-free).',
    storageInstructions: 'Refrigerate cooked chicken in sealed container up to 3 days; reheat until steaming hot.',
    safetyPrecautions: 'Wash knives and cutting boards immediately after handling raw poultry; verify 74°C internal temperature with no pink juices.',
  },
  {
    slug: 'sprouted-moong-roasted-chana-chaat',
    name: 'Sprouted Moong & Roasted Chana Protein Chaat',
    imageUrl: '/src/assets/images/recipe_sprouts_chana_chaat_1796494680199.jpg',
    cuisine: 'Indian',
    mealSlot: 'snack',
    dietType: 'vegan',
    goalTags: ['budget_friendly', 'low_prep', 'weight_loss', 'high_protein'],
    prepMinutes: 6,
    cookMinutes: 3,
    servings: 1,
    cookingTemp: 'Quick 3-minute light steam',
    rawIngredients: [
      { key: 'sprouts_moong', name: 'Fresh Moong Sprouts', quantity: 100, unit: 'g', stateOverride: 'raw' },
      { key: 'roasted_chana', name: 'Roasted Chana (Split/Whole)', quantity: 35, unit: 'g', stateOverride: 'dry' },
      { key: 'peanuts', name: 'Roasted Peanuts', quantity: 15, unit: 'g', stateOverride: 'cooked' },
      { key: 'onion', name: 'Chopped Onion', quantity: 35, unit: 'g', stateOverride: 'raw' },
      { key: 'tomato', name: 'Chopped Tomato', quantity: 50, unit: 'g', stateOverride: 'raw' },
      { key: 'lemon_herbs', name: 'Lemon Juice & Chaat Masala', quantity: 10, unit: 'g', stateOverride: 'spice' },
    ],
    steps: [
      'Lightly steam 100 g moong sprouts for 3 minutes and cool slightly.',
      'Toss sprouts with 35 g crunchy roasted chana and 15 g roasted peanuts.',
      'Fold in diced onion, tomato, fresh coriander, chaat masala, and fresh lemon juice.',
      'Serve immediately while roasted chana remains crunchy.',
    ],
    ingredientBenefits: 'Budget snack under ₹25 packing ~21 g plant protein, 12 g fiber, iron, and vitamin C from lemon and tomato.',
    ingredientLimitations: 'Contains peanuts (allergen) and incomplete plant protein alone—combine with curd or whole-grain meal later in the day.',
    storageInstructions: 'Keep wet salad base and dry roasted chana separate; mix right before eating (max 24h refrigerated).',
    safetyPrecautions: 'Steaming sprouts briefly for 3 minutes significantly reduces foodborne bacteria risk compared to unwashed raw sprouts.',
  },
  {
    slug: 'oats-milk-banana-protein-bowl',
    name: 'Rolled Oats, Milk, Chia & Almond Protein Bowl',
    imageUrl: '/src/assets/images/meal_protein_breakfast_1796493277518.jpg',
    cuisine: 'Indian',
    mealSlot: 'breakfast',
    dietType: 'vegetarian',
    goalTags: ['budget_friendly', 'low_prep', 'weight_gain', 'muscle_building'],
    prepMinutes: 3,
    cookMinutes: 5,
    servings: 1,
    cookingTemp: 'Gentle simmer (90°C)',
    rawIngredients: [
      { key: 'oats_dry', name: 'Rolled Oats (Dry)', quantity: 55, unit: 'g', stateOverride: 'dry' },
      { key: 'toned_milk', name: 'Toned Milk', quantity: 250, unit: 'ml', stateOverride: 'liquid' },
      { key: 'banana', name: 'Sliced Ripe Banana', quantity: 100, unit: 'g', stateOverride: 'raw' },
      { key: 'chia_seeds', name: 'Soaked Chia Seeds', quantity: 10, unit: 'g', stateOverride: 'dry' },
      { key: 'almonds', name: 'Chopped Almonds', quantity: 12, unit: 'g', stateOverride: 'raw' },
      { key: 'pumpkin_seeds', name: 'Pumpkin Seeds', quantity: 10, unit: 'g', stateOverride: 'raw' },
    ],
    steps: [
      'Combine 55 g rolled oats, 250 ml toned milk, and 10 g chia seeds in a saucepan.',
      'Simmer gently on low-medium heat for 4–5 minutes while stirring until creamy.',
      'Pour into a bowl and top with 100 g sliced banana, 12 g chopped almonds, and 10 g pumpkin seeds.',
    ],
    ingredientBenefits: 'Pairs complete milk protein with oat beta-glucan, Omega-3 ALA from chia, and magnesium/zinc from pumpkin seeds and almonds (~22.5 g protein).',
    ingredientLimitations: 'Contains dairy and tree nuts; switch to fortified soy milk for a dairy-free vegan version.',
    storageInstructions: 'Can also be prepared as overnight oats and stored chilled up to 48 hours.',
    safetyPrecautions: 'Allow chia seeds to hydrate fully in milk before eating.',
  },
  {
    slug: 'boiled-egg-oats-masala-scramble',
    name: 'Boiled Eggs & Savory Oats Masala Bowl',
    imageUrl: '/src/assets/images/recipe_paneer_moong_chilla_1796494679540.jpg',
    cuisine: 'Indian',
    mealSlot: 'breakfast',
    dietType: 'eggetarian',
    goalTags: ['budget_friendly', 'low_prep', 'high_protein', 'weight_loss'],
    prepMinutes: 5,
    cookMinutes: 10,
    servings: 1,
    cookingTemp: 'Medium stovetop heat (170°C)',
    rawIngredients: [
      { key: 'eggs', name: 'Whole Eggs (3 large, boiled/scrambled)', quantity: 150, unit: 'g', stateOverride: 'cooked' },
      { key: 'oats_dry', name: 'Rolled Oats (Dry)', quantity: 40, unit: 'g', stateOverride: 'dry' },
      { key: 'onion', name: 'Chopped Onion', quantity: 40, unit: 'g', stateOverride: 'raw' },
      { key: 'tomato', name: 'Chopped Tomato', quantity: 50, unit: 'g', stateOverride: 'raw' },
      { key: 'cooking_oil', name: 'Cooking Oil (1 tsp)', quantity: 5, unit: 'ml', stateOverride: 'liquid' },
    ],
    steps: [
      'Boil 3 whole eggs for 9 minutes (or scramble in the pan); peel and slice.',
      'Sauté 40 g onion and 50 g tomato in 5 ml oil with turmeric and cumin.',
      'Stir in 40 g rolled oats and 140 ml hot water; simmer 4 minutes until porridge thickens.',
      'Top savory oats with sliced boiled eggs and fresh black pepper.',
    ],
    ingredientBenefits: 'Complete egg protein (~18.9 g) plus 5.4 g oat protein delivers ~25 g total protein for around ₹32.',
    ingredientLimitations: 'Contains eggs; check gluten-free label on oats if sensitive.',
    storageInstructions: 'Boiled eggs keep peeled or unpeeled up to 3 days refrigerated; cook oats fresh.',
    safetyPrecautions: 'Cook eggs completely until yolk and white are firm.',
  },
  {
    slug: 'tofu-lentil-spinach-curry',
    name: 'Firm Tofu, Masoor Dal & Spinach Stir-Fry Curry',
    imageUrl: '/src/assets/images/recipe_soya_chunks_curry_1796494679359.jpg',
    cuisine: 'Indian',
    mealSlot: 'dinner',
    dietType: 'vegan',
    goalTags: ['high_protein', 'muscle_building', 'weight_loss'],
    prepMinutes: 10,
    cookMinutes: 15,
    servings: 1,
    cookingTemp: 'Medium stovetop heat (170°C)',
    rawIngredients: [
      { key: 'tofu', name: 'Cubed Firm Tofu', quantity: 140, unit: 'g', stateOverride: 'raw' },
      { key: 'lentils_dry', name: 'Red Masoor Dal (Dry)', quantity: 40, unit: 'g', stateOverride: 'dry' },
      { key: 'capsicum_greens', name: 'Chopped Spinach & Greens', quantity: 100, unit: 'g', stateOverride: 'raw' },
      { key: 'tomato', name: 'Chopped Tomato', quantity: 70, unit: 'g', stateOverride: 'raw' },
      { key: 'cooking_oil', name: 'Oil (1 tsp)', quantity: 5, unit: 'ml', stateOverride: 'liquid' },
    ],
    steps: [
      'Simmer 40 g washed red masoor dal in 150 ml water with turmeric for 10 minutes until tender.',
      'Lightly pan-sear 140 g firm tofu cubes in 5 ml oil until golden on edges.',
      'Add tomato and cumin, cook 3 minutes, then fold in spinach and cooked masoor dal.',
      'Simmer 2 minutes until spinach wilts and flavors blend.',
    ],
    ingredientBenefits: 'Combines complete soy protein from calcium-set tofu with iron-rich masoor dal and spinach (~30 g plant protein).',
    ingredientLimitations: 'Contains soy allergen.',
    storageInstructions: 'Refrigerate up to 48 hours; reheat gently to steaming.',
    safetyPrecautions: 'Press tofu with clean paper towel before searing to avoid oil splatter.',
  },
  {
    slug: 'greek-yogurt-chia-peanut-parfait',
    name: 'Greek Yogurt, Chia & Peanut Protein Bowl',
    imageUrl: '/src/assets/images/recipe_sprouts_chana_chaat_1796494680199.jpg',
    cuisine: 'International',
    mealSlot: 'snack',
    dietType: 'vegetarian',
    goalTags: ['low_prep', 'high_protein', 'weight_gain'],
    prepMinutes: 4,
    cookMinutes: 0,
    servings: 1,
    cookingTemp: 'No-cook chilled preparation (4°C)',
    rawIngredients: [
      { key: 'greek_yogurt', name: 'Plain Greek Yogurt', quantity: 160, unit: 'g', stateOverride: 'cooked' },
      { key: 'chia_seeds', name: 'Pre-Soaked Chia Seeds', quantity: 12, unit: 'g', stateOverride: 'dry' },
      { key: 'peanuts', name: 'Crushed Roasted Peanuts', quantity: 20, unit: 'g', stateOverride: 'cooked' },
      { key: 'pumpkin_seeds', name: 'Pumpkin Seeds', quantity: 10, unit: 'g', stateOverride: 'raw' },
      { key: 'banana', name: 'Sliced Banana', quantity: 70, unit: 'g', stateOverride: 'raw' },
    ],
    steps: [
      'Hydrate 12 g chia seeds in 40 ml water for 10 minutes.',
      'Whisk 160 g cold plain Greek yogurt in a bowl until creamy.',
      'Fold in soaked chia, sliced banana, roasted peanuts, and pumpkin seeds.',
    ],
    ingredientBenefits: 'Zero-cook ~26.8 g protein snack combining fast/slow dairy proteins with minerals and fiber.',
    ingredientLimitations: 'Contains dairy and peanuts.',
    storageInstructions: 'Keep chilled below 4°C and eat within 12 hours of mixing nuts.',
    safetyPrecautions: 'Keep dairy refrigerated until serving.',
  },
  {
    slug: 'grilled-fish-rajma-power-plate',
    name: 'Spiced Fish Fillet & Rajma Power Plate',
    imageUrl: '/src/assets/images/recipe_tandoori_chicken_bowl_1796494680686.jpg',
    cuisine: 'Indian',
    mealSlot: 'lunch',
    dietType: 'non_vegetarian',
    goalTags: ['high_protein', 'muscle_building'],
    prepMinutes: 10,
    cookMinutes: 14,
    servings: 1,
    cookingTemp: 'Medium-high skillet (185°C)',
    rawIngredients: [
      { key: 'fish', name: 'Fresh Fish Fillet (Raw)', quantity: 150, unit: 'g', stateOverride: 'raw' },
      { key: 'rajma_cooked', name: 'Boiled Rajma (Cooked)', quantity: 120, unit: 'g', stateOverride: 'cooked' },
      { key: 'tomato', name: 'Tomato Masala Base', quantity: 70, unit: 'g', stateOverride: 'raw' },
      { key: 'capsicum_greens', name: 'Steamed Green Beans & Broccoli', quantity: 90, unit: 'g', stateOverride: 'raw' },
      { key: 'cooking_oil', name: 'Mustard / Olive Oil (1 tsp)', quantity: 5, unit: 'ml', stateOverride: 'liquid' },
    ],
    steps: [
      'Rub 150 g fish fillet with turmeric, black pepper, and lemon juice.',
      'Pan-sear fillet in 5 ml oil for 3–4 minutes per side until opaque and flaky (63°C internal).',
      'Warm 120 g fully boiled rajma with tomato and cumin in the same pan.',
      'Plate alongside 90 g steamed greens.',
    ],
    ingredientBenefits: 'Delivers ~43 g combined marine and bean protein plus Omega-3 fatty acids, iron, and high fiber.',
    ingredientLimitations: 'Contains finfish allergen; rajma requires pre-boiling.',
    storageInstructions: 'Consume cooked fish within 24–36 hours refrigerated.',
    safetyPrecautions: 'Always verify rajma was soaked and boiled vigorously prior to use, and inspect fish for pin bones.',
  },
  {
    slug: 'tuna-chickpea-lemon-salad',
    name: 'Tuna & Chickpea Mediterranean Protein Salad',
    imageUrl: '/src/assets/images/recipe_sprouts_chana_chaat_1796494680199.jpg',
    cuisine: 'International',
    mealSlot: 'lunch',
    dietType: 'non_vegetarian',
    goalTags: ['low_prep', 'high_protein', 'weight_loss'],
    prepMinutes: 7,
    cookMinutes: 0,
    servings: 1,
    cookingTemp: 'Chilled no-cook assembly',
    rawIngredients: [
      { key: 'tuna', name: 'Water-Packed Tuna (Drained)', quantity: 110, unit: 'g', stateOverride: 'cooked' },
      { key: 'chickpeas_boiled', name: 'Boiled Chickpeas', quantity: 100, unit: 'g', stateOverride: 'cooked' },
      { key: 'capsicum_greens', name: 'Cucumber, Bell Pepper & Greens', quantity: 100, unit: 'g', stateOverride: 'raw' },
      { key: 'onion', name: 'Finely Diced Red Onion', quantity: 30, unit: 'g', stateOverride: 'raw' },
      { key: 'cooking_oil', name: 'Olive Oil (1 tsp)', quantity: 5, unit: 'ml', stateOverride: 'liquid' },
      { key: 'lemon_herbs', name: 'Lemon Juice & Black Pepper', quantity: 10, unit: 'g', stateOverride: 'spice' },
    ],
    steps: [
      'Drain 110 g water-packed tuna cleanly.',
      'Combine with 100 g boiled chickpeas, 100 g chopped greens, and 30 g red onion.',
      'Whisk 5 ml olive oil with lemon juice and pepper, drizzle over salad, and toss.',
    ],
    ingredientBenefits: 'Ready in 7 minutes with ~39 g protein and 10 g fiber under 400 calories.',
    ingredientLimitations: 'Contains finfish; limit canned tuna to 2–3 times weekly.',
    storageInstructions: 'Store chilled up to 24 hours.',
    safetyPrecautions: 'Discard opened canned tuna if not refrigerated promptly.',
  },
  {
    slug: 'garlic-prawn-quinoa-bowl',
    name: 'Garlic Prawns & Quinoa Recovery Bowl',
    imageUrl: '/src/assets/images/recipe_tandoori_chicken_bowl_1796494680686.jpg',
    cuisine: 'International',
    mealSlot: 'dinner',
    dietType: 'non_vegetarian',
    goalTags: ['low_prep', 'high_protein', 'weight_loss'],
    prepMinutes: 8,
    cookMinutes: 8,
    servings: 1,
    cookingTemp: 'Medium-high skillet (180°C)',
    rawIngredients: [
      { key: 'prawns', name: 'Cleaned Prawns (Raw)', quantity: 140, unit: 'g', stateOverride: 'raw' },
      { key: 'quinoa_cooked', name: 'Cooked Quinoa', quantity: 140, unit: 'g', stateOverride: 'cooked' },
      { key: 'capsicum_greens', name: 'Broccoli & Spinach', quantity: 100, unit: 'g', stateOverride: 'raw' },
      { key: 'lemon_herbs', name: 'Garlic, Chilli Flakes & Lemon', quantity: 10, unit: 'g', stateOverride: 'spice' },
      { key: 'cooking_oil', name: 'Olive Oil (1 tsp)', quantity: 5, unit: 'ml', stateOverride: 'liquid' },
    ],
    steps: [
      'Pat dry 140 g peeled and deveined prawns.',
      'Warm 5 ml olive oil in skillet, sauté garlic 20 seconds, add prawns and cook 2 minutes per side until pink and opaque.',
      'Toss in broccoli and spinach for 2 minutes, squeeze lemon, and serve over 140 g warm quinoa.',
    ],
    ingredientBenefits: 'Complete shellfish protein plus complete pseudo-cereal quinoa delivering ~36.5 g protein at low fat.',
    ingredientLimitations: 'Contains crustacean shellfish allergen.',
    storageInstructions: 'Best eaten fresh; refrigerate max 24 hours.',
    safetyPrecautions: 'Do not overcook prawns (they curl into a C-shape when safely done at ~63°C); avoid if shellfish-allergic.',
  },
  {
    slug: 'lean-keema-multigrain-chapati',
    name: 'Lean Spiced Keema & Whole-Wheat Chapati',
    imageUrl: '/src/assets/images/recipe_soya_chunks_curry_1796494679359.jpg',
    cuisine: 'Indian',
    mealSlot: 'dinner',
    dietType: 'non_vegetarian',
    goalTags: ['high_protein', 'muscle_building', 'weight_gain'],
    prepMinutes: 10,
    cookMinutes: 18,
    servings: 1,
    cookingTemp: 'Medium stovetop heat (175°C)',
    rawIngredients: [
      { key: 'lean_meat', name: 'Lean Minced Meat (Raw)', quantity: 140, unit: 'g', stateOverride: 'raw' },
      { key: 'whole_wheat_chapati', name: 'Whole-Wheat Chapatis (2 pcs)', quantity: 80, unit: 'g', stateOverride: 'cooked' },
      { key: 'onion', name: 'Chopped Onion', quantity: 50, unit: 'g', stateOverride: 'raw' },
      { key: 'tomato', name: 'Chopped Tomato', quantity: 60, unit: 'g', stateOverride: 'raw' },
      { key: 'cooking_oil', name: 'Cooking Oil (1 tsp)', quantity: 5, unit: 'ml', stateOverride: 'liquid' },
    ],
    steps: [
      'Heat 5 ml oil, sauté 50 g onion and whole spices until fragrant.',
      'Add tomato and ginger-garlic paste; cook until soft.',
      'Add 140 g lean minced meat, break apart evenly, and simmer covered 12–15 minutes until internal temp reaches 74°C.',
      'Serve piping hot with 2 warm whole-wheat chapatis.',
    ],
    ingredientBenefits: 'High heme iron, zinc, B12, and ~38.8 g total protein paired with complex whole-wheat fiber.',
    ingredientLimitations: 'Contains gluten (chapati); keep lean meat cuts trimmed of visible fat.',
    storageInstructions: 'Refrigerate cooked keema up to 48 hours; reheat thoroughly.',
    safetyPrecautions: 'Minced meat has larger surface area—always cook thoroughly until steaming hot (74°C) with zero pink meat.',
  },
  {
    slug: 'roasted-chana-sattu-protein-shake',
    name: 'Roasted Chana Sattu & Milk Weight-Gain Shake',
    imageUrl: '/src/assets/images/meal_protein_breakfast_1796493277518.jpg',
    cuisine: 'Indian',
    mealSlot: 'snack',
    dietType: 'vegetarian',
    goalTags: ['budget_friendly', 'low_prep', 'weight_gain', 'muscle_building'],
    prepMinutes: 3,
    cookMinutes: 0,
    servings: 1,
    cookingTemp: 'No-cook chilled blend',
    rawIngredients: [
      { key: 'roasted_chana', name: 'Roasted Chana Sattu Flour', quantity: 45, unit: 'g', stateOverride: 'dry' },
      { key: 'toned_milk', name: 'Chilled Toned Milk', quantity: 250, unit: 'ml', stateOverride: 'liquid' },
      { key: 'peanuts', name: 'Roasted Peanuts / Nut Butter', quantity: 15, unit: 'g', stateOverride: 'cooked' },
      { key: 'banana', name: 'Ripe Banana', quantity: 100, unit: 'g', stateOverride: 'raw' },
    ],
    steps: [
      'Add 250 ml chilled milk, 45 g roasted chana sattu flour, 100 g banana, and 15 g roasted peanuts to a blender.',
      'Blend 30 seconds until smooth and frothy.',
      'Pour and consume fresh.',
    ],
    ingredientBenefits: 'Traditional Indian high-calorie protein shake delivering ~22.9 g protein and clean calories under ₹35.',
    ingredientLimitations: 'Contains dairy and peanuts; high calorie for weight-loss plans unless milk/peanuts are reduced.',
    storageInstructions: 'Consume immediately after blending for best texture.',
    safetyPrecautions: 'Ensure sattu flour is stored in a dry airtight jar away from moisture.',
  },
];

export const VERIFIED_PROTEIN_RECIPES = RAW_SEED_RECIPES.map((r) => {
  const calc = calculateRecipeFromIngredients(r.rawIngredients, r.servings);
  return {
    ...r,
    ingredients: calc.ingredients,
    caloriesPerServing: calc.caloriesPerServing,
    proteinPerServing: calc.proteinPerServing,
    carbsPerServing: calc.carbsPerServing,
    fatPerServing: calc.fatPerServing,
    fiberPerServing: calc.fiberPerServing,
    estimatedCostInr: calc.estimatedCostInr,
    sourceLabel: 'IFCT 2017 / USDA Verified',
  };
});

export interface WeeklyPlanGenerationResult {
  days: WeeklyProteinDay[];
  shoppingItems: Array<{
    ingredientName: string;
    quantityText: string;
    category: string;
    estimatedPriceInr: number;
  }>;
  weeklyCostInr: number;
  avgDailyProteinG: number;
}

export function buildWeeklyProteinPlan(params: {
  recipes: Array<{
    id: number;
    name: string;
    mealSlot: string;
    dietType: string;
    goalTags: string[];
    ingredients: RecipeIngredientDetail[];
    caloriesPerServing: number;
    proteinPerServing: number;
    estimatedCostInr: number;
  }>;
  dietaryPreference: string;
  userAllergies: string[];
  budgetFriendlyOnly?: boolean;
}): WeeklyPlanGenerationResult {
  const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const eligible = params.recipes.filter((r) => {
    if (!isDietCompatible(r.dietType, params.dietaryPreference)) return false;
    const ingText = r.ingredients.map((i) => i.name).join(' ');
    const allergensDetected: string[] = [];
    if (ingText.toLowerCase().includes('peanut')) allergensDetected.push('peanuts');
    if (ingText.toLowerCase().includes('paneer') || ingText.toLowerCase().includes('curd') || ingText.toLowerCase().includes('milk') || ingText.toLowerCase().includes('yogurt')) {
      allergensDetected.push('dairy');
    }
    if (ingText.toLowerCase().includes('soya') || ingText.toLowerCase().includes('tofu')) allergensDetected.push('soy');
    if (ingText.toLowerCase().includes('egg')) allergensDetected.push('eggs');
    if (ingText.toLowerCase().includes('fish') || ingText.toLowerCase().includes('tuna')) allergensDetected.push('fish');
    if (ingText.toLowerCase().includes('prawn')) allergensDetected.push('shellfish');
    if (hasAllergenConflict(allergensDetected, params.userAllergies)) return false;
    if (params.budgetFriendlyOnly && r.estimatedCostInr > 65) return false;
    return true;
  });

  const pool = eligible.length >= 4 ? eligible : params.recipes.filter((r) => isDietCompatible(r.dietType, params.dietaryPreference));
  const finalPool = pool.length > 0 ? pool : params.recipes;

  const slotMappings: Array<{ slot: WeeklyProteinMealSlot['slot']; matchSlots: string[] }> = [
    { slot: 'Breakfast', matchSlots: ['breakfast'] },
    { slot: 'Lunch', matchSlots: ['lunch', 'dinner'] },
    { slot: 'Evening Snack', matchSlots: ['snack'] },
    { slot: 'Dinner', matchSlots: ['dinner', 'lunch'] },
  ];

  const lastRecipeBySlot: Record<string, number | null> = {};
  const ingredientTotals = new Map<
    string,
    { unit: string; quantity: number; category: string; cost: number }
  >();

  const days: WeeklyProteinDay[] = dayNames.map((dayName, dayIdx) => {
    const meals: WeeklyProteinMealSlot[] = slotMappings.map((mapping, slotIdx) => {
      const slotCandidates = finalPool.filter((r) => mapping.matchSlots.includes(r.mealSlot));
      const candidates = slotCandidates.length > 0 ? slotCandidates : finalPool;

      // Avoid repeating the previous day's recipe for the same slot when >=2 options exist
      const nonRepeating = candidates.filter((c) => c.id !== lastRecipeBySlot[mapping.slot]);
      const pickList = nonRepeating.length > 0 ? nonRepeating : candidates;
      const chosen = pickList[(dayIdx + slotIdx) % pickList.length];
      lastRecipeBySlot[mapping.slot] = chosen.id;

      for (const ing of chosen.ingredients) {
        const key = `${ing.name.toLowerCase()}__${ing.unit}`;
        const prev = ingredientTotals.get(key);
        if (prev) {
          prev.quantity += ing.quantity;
          prev.cost += ing.estimatedCostInr;
        } else {
          ingredientTotals.set(key, {
            unit: ing.unit,
            quantity: ing.quantity,
            category: ing.category || 'Pantry',
            cost: ing.estimatedCostInr,
          });
        }
      }

      return {
        slot: mapping.slot,
        recipeId: chosen.id,
        recipeName: chosen.name,
        proteinG: chosen.proteinPerServing,
        calories: chosen.caloriesPerServing,
        estimatedCostInr: chosen.estimatedCostInr,
      };
    });

    const totalProteinG = Number(meals.reduce((s, m) => s + m.proteinG, 0).toFixed(1));
    const totalCalories = Math.round(meals.reduce((s, m) => s + m.calories, 0));
    const totalCostInr = Math.round(meals.reduce((s, m) => s + m.estimatedCostInr, 0));

    return {
      day: dayName,
      meals,
      totalProteinG,
      totalCalories,
      totalCostInr,
    };
  });

  const shoppingItems = Array.from(ingredientTotals.entries())
    .map(([key, val]) => {
      const rawName = key.split('__')[0];
      const displayName = rawName.replace(/\b\w/g, (c) => c.toUpperCase());
      const qtyRounded = Math.round(val.quantity);
      const formattedQty =
        val.unit === 'g' && qtyRounded >= 1000
          ? `${(qtyRounded / 1000).toFixed(2)} kg`
          : val.unit === 'ml' && qtyRounded >= 1000
          ? `${(qtyRounded / 1000).toFixed(2)} L`
          : `${qtyRounded} ${val.unit}`;
      return {
        ingredientName: displayName,
        quantityText: formattedQty,
        category: val.category,
        estimatedPriceInr: Math.max(5, Math.round(val.cost)),
      };
    })
    .sort((a, b) => a.category.localeCompare(b.category) || a.ingredientName.localeCompare(b.ingredientName));

  const weeklyCostInr = shoppingItems.reduce((s, i) => s + i.estimatedPriceInr, 0);
  const avgDailyProteinG = Number(
    (days.reduce((s, d) => s + d.totalProteinG, 0) / Math.max(1, days.length)).toFixed(1)
  );

  return {
    days,
    shoppingItems,
    weeklyCostInr,
    avgDailyProteinG,
  };
}

let proteinSeedPromise: Promise<void> | null = null;

export async function ensureProteinDataSeeded(): Promise<void> {
  if (proteinSeedPromise) return proteinSeedPromise;

  proteinSeedPromise = (async () => {
    try {
      const [{ count: pfCount }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(proteinFoods);

      if (pfCount === 0) {
        await db.insert(proteinFoods).values(
          VERIFIED_PROTEIN_FOODS.map((f) => ({
            slug: f.slug,
            name: f.name,
            category: f.category,
            dietType: f.dietType,
            stateLabel: f.stateLabel,
            servingSizeG: f.servingSizeG,
            proteinPer100g: f.proteinPer100g,
            caloriesPer100g: f.caloriesPer100g,
            carbsPer100g: f.carbsPer100g,
            fatPer100g: f.fatPer100g,
            fiberPer100g: f.fiberPer100g,
            vitaminsMinerals: f.vitaminsMinerals,
            estimatedPriceInr: f.estimatedPriceInr,
            priceUnitLabel: f.priceUnitLabel,
            isAffordableIndian: f.isAffordableIndian,
            proteinCompleteness: f.proteinCompleteness,
            benefitsSummary: f.benefitsSummary,
            muscleSupportNote: f.muscleSupportNote,
            weightGoalFit: f.weightGoalFit,
            allergiesAndRestrictions: f.allergiesAndRestrictions,
            sourceLabel: f.sourceLabel,
          }))
        );
      }

      const [{ count: prCount }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(proteinRecipes);

      if (prCount === 0) {
        await db.insert(proteinRecipes).values(
          VERIFIED_PROTEIN_RECIPES.map((r) => ({
            userId: null,
            slug: r.slug,
            name: r.name,
            imageUrl: r.imageUrl,
            cuisine: r.cuisine,
            mealSlot: r.mealSlot,
            dietType: r.dietType,
            goalTags: r.goalTags,
            prepMinutes: r.prepMinutes,
            cookMinutes: r.cookMinutes,
            servings: r.servings,
            cookingTemp: r.cookingTemp,
            ingredients: r.ingredients,
            steps: r.steps,
            ingredientBenefits: r.ingredientBenefits,
            ingredientLimitations: r.ingredientLimitations,
            storageInstructions: r.storageInstructions,
            safetyPrecautions: r.safetyPrecautions,
            caloriesPerServing: r.caloriesPerServing,
            proteinPerServing: r.proteinPerServing,
            carbsPerServing: r.carbsPerServing,
            fatPerServing: r.fatPerServing,
            fiberPerServing: r.fiberPerServing,
            estimatedCostInr: r.estimatedCostInr,
            sourceLabel: r.sourceLabel,
          }))
        );
      }
    } catch (error) {
      proteinSeedPromise = null;
      console.error('Failed to seed protein foods & recipes:', error);
      throw new Error('Protein food database initialization failed.', { cause: error });
    }
  })();

  return proteinSeedPromise;
}
