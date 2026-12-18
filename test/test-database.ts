/**
 * The database the API tests use. The tests empty it, so refuse any name that
 * doesn't end in `_test`: a wrong setting must never wipe real data.
 */
export function testDatabaseUrl(): string {
  const url =
    process.env.TEST_DATABASE_URL ||
    'postgresql://secondlook:secondlook@localhost:5432/secondlook_test';
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error(
      'TEST_DATABASE_URL must name a database that ends in "_test", because the tests empty it.',
    );
  }
  return url;
}
