import {
  BedDouble, Bike, Building2, Coffee, Cross, Croissant, Drumstick, Flame,
  Flower2, Footprints, Gem, Hammer, HeartPulse, Leaf, Monitor, Package,
  Printer, Scissors, Shirt, ShoppingBasket, ShoppingCart, Smartphone,
  Sparkles, Sprout, Store, Utensils, Watch, Wrench,
} from 'lucide-react'

export const categoryIcons = {
  medical: Cross,
  clinics: HeartPulse,
  restaurants: Utensils,
  hotels: BedDouble,
  grocery: ShoppingBasket,
  supermarkets: ShoppingCart,
  clothing: Shirt,
  electronics: Monitor,
  mobile: Smartphone,
  bakeries: Croissant,
  coffee: Coffee,
  produce: Flower2,
  salons: Scissors,
  hardware: Hammer,
  auto: Bike,
  repair: Wrench,
  other: Store,
}

export const categoryIdIcons = {
  slippers: Footprints,
  xerox: Printer,
  'beauty-parlour': Sparkles,
  enterprises: Building2,
  tailor: Scissors,
  kirana: ShoppingBasket,
  'pan-shop': Leaf,
  mechanic: Wrench,
  watches: Watch,
  'chicken-mutton': Drumstick,
  jewellery: Gem,
  agriculture: Sprout,
  'fast-food': Flame,
  wholesale: Package,
}

export function getCategoryIcon(category) {
  return categoryIdIcons[category?.id] || categoryIcons[category?.icon] || Store
}
