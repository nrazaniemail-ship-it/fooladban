# فولادکار ۲٫۱ — بازطراحی رابط کاربری به‌سبک GitHub

## رفع مشکل «قفل‌شدن» رابط
- **خطای راه‌اندازی** در `core/market-intelligence-ui.js`: تابع `init` به متغیر تعریف‌نشدهٔ `root` ارجاع می‌داد (`ReferenceError`) و رادار فرصت‌ها بالا نمی‌آمد. اکنون `root` در همان تابع تعریف می‌شود.
- **منوی تکراری «ماژول‌های هوشمند»** در انتهای منو (ساختهٔ `core/terminal-ui.js`) حذف شد؛ مورد اصلی در `core/app-shell.js` باقی است. تست‌های رگرسیون در `tests/ui-regressions.test.cjs`.

## محیط کار React (نشانی `…/fooladban/react/`)
معماری مطابق دستور پروژه: React 19 + TypeScript، Refine (منابع، احراز هویت، کنترل دسترسی، مدیریت کاربران)، Ant Design، TanStack Query، React Router.

| الگوی GitHub | در فولادکار |
|---|---|
| هدر سراسری + جستجو/پالت فرمان (`/` یا Ctrl+K) | `shell/Shell.tsx` |
| سربرگ مخزن با تب‌های زیرخط‌دار و شمارنده | نمای کلی · محصولات · فرصت‌ها · تحلیل · منابع · ماژول‌ها · کاربران · تنظیمات |
| فهرست Issues با نوار کوئری | محصولات: `is:active group:"مقاطع طولی" change7:>3 sort:change7-desc` |
| برچسب‌ها (labels) | گروه/بازار/وضعیت؛ کلیک روی برچسب فیلتر می‌افزاید |
| نمای جزئیات Issue + نوار کناری | جزئیات محصول: نمودار، توصیه، خط زمان رویدادها |
| نمودار مشارکت / نوار زبان‌ها | نقشهٔ حرارتی فعالیت پایش / سهم گروه‌ها |
| اعلان‌ها (Inbox) | رویدادهای تغییر قیمت بیش از آستانه |
| میان‌برها | `g d`، `g p`، `g o`، `g a`، `g s` |
| پوستهٔ روشن/تیره، تنظیمات با ناوبری کناری | Primer tokens در `theme/github.css` |

- حالت جاسازی (`#smartModulesReactRoot` در برنامهٔ کلاسیک) همچنان کار می‌کند؛ فضای کاری کامل فقط در حالت مستقل بارگذاری می‌شود (`React.lazy`).
- داده با همان کلید `fooladban.v1` نسخهٔ کلاسیک ذخیره می‌شود؛ هر دو نسخه یک داده را می‌بینند.
- دریافت مستقیم قیمت (وب/JSON) پورت شده است؛ بررسی محصولاتِ منبع IME/API فعلاً فقط در نسخهٔ کلاسیک است.

## پنج حوزهٔ پروژه
- **استخراج قیمت:** `lib/pricing.ts` + `core/extractor.js`
- **مهندسی داده:** `lib/store.ts`، `core/price-domain.js`، `science.clean/resample`
- **سری زمانی:** پیش‌بینی با بازآزمایی، ناهنجاری‌ها (`core/market-science.js`)
- **هوش بازار:** موتور فرصت‌ها (`OpportunityBoard`) و شواهد
- **تصمیم‌یار:** پیشنهاد زمان خرید در جزئیات محصول و صفحهٔ تحلیل

## مجوز مخازن مرجع
فقط `hyunwoomoon1990/steel-scrap-price-prediction` مجوز MIT دارد. دو مخزن دیگر مجوز اعلام‌شده ندارند و فقط به‌عنوان ایده مطالعه شده‌اند. هیچ کد یا دادهٔ آن‌ها در این پروژه نیست؛ روش‌ها مستقل بازنویسی شده‌اند.

## آزمون
`npm test` (۱۶۵ آزمون کلاسیک) · `npm --prefix frontend run test:lib` (۲۲ آزمون منطق React) · typecheck/build در CI.

## بازبینی معماری (React 19 · Refine · Ant Design · TanStack Query · React Router)
| لایه | نقش در کد |
|---|---|
| React 19 + TS | همهٔ رابط؛ `strict`، بدون متغیر استفاده‌نشده |
| Refine | `<Refine>` با دو dataProvider: `default` (API کاربران/ممیزی/منابع) و `local` (منبع `products` روی مخزن محلی `fooladban.v1`)؛ عملیات محصول با `useList/useCreate/useUpdate/useDelete` (`workspace/actions.ts`)، کاربران با Refine و `authProvider`/`accessControlProvider` |
| Ant Design | فرم‌ها، جدول، Drawer، Modal، Select، تم Primer روشن/تیره |
| TanStack Query | داده‌های سرور (بازار، شواهد، سلامت منابع) و کش Refine؛ تغییر مخزن محلی کش `local` را باطل می‌کند |
| React Router | `HashRouter`، مسیرهای تو در تو با `Shell`، `NavLink` تب‌ها |
`tests-node/architecture.nt.ts` استفادهٔ واقعی از هر لایه را در CI نگه می‌دارد.
