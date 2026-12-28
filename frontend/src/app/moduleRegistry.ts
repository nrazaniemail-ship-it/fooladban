export type ModuleStatus = "active" | "planned";
export type ModuleDefinition = {key:string;title:string;description:string;path:string;status:ModuleStatus;sections:string[]};
export const modules:ModuleDefinition[]=[
 {key:"intelligence",title:"مرکز هوشمندی بازار",description:"پایش قیمت، تحلیل بازار، تاریخچه، پیش‌بینی و فرصت‌های معاملاتی مبتنی بر شواهد.",path:"/modules/intelligence/search",status:"active",sections:["جست‌وجو و تحلیل بازار","تاریخچه قیمت و روندها","فرصت‌های معاملاتی","ارزیابی و ممیزی شواهد"]},
 {key:"procurement",title:"مدیریت خرید و تأمین",description:"مدیریت نیازهای خرید، ارزیابی تأمین‌کنندگان و پیگیری فرآیند تأمین.",path:"/modules/procurement",status:"planned",sections:["ثبت و تجمیع نیازهای خرید","ارزیابی و رتبه‌بندی تأمین‌کنندگان","استعلام و مقایسه پیشنهادها","پیگیری سفارش و تحویل"]},
 {key:"sales",title:"مدیریت فروش و مشتریان",description:"مدیریت مشتریان، تقاضا، فرصت‌های فروش و برنامه‌ریزی تجاری.",path:"/modules/sales",status:"planned",sections:["مدیریت مشتریان و ارتباطات","ثبت تقاضا و سرنخ فروش","پیشنهاد قیمت و قرارداد","تحلیل عملکرد فروش"]},
 {key:"supply-chain",title:"مدیریت زنجیره فولاد",description:"نمای یکپارچه مواد اولیه، تولید، موجودی، حمل‌ونقل و جریان محصولات زنجیره فولاد.",path:"/modules/supply-chain",status:"planned",sections:["مواد اولیه و نهاده‌ها","ظرفیت و برنامه تولید","انبار و موجودی","حمل‌ونقل و توزیع","بازیافت و جریان برگشتی"]}
];
export const moduleByKey=(key:string)=>modules.find(item=>item.key===key);
export const canonicalRoute=(path:string)=>({"/intelligence/search":"/modules/intelligence/search","/evidence/review":"/modules/intelligence/evidence","/modules/intelligence":"/modules/intelligence/search"} as Record<string,string>)[path]??path;
