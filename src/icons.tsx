import {
  ArrowDownLeft, ArrowUpRight, Baby, Bike, BookOpen, BriefcaseBusiness, Calculator, Car, CarTaxiFront, Carrot, ChartColumn, ChevronLeft,
  ChevronRight, Clapperboard, Coffee, Coins, Delete, Dumbbell, Flag, Flame, Fuel, Gift, Globe, GraduationCap, Heart, HeartPulse, House, Landmark,
  List, Lock, Luggage, Milk, Package, PawPrint, Pill, Plane, Plus, Popcorn, ReceiptText, Repeat, School, Scissors, Shapes, Share2,
  Shirt, ShoppingBag, ShoppingBasket, ShoppingCart, SlidersHorizontal, Smartphone, Soup, Sprout, Stethoscope, Store, Tag,
  TrainFront, Tv, UsersRound, Utensils, Wifi, Wrench, X, Zap, type LucideIcon,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import type { Category } from './db'

const ui = {
  home: House, list: List, people: UsersRound, stats: ChartColumn, plus: Plus, gear: SlidersHorizontal, left: ChevronLeft,
  right: ChevronRight, close: X, gave: ArrowUpRight, got: ArrowDownLeft, repeat: Repeat, shapes: Shapes, globe: Globe, share: Share2, report: Flag, lock: Lock, calc: Calculator, back: Delete,
}
export function Icon({ name }: { name: keyof typeof ui }) {
  const Glyph = ui[name]
  return <Glyph className="icon" aria-hidden="true" />
}

/**
 * Categories are stored with an emoji, which keeps backups readable and older data working.
 * These are drawn as icons; any other emoji a person saved is shown as it is.
 */
export const categoryIcons: Record<string, [LucideIcon, string]> = {
  '🍽️': [Utensils, 'Food'], '☕': [Coffee, 'Coffee'], '🍛': [Soup, 'Meal'], '🛵': [Bike, 'Delivery'],
  '🛒': [ShoppingCart, 'Cart'], '🥦': [Carrot, 'Vegetables'], '🥛': [Milk, 'Milk'], '🧺': [ShoppingBasket, 'Basket'],
  '🛺': [Car, 'Car'], '⛽': [Fuel, 'Fuel'], '🚕': [CarTaxiFront, 'Taxi'], '🚆': [TrainFront, 'Train'], '✈️': [Plane, 'Plane'],
  '🛍️': [ShoppingBag, 'Shopping bag'], '👕': [Shirt, 'Shirt'], '📱': [Smartphone, 'Phone'],
  '🧾': [ReceiptText, 'Bill'], '💡': [Zap, 'Electricity'], '📶': [Wifi, 'Internet'], '🔥': [Flame, 'Gas'], '🏦': [Landmark, 'Bank'],
  '🏠': [House, 'House'], '🔧': [Wrench, 'Repair'], '💊': [HeartPulse, 'Health'], '💉': [Pill, 'Medicine'], '🩺': [Stethoscope, 'Doctor'],
  '🏋️': [Dumbbell, 'Gym'], '💇': [Scissors, 'Salon'], '🎬': [Clapperboard, 'Film'], '🍿': [Popcorn, 'Popcorn'], '📺': [Tv, 'TV'],
  '🧳': [Luggage, 'Luggage'], '📚': [School, 'School'], '🎓': [GraduationCap, 'Graduation'], '📖': [BookOpen, 'Book'],
  '👶': [Baby, 'Baby'], '🐾': [PawPrint, 'Pet'], '🌱': [Sprout, 'Plant'], '❤️': [Heart, 'Heart'],
  '💼': [BriefcaseBusiness, 'Briefcase'], '🏪': [Store, 'Shop'], '🎁': [Gift, 'Gift'], '💰': [Coins, 'Coins'],
  '📦': [Package, 'Box'], '🏷️': [Tag, 'Tag'],
}

export function Glyph({ emoji }: { emoji: string }) {
  const Drawn = categoryIcons[emoji]?.[0]
  return Drawn ? <Drawn className="icon" aria-hidden="true" /> : <span aria-hidden="true">{emoji}</span>
}

/** 137.5 degrees apart keeps neighbouring categories clearly different in hue. */
export const hue = (category?: Pick<Category, 'id' | 'parentId'>) =>
  ({ '--hue': ((category?.parentId || category?.id || 0) * 137.5) % 360 }) as CSSProperties

/** A tile in the main category's own tint, so a category and its subcategories read as one family. */
export function CategoryBadge({ category }: { category?: Pick<Category, 'id' | 'parentId' | 'emoji'> }) {
  return <span className="badge tinted" style={hue(category)}><Glyph emoji={category?.emoji ?? '🏷️'} /></span>
}
