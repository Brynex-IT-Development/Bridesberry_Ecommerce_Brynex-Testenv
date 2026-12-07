"use client";

import React from "react";
import dynamic from "next/dynamic";
import AdminTopbar from "@/components/admin/layout/AdminTopbar";

const VendorForm = dynamic(() => import("@/components/admin/vendors/VendorForm"), {
  loading: () => (
    <div className="py-12 text-center text-xs text-neutral-400">Loading vendor form...</div>
  ),
});

export default function NewVendorPage() {
  const breadcrumbs = [
    { label: "Dashboard", href: "/admin/dashboard" },
    { label: "Vendors", href: "/admin/vendors" },
    { label: "New Vendor" },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#F8F8F8] admin-dashboard-root">
      {/* Topbar */}
      <AdminTopbar breadcrumbItems={breadcrumbs} showSearch={false} maxWidthClass="max-w-5xl" />

      {/* Main Container */}
      <div className="flex-1 p-6 md:p-8 space-y-6 max-w-5xl w-full mx-auto">
        {/* Title Block */}
        <div>
          <h1 className="text-xl font-bold tracking-wider text-neutral-900 uppercase font-sans">
            Add New Vendor
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            Fill in details to onboard a new materials or goods supplier.
          </p>
        </div>

        {/* Form */}
        <VendorForm />
      </div>
    </div>
  );
}
