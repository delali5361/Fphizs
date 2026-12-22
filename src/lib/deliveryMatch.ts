import type { DeliveryLocation } from '../types/atelier.ts';

export interface DeliveryMatchResult {
  matchedZone: DeliveryLocation | null;
  fee: number;
  estimatedTime: string;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasWordMatch(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(haystack);
}

const FALLBACK_ZONE_NAMES = new Set([
  'other',
  'other locations',
  'all other locations',
  'default',
  'standard',
  'nationwide',
  'rest of ghana',
]);

/**
 * Matches a buyer's typed delivery location (and optional street address) against
 * admin-configured delivery zones so pricing follows admin rules without forcing
 * a preset dropdown picker.
 */
export function matchDeliveryLocation(
  typedLocation: string,
  typedAddress: string,
  locations: DeliveryLocation[]
): DeliveryMatchResult {
  const active = locations.filter((loc) => loc.active);
  const normLoc = normalizeText(typedLocation);
  const normAddr = normalizeText(typedAddress);
  const combined = `${normLoc} ${normAddr}`.trim();

  if (!normLoc) {
    return { matchedZone: null, fee: 0, estimatedTime: '24 – 48 Hours' };
  }

  // 1. Exact match on configured location name
  const exact = active.find((loc) => normalizeText(loc.name) === normLoc);
  if (exact) {
    return {
      matchedZone: exact,
      fee: Math.max(0, exact.fee),
      estimatedTime: exact.estimatedTime || '24 – 48 Hours',
    };
  }

  // 2. Longest word/substring match between typed location and configured zone names
  const nameMatches = active
    .map((loc) => ({ loc, normName: normalizeText(loc.name) }))
    .filter(({ normName }) => {
      if (!normName || FALLBACK_ZONE_NAMES.has(normName)) return false;
      if (hasWordMatch(normLoc, normName)) return true;
      if (normLoc.length >= 3 && hasWordMatch(normName, normLoc)) return true;
      return (
        normLoc.includes(normName) ||
        (normLoc.length >= 4 && normName.includes(normLoc))
      );
    })
    .sort((a, b) => b.normName.length - a.normName.length);

  if (nameMatches[0]) {
    const matched = nameMatches[0].loc;
    return {
      matchedZone: matched,
      fee: Math.max(0, matched.fee),
      estimatedTime: matched.estimatedTime || '24 – 48 Hours',
    };
  }

  // 3. Check if street address mentions a configured zone name
  if (combined) {
    const addrMatches = active
      .map((loc) => ({ loc, normName: normalizeText(loc.name) }))
      .filter(({ normName }) => {
        if (!normName || FALLBACK_ZONE_NAMES.has(normName)) return false;
        return hasWordMatch(combined, normName) || combined.includes(normName);
      })
      .sort((a, b) => b.normName.length - a.normName.length);

    if (addrMatches[0]) {
      const matched = addrMatches[0].loc;
      return {
        matchedZone: matched,
        fee: Math.max(0, matched.fee),
        estimatedTime: matched.estimatedTime || '24 – 48 Hours',
      };
    }
  }

  // 4. Match by configured city/region (e.g. "Accra", "Kumasi", "Greater Accra")
  const regionMatches = active
    .map((loc) => ({ loc, normRegion: normalizeText(loc.region) }))
    .filter(({ normRegion }) => {
      if (!normRegion) return false;
      return (
        hasWordMatch(combined, normRegion) ||
        combined.includes(normRegion) ||
        (normLoc.length >= 4 && normRegion.includes(normLoc))
      );
    })
    .sort((a, b) => b.normRegion.length - a.normRegion.length);

  if (regionMatches[0]) {
    const matched = regionMatches[0].loc;
    return {
      matchedZone: matched,
      fee: Math.max(0, matched.fee),
      estimatedTime: matched.estimatedTime || '24 – 48 Hours',
    };
  }

  // 5. Fallback admin zone (e.g., "Other" or "Nationwide") if configured
  const fallback = active.find((loc) => FALLBACK_ZONE_NAMES.has(normalizeText(loc.name)));
  if (fallback) {
    return {
      matchedZone: fallback,
      fee: Math.max(0, fallback.fee),
      estimatedTime: fallback.estimatedTime || '24 – 48 Hours',
    };
  }

  return {
    matchedZone: null,
    fee: 0,
    estimatedTime: '24 – 48 Hours',
  };
}
