export const ONLINE_WINDOW_MS = 15 * 60 * 1000;

export function getOnlineCutoffDate(): Date {
  return new Date(Date.now() - ONLINE_WINDOW_MS);
}

export function formatFullName(
  firstName?: string | null,
  lastName?: string | null,
  fallback = 'Valued Customer',
): string {
  const full = `${firstName || ''} ${lastName || ''}`.trim();
  return full || fallback;
}

export function normalizeSlug(slug: string): string {
  return slug.toLowerCase().trim();
}
