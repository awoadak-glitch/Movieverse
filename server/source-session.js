// Media traffic must never inherit authentication headers from the catalogue.
export function mediaHeadersForURL(_url,headers={}){
  const result={};
  if(headers.Accept==='*/*')result.Accept='*/*';
  if(/^bytes=\d*-\d*$/.test(headers.Range||''))result.Range=headers.Range;
  return result;
}
