// Role/permission matrix shared by the API (this file) and the client (core/admin/access.js has the same data;
// tests/access.test.cjs fails if they drift). Pattern: Refine's accessControlProvider.can(resource, action).
export const ROLES = {
 admin:   { label:'مسئول برنامه',   desc:'مدیریت کاربران، دعوت ایمیلی، تنظیمات و نظارت بر سامانه' },
 expert:  { label:'کارشناس',       desc:'دسترسی عملیاتی به محصولات، بازار، تحلیل و دستیار معامله' },
 analyst: { label:'تحلیلگر',       desc:'مدیریت محصولات و مراجع قیمت، تحلیل و خروجی' },
 trader:  { label:'معامله‌گر',     desc:'مشاهده بازار، تحلیل و سناریوی معامله' },
 viewer:  { label:'مشاهده‌گر',     desc:'فقط مشاهدهٔ داشبورد و قیمت‌ها' }
};
const ALL = ['list','view','create','edit','delete','check','run'];
export const PERMISSIONS = {
 admin: { '*': ALL.concat(['reset_password']) },
 expert: { dashboard:['view'], products:['list','view','create','edit','delete','check'], sources:['list','view','create','edit','delete','check'], market:['view'], analysis:['view','run'], assistant:['view','run'], settings:['view'], export:['run'] },
 analyst: {
  dashboard:['view'], products:['list','view','create','edit','delete','check'], sources:['list','view','create','edit','delete','check'],
  market:['view'], analysis:['view','run'], assistant:['view','run'], settings:['view','edit'], export:['run']
 },
 trader: {
  dashboard:['view'], products:['list','view','check'], sources:['list','view'], market:['view'],
  analysis:['view','run'], assistant:['view','run'], settings:['view'], export:['run']
 },
 viewer: { dashboard:['view'], products:['list','view'], sources:['list','view'], market:['view'], analysis:['view'], settings:['view'] }
};
export const RESOURCES = ['dashboard','products','sources','market','analysis','assistant','settings','users','audit','export'];
export function can(role, resource, action) {
 const p = PERMISSIONS[role]; if (!p) return false;
 if (p['*']) return p['*'].includes(action);
 return !!p[resource] && p[resource].includes(action);
}
export function isRole(role) { return Object.hasOwn(ROLES, role); }
