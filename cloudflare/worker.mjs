import fleet from '../lib/fleet.js';
import {FleetStore} from './storage.mjs';
import {createRemoteJWKSet, jwtVerify} from 'jose';

let keys, keyOrigin;
async function identity(request, env) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || !env.ACCESS_AUD || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_ISSUER)) return null;
  if (keyOrigin !== env.ACCESS_ISSUER) {
    keyOrigin = env.ACCESS_ISSUER;
    keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', keyOrigin));
  }
  try {
    const {payload} = await jwtVerify(token, keys, {issuer:keyOrigin, audience:env.ACCESS_AUD, algorithms:['RS256'], requiredClaims:['exp','email','sub']});
    return typeof payload.email === 'string' && payload.email.trim().toLowerCase();
  } catch { return null; }
}
const rolePages = new Set(['/', '/login', '/hr', '/vendor', '/technical', '/safety', '/index.html']);
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const email = await identity(request, env);
    if (!email) return Response.json({error:'A verified FleetDesk sign-in is required.'}, {status:401, headers:{'Cache-Control':'no-store'}});
    if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) return new Response('Invalid origin', {status:403});
    if (rolePages.has(url.pathname) && request.method === 'GET')
      return env.ASSETS.fetch(new Request(new URL('/index.html', url)));
    if (url.pathname === '/api/auth/sign-out' && request.method === 'POST')
      return Response.json({logout:'/cdn-cgi/access/logout'}, {headers:{'Cache-Control':'no-store'}});
    if (!url.pathname.startsWith('/api/')) return new Response('Not found', {status:404});
    const headers = new Headers(request.headers);
    headers.set('oai-authenticated-user-email', email);
    headers.delete('Cookie');
    headers.delete('Authorization');
    headers.delete('Cf-Access-Jwt-Assertion');
    url.pathname = url.pathname.slice(4);
    return env.WORKSPACE.get(env.WORKSPACE.idFromName('fleetdesk-production')).fetch(new Request(url, {method:request.method, headers, body:request.body}));
  }
};
export class FleetWorkspace {
  constructor(ctx, env) {
    this.env = env;
    this.bucket = new FleetStore(ctx.storage);
    this.bucket.seed(env.INITIAL_WORKSPACE);
  }
  async fetch(request) {
    const result = await fleet.fetch(request, {...this.env, BUCKET:this.bucket});
    const response = new Response(result.body, result);
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
}
