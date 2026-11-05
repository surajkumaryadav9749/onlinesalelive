import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { NextRequest } from 'next/server';
import React from 'react';
import type { ProductFormData } from '../src/components/admin/ProductForm';
import { Product } from '../src/models/Product';
import type { IMarketplaceOffer } from '../src/models/Product';
import { marketplaceToInput, initializeMarketplaceInput, marketplaceToPayload, preserveMarketplaceFields } from '../src/lib/admin-product-marketplaces';

const require = createRequire(import.meta.url);
const names = ['Amazon', 'Flipkart', 'Myntra', 'AJIO', 'Meesho'] as const;
// Synthetic destinations only: no audited URLs, tracking IDs or database access.
const offers: IMarketplaceOffer[] = names.map((name, i) => ({
  name, price: i === 0 ? null : i * 100, originalPrice: i * 200,
  url: `https://example.invalid/${name}/product`,
  affiliateUrl: `https://example.invalid/${name}/affiliate?reference=fixture`,
  isAffiliate: i % 2 === 0, isActive: i !== 2, inStock: i !== 3,
  couponCode: `CODE${i}`, couponText: `Coupon ${i}`, externalProductId: `external-${i}`,
  notes: `Private note ${i}`, deliveryInfo: `Delivery ${i}`, dealBadge: `Badge ${i}`,
  lastUpdated: new Date('2026-01-02T03:04:05.000Z'),
}));
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value));

async function main() {
  const baseline = json(offers);
  const form = offers.map(marketplaceToInput).map(initializeMarketplaceInput);
  assert.equal(form[0].price, '');
  assert.equal(form[0].originalPrice, 0);
  const payload = json(form.map(marketplaceToPayload));
  assert.deepEqual(payload, baseline, 'No-op page mapping -> form state -> save payload preserves every field for all five stores');
  form[1] = { ...form[1], couponText: 'Intentionally changed' };
  const editedPayload = json(form.map(marketplaceToPayload));
  const edited = preserveMarketplaceFields(offers, editedPayload as unknown as IMarketplaceOffer[]);
  for (let i = 0; i < offers.length; i++) {
    assert.deepEqual(json(edited[i]), i === 1 ? { ...baseline[i], couponText: 'Intentionally changed' } : baseline[i]);
  }
  assert.deepEqual(json(offers), baseline, 'Mapping and merging never mutate inputs');
  const sparse = offers.map(({ name }) => ({ name }));
  assert.deepEqual(json(preserveMarketplaceFields(offers, sparse as IMarketplaceOffer[])), baseline, 'Omitted offer fields retain stored values');
  assert.deepEqual(preserveMarketplaceFields(offers, []), [], 'Explicit remove-all remains supported');
  assert.equal(preserveMarketplaceFields(offers, [offers[1]])[0].name, 'Flipkart', 'Explicit membership removal remains supported');

  // Mock dependencies before loading the real PUT route. No env changes or database writes.
  const modules = ['../src/lib/api-helpers', '../src/lib/db', '../src/lib/revalidate'];
  const originals = modules.map((id) => { const filename = require.resolve(id); require(filename); return { filename, module: require.cache[filename]!, exports: require.cache[filename]!.exports }; });
  const originalFind = Product.findOne;
  let saves = 0;
  const stored = new Product({ name: 'Fixture product', slug: 'fixture-product', category: '000000000000000000000001', categorySlug: 'fixture', price: 100, originalPrice: 100, marketplaces: offers });
  const originalSave = stored.save;
  stored.save = (async () => { saves++; return stored; }) as typeof stored.save;
  Product.findOne = (async () => stored) as unknown as typeof Product.findOne;
  try {
    originals[0].module.exports = { ...originals[0].exports, checkAdminAuth: async () => ({ session: { role: 'admin' } }) };
    originals[1].module.exports = { ...originals[1].exports, connectToDatabase: async () => ({ mocked: true }) };
    originals[2].module.exports = { ...originals[2].exports, revalidateCatalog: () => {} };
    const { default: EditProductPage } = require('../src/app/admin/(dashboard)/products/[id]/page') as typeof import('../src/app/admin/(dashboard)/products/[id]/page');
    Product.findOne = (() => ({ lean: async () => stored.toObject() })) as unknown as typeof Product.findOne;
    const page = await EditProductPage({ params: Promise.resolve({ id: 'fixture-product' }) });
    const children = (page as React.ReactElement<{ children: React.ReactNode[] }>).props.children;
    const editor = children.find((child): child is React.ReactElement<{ initialData: ProductFormData }> =>
      React.isValidElement(child) && 'initialData' in (child.props as object));
    assert.ok(editor, 'Actual edit page supplies initial form data');
    const pagePayload = editor.props.initialData.marketplaces.map(initializeMarketplaceInput).map(marketplaceToPayload);
    assert.deepEqual(json(pagePayload), baseline, 'Actual edit page preserves every marketplace field through form/save serialization');
    Product.findOne = (async () => stored) as unknown as typeof Product.findOne;
    const { PUT } = require('../src/app/api/products/[id]/route') as typeof import('../src/app/api/products/[id]/route');
    const put = (body: unknown) => PUT(new NextRequest('https://example.invalid/api/products/fixture-product', { method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }), { params: Promise.resolve({ id: 'fixture-product' }) });
    assert.equal((await put({ name: 'Edited product title' })).status, 200);
    assert.deepEqual(json(stored.marketplaces), baseline, 'Title-only PUT leaves marketplaces untouched');
    assert.equal((await put({ marketplaces: editedPayload })).status, 200);
    assert.deepEqual(json(stored.marketplaces), json(edited), 'Real PUT preserves unrelated offers after editing Flipkart');
    const reordered = [...sparse].reverse();
    assert.equal((await put({ marketplaces: reordered })).status, 200);
    assert.deepEqual(json(stored.marketplaces), json([...edited].reverse()), 'Sparse/reordered offers retain metadata by marketplace name');
    const intentional = json(stored.marketplaces);
    intentional[0] = { ...intentional[0], affiliateUrl: '', isAffiliate: false, isActive: false, couponCode: '', price: null };
    assert.equal((await put({ marketplaces: intentional })).status, 200);
    assert.deepEqual(json(stored.marketplaces), intentional, 'Explicit clears and false/null edits survive');
    for (const marketplaces of [null, {}, [null], [{ price: 1 }]]) assert.equal((await put({ marketplaces })).status, 400);
    assert.equal(saves, 4, 'Malformed payloads never save');
    assert.equal((await put({ marketplaces: [] })).status, 200);
    assert.equal(stored.marketplaces.length, 0, 'Real PUT retains intentional removal');
  } finally {
    stored.save = originalSave;
    Product.findOne = originalFind;
    for (const entry of originals) entry.module.exports = entry.exports;
  }
  console.log('Admin product preservation regression checks passed: five-store round trip, isolated edits, metadata, reordering, partial fields, explicit clearing/removal and actual PUT with mocked persistence.');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
