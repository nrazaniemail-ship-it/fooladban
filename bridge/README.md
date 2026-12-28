# پل بورس کالا (IME bridge)

پل مستقل و فقط‌خواندنی فولادبان، داده‌های عمومی بازار فیزیکی بورس کالای ایران را از سرویس ASMX استفاده‌شده در وب‌سایت رسمی IME دریافت می‌کند. این پیاده‌سازی فقط از کتابخانه استاندارد Python استفاده می‌کند و به بسته‌های شخص ثالث IME وابسته نیست.

**محدودیت شبکه:** سرویس بورس کالا ممکن است فقط از شبکه ایران پاسخ دهد. پل را روی رایانه، سرور یا تلفنی اجرا کنید که دسترسی مستقیم به سایت بورس کالا دارد. صفحه وب فولادبان مستقیماً به IME وصل نمی‌شود؛ از پل به‌عنوان واسط HTTPS/CORS استفاده می‌کند.

## اجرا

نیازمند Python 3.10 یا بالاتر؛ نصب وابستگی لازم نیست:

```bash
python3 bridge/ime_bridge.py --port 8787
```

برای اجرا روی شبکه یا سرور عمومی، توکن و مبدأ مجاز اجباری‌اند. برای ثبت مرکزی قیمت‌ها در D1، دو متغیر محرمانه زیر را نیز روی میزبان پل تنظیم کنید:

- `FOOLADB_API_URL=https://fooladban-steel-api.n-razaniemail.workers.dev`
- `FOOLADB_IME_TOKEN`: همان مقدار محرمانه‌ای که در Cloudflare Worker با نام `IME_INGEST_TOKEN` ثبت می‌شود. این توکن باید جدا از `IME_BRIDGE_TOKEN` باشد و هرگز در مرورگر یا مخزن قرار نگیرد.

ابتدا یک توکن مستقل و طولانی بسازید. آن را در مخزن GitHub از مسیر **Settings → Secrets and variables → Actions → New repository secret** با نام `FOOLADB_IME_INGEST_TOKEN` ثبت کنید. گردش انتشار Worker این secret را با نام `IME_INGEST_TOKEN` به Cloudflare می‌فرستد. اگر نمی‌خواهید از GitHub Actions استفاده کنید، می‌توانید آن را مستقیم با Wrangler ثبت کنید:

```bash
cd workers
npx wrangler secret put IME_INGEST_TOKEN
cd ..
```

همان مقدار را فقط در محیط میزبان پل با نام `FOOLADB_IME_TOKEN` قرار دهید. توکن را در رابط کاربری، فایل‌های مخزن یا پیام‌های برنامه وارد نکنید.

سپس پل را با متغیرهای محیطی اجرا کنید:

```bash
IME_BRIDGE_TOKEN=یک-رمز-طولانی \
IME_BRIDGE_ORIGINS=https://nrazaniemail-ship-it.github.io \
FOOLADB_API_URL=https://fooladban-steel-api.n-razaniemail.workers.dev \
FOOLADB_IME_TOKEN=همان-توکن-محرمانه-Worker \
python3 bridge/ime_bridge.py --host 0.0.0.0 --port 8787
```

در صورت اجرا روی Render یا میزبان دیگر، این مقادیر را در بخش Environment Variables/Secrets همان سرویس قرار دهید؛ مقادیر محرمانه را در GitHub commit نکنید.

در فولادبان ← تحلیل ← بورس کالا، نشانی پل و توکن را وارد کنید. برای استفاده از گوشی یا وب‌ویو، پل باید از طریق HTTPS قابل دسترسی باشد؛ مرورگر محتوای HTTP را از صفحه HTTPS مسدود می‌کند.

## مسیرها

| مسیر | کاربرد |
|---|---|
| `/health` | سلامت پل |
| `/v1/catalog?days=14` | نمادهای واقعی مشاهده‌شده در معاملات، همراه نام کالا، بسته‌بندی، تولیدکننده، انبار، واحد و قیمت |
| `/v1/trades?q=ورق&days=7` | ردیف‌های معاملات در بازه |
| `/v1/prices?q=SYMBOL&days=21` | سری روزانه هر نماد؛ میانگین موزون بر اساس حجم معامله، کمینه، بیشینه و حجم |
| `/v1/supply?q=میلگرد&days=7` | عرضه‌های آتی و قیمت پایه |
| `/v1/summary` | خلاصه تالارهای بازار فیزیکی |
| `POST /v1/register` | ثبت نمادِ تطبیق‌یافته در منبع‌های D1 از مسیر محرمانه پل |
| `POST /v1/observe` | دریافت آخرین میانگین موزون معامله، ارسال امن به Worker و تأیید ثبت D1 |

قیمت معامله‌شده و قیمت پایه در فیلدهای جداگانه نگهداری می‌شوند. قیمت IME برای کالاهای عرضه‌شده بر حسب تن، ریال به‌ازای کیلوگرم است؛ حجم بر حسب تن گزارش می‌شود. در فولادبان، تبدیل ریال به تومان فقط در لایه نمایش انجام می‌شود.

