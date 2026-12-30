import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { Product } from '../src/models/Product';
import { AffiliateClick } from '../src/models/AffiliateClick';
import { GET } from '../src/app/go/[marketplace]/[identifier]/route';
import { MARKETPLACE_CONFIGS } from '../src/lib/marketplaces';
import type { MarketplaceName } from '../src/types';

async function main() {
  // Intentionally offline: no production database reads/writes or real click events.
  delete process.env.MONGODB_URI;
  const originalFind = Product.findOne;
  const originalCreate = AffiliateClick.create;
  const events: unknown[] = [];
  const otherOffers: [MarketplaceName, string][] = [
    ['Flipkart', 'https://fkrt.it/example'],
    ['Myntra', 'https://www.myntra.com/example'],
    ['AJIO', 'https://www.ajio.com/example'],
    ['Meesho', 'https://www.meesho.com/example'],
  ];
  let destination = '';
  let name: MarketplaceName = 'Amazon';
  let isEntryActive = true;
  Product.findOne = (() => ({ lean: async () => ({ slug: 'qa-product', name: 'QA Product', marketplaces: [{ name, price: null, inStock: false, isActive: isEntryActive, isAffiliate: true, affiliateUrl: destination }] }) })) as unknown as typeof Product.findOne;
  AffiliateClick.create = ((event: unknown) => { events.push(event); return Promise.resolve({}); }) as unknown as typeof AffiliateClick.create;
  const origAmazonEnabled = MARKETPLACE_CONFIGS.Amazon.affiliateEnabled;
  try {
    // 1. Disabled Amazon offer or disabled global flag must still safely redirect back with 302
    name = 'Amazon';
    destination = 'https://link.amazon/B0eQvtHLL';
    isEntryActive = false;
    const inactiveAmzRes = await GET(new NextRequest('https://www.onlinesalelive.in/go/amazon/qa-product'), { params: Promise.resolve({ marketplace: 'amazon', identifier: 'qa-product' }) });
    assert.equal(inactiveAmzRes.status, 302, 'Inactive Amazon offer must redirect safely back to product page');
    assert.equal(events.length, 0, 'Inactive Amazon offer must not log click');

    isEntryActive = true;
    try {
      MARKETPLACE_CONFIGS.Amazon.affiliateEnabled = false;
      const disabledFlagRes = await GET(new NextRequest('https://www.onlinesalelive.in/go/amazon/qa-product'), { params: Promise.resolve({ marketplace: 'amazon', identifier: 'qa-product' }) });
      assert.equal(disabledFlagRes.status, 302, 'Globally disabled Amazon /go route must redirect safely back to product page');
      assert.equal(disabledFlagRes.headers.get('location'), 'https://www.onlinesalelive.in/product/qa-product?unavailable=true');
      assert.equal(disabledFlagRes.headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.equal(events.length, 0, 'Blocked Amazon redirect must not log affiliate click');
    } finally {
      MARKETPLACE_CONFIGS.Amazon.affiliateEnabled = origAmazonEnabled;
    }

    // 2. Active Amazon + other marketplaces must redirect cleanly and log clicks
    const activeAmzRes = await GET(new NextRequest('https://www.onlinesalelive.in/go/amazon/qa-product'), { params: Promise.resolve({ marketplace: 'amazon', identifier: 'qa-product' }) });
    assert.equal(activeAmzRes.status, 307);
    assert.equal(activeAmzRes.headers.get('location'), 'https://link.amazon/B0eQvtHLL');
    assert.equal(events.length, 1);

    for (const [marketplace, url] of otherOffers) {
      name = marketplace;
      destination = url;
      const response = await GET(new NextRequest(`https://www.onlinesalelive.in/go/${marketplace.toLowerCase()}/qa-product`), { params: Promise.resolve({ marketplace: marketplace.toLowerCase(), identifier: 'qa-product' }) });
      assert.equal(response.status, 307);
      assert.equal(response.headers.get('location'), url);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
    }
    assert.equal(events.length, 5, 'Enabled Amazon + all non-Amazon stores keep click tracking');

    // 3. Spoofed domain must still be rejected with 400
    name = 'Flipkart';
    destination = 'https://flipkart.com.attacker.example/product';
    const spoofedResponse = await GET(new NextRequest('https://www.onlinesalelive.in/go/flipkart/qa-product'), { params: Promise.resolve({ marketplace: 'flipkart', identifier: 'qa-product' }) });
    assert.equal(spoofedResponse.status, 400);
    assert.equal(events.length, 5, 'Rejected destination must not log a click');
    console.log('Offline redirect regression checks passed (active Amazon verified, disabled entries safe, other 4 marketplaces active, zero DB writes).');
  } finally {
    Product.findOne = originalFind;
    AffiliateClick.create = originalCreate;
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
