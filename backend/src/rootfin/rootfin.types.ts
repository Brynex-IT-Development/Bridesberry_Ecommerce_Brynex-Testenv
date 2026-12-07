export interface RootfinProductRaw {
  id?: string;
  _id?: string;
  itemId?: string;
  sku?: string;
  itemCode?: string;
  barcode?: string;
  name?: string;
  itemName?: string;
  title?: string;
  sellingPrice?: number | string;
  price?: number | string;
  rate?: number | string;
  mrp?: number | string;
  compareAtPrice?: number | string;
  costPrice?: number | string;
  purchasePrice?: number | string;
  stock?: number | string;
  quantity?: number | string;
  currentStock?: number | string;
  category?: string;
  categoryName?: string;
  shortDescription?: string;
  description?: string;
  material?: string;
  hsnCode?: string;
  hsn?: string;
  unit?: string;
  taxRate?: number | string;
  packageLength?: number | string;
  packageWidth?: number | string;
  packageHeight?: number | string;
  packageWeight?: number | string;
  [key: string]: unknown;
}

export interface NormalizedRootfinProduct {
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
}

export interface RootfinOrderItemPayload {
  sku: string;
  quantity: number;
}

export interface RootfinBillPayload {
  orderRef: string;
  customer: string;
  customerPhone: string;
  paymentReference: string;
  items: RootfinOrderItemPayload[];
}

export interface RootfinSyncResult {
  success: boolean;
  duplicate?: boolean;
  billId?: string | null;
  statusCode?: number;
  error?: string;
  orderRef: string;
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function normalizeRootfinProduct(
  raw: RootfinProductRaw,
  requestedSku: string,
): NormalizedRootfinProduct {
  const sellingPrice =
    toNumberOrNull(raw.sellingPrice) ??
    toNumberOrNull(raw.price) ??
    toNumberOrNull(raw.rate) ??
    0;
  const mrp =
    toNumberOrNull(raw.mrp) ??
    toNumberOrNull(raw.compareAtPrice) ??
    sellingPrice;
  const stock = Math.max(
    0,
    Math.floor(
      toNumberOrNull(raw.stock) ??
        toNumberOrNull(raw.currentStock) ??
        toNumberOrNull(raw.quantity) ??
        0,
    ),
  );

  return {
    rootfinItemId:
      (raw.id ?? raw._id ?? raw.itemId) != null
        ? String(raw.id ?? raw._id ?? raw.itemId)
        : null,
    sku: String(raw.sku || raw.itemCode || raw.barcode || requestedSku).trim(),
    name: String(raw.name || raw.itemName || raw.title || '').trim(),
    sellingPrice,
    mrp,
    costPrice: toNumberOrNull(raw.costPrice) ?? toNumberOrNull(raw.purchasePrice),
    stock,
    category: raw.category || raw.categoryName ? String(raw.category || raw.categoryName).trim() : null,
    shortDescription:
      raw.shortDescription || raw.description
        ? String(raw.shortDescription || raw.description).trim()
        : null,
    material: raw.material ? String(raw.material).trim() : null,
    hsnCode: raw.hsnCode || raw.hsn ? String(raw.hsnCode || raw.hsn).trim() : null,
    unit: raw.unit ? String(raw.unit).trim() : null,
    taxRate: toNumberOrNull(raw.taxRate),
    packageLength: toNumberOrNull(raw.packageLength),
    packageWidth: toNumberOrNull(raw.packageWidth),
    packageHeight: toNumberOrNull(raw.packageHeight),
    packageWeight: toNumberOrNull(raw.packageWeight),
  };
}
