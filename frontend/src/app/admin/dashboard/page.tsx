"use client";

import React from "react";
import dynamic from "next/dynamic";
import { useAuth } from "@/context/AuthContext";
import AdminTopbar from "@/components/admin/layout/AdminTopbar";
import DashboardStats from "@/components/admin/dashboard/DashboardStats";
import AdminLoadingSpinner from "@/components/admin/shared/AdminLoadingSpinner";

const SalesAnalyticsChart = dynamic(
  () => import("@/components/admin/dashboard/SalesAnalyticsChart"),
  {
    loading: () => (
      <div className="bg-white border border-neutral-200 rounded-xl p-6 h-80 animate-pulse" />
    ),
  },
);

export default function AdminDashboardPage() {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();
  const breadcrumbs = [{ label: "Dashboard" }];

  if (isLoading) {
    return <AdminLoadingSpinner />;
  }

  if (!isAuthenticated || !isAdmin) {
    return null;
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#F8F8F8] w-full min-w-0 max-w-full overflow-x-hidden">
      {/* Admin Header with search */}
      <AdminTopbar
        breadcrumbItems={breadcrumbs}
        showSearch={true}
        searchPlaceholder="Search anything..."
      />

      {/* Main dashboard content area */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6 max-w-7xl w-full mx-auto min-w-0">
        {/* Statistics Cards Row */}
        <DashboardStats />

        {/* Sales Analytics Chart Section */}
        <SalesAnalyticsChart />
      </div>
    </div>
  );
}
