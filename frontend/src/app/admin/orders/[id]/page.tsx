"use client";

import React, { use, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AdminTopbar from "@/components/admin/layout/AdminTopbar";
import AdminToast from "@/components/admin/shared/AdminToast";
import OrderDetailsSummary from "@/components/admin/orders/OrderDetailsSummary";
import OrderCustomerCard from "@/components/admin/orders/OrderCustomerCard";
import OrderItemsTable from "@/components/admin/orders/OrderItemsTable";
import OrderPaymentCard from "@/components/admin/orders/OrderPaymentCard";
import OrderTimeline from "@/components/admin/orders/OrderTimeline";
import { getOrderById, updateOrderStatus } from "@/services/orders.service";
import { retryRootfinOrderSync } from "@/services/rootfin.service";
import { AdminOrderDetails, StatusType } from "@/types/admin";

const OrderShippingCard = dynamic(
  () => import("@/components/admin/orders/OrderShippingCard"),
  {
    loading: () => (
      <div className="bg-white border border-neutral-200 rounded-2xl p-6 h-48 animate-pulse" />
    ),
  },
);

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function AdminOrderDetailsPage({ params }: PageProps) {
  const router = useRouter();
  const { id } = use(params);
  const [order, setOrder] = useState<AdminOrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [retryingRootfin, setRetryingRootfin] = useState(false);

  React.useEffect(() => {
    getOrderById(id).then((res) => {
      setOrder(res || null);
      setLoading(false);
    });
  }, [id]);

  if (loading) {
    return (
      <div className="p-8 text-center text-xs font-semibold text-neutral-500">
        Loading order details...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="p-8 text-center text-xs font-semibold text-neutral-500">
        Order not found. <Link href="/admin/orders" className="text-[#C99213] underline">Go back</Link>
      </div>
    );
  }

  const breadcrumbs = [
    { label: "Orders", href: "/admin/orders" },
    { label: order.id }
  ];

  const handleStatusChange = async (newStatus: StatusType) => {
    try {
      await updateOrderStatus(id, newStatus);
      
      // Reload order details to refresh ledger transaction fields, payment status, etc.
      const res = await getOrderById(id);
      if (res) {
        setOrder(res);
      }
      
      setToastMessage(`Order status updated to "${newStatus}"!`);
      setTimeout(() => setToastMessage(null), 3000);
    } catch (err: any) {
      alert(err.message || "Failed to update order status.");
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F8F8F8]">
      {/* Toast alert */}
      <AdminToast message={toastMessage} />

      {/* Header bar */}
      <AdminTopbar
        breadcrumbItems={breadcrumbs}
        showSearch={false}
      />

      {/* Main Content */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6 max-w-7xl w-full mx-auto min-w-0">
        
        {/* Title row */}
        <div className="flex items-center space-x-3">
          <button
            onClick={() => router.push("/admin/orders")}
            className="px-3.5 py-1.5 border border-neutral-200 rounded-full bg-white hover:bg-neutral-50 text-xs font-bold text-neutral-700 flex items-center space-x-1 cursor-pointer transition-colors"
          >
            <span>&larr;</span> <span>Back</span>
          </button>
          <h1 className="text-xl font-bold tracking-wider text-neutral-900 uppercase font-sans">
            ORDER DETAILS
          </h1>
        </div>

        {/* Order Details Header */}
        <OrderDetailsSummary
          orderId={order.id}
          orderDate={order.date}
          status={order.status}
          paymentStatus={order.payment.status}
          onStatusChange={handleStatusChange}
        />

        {/* Details Grid layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Main items and history */}
          <div className="lg:col-span-2 space-y-6">
            {/* Items table */}
            <OrderItemsTable items={order.items} />

            {/* Timeline progression */}
            <OrderTimeline timeline={order.timeline} />
          </div>

          {/* Customer profile, Shipping & Financial details */}
          <div className="lg:col-span-1 space-y-6">
            <OrderShippingCard
              orderId={order.id}
              initialShipment={order.shipment}
              onShipmentUpdate={(updatedShipment) => {
                setOrder((prev) => (prev ? { ...prev, shipment: updatedShipment } : null));
              }}
            />

            <OrderCustomerCard
              name={order.customerName}
              phone={order.customerPhone}
              email={order.customerEmail}
              shippingAddress={order.shippingAddress}
              billingAddress={order.billingAddress}
            />

            <OrderPaymentCard
              payment={order.payment}
              stockDeductionStatus={order.stockDeductionStatus}
              stockDeductedQty={order.stockDeductedQty}
              stockDeductionTime={order.stockDeductionTime}
              stockDeductionRef={order.stockDeductionRef}
              stockDeductionProduct={order.stockDeductionProduct}
              stockDeductionVariant={order.stockDeductionVariant}
              stockDeductionBeforeStock={order.stockDeductionBeforeStock}
              stockDeductionAfterStock={order.stockDeductionAfterStock}
              rootfinBillId={order.rootfinBillId}
              rootfinSyncStatus={order.rootfinSyncStatus}
              rootfinSyncedAt={order.rootfinSyncedAt}
              rootfinSyncError={order.rootfinSyncError}
              retryingRootfinSync={retryingRootfin}
              onRetryRootfinSync={async () => {
                setRetryingRootfin(true);
                try {
                  const res = await retryRootfinOrderSync(order.id);
                  const refreshed = await getOrderById(id);
                  if (refreshed) setOrder(refreshed);
                  setToastMessage(
                    res.success
                      ? `Synced to Rootfin ERP (Bill: ${res.billId || order.id})`
                      : `Rootfin sync failed: ${res.error || "Unknown error"}`,
                  );
                  setTimeout(() => setToastMessage(null), 4000);
                } finally {
                  setRetryingRootfin(false);
                }
              }}
            />
          </div>

        </div>

      </div>
    </div>
  );
}

