"use client";

import React from "react";
import Image from "next/image";
import { Upload } from "lucide-react";
import { ProductImageSlot } from "./ProductImageSlotGrid";
import { formatINR } from "@/lib/utils";

interface ProductLivePreviewProps {
  productName: string;
  shortDescription: string;
  sellNum: number;
  mrpNum: number;
  discountPercent: number;
  imageSlots: ProductImageSlot[];
  previewSlots: ProductImageSlot[];
  primaryDisplayImage: string;
  allColorVariants: string[];
  variantImages: Record<string, ProductImageSlot[]>;
  activePreviewColor: string | null;
  onSelectPreviewColor: (color: string | null) => void;
}

export default function ProductLivePreview({
  productName,
  shortDescription,
  sellNum,
  mrpNum,
  discountPercent,
  imageSlots,
  previewSlots,
  primaryDisplayImage,
  allColorVariants,
  variantImages,
  activePreviewColor,
  onSelectPreviewColor,
}: ProductLivePreviewProps) {
  return (
    <div className="lg:col-span-5 sticky top-6">
      <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Header banner */}
        <div className="bg-[#1C1B19] text-white text-[10px] font-bold uppercase tracking-widest py-2 px-4 text-center">
          Live Customer Catalog Preview
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Main Photo Gallery */}
          <div className="relative aspect-[1/1.05] w-full bg-[#FAF9F6] rounded-xl overflow-hidden border border-neutral-150">
            {imageSlots[0].previewUrl || imageSlots[0].url ? (
              <Image
                src={primaryDisplayImage}
                alt={productName || "Product Preview"}
                fill
                sizes="(max-width: 1024px) 100vw, 420px"
                className="object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 font-questrial space-y-2 p-6 text-center">
                <Upload className="w-8 h-8 text-neutral-300" />
                <span className="text-xs">Primary product image will appear here</span>
              </div>
            )}
          </div>

          {/* Thumbnails row */}
          <div className="grid grid-cols-4 gap-2">
            {[0, 1, 2, 3].map((i) => {
              const slot = previewSlots[i];
              const thumb = slot?.previewUrl || slot?.url;
              return (
                <div
                  key={i}
                  className="relative aspect-square rounded-lg bg-neutral-100 overflow-hidden border border-neutral-200/80"
                >
                  {thumb ? (
                    <Image
                      src={thumb}
                      alt={slot?.label || `Thumb ${i + 1}`}
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] text-neutral-300 font-questrial">
                      {i === 0 ? "Main" : slot?.label || `Slot ${i + 1}`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Product Title */}
          <div className="pt-2">
            <h3
              style={{ fontFamily: "'Raleway', sans-serif" }}
              className="text-lg sm:text-xl font-medium text-neutral-900 leading-snug"
            >
              {productName || "Multi-Layered Necklace Stack for Women"}
            </h3>
          </div>

          {/* Price & Discount Bar */}
          <div className="flex items-baseline gap-2.5 pt-0.5">
            <span
              style={{ fontFamily: "'Google Sans Flex', 'Google Sans', sans-serif" }}
              className="text-lg font-bold text-neutral-900"
            >
              ₹ {formatINR(sellNum || 2399)}
            </span>

            {mrpNum > 0 && (
              <span className="text-xs text-neutral-400 line-through font-questrial">
                MRP : ₹ {formatINR(mrpNum)}
              </span>
            )}

            {discountPercent > 0 && (
              <span className="text-xs font-bold text-rose-600 font-questrial">
                -{discountPercent}%
              </span>
            )}
          </div>

          {/* Color Swatches Live Preview (interactive) */}
          {allColorVariants.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-neutral-100">
              <div className="flex items-center justify-between text-[11px] font-questrial">
                <span className="text-neutral-500">
                  Color:{" "}
                  <strong className="text-neutral-900 font-medium">
                    {activePreviewColor || allColorVariants[0]}
                  </strong>
                </span>
                {activePreviewColor && (
                  <button
                    type="button"
                    onClick={() => onSelectPreviewColor(null)}
                    className="text-[10px] text-[#C99213] hover:underline cursor-pointer"
                  >
                    Reset to Primary
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {allColorVariants.map((col) => {
                  const key = col.toLowerCase();
                  const slots = variantImages[key];
                  const primarySlot = slots?.[0];
                  const vImg = primarySlot?.previewUrl || primarySlot?.url;
                  const isSelected = (activePreviewColor || allColorVariants[0]) === col;
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => onSelectPreviewColor(col)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs transition-all cursor-pointer ${
                        isSelected
                          ? "border-[#C99213] bg-[#FFFBF0] text-[#8C6A16] font-medium shadow-2xs"
                          : "border-neutral-250 bg-white text-neutral-700 hover:border-neutral-400"
                      }`}
                    >
                      {vImg ? (
                        <div className="relative w-4 h-4 rounded-sm overflow-hidden shrink-0">
                          <Image src={vImg} alt={col} fill className="object-cover" />
                        </div>
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-neutral-300 shrink-0" />
                      )}
                      <span className="font-questrial text-[11px]">{col}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Buttons Mockup */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              className="w-full py-3 border border-neutral-300 text-neutral-800 rounded-sm text-[11px] font-medium uppercase tracking-wider font-questrial flex items-center justify-center gap-1.5 bg-white pointer-events-none"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.5"
                  d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                />
              </svg>
              <span>Add to Cart</span>
            </button>

            <button
              type="button"
              className="w-full py-3 bg-[#310C13] text-white rounded-sm text-[11px] font-medium uppercase tracking-wider font-questrial flex items-center justify-center pointer-events-none"
            >
              Buy It Now
            </button>
          </div>

          {/* Description Preview */}
          <div className="pt-2 space-y-1">
            <span className="text-[11px] font-semibold text-neutral-900 font-sans block">
              Description
            </span>
            <p className="text-xs text-neutral-500 font-questrial leading-relaxed">
              {shortDescription ||
                "Elevate your style with this elegant multi-layered necklace stack, designed to create a chic layered look effortlessly. Featuring delicate chains and a polished finish, it's the perfect accessory for both everyday wear and special occasions."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
