import { PalmaClient, APP_PROFILE } from '../server/palma/client.mjs';
import { encodeIdentityEnv } from '../server/palma/cookie-store.mjs';

const client = new PalmaClient({
  base: process.env.PALMA_API_BASE,
  profile: {
    ...APP_PROFILE,
    certificate_sha256: process.env.PALMA_CERT_SHA256 || APP_PROFILE.certificate_sha256,
    version_code: process.env.PALMA_APP_VERSION || APP_PROFILE.version_code,
  },
});

try {
  console.log('1) Discovering server & syncing clock...');
  await client.init();
  await client.syncClock();
  console.log('   Server:', client.base.href);

  console.log('2) Registering device...');
  await client.enroll();
  console.log('   Device registered! device_id =', client.identity.device_id);

  console.log('3) Verifying home catalog...');
  const home = await client.get('api/v2/home.php');
  const sections = home?.body?.data?.sections?.length ?? home?.body?.sections?.length ?? 0;
  console.log('   OK! Sections received:', sections);

  const encoded = encodeIdentityEnv(client.identity);
  console.log('\n=== COPY THIS VALUE INTO VERCEL ===');
  console.log('Variable Name:  PALMA_IDENTITY_JSON');
  console.log('Variable Value:\n');
  console.log(encoded);
  console.log('\n===================================');
} catch (error) {
  console.error('\nRegistration failed:', error.code || error.name, error.status || '', error.message);
  process.exit(1);
}
