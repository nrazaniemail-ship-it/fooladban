// Catalogue of steel products and default price sources (mirrors core/market-config.js; tests/catalog.nt.ts guards drift).
export interface CatalogSource {
  id: string;
  name: string;
  market: string;
  url: string;
  enabled: boolean;
  priority: number;
  type: string;
}
export const PRODUCT_GROUPS: [string, [string, string][]][] = [
 ['شمش‌ها',[['slab','اسلب (تختال)'],['billet-bloom','شمش بلوم / شمش بیلت فولادی'],['alloy-billet-bloom','شمش بلوم / شمش بیلت آلیاژی']]],
 ['مقاطع طولی',[['long-sections','مقاطع طویل (تیرآهن، ناودانی، نبشی) · نوع الزامی'],['rebar','میلگرد'],['alloy-rebar','میلگرد فولاد آلیاژی'],['wire-rod','سیم فولادی'],['rail','ریل راه‌آهن']]],
 ['مقاطع تخت',[['hot-rolled','ورق گرم (ورق سیاه؛ تخت یا کلاف)'],['hot-rolled-black-flat','ورق گرم تخت (ورق سیاه شیت)'],['hot-rolled-black-coil','ورق گرم کلاف (ورق سیاه رول)'],['black-sheet','ورق سیاه · عنوان عمومی؛ فرم و ابعاد الزامی'],['cold-rolled','ورق سرد'],['galvanized','ورق گالوانیزه'],['tinplate','ورق قلع‌اندود'],['prepainted','ورق رنگی']]],
 ['زنجیره بالادست فولاد',[['iron-ore-lump','سنگ‌آهن کلوخه'],['iron-ore-fines','سنگ‌آهن دانه‌بندی'],['iron-concentrate','کنسانتره سنگ‌آهن'],['pellet','گندله'],['sponge-iron','آهن اسفنجی'],['hbi','بریکت آهن اسفنجی']]]
];

export const DEFAULT_SOURCES: CatalogSource[] = [
 {id:'ime',name:'بورس کالای ایران (IME)',market:'iran',url:'https://www.ime.co.ir/',enabled:true,priority:1,type:'منبع رسمی · قیمت پایه و معاملات عمده'},
 {id:'ahanonline',name:'آهن آنلاین',market:'iran',url:'https://ahanonline.com/',enabled:true,priority:2,type:'مرجع خصوصی بازار · فروشنده'},
 {id:'markazeahan',name:'مرکز آهن',market:'iran',url:'https://markazeahan.com/',enabled:true,priority:3,type:'مرجع خصوصی بازار · فروشنده'},
 {id:'pivan',name:'پیوان',market:'iran',url:'https://pivan.co/product-category/sheet/st37-sheet/',enabled:true,priority:4,type:'منبع زنده ورق ST37 · تطبیق سخت‌گیرانه گرید، ابعاد، کارخانه، تحویل و مالیات'},
 {id:'iromart',name:'آیرومارت',market:'iran',url:'https://iromart.com/',enabled:true,priority:5,type:'مرجع خصوصی بازار · فروشنده'},
 {id:'ahanprice',name:'آهن پرایس',market:'iran',url:'https://ahanprice.com/',enabled:true,priority:6,type:'مرجع خصوصی بازار · جدول قیمت روز'},
 {id:'shahrahan',name:'شهر آهن',market:'iran',url:'https://shahrahan.com/',enabled:true,priority:7,type:'مرجع خصوصی بازار · فروشنده'},
 {id:'irsteel',name:'مرکز خدمات فولاد ایران (ایفنا)',market:'iran',url:'https://www.irsteel.com/',enabled:true,priority:8,type:'مرجع اطلاعات قیمت و اخبار آهن و فولاد'},
 {id:'tradingeconomics',name:'Trading Economics',market:'global',url:'https://fa.tradingeconomics.com/',enabled:true,priority:1,type:'مرجع قیمت جهانی'}
];

export const MARKET_LABELS: Record<string, string> = {iran:'ایران',global:'جهانی / شاخص‌های بین‌المللی',china:'چین',europe:'اروپا', 'north-america':'آمریکای شمالی',turkey:'ترکیه',india:'هند','middle-east':'خاورمیانه'};

export const PRODUCT_OPTIONS = PRODUCT_GROUPS.flatMap(([group, items]) => items.map(([id, label]) => ({ id, label, group })));
export const productLabel = (id: string | undefined) => PRODUCT_OPTIONS.find((p) => p.id === id)?.label ?? id ?? '';
