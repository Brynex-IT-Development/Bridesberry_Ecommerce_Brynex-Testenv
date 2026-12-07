"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import AdminSidebar from "@/components/admin/layout/AdminSidebar";
import { AdminLayoutProvider } from "@/context/AdminLayoutContext";
import { useAuth } from "@/context/AuthContext";

const DEPRECATED_ERP_PREFIXES = [
  "/admin/vendors",
  "/admin/purchase-orders",
  "/admin/inventory",
];

interface AdminLayoutProps {
  children: React.ReactNode;
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isAdmin, isLoading } = useAuth();
  const isLoginPage = pathname === "/admin/login";
  const enableStandaloneErp = process.env.NEXT_PUBLIC_ENABLE_STANDALONE_ERP === "true";
  const isDeprecatedErpRoute =
    !enableStandaloneErp &&
    Boolean(pathname && DEPRECATED_ERP_PREFIXES.some((prefix) => pathname.startsWith(prefix)));

  useEffect(() => {
    if (isDeprecatedErpRoute) {
      router.replace("/admin/dashboard");
    }
  }, [isDeprecatedErpRoute, router]);

  // Prevent mouse wheel from inadvertently changing values when scrolling past number inputs
  useEffect(() => {
    const handleWheel = () => {
      if (
        document.activeElement instanceof HTMLInputElement &&
        document.activeElement.type === "number"
      ) {
        document.activeElement.blur();
      }
    };
    window.addEventListener("wheel", handleWheel, { passive: true });
    return () => window.removeEventListener("wheel", handleWheel);
  }, []);

  if (isLoginPage) {
    return <>{children}</>;
  }

  // Show a premium loading spinner while resolving auth state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8F8F8] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-neutral-200 border-t-amber-600 rounded-full animate-spin"></div>
          <span className="text-neutral-500 text-sm tracking-wider font-medium">VERIFYING CREDENTIALS...</span>
        </div>
      </div>
    );
  }

  // Protect layout against unauthorized flashes or deprecated standalone ERP routes
  if (!isAuthenticated || !isAdmin || isDeprecatedErpRoute) {
    return null;
  }

  return (
    <AdminLayoutProvider>
      <div className="min-h-screen bg-[#F8F8F8] flex flex-col lg:flex-row w-full min-w-0 max-w-full overflow-x-hidden">
        {/* Fixed sidebar */}
        <AdminSidebar />

        {/* Main viewport area - min-w-0 prevents flex children from blowing out viewport */}
        <div className="flex-1 lg:pl-64 flex flex-col min-h-screen w-full min-w-0 max-w-full overflow-x-hidden">
          <main className="flex-grow flex flex-col w-full min-w-0 max-w-full">
            {children}
          </main>
        </div>
      </div>
    </AdminLayoutProvider>
  );
}
