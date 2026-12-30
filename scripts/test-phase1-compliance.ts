import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { NextRequest } from 'next/server';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Product } from '../src/models/Product';
import { Review } from '../src/models/Review';
import { Article } from '../src/models/Article';
import { Deal } from '../src/models/Deal';
import { Category } from '../src/models/Category';
import { publicCatalog, PRODUCT_PLACEHOLDER } from '../src/lib/amazon-compliance';
import { generateProductSchema } from '../src/lib/seo';
import { RatingStars } from '../src/components/ui/RatingStars';
import { parseCsvString, validateCsvRows } from '../src/lib/csv-import';

const require = createRequire(import.meta.url);

async function main() {
  const modules = ['../src/lib/api-helpers', '../src/lib/db', '../src/lib/revalidate'];
  const originals = modules.map((id) => {
    const filename = require.resolve(id);
    require(filename);
    return { filename, module: require.cache[filename]!, exports: require.cache[filename]!.exports };
  });

  const amazonProduct = {
    _id: '000000000000000000000101',
    name: 'Amazon Only Gadget',
    slug: 'amazon-only-gadget',
    description: 'Amazon product description',
    categorySlug: 'electronics',
    price: 1999,
    originalPrice: 3999,
    discountPercent: 50,
    rating: 4.4,
    reviewCount: 80,
    image: 'https://m.media-amazon.com/images/I/test.jpg',
    images: ['https://m.media-amazon.com/images/I/test.jpg'],
    isActive: true,
    marketplaces: [
      {
        name: 'Amazon',
        price: 1999,
        originalPrice: 3999,
        url: 'https://www.amazon.in/dp/B0TESTAMZ01',
        affiliateUrl: 'https://link.amazon/oldtag',
        isAffiliate: true,
        isActive: true,
        inStock: true,
        externalProductId: 'B0TESTAMZ01',
      },
    ],
  };

  const flipkartProduct = {
    _id: '000000000000000000000102',
    name: 'Flipkart Only Gadget',
    slug: 'flipkart-only-gadget',
    description: 'Flipkart product description',
    categorySlug: 'electronics',
    price: 1499,
    originalPrice: 2499,
    discountPercent: 40,
    rating: 4.3,
    reviewCount: 42,
    image: 'https://rukminim2.flixcart.com/image/test.jpg',
    images: ['https://rukminim2.flixcart.com/image/test.jpg'],
    isActive: true,
    marketplaces: [
      {
        name: 'Flipkart',
        price: 1499,
        originalPrice: 2499,
        url: 'https://www.flipkart.com/item/p/itm102',
        affiliateUrl: 'https://fkrt.it/fk102',
        isAffiliate: true,
        isActive: true,
        inStock: true,
      },
    ],
  };

  const mixedProduct = {
    _id: '000000000000000000000103',
    name: 'Mixed Store Shoes',
    slug: 'mixed-store-shoes',
    description: 'Sold on Amazon and Flipkart',
    categorySlug: 'shoes',
    price: 2364,
    originalPrice: 4999,
    discountPercent: 53,
    rating: 4.2,
    reviewCount: 15,
    image: 'https://m.media-amazon.com/images/I/mixed.jpg',
    images: ['https://m.media-amazon.com/images/I/mixed.jpg'],
    isActive: true,
    marketplaces: [
      {
        name: 'Amazon',
        price: 2100,
        originalPrice: 4999,
        url: 'https://www.amazon.in/dp/B0TESTMIX03',
        affiliateUrl: 'https://link.amazon/oldmix',
        isAffiliate: true,
        isActive: true,
        inStock: true,
        externalProductId: 'B0TESTMIX03',
      },
      {
        name: 'Flipkart',
        price: 2364,
        originalPrice: 4999,
        url: 'https://www.flipkart.com/shoes/p/itm103',
        affiliateUrl: 'https://fkrt.it/fkmix',
        isAffiliate: true,
        isActive: true,
        inStock: true,
      },
    ],
  };

  const amazonReviewPopulated = {
    _id: '000000000000000000000201',
    title: 'Amazon Product Review',
    slug: 'amazon-product-review',
    product: amazonProduct,
    productSlug: 'amazon-only-gadget',
    productName: 'Amazon Only Gadget',
    image: 'https://m.media-amazon.com/images/I/test.jpg',
    rating: 4.4,
    verdict: 'Editorial overview',
    price: 1999,
    originalPrice: 3999,
    discountPercent: 50,
    marketplaces: [],
    isPublished: true,
  };

  const amazonReviewSlugOnly = {
    _id: '000000000000000000000202',
    title: 'Amazon Slug-Only Review',
    slug: 'amazon-slug-only-review',
    product: undefined,
    productSlug: 'amazon-only-gadget',
    productName: 'Amazon Only Gadget',
    image: 'https://cdn.example.com/unverified.jpg',
    rating: 4.1,
    verdict: 'Editorial overview',
    price: 1999,
    originalPrice: 3999,
    discountPercent: 50,
    marketplaces: [],
    isPublished: true,
  };

  const flipkartReview = {
    _id: '000000000000000000000203',
    title: 'Flipkart Product Review',
    slug: 'flipkart-product-review',
    product: flipkartProduct,
    productSlug: 'flipkart-only-gadget',
    productName: 'Flipkart Only Gadget',
    image: 'https://rukminim2.flixcart.com/image/test.jpg',
    rating: 4.3,
    verdict: 'Good value',
    price: 1499,
    originalPrice: 2499,
    discountPercent: 40,
    marketplaces: flipkartProduct.marketplaces,
    isPublished: true,
  };

  const publishedArticle = {
    _id: '000000000000000000000301',
    title: 'Published Guide Article',
    slug: 'published-guide-article',
    excerpt: 'Excerpt',
    content: 'Body',
    image: 'https://m.media-amazon.com/images/I/article.jpg',
    isPublished: true,
  };

  const draftArticle = {
    _id: '000000000000000000000302',
    title: 'Draft Secret Article',
    slug: 'draft-secret-article',
    excerpt: 'Draft excerpt',
    content: 'Draft body',
    image: 'https://images.unsplash.com/photo-1',
    isPublished: false,
  };

  const originalProductFind = Product.find;
  const originalProductFindOne = Product.findOne;
  const originalProductCreate = Product.create;
  const originalReviewFind = Review.find;
  const originalReviewFindOne = Review.findOne;
  const originalReviewCreate = Review.create;
  const originalArticleFind = Article.find;
  const originalArticleFindOne = Article.findOne;
  const originalDealFind = Deal.find;
  const originalCategoryFind = Category.find;
  const originalCategoryFindOne = Category.findOne;

  let isAdmin = false;
  let lastProductFilter: Record<string, unknown> = {};
  let lastArticleFilter: Record<string, unknown> = {};

  try {
    originals[0].module.exports = {
      ...originals[0].exports,
      checkAdminAuth: async () =>
        isAdmin
          ? { session: { role: 'admin', id: 'admin-1' }, errorResponse: null }
          : { session: null, errorResponse: new Response('Unauthorized', { status: 401 }) },
    };
    originals[1].module.exports = {
      ...originals[1].exports,
      connectToDatabase: async () => ({ mocked: true }),
    };
    originals[2].module.exports = {
      ...originals[2].exports,
      revalidateCatalog: () => {},
      revalidateContent: () => {},
    };

    Product.find = ((filter: Record<string, unknown>, projection?: unknown) => {
      lastProductFilter = filter;
      const list = projection
        ? [{ slug: 'amazon-only-gadget', marketplaces: amazonProduct.marketplaces }]
        : filter['marketplaces.name']
          ? [flipkartProduct]
          : [amazonProduct, flipkartProduct, mixedProduct];
      const chain = {
        populate: () => chain,
        sort: () => chain,
        limit: () => chain,
        lean: async () => list,
      };
      return chain;
    }) as unknown as typeof Product.find;

    Product.findOne = ((query: Record<string, unknown>) => {
      const target =
        query.slug === 'flipkart-only-gadget'
          ? flipkartProduct
          : query.slug === 'mixed-store-shoes'
            ? mixedProduct
            : amazonProduct;
      const chain = {
        populate: () => chain,
        lean: async () => target,
      };
      return chain;
    }) as unknown as typeof Product.findOne;

    Review.find = ((filter: Record<string, unknown>) => {
      const rows = filter.isPublished ? [amazonReviewPopulated, amazonReviewSlugOnly, flipkartReview] : [amazonReviewPopulated];
      const chain = {
        populate: () => chain,
        sort: () => chain,
        lean: async () => rows,
      };
      return chain;
    }) as unknown as typeof Review.find;

    Review.findOne = ((query: Record<string, unknown>) => {
      const target =
        query.slug === 'flipkart-product-review'
          ? flipkartReview
          : query.slug === 'amazon-slug-only-review'
            ? amazonReviewSlugOnly
            : amazonReviewPopulated;
      const chain = {
        populate: () => chain,
        lean: async () => target,
      };
      return chain;
    }) as unknown as typeof Review.findOne;

    Article.find = ((filter: Record<string, unknown>) => {
      lastArticleFilter = filter;
      const rows = filter.isPublished === true ? [publishedArticle] : [publishedArticle, draftArticle];
      const chain = {
        sort: () => chain,
        lean: async () => rows,
      };
      return chain;
    }) as unknown as typeof Article.find;

    Article.findOne = ((query: Record<string, unknown>) => {
      const target = query.slug === 'draft-secret-article' ? draftArticle : publishedArticle;
      return { lean: async () => target };
    }) as unknown as typeof Article.findOne;

    Deal.find = (() => {
      const chain = {
        populate: () => chain,
        sort: () => chain,
        lean: async () => [],
      };
      return chain;
    }) as unknown as typeof Deal.find;

    const { GET: getProducts, POST: postProduct } = require('../src/app/api/products/route') as typeof import('../src/app/api/products/route');
    const { GET: getProductById } = require('../src/app/api/products/[id]/route') as typeof import('../src/app/api/products/[id]/route');
    const { GET: getReviews, POST: postReview } = require('../src/app/api/reviews/route') as typeof import('../src/app/api/reviews/route');
    const { GET: getReviewById } = require('../src/app/api/reviews/[id]/route') as typeof import('../src/app/api/reviews/[id]/route');
    const { GET: getArticles } = require('../src/app/api/articles/route') as typeof import('../src/app/api/articles/route');
    const { GET: getArticleById } = require('../src/app/api/articles/[id]/route') as typeof import('../src/app/api/articles/[id]/route');

    // 1, 2, 3, 11. Public Products API: Amazon-only, Flipkart-only, Mixed + maxPrice filter guard
    isAdmin = false;
    const pubProdsRes = await getProducts(new NextRequest('https://www.onlinesalelive.in/api/products?maxPrice=3000'));
    const pubProdsJson = await pubProdsRes.json();
    assert.ok('$ne' in (lastProductFilter['marketplaces.name'] as Record<string, unknown>), 'Public maxPrice query must exclude Amazon products');
    assert.equal(pubProdsJson.data[0].price, 1499, 'Flipkart-only product retains price');
    assert.equal(pubProdsJson.data[0].rating, 4.3, 'Existing Flipkart rating preserved');

    const pubAmzRes = await getProductById(new NextRequest('https://www.onlinesalelive.in/api/products/amazon-only-gadget'), { params: Promise.resolve({ id: 'amazon-only-gadget' }) });
    const pubAmz = (await pubAmzRes.json()).data;
    assert.equal(pubAmz.price, 0);
    assert.equal(pubAmz.rating, 0);
    assert.equal(pubAmz.image, PRODUCT_PLACEHOLDER);
    assert.equal(pubAmz.marketplaces[0].price, null);
    assert.equal(pubAmz.marketplaces[0].originalPrice, 0);
    assert.equal(pubAmz.marketplaces[0].inStock, undefined);
    assert.equal(pubAmz.marketplaces[0].url, '#');
    assert.equal(pubAmz.marketplaces[0].affiliateUrl, 'https://link.amazon/oldtag');
    assert.equal(pubAmz.marketplaces[0].isActive, true);
    assert.equal(pubAmz.marketplaces[0].externalProductId, 'B0TESTAMZ01');

    const disabledOfferSanitized = publicCatalog({
      ...amazonProduct,
      marketplaces: [{ ...amazonProduct.marketplaces[0], isAffiliate: false, affiliateUrl: '' }],
    });
    assert.equal(disabledOfferSanitized.marketplaces[0].isActive, false);
    assert.equal(disabledOfferSanitized.marketplaces[0].affiliateUrl, '');

    const pubMixRes = await getProductById(new NextRequest('https://www.onlinesalelive.in/api/products/mixed-store-shoes'), { params: Promise.resolve({ id: 'mixed-store-shoes' }) });
    const pubMix = (await pubMixRes.json()).data;
    assert.equal(pubMix.price, 0, 'Mixed product aggregate price suppressed');
    assert.equal(pubMix.image, PRODUCT_PLACEHOLDER, 'Mixed product aggregate image suppressed');
    assert.equal(pubMix.marketplaces[0].price, null, 'Amazon offer price suppressed');
    assert.equal(pubMix.marketplaces[0].inStock, undefined, 'Amazon offer stock suppressed');
    assert.equal(pubMix.marketplaces[1].price, 2364, 'Flipkart offer preserved on mixed product');
    assert.equal(pubMix.marketplaces[1].affiliateUrl, 'https://fkrt.it/fkmix');

    // 4, 5. Reviews API: Amazon populated, Amazon productSlug-only, Flipkart review
    const pubRevsRes = await getReviews(new NextRequest('https://www.onlinesalelive.in/api/reviews?all=true'));
    const pubRevs = (await pubRevsRes.json()).data;
    assert.equal(pubRevs.length, 3);
    assert.equal(pubRevs[0].price, 0, 'Populated Amazon review top-level price redacted');
    assert.equal(pubRevs[0].rating, 0, 'Populated Amazon review top-level rating redacted');
    assert.equal(pubRevs[0].image, PRODUCT_PLACEHOLDER, 'Populated Amazon review image redacted');
    assert.equal(pubRevs[1].price, 0, 'Slug-only Amazon review top-level price redacted');
    assert.equal(pubRevs[1].rating, 0, 'Slug-only Amazon review top-level rating redacted');
    assert.equal(pubRevs[1].image, PRODUCT_PLACEHOLDER, 'Slug-only Amazon review image redacted');
    assert.equal(pubRevs[2].price, 1499, 'Flipkart review price preserved');
    assert.equal(pubRevs[2].rating, 4.3, 'Flipkart review rating preserved');
    assert.equal(pubRevs[2].image, 'https://rukminim2.flixcart.com/image/test.jpg', 'Flipkart review image preserved');

    const pubRevDetailRes = await getReviewById(new NextRequest('https://www.onlinesalelive.in/api/reviews/amazon-slug-only-review'), { params: Promise.resolve({ id: 'amazon-slug-only-review' }) });
    const pubRevDetail = (await pubRevDetailRes.json()).data;
    assert.equal(pubRevDetail.price, 0);
    assert.equal(pubRevDetail.rating, 0);
    assert.equal(pubRevDetail.image, PRODUCT_PLACEHOLDER);

    // 6, 7. Public vs Admin Articles API drafts + Amazon image sanitization
    isAdmin = false;
    const pubArtRes = await getArticles(new NextRequest('https://www.onlinesalelive.in/api/articles?all=true'));
    const pubArtJson = await pubArtRes.json();
    assert.equal(lastArticleFilter.isPublished, true, 'Public ?all=true must still filter isPublished: true');
    assert.equal(pubArtJson.data.length, 1);
    assert.equal(pubArtJson.data[0].image, PRODUCT_PLACEHOLDER, 'Amazon article image sanitized for public');

    const pubDraftRes = await getArticleById(new NextRequest('https://www.onlinesalelive.in/api/articles/draft-secret-article'), { params: Promise.resolve({ id: 'draft-secret-article' }) });
    assert.equal(pubDraftRes.status, 404, 'Public cannot fetch draft article by slug');

    isAdmin = true;
    const admArtRes = await getArticles(new NextRequest('https://www.onlinesalelive.in/api/articles?all=true'));
    const admArtJson = await admArtRes.json();
    assert.equal(admArtJson.data.length, 2, 'Admin can access drafts');
    assert.equal(admArtJson.data[0].image, 'https://m.media-amazon.com/images/I/article.jpg', 'Admin retains raw article image');

    const admDraftRes = await getArticleById(new NextRequest('https://www.onlinesalelive.in/api/articles/draft-secret-article'), { params: Promise.resolve({ id: 'draft-secret-article' }) });
    assert.equal(admDraftRes.status, 200, 'Admin can fetch draft article');

    // 8, 9, 12. Missing rating defaults to 0; existing ratings preserved; admin retains management fields
    assert.equal(Product.schema.path('rating').options.default, 0, 'ProductSchema rating default must be 0');
    assert.equal(Review.schema.path('rating').options.default, 0, 'ReviewSchema rating default must be 0');

    let capturedProdPayload: Record<string, unknown> = {};
    let capturedRevPayload: Record<string, unknown> = {};
    Category.findOne = (() => ({ _id: '000000000000000000000099', slug: 'electronics' })) as unknown as typeof Category.findOne;
    Product.findOne = (() => null) as unknown as typeof Product.findOne;
    Product.create = (async (doc: Record<string, unknown>) => { capturedProdPayload = doc; return doc; }) as unknown as typeof Product.create;
    Review.findOne = (() => null) as unknown as typeof Review.findOne;
    Review.create = (async (doc: Record<string, unknown>) => { capturedRevPayload = doc; return doc; }) as unknown as typeof Review.create;

    await postProduct(new NextRequest('https://www.onlinesalelive.in/api/products', {
      method: 'POST',
      body: JSON.stringify({ name: 'Unrated Item', slug: 'unrated-item', category: 'electronics', price: 500 }),
      headers: { 'Content-Type': 'application/json' },
    }));
    assert.equal(capturedProdPayload.rating, 0, 'Product POST without rating must store 0');

    await postReview(new NextRequest('https://www.onlinesalelive.in/api/reviews', {
      method: 'POST',
      body: JSON.stringify({ title: 'Unrated Review', slug: 'unrated-review' }),
      headers: { 'Content-Type': 'application/json' },
    }));
    assert.equal(capturedRevPayload.rating, 0, 'Review POST without rating must store 0');

    const starsZero = renderToStaticMarkup(React.createElement(RatingStars, { rating: 0, reviewCount: 0 }));
    assert.equal(starsZero, '', 'RatingStars must render nothing for 0 rating');

    // Restore findOne for admin GET test
    Product.findOne = (() => ({ populate: () => ({ lean: async () => amazonProduct }) })) as unknown as typeof Product.findOne;
    const admAmzRes = await getProductById(new NextRequest('https://www.onlinesalelive.in/api/products/amazon-only-gadget'), { params: Promise.resolve({ id: 'amazon-only-gadget' }) });
    const admAmz = (await admAmzRes.json()).data;
    assert.equal(admAmz.marketplaces[0].externalProductId, 'B0TESTAMZ01');
    assert.equal(admAmz.image, 'https://m.media-amazon.com/images/I/test.jpg');

    // 10. CSV import does not invent ratings
    Category.find = (() => ({ lean: async () => [{ _id: 'cat1', name: 'Electronics', slug: 'electronics' }] })) as unknown as typeof Category.find;
    Product.find = (() => ({ select: () => ({ lean: async () => [] }) })) as unknown as typeof Product.find;
    const csvNoRating = 'name,slug,category,price,originalPrice\nCSV Item,csv-item,Electronics,500,900';
    const parsedCsv = parseCsvString(csvNoRating);
    const validatedCsv = await validateCsvRows(parsedCsv.rows, { updateExisting: false });
    assert.equal(validatedCsv.rows[0].parsed?.rating, 0, 'CSV import without rating must default to 0, not 4.0');
    assert.equal(validatedCsv.preview[0].rating, '0');

    // 13. JSON-LD does not invent aggregateRating when unrated or Amazon-associated
    const unratedFlipkart = { ...flipkartProduct, id: 'fk-unrated', category: 'Electronics', pros: [], cons: [], specifications: {}, rating: 0, reviewCount: 0 } as never;
    assert.ok(!('aggregateRating' in generateProductSchema(unratedFlipkart)), 'Unrated product schema must omit aggregateRating');
    const amazonSchema = generateProductSchema({ ...amazonProduct, id: 'amz-1', category: 'Electronics', pros: [], cons: [], specifications: {} } as never);
    assert.ok(!('aggregateRating' in amazonSchema), 'Amazon product schema must omit aggregateRating');
    assert.ok(!('offers' in amazonSchema), 'Amazon-only product schema must omit offers');

    // Suppress unused helper warning check
    assert.equal(publicCatalog(flipkartProduct).price, 1499);

    console.log('Phase 1 compliance regression suite passed (all 13 scenarios verified offline).');
  } finally {
    Product.find = originalProductFind;
    Product.findOne = originalProductFindOne;
    Product.create = originalProductCreate;
    Review.find = originalReviewFind;
    Review.findOne = originalReviewFindOne;
    Review.create = originalReviewCreate;
    Article.find = originalArticleFind;
    Article.findOne = originalArticleFindOne;
    Deal.find = originalDealFind;
    Category.find = originalCategoryFind;
    Category.findOne = originalCategoryFindOne;
    for (const entry of originals) entry.module.exports = entry.exports;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
