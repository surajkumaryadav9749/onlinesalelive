import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { Product } from '../src/models/Product';
import { AffiliateClick } from '../src/models/AffiliateClick';
import { GET } from '../src/app/go/[marketplace]/[identifier]/route';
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
  Product.findOne = (() => ({ lean: async () => ({ slug: 'qa-product', name: 'QA Product', marketplaces: [{ name, price: null, inStock: false, isActive: true, isAffiliate: true, affiliateUrl: destination }] }) })) as unknown as typeof Product.findOne;
  AffiliateClick.create = ((event: unknown) => { events.push(event); return Promise.resolve({}); }) as unknown as typeof AffiliateClick.create;
  try {
    // 1. Amazon redirect must be blocked safely while affiliate account is disabled
    name = 'Amazon';
    destination = 'https://link.amazon/old-closed-tag';
    const amzResponse = await GET(new NextRequest('https://www.onlinesalelive.in/go/amazon/qa-product'), { params: Promise.resolve({ marketplace: 'amazon', identifier: 'qa-product' }) });
    assert.equal(amzResponse.status, 302, 'Disabled Amazon /go route must redirect safely back to product page');
    assert.equal(amzResponse.headers.get('location'), 'https://www.onlinesalelive.in/product/qa-product?unavailable=true');
    assert.equal(amzResponse.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(events.length, 0, 'Blocked Amazon redirect must not log affiliate click');

    // 2. Other marketplaces must continue redirecting and logging clicks
    for (const [marketplace, url] of otherOffers) {
      name = marketplace;
      destination = url;
      const response = await GET(new NextRequest(`https://www.onlinesalelive.in/go/${marketplace.toLowerCase()}/qa-product`), { params: Promise.resolve({ marketplace: marketplace.toLowerCase(), identifier: 'qa-product' }) });
      assert.equal(response.status, 307);
      assert.equal(response.headers.get('location'), url);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
    }
    assert.equal(events.length, 4, 'All non-Amazon stores keep click tracking');

    // 3. Spoofed non-Amazon domain must still be rejected with 400
    name = 'Flipkart';
    destination = 'https://flipkart.com.attacker.example/product';
    const spoofedResponse = await GET(new NextRequest('https://www.onlinesalelive.in/go/flipkart/qa-product'), { params: Promise.resolve({ marketplace: 'flipkart', identifier: 'qa-product' }) });
    assert.equal(spoofedResponse.status, 400);
    assert.equal(events.length, 4, 'Rejected destination must not log a click');
    console.log('Offline redirect regression checks passed (Amazon disabled safely, other 4 marketplaces active, zero DB writes).');
  } finally {
    Product.findOne = originalFind;
    AffiliateClick.create = originalCreate;
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
