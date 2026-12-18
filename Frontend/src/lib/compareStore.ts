import type { Product } from "@/types/type";

const STORAGE_KEY = "kartify_compare_products";
export const COMPARE_EVENT = "kartify-compare-updated";
export const MAX_COMPARE = 3;

export const getCompareList = (): Product[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const toggleCompareProduct = (
  product: Product,
): { list: Product[]; added: boolean; limitReached?: boolean } => {
  const current = getCompareList();
  const exists = current.some((p) => p.id === product.id);

  if (exists) {
    const next = current.filter((p) => p.id !== product.id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(COMPARE_EVENT));
    return { list: next, added: false };
  }

  if (current.length >= MAX_COMPARE) {
    return { list: current, added: false, limitReached: true };
  }

  const next = [...current, product];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(COMPARE_EVENT));
  return { list: next, added: true };
};

export const removeCompareProduct = (productId: string): Product[] => {
  const next = getCompareList().filter((p) => p.id !== productId);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(COMPARE_EVENT));
  return next;
};

export const clearCompareList = () => {
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(COMPARE_EVENT));
};
