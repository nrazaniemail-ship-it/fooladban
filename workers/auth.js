// Users, sessions and audit log for the Fooladban API (Refine-style: authProvider + dataProvider contract).
// Passwords: PBKDF2-SHA256. Sessions: stateless HMAC-signed tokens that are re-validated against the DB on every
// request (so disabling a user or changing a password revokes tokens immediately via token_version).
import { ROLES, PERMISSIONS, can, isRole } from './access.js';

const enc = new TextEncoder();
const ITER = 100000;               // Cloudflare Workers caps PBKDF2 at 100 000 iterations
const SESSION_MS = 12 * 3600e3;
const MAX_FAILS = 5, LOCK_MS = 15 * 60e3;
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;
export const SCHEMA = [
 `CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE,display_name TEXT NOT NULL DEFAULT '',email TEXT NOT NULL DEFAULT '',role TEXT NOT NULL DEFAULT 'viewer',active INTEGER NOT NULL DEFAULT 1,password_hash TEXT NOT NULL,token_version INTEGER NOT NULL DEFAULT 0,failed_count INTEGER NOT NULL DEFAULT 0,locked_until INTEGER NOT NULL DEFAULT 0,must_change INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,last_login_at INTEGER)`,
 `CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)`,
 `CREATE TABLE IF NOT EXISTS user_invitations(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL,created_by TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',consumed_at INTEGER)`,
 `CREATE INDEX IF NOT EXISTS idx_invites_user ON user_invitations(user_id,created_at)`,
 `CREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,at INTEGER NOT NULL,actor TEXT NOT NULL,actor_role TEXT NOT NULL DEFAULT '',action TEXT NOT NULL,resource TEXT NOT NULL DEFAULT '',target TEXT NOT NULL DEFAULT '',detail TEXT NOT NULL DEFAULT '',ip TEXT NOT NULL DEFAULT '')`,
 `CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at)`
];
let ready = null;
export function ensureSchema(env) {
 if (!ready) ready = (async () => { for (const sql of SCHEMA) await env.DB.prepare(sql).run(); const initialPassword=String(env.INITIAL_MANAGER_PASSWORD||''); if(initialPassword&&!await env.DB.prepare('SELECT id FROM users WHERE username=?').bind('nabi').first()) await env.DB.prepare('INSERT OR IGNORE INTO users(id,username,display_name,email,role,active,password_hash,must_change,created_at,updated_at) VALUES(?,?,?,?,?,1,?,1,?,?)').bind(crypto.randomUUID(),'nabi','نبی اله رازانی','','admin',await hashPassword(initialPassword),Date.now(),Date.now()).run(); })().catch(e => { ready = null; throw e; });
 return ready;
}
export function resetSchemaCache() { ready = null; }

