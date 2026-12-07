"use client";

import React from "react";
import Image from "next/image";
import { Upload, X } from "lucide-react";

export interface ProductImageSlot {
  role: "PRIMARY" | "HOVER" | "GALLERY_1" | "GALLERY_2";
  label: string;
  sublabel: string;
  url?: string;
  file?: File;
  previewUrl?: string;
}

interface ProductImageSlotGridProps {
  slots: ProductImageSlot[];
  onFileSelect: (index: number, file: File | null) => void;
  onRemove: (index: number, e: React.MouseEvent) => void;
  registerInputRef: (index: number, el: HTMLInputElement | null) => void;
  onSlotClick: (index: number) => void;
  altPrefix?: string;
  removeButtonTitlePrefix?: string;
  removeButtonCursorPointer?: boolean;
}

export default function ProductImageSlotGrid({
  slots,
  onFileSelect,
  onRemove,
  registerInputRef,
  onSlotClick,
  altPrefix,
  removeButtonTitlePrefix,
  removeButtonCursorPointer = false,
}: ProductImageSlotGridProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {slots.map((slot, index) => {
        const displayImg = slot.previewUrl || slot.url;

        return (
          <div
            key={slot.role}
            onClick={() => onSlotClick(index)}
            className={`relative aspect-[1/1.05] rounded-xl border flex flex-col items-center justify-center p-3 text-center cursor-pointer transition-all overflow-hidden ${
              displayImg
                ? "border-neutral-300 bg-neutral-50"
                : index === 0
                  ? "border-dashed border-[#E3B341] bg-[#FFFBF0] hover:bg-[#FFF6DC]"
                  : "border-dashed border-neutral-250 bg-neutral-50/60 hover:bg-neutral-100/60"
            }`}
          >
            <input
              type="file"
              ref={(el) => registerInputRef(index, el)}
              onChange={(e) => onFileSelect(index, e.target.files?.[0] || null)}
              accept="image/png, image/jpeg, image/webp"
              className="hidden"
            />

            {displayImg ? (
              <>
                <Image
                  src={displayImg}
                  alt={altPrefix ? `${altPrefix} - ${slot.label}` : slot.label}
                  fill
                  sizes="140px"
                  className="object-cover"
                />
                <button
                  type="button"
                  onClick={(e) => onRemove(index, e)}
                  className={`absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-neutral-900/80 hover:bg-neutral-900 text-white flex items-center justify-center transition-colors shadow-sm${removeButtonCursorPointer ? " cursor-pointer" : ""}`}
                  title={
                    removeButtonTitlePrefix
                      ? `Remove ${slot.label} for ${removeButtonTitlePrefix}`
                      : undefined
                  }
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <div className="absolute bottom-1.5 left-1.5 right-1.5 bg-black/60 backdrop-blur-2xs py-0.5 px-1.5 rounded text-[9px] text-white font-questrial text-center truncate pointer-events-none">
                  {slot.label}
                </div>
              </>
            ) : (
              <div className="space-y-1.5 pointer-events-none">
                <div
                  className={`w-9 h-9 rounded-lg mx-auto flex items-center justify-center ${
                    index === 0
                      ? "bg-[#F7E7BD] text-[#8C6A16]"
                      : "bg-neutral-200/70 text-neutral-500"
                  }`}
                >
                  <Upload className="w-4 h-4" />
                </div>
                <p
                  className={`text-[11px] font-semibold leading-tight ${
                    index === 0 ? "text-[#8C6A16]" : "text-neutral-700"
                  }`}
                >
                  {slot.label}
                </p>
                <p className="text-[9px] text-neutral-400 font-questrial">
                  {slot.sublabel}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
