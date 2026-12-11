import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';

async function main() {
  const originalAuthSecret = process.env.AUTH_SECRET;
  const capturedErrors: string[] = [];
  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    capturedErrors.push(args.map((a) => String(a)).join(' '));
  };

  try {
    // 1. Module import must succeed even when AUTH_SECRET is unset (safe for next build)
    delete process.env.AUTH_SECRET;
    const authMod = await import('../src/lib/auth');
    const middlewareMod = await import('../src/middleware');
    const loginMod = await import('../src/app/api/auth/login/route');

    const { signAdminToken, verifyAdminToken, isAuthConfigured } = authMod;
    const { middleware } = middlewareMod;
    const { POST: loginPost } = loginMod;

    // Craft a token signed with the retired legacy fallback key to ensure it is rejected
    const retiredSecret = ['onlinesalelive', 'super', 'secure', 'jwt', 'secret', 'key', '32chars', 'min'].join('_');
    const forgedLegacyToken = await new SignJWT({
      id: 'admin-1',
      email: 'attacker@example.com',
      name: 'Attacker',
      role: 'admin',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(retiredSecret));

    // 2. Missing AUTH_SECRET must fail closed everywhere
    assert.equal(isAuthConfigured(), false, 'Missing AUTH_SECRET must report unconfigured');
    await assert.rejects(
      () => signAdminToken({ id: '1', email: 'a@b.com', name: 'A', role: 'admin' }),
      /AUTH_SECRET is missing/,
      'signAdminToken must fail when AUTH_SECRET is missing'
    );
    assert.equal(await verifyAdminToken(forgedLegacyToken), null, 'verifyAdminToken must reject tokens when AUTH_SECRET is missing');

    // Whitespace-only secret must also fail closed
    process.env.AUTH_SECRET = '   ';
    assert.equal(isAuthConfigured(), false);
    assert.equal(await verifyAdminToken(forgedLegacyToken), null);

    // Middleware denies /admin/* and redirects to /admin/login when AUTH_SECRET is missing
    delete process.env.AUTH_SECRET;
    const mwUnsetRes = await middleware(
      new NextRequest('https://www.onlinesalelive.in/admin/products', {
        headers: { cookie: `onlinesalelive_admin_token=${forgedLegacyToken}` },
      })
    );
    assert.equal(mwUnsetRes.status, 307, 'Middleware must redirect /admin/* when AUTH_SECRET is unset');
    assert.ok(mwUnsetRes.headers.get('location')?.includes('/admin/login?from=%2Fadmin%2Fproducts'));

    // Middleware still permits rendering /admin/login without redirect loop
    const mwLoginRes = await middleware(new NextRequest('https://www.onlinesalelive.in/admin/login'));
    assert.equal(mwLoginRes.status, 200);

    // Login POST must fail closed (503) without DB/secret leak when AUTH_SECRET is missing
    const loginUnsetRes = await loginPost(
      new NextRequest('https://www.onlinesalelive.in/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'admin@onlinesalelive.in', password: 'test' }),
        headers: { 'Content-Type': 'application/json' },
      })
    );
    assert.equal(loginUnsetRes.status, 503);
    assert.equal(loginUnsetRes.cookies.get('onlinesalelive_admin_token'), undefined);

    // 3. Configured AUTH_SECRET: valid tokens succeed; invalid/wrong-key/non-admin tokens fail
    const testSecret = 'phase3_1_ephemeral_test_secret_not_real_32chars_minimum';
    process.env.AUTH_SECRET = testSecret;
    assert.equal(isAuthConfigured(), true);

    const validToken = await signAdminToken({
      id: 'admin-42',
      email: 'admin@onlinesalelive.in',
      name: 'Verified Admin',
      role: 'admin',
    });
    const verified = await verifyAdminToken(validToken);
    assert.deepEqual(verified, {
      id: 'admin-42',
      email: 'admin@onlinesalelive.in',
      name: 'Verified Admin',
      role: 'admin',
    });

    // Reject forged legacy fallback token, wrong-secret token, malformed token, and wrong-role token
    assert.equal(await verifyAdminToken(forgedLegacyToken), null, 'Must reject retired fallback key even when AUTH_SECRET is set');
    assert.equal(await verifyAdminToken('not.a.valid.jwt'), null, 'Must reject malformed token');

    const nonAdminToken = await new SignJWT({
      id: 'user-1',
      email: 'user@example.com',
      name: 'User',
      role: 'viewer',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(testSecret));
    assert.equal(await verifyAdminToken(nonAdminToken), null, 'Must reject non-admin role');

    // Middleware accepts valid admin cookie on /admin/products and redirects away from /admin/login
    const mwValidRes = await middleware(
      new NextRequest('https://www.onlinesalelive.in/admin/products', {
        headers: { cookie: `onlinesalelive_admin_token=${validToken}` },
      })
    );
    assert.equal(mwValidRes.status, 200);
    assert.equal(mwValidRes.headers.get('location'), null);

    const mwAuthLoginRes = await middleware(
      new NextRequest('https://www.onlinesalelive.in/admin/login', {
        headers: { cookie: `onlinesalelive_admin_token=${validToken}` },
      })
    );
    assert.equal(mwAuthLoginRes.status, 307);
    assert.ok(mwAuthLoginRes.headers.get('location')?.endsWith('/admin'));

    // Middleware denies forged/missing/invalid tokens on /admin/products
    const mwForgedRes = await middleware(
      new NextRequest('https://www.onlinesalelive.in/admin/products', {
        headers: { cookie: `onlinesalelive_admin_token=${forgedLegacyToken}` },
      })
    );
    assert.equal(mwForgedRes.status, 307);
    assert.ok(mwForgedRes.headers.get('location')?.includes('/admin/login'));

    // Ensure no secret value was printed into error logs
    for (const line of capturedErrors) {
      assert.ok(!line.includes(testSecret), 'Error logs must never expose AUTH_SECRET');
      assert.ok(!line.includes(retiredSecret), 'Error logs must never expose retired secret');
    }

    console.log('Authentication security tests passed (missing AUTH_SECRET fail-closed, configured signing/verification, forged & invalid tokens rejected).');
  } finally {
    console.error = originalConsoleError;
    if (originalAuthSecret === undefined) {
      delete process.env.AUTH_SECRET;
    } else {
      process.env.AUTH_SECRET = originalAuthSecret;
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
