"use client";

import React from "react";

interface QuickCreateCategoryModalProps {
  mainCategory: string;
  newCategoryName: string;
  onNewCategoryNameChange: (value: string) => void;
  isCreatingCat: boolean;
  catModalError: string | null;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export default function QuickCreateCategoryModal({
  mainCategory,
  newCategoryName,
  onNewCategoryNameChange,
  isCreatingCat,
  catModalError,
  onClose,
  onSubmit,
}: QuickCreateCategoryModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-questrial"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl relative border border-neutral-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 font-sans">
            Create New Category
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center text-neutral-500 text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>

        {catModalError && (
          <p className="text-[11px] text-red-500 font-medium bg-red-50 p-2 rounded-lg border border-red-100">
            {catModalError}
          </p>
        )}

        <form onSubmit={onSubmit} className="space-y-3.5">
          <div>
            <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">
              Main Category
            </label>
            <div className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-semibold text-neutral-800">
              {mainCategory}
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">
              Category Name *
            </label>
            <input
              type="text"
              placeholder="e.g. Chokers, Bangles, Anklets..."
              value={newCategoryName}
              onChange={(e) => onNewCategoryNameChange(e.target.value)}
              autoFocus
              className="w-full px-3 py-2 border border-neutral-250 rounded-lg text-xs text-neutral-800 focus:outline-none focus:border-[#C99213] focus:ring-1 focus:ring-[#C99213] transition-all bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isCreatingCat}
              className="px-4 py-2 border border-neutral-300 rounded-lg text-xs text-neutral-700 hover:bg-neutral-50 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreatingCat}
              className="px-4 py-2 bg-neutral-900 text-white rounded-lg text-xs font-semibold hover:bg-neutral-800 cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
            >
              {isCreatingCat ? (
                <>
                  <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Creating...</span>
                </>
              ) : (
                <span>Create & Select</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