const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64u = bytes => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
async function pbkdf2(password, salt, iter) {
 const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
 return new Uint8Array(await crypto.subtle.deriveBits({ name:'PBKDF2', hash:'SHA-256', salt, iterations:iter }, key, 256));
}
export async function hashPassword(password) {
 const salt = crypto.getRandomValues(new Uint8Array(16));
 return ['pbkdf2',ITER,b64(salt),b64(await pbkdf2(password, salt, ITER))].join(String.fromCharCode(36));
}
function inviteToken(){return b64u(crypto.getRandomValues(new Uint8Array(32)));}
async function inviteTokenHash(token){return b64u(await crypto.subtle.digest('SHA-256',enc.encode(String(token))));}
async function sendInvitationEmail(env,user,token){
 if(!env.RESEND_API_KEY||!env.MAIL_FROM)throw Error('email_not_configured');
 const base=String(env.APP_BASE_URL||'https://nrazaniemail-ship-it.github.io/fooladban/').replace(/\/+$/,'')+'/';
 const url=base+'?activate='+encodeURIComponent(token);
 const name=String(user.display_name||user.username).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const html='<div dir="rtl" style="font-family:Tahoma,Arial;line-height:2"><h2>دعوت به فولادبان</h2><p>'+name+' عزیز،</p><p>حساب کاربری شما در سامانه فولادبان ایجاد شده است. برای فعال‌سازی حساب و تعیین رمز شخصی، پیوند زیر را باز کنید:</p><p><a href="'+url+'">فعال‌سازی حساب و تعیین رمز</a></p><p>این پیوند فقط یک‌بار و تا ۲۴ ساعت معتبر است. اگر انتظار این دعوت را نداشتید، این پیام را نادیده بگیرید.</p></div>';
 const plain=(user.display_name||user.username)+' عزیز،\nبرای فعال‌سازی حساب فولادبان و تعیین رمز شخصی، این پیوند را باز کنید:\n'+url+'\nاین پیوند یک‌بارمصرف و تا ۲۴ ساعت معتبر است.';
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+env.RESEND_API_KEY,'content-type':'application/json'},body:JSON.stringify({from:env.MAIL_FROM,to:[user.email],subject:'دعوت به سامانه فولادبان',html,text:plain})});
 if(!response.ok)throw Error('email_delivery_failed');
}
function equalBytes(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
export async function verifyPassword(password, stored) {
 const [kind, iter, salt, hash] = String(stored || '').split('$');
 if (kind !== 'pbkdf2' || !(Number(iter) > 0)) return false;
 return equalBytes(await pbkdf2(password, unb64(salt), Number(iter)), unb64(hash));
}
const DUMMY = `pbkdf2$${ITER}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;

export function passwordIssue(pw) {
 pw = String(pw || '');
 if (pw.length < 10) return 'password_too_short';
 if (pw.length > 128) return 'password_too_long';
 if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'password_needs_letter_and_digit';
 return null;
}

function secretOf(env) { return env.SESSION_SECRET || (env.API_TOKEN ? 'derived:' + env.API_TOKEN : ''); }
async function hmac(env, data) {
 const key = await crypto.subtle.importKey('raw', enc.encode(secretOf(env)), { name:'HMAC', hash:'SHA-256' }, false, ['sign']);
 return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
export async function signSession(env, user, now = Date.now()) {
 const body = b64u(enc.encode(JSON.stringify({ sub:user.id, v:user.token_version, exp:now + SESSION_MS })));
 return { token: body + '.' + await hmac(env, body), expires_at: now + SESSION_MS };
}
async function readSession(env, token, now) {
 if (!secretOf(env)) return null;
 const [body, sig] = String(token || '').split('.');
 if (!body || !sig) return null;
 const want = await hmac(env, body);
 if (!equalBytes(enc.encode(want), enc.encode(sig))) return null;
 let p; try { p = JSON.parse(new TextDecoder().decode(unb64u(body))); } catch { return null; }
 if (!(p.exp > now)) return null;
 const u = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(p.sub).first();
 if (!u || !u.active || u.token_version !== p.v) return null;
 return u;
}
export const publicUser = u => u && ({ id:u.id, username:u.username, display_name:u.display_name, email:u.email, role:u.role, active:!!u.active, must_change:!!u.must_change, created_at:u.created_at, updated_at:u.updated_at, last_login_at:u.last_login_at });

/** Resolves who is calling: the legacy API token (service principal) or a signed-in user. */
export async function getPrincipal(request, env, legacyAuthorized, now = Date.now()) {
 if (legacyAuthorized) return { kind:'service', id:'api-token', name:'API token', role:'admin' };
 const h = request.headers.get('authorization') || '';
 if (!h.startsWith('Bearer ')) return null;
 const u = await readSession(env, h.slice(7), now).catch(() => null);
 return u ? { kind:'user', id:u.id, name:u.username, role:u.role, user:u } : null;
}
export const allowed = (p, resource, action) => !!p && can(p.role, resource, action);

export async function audit(env, p, action, resource = '', target = '', detail = {}, request) {
 try {
  await env.DB.prepare('INSERT INTO audit_log(id,at,actor,actor_role,action,resource,target,detail,ip) VALUES(?,?,?,?,?,?,?,?,?)')
   .bind(crypto.randomUUID(), Date.now(), p?.name || 'anonymous', p?.role || '', action, resource, String(target).slice(0, 120), JSON.stringify(detail).slice(0, 800), request?.headers.get('cf-connecting-ip') || '').run();
 } catch {}
}
const err = (cors, json, code, status) => json({ error: code }, status, cors);

function pageParams(u) {
 const page = Math.max(1, parseInt(u.searchParams.get('page') || '1', 10) || 1);
 const pageSize = Math.min(100, Math.max(1, parseInt(u.searchParams.get('pageSize') || '20', 10) || 20));
 return { page, pageSize, offset:(page - 1) * pageSize };
}
const like = s => '%' + String(s).replace(/[\\%_]/g, m => '\\' + m).slice(0, 60) + '%';

/** Returns a Response for /auth/*, /users*, /audit, or null when the path is not ours. */
export async function handleAuthRoutes({ request, u, env, cors, json, legacyAuthorized }) {
 const path = u.pathname, method = request.method;
 if (!(path.startsWith('/auth/') || path === '/users' || path.startsWith('/users/') || path === '/audit' || path === '/roles')) return null;
 await ensureSchema(env);
 const now = Date.now();
 const body = async () => { try { const b = await request.json(); return b && typeof b === 'object' ? b : {}; } catch { return null; } };

 if (path === '/auth/activate' && method === 'POST') {
  const b=await body();if(!b)return err(cors,json,'invalid_json',400);
  const token=String(b.token||''),issue=passwordIssue(b.password);if(token.length<30)return err(cors,json,'invalid_invitation',400);if(issue)return err(cors,json,issue,400);
  const digest=await inviteTokenHash(token),invite=await env.DB.prepare("SELECT * FROM user_invitations WHERE token_hash=? AND status='pending' AND consumed_at IS NULL AND expires_at>?").bind(digest,now).first();
  if(!invite)return err(cors,json,'invitation_expired_or_invalid',410);
  const user=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(invite.user_id).first();if(!user)return err(cors,json,'not_found',404);
  await env.DB.prepare('UPDATE users SET password_hash=?,active=1,must_change=0,token_version=token_version+1,failed_count=0,locked_until=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password),now,user.id).run();
  await env.DB.prepare("UPDATE user_invitations SET status='consumed',consumed_at=? WHERE id=?").bind(now,invite.id).run();
  const fresh=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(user.id).first(),session=await signSession(env,fresh,now);
  await audit(env,{name:fresh.username,role:fresh.role},'account_activated','users',fresh.username,{},request);
  return json({...session,user:publicUser(fresh),permissions:PERMISSIONS[fresh.role]},200,cors);
 }
 if (path === '/roles' && method === 'GET') return json({ roles:Object.entries(ROLES).map(([id, r]) => ({ id, ...r, permissions:PERMISSIONS[id] })) }, 200, cors);

 if (path === '/auth/login' && method === 'POST') {
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  if (!secretOf(env)) return err(cors, json, 'auth_not_configured', 503);
  const username = String(b.username || '').trim().toLowerCase(), password = String(b.password || '');
  const user = username ? await env.DB.prepare('SELECT * FROM users WHERE lower(username)=lower(?) OR display_name=? LIMIT 1').bind(username,username).first() : null;
  if (user && user.locked_until > now) { await verifyPassword(password, DUMMY); await audit(env, { name:username }, 'login_locked', 'auth', username, {}, request); return err(cors, json, 'account_locked', 429); }
  const ok = await verifyPassword(password, user ? user.password_hash : DUMMY);
  if (!user || !ok || !user.active) {
   if (user) {
    const fails = user.failed_count + 1, lock = fails >= MAX_FAILS ? now + LOCK_MS : 0;
    await env.DB.prepare('UPDATE users SET failed_count=?,locked_until=? WHERE id=?').bind(lock ? 0 : fails, lock, user.id).run();
   }
   await audit(env, { name:username || 'anonymous' }, 'login_failed', 'auth', username, {}, request);
   return err(cors, json, 'invalid_credentials', 401);
  }
  await env.DB.prepare('UPDATE users SET failed_count=0,locked_until=0,last_login_at=? WHERE id=?').bind(now, user.id).run();
  const session = await signSession(env, user, now);
  await audit(env, { name:user.username, role:user.role }, 'login', 'auth', user.username, {}, request);
  return json({ ...session, user:publicUser({ ...user, last_login_at:now }), permissions:PERMISSIONS[user.role] }, 200, cors);
 }

 if (path === '/auth/bootstrap' && method === 'POST') {          // first admin, authorised by the legacy API token
  if (!legacyAuthorized) return err(cors, json, 'unauthorized', 401);
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  if (Number(row?.n) > 0) return err(cors, json, 'already_bootstrapped', 409);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  const username = String(b.username || '').trim().toLowerCase();
  if (!USERNAME_RE.test(username)) return err(cors, json, 'invalid_username', 400);
  const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO users(id,username,display_name,email,role,active,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,1,?,?,?)')
   .bind(id, username, String(b.display_name || username).slice(0, 80), String(b.email || '').slice(0, 120), 'admin', await hashPassword(b.password), now, now).run();
  await audit(env, { name:'API token', role:'admin' }, 'bootstrap', 'users', username, {}, request);
  return json({ ok:true, id, username }, 201, cors);
 }

 const principal = await getPrincipal(request, env, legacyAuthorized, now);
 if (!principal) return err(cors, json, 'unauthorized', 401);

 if (path === '/auth/me' && method === 'GET')
  return json({ user: principal.user ? publicUser(principal.user) : { id:principal.id, username:principal.name, role:'admin', service:true }, permissions:PERMISSIONS[principal.role] }, 200, cors);

 if (path === '/auth/password' && method === 'POST') {            // change own password
  if (!principal.user) return err(cors, json, 'users_only', 403);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  if (!(await verifyPassword(String(b.current || ''), principal.user.password_hash))) return err(cors, json, 'invalid_credentials', 401);
  const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  await env.DB.prepare('UPDATE users SET password_hash=?,token_version=token_version+1,must_change=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password), now, principal.id).run();
  await audit(env, principal, 'password_change', 'users', principal.name, {}, request);
  const fresh = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(principal.id).first();
  return json({ ok:true, ...(await signSession(env, fresh, now)) }, 200, cors);
 }
 if (path === '/auth/logout' && method === 'POST') {              // revokes every session of this user
  if (principal.user) await env.DB.prepare('UPDATE users SET token_version=token_version+1 WHERE id=?').bind(principal.id).run();
  await audit(env, principal, 'logout', 'auth', principal.name, {}, request);
  return json({ ok:true }, 200, cors);
 }

 if (path === '/audit' && method === 'GET') {
  if (!allowed(principal, 'audit', 'list')) return err(cors, json, 'forbidden', 403);
  const { page, pageSize, offset } = pageParams(u), where = [], args = [];
  const a = u.searchParams.get('actor'), act = u.searchParams.get('action'), q = u.searchParams.get('q');
  if (a) { where.push('actor=?'); args.push(a.slice(0, 40)); }
  if (act) { where.push('action=?'); args.push(act.slice(0, 40)); }
  if (q) { where.push("(target LIKE ? ESCAPE '\\' OR detail LIKE ? ESCAPE '\\')"); args.push(like(q), like(q)); }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log' + w).bind(...args).first())?.n || 0;
  const rows = await env.DB.prepare('SELECT id,at,actor,actor_role,action,resource,target,detail FROM audit_log' + w + ' ORDER BY at DESC LIMIT ? OFFSET ?').bind(...args, pageSize, offset).all();
  return json({ data:rows.results || [], total:Number(total), page, pageSize }, 200, cors);
 }

 if (path === '/users' && method === 'GET') {                     // Refine dataProvider.getList
  if (!allowed(principal, 'users', 'list')) return err(cors, json, 'forbidden', 403);
  const { page, pageSize, offset } = pageParams(u), where = [], args = [];
  const q = u.searchParams.get('q'), role = u.searchParams.get('role'), active = u.searchParams.get('active');
  if (q) { where.push("(username LIKE ? ESCAPE '\\' OR display_name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')"); args.push(like(q), like(q), like(q)); }
  if (role && isRole(role)) { where.push('role=?'); args.push(role); }
  if (active === '0' || active === '1') { where.push('active=?'); args.push(Number(active)); }
  const sorts = { username:'username', display_name:'display_name', role:'role', created_at:'created_at', last_login_at:'last_login_at' };
  const sort = sorts[u.searchParams.get('sort')] || 'created_at', order = u.searchParams.get('order') === 'asc' ? 'ASC' : 'DESC';
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM users' + w).bind(...args).first())?.n || 0;
  const rows = await env.DB.prepare('SELECT * FROM users' + w + ` ORDER BY ${sort} ${order} LIMIT ? OFFSET ?`).bind(...args, pageSize, offset).all();
  return json({ data:(rows.results || []).map(publicUser), total:Number(total), page, pageSize }, 200, cors);
 }
 if (path === '/users' && method === 'POST') {
  if (!allowed(principal, 'users', 'create')) return err(cors, json, 'forbidden', 403);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  const username = String(b.username || '').trim().toLowerCase(), email=String(b.email||'').trim().toLowerCase(), invite=b.invite===true;
  if (!USERNAME_RE.test(username)) return err(cors, json, 'invalid_username', 400);
  if (b.role !== 'expert') return err(cors, json, 'invalid_role', 400);
  if(invite&&!/^\\S+@\\S+\\.\\S+$/.test(email))return err(cors,json,'valid_email_required',400);
  const issue = invite?null:passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  if (await env.DB.prepare('SELECT id FROM users WHERE username=?').bind(username).first()) return err(cors, json, 'username_taken', 409);
  const id = crypto.randomUUID(),placeholder=invite?inviteToken():b.password;
  await env.DB.prepare('INSERT INTO users(id,username,display_name,email,role,active,password_hash,must_change,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
   .bind(id, username, String(b.display_name || username).slice(0, 80), email, b.role, invite?0:(b.active === false ? 0 : 1), await hashPassword(placeholder), invite?0:(b.must_change ? 1 : 0), now, now).run();
  await audit(env, principal, 'user_create', 'users', username, { role:b.role }, request);
  return json({ ok:true, id }, 201, cors);
 }

   const inviteMatch=/^\/users\/([^/]+)\/invite$/.exec(path);
  if(inviteMatch&&method==='POST'){
   if(!allowed(principal,'users','create'))return err(cors,json,'forbidden',403);
   const id=decodeURIComponent(inviteMatch[1]),user=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();if(!user)return err(cors,json,'not_found',404);
   if(!user.email||!/^\S+@\S+\.\S+$/.test(user.email))return err(cors,json,'valid_email_required',400);
   const token=inviteToken(),digest=await inviteTokenHash(token),inviteId=crypto.randomUUID(),expires=now+24*3600e3;
   await env.DB.prepare("DELETE FROM user_invitations WHERE user_id=? AND status='pending'").bind(id).run();
   await env.DB.prepare("INSERT INTO user_invitations(id,user_id,token_hash,expires_at,created_at,created_by,status) VALUES(?,?,?,?,?,?,'pending')").bind(inviteId,id,digest,expires,now,principal.id).run();
   try{await sendInvitationEmail(env,user,token);await audit(env,principal,'user_invite','users',user.username,{email:user.email},request);return json({ok:true,email:user.email,expires_at:expires},200,cors)}
   catch(error){await env.DB.prepare("UPDATE user_invitations SET status='failed' WHERE id=?").bind(inviteId).run();await audit(env,principal,'user_invite_failed','users',user.username,{reason:error.message==='email_not_configured'?'email_not_configured':'delivery_failed'},request);return err(cors,json,error.message==='email_not_configured'?'email_not_configured':'email_delivery_failed',503)}
  }

const m = /^\/users\/([^/]+)(\/password)?$/.exec(path);
 if (m) {
  const id = decodeURIComponent(m[1]);
  const user = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
  const adminsLeft = async excluding => Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin' AND active=1 AND id<>?").bind(excluding).first())?.n || 0);
  if (method === 'GET' && !m[2]) {
   if (!allowed(principal, 'users', 'view') && principal.id !== id) return err(cors, json, 'forbidden', 403);
   return user ? json({ data:publicUser(user) }, 200, cors) : err(cors, json, 'not_found', 404);
  }
  if (!user) return err(cors, json, 'not_found', 404);
  if (m[2] && method === 'POST') {                                // admin password reset
   if (!allowed(principal, 'users', 'reset_password')) return err(cors, json, 'forbidden', 403);
   const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
   const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
   await env.DB.prepare('UPDATE users SET password_hash=?,token_version=token_version+1,must_change=1,failed_count=0,locked_until=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password), now, id).run();
   await audit(env, principal, 'password_reset', 'users', user.username, {}, request);
   return json({ ok:true }, 200, cors);
  }
  if (method === 'PATCH') {
   if (!allowed(principal, 'users', 'edit')) return err(cors, json, 'forbidden', 403);
   const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
   const sets = [], args = [], changed = {};
   if (b.display_name !== undefined) { sets.push('display_name=?'); args.push(String(b.display_name).slice(0, 80)); changed.display_name = true; }
   if (b.email !== undefined) { sets.push('email=?'); args.push(String(b.email).slice(0, 120)); changed.email = true; }
   if (b.role !== undefined) {
    if (!isRole(b.role) || (b.role !== user.role && b.role !== 'expert')) return err(cors, json, 'invalid_role', 400);
    if (user.role === 'admin' && b.role !== 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
    if (b.role !== user.role) { sets.push('role=?', 'token_version=token_version+1'); args.push(b.role); changed.role = b.role; }
   }
   if (b.active !== undefined) {
    const on = b.active ? 1 : 0;
    if (!on && principal.id === id) return err(cors, json, 'cannot_disable_self', 409);
    if (!on && user.role === 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
    if (on !== user.active) { sets.push('active=?', 'token_version=token_version+1'); args.push(on); changed.active = !!on; }
   }
   if (!sets.length) return json({ ok:true, changed:{} }, 200, cors);
   await env.DB.prepare(`UPDATE users SET ${sets.join(',')},updated_at=? WHERE id=?`).bind(...args, now, id).run();
   await audit(env, principal, 'user_update', 'users', user.username, changed, request);
   return json({ ok:true, changed }, 200, cors);
  }
  if (method === 'DELETE') {
   if (!allowed(principal, 'users', 'delete')) return err(cors, json, 'forbidden', 403);
   if (principal.id === id) return err(cors, json, 'cannot_delete_self', 409);
   if (user.role === 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
   await env.DB.prepare('DELETE FROM users WHERE id=?').bind(id).run();
   await audit(env, principal, 'user_delete', 'users', user.username, {}, request);
   return json({ ok:true }, 200, cors);
  }
 }
 return err(cors, json, 'not_found', 404);
}
+ITER+'
}
function inviteToken(){return b64u(crypto.getRandomValues(new Uint8Array(32)));}
async function inviteTokenHash(token){return b64u(await crypto.subtle.digest('SHA-256',enc.encode(String(token))));}
async function sendInvitationEmail(env,user,token){
 if(!env.RESEND_API_KEY||!env.MAIL_FROM)throw Error('email_not_configured');
 const base=String(env.APP_BASE_URL||'https://nrazaniemail-ship-it.github.io/fooladban/').replace(/\/+$/,'')+'/';
 const url=base+'?activate='+encodeURIComponent(token);
 const name=String(user.display_name||user.username).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const html='<div dir="rtl" style="font-family:Tahoma,Arial;line-height:2"><h2>دعوت به فولادبان</h2><p>'+name+' عزیز،</p><p>حساب کاربری شما در سامانه فولادبان ایجاد شده است. برای فعال‌سازی حساب و تعیین رمز شخصی، پیوند زیر را باز کنید:</p><p><a href="'+url+'">فعال‌سازی حساب و تعیین رمز</a></p><p>این پیوند فقط یک‌بار و تا ۲۴ ساعت معتبر است. اگر انتظار این دعوت را نداشتید، این پیام را نادیده بگیرید.</p></div>';
 const plain=(user.display_name||user.username)+' عزیز،\nبرای فعال‌سازی حساب فولادبان و تعیین رمز شخصی، این پیوند را باز کنید:\n'+url+'\nاین پیوند یک‌بارمصرف و تا ۲۴ ساعت معتبر است.';
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+env.RESEND_API_KEY,'content-type':'application/json'},body:JSON.stringify({from:env.MAIL_FROM,to:[user.email],subject:'دعوت به سامانه فولادبان',html,text:plain})});
 if(!response.ok)throw Error('email_delivery_failed');
}
function equalBytes(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
export async function verifyPassword(password, stored) {
 const [kind, iter, salt, hash] = String(stored || '').split('$');
 if (kind !== 'pbkdf2' || !(Number(iter) > 0)) return false;
 return equalBytes(await pbkdf2(password, unb64(salt), Number(iter)), unb64(hash));
}
const DUMMY = `pbkdf2$${ITER}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;

export function passwordIssue(pw) {
 pw = String(pw || '');
 if (pw.length < 10) return 'password_too_short';
 if (pw.length > 128) return 'password_too_long';
 if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'password_needs_letter_and_digit';
 return null;
}

function secretOf(env) { return env.SESSION_SECRET || (env.API_TOKEN ? 'derived:' + env.API_TOKEN : ''); }
async function hmac(env, data) {
 const key = await crypto.subtle.importKey('raw', enc.encode(secretOf(env)), { name:'HMAC', hash:'SHA-256' }, false, ['sign']);
 return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
export async function signSession(env, user, now = Date.now()) {
 const body = b64u(enc.encode(JSON.stringify({ sub:user.id, v:user.token_version, exp:now + SESSION_MS })));
 return { token: body + '.' + await hmac(env, body), expires_at: now + SESSION_MS };
}
async function readSession(env, token, now) {
 if (!secretOf(env)) return null;
 const [body, sig] = String(token || '').split('.');
 if (!body || !sig) return null;
 const want = await hmac(env, body);
 if (!equalBytes(enc.encode(want), enc.encode(sig))) return null;
 let p; try { p = JSON.parse(new TextDecoder().decode(unb64u(body))); } catch { return null; }
 if (!(p.exp > now)) return null;
 const u = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(p.sub).first();
 if (!u || !u.active || u.token_version !== p.v) return null;
 return u;
}
export const publicUser = u => u && ({ id:u.id, username:u.username, display_name:u.display_name, email:u.email, role:u.role, active:!!u.active, must_change:!!u.must_change, created_at:u.created_at, updated_at:u.updated_at, last_login_at:u.last_login_at });

/** Resolves who is calling: the legacy API token (service principal) or a signed-in user. */
export async function getPrincipal(request, env, legacyAuthorized, now = Date.now()) {
 if (legacyAuthorized) return { kind:'service', id:'api-token', name:'API token', role:'admin' };
 const h = request.headers.get('authorization') || '';
 if (!h.startsWith('Bearer ')) return null;
 const u = await readSession(env, h.slice(7), now).catch(() => null);
 return u ? { kind:'user', id:u.id, name:u.username, role:u.role, user:u } : null;
}
export const allowed = (p, resource, action) => !!p && can(p.role, resource, action);

export async function audit(env, p, action, resource = '', target = '', detail = {}, request) {
 try {
  await env.DB.prepare('INSERT INTO audit_log(id,at,actor,actor_role,action,resource,target,detail,ip) VALUES(?,?,?,?,?,?,?,?,?)')
   .bind(crypto.randomUUID(), Date.now(), p?.name || 'anonymous', p?.role || '', action, resource, String(target).slice(0, 120), JSON.stringify(detail).slice(0, 800), request?.headers.get('cf-connecting-ip') || '').run();
 } catch {}
}
const err = (cors, json, code, status) => json({ error: code }, status, cors);

function pageParams(u) {
 const page = Math.max(1, parseInt(u.searchParams.get('page') || '1', 10) || 1);
 const pageSize = Math.min(100, Math.max(1, parseInt(u.searchParams.get('pageSize') || '20', 10) || 20));
 return { page, pageSize, offset:(page - 1) * pageSize };
}
const like = s => '%' + String(s).replace(/[\\%_]/g, m => '\\' + m).slice(0, 60) + '%';

/** Returns a Response for /auth/*, /users*, /audit, or null when the path is not ours. */
export async function handleAuthRoutes({ request, u, env, cors, json, legacyAuthorized }) {
 const path = u.pathname, method = request.method;
 if (!(path.startsWith('/auth/') || path === '/users' || path.startsWith('/users/') || path === '/audit' || path === '/roles')) return null;
 await ensureSchema(env);
 const now = Date.now();
 const body = async () => { try { const b = await request.json(); return b && typeof b === 'object' ? b : {}; } catch { return null; } };

 if (path === '/auth/activate' && method === 'POST') {
  const b=await body();if(!b)return err(cors,json,'invalid_json',400);
  const token=String(b.token||''),issue=passwordIssue(b.password);if(token.length<30)return err(cors,json,'invalid_invitation',400);if(issue)return err(cors,json,issue,400);
  const digest=await inviteTokenHash(token),invite=await env.DB.prepare("SELECT * FROM user_invitations WHERE token_hash=? AND status='pending' AND consumed_at IS NULL AND expires_at>?").bind(digest,now).first();
  if(!invite)return err(cors,json,'invitation_expired_or_invalid',410);
  const user=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(invite.user_id).first();if(!user)return err(cors,json,'not_found',404);
  await env.DB.prepare('UPDATE users SET password_hash=?,active=1,must_change=0,token_version=token_version+1,failed_count=0,locked_until=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password),now,user.id).run();
  await env.DB.prepare("UPDATE user_invitations SET status='consumed',consumed_at=? WHERE id=?").bind(now,invite.id).run();
  const fresh=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(user.id).first(),session=await signSession(env,fresh,now);
  await audit(env,{name:fresh.username,role:fresh.role},'account_activated','users',fresh.username,{},request);
  return json({...session,user:publicUser(fresh),permissions:PERMISSIONS[fresh.role]},200,cors);
 }
 if (path === '/roles' && method === 'GET') return json({ roles:Object.entries(ROLES).map(([id, r]) => ({ id, ...r, permissions:PERMISSIONS[id] })) }, 200, cors);

 if (path === '/auth/login' && method === 'POST') {
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  if (!secretOf(env)) return err(cors, json, 'auth_not_configured', 503);
  const username = String(b.username || '').trim().toLowerCase(), password = String(b.password || '');
  const user = username ? await env.DB.prepare('SELECT * FROM users WHERE lower(username)=lower(?) OR display_name=? LIMIT 1').bind(username,username).first() : null;
  if (user && user.locked_until > now) { await verifyPassword(password, DUMMY); await audit(env, { name:username }, 'login_locked', 'auth', username, {}, request); return err(cors, json, 'account_locked', 429); }
  const ok = await verifyPassword(password, user ? user.password_hash : DUMMY);
  if (!user || !ok || !user.active) {
   if (user) {
    const fails = user.failed_count + 1, lock = fails >= MAX_FAILS ? now + LOCK_MS : 0;
    await env.DB.prepare('UPDATE users SET failed_count=?,locked_until=? WHERE id=?').bind(lock ? 0 : fails, lock, user.id).run();
   }
   await audit(env, { name:username || 'anonymous' }, 'login_failed', 'auth', username, {}, request);
   return err(cors, json, 'invalid_credentials', 401);
  }
  await env.DB.prepare('UPDATE users SET failed_count=0,locked_until=0,last_login_at=? WHERE id=?').bind(now, user.id).run();
  const session = await signSession(env, user, now);
  await audit(env, { name:user.username, role:user.role }, 'login', 'auth', user.username, {}, request);
  return json({ ...session, user:publicUser({ ...user, last_login_at:now }), permissions:PERMISSIONS[user.role] }, 200, cors);
 }

 if (path === '/auth/bootstrap' && method === 'POST') {          // first admin, authorised by the legacy API token
  if (!legacyAuthorized) return err(cors, json, 'unauthorized', 401);
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  if (Number(row?.n) > 0) return err(cors, json, 'already_bootstrapped', 409);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  const username = String(b.username || '').trim().toLowerCase();
  if (!USERNAME_RE.test(username)) return err(cors, json, 'invalid_username', 400);
  const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO users(id,username,display_name,email,role,active,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,1,?,?,?)')
   .bind(id, username, String(b.display_name || username).slice(0, 80), String(b.email || '').slice(0, 120), 'admin', await hashPassword(b.password), now, now).run();
  await audit(env, { name:'API token', role:'admin' }, 'bootstrap', 'users', username, {}, request);
  return json({ ok:true, id, username }, 201, cors);
 }

 const principal = await getPrincipal(request, env, legacyAuthorized, now);
 if (!principal) return err(cors, json, 'unauthorized', 401);

 if (path === '/auth/me' && method === 'GET')
  return json({ user: principal.user ? publicUser(principal.user) : { id:principal.id, username:principal.name, role:'admin', service:true }, permissions:PERMISSIONS[principal.role] }, 200, cors);

 if (path === '/auth/password' && method === 'POST') {            // change own password
  if (!principal.user) return err(cors, json, 'users_only', 403);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  if (!(await verifyPassword(String(b.current || ''), principal.user.password_hash))) return err(cors, json, 'invalid_credentials', 401);
  const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  await env.DB.prepare('UPDATE users SET password_hash=?,token_version=token_version+1,must_change=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password), now, principal.id).run();
  await audit(env, principal, 'password_change', 'users', principal.name, {}, request);
  const fresh = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(principal.id).first();
  return json({ ok:true, ...(await signSession(env, fresh, now)) }, 200, cors);
 }
 if (path === '/auth/logout' && method === 'POST') {              // revokes every session of this user
  if (principal.user) await env.DB.prepare('UPDATE users SET token_version=token_version+1 WHERE id=?').bind(principal.id).run();
  await audit(env, principal, 'logout', 'auth', principal.name, {}, request);
  return json({ ok:true }, 200, cors);
 }

 if (path === '/audit' && method === 'GET') {
  if (!allowed(principal, 'audit', 'list')) return err(cors, json, 'forbidden', 403);
  const { page, pageSize, offset } = pageParams(u), where = [], args = [];
  const a = u.searchParams.get('actor'), act = u.searchParams.get('action'), q = u.searchParams.get('q');
  if (a) { where.push('actor=?'); args.push(a.slice(0, 40)); }
  if (act) { where.push('action=?'); args.push(act.slice(0, 40)); }
  if (q) { where.push("(target LIKE ? ESCAPE '\\' OR detail LIKE ? ESCAPE '\\')"); args.push(like(q), like(q)); }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log' + w).bind(...args).first())?.n || 0;
  const rows = await env.DB.prepare('SELECT id,at,actor,actor_role,action,resource,target,detail FROM audit_log' + w + ' ORDER BY at DESC LIMIT ? OFFSET ?').bind(...args, pageSize, offset).all();
  return json({ data:rows.results || [], total:Number(total), page, pageSize }, 200, cors);
 }

 if (path === '/users' && method === 'GET') {                     // Refine dataProvider.getList
  if (!allowed(principal, 'users', 'list')) return err(cors, json, 'forbidden', 403);
  const { page, pageSize, offset } = pageParams(u), where = [], args = [];
  const q = u.searchParams.get('q'), role = u.searchParams.get('role'), active = u.searchParams.get('active');
  if (q) { where.push("(username LIKE ? ESCAPE '\\' OR display_name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')"); args.push(like(q), like(q), like(q)); }
  if (role && isRole(role)) { where.push('role=?'); args.push(role); }
  if (active === '0' || active === '1') { where.push('active=?'); args.push(Number(active)); }
  const sorts = { username:'username', display_name:'display_name', role:'role', created_at:'created_at', last_login_at:'last_login_at' };
  const sort = sorts[u.searchParams.get('sort')] || 'created_at', order = u.searchParams.get('order') === 'asc' ? 'ASC' : 'DESC';
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM users' + w).bind(...args).first())?.n || 0;
  const rows = await env.DB.prepare('SELECT * FROM users' + w + ` ORDER BY ${sort} ${order} LIMIT ? OFFSET ?`).bind(...args, pageSize, offset).all();
  return json({ data:(rows.results || []).map(publicUser), total:Number(total), page, pageSize }, 200, cors);
 }
 if (path === '/users' && method === 'POST') {
  if (!allowed(principal, 'users', 'create')) return err(cors, json, 'forbidden', 403);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  const username = String(b.username || '').trim().toLowerCase(), email=String(b.email||'').trim().toLowerCase(), invite=b.invite===true;
  if (!USERNAME_RE.test(username)) return err(cors, json, 'invalid_username', 400);
  if (!isRole(b.role)) return err(cors, json, 'invalid_role', 400);
  if(invite&&!/^\\S+@\\S+\\.\\S+$/.test(email))return err(cors,json,'valid_email_required',400);
  const issue = invite?null:passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  if (await env.DB.prepare('SELECT id FROM users WHERE username=?').bind(username).first()) return err(cors, json, 'username_taken', 409);
  const id = crypto.randomUUID(),placeholder=invite?inviteToken():b.password;
  await env.DB.prepare('INSERT INTO users(id,username,display_name,email,role,active,password_hash,must_change,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
   .bind(id, username, String(b.display_name || username).slice(0, 80), email, b.role, invite?0:(b.active === false ? 0 : 1), await hashPassword(placeholder), invite?0:(b.must_change ? 1 : 0), now, now).run();
  await audit(env, principal, 'user_create', 'users', username, { role:b.role }, request);
  return json({ ok:true, id }, 201, cors);
 }

   const inviteMatch=/^\/users\/([^/]+)\/invite$/.exec(path);
  if(inviteMatch&&method==='POST'){
   if(!allowed(principal,'users','create'))return err(cors,json,'forbidden',403);
   const id=decodeURIComponent(inviteMatch[1]),user=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();if(!user)return err(cors,json,'not_found',404);
   if(!user.email||!/^\S+@\S+\.\S+$/.test(user.email))return err(cors,json,'valid_email_required',400);
   const token=inviteToken(),digest=await inviteTokenHash(token),inviteId=crypto.randomUUID(),expires=now+24*3600e3;
   await env.DB.prepare("DELETE FROM user_invitations WHERE user_id=? AND status='pending'").bind(id).run();
   await env.DB.prepare("INSERT INTO user_invitations(id,user_id,token_hash,expires_at,created_at,created_by,status) VALUES(?,?,?,?,?,?,'pending')").bind(inviteId,id,digest,expires,now,principal.id).run();
   try{await sendInvitationEmail(env,user,token);await audit(env,principal,'user_invite','users',user.username,{email:user.email},request);return json({ok:true,email:user.email,expires_at:expires},200,cors)}
   catch(error){await env.DB.prepare("UPDATE user_invitations SET status='failed' WHERE id=?").bind(inviteId).run();await audit(env,principal,'user_invite_failed','users',user.username,{reason:error.message==='email_not_configured'?'email_not_configured':'delivery_failed'},request);return err(cors,json,error.message==='email_not_configured'?'email_not_configured':'email_delivery_failed',503)}
  }

const m = /^\/users\/([^/]+)(\/password)?$/.exec(path);
 if (m) {
  const id = decodeURIComponent(m[1]);
  const user = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
  const adminsLeft = async excluding => Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin' AND active=1 AND id<>?").bind(excluding).first())?.n || 0);
  if (method === 'GET' && !m[2]) {
   if (!allowed(principal, 'users', 'view') && principal.id !== id) return err(cors, json, 'forbidden', 403);
   return user ? json({ data:publicUser(user) }, 200, cors) : err(cors, json, 'not_found', 404);
  }
  if (!user) return err(cors, json, 'not_found', 404);
  if (m[2] && method === 'POST') {                                // admin password reset
   if (!allowed(principal, 'users', 'reset_password')) return err(cors, json, 'forbidden', 403);
   const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
   const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
   await env.DB.prepare('UPDATE users SET password_hash=?,token_version=token_version+1,must_change=1,failed_count=0,locked_until=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password), now, id).run();
   await audit(env, principal, 'password_reset', 'users', user.username, {}, request);
   return json({ ok:true }, 200, cors);
  }
  if (method === 'PATCH') {
   if (!allowed(principal, 'users', 'edit')) return err(cors, json, 'forbidden', 403);
   const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
   const sets = [], args = [], changed = {};
   if (b.display_name !== undefined) { sets.push('display_name=?'); args.push(String(b.display_name).slice(0, 80)); changed.display_name = true; }
   if (b.email !== undefined) { sets.push('email=?'); args.push(String(b.email).slice(0, 120)); changed.email = true; }
   if (b.role !== undefined) {
    if (!isRole(b.role)) return err(cors, json, 'invalid_role', 400);
    if (user.role === 'admin' && b.role !== 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
    if (b.role !== user.role) { sets.push('role=?', 'token_version=token_version+1'); args.push(b.role); changed.role = b.role; }
   }
   if (b.active !== undefined) {
    const on = b.active ? 1 : 0;
    if (!on && principal.id === id) return err(cors, json, 'cannot_disable_self', 409);
    if (!on && user.role === 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
    if (on !== user.active) { sets.push('active=?', 'token_version=token_version+1'); args.push(on); changed.active = !!on; }
   }
   if (!sets.length) return json({ ok:true, changed:{} }, 200, cors);
   await env.DB.prepare(`UPDATE users SET ${sets.join(',')},updated_at=? WHERE id=?`).bind(...args, now, id).run();
   await audit(env, principal, 'user_update', 'users', user.username, changed, request);
   return json({ ok:true, changed }, 200, cors);
  }
  if (method === 'DELETE') {
   if (!allowed(principal, 'users', 'delete')) return err(cors, json, 'forbidden', 403);
   if (principal.id === id) return err(cors, json, 'cannot_delete_self', 409);
   if (user.role === 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
   await env.DB.prepare('DELETE FROM users WHERE id=?').bind(id).run();
   await audit(env, principal, 'user_delete', 'users', user.username, {}, request);
   return json({ ok:true }, 200, cors);
  }
 }
 return err(cors, json, 'not_found', 404);
}
+b64(salt)+'
}
function inviteToken(){return b64u(crypto.getRandomValues(new Uint8Array(32)));}
async function inviteTokenHash(token){return b64u(await crypto.subtle.digest('SHA-256',enc.encode(String(token))));}
async function sendInvitationEmail(env,user,token){
 if(!env.RESEND_API_KEY||!env.MAIL_FROM)throw Error('email_not_configured');
 const base=String(env.APP_BASE_URL||'https://nrazaniemail-ship-it.github.io/fooladban/').replace(/\/+$/,'')+'/';
 const url=base+'?activate='+encodeURIComponent(token);
 const name=String(user.display_name||user.username).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const html='<div dir="rtl" style="font-family:Tahoma,Arial;line-height:2"><h2>دعوت به فولادبان</h2><p>'+name+' عزیز،</p><p>حساب کاربری شما در سامانه فولادبان ایجاد شده است. برای فعال‌سازی حساب و تعیین رمز شخصی، پیوند زیر را باز کنید:</p><p><a href="'+url+'">فعال‌سازی حساب و تعیین رمز</a></p><p>این پیوند فقط یک‌بار و تا ۲۴ ساعت معتبر است. اگر انتظار این دعوت را نداشتید، این پیام را نادیده بگیرید.</p></div>';
 const plain=(user.display_name||user.username)+' عزیز،\nبرای فعال‌سازی حساب فولادبان و تعیین رمز شخصی، این پیوند را باز کنید:\n'+url+'\nاین پیوند یک‌بارمصرف و تا ۲۴ ساعت معتبر است.';
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+env.RESEND_API_KEY,'content-type':'application/json'},body:JSON.stringify({from:env.MAIL_FROM,to:[user.email],subject:'دعوت به سامانه فولادبان',html,text:plain})});
 if(!response.ok)throw Error('email_delivery_failed');
}
function equalBytes(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
export async function verifyPassword(password, stored) {
 const [kind, iter, salt, hash] = String(stored || '').split('$');
 if (kind !== 'pbkdf2' || !(Number(iter) > 0)) return false;
 return equalBytes(await pbkdf2(password, unb64(salt), Number(iter)), unb64(hash));
}
const DUMMY = `pbkdf2$${ITER}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;

export function passwordIssue(pw) {
 pw = String(pw || '');
 if (pw.length < 10) return 'password_too_short';
 if (pw.length > 128) return 'password_too_long';
 if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'password_needs_letter_and_digit';
 return null;
}

function secretOf(env) { return env.SESSION_SECRET || (env.API_TOKEN ? 'derived:' + env.API_TOKEN : ''); }
async function hmac(env, data) {
 const key = await crypto.subtle.importKey('raw', enc.encode(secretOf(env)), { name:'HMAC', hash:'SHA-256' }, false, ['sign']);
 return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
export async function signSession(env, user, now = Date.now()) {
 const body = b64u(enc.encode(JSON.stringify({ sub:user.id, v:user.token_version, exp:now + SESSION_MS })));
 return { token: body + '.' + await hmac(env, body), expires_at: now + SESSION_MS };
}
async function readSession(env, token, now) {
 if (!secretOf(env)) return null;
 const [body, sig] = String(token || '').split('.');
 if (!body || !sig) return null;
 const want = await hmac(env, body);
 if (!equalBytes(enc.encode(want), enc.encode(sig))) return null;
 let p; try { p = JSON.parse(new TextDecoder().decode(unb64u(body))); } catch { return null; }
 if (!(p.exp > now)) return null;
 const u = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(p.sub).first();
 if (!u || !u.active || u.token_version !== p.v) return null;
 return u;
}
export const publicUser = u => u && ({ id:u.id, username:u.username, display_name:u.display_name, email:u.email, role:u.role, active:!!u.active, must_change:!!u.must_change, created_at:u.created_at, updated_at:u.updated_at, last_login_at:u.last_login_at });

/** Resolves who is calling: the legacy API token (service principal) or a signed-in user. */
export async function getPrincipal(request, env, legacyAuthorized, now = Date.now()) {
 if (legacyAuthorized) return { kind:'service', id:'api-token', name:'API token', role:'admin' };
 const h = request.headers.get('authorization') || '';
 if (!h.startsWith('Bearer ')) return null;
 const u = await readSession(env, h.slice(7), now).catch(() => null);
 return u ? { kind:'user', id:u.id, name:u.username, role:u.role, user:u } : null;
}
export const allowed = (p, resource, action) => !!p && can(p.role, resource, action);

export async function audit(env, p, action, resource = '', target = '', detail = {}, request) {
 try {
  await env.DB.prepare('INSERT INTO audit_log(id,at,actor,actor_role,action,resource,target,detail,ip) VALUES(?,?,?,?,?,?,?,?,?)')
   .bind(crypto.randomUUID(), Date.now(), p?.name || 'anonymous', p?.role || '', action, resource, String(target).slice(0, 120), JSON.stringify(detail).slice(0, 800), request?.headers.get('cf-connecting-ip') || '').run();
 } catch {}
}
const err = (cors, json, code, status) => json({ error: code }, status, cors);

function pageParams(u) {
 const page = Math.max(1, parseInt(u.searchParams.get('page') || '1', 10) || 1);
 const pageSize = Math.min(100, Math.max(1, parseInt(u.searchParams.get('pageSize') || '20', 10) || 20));
 return { page, pageSize, offset:(page - 1) * pageSize };
}
const like = s => '%' + String(s).replace(/[\\%_]/g, m => '\\' + m).slice(0, 60) + '%';

/** Returns a Response for /auth/*, /users*, /audit, or null when the path is not ours. */
export async function handleAuthRoutes({ request, u, env, cors, json, legacyAuthorized }) {
 const path = u.pathname, method = request.method;
 if (!(path.startsWith('/auth/') || path === '/users' || path.startsWith('/users/') || path === '/audit' || path === '/roles')) return null;
 await ensureSchema(env);
 const now = Date.now();
 const body = async () => { try { const b = await request.json(); return b && typeof b === 'object' ? b : {}; } catch { return null; } };

 if (path === '/auth/activate' && method === 'POST') {
  const b=await body();if(!b)return err(cors,json,'invalid_json',400);
  const token=String(b.token||''),issue=passwordIssue(b.password);if(token.length<30)return err(cors,json,'invalid_invitation',400);if(issue)return err(cors,json,issue,400);
  const digest=await inviteTokenHash(token),invite=await env.DB.prepare("SELECT * FROM user_invitations WHERE token_hash=? AND status='pending' AND consumed_at IS NULL AND expires_at>?").bind(digest,now).first();
  if(!invite)return err(cors,json,'invitation_expired_or_invalid',410);
  const user=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(invite.user_id).first();if(!user)return err(cors,json,'not_found',404);
  await env.DB.prepare('UPDATE users SET password_hash=?,active=1,must_change=0,token_version=token_version+1,failed_count=0,locked_until=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password),now,user.id).run();
  await env.DB.prepare("UPDATE user_invitations SET status='consumed',consumed_at=? WHERE id=?").bind(now,invite.id).run();
  const fresh=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(user.id).first(),session=await signSession(env,fresh,now);
  await audit(env,{name:fresh.username,role:fresh.role},'account_activated','users',fresh.username,{},request);
  return json({...session,user:publicUser(fresh),permissions:PERMISSIONS[fresh.role]},200,cors);
 }
 if (path === '/roles' && method === 'GET') return json({ roles:Object.entries(ROLES).map(([id, r]) => ({ id, ...r, permissions:PERMISSIONS[id] })) }, 200, cors);

 if (path === '/auth/login' && method === 'POST') {
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  if (!secretOf(env)) return err(cors, json, 'auth_not_configured', 503);
  const username = String(b.username || '').trim().toLowerCase(), password = String(b.password || '');
  const user = username ? await env.DB.prepare('SELECT * FROM users WHERE lower(username)=lower(?) OR display_name=? LIMIT 1').bind(username,username).first() : null;
  if (user && user.locked_until > now) { await verifyPassword(password, DUMMY); await audit(env, { name:username }, 'login_locked', 'auth', username, {}, request); return err(cors, json, 'account_locked', 429); }
  const ok = await verifyPassword(password, user ? user.password_hash : DUMMY);
  if (!user || !ok || !user.active) {
   if (user) {
    const fails = user.failed_count + 1, lock = fails >= MAX_FAILS ? now + LOCK_MS : 0;
    await env.DB.prepare('UPDATE users SET failed_count=?,locked_until=? WHERE id=?').bind(lock ? 0 : fails, lock, user.id).run();
   }
   await audit(env, { name:username || 'anonymous' }, 'login_failed', 'auth', username, {}, request);
   return err(cors, json, 'invalid_credentials', 401);
  }
  await env.DB.prepare('UPDATE users SET failed_count=0,locked_until=0,last_login_at=? WHERE id=?').bind(now, user.id).run();
  const session = await signSession(env, user, now);
  await audit(env, { name:user.username, role:user.role }, 'login', 'auth', user.username, {}, request);
  return json({ ...session, user:publicUser({ ...user, last_login_at:now }), permissions:PERMISSIONS[user.role] }, 200, cors);
 }

 if (path === '/auth/bootstrap' && method === 'POST') {          // first admin, authorised by the legacy API token
  if (!legacyAuthorized) return err(cors, json, 'unauthorized', 401);
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  if (Number(row?.n) > 0) return err(cors, json, 'already_bootstrapped', 409);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  const username = String(b.username || '').trim().toLowerCase();
  if (!USERNAME_RE.test(username)) return err(cors, json, 'invalid_username', 400);
  const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO users(id,username,display_name,email,role,active,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,1,?,?,?)')
   .bind(id, username, String(b.display_name || username).slice(0, 80), String(b.email || '').slice(0, 120), 'admin', await hashPassword(b.password), now, now).run();
  await audit(env, { name:'API token', role:'admin' }, 'bootstrap', 'users', username, {}, request);
  return json({ ok:true, id, username }, 201, cors);
 }

 const principal = await getPrincipal(request, env, legacyAuthorized, now);
 if (!principal) return err(cors, json, 'unauthorized', 401);

 if (path === '/auth/me' && method === 'GET')
  return json({ user: principal.user ? publicUser(principal.user) : { id:principal.id, username:principal.name, role:'admin', service:true }, permissions:PERMISSIONS[principal.role] }, 200, cors);

 if (path === '/auth/password' && method === 'POST') {            // change own password
  if (!principal.user) return err(cors, json, 'users_only', 403);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  if (!(await verifyPassword(String(b.current || ''), principal.user.password_hash))) return err(cors, json, 'invalid_credentials', 401);
  const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  await env.DB.prepare('UPDATE users SET password_hash=?,token_version=token_version+1,must_change=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password), now, principal.id).run();
  await audit(env, principal, 'password_change', 'users', principal.name, {}, request);
  const fresh = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(principal.id).first();
  return json({ ok:true, ...(await signSession(env, fresh, now)) }, 200, cors);
 }
 if (path === '/auth/logout' && method === 'POST') {              // revokes every session of this user
  if (principal.user) await env.DB.prepare('UPDATE users SET token_version=token_version+1 WHERE id=?').bind(principal.id).run();
  await audit(env, principal, 'logout', 'auth', principal.name, {}, request);
  return json({ ok:true }, 200, cors);
 }

 if (path === '/audit' && method === 'GET') {
  if (!allowed(principal, 'audit', 'list')) return err(cors, json, 'forbidden', 403);
  const { page, pageSize, offset } = pageParams(u), where = [], args = [];
  const a = u.searchParams.get('actor'), act = u.searchParams.get('action'), q = u.searchParams.get('q');
  if (a) { where.push('actor=?'); args.push(a.slice(0, 40)); }
  if (act) { where.push('action=?'); args.push(act.slice(0, 40)); }
  if (q) { where.push("(target LIKE ? ESCAPE '\\' OR detail LIKE ? ESCAPE '\\')"); args.push(like(q), like(q)); }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log' + w).bind(...args).first())?.n || 0;
  const rows = await env.DB.prepare('SELECT id,at,actor,actor_role,action,resource,target,detail FROM audit_log' + w + ' ORDER BY at DESC LIMIT ? OFFSET ?').bind(...args, pageSize, offset).all();
  return json({ data:rows.results || [], total:Number(total), page, pageSize }, 200, cors);
 }

 if (path === '/users' && method === 'GET') {                     // Refine dataProvider.getList
  if (!allowed(principal, 'users', 'list')) return err(cors, json, 'forbidden', 403);
  const { page, pageSize, offset } = pageParams(u), where = [], args = [];
  const q = u.searchParams.get('q'), role = u.searchParams.get('role'), active = u.searchParams.get('active');
  if (q) { where.push("(username LIKE ? ESCAPE '\\' OR display_name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')"); args.push(like(q), like(q), like(q)); }
  if (role && isRole(role)) { where.push('role=?'); args.push(role); }
  if (active === '0' || active === '1') { where.push('active=?'); args.push(Number(active)); }
  const sorts = { username:'username', display_name:'display_name', role:'role', created_at:'created_at', last_login_at:'last_login_at' };
  const sort = sorts[u.searchParams.get('sort')] || 'created_at', order = u.searchParams.get('order') === 'asc' ? 'ASC' : 'DESC';
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM users' + w).bind(...args).first())?.n || 0;
  const rows = await env.DB.prepare('SELECT * FROM users' + w + ` ORDER BY ${sort} ${order} LIMIT ? OFFSET ?`).bind(...args, pageSize, offset).all();
  return json({ data:(rows.results || []).map(publicUser), total:Number(total), page, pageSize }, 200, cors);
 }
 if (path === '/users' && method === 'POST') {
  if (!allowed(principal, 'users', 'create')) return err(cors, json, 'forbidden', 403);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  const username = String(b.username || '').trim().toLowerCase(), email=String(b.email||'').trim().toLowerCase(), invite=b.invite===true;
  if (!USERNAME_RE.test(username)) return err(cors, json, 'invalid_username', 400);
  if (!isRole(b.role)) return err(cors, json, 'invalid_role', 400);
  if(invite&&!/^\\S+@\\S+\\.\\S+$/.test(email))return err(cors,json,'valid_email_required',400);
  const issue = invite?null:passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  if (await env.DB.prepare('SELECT id FROM users WHERE username=?').bind(username).first()) return err(cors, json, 'username_taken', 409);
  const id = crypto.randomUUID(),placeholder=invite?inviteToken():b.password;
  await env.DB.prepare('INSERT INTO users(id,username,display_name,email,role,active,password_hash,must_change,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
   .bind(id, username, String(b.display_name || username).slice(0, 80), email, b.role, invite?0:(b.active === false ? 0 : 1), await hashPassword(placeholder), invite?0:(b.must_change ? 1 : 0), now, now).run();
  await audit(env, principal, 'user_create', 'users', username, { role:b.role }, request);
  return json({ ok:true, id }, 201, cors);
 }

   const inviteMatch=/^\/users\/([^/]+)\/invite$/.exec(path);
  if(inviteMatch&&method==='POST'){
   if(!allowed(principal,'users','create'))return err(cors,json,'forbidden',403);
   const id=decodeURIComponent(inviteMatch[1]),user=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();if(!user)return err(cors,json,'not_found',404);
   if(!user.email||!/^\S+@\S+\.\S+$/.test(user.email))return err(cors,json,'valid_email_required',400);
   const token=inviteToken(),digest=await inviteTokenHash(token),inviteId=crypto.randomUUID(),expires=now+24*3600e3;
   await env.DB.prepare("DELETE FROM user_invitations WHERE user_id=? AND status='pending'").bind(id).run();
   await env.DB.prepare("INSERT INTO user_invitations(id,user_id,token_hash,expires_at,created_at,created_by,status) VALUES(?,?,?,?,?,?,'pending')").bind(inviteId,id,digest,expires,now,principal.id).run();
   try{await sendInvitationEmail(env,user,token);await audit(env,principal,'user_invite','users',user.username,{email:user.email},request);return json({ok:true,email:user.email,expires_at:expires},200,cors)}
   catch(error){await env.DB.prepare("UPDATE user_invitations SET status='failed' WHERE id=?").bind(inviteId).run();await audit(env,principal,'user_invite_failed','users',user.username,{reason:error.message==='email_not_configured'?'email_not_configured':'delivery_failed'},request);return err(cors,json,error.message==='email_not_configured'?'email_not_configured':'email_delivery_failed',503)}
  }

const m = /^\/users\/([^/]+)(\/password)?$/.exec(path);
 if (m) {
  const id = decodeURIComponent(m[1]);
  const user = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
  const adminsLeft = async excluding => Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin' AND active=1 AND id<>?").bind(excluding).first())?.n || 0);
  if (method === 'GET' && !m[2]) {
   if (!allowed(principal, 'users', 'view') && principal.id !== id) return err(cors, json, 'forbidden', 403);
   return user ? json({ data:publicUser(user) }, 200, cors) : err(cors, json, 'not_found', 404);
  }
  if (!user) return err(cors, json, 'not_found', 404);
  if (m[2] && method === 'POST') {                                // admin password reset
   if (!allowed(principal, 'users', 'reset_password')) return err(cors, json, 'forbidden', 403);
   const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
   const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
   await env.DB.prepare('UPDATE users SET password_hash=?,token_version=token_version+1,must_change=1,failed_count=0,locked_until=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password), now, id).run();
   await audit(env, principal, 'password_reset', 'users', user.username, {}, request);
   return json({ ok:true }, 200, cors);
  }
  if (method === 'PATCH') {
   if (!allowed(principal, 'users', 'edit')) return err(cors, json, 'forbidden', 403);
   const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
   const sets = [], args = [], changed = {};
   if (b.display_name !== undefined) { sets.push('display_name=?'); args.push(String(b.display_name).slice(0, 80)); changed.display_name = true; }
   if (b.email !== undefined) { sets.push('email=?'); args.push(String(b.email).slice(0, 120)); changed.email = true; }
   if (b.role !== undefined) {
    if (!isRole(b.role)) return err(cors, json, 'invalid_role', 400);
    if (user.role === 'admin' && b.role !== 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
    if (b.role !== user.role) { sets.push('role=?', 'token_version=token_version+1'); args.push(b.role); changed.role = b.role; }
   }
   if (b.active !== undefined) {
    const on = b.active ? 1 : 0;
    if (!on && principal.id === id) return err(cors, json, 'cannot_disable_self', 409);
    if (!on && user.role === 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
    if (on !== user.active) { sets.push('active=?', 'token_version=token_version+1'); args.push(on); changed.active = !!on; }
   }
   if (!sets.length) return json({ ok:true, changed:{} }, 200, cors);
   await env.DB.prepare(`UPDATE users SET ${sets.join(',')},updated_at=? WHERE id=?`).bind(...args, now, id).run();
   await audit(env, principal, 'user_update', 'users', user.username, changed, request);
   return json({ ok:true, changed }, 200, cors);
  }
  if (method === 'DELETE') {
   if (!allowed(principal, 'users', 'delete')) return err(cors, json, 'forbidden', 403);
   if (principal.id === id) return err(cors, json, 'cannot_delete_self', 409);
   if (user.role === 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
   await env.DB.prepare('DELETE FROM users WHERE id=?').bind(id).run();
   await audit(env, principal, 'user_delete', 'users', user.username, {}, request);
   return json({ ok:true }, 200, cors);
  }
 }
 return err(cors, json, 'not_found', 404);
}
+b64(await pbkdf2(password, salt, ITER));
}
function inviteToken(){return b64u(crypto.getRandomValues(new Uint8Array(32)));}
async function inviteTokenHash(token){return b64u(await crypto.subtle.digest('SHA-256',enc.encode(String(token))));}
async function sendInvitationEmail(env,user,token){
 if(!env.RESEND_API_KEY||!env.MAIL_FROM)throw Error('email_not_configured');
 const base=String(env.APP_BASE_URL||'https://nrazaniemail-ship-it.github.io/fooladban/').replace(/\/+$/,'')+'/';
 const url=base+'?activate='+encodeURIComponent(token);
 const name=String(user.display_name||user.username).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const html='<div dir="rtl" style="font-family:Tahoma,Arial;line-height:2"><h2>دعوت به فولادبان</h2><p>'+name+' عزیز،</p><p>حساب کاربری شما در سامانه فولادبان ایجاد شده است. برای فعال‌سازی حساب و تعیین رمز شخصی، پیوند زیر را باز کنید:</p><p><a href="'+url+'">فعال‌سازی حساب و تعیین رمز</a></p><p>این پیوند فقط یک‌بار و تا ۲۴ ساعت معتبر است. اگر انتظار این دعوت را نداشتید، این پیام را نادیده بگیرید.</p></div>';
 const plain=(user.display_name||user.username)+' عزیز،\nبرای فعال‌سازی حساب فولادبان و تعیین رمز شخصی، این پیوند را باز کنید:\n'+url+'\nاین پیوند یک‌بارمصرف و تا ۲۴ ساعت معتبر است.';
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+env.RESEND_API_KEY,'content-type':'application/json'},body:JSON.stringify({from:env.MAIL_FROM,to:[user.email],subject:'دعوت به سامانه فولادبان',html,text:plain})});
 if(!response.ok)throw Error('email_delivery_failed');
}
function equalBytes(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
export async function verifyPassword(password, stored) {
 const [kind, iter, salt, hash] = String(stored || '').split('$');
 if (kind !== 'pbkdf2' || !(Number(iter) > 0)) return false;
 return equalBytes(await pbkdf2(password, unb64(salt), Number(iter)), unb64(hash));
}
const DUMMY = `pbkdf2$${ITER}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;

export function passwordIssue(pw) {
 pw = String(pw || '');
 if (pw.length < 10) return 'password_too_short';
 if (pw.length > 128) return 'password_too_long';
 if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'password_needs_letter_and_digit';
 return null;
}

function secretOf(env) { return env.SESSION_SECRET || (env.API_TOKEN ? 'derived:' + env.API_TOKEN : ''); }
async function hmac(env, data) {
 const key = await crypto.subtle.importKey('raw', enc.encode(secretOf(env)), { name:'HMAC', hash:'SHA-256' }, false, ['sign']);
 return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
export async function signSession(env, user, now = Date.now()) {
 const body = b64u(enc.encode(JSON.stringify({ sub:user.id, v:user.token_version, exp:now + SESSION_MS })));
 return { token: body + '.' + await hmac(env, body), expires_at: now + SESSION_MS };
}
async function readSession(env, token, now) {
 if (!secretOf(env)) return null;
 const [body, sig] = String(token || '').split('.');
 if (!body || !sig) return null;
 const want = await hmac(env, body);
 if (!equalBytes(enc.encode(want), enc.encode(sig))) return null;
 let p; try { p = JSON.parse(new TextDecoder().decode(unb64u(body))); } catch { return null; }
 if (!(p.exp > now)) return null;
 const u = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(p.sub).first();
 if (!u || !u.active || u.token_version !== p.v) return null;
 return u;
}
export const publicUser = u => u && ({ id:u.id, username:u.username, display_name:u.display_name, email:u.email, role:u.role, active:!!u.active, must_change:!!u.must_change, created_at:u.created_at, updated_at:u.updated_at, last_login_at:u.last_login_at });

/** Resolves who is calling: the legacy API token (service principal) or a signed-in user. */
export async function getPrincipal(request, env, legacyAuthorized, now = Date.now()) {
 if (legacyAuthorized) return { kind:'service', id:'api-token', name:'API token', role:'admin' };
 const h = request.headers.get('authorization') || '';
 if (!h.startsWith('Bearer ')) return null;
 const u = await readSession(env, h.slice(7), now).catch(() => null);
 return u ? { kind:'user', id:u.id, name:u.username, role:u.role, user:u } : null;
}
export const allowed = (p, resource, action) => !!p && can(p.role, resource, action);

export async function audit(env, p, action, resource = '', target = '', detail = {}, request) {
 try {
  await env.DB.prepare('INSERT INTO audit_log(id,at,actor,actor_role,action,resource,target,detail,ip) VALUES(?,?,?,?,?,?,?,?,?)')
   .bind(crypto.randomUUID(), Date.now(), p?.name || 'anonymous', p?.role || '', action, resource, String(target).slice(0, 120), JSON.stringify(detail).slice(0, 800), request?.headers.get('cf-connecting-ip') || '').run();
 } catch {}
}
const err = (cors, json, code, status) => json({ error: code }, status, cors);

function pageParams(u) {
 const page = Math.max(1, parseInt(u.searchParams.get('page') || '1', 10) || 1);
 const pageSize = Math.min(100, Math.max(1, parseInt(u.searchParams.get('pageSize') || '20', 10) || 20));
 return { page, pageSize, offset:(page - 1) * pageSize };
}
const like = s => '%' + String(s).replace(/[\\%_]/g, m => '\\' + m).slice(0, 60) + '%';

/** Returns a Response for /auth/*, /users*, /audit, or null when the path is not ours. */
export async function handleAuthRoutes({ request, u, env, cors, json, legacyAuthorized }) {
 const path = u.pathname, method = request.method;
 if (!(path.startsWith('/auth/') || path === '/users' || path.startsWith('/users/') || path === '/audit' || path === '/roles')) return null;
 await ensureSchema(env);
 const now = Date.now();
 const body = async () => { try { const b = await request.json(); return b && typeof b === 'object' ? b : {}; } catch { return null; } };

 if (path === '/auth/activate' && method === 'POST') {
  const b=await body();if(!b)return err(cors,json,'invalid_json',400);
  const token=String(b.token||''),issue=passwordIssue(b.password);if(token.length<30)return err(cors,json,'invalid_invitation',400);if(issue)return err(cors,json,issue,400);
  const digest=await inviteTokenHash(token),invite=await env.DB.prepare("SELECT * FROM user_invitations WHERE token_hash=? AND status='pending' AND consumed_at IS NULL AND expires_at>?").bind(digest,now).first();
  if(!invite)return err(cors,json,'invitation_expired_or_invalid',410);
  const user=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(invite.user_id).first();if(!user)return err(cors,json,'not_found',404);
  await env.DB.prepare('UPDATE users SET password_hash=?,active=1,must_change=0,token_version=token_version+1,failed_count=0,locked_until=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password),now,user.id).run();
  await env.DB.prepare("UPDATE user_invitations SET status='consumed',consumed_at=? WHERE id=?").bind(now,invite.id).run();
  const fresh=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(user.id).first(),session=await signSession(env,fresh,now);
  await audit(env,{name:fresh.username,role:fresh.role},'account_activated','users',fresh.username,{},request);
  return json({...session,user:publicUser(fresh),permissions:PERMISSIONS[fresh.role]},200,cors);
 }
 if (path === '/roles' && method === 'GET') return json({ roles:Object.entries(ROLES).map(([id, r]) => ({ id, ...r, permissions:PERMISSIONS[id] })) }, 200, cors);

 if (path === '/auth/login' && method === 'POST') {
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  if (!secretOf(env)) return err(cors, json, 'auth_not_configured', 503);
  const username = String(b.username || '').trim().toLowerCase(), password = String(b.password || '');
  const user = username ? await env.DB.prepare('SELECT * FROM users WHERE lower(username)=lower(?) OR display_name=? LIMIT 1').bind(username,username).first() : null;
  if (user && user.locked_until > now) { await verifyPassword(password, DUMMY); await audit(env, { name:username }, 'login_locked', 'auth', username, {}, request); return err(cors, json, 'account_locked', 429); }
  const ok = await verifyPassword(password, user ? user.password_hash : DUMMY);
  if (!user || !ok || !user.active) {
   if (user) {
    const fails = user.failed_count + 1, lock = fails >= MAX_FAILS ? now + LOCK_MS : 0;
    await env.DB.prepare('UPDATE users SET failed_count=?,locked_until=? WHERE id=?').bind(lock ? 0 : fails, lock, user.id).run();
   }
   await audit(env, { name:username || 'anonymous' }, 'login_failed', 'auth', username, {}, request);
   return err(cors, json, 'invalid_credentials', 401);
  }
  await env.DB.prepare('UPDATE users SET failed_count=0,locked_until=0,last_login_at=? WHERE id=?').bind(now, user.id).run();
  const session = await signSession(env, user, now);
  await audit(env, { name:user.username, role:user.role }, 'login', 'auth', user.username, {}, request);
  return json({ ...session, user:publicUser({ ...user, last_login_at:now }), permissions:PERMISSIONS[user.role] }, 200, cors);
 }

 if (path === '/auth/bootstrap' && method === 'POST') {          // first admin, authorised by the legacy API token
  if (!legacyAuthorized) return err(cors, json, 'unauthorized', 401);
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  if (Number(row?.n) > 0) return err(cors, json, 'already_bootstrapped', 409);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  const username = String(b.username || '').trim().toLowerCase();
  if (!USERNAME_RE.test(username)) return err(cors, json, 'invalid_username', 400);
  const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO users(id,username,display_name,email,role,active,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,1,?,?,?)')
   .bind(id, username, String(b.display_name || username).slice(0, 80), String(b.email || '').slice(0, 120), 'admin', await hashPassword(b.password), now, now).run();
  await audit(env, { name:'API token', role:'admin' }, 'bootstrap', 'users', username, {}, request);
  return json({ ok:true, id, username }, 201, cors);
 }

 const principal = await getPrincipal(request, env, legacyAuthorized, now);
 if (!principal) return err(cors, json, 'unauthorized', 401);

 if (path === '/auth/me' && method === 'GET')
  return json({ user: principal.user ? publicUser(principal.user) : { id:principal.id, username:principal.name, role:'admin', service:true }, permissions:PERMISSIONS[principal.role] }, 200, cors);

 if (path === '/auth/password' && method === 'POST') {            // change own password
  if (!principal.user) return err(cors, json, 'users_only', 403);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  if (!(await verifyPassword(String(b.current || ''), principal.user.password_hash))) return err(cors, json, 'invalid_credentials', 401);
  const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  await env.DB.prepare('UPDATE users SET password_hash=?,token_version=token_version+1,must_change=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password), now, principal.id).run();
  await audit(env, principal, 'password_change', 'users', principal.name, {}, request);
  const fresh = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(principal.id).first();
  return json({ ok:true, ...(await signSession(env, fresh, now)) }, 200, cors);
 }
 if (path === '/auth/logout' && method === 'POST') {              // revokes every session of this user
  if (principal.user) await env.DB.prepare('UPDATE users SET token_version=token_version+1 WHERE id=?').bind(principal.id).run();
  await audit(env, principal, 'logout', 'auth', principal.name, {}, request);
  return json({ ok:true }, 200, cors);
 }

 if (path === '/audit' && method === 'GET') {
  if (!allowed(principal, 'audit', 'list')) return err(cors, json, 'forbidden', 403);
  const { page, pageSize, offset } = pageParams(u), where = [], args = [];
  const a = u.searchParams.get('actor'), act = u.searchParams.get('action'), q = u.searchParams.get('q');
  if (a) { where.push('actor=?'); args.push(a.slice(0, 40)); }
  if (act) { where.push('action=?'); args.push(act.slice(0, 40)); }
  if (q) { where.push("(target LIKE ? ESCAPE '\\' OR detail LIKE ? ESCAPE '\\')"); args.push(like(q), like(q)); }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log' + w).bind(...args).first())?.n || 0;
  const rows = await env.DB.prepare('SELECT id,at,actor,actor_role,action,resource,target,detail FROM audit_log' + w + ' ORDER BY at DESC LIMIT ? OFFSET ?').bind(...args, pageSize, offset).all();
  return json({ data:rows.results || [], total:Number(total), page, pageSize }, 200, cors);
 }

 if (path === '/users' && method === 'GET') {                     // Refine dataProvider.getList
  if (!allowed(principal, 'users', 'list')) return err(cors, json, 'forbidden', 403);
  const { page, pageSize, offset } = pageParams(u), where = [], args = [];
  const q = u.searchParams.get('q'), role = u.searchParams.get('role'), active = u.searchParams.get('active');
  if (q) { where.push("(username LIKE ? ESCAPE '\\' OR display_name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')"); args.push(like(q), like(q), like(q)); }
  if (role && isRole(role)) { where.push('role=?'); args.push(role); }
  if (active === '0' || active === '1') { where.push('active=?'); args.push(Number(active)); }
  const sorts = { username:'username', display_name:'display_name', role:'role', created_at:'created_at', last_login_at:'last_login_at' };
  const sort = sorts[u.searchParams.get('sort')] || 'created_at', order = u.searchParams.get('order') === 'asc' ? 'ASC' : 'DESC';
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM users' + w).bind(...args).first())?.n || 0;
  const rows = await env.DB.prepare('SELECT * FROM users' + w + ` ORDER BY ${sort} ${order} LIMIT ? OFFSET ?`).bind(...args, pageSize, offset).all();
  return json({ data:(rows.results || []).map(publicUser), total:Number(total), page, pageSize }, 200, cors);
 }
 if (path === '/users' && method === 'POST') {
  if (!allowed(principal, 'users', 'create')) return err(cors, json, 'forbidden', 403);
  const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
  const username = String(b.username || '').trim().toLowerCase(), email=String(b.email||'').trim().toLowerCase(), invite=b.invite===true;
  if (!USERNAME_RE.test(username)) return err(cors, json, 'invalid_username', 400);
  if (!isRole(b.role)) return err(cors, json, 'invalid_role', 400);
  if(invite&&!/^\\S+@\\S+\\.\\S+$/.test(email))return err(cors,json,'valid_email_required',400);
  const issue = invite?null:passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
  if (await env.DB.prepare('SELECT id FROM users WHERE username=?').bind(username).first()) return err(cors, json, 'username_taken', 409);
  const id = crypto.randomUUID(),placeholder=invite?inviteToken():b.password;
  await env.DB.prepare('INSERT INTO users(id,username,display_name,email,role,active,password_hash,must_change,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
   .bind(id, username, String(b.display_name || username).slice(0, 80), email, b.role, invite?0:(b.active === false ? 0 : 1), await hashPassword(placeholder), invite?0:(b.must_change ? 1 : 0), now, now).run();
  await audit(env, principal, 'user_create', 'users', username, { role:b.role }, request);
  return json({ ok:true, id }, 201, cors);
 }

   const inviteMatch=/^\/users\/([^/]+)\/invite$/.exec(path);
  if(inviteMatch&&method==='POST'){
   if(!allowed(principal,'users','create'))return err(cors,json,'forbidden',403);
   const id=decodeURIComponent(inviteMatch[1]),user=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();if(!user)return err(cors,json,'not_found',404);
   if(!user.email||!/^\S+@\S+\.\S+$/.test(user.email))return err(cors,json,'valid_email_required',400);
   const token=inviteToken(),digest=await inviteTokenHash(token),inviteId=crypto.randomUUID(),expires=now+24*3600e3;
   await env.DB.prepare("DELETE FROM user_invitations WHERE user_id=? AND status='pending'").bind(id).run();
   await env.DB.prepare("INSERT INTO user_invitations(id,user_id,token_hash,expires_at,created_at,created_by,status) VALUES(?,?,?,?,?,?,'pending')").bind(inviteId,id,digest,expires,now,principal.id).run();
   try{await sendInvitationEmail(env,user,token);await audit(env,principal,'user_invite','users',user.username,{email:user.email},request);return json({ok:true,email:user.email,expires_at:expires},200,cors)}
   catch(error){await env.DB.prepare("UPDATE user_invitations SET status='failed' WHERE id=?").bind(inviteId).run();await audit(env,principal,'user_invite_failed','users',user.username,{reason:error.message==='email_not_configured'?'email_not_configured':'delivery_failed'},request);return err(cors,json,error.message==='email_not_configured'?'email_not_configured':'email_delivery_failed',503)}
  }

const m = /^\/users\/([^/]+)(\/password)?$/.exec(path);
 if (m) {
  const id = decodeURIComponent(m[1]);
  const user = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
  const adminsLeft = async excluding => Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin' AND active=1 AND id<>?").bind(excluding).first())?.n || 0);
  if (method === 'GET' && !m[2]) {
   if (!allowed(principal, 'users', 'view') && principal.id !== id) return err(cors, json, 'forbidden', 403);
   return user ? json({ data:publicUser(user) }, 200, cors) : err(cors, json, 'not_found', 404);
  }
  if (!user) return err(cors, json, 'not_found', 404);
  if (m[2] && method === 'POST') {                                // admin password reset
   if (!allowed(principal, 'users', 'reset_password')) return err(cors, json, 'forbidden', 403);
   const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
   const issue = passwordIssue(b.password); if (issue) return err(cors, json, issue, 400);
   await env.DB.prepare('UPDATE users SET password_hash=?,token_version=token_version+1,must_change=1,failed_count=0,locked_until=0,updated_at=? WHERE id=?').bind(await hashPassword(b.password), now, id).run();
   await audit(env, principal, 'password_reset', 'users', user.username, {}, request);
   return json({ ok:true }, 200, cors);
  }
  if (method === 'PATCH') {
   if (!allowed(principal, 'users', 'edit')) return err(cors, json, 'forbidden', 403);
   const b = await body(); if (!b) return err(cors, json, 'invalid_json', 400);
   const sets = [], args = [], changed = {};
   if (b.display_name !== undefined) { sets.push('display_name=?'); args.push(String(b.display_name).slice(0, 80)); changed.display_name = true; }
   if (b.email !== undefined) { sets.push('email=?'); args.push(String(b.email).slice(0, 120)); changed.email = true; }
   if (b.role !== undefined) {
    if (!isRole(b.role)) return err(cors, json, 'invalid_role', 400);
    if (user.role === 'admin' && b.role !== 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
    if (b.role !== user.role) { sets.push('role=?', 'token_version=token_version+1'); args.push(b.role); changed.role = b.role; }
   }
   if (b.active !== undefined) {
    const on = b.active ? 1 : 0;
    if (!on && principal.id === id) return err(cors, json, 'cannot_disable_self', 409);
    if (!on && user.role === 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
    if (on !== user.active) { sets.push('active=?', 'token_version=token_version+1'); args.push(on); changed.active = !!on; }
   }
   if (!sets.length) return json({ ok:true, changed:{} }, 200, cors);
   await env.DB.prepare(`UPDATE users SET ${sets.join(',')},updated_at=? WHERE id=?`).bind(...args, now, id).run();
   await audit(env, principal, 'user_update', 'users', user.username, changed, request);
   return json({ ok:true, changed }, 200, cors);
  }
  if (method === 'DELETE') {
   if (!allowed(principal, 'users', 'delete')) return err(cors, json, 'forbidden', 403);
   if (principal.id === id) return err(cors, json, 'cannot_delete_self', 409);
   if (user.role === 'admin' && await adminsLeft(id) === 0) return err(cors, json, 'last_admin', 409);
   await env.DB.prepare('DELETE FROM users WHERE id=?').bind(id).run();
   await audit(env, principal, 'user_delete', 'users', user.username, {}, request);
   return json({ ok:true }, 200, cors);
  }
 }
 return err(cors, json, 'not_found', 404);
}
