import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { publicCatalog, PRODUCT_PLACEHOLDER, AMAZON_DISCLOSURE, formatCatalogPrice } from '../src/lib/amazon-compliance';
import { MarketplaceComparison } from '../src/components/products/MarketplaceComparison';
import { filterAndSortProducts } from '../src/lib/filter-utils';
import { generateProductSchema } from '../src/lib/seo';
import { products } from '../src/data/products';
import { isAllowedMarketplaceUrl } from '../src/lib/marketplaces';

const fixture = structuredClone(products[0]);
fixture.marketplaces = [
  { name: 'Amazon', price: 999, originalPrice: 1999, url: 'https://www.amazon.in/dp/B000000001?tag=onlinesaleliv-21', affiliateUrl: 'https://link.amazon/example', isAffiliate: true, isActive: true, inStock: false, externalProductId: 'B000000001', couponCode: 'OLD', dealBadge: 'Price Drop' },
  { name: 'Flipkart', price: 1200, url: 'https://www.flipkart.com/example', inStock: true },
];
const before = JSON.stringify(fixture);
const safe = publicCatalog(fixture);
assert.equal(JSON.stringify(fixture), before, 'Database input must remain unchanged');
assert.equal(safe.price, 0);
assert.equal(safe.discountPercent, 0);
assert.equal(safe.rating, 0);
assert.equal(safe.image, PRODUCT_PLACEHOLDER);
assert.equal(safe.marketplaces[0].price, null);
assert.equal(safe.marketplaces[0].url, '#');
assert.equal(safe.marketplaces[0].affiliateUrl, '');
assert.equal(safe.marketplaces[0].isAffiliate, false);
assert.equal(safe.marketplaces[0].isActive, false);
assert.equal(safe.marketplaces[0].externalProductId, 'B000000001', 'ASIN must be preserved for future Creators API');
assert.equal(safe.marketplaces[0].couponCode, '');
assert.deepEqual(safe.marketplaces[1], fixture.marketplaces[1], 'Other store offer must survive');
assert.deepEqual(publicCatalog(safe), safe, 'Nested sanitization must be idempotent');
assert.deepEqual(publicCatalog({ products: [fixture] }).products[0], safe);
assert.equal(formatCatalogPrice(safe.price), 'Check price at store');
assert.equal(filterAndSortProducts([safe], { maxPrice: 5000 }).length, 0, 'Unknown Amazon price must not qualify for budget');
assert.equal(filterAndSortProducts([safe], { marketplace: 'Amazon' }).length, 0, 'Disabled Amazon offer must not match active Amazon store filter');
assert.equal(filterAndSortProducts([safe], { marketplace: 'Flipkart' }).length, 1, 'Other marketplace discovery must remain working');

const html = renderToStaticMarkup(<MarketplaceComparison marketplaces={fixture.marketplaces} productName={fixture.name} productSlug={fixture.slug} />);
assert.ok(!html.includes('Check Price on Amazon'), 'Amazon CTA must be disabled/hidden');
assert.ok(!html.includes('Buy on Amazon'), 'Amazon Buy CTA must be disabled/hidden');
assert.ok(!html.includes('link.amazon'), 'Old Amazon affiliate URL must not be rendered');
assert.ok(!html.includes('onlinesaleliv-21'), 'Old tracking tag must not be rendered');
assert.ok(!html.includes(`/go/amazon/${fixture.slug}`), 'Amazon /go CTA must be hidden while disabled');
assert.ok(html.includes(AMAZON_DISCLOSURE));
assert.ok(html.includes('Buy on Flipkart'), 'Flipkart CTA must remain active');
assert.ok(html.includes(`/go/flipkart/${fixture.slug}`), 'Flipkart click tracking must remain active');
assert.ok(!html.includes('999'), 'Amazon stale price must not be rendered');
assert.ok(!html.includes('OLD'), 'Amazon stale coupons must not be rendered');
assert.ok(html.includes('nofollow sponsored'));

const amazonOnlyHtml = renderToStaticMarkup(<MarketplaceComparison marketplaces={[fixture.marketplaces[0]]} productName={fixture.name} productSlug={fixture.slug} />);
assert.ok(!amazonOnlyHtml.includes('/go/amazon/'), 'Amazon-only product must not render /go/amazon link');
assert.ok(amazonOnlyHtml.includes('Marketplace pricing is currently unavailable'), 'Amazon-only fallback message must render cleanly');

const schema = JSON.stringify(generateProductSchema(fixture));
assert.ok(!schema.includes('999'));
assert.ok(!schema.includes('aggregateRating'));
assert.ok(schema.includes('1200'), 'Other store schema remains');
const amazonOnly = { ...fixture, marketplaces: [fixture.marketplaces[0]] };
assert.ok(!('offers' in generateProductSchema(amazonOnly)), 'No fabricated fallback offer');
const guide = publicCatalog({ topPicks: [{ price: 999 }], comparisonTable: { headers: ['Model', 'Price'], rows: [['Example', '999']] } });
assert.equal(guide.topPicks[0].price, 0);
assert.deepEqual(guide.comparisonTable.rows, [['Example']]);
assert.equal(isAllowedMarketplaceUrl('Amazon', 'https://amazon.in.attacker.example/item'), false);
assert.equal(isAllowedMarketplaceUrl('Amazon', 'https://amzn.to/example'), true);
assert.equal(isAllowedMarketplaceUrl('Flipkart', 'https://fkrt.it/example'), true);
console.log('Amazon compliance & disabled-affiliate regression checks passed (old links stripped, ASIN preserved, Flipkart active, immutability, filters, SEO).');
