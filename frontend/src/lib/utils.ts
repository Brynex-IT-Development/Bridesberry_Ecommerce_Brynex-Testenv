export type MainCategoryName = 'Jewellery' | 'Bridal Footwear' | 'Bridal Clutches';

export function formatINR(amount: number): string {
  return amount.toLocaleString('en-IN');
}

export function formatRupees(amount: number): string {
  return `₹ ${amount.toLocaleString('en-IN')}`;
}

export function formatDateIN(
  date: string | Date,
  options: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  },
): string {
  return new Date(date).toLocaleDateString('en-IN', options);
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-');
}

export function resolveParentCategory(cat: {
  parentCategory?: string | null;
  name?: string | null;
  slug?: string | null;
}): MainCategoryName {
  if (cat.parentCategory) {
    return cat.parentCategory as MainCategoryName;
  }
  const name = (cat.name || '').toLowerCase();
  const slug = (cat.slug || '').toLowerCase();
  if (
    name.includes('clutch') ||
    slug.includes('clutch') ||
    name.includes('potli') ||
    slug.includes('potli') ||
    name.includes('bag') ||
    slug.includes('bag')
  ) {
    return 'Bridal Clutches';
  }
  if (
    name.includes('footwear') ||
    slug.includes('footwear') ||
    name.includes('footware') ||
    slug.includes('footware') ||
    name.includes('heel') ||
    slug.includes('heel') ||
    name.includes('sandal') ||
    slug.includes('sandal')
  ) {
    return 'Bridal Footwear';
  }
  return 'Jewellery';
}

export function isVisibleCatalogProduct(product: { id?: string | null }): boolean {
  return product.id !== 'SKU-005';
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
): void {
  const csvRows = [
    headers.join(','),
    ...rows.map((row) =>
      row.map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`).join(','),
    ),
  ];
  const csvContent = 'data:text/csv;charset=utf-8,' + csvRows.join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function cn(...classes: (string | undefined | null | false | Record<string, boolean>)[]): string {
  const result: string[] = [];
  for (const cls of classes) {
    if (!cls) continue;
    if (typeof cls === 'string') {
      result.push(cls);
    } else if (typeof cls === 'object') {
      for (const [key, value] of Object.entries(cls)) {
        if (value) result.push(key);
      }
    }
  }
  return result.join(' ');
}
