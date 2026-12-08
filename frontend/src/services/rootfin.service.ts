import { apiFetch } from "@/services/api";

export interface RootfinProductVariant {
  rootfinItemId: string | null;
  sku: string;
  name: string;
  color: string | null;
  size: string | null;
  sellingPrice: number;
  mrp: number;
  costPrice: number | null;
  stock: number;
  isActive: boolean;
}

export interface RootfinProductLookupResult {
  rootfinItemId: string | null;
  sku: string;
  name: string;
  sellingPrice: number;
  mrp: number;
  costPrice: number | null;
  stock: number;
  category: string | null;
  shortDescription: string | null;
  material: string | null;
  hsnCode: string | null;
  unit: string | null;
  taxRate: number | null;
  packageLength: number | null;
  packageWidth: number | null;
  packageHeight: number | null;
  packageWeight: number | null;
  isGroup: boolean;
  variants: RootfinProductVariant[];
}

export interface RootfinOrderSyncResponse {
  success: boolean;
  duplicate?: boolean;
  billId?: string | null;
  statusCode?: number;
  error?: string;
  orderRef: string;
}

export async function lookupRootfinProductBySku(
  sku: string,
): Promise<RootfinProductLookupResult> {
  return apiFetch<RootfinProductLookupResult>(
    `/api/rootfin/products/lookup?sku=${encodeURIComponent(sku.trim())}`,
    { timeout: 15000 },
  );
}

export async function retryRootfinOrderSync(
  orderId: string,
): Promise<RootfinOrderSyncResponse> {
  return apiFetch<RootfinOrderSyncResponse>(`/api/rootfin/orders/${orderId}/sync`, {
    method: "POST",
    timeout: 20000,
  });
}
