import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Product } from '../src/models/Product';
import type { RowValidationResult } from '../src/lib/csv-import';

const require = createRequire(import.meta.url);

function walkFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

async function main() {
  // 1. Assert zero `export const revalidate = 60` remain anywhere in src/app
  const appFiles = walkFiles(path.join(process.cwd(), 'src', 'app'));
  const sixtyFiles: string[] = [];
  for (const file of appFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (/export\s+const\s+revalidate\s*=\s*60\s*;/.test(content)) {
      sixtyFiles.push(path.relative(process.cwd(), file));
    }
  }
  assert.deepEqual(sixtyFiles, [], `No route should still use revalidate = 60: ${sixtyFiles.join(', ')}`);

  // 2. Capture all revalidatePath calls made by src/lib/revalidate.ts
  const nextCacheId = require.resolve('next/cache');
  require(nextCacheId);
  const originalNextCache = require.cache[nextCacheId]!.exports;
  const recorded: Array<{ path: string; type?: string }> = [];

  require.cache[nextCacheId]!.exports = {
    ...originalNextCache,
    revalidatePath: (p: string, type?: string) => {
      recorded.push({ path: p, type });
    },
  };

  // Load fresh revalidate module against mocked next/cache
  const revalidateId = require.resolve('../src/lib/revalidate');
  delete require.cache[revalidateId];
  const {
    revalidateCatalogBatch,
    revalidateDeal,
    revalidateCategory,
    revalidateContent,
    revalidateHeroBanners,
  } = require(revalidateId) as typeof import('../src/lib/revalidate');

  const originalProductFindById = Product.findById;
  const originalProductCreate = Product.create;

  try {
    // 2a. Deduplication + scoped price brackets
    recorded.length = 0;
    revalidateCatalogBatch({
      productSlugs: ['shoe-a', 'shoe-a', 'shoe-b'],
      categorySlugs: ['shoes', 'shoes'],
      prices: [1499],
      includeCategoriesIndex: false,
      includeSitemap: false,
    });
    const paths2a = recorded.map((r) => r.path);
    assert.equal(new Set(paths2a).size, paths2a.length, 'revalidateCatalogBatch must never call duplicate paths');
    assert.ok(paths2a.includes('/products-under-2000'), 'Price 1499 includes under-2000');
    assert.ok(paths2a.includes('/products-under-5000'), 'Price 1499 includes under-5000');
    assert.ok(!paths2a.includes('/products-under-500'), 'Price 1499 skips under-500');
    assert.ok(!paths2a.includes('/products-under-1000'), 'Price 1499 skips under-1000');
    assert.ok(!paths2a.includes('/categories'), 'includeCategoriesIndex=false skips /categories');
    assert.ok(!paths2a.includes('/sitemap.xml'), 'includeSitemap=false skips /sitemap.xml');
    assert.ok(paths2a.includes('/product/shoe-a') && paths2a.includes('/product/shoe-b'));
    assert.ok(paths2a.includes('/category/shoes'));
    assert.ok(paths2a.includes('/api/homepage/discovery'));

    // 2b. Deal invalidation stays tightly scoped
    recorded.length = 0;
    revalidateDeal(['old-slug', 'new-slug', 'old-slug']);
    assert.deepEqual(
      recorded.map((r) => r.path).sort(),
      ['/', '/deals', '/product/new-slug', '/product/old-slug', '/todays-deals'].sort()
    );

    // 2c. Content invalidation: article skips '/', guide includes '/', supports slug arrays
    recorded.length = 0;
    revalidateContent('article', ['old-post', 'new-post'], false);
    assert.deepEqual(
      recorded.map((r) => r.path).sort(),
      ['/blog', '/blog/new-post', '/blog/old-post'].sort()
    );

    recorded.length = 0;
    revalidateContent('guide', 'best-earbuds', true);
    assert.deepEqual(
      recorded.map((r) => r.path).sort(),
      ['/', '/guides', '/guides/best-earbuds', '/sitemap.xml'].sort()
    );

    // 2d. Category & hero banners include discovery / banner endpoints
    recorded.length = 0;
    revalidateCategory(['old-cat', 'new-cat'], true);
    assert.ok(recorded.some((r) => r.path === '/api/homepage/discovery'));
    assert.ok(recorded.some((r) => r.path === '/category/old-cat'));
    assert.ok(recorded.some((r) => r.path === '/category/new-cat'));
    assert.ok(!recorded.some((r) => r.path === '/deals'));

    recorded.length = 0;
    revalidateHeroBanners();
    assert.deepEqual(
      recorded.map((r) => r.path).sort(),
      ['/', '/api/hero-banners'].sort()
    );

    // 3. CSV Import Batching (no 5-product cap, single invalidation, 0-change no-op, partial failure safe)
    const csvImportId = require.resolve('../src/lib/csv-import');
    delete require.cache[csvImportId];
    const { executeCsvImport } = require(csvImportId) as typeof import('../src/lib/csv-import');

    // 3a. 0 successful mutations -> 0 revalidatePath calls
    recorded.length = 0;
    const allSkippedOrInvalid: RowValidationResult[] = [
      { rowNumber: 2, data: {}, status: 'duplicate', errors: ['Duplicate'] },
      { rowNumber: 3, data: {}, status: 'invalid', errors: ['Invalid row'] },
    ];
    const zeroResult = await executeCsvImport(allSkippedOrInvalid, { updateExisting: true });
    assert.equal(zeroResult.created, 0);
    assert.equal(zeroResult.updated, 0);
    assert.equal(recorded.length, 0, 'Zero successful rows must trigger zero revalidatePath calls');

    // 3b. 10 created products + 1 failed row -> 1 batch invalidation touching all 10 slugs without repeating listings
    Product.create = (async (doc: Record<string, unknown>) => ({
      slug: doc.slug,
      categorySlug: doc.categorySlug,
      price: doc.price,
    })) as unknown as typeof Product.create;
    Product.findById = (async () => null) as unknown as typeof Product.findById;

    const batchRows: RowValidationResult[] = Array.from({ length: 10 }, (_, idx) => ({
      rowNumber: idx + 2,
      data: { name: `Item ${idx + 1}` },
      status: 'valid' as const,
      errors: [],
      parsed: {
        name: `Item ${idx + 1}`,
        slug: `csv-item-${idx + 1}`,
        category: '000000000000000000000001' as never,
        categorySlug: idx % 2 === 0 ? 'electronics' : 'shoes',
        categoryName: idx % 2 === 0 ? 'Electronics' : 'Shoes',
        description: 'Desc',
        image: '/images/product-placeholder.svg',
        images: ['/images/product-placeholder.svg'],
        price: 2500,
        originalPrice: 4000,
        discountPercent: 38,
        rating: 0,
        reviewCount: 0,
        dealType: 'Regular',
        dealStatus: 'active',
        isFeatured: false,
        isTrending: false,
        isActive: true,
        pros: [],
        cons: [],
        source: 'csv_import',
      },
    }));
    batchRows.push({ rowNumber: 12, data: {}, status: 'invalid', errors: ['Bad price'] });

    recorded.length = 0;
    const partialResult = await executeCsvImport(batchRows, { updateExisting: false });
    assert.equal(partialResult.created, 10);
    assert.equal(partialResult.failed, 1);

    const homeCalls = recorded.filter((r) => r.path === '/');
    assert.equal(homeCalls.length, 1, 'Home page must be revalidated exactly once for whole CSV batch');
    for (let i = 1; i <= 10; i++) {
      assert.ok(
        recorded.some((r) => r.path === `/product/csv-item-${i}`),
        `CSV batch must revalidate touched product csv-item-${i}`
      );
    }
    assert.ok(!recorded.some((r) => r.path === '/product/undefined'));
    assert.ok(!recorded.some((r) => r.path === '/products-under-500'));
    assert.ok(recorded.some((r) => r.path === '/products-under-5000'));

    console.log('Phase 2 ISR & cache optimization tests passed (intervals, batching, deduplication, prefetch scoping).');
  } finally {
    Product.findById = originalProductFindById;
    Product.create = originalProductCreate;
    require.cache[nextCacheId]!.exports = originalNextCache;
    delete require.cache[revalidateId];
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
