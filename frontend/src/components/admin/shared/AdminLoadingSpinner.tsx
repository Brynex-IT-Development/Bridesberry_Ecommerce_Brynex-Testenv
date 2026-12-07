"use client";

import React from "react";

interface AdminLoadingSpinnerProps {
  message?: string;
}

export default function AdminLoadingSpinner({
  message = "Checking admin session...",
}: AdminLoadingSpinnerProps) {
  return (
    <div className="min-h-screen bg-[#F8F8F8] flex items-center justify-center">
      <div className="text-center space-y-2">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#c59b27] mx-auto"></div>
        <p className="text-xs text-neutral-500 font-sans uppercase tracking-widest">{message}</p>
      </div>
    </div>
  );
}
