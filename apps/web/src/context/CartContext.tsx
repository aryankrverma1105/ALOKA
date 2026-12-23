import React, { createContext, useContext, useState } from 'react';
import { apiRequest } from '../lib/api';

export interface LocalBagItem {
  variantId: string;
  shopifyVariantId?: string | null;
  productTitle: string;
  variantTitle: string;
  sku: string;
  pricePaise: number;
  imageUrl: string;
  quantity: number;
}

interface CartContextValue {
  items: LocalBagItem[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  addItem: (item: Omit<LocalBagItem, 'quantity'>, qty?: number) => void;
  updateQty: (variantId: string, qty: number) => void;
  removeItem: (variantId: string) => void;
  clearBag: () => void;
  totalQuantity: number;
  subtotalPaise: number;
  checkoutBusy: boolean;
  checkoutError: string | null;
  proceedToShopifyCheckout: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = 'aloka_bag_v1';

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<LocalBagItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const persist = (next: LocalBagItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const addItem = (item: Omit<LocalBagItem, 'quantity'>, qty = 1) => {
    setCheckoutError(null);
    const existing = items.find((i) => i.variantId === item.variantId);
    if (existing) {
      persist(items.map((i) => (i.variantId === item.variantId ? { ...i, quantity: i.quantity + qty } : i)));
    } else {
      persist([...items, { ...item, quantity: qty }]);
    }
    setDrawerOpen(true);
  };

  const updateQty = (variantId: string, qty: number) => {
    if (qty <= 0) {
      removeItem(variantId);
      return;
    }
    persist(items.map((i) => (i.variantId === variantId ? { ...i, quantity: qty } : i)));
  };

  const removeItem = (variantId: string) => {
    persist(items.filter((i) => i.variantId !== variantId));
  };

  const clearBag = () => persist([]);

  const totalQuantity = items.reduce((s, i) => s + i.quantity, 0);
  const subtotalPaise = items.reduce((s, i) => s + i.pricePaise * i.quantity, 0);

  /**
   * Delegates checkout directly to Shopify's native hosted checkout via the backend Storefront API proxy.
   * Never trusts client prices and never duplicates Shopify payment processing.
   */
  const proceedToShopifyCheckout = async () => {
    setCheckoutBusy(true);
    setCheckoutError(null);
    try {
      const shopifyLines = items
        .filter((i) => Boolean(i.shopifyVariantId))
        .map((i) => ({ merchandiseId: i.shopifyVariantId!, quantity: i.quantity }));

      if (shopifyLines.length === 0) {
        setCheckoutError(
          'Shopify checkout credentials or variant mappings are not yet configured for this environment. Connect your Shopify store in Admin → Shopify Connection to enable live hosted checkout.'
        );
        return;
      }

      const res = await apiRequest<{ data: { checkoutUrl: string } }>('/shopify/cart', {
        method: 'POST',
        body: JSON.stringify({ lines: shopifyLines }),
      });
      if (res.data?.checkoutUrl) {
        window.location.href = res.data.checkoutUrl;
      }
    } catch (err) {
      setCheckoutError((err as Error).message || 'Could not initialize Shopify checkout.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  return (
    <CartContext.Provider
      value={{
        items,
        drawerOpen,
        setDrawerOpen,
        addItem,
        updateQty,
        removeItem,
        clearBag,
        totalQuantity,
        subtotalPaise,
        checkoutBusy,
        checkoutError,
        proceedToShopifyCheckout,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
