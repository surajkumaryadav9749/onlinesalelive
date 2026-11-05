import type { IMarketplaceOffer } from '@/models/Product';

export interface MarketplaceInput extends Omit<IMarketplaceOffer, 'price' | 'originalPrice' | 'lastUpdated'> {
  price: number | string;
  originalPrice?: number | string;
  lastUpdated?: string;
}

/** Carry every stored offer field across the server/client boundary. */
export function marketplaceToInput(offer: IMarketplaceOffer): MarketplaceInput {
  return {
    ...offer,
    price: offer.price ?? '',
    lastUpdated: offer.lastUpdated ? new Date(offer.lastUpdated).toISOString() : undefined,
  };
}

export function initializeMarketplaceInput(offer: MarketplaceInput): MarketplaceInput {
  return {
    ...offer,
    originalPrice: offer.originalPrice ?? '',
    affiliateUrl: offer.affiliateUrl ?? '',
    isAffiliate: Boolean(offer.isAffiliate),
    isActive: offer.isActive !== false,
    inStock: Boolean(offer.inStock),
    couponCode: offer.couponCode ?? '',
    couponText: offer.couponText ?? '',
  };
}

export function marketplaceToPayload(offer: MarketplaceInput) {
  return {
    ...offer,
    price: offer.price === '' ? null : Number(offer.price),
    originalPrice: offer.originalPrice === '' || offer.originalPrice === undefined
      ? undefined : Number(offer.originalPrice),
    url: offer.url || '#',
    affiliateUrl: offer.affiliateUrl ?? '',
    isAffiliate: Boolean(offer.isAffiliate),
    isActive: offer.isActive !== false,
    inStock: Boolean(offer.inStock),
    couponCode: offer.couponCode ?? '',
    couponText: offer.couponText ?? '',
  };
}

/** The submitted array defines membership (including deliberate removals).
 * Match by marketplace name, never position, and retain omitted metadata.
 * Explicit empty strings, false, zero and null are intentional edits.
 */
export function preserveMarketplaceFields(
  existing: IMarketplaceOffer[],
  submitted: IMarketplaceOffer[],
): IMarketplaceOffer[] {
  return submitted.map((offer) => ({
    ...existing.find((stored) => stored.name === offer.name),
    ...Object.fromEntries(Object.entries(offer).filter(([, value]) => value !== undefined)),
  } as IMarketplaceOffer));
}
