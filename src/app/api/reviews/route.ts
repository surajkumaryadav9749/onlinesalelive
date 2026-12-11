import { publicCatalog } from '@/lib/amazon-compliance';
import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Review } from '@/models/Review';
import { Product } from '@/models/Product';
import { checkAdminAuth, errorResponse, successResponse, isValidId } from '@/lib/api-helpers';
import { revalidateContent } from '@/lib/revalidate';

export async function GET(req: NextRequest) {
  try {
    const conn = await connectToDatabase();
    if (!conn) return errorResponse('Database connection failed', 503);

    const { session } = await checkAdminAuth();
    const { searchParams } = new URL(req.url);
    const all = searchParams.get('all') === 'true';

    const filter: Record<string, unknown> = all && session ? {} : { isPublished: true };
    const reviews = await Review.find(filter)
      .populate('product', 'name slug price originalPrice image discountPercent marketplaces')
      .sort({ publishedAt: -1 })
      .lean();

    if (session) {
      return successResponse(reviews);
    }

    const missingSlugs = reviews
      .filter((r) => !r.product && r.productSlug)
      .map((r) => String(r.productSlug).trim().toLowerCase());

    let productBySlug = new Map<string, { marketplaces?: unknown[] }>();
    if (missingSlugs.length > 0) {
      const linkedProducts = await Product.find(
        { slug: { $in: missingSlugs } },
        { slug: 1, marketplaces: 1 }
      ).lean();
      productBySlug = new Map(
        linkedProducts.map((p) => [String(p.slug).toLowerCase(), { marketplaces: p.marketplaces }])
      );
    }

    const sanitized = reviews.map((r) => {
      if (!r.product && r.productSlug) {
        const linked = productBySlug.get(String(r.productSlug).trim().toLowerCase());
        if (linked) {
          const withProd = publicCatalog({ ...r, product: linked });
          delete (withProd as Record<string, unknown>).product;
          return withProd;
        }
      }
      return publicCatalog(r);
    });

    return successResponse(sanitized);
  } catch (err) {
    console.error('Error fetching reviews:', err instanceof Error ? err.message : err);
    return errorResponse('Failed to fetch reviews', 500);
  }
}

export async function POST(req: NextRequest) {
  const { errorResponse: authError } = await checkAdminAuth();
  if (authError) return authError;

  try {
    const conn = await connectToDatabase();
    if (!conn) return errorResponse('Database connection failed', 503);

    const body = await req.json();
    const {
      title,
      slug,
      excerpt,
      content,
      product,
      productName,
      image,
      rating,
      verdict,
      pros,
      cons,
      specifications,
      price,
      originalPrice,
      discountPercent,
      marketplaces,
      author,
      isPublished,
      seoTitle,
      seoDescription,
    } = body;

    if (!title || !slug) {
      return errorResponse('Review title and slug are required');
    }

    const normalizedSlug = String(slug).trim().toLowerCase();
    const existing = await Review.findOne({ slug: normalizedSlug });
    if (existing) {
      return errorResponse(`Review with slug '${normalizedSlug}' already exists`);
    }

    let prodId;
    let prodSlug = '';
    let prodName = productName || '';
    if (product) {
      const prodDoc = isValidId(product)
        ? await Product.findById(product)
        : await Product.findOne({ slug: String(product).toLowerCase() });
      if (prodDoc) {
        prodId = prodDoc._id;
        prodSlug = prodDoc.slug;
        if (!prodName) prodName = prodDoc.name;
      }
    }

    const review = await Review.create({
      title: String(title).trim(),
      slug: normalizedSlug,
      excerpt: excerpt || '',
      content: content || '',
      product: prodId,
      productSlug: prodSlug,
      productName: prodName,
      image: image || '',
      rating: rating !== undefined && rating !== null && rating !== '' ? Number(rating) : 0,
      verdict: verdict || '',
      pros: Array.isArray(pros) ? pros : [],
      cons: Array.isArray(cons) ? cons : [],
      specifications: specifications || {},
      price: price ? Number(price) : 0,
      originalPrice: originalPrice ? Number(originalPrice) : 0,
      discountPercent: discountPercent ? Number(discountPercent) : 0,
      marketplaces: Array.isArray(marketplaces) ? marketplaces : [],
      author: author || 'Review Desk',
      isPublished: isPublished !== undefined ? Boolean(isPublished) : true,
      seoTitle: seoTitle || '',
      seoDescription: seoDescription || '',
    });

    revalidateContent('review', review.slug);
    return successResponse(review, 201);
  } catch (err) {
    console.error('Error creating review:', err instanceof Error ? err.message : err);
    return errorResponse('Failed to create review', 500);
  }
}
