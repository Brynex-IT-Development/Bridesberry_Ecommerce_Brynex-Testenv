'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { CartItem, SelectedAttribute } from '../types/cart';
import { Product } from '../types/product';

interface ProductVariantRef {
  id: string;
  name?: string;
  sku?: string;
}

export function resolveVariantForAttributes(
  product: Product,
  selectedAttributes: SelectedAttribute[],
  explicitVariantId?: string,
): ProductVariantRef | undefined {
  const variants = (product.variants || []) as ProductVariantRef[];
  if (variants.length === 0) return undefined;

  if (explicitVariantId) {
    const byId = variants.find((v) => v.id === explicitVariantId);
    if (byId) return byId;
  }

  if (selectedAttributes.length > 0) {
    for (const attr of selectedAttributes) {
      const expected = `${attr.name}: ${attr.value}`.toLowerCase();
      const valOnly = attr.value.toLowerCase();
      const matched = variants.find((v) => {
        const vName = (v.name || '').toLowerCase().trim();
        return vName === expected || vName === valOnly;
      });
      if (matched) return matched;
    }
  }

  return undefined;
}

export function buildCartItemId(
  productId: string,
  selectedAttributes: SelectedAttribute[],
  variantId?: string,
): string {
  const attributesString = selectedAttributes
    .map((attr) => `${attr.name}:${attr.value}`)
    .sort()
    .join('|');
  return variantId
    ? `${productId}::${variantId}::${attributesString}`
    : `${productId}-${attributesString}`;
}

interface CartContextType {
  cartItems: CartItem[];
  addToCart: (
    product: Product,
    quantity: number,
    selectedAttributes: SelectedAttribute[],
    variantId?: string,
  ) => void;
  setCartItemQuantity: (
    product: Product,
    quantity: number,
    selectedAttributes?: SelectedAttribute[],
    variantId?: string,
  ) => void;
  removeFromCart: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const hasHydratedRef = useRef(false);

  // Load cart from localStorage on mount without overwriting saved state first
  useEffect(() => {
    try {
      const savedCart = localStorage.getItem('jewel_cart');
      if (savedCart) {
        const parsedCart = JSON.parse(savedCart);
        if (Array.isArray(parsedCart)) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setCartItems(parsedCart);
        }
      }
    } catch (e) {
      console.error('Error loading cart:', e);
    } finally {
      hasHydratedRef.current = true;
    }
  }, []);

  // Sync cart to localStorage only after initial hydration has completed
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    try {
      localStorage.setItem('jewel_cart', JSON.stringify(cartItems));
    } catch (e) {
      console.error('Error saving cart:', e);
    }
  }, [cartItems]);

  const addToCart = (
    product: Product,
    quantity: number,
    selectedAttributes: SelectedAttribute[],
    explicitVariantId?: string,
  ) => {
    const resolvedVariant = resolveVariantForAttributes(
      product,
      selectedAttributes,
      explicitVariantId,
    );
    const variantId = explicitVariantId || resolvedVariant?.id;
    const itemId = buildCartItemId(product.id, selectedAttributes, variantId);

    setCartItems((prevItems) => {
      const existingItemIndex = prevItems.findIndex((item) => item.id === itemId);

      if (existingItemIndex > -1) {
        const newItems = [...prevItems];
        const currentQty = newItems[existingItemIndex].quantity;
        const targetQty = currentQty + quantity;

        if (targetQty > product.stock) {
          alert(
            `Only ${product.stock} units of "${product.title}" are available in stock. Your cart quantity has been set to the maximum available.`,
          );
          newItems[existingItemIndex] = {
            ...newItems[existingItemIndex],
            quantity: product.stock,
          };
        } else {
          newItems[existingItemIndex] = {
            ...newItems[existingItemIndex],
            quantity: targetQty,
          };
        }
        return newItems;
      } else {
        let addedQty = quantity;
        if (quantity > product.stock) {
          alert(
            `Only ${product.stock} units of "${product.title}" are available in stock. We have added the maximum available quantity to your cart.`,
          );
          addedQty = product.stock;
        }
        if (addedQty <= 0) {
          alert(`"${product.title}" is currently out of stock.`);
          return prevItems;
        }
        return [
          ...prevItems,
          {
            id: itemId,
            product,
            variantId,
            variantName: resolvedVariant?.name,
            quantity: addedQty,
            selectedAttributes,
          },
        ];
      }
    });
  };

  const setCartItemQuantity = (
    product: Product,
    quantity: number,
    selectedAttributes: SelectedAttribute[] = [],
    explicitVariantId?: string,
  ) => {
    const resolvedVariant = resolveVariantForAttributes(
      product,
      selectedAttributes,
      explicitVariantId,
    );
    const variantId = explicitVariantId || resolvedVariant?.id;
    const itemId = buildCartItemId(product.id, selectedAttributes, variantId);

    if (quantity <= 0) {
      setCartItems((prevItems) => prevItems.filter((item) => item.id !== itemId));
      return;
    }

    setCartItems((prevItems) => {
      const existingItemIndex = prevItems.findIndex((item) => item.id === itemId);
      const targetQty = Math.min(quantity, product.stock);

      if (existingItemIndex > -1) {
        const newItems = [...prevItems];
        newItems[existingItemIndex] = {
          ...newItems[existingItemIndex],
          variantId,
          variantName: resolvedVariant?.name,
          quantity: targetQty,
        };
        return newItems;
      } else {
        return [
          ...prevItems,
          {
            id: itemId,
            product,
            variantId,
            variantName: resolvedVariant?.name,
            quantity: targetQty,
            selectedAttributes,
          },
        ];
      }
    });
  };

  const removeFromCart = (itemId: string) => {
    setCartItems((prevItems) => prevItems.filter((item) => item.id !== itemId));
  };

  const updateQuantity = (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(itemId);
      return;
    }
    setCartItems((prevItems) =>
      prevItems.map((item) => {
        if (item.id === itemId) {
          if (quantity > item.product.stock) {
            alert(
              `Only ${item.product.stock} units of "${item.product.title}" are available in stock.`,
            );
            return { ...item, quantity: item.product.stock };
          }
          return { ...item, quantity };
        }
        return item;
      }),
    );
  };

  const clearCart = () => {
    setCartItems([]);
  };

  const cartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);

  const cartSubtotal = cartItems.reduce(
    (acc, item) => acc + item.product.price * item.quantity,
    0,
  );

  return (
    <CartContext.Provider
      value={{
        cartItems,
        addToCart,
        setCartItemQuantity,
        removeFromCart,
        updateQuantity,
        clearCart,
        cartCount,
        cartSubtotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
