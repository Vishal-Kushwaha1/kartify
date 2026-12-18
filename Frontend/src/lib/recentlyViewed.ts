import type { Product } from "@/types/type";

const KEY = "kartify_recently_viewed";
const MAX_ITEMS = 6;

export const getRecentlyViewed = (): Product[] => {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const addRecentlyViewed = (product: Product) => {
  try {
    const current = getRecentlyViewed().filter((p) => p.id !== product.id);
    const next = [product, ...current].slice(0, MAX_ITEMS);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
};
