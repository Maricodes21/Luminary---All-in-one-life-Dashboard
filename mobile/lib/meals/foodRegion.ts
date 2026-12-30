// Use the device's regional settings without asking for precise location.
export function foodRegion(locale = Intl.DateTimeFormat().resolvedOptions().locale, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  if (timeZone === 'Africa/Johannesburg') return 'ZA';
  const [, region] = locale.replaceAll('_', '-').match(/^[a-z]{2,3}(?:-[a-z]{4})?-([a-z]{2})(?:-|$)/i) ?? [];
  return region?.toUpperCase() ?? 'ZA';
}
