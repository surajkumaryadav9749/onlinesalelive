import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { publicCatalog, PRODUCT_PLACEHOLDER, AMAZON_DISCLOSURE, formatCatalogPrice } from '../src/lib/amazon-compliance';
import { MarketplaceComparison } from '../src/components/products/MarketplaceComparison';
import { filterAndSortProducts } from '../src/lib/filter-utils';
import { generateProductSchema } from '../src/lib/seo';
import { products } from '../src/data/products';
import { isAllowedMarketplaceUrl, MARKETPLACE_CONFIGS } from '../src/lib/marketplaces';

const origAmazonAffiliateEnabled = MARKETPLACE_CONFIGS.Amazon.affiliateEnabled;
assert.equal(origAmazonAffiliateEnabled, true, 'Amazon marketplace must have affiliateEnabled=true');

// Disabled-site compliance checks (verified by temporarily toggling affiliateEnabled=false in memory)
const fixture = structuredClone(products[0]);
fixture.marketplaces = [
  { name: 'Amazon', price: 999, originalPrice: 1999, url: 'https://www.amazon.in/dp/B000000001?tag=onlinesaleliv-21', affiliateUrl: 'https://link.amazon/example', isAffiliate: true, isActive: true, inStock: false, externalProductId: 'B000000001', couponCode: 'OLD', dealBadge: 'Price Drop' },
  { name: 'Flipkart', price: 1200, url: 'https://www.flipkart.com/example', inStock: true },
];
const before = JSON.stringify(fixture);
try {
  MARKETPLACE_CONFIGS.Amazon.affiliateEnabled = false;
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
} finally {
  MARKETPLACE_CONFIGS.Amazon.affiliateEnabled = origAmazonAffiliateEnabled;
}

const guide = publicCatalog({ topPicks: [{ price: 999 }], comparisonTable: { headers: ['Model', 'Price'], rows: [['Example', '999']] } });
assert.equal(guide.topPicks[0].price, 0);
assert.deepEqual(guide.comparisonTable.rows, [['Example']]);
assert.equal(isAllowedMarketplaceUrl('Amazon', 'https://amazon.in.attacker.example/item'), false);
assert.equal(isAllowedMarketplaceUrl('Amazon', 'https://amzn.to/example'), true);
assert.equal(isAllowedMarketplaceUrl('Amazon', 'https://link.amazon/B0eQvtHLL'), true);
assert.equal(isAllowedMarketplaceUrl('Flipkart', 'https://fkrt.it/example'), true);

