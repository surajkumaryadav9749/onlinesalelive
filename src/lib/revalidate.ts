import { revalidatePath } from 'next/cache';

export interface CatalogRevalidationOptions {
  productSlugs?: string[];
  categorySlugs?: string[];
  /** Numeric prices affected (old + new) used to scope /products-under-* invalidations. */
  prices?: number[];
  includeAllPriceBrackets?: boolean;
  includeCatalogListings?: boolean;
  includeCategoriesIndex?: boolean;
  includeSitemap?: boolean;
}

const CATALOG_LISTING_PATHS = [
  '/',
  '/products',
  '/deals',
  '/todays-deals',
  '/discounts',
  '/sale',
] as const;

const PRICE_BRACKETS = [500, 1000, 2000, 5000] as const;

function toUniqueStrings(values?: string | string[]): string[] {
  if (!values) return [];
  const rawList = Array.isArray(values) ? values : [values];
  const seen = new Set<string>();
  for (const val of rawList) {
    const trimmed = typeof val === 'string' ? val.trim() : '';
    if (trimmed) seen.add(trimmed);
  }
  return Array.from(seen);
}

function getAffectedPriceBracketPaths(
  prices?: number[],
  includeAllPriceBrackets = false
): string[] {
  if (includeAllPriceBrackets || prices === undefined) {
    return PRICE_BRACKETS.map((limit) => `/products-under-${limit}`);
  }
  const positivePrices = prices.filter((p) => Number.isFinite(p) && p > 0);
  if (positivePrices.length === 0) {
    return [];
  }
  return PRICE_BRACKETS.filter((limit) => positivePrices.some((p) => p <= limit)).map(
    (limit) => `/products-under-${limit}`
  );
}

function revalidateUniquePaths(pagePaths: Iterable<string>, routePaths: Iterable<string> = []) {
  for (const path of new Set(pagePaths)) {
    revalidatePath(path, 'page');
  }
  for (const path of new Set(routePaths)) {
    revalidatePath(path);
  }
}

/**
 * Revalidate affected public catalog pages once for a batch of products/categories.
 */
export function revalidateCatalogBatch(options: CatalogRevalidationOptions = {}) {
  try {
    const pagePaths = new Set<string>();
    const routePaths = new Set<string>();

    if (options.includeCatalogListings !== false) {
      for (const path of CATALOG_LISTING_PATHS) {
        pagePaths.add(path);
      }
      routePaths.add('/api/homepage/discovery');
    }

    if (options.includeCategoriesIndex !== false) {
      pagePaths.add('/categories');
    }

    for (const path of getAffectedPriceBracketPaths(options.prices, options.includeAllPriceBrackets)) {
      pagePaths.add(path);
    }

    for (const slug of toUniqueStrings(options.productSlugs)) {
      pagePaths.add(`/product/${slug}`);
    }

    for (const category of toUniqueStrings(options.categorySlugs)) {
      pagePaths.add(`/category/${category}`);
    }

    if (options.includeSitemap !== false) {
      pagePaths.add('/sitemap.xml');
    }

    revalidateUniquePaths(pagePaths, routePaths);
  } catch (err) {
    console.warn('[Revalidation] Error revalidating catalog paths:', err);
  }
}

/**
 * Revalidate public catalog pages when products change in Admin CMS.
 */
export function revalidateCatalog(
  specificSlug?: string | string[],
  specificCategory?: string | string[],
  options: Omit<CatalogRevalidationOptions, 'productSlugs' | 'categorySlugs'> = {}
) {
  revalidateCatalogBatch({
    ...options,
    productSlugs: toUniqueStrings(specificSlug),
    categorySlugs: toUniqueStrings(specificCategory),
  });
}

/**
 * Revalidate only the pages that surface Deal records and the linked product page(s).
 */
export function revalidateDeal(productSlugs?: string | string[]) {
  try {
    const pagePaths = new Set<string>(['/', '/deals', '/todays-deals']);
    for (const slug of toUniqueStrings(productSlugs)) {
      pagePaths.add(`/product/${slug}`);
    }
    revalidateUniquePaths(pagePaths);
  } catch (err) {
    console.warn('[Revalidation] Error revalidating deal paths:', err);
  }
}

/**
 * Revalidate pages affected by category create/update/delete operations.
 */
export function revalidateCategory(categorySlugs?: string | string[], includeSitemap = true) {
  try {
    const pagePaths = new Set<string>([
      '/',
      '/categories',
      '/products',
      '/sale',
      '/products-under-500',
      '/products-under-1000',
      '/products-under-2000',
      '/products-under-5000',
    ]);
    for (const slug of toUniqueStrings(categorySlugs)) {
      pagePaths.add(`/category/${slug}`);
    }
    if (includeSitemap) {
      pagePaths.add('/sitemap.xml');
    }
    revalidateUniquePaths(pagePaths, ['/api/homepage/discovery']);
  } catch (err) {
    console.warn('[Revalidation] Error revalidating category paths:', err);
  }
}

/**
 * Revalidate public content pages when guides, reviews, comparisons, or articles change.
 */
export function revalidateContent(
  type: 'guide' | 'review' | 'comparison' | 'article',
  slug?: string | string[],
  includeSitemap = true
) {
  try {
    const pagePaths = new Set<string>();
    const slugs = toUniqueStrings(slug);

    if (type === 'guide') {
      pagePaths.add('/');
      pagePaths.add('/guides');
      for (const s of slugs) pagePaths.add(`/guides/${s}`);
    } else if (type === 'review') {
      pagePaths.add('/');
      pagePaths.add('/reviews');
      for (const s of slugs) pagePaths.add(`/reviews/${s}`);
    } else if (type === 'comparison') {
      pagePaths.add('/');
      pagePaths.add('/compare');
      for (const s of slugs) pagePaths.add(`/compare/${s}`);
    } else if (type === 'article') {
      pagePaths.add('/blog');
      for (const s of slugs) pagePaths.add(`/blog/${s}`);
    }

    if (includeSitemap) {
      pagePaths.add('/sitemap.xml');
    }

    revalidateUniquePaths(pagePaths);
  } catch (err) {
    console.warn('[Revalidation] Error revalidating content paths:', err);
  }
}

/**
 * Revalidate homepage and public banner endpoint when hero banners change.
 */
export function revalidateHeroBanners() {
  try {
    revalidateUniquePaths(['/'], ['/api/hero-banners']);
  } catch (err) {
    console.warn('[Revalidation] Error revalidating hero banners:', err);
  }
}
