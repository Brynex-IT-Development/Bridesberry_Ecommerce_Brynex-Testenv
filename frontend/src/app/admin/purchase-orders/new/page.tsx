"use client";

import React, { Suspense } from "react";
import dynamic from "next/dynamic";
import AdminTopbar from "@/components/admin/layout/AdminTopbar";

const PurchaseOrderForm = dynamic(
  () => import("@/components/admin/purchase-orders/PurchaseOrderForm"),
  {
    loading: () => (
      <div className="py-12 text-center text-xs text-neutral-400">
        Loading purchase order parameters...
      </div>
    ),
  },
);

export default function NewPurchaseOrderPage() {
  const breadcrumbs = [
    { label: "Dashboard", href: "/admin/dashboard" },
    { label: "Purchase Orders", href: "/admin/purchase-orders" },
    { label: "New Purchase Order" }
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#F8F8F8] admin-dashboard-root">
      {/* Topbar */}
      <AdminTopbar breadcrumbItems={breadcrumbs} showSearch={false} maxWidthClass="max-w-6xl" />

      {/* Main Container */}
      <div className="flex-grow p-6 md:p-8 space-y-6 max-w-6xl w-full mx-auto">
        {/* Title */}
        <div>
          <h1 className="text-xl font-bold tracking-wider text-neutral-900 uppercase font-sans">
            Create Purchase Order
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            Issue a request for products or jewelry components to your onboarded vendors.
          </p>
        </div>

        {/* Form Wrap in Suspense because of searchParams hook usage */}
        <Suspense fallback={<div className="py-12 text-center text-xs text-neutral-400">Loading purchase order parameters...</div>}>
          <PurchaseOrderForm />
        </Suspense>
      </div>
    </div>
  );
}