// Active Amazon comparison display tests (against real enabled MARKETPLACE_CONFIGS.Amazon.affiliateEnabled === true)
try {
  // Scenario 0: Real newly added product structure (Amazon valid + originalPrice/inStock redacted, Flipkart without price hidden)
  const newProductFixture = publicCatalog({
    ...structuredClone(products[0]),
    name: 'Puma Unisex-Adult Glidepacer Running Shoe',
    slug: 'puma-unisex-adult-glidepacer-running-shoe',
    marketplaces: [
      {
        name: 'Amazon' as const,
        price: null,
        originalPrice: 8999,
        url: 'https://www.amazon.in/dp/B0HF75YFGK',
        affiliateUrl: 'https://link.amazon/B0eQvtHLL',
        isAffiliate: true,
        isActive: true,
        inStock: true,
      },
      {
        name: 'Flipkart' as const,
        price: null,
        url: 'https://www.flipkart.com/example',
        affiliateUrl: '',
        isAffiliate: false,
        isActive: true,
        inStock: true,
      },
    ],
  });
  const newProdHtml = renderToStaticMarkup(
    <MarketplaceComparison
      marketplaces={newProductFixture.marketplaces}
      productName={newProductFixture.name}
      productSlug={newProductFixture.slug}
    />
  );
  assert.ok(newProdHtml.includes('>Amazon<'), 'Amazon store name shown on new product');
  assert.ok(newProdHtml.includes('Buy on Amazon'), 'Buy on Amazon shown on new product');
  assert.ok(newProdHtml.includes('href="https://link.amazon/B0eQvtHLL"'), 'New product affiliate link rendered verbatim');
  assert.ok(!newProdHtml.includes('8,999') && !newProdHtml.includes('8999'), 'Amazon MRP hidden');
  assert.ok(!newProdHtml.includes('In Stock'), 'Amazon stock badge hidden');
  assert.ok(!('offers' in generateProductSchema(newProductFixture)), 'New product JSON-LD exposes zero Amazon price/offers');

  // Scenario 1: Product with both Amazon and Flipkart
  const mixedActive = structuredClone(products[0]);
  mixedActive.marketplaces = [
    {
      name: 'Amazon',
      price: 1899,
      originalPrice: 2999,
      url: 'https://www.amazon.in/dp/B0VALIDAMZ1',
      affiliateUrl: 'https://amzn.to/valid-mixed',
      isAffiliate: true,
      isActive: true,
      inStock: true,
      couponCode: 'AMZSECRET',
      dealBadge: 'Top Deal',
    },
    {
      name: 'Flipkart',
      price: 1200,
      originalPrice: 2000,
      url: 'https://www.flipkart.com/example',
      affiliateUrl: 'https://fkrt.it/valid-fk',
      isAffiliate: true,
      isActive: true,
      inStock: true,
    },
  ];
  const safeMixed = publicCatalog(mixedActive);
  assert.equal(safeMixed.marketplaces[0].price, null, 'Public API/catalog must suppress Amazon price');
  assert.equal(safeMixed.marketplaces[0].originalPrice, 0, 'Public API/catalog must suppress Amazon MRP');
  assert.equal(safeMixed.marketplaces[0].inStock, undefined, 'Public API/catalog must suppress Amazon stock');
  assert.equal(safeMixed.marketplaces[0].affiliateUrl, 'https://amzn.to/valid-mixed', 'Valid active Amazon affiliate URL preserved when enabled');
  assert.equal(safeMixed.marketplaces[1].price, 1200, 'Flipkart price preserved');

  const mixedHtml = renderToStaticMarkup(
    <MarketplaceComparison marketplaces={safeMixed.marketplaces} productName={safeMixed.name} productSlug={safeMixed.slug} />
  );
  assert.ok(mixedHtml.includes('>Amazon<'), 'Amazon store name row renders');
  assert.ok(mixedHtml.includes('Buy on Amazon'), 'Buy on Amazon button renders');
  assert.ok(mixedHtml.includes('href="https://amzn.to/valid-mixed"'), 'Uses valid saved Amazon affiliate/deep link');
  assert.ok(mixedHtml.includes('target="_blank"'), 'Opens Amazon link in new tab');
  assert.ok(mixedHtml.includes('rel="nofollow sponsored noopener noreferrer"'), 'Required rel attributes on Amazon link');
  assert.ok(!mixedHtml.includes('1,899') && !mixedHtml.includes('1899'), 'Amazon price hidden');
  assert.ok(!mixedHtml.includes('2,999') && !mixedHtml.includes('2999'), 'Amazon MRP hidden');
  assert.ok(!mixedHtml.includes('37% OFF'), 'Amazon discount hidden');
  assert.ok(!mixedHtml.includes('AMZSECRET') && !mixedHtml.includes('Top Deal'), 'Amazon badges/coupons hidden');
  assert.ok(!mixedHtml.includes('Check availability on Amazon'), 'No extra Amazon availability text');
  assert.ok(mixedHtml.includes('Buy on Flipkart'), 'Flipkart row remains active');
  assert.ok(mixedHtml.includes('1,200') && mixedHtml.includes('40% OFF') && mixedHtml.includes('In Stock'), 'Flipkart row keeps price, discount, and stock');
  assert.ok(mixedHtml.includes(`/go/flipkart/${safeMixed.slug}`), 'Flipkart redirect tracking remains unchanged');

  // Scenario 2: Product with only Amazon
  const amzOnlyActive = publicCatalog({ ...mixedActive, marketplaces: [mixedActive.marketplaces[0]] });
  const amzOnlyHtml = renderToStaticMarkup(
    <MarketplaceComparison marketplaces={amzOnlyActive.marketplaces} productName={amzOnlyActive.name} productSlug={amzOnlyActive.slug} />
  );
  assert.ok(amzOnlyHtml.includes('Buy on Amazon'), 'Amazon-only product displays Buy on Amazon');
  assert.ok(!amzOnlyHtml.includes('Marketplace pricing is currently unavailable'), 'Valid Amazon-only product does not fall back to unavailable state');
  assert.ok(!('offers' in generateProductSchema(amzOnlyActive)), 'Amazon-only schema must not expose price/offers');

  // Scenario 3: Product with only Flipkart
  const fkOnly = publicCatalog({ ...mixedActive, marketplaces: [mixedActive.marketplaces[1]] });
  const fkOnlyHtml = renderToStaticMarkup(
    <MarketplaceComparison marketplaces={fkOnly.marketplaces} productName={fkOnly.name} productSlug={fkOnly.slug} />
  );
  assert.ok(!fkOnlyHtml.includes('Buy on Amazon') && !fkOnlyHtml.includes('>Amazon<') && fkOnlyHtml.includes('Buy on Flipkart'), 'Flipkart-only renders unchanged');

  // Scenario 4: Amazon with empty affiliate URL (even if non-affiliate store url exists)
  const emptyAff = {
    ...mixedActive.marketplaces[0],
    affiliateUrl: '',
    url: 'https://www.amazon.in/dp/B0EMPTY01',
  };
  const emptyAffHtml = renderToStaticMarkup(
    <MarketplaceComparison marketplaces={[emptyAff]} productName="Empty Aff Test" productSlug="empty-aff" />
  );
  assert.ok(!emptyAffHtml.includes('Buy on Amazon') && !emptyAffHtml.includes('B0EMPTY01'), 'Empty affiliateUrl hides Buy on Amazon');

  // Scenario 5: Amazon with disabled affiliate link (isAffiliate=false or isActive=false)
  for (const disabledOffer of [
    { ...mixedActive.marketplaces[0], isAffiliate: false },
    { ...mixedActive.marketplaces[0], isActive: false },
  ]) {
    const disabledHtml = renderToStaticMarkup(
      <MarketplaceComparison marketplaces={[disabledOffer]} productName="Disabled Test" productSlug="disabled-test" />
    );
    assert.ok(!disabledHtml.includes('Buy on Amazon'), 'Disabled Amazon entry must not render Buy on Amazon');
  }

  // Scenario 6: Amazon with invalid or placeholder URL
  for (const badUrl of ['#', '   ', 'javascript:alert(1)', 'http://www.amazon.in/dp/B01', 'https://amazon.in.attacker.example/dp/B01']) {
    const badOffer = { ...mixedActive.marketplaces[0], affiliateUrl: badUrl };
    const badHtml = renderToStaticMarkup(
      <MarketplaceComparison marketplaces={[badOffer]} productName="Invalid URL Test" productSlug="invalid-url" />
    );
    assert.ok(!badHtml.includes('Buy on Amazon') && !badHtml.includes('attacker.example'), `Invalid/placeholder URL (${badUrl}) must hide Buy on Amazon`);
  }
} finally {
  MARKETPLACE_CONFIGS.Amazon.affiliateEnabled = origAmazonAffiliateEnabled;
}

console.log('Amazon compliance & comparison display regression checks passed (all scenarios verified).');
