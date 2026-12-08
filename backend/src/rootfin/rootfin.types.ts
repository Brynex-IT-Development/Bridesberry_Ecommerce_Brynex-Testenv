export interface RootfinVariantRaw {
  id?: string;
  _id?: string;
  itemId?: string;
  sku?: string;
  itemCode?: string;
  barcode?: string;
  name?: string;
  itemName?: string;
  color?: string;
  colour?: string;
  size?: string;
  sellingPrice?: number | string;
  price?: number | string;
  rate?: number | string;
  mrp?: number | string;
  compareAtPrice?: number | string;
  costPrice?: number | string;
  purchasePrice?: number | string;
  stock?: number | string;
  currentStock?: number | string;
  quantity?: number | string;
  isActive?: boolean;
  [key: string]: unknown;
}

export interface NormalizedRootfinVariant {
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
  isGroup?: boolean;
  variants?: RootfinVariantRaw[];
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
  isGroup: boolean;
  variants: NormalizedRootfinVariant[];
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

export function normalizeRootfinVariant(
  raw: RootfinVariantRaw,
  fallbackPrice = 0,
  fallbackMrp = 0,
): NormalizedRootfinVariant {
  const sellingPrice =
    toNumberOrNull(raw.sellingPrice) ??
    toNumberOrNull(raw.price) ??
    toNumberOrNull(raw.rate) ??
    fallbackPrice;
  const mrp =
    toNumberOrNull(raw.mrp) ??
    toNumberOrNull(raw.compareAtPrice) ??
    (fallbackMrp || sellingPrice);
  const stock = Math.max(
    0,
    Math.floor(
      toNumberOrNull(raw.stock) ??
        toNumberOrNull(raw.currentStock) ??
        toNumberOrNull(raw.quantity) ??
        0,
    ),
  );
  const colorRaw = raw.color ?? raw.colour;
  const color = colorRaw ? String(colorRaw).trim() : null;
  const size = raw.size ? String(raw.size).trim() : null;
  const sku = String(raw.sku || raw.itemCode || raw.barcode || '').trim();
  const name = String(
    raw.name ||
      raw.itemName ||
      [color, size].filter(Boolean).join(' / ') ||
      sku,
  ).trim();

  return {
    rootfinItemId:
      (raw.id ?? raw._id ?? raw.itemId) != null
        ? String(raw.id ?? raw._id ?? raw.itemId)
        : null,
    sku,
    name,
    color,
    size,
    sellingPrice,
    mrp,
    costPrice: toNumberOrNull(raw.costPrice) ?? toNumberOrNull(raw.purchasePrice),
    stock,
    isActive: raw.isActive !== undefined ? Boolean(raw.isActive) : true,
  };
}

export function normalizeRootfinProduct(
  raw: RootfinProductRaw,
  requestedSku: string,
): NormalizedRootfinProduct {
  const rawSellingPrice =
    toNumberOrNull(raw.sellingPrice) ??
    toNumberOrNull(raw.price) ??
    toNumberOrNull(raw.rate);
  const rawMrp =
    toNumberOrNull(raw.mrp) ?? toNumberOrNull(raw.compareAtPrice);
  const rawStock =
    toNumberOrNull(raw.stock) ??
    toNumberOrNull(raw.currentStock) ??
    toNumberOrNull(raw.quantity);

  const variants: NormalizedRootfinVariant[] = Array.isArray(raw.variants)
    ? raw.variants
        .filter((v): v is RootfinVariantRaw => Boolean(v && typeof v === 'object'))
        .map((v) => normalizeRootfinVariant(v, rawSellingPrice ?? 0, rawMrp ?? rawSellingPrice ?? 0))
    : [];

  const isGroup = Boolean(raw.isGroup) || variants.length > 0;
  const firstActiveVariant = variants.find((v) => v.isActive) ?? variants[0];

  const sellingPrice = rawSellingPrice ?? firstActiveVariant?.sellingPrice ?? 0;
  const mrp = rawMrp ?? firstActiveVariant?.mrp ?? sellingPrice;
  const stock = Math.max(
    0,
    Math.floor(
      rawStock ??
        (variants.length > 0
          ? variants.reduce((sum, v) => sum + v.stock, 0)
          : 0),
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
    costPrice:
      toNumberOrNull(raw.costPrice) ??
      toNumberOrNull(raw.purchasePrice) ??
      firstActiveVariant?.costPrice ??
      null,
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
    isGroup,
    variants,
  };
}
