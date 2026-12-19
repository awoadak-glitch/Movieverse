export const DEFAULT_BASE=process.env.PALMA_API_BASE||'https://unconfigured.invalid/';
export const DEFAULT_POSTER_BASE=process.env.PALMA_IMAGE_BASE||DEFAULT_BASE;
export function httpsOrigin(value){
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||/(^|\.)(local|localhost|internal)$/.test(u.hostname))throw new TypeError('Invalid API origin');
  return u.origin+'/';
}
