import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CartItem, Product } from './api';

const STORAGE_KEY = 'ds_cart_v1';

function load(): CartItem[] {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
}

export function useCartState() {
  const [items, setItems] = useState<CartItem[]>(load);
  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); }, [items]);

  const add = (product: Product, quantity = 1) =>
    setItems(prev => {
      const existing = prev.find(i => i.product.id === product.id);
      return existing
        ? prev.map(i => i.product.id === product.id ? { ...i, quantity: Math.min(i.quantity + quantity, 10) } : i)
        : [...prev, { product, quantity }];
    });
  const remove = (id: string) => setItems(prev => prev.filter(i => i.product.id !== id));
  const clear = () => setItems([]);
  const totalCents = items.reduce((s, i) => s + i.product.price_cents * i.quantity, 0);
  const count = items.reduce((s, i) => s + i.quantity, 0);
  return { items, add, remove, clear, totalCents, count };
}

export type Cart = ReturnType<typeof useCartState>;
const CartContext = createContext<Cart | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  return <CartContext.Provider value={useCartState()}>{children}</CartContext.Provider>;
}
export function useCart(): Cart {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart hors CartProvider');
  return ctx;
}

export const formatPrice = (cents: number, currency: string) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(cents / 100);
export const formatSize = (bytes?: number | null) =>
  !bytes ? '—' : bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} Mo` : `${Math.round(bytes / 1024)} Ko`;
