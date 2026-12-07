"use client";

import React from "react";
import dynamic from "next/dynamic";
import AdminTopbar from "@/components/admin/layout/AdminTopbar";

const NewProductForm = dynamic(() => import("@/components/admin/products/NewProductForm"), {
  loading: () => (
    <div className="p-8 text-center text-xs font-semibold text-neutral-500 font-questrial">
      Loading product editor...
    </div>
  ),
});

export default function AddProductPage() {
  const breadcrumbs = [
    { label: "Products", href: "/admin/products" },
    { label: "Add Product" },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#FBFBFA]">
      {/* Header bar */}
      <AdminTopbar breadcrumbItems={breadcrumbs} showSearch={false} />

      {/* Main Content */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl w-full mx-auto min-w-0">
        <NewProductForm />
      </div>
    </div>
  );
}