کاتالوگ نمادها به‌تنهایی مجوز اتصال خودکار نیست: اتصال به سبد منتخب نیازمند تطبیق دقیق خانواده کالا، گرید، ابعاد، تولیدکننده و مشخصات لازم است. موارد مبهم یا ناقص رد می‌شوند تا قیمت اشتباه وارد سابقه نشود.

پاسخ‌های موفق ۹۰ ثانیه در حافظه پل نگهداری می‌شوند. خطاهای سرویس بالادست با HTTP 502 گزارش می‌شوند.

### مسیر ثبت مرکزی D1

پس از اتصال نماد به محصول منتخب، برنامه از پل می‌خواهد منبع IME را در D1 ثبت کند. پل با `IME_INGEST_TOKEN` اختصاصی به Worker متصل می‌شود؛ این توکن در اختیار جاوااسکریپت مرورگر قرار نمی‌گیرد. سپس در هر به‌روزرسانی، پل آخرین میانگین موزون روزانه نماد را از داده معاملات استخراج می‌کند، تاریخ جلالی معامله را به timestamp تبدیل می‌کند و قیمت ریال/کیلوگرم را به تومان/کیلوگرم (واحد IRT) تبدیل کرده و برای ثبت در D1 می‌فرستد.

Worker فقط نمادهایی را می‌پذیرد که قبلاً برای یک کلید کالای استاندارد ثبت شده‌اند؛ قیمت‌های تکراری همان روز دوباره درج نمی‌شوند و تغییرات غیرمنطقی با کنترل جهش قیمت رد می‌شوند. منبع‌های IME از زمان‌بند عمومی Worker مستثنا هستند، زیرا واکشی آن‌ها باید از پل دارای دسترسی به شبکه بورس انجام شود.

اگر `FOOLADB_API_URL` یا `FOOLADB_IME_TOKEN` روی میزبان پل تنظیم نشده باشد، اتصال محلی ممکن است انجام شود اما ثبت مرکزی ناموفق خواهد بود؛ برنامه این وضعیت را صریحاً اعلام می‌کند و به‌روزرسانی IME را موفقیت‌آمیز جلوه نمی‌دهد.

## آزمون

```bash
python3 -I bridge/test_bridge.py
node --test tests/ime-catalog.test.cjs
```


## استقرار کانتینری روی PaaS ایرانی

برای میزبان‌هایی که استقرار Docker از مخزن Git را پشتیبانی می‌کنند، فایل `Dockerfile.ime-bridge` آماده است. این کانتینر فقط پل IME را اجرا می‌کند و به VPS شخصی یا نصب وابستگی Python نیاز ندارد.

- مسیر Dockerfile: `Dockerfile.ime-bridge`
- دستور اجرا: به‌صورت پیش‌فرض از Dockerfile خوانده می‌شود.
- پورت: از متغیر استاندارد `PORT` میزبان خوانده می‌شود؛ در نبود آن 8787.
- Host: داخل کانتینر `0.0.0.0`.
- کاربر سیستم: غیر root با شناسه 10001.

متغیرهای محیطی را فقط در بخش Secrets/Environment میزبان تعریف کنید:

| نام | مقدار |
|---|---|
| `IME_BRIDGE_TOKEN` | توکن مستقل و تصادفی برای محافظت از پل |
| `IME_BRIDGE_ORIGINS` | `https://nrazaniemail-ship-it.github.io` |
| `FOOLADB_API_URL` | `https://fooladban-steel-api.n-razaniemail.workers.dev` |
| `FOOLADB_IME_TOKEN` | همان secret اختصاصی ingest که در Worker با نام `IME_INGEST_TOKEN` ثبت شده است |

پس از استقرار، ابتدا `/health` و سپس `/v1/catalog?days=3` را بررسی کنید. پاسخ `/health` به‌تنهایی دسترسی به بورس را ثابت نمی‌کند؛ فقط دریافت موفق از `/v1/catalog` یا `/v1/trades` دسترسی upstream را تأیید می‌کند. مسیرهای ثبت D1 نیز فقط پس از تطبیق دقیق نماد/مشخصات باید استفاده شوند.

**هزینه و دسترسی:** استقرار روی PaaS ممکن است هزینه داشته باشد و نیازمند حساب فعال میزبان است. این مخزن هیچ سرویس پولی را خودکار ایجاد نمی‌کند. میزبان باید از شبکه ایران به `ime.co.ir` دسترسی داشته باشد؛ قرار دادن کانتینر در منطقه خارج از ایران به‌تنهایی این محدودیت را حل نمی‌کند.

## Scheduled D1 refresh (optional)

The bridge can also run as a short-lived scheduled task instead of starting its HTTP server:

```bash
python /app/ime_bridge.py --sync --days 7
```

Set `FOOLADB_API_URL` and `FOOLADB_IME_TOKEN` in the job's secret environment. The command reads the existing enabled IME mappings from the Worker public source registry, fetches the latest weighted trade price for each exact registered symbol, converts Rial/kg to Toman/kg, and posts observations through the authenticated IME ingestion endpoint. It never creates or guesses product mappings. Exit code 1 means at least one source failed; the JSON summary reports eligible, saved, duplicate, and failed counts. Schedule it only on a host with reliable access to the Iranian IME network. A scheduled job does not replace the HTTP bridge needed by the browser for catalog discovery and symbol registration.
