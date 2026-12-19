import type { Food, ObservationCategory } from '../types/models'

type SeedFood = Omit<Food, 'id' | 'isCustom' | 'isFavorite' | 'createdAt'>

const now = () => new Date().toISOString()

const seed: SeedFood[] = [
  { name: 'Idli', category: 'Breakfast', servingSize: 2, servingUnit: 'pieces', calories: 116, protein: 3.4, carbs: 24, fat: 0.6, fibre: 1.2 },
  { name: 'Plain dosa', category: 'Breakfast', servingSize: 1, servingUnit: 'medium', calories: 133, protein: 3.9, carbs: 18, fat: 5, fibre: 1.5 },
  { name: 'Masala dosa', category: 'Breakfast', servingSize: 1, servingUnit: 'medium', calories: 250, protein: 5.5, carbs: 36, fat: 9, fibre: 2.8 },
  { name: 'Ven pongal', category: 'Breakfast', servingSize: 1, servingUnit: 'cup', calories: 310, protein: 8, carbs: 44, fat: 11, fibre: 3.2 },
  { name: 'Upma', category: 'Breakfast', servingSize: 1, servingUnit: 'cup', calories: 250, protein: 6, carbs: 40, fat: 7, fibre: 3 },
  { name: 'Poha', category: 'Breakfast', servingSize: 1, servingUnit: 'cup', calories: 250, protein: 5, carbs: 45, fat: 6, fibre: 2 },
  { name: 'Ragi porridge', category: 'Breakfast', servingSize: 1, servingUnit: 'cup', calories: 180, protein: 5, carbs: 34, fat: 3, fibre: 4.5 },
  { name: 'Oats with milk', category: 'Breakfast', servingSize: 1, servingUnit: 'bowl', calories: 190, protein: 8, carbs: 30, fat: 5, fibre: 4 },
  { name: 'Besan chilla', category: 'Breakfast', servingSize: 2, servingUnit: 'pieces', calories: 210, protein: 10, carbs: 24, fat: 8, fibre: 5 },
  { name: 'Idiyappam', category: 'Breakfast', servingSize: 2, servingUnit: 'pieces', calories: 160, protein: 3, carbs: 35, fat: 0.6, fibre: 1 },
  { name: 'Steamed white rice', category: 'Grains', servingSize: 1, servingUnit: 'cup', calories: 205, protein: 4.3, carbs: 45, fat: 0.4, fibre: 0.6 },
  { name: 'Brown rice', category: 'Grains', servingSize: 1, servingUnit: 'cup', calories: 215, protein: 5, carbs: 45, fat: 1.8, fibre: 3.5 },
  { name: 'Chapati', category: 'Grains', servingSize: 1, servingUnit: 'medium', calories: 104, protein: 3, carbs: 18, fat: 2.5, fibre: 2.5 },
  { name: 'Ragi mudde', category: 'Grains', servingSize: 1, servingUnit: 'medium', calories: 180, protein: 4, carbs: 38, fat: 1.2, fibre: 4.8 },
  { name: 'Quinoa, cooked', category: 'Grains', servingSize: 1, servingUnit: 'cup', calories: 222, protein: 8, carbs: 39, fat: 3.6, fibre: 5 },
  { name: 'Whole wheat bread', category: 'Grains', servingSize: 1, servingUnit: 'slice', calories: 70, protein: 3.5, carbs: 12, fat: 1, fibre: 2 },
  { name: 'Khichdi', category: 'Meals', servingSize: 1, servingUnit: 'cup', calories: 250, protein: 9, carbs: 40, fat: 6, fibre: 5 },
  { name: 'Lemon rice', category: 'Meals', servingSize: 1, servingUnit: 'cup', calories: 280, protein: 5, carbs: 48, fat: 8, fibre: 2 },
  { name: 'Dal (toor)', category: 'Protein', servingSize: 1, servingUnit: 'cup', calories: 198, protein: 12, carbs: 28, fat: 5, fibre: 7 },
  { name: 'Sambar', category: 'Meals', servingSize: 1, servingUnit: 'cup', calories: 120, protein: 6, carbs: 16, fat: 4, fibre: 4 },
  { name: 'Rasam', category: 'Meals', servingSize: 1, servingUnit: 'cup', calories: 60, protein: 2, carbs: 9, fat: 1.5, fibre: 1.5 },
  { name: 'Boiled egg', category: 'Protein', servingSize: 1, servingUnit: 'egg', calories: 78, protein: 6.3, carbs: 0.6, fat: 5.3, fibre: 0 },
  { name: 'Egg omelette', category: 'Protein', servingSize: 2, servingUnit: 'eggs', calories: 190, protein: 13, carbs: 2, fat: 14, fibre: 0 },
  { name: 'Paneer', category: 'Protein', servingSize: 100, servingUnit: 'g', calories: 265, protein: 18, carbs: 3.4, fat: 20, fibre: 0 },
  { name: 'Soya chunks, cooked', category: 'Protein', servingSize: 1, servingUnit: 'cup', calories: 220, protein: 26, carbs: 16, fat: 5, fibre: 6 },
  { name: 'Tofu', category: 'Protein', servingSize: 100, servingUnit: 'g', calories: 76, protein: 8, carbs: 1.9, fat: 4.8, fibre: 0.3 },
  { name: 'Chicken curry', category: 'Protein', servingSize: 1, servingUnit: 'cup', calories: 250, protein: 25, carbs: 6, fat: 14, fibre: 1 },
  { name: 'Grilled fish', category: 'Protein', servingSize: 100, servingUnit: 'g', calories: 136, protein: 24, carbs: 0, fat: 4.5, fibre: 0 },
  { name: 'Sprouts', category: 'Protein', servingSize: 1, servingUnit: 'cup', calories: 125, protein: 9, carbs: 18, fat: 1, fibre: 6 },
  { name: 'Sundal', category: 'Snacks', servingSize: 1, servingUnit: 'cup', calories: 210, protein: 9, carbs: 28, fat: 7, fibre: 7 },
  { name: 'Groundnuts, roasted', category: 'Nuts', servingSize: 30, servingUnit: 'g', calories: 170, protein: 7.5, carbs: 5, fat: 14, fibre: 2.5 },
  { name: 'Almonds', category: 'Nuts', servingSize: 10, servingUnit: 'pieces', calories: 70, protein: 2.6, carbs: 2.5, fat: 6, fibre: 1.5 },
  { name: 'Walnuts', category: 'Nuts', servingSize: 30, servingUnit: 'g', calories: 196, protein: 4.5, carbs: 4, fat: 19.5, fibre: 2 },
  { name: 'Milk, full fat', category: 'Dairy', servingSize: 1, servingUnit: 'cup', calories: 150, protein: 8, carbs: 12, fat: 8, fibre: 0 },
  { name: 'Curd', category: 'Dairy', servingSize: 1, servingUnit: 'cup', calories: 98, protein: 8, carbs: 7.5, fat: 4, fibre: 0 },
  { name: 'Greek yogurt', category: 'Dairy', servingSize: 1, servingUnit: 'cup', calories: 130, protein: 17, carbs: 8, fat: 3.5, fibre: 0 },
  { name: 'Buttermilk', category: 'Dairy', servingSize: 1, servingUnit: 'cup', calories: 50, protein: 3.5, carbs: 5, fat: 1.5, fibre: 0 },
  { name: 'Ghee', category: 'Fats', servingSize: 1, servingUnit: 'tsp', calories: 45, protein: 0, carbs: 0, fat: 5, fibre: 0 },
  { name: 'Apple', category: 'Fruit', servingSize: 1, servingUnit: 'medium', calories: 95, protein: 0.5, carbs: 25, fat: 0.3, fibre: 4.4 },
  { name: 'Banana', category: 'Fruit', servingSize: 1, servingUnit: 'medium', calories: 105, protein: 1.3, carbs: 27, fat: 0.4, fibre: 3.1 },
  { name: 'Orange', category: 'Fruit', servingSize: 1, servingUnit: 'medium', calories: 62, protein: 1.2, carbs: 15, fat: 0.2, fibre: 3.1 },
  { name: 'Papaya', category: 'Fruit', servingSize: 1, servingUnit: 'cup', calories: 62, protein: 0.7, carbs: 16, fat: 0.4, fibre: 2.5 },
  { name: 'Guava', category: 'Fruit', servingSize: 1, servingUnit: 'medium', calories: 68, protein: 2.6, carbs: 14, fat: 1, fibre: 5.4 },
  { name: 'Dates', category: 'Fruit', servingSize: 2, servingUnit: 'pieces', calories: 40, protein: 0.4, carbs: 10, fat: 0.1, fibre: 1 },
  { name: 'Mixed vegetables', category: 'Vegetable', servingSize: 1, servingUnit: 'cup', calories: 120, protein: 5, carbs: 18, fat: 3, fibre: 6 },
  { name: 'Spinach, cooked', category: 'Vegetable', servingSize: 1, servingUnit: 'cup', calories: 40, protein: 5, carbs: 7, fat: 0.5, fibre: 4 },
  { name: 'Tomato', category: 'Vegetable', servingSize: 1, servingUnit: 'medium', calories: 22, protein: 1.1, carbs: 4.8, fat: 0.2, fibre: 1.5 },
  { name: 'Vegetable salad', category: 'Vegetable', servingSize: 1, servingUnit: 'bowl', calories: 90, protein: 3, carbs: 14, fat: 3, fibre: 5 },
  { name: 'Coconut chutney', category: 'Snacks', servingSize: 2, servingUnit: 'tbsp', calories: 90, protein: 2, carbs: 5, fat: 7, fibre: 2 },
  { name: 'Medu vada', category: 'Snacks', servingSize: 1, servingUnit: 'piece', calories: 130, protein: 4, carbs: 14, fat: 7, fibre: 2 },
  { name: 'Filter coffee with milk', category: 'Beverages', servingSize: 1, servingUnit: 'cup', calories: 90, protein: 4, carbs: 10, fat: 4, fibre: 0 },
  { name: 'Tea with milk', category: 'Beverages', servingSize: 1, servingUnit: 'cup', calories: 70, protein: 3, carbs: 8, fat: 2.5, fibre: 0 },
  { name: 'Protein shake', category: 'Beverages', servingSize: 1, servingUnit: 'scoop', calories: 120, protein: 24, carbs: 3, fat: 1.5, fibre: 0.5 },
  { name: 'Honey', category: 'Fats', servingSize: 1, servingUnit: 'tbsp', calories: 64, protein: 0, carbs: 17, fat: 0, fibre: 0 },
]

export const SEED_FOODS: Food[] = seed.map((food, index) => ({
  ...food,
  id: `seed-food-${food.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || index}`,
  isCustom: false,
  isFavorite: false,
  createdAt: now(),
}))

export const DEFAULT_OBSERVATION_CATEGORIES: ObservationCategory[] = [
  { name: 'Skin changes', color: '#b293d6' },
  { name: 'Acne', color: '#e48fa0' },
  { name: 'Hair changes', color: '#d8ba8d' },
  { name: 'Bloating', color: '#a9c9ae' },
  { name: 'Fatigue', color: '#9671c2' },
  { name: 'Physical discomfort', color: '#f49d73' },
  { name: 'Energy changes', color: '#7eab86' },
].map((category, index) => ({
  ...category,
  id: `default-observation-${index}`,
  isCustom: false,
  createdAt: now(),
}))
