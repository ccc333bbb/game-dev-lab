const types = new Map([['.mp4','video/mp4'],['.webm','video/webm'],['.mp3','audio/mpeg'],['.m4a','audio/mp4'],['.ogg','audio/ogg'],['.wav','audio/wav']]);
const defaults = {
  'Cache-Control':'private, no-store, max-age=0',
  'X-Robots-Tag':'noindex, nofollow, noarchive, nosnippet',
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff'
};

export function ranged(data, value, type, head=false) {
  const n = data.byteLength;
  const headers = {...defaults,'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':String(n)};
  if (head) return new Response(null,{headers});
  const r = /^bytes=(\d*)-(\d*)$/.exec(value ?? '');
  if (!r || (!r[1] && !r[2])) return new Response(data,{headers});
  const lo = r[1] ? Number(r[1]) : Math.max(n-Number(r[2]),0);
  const hi = r[1] && r[2] ? Math.min(Number(r[2]),n-1) : n-1;
  if (lo > hi || lo >= n) {
    headers['Content-Range'] = 'bytes */'+n;
    headers['Content-Length'] = '0';
    return new Response(null,{status:416,headers});
  }
  headers['Content-Range'] = 'bytes '+lo+'-'+hi+'/'+n;
  headers['Content-Length'] = String(hi-lo+1);
  return new Response(data.slice(lo,hi+1),{status:206,headers});
}

export default {
  async fetch(req,env) {
    if (!['GET','HEAD'].includes(req.method)) return new Response(null,{status:405, headers:defaults});
    const {origin,pathname} = new URL(req.url);
    const ext = pathname.slice(pathname.lastIndexOf('.')).toLowerCase();
    const type = types.get(ext);
    const resource = pathname.endsWith('/') ? pathname+'index.html' : pathname;
    const asset = await env.ASSETS.fetch(type ? new Request(origin+resource) : new Request(origin+resource,req));
    if (type && asset.status===200) {
      return ranged(await asset.arrayBuffer(),req.headers.get('Range'),type,req.method==='HEAD');
    }
    const response = new Response(asset.body,asset);
    for (const [k,v] of Object.entries(defaults)) response.headers.set(k,v);
    return response;
  }
};
