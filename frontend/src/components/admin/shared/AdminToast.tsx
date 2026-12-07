"use client";

import React from "react";

interface AdminToastProps {
  message: string | null;
  className?: string;
  icon?: React.ReactNode;
}

const DEFAULT_TOAST_CLASS =
  "fixed top-24 right-6 z-50 bg-[#1C1B19] text-white border border-[#C99213] rounded-lg shadow-xl px-5 py-3 text-xs font-semibold flex items-center space-x-2 animate-bounce";

export default function AdminToast({
  message,
  className = DEFAULT_TOAST_CLASS,
  icon,
}: AdminToastProps) {
  if (!message) return null;

  return (
    <div className={className}>
      {icon ?? (
        <svg
          className="w-4 h-4 text-[#C99213]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      )}
      <span>{message}</span>
    </div>
  );
}
