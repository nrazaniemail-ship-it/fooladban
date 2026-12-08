# Fooladban 1.6 — audit, fixes and upgrades

## Fixed
- TOPSIS panel overwrote the whole trade-comparison panel (`fbTradeComparison`); price lists/cost summary stopped refreshing after each price update. TOPSIS now mounts in its own `#fbTopsisPanel`.
- `decision-tools.js` loaded before the layers existed (multi-product chart and recommender never mounted) → loaded last.
- Cargo checkboxes all had `data-cargo-id="1"`; catalog ids never matched saved products (UUID ids) → `findProduct()` resolves by id, catalog id or product key.
- Route lookup wiped the distance on every blur and had no timeout/cache → cached, de-duplicated, 10 s timeout.
- Appearance settings (light/dark/system, accent, background, icon colour) were built but never mounted → new «ظاهر برنامه» card.
- Editing a product saved fetch results to a detached object; `checkAll` could stay locked forever; no fetch timeouts; NaN/0 prices produced Infinity alerts; unescaped ids in innerHTML; unguarded localStorage writes; unbounded events; CSV formula injection; deleted server products re-appeared.
- Worker: CSS-selector parser never matched nested elements; cron drift/overlap; non-atomic writes; 500 for client errors; port/IP-literal/`www` host handling; non-constant-time token compare; CORS trailing slash; proxy served upstream HTML on Worker origin.
- Android: assets served via WebViewAssetLoader (https origin → CORS works, service worker works), external links leave the WebView, bridge only for the app origin, edge-to-edge insets, predictive-back dispatcher, no config-change reload, `allowBackup=false`, unused boot permission removed, notification tap opens app, de-duplicated alerts, state merge instead of overwrite, bounded response/ledger/history, skipped API-managed products, legacy mipmap PNG icons for API 23–25.
- Workflows: icons were never copied to Pages/APK; path filters; PR test paths.
- Service worker: precache list, offline navigation fallback, `notificationclick`.

## Added
- `core/trader-toolkit.js`: market pulse, steel weight/cost calculator, conversion-margin calculator.
- New icon set (PWA 192/512 + maskable, apple-touch, favicon, Android adaptive + monochrome + legacy), vector `icon.svg`.

## Deployment note
Add `https://appassets.androidplatform.net` to `FOOLADB_APP_ORIGIN` (comma-separated) so the Android app can reach the central API.

## 1.7 — بورس کالا (ime-mcp)

- کارت جدید «بورس کالا» در لایهٔ تحلیل: قیمت روزانهٔ کالاهای پایش‌شده (پیش‌فرض: ورق گرم، میلگرد، تیرآهن، شمش)، تغییر نسبت به روز قبل، نمودار روند و عرضه‌های هفتهٔ پیش‌رو.
- `bridge/ime_bridge.py`: پل HTTP کوچک و فقط‌خواندنی روی `ime-mcp` (برای اجرا روی دستگاه/سروری با اینترنت ایران)؛ توکن اختیاری، CORS مبدأمحور، کش ۲ دقیقه‌ای، محدودیت ۴۵ روز.
- فقط استفادهٔ شخصی: مجوز `ime-mcp` غیرتجاری است. داده‌ای در دفتر مشاهدات ثبت نمی‌شود.
- تست‌ها: `tests/ime-board.test.cjs` (۵ تست) و `bridge/test_bridge.py` (۶ تست). Service worker به نسخهٔ v3.1 رفت.

## 1.7.1 — پایش بورس در محصولات

- دکمهٔ «پایش در فولادبان» روی هر کارت بورس: محصول (منبع «بورس کالا») می‌سازد و قیمت‌های تاریخی را (تبدیل ریال به تومان بر کیلوگرم، تاریخ شمسی به میلادی) در محصول و دفتر مشاهدات ثبت می‌کند؛ ثبت دوباره، تکراری نمی‌سازد. از آن به بعد نبض بازار، هشدار تغییر قیمت، مقایسه و TOPSIS به آن دسترسی دارند.
- «بررسی قیمت‌ها» برای این محصولات از پل قیمت تازه می‌گیرد (`FooladbanIME.latest`) و هشدار آستانه (پیش‌فرض ۲٪) مثل بقیه کار می‌کند.
- رفع باگ: در `checkAll` متغیرهای `list` و `succeeded` بیرون از بلوک `try` استفاده می‌شدند و پیام پایان بررسی خطای `succeeded is not defined` می‌داد (از نسخهٔ ۱٫۶٫۰). اکنون بالاتر تعریف می‌شوند.
- تست جدید: `tests/ime.smoke.cjs`؛ مجموع تست‌های واحد ۳۶ مورد.

## 1.8 — شکاف بورس و بازار آزاد

- کارت «شکاف بورس و بازار آزاد» (`core/spread.js`) در لایهٔ تحلیل: هر محصول بورس را با یک محصول بازار آزاد/کارخانه جفت می‌کند (دستی یا «پیشنهاد خودکار» بر اساس گروه و شباهت نام) و شکاف درصدی، اختلاف به تومان، میانگین ۳۰ روز و نمودار روند را نشان می‌دهد.
- قیمت‌ها بر پایهٔ ریال/کیلوگرم هم‌پایه می‌شوند؛ هر قیمت بازار با آخرین قیمت بورس تا ۵ روز قبل از آن مقایسه می‌شود (معاملات بورس همه‌روزه نیست). محصولات «با مالیات» با نرخ قابل‌تنظیم به بدون‌مالیات تبدیل می‌شوند.
- هشدار فقط هنگام تغییر وضعیت صادر می‌شود: ورود به باند آستانه (پیش‌فرض ۸٪)، تغییر جهت شکاف، یا بازگشت به محدودهٔ عادی؛ تکرار ندارد. هشدارها در کارت ثبت و در صورت فعال‌بودن هشدار و مجوز اعلان، به‌صورت اعلان سیستم هم نمایش داده می‌شوند.
- رفع باگ: محصولی بدون نشانی منبع هنگام «بررسی قیمت‌ها» خود صفحهٔ برنامه را دریافت می‌کرد و از آن عددی (مثلاً ۱ از «v1.6.0») به‌عنوان قیمت ثبت می‌شد. اکنون خطای «نشانی منبع تنظیم نشده» می‌دهد.
- تست‌ها: `tests/spread.test.cjs` (۶ تست) و `tests/spread.smoke.cjs`؛ مجموع تست‌های واحد ۴۲ مورد. Service worker v3.2.
