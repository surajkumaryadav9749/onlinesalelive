import { MARKETPLACE_CONFIGS, isAllowedMarketplaceUrl } from '@/lib/marketplaces';

/** Public presentation only. Never write these redacted values back to MongoDB. */
export const AMAZON_DISCLOSURE = 'As an Amazon Associate I earn from qualifying purchases.';
export const PRODUCT_PLACEHOLDER = '/images/product-placeholder.svg';

export function isAmazonImage(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return /(^|\.)(media-amazon\.com|ssl-images-amazon\.com|images-amazon\.com|amazon\.(in|com))$/.test(host);
  } catch {
    return false;
  }
}

function hasAmazonOffer(raw: Record<string, unknown>): boolean {
  const offers = Array.isArray(raw.marketplaces) ? (raw.marketplaces as { name?: string }[]) : [];
  return raw.name === 'Amazon' || raw.marketplace === 'Amazon' || offers.some((o) => o?.name === 'Amazon');
}

/** No authorized pricing/content feed is implemented. A manual timestamp is not verification. */
export function publicCatalog<T>(value: T): T {
  if (Array.isArray(value)) return value.map(publicCatalog) as T;
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  const raw = value as Record<string, unknown>;
  if ('_bsontype' in raw) return value;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(raw)) result[key] = publicCatalog(item);
  const isReviewRecord = 'verdict' in raw || ('productSlug' in raw && !('marketplace' in raw));
  const linkedProductAmazon =
    isReviewRecord &&
    typeof raw.product === 'object' &&
    raw.product !== null &&
    hasAmazonOffer(raw.product as Record<string, unknown>);
  const amazon = hasAmazonOffer(raw) || linkedProductAmazon;
  if (amazon) {
    const allowActiveAmazonLink =
      MARKETPLACE_CONFIGS.Amazon.isEnabled && MARKETPLACE_CONFIGS.Amazon.affiliateEnabled;
    const isAmazonOffer = raw.name === 'Amazon' && !('marketplaces' in raw);
    const isAmazonDeal = raw.marketplace === 'Amazon';

    if ('price' in raw) result.price = raw.name === 'Amazon' ? null : 0;
    if ('currentPrice' in raw) result.currentPrice = 0;
    if ('inStock' in raw && raw.name === 'Amazon') result.inStock = undefined;

    if (!allowActiveAmazonLink) {
      if ('isActive' in raw && raw.name === 'Amazon') result.isActive = false;
      if ('isAffiliate' in raw && (raw.name === 'Amazon' || isAmazonDeal)) result.isAffiliate = false;
      if ('url' in raw && raw.name === 'Amazon') result.url = '#';
      if ('marketplaceUrl' in raw && isAmazonDeal) result.marketplaceUrl = '#';
      if ('affiliateUrl' in raw && (raw.name === 'Amazon' || isAmazonDeal)) result.affiliateUrl = '';
    } else if (isAmazonOffer || isAmazonDeal) {
      if ('url' in raw && isAmazonOffer) result.url = '#';
      if ('marketplaceUrl' in raw && isAmazonDeal) result.marketplaceUrl = '#';
      const rawAffiliateUrl = typeof raw.affiliateUrl === 'string' ? raw.affiliateUrl.trim() : '';
      const isEntryEnabled = raw.isActive !== false && raw.isAffiliate === true;
      const validAffiliateUrl =
        isEntryEnabled &&
        rawAffiliateUrl &&
        rawAffiliateUrl !== '#' &&
        isAllowedMarketplaceUrl('Amazon', rawAffiliateUrl)
          ? rawAffiliateUrl
          : '';
      if ('affiliateUrl' in raw) result.affiliateUrl = validAffiliateUrl;
      if (!validAffiliateUrl) {
        if ('isActive' in raw && isAmazonOffer) result.isActive = false;
        if ('isAffiliate' in raw) result.isAffiliate = false;
      }
    }

    if ('originalPrice' in raw) result.originalPrice = 0;
    if ('discountPercent' in raw) result.discountPercent = 0;
    if ('rating' in raw) result.rating = 0;
    if ('reviewCount' in raw) result.reviewCount = 0;
    if ('dealType' in raw) result.dealType = 'Regular';
    if ('badgeText' in raw) result.badgeText = '';
    if ('verified' in raw) result.verified = false;
    if ('endsIn' in raw) result.endsIn = '';
    for (const key of ['couponCode', 'couponText', 'dealBadge', 'deliveryInfo', 'notes']) {
      if (key in raw) result[key] = '';
    }
    // Existing images have no rights/source evidence. Keep originals in the database for review.
    if ('image' in raw) result.image = PRODUCT_PLACEHOLDER;
    if ('images' in raw) result.images = [PRODUCT_PLACEHOLDER];
  }
  // Guides have no marketplace attribution or authorized price evidence for their picks/tables.
  if (Array.isArray(raw.topPicks)) {
    result.topPicks = (result.topPicks as Record<string, unknown>[]).map((pick) => ({ ...pick, price: 0 }));
    const table = raw.comparisonTable as { headers?: string[]; rows?: string[][] } | undefined;
    if (table?.headers && table.rows) {
      const columns = table.headers.map((header, index) => /price|discount|rating|review/i.test(header) ? index : -1).filter((index) => index >= 0);
      result.comparisonTable = {
        headers: table.headers.filter((_, index) => !columns.includes(index)),
        rows: table.rows.map((row) => row.filter((_, index) => !columns.includes(index))),
      };
    }
  }
  for (const key of ['image', 'imageUrl', 'mobileImageUrl', 'desktopPosterUrl', 'mobilePosterUrl']) {
    if (typeof result[key] === 'string' && isAmazonImage(result[key] as string)) result[key] = PRODUCT_PLACEHOLDER;
  }
  if (Array.isArray(raw.images)) result.images = (result.images as string[]).map((src) => isAmazonImage(src) ? PRODUCT_PLACEHOLDER : src);
  return result as T;
}

export function formatCatalogPrice(price: number): string {
  return Number.isFinite(price) && price > 0 ? `₹${price.toLocaleString('en-IN')}` : 'Check price at store';
}
