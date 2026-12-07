'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Product } from '../../types/product';
import { useCart, buildCartItemId, resolveVariantForAttributes } from '../../context/CartContext';
import ProductImageGallery from './ProductImageGallery';
import ProductCard from './ProductCard';

interface ProductDetailsClientProps {
  product: Product;
  relatedProducts: Product[];
}

export default function ProductDetailsClient({
  product,
  relatedProducts,
}: ProductDetailsClientProps) {
  const router = useRouter();
  const { cartItems, setCartItemQuantity } = useCart();

  // Parse variants from backend product
  const parsedVariants = React.useMemo(() => {
    const rawVariants = (product.variants || []) as Array<{
      id: string;
      name: string;
      sku: string;
      sellingPrice?: string | number | null;
      isActive?: boolean;
      inventory?: { currentStock: number } | null;
    }>;

    const colors: { name: string; imageUrl?: string }[] = [];
    const sizes: string[] = [];

    rawVariants.forEach((v) => {
      const match = v.name?.match(/^([^:]+):\s*(.+)$/);
      if (match) {
        const opt = match[1].trim();
        const val = match[2].trim();
        if (opt.toLowerCase() === "color" || opt.toLowerCase() === "colour") {
          if (!colors.some((c) => c.name.toLowerCase() === val.toLowerCase())) {
            const matchedImg = product.productImages?.find((img) => {
              if (!img.altText) return false;
              const at = img.altText.toLowerCase().trim();
              const v = val.toLowerCase().trim();
              return (
                at === `color: ${v} | primary` ||
                at === `color: ${v}` ||
                at.startsWith(`color: ${v} |`) ||
                at.startsWith(`color: ${v}`) ||
                at === v
              );
            });
            colors.push({ name: val, imageUrl: matchedImg?.url });
          }
        } else if (opt.toLowerCase().includes("size") || opt.toLowerCase().includes("length")) {
          if (!sizes.includes(val)) sizes.push(val);
        }
      }
    });

    return { colors, sizes };
  }, [product.variants, product.productImages]);

  const [selectedColor, setSelectedColor] = useState<string>(
    parsedVariants.colors[0]?.name || ''
  );
  const [selectedSize, setSelectedSize] = useState<string>(
    parsedVariants.sizes[0] || ''
  );

  const selectedAttributes = React.useMemo(() => {
    const attributes: { name: string; value: string }[] = [];
    if (selectedColor) {
      attributes.push({ name: 'Color', value: selectedColor });
    }
    if (selectedSize) {
      attributes.push({ name: 'Size', value: selectedSize });
    }
    if (attributes.length === 0) {
      if (product.category === 'Rings') {
        attributes.push({ name: 'Ring Size', value: '7' });
      } else if (product.category === 'Necklaces') {
        attributes.push({ name: 'Length', value: '18 inches' });
      }
    }
    return attributes;
  }, [selectedColor, selectedSize, product.category]);

  const selectedVariant = React.useMemo(
    () => resolveVariantForAttributes(product, selectedAttributes),
    [product, selectedAttributes],
  );

  const activeCartItemId = buildCartItemId(product.id, selectedAttributes, selectedVariant?.id);

  // Find existing quantity in cart for this product + selected variant
  const existingCartItem = cartItems.find((item) => item.id === activeCartItemId);
  const initialQty = existingCartItem ? existingCartItem.quantity : (product.stock > 0 ? 1 : 0);

  const [quantity, setQuantity] = useState(initialQty);
  const [addedToCart, setAddedToCart] = useState(false);

  // Sync state if cartItems or selected variant changes
  React.useEffect(() => {
    if (existingCartItem) {
      setQuantity(existingCartItem.quantity);
    } else if (product.stock > 0) {
      setQuantity(1);
    }
  }, [existingCartItem, product.stock]);

  const activeColorImage = React.useMemo(() => {
    if (!selectedColor) return null;
    const found = parsedVariants.colors.find(
      (c) => c.name.toLowerCase() === selectedColor.toLowerCase()
    );
    return found?.imageUrl || null;
  }, [selectedColor, parsedVariants.colors]);

  const handleAddToCart = () => {
    if (product.stock <= 0 || quantity <= 0) return;
    setCartItemQuantity(product, quantity, selectedAttributes, selectedVariant?.id);
    setAddedToCart(true);
    setTimeout(() => setAddedToCart(false), 2000);
  };

  const handleBuyNow = () => {
    if (product.stock <= 0 || quantity <= 0) return;
    setCartItemQuantity(product, quantity, selectedAttributes, selectedVariant?.id);
    router.push('/cart');
  };

  const hasDiscount = product.discount > 0;

  return (
    <div className={`bg-white min-h-screen pt-24 sm:pt-32 text-left ${relatedProducts.length > 0 ? 'pb-8 sm:pb-16' : 'pb-2'}`}>
      <div className="w-full px-[6.5%] mx-auto max-w-none">
        
        {/* Main Columns Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch pb-4">
          
          {/* Left Column: Image Box (Col 6) */}
          <div className="lg:col-span-6">
            <ProductImageGallery images={product.images} selectedImageUrl={activeColorImage} />
          </div>

          {/* Right Column: Details (Col 6) */}
          <div className="lg:col-span-6 flex flex-col justify-start space-y-8">
            
            {/* Top Group */}
            <div className="space-y-6">
              <h1
                className="text-2xl sm:text-3xl font-semibold tracking-normal text-neutral-900 uppercase"
                style={{
                  fontFamily: 'Raleway, sans-serif',
                  fontWeight: 500,
                  lineHeight: '110%',
                }}
              >
                {product.title.toUpperCase()}
              </h1>

              {/* Stars row: 5 gold stars */}
              <div className="flex text-amber-500 gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <svg key={i} className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
                  </svg>
                ))}
              </div>

              {/* Pricing Section */}
              <div className="flex items-center gap-4">
                {/* Current Price */}
                <span
                  style={{
                    fontFamily: "'Google Sans Flex', 'Google Sans', sans-serif",
                    fontWeight: 600,
                    fontSize: '22px',
                    color: '#1E1E1E',
                  }}
                >
                  ₹ {product.price.toLocaleString('en-IN')}
                </span>
                
                {/* MRP Crossed out */}
                {hasDiscount && (
                  <span
                    style={{
                      fontFamily: 'Questrial, sans-serif',
                      fontWeight: 400,
                      fontSize: '16px',
                      color: '#9E9E9E',
                      textDecoration: 'line-through',
                    }}
                  >
                    MRP : ₹ {product.mrp.toLocaleString('en-IN')}
                  </span>
                )}

                {/* Discount Percentage */}
                {hasDiscount && (
                  <span
                    style={{
                      fontFamily: 'Questrial, sans-serif',
                      fontWeight: 500,
                      fontSize: '16px',
                      color: '#D32F2F',
                    }}
                  >
                    -{product.discount}%
                  </span>
                )}
              </div>

              {/* Variant Selectors (Colors & Sizes) */}
              {(parsedVariants.colors.length > 0 || parsedVariants.sizes.length > 0) && (
                <div className="space-y-4 pt-2 border-t border-neutral-100">
                  {/* Color Selector */}
                  {parsedVariants.colors.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-800 font-sans">
                          Color: <span className="font-normal text-neutral-600 normal-case">{selectedColor}</span>
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {parsedVariants.colors.map((c) => {
                          const isSelected = selectedColor.toLowerCase() === c.name.toLowerCase();
                          return (
                            <button
                              key={c.name}
                              type="button"
                              onClick={() => setSelectedColor(c.name)}
                              className={`flex items-center gap-2 px-3 py-1.5 border text-xs font-questrial rounded-sm transition-all cursor-pointer ${
                                isSelected
                                  ? "border-[#310C13] bg-[#310C13]/5 text-[#310C13] font-medium ring-1 ring-[#310C13]"
                                  : "border-neutral-250 bg-white text-neutral-700 hover:border-neutral-400"
                              }`}
                            >
                              {c.imageUrl && (
                                <div className="relative w-4 h-4 rounded-full overflow-hidden shrink-0 border border-neutral-200">
                                  <Image src={c.imageUrl} alt={c.name} fill className="object-cover" />
                                </div>
                              )}
                              <span>{c.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Size Selector */}
                  {parsedVariants.sizes.length > 0 && (
                    <div className="space-y-2">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-800 font-sans">
                        Size: <span className="font-normal text-neutral-600 normal-case">{selectedSize}</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        {parsedVariants.sizes.map((s) => {
                          const isSelected = selectedSize === s;
                          return (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setSelectedSize(s)}
                              className={`min-w-10 px-3 py-1.5 border text-xs font-questrial rounded-sm text-center transition-all cursor-pointer ${
                                isSelected
                                  ? "border-[#310C13] bg-[#310C13] text-white font-medium"
                                  : "border-neutral-250 bg-white text-neutral-700 hover:border-neutral-400"
                              }`}
                            >
                              {s}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Controls row: [ - 1 + ] [ BUY IT NOW ] [ ADD TO CART ] */}
              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Quantity selector */}
                  <div className="flex items-center border border-neutral-300 h-12 w-28 justify-between">
                    <button
                      onClick={() => setQuantity(q => Math.max(1, q - 1))}
                      disabled={product.stock <= 0 || quantity <= 1}
                      className="w-8 h-full flex items-center justify-center text-neutral-500 hover:text-black disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer font-questrial font-bold"
                    >
                      -
                    </button>
                    <span className="text-sm font-medium text-neutral-800 font-questrial">{quantity}</span>
                    <button
                      onClick={() => setQuantity(q => Math.min(product.stock, q + 1))}
                      disabled={product.stock <= 0 || quantity >= product.stock}
                      className="w-8 h-full flex items-center justify-center text-neutral-500 hover:text-black disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer font-questrial font-bold"
                    >
                      +
                    </button>
                  </div>

                  {/* BUY IT NOW */}
                  <button
                    onClick={handleBuyNow}
                    disabled={product.stock <= 0}
                    className="h-12 flex-1 sm:flex-none bg-[#310C13] hover:bg-[#4a101a] disabled:bg-neutral-200 disabled:text-neutral-400 text-white font-questrial text-[12px] uppercase tracking-widest px-6 sm:px-8 transition-colors flex items-center justify-center cursor-pointer font-medium"
                  >
                    {product.stock > 0 ? "Buy It Now" : "Out of Stock"}
                  </button>

                  {/* ADD TO CART */}
                  {product.stock > 0 && (
                    <button
                      onClick={handleAddToCart}
                      className={`h-12 w-full sm:w-auto border font-questrial text-[12px] uppercase tracking-widest px-6 sm:px-8 transition-colors flex items-center justify-center cursor-pointer font-medium ${
                        addedToCart
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                          : 'bg-white hover:bg-neutral-50 border-neutral-300 text-neutral-900'
                      }`}
                    >
                      {addedToCart ? '✓ Added To Bag' : 'Add To Cart'}
                    </button>
                  )}
                </div>

                {/* Low stock warning */}
                {product.stock > 0 && product.stock <= 10 && (
                  <p className="text-[11px] text-amber-600 font-semibold font-questrial tracking-wide">
                    ⚠️ Only {product.stock} units left in stock - order soon!
                  </p>
                )}
              </div>
            </div>

            {/* Text description details area */}
            <div className="space-y-4 pt-4 border-t border-neutral-100 font-questrial text-[13px] leading-[22px] text-neutral-600">
              
              {/* Description */}
              {product.description && (
                <div className="space-y-1">
                  <h4 className="font-semibold text-neutral-800 uppercase tracking-wider text-[11px]">Description</h4>
                  <p>{product.description}</p>
                </div>
              )}

              {/* Highlights */}
              {product.highlights && product.highlights.length > 0 && (
                <div className="space-y-1">
                  <h4 className="font-semibold text-neutral-800 uppercase tracking-wider text-[11px]">Highlights</h4>
                  <ul className="space-y-0.5 list-none pl-0">
                    {product.highlights.map((h, i) => (
                      <li key={i}>• {h}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Technical specs list */}
              {product.attributes && product.attributes.length > 0 && (
                <div className="text-neutral-700 flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                  {product.attributes.map((attr, i) => (
                    <React.Fragment key={attr.name}>
                      {i > 0 && <span className="text-neutral-300 select-none">•</span>}
                      <span>
                        <span className="font-semibold text-neutral-800">{attr.name} :</span> {attr.value}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              )}

            </div>

          </div>
        </div>

        {/* RELATED PRODUCTS */}
        {relatedProducts.length > 0 && (
          <div className="pt-8 sm:pt-12">
            {/* Section Header */}
            <div className="flex items-baseline justify-between mb-6 sm:mb-8 pb-2">
              <h2 className="font-raleway font-medium text-[24px] sm:text-[36px] leading-[100%] tracking-normal text-[#310C13]">
                You May Also Like
              </h2>
            </div>

            {/* Product Grid - matching New Arrivals */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-8">
              {relatedProducts.map((p) => (
                <ProductCard key={p.id} product={p} centered={true} />
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
