# فولادبان — معماری موتورهای هوشمند جست‌وجو و تحلیل (FAMI)

وضعیت: معماری هدف + هسته اولیه جست‌وجوی فارسی در React  
اصل راهبردی: Trader-first، شواهد مقدم بر نظر، عدم سیگنال در نبود داده معتبر.

## 1. موتورهای جست‌وجو

### 1.1 Federated Steel Search
جست‌وجوی واحد روی منابع مستقل، بدون ادغام بی‌ضابطه:
- کاتالوگ محصول و مشخصات فنی؛ قیمت و تاریخچه؛ منابع و سلامت آن‌ها؛ شواهد بنیادی؛ خبر/رخداد؛ پیش‌بینی و گزارش تحلیل.
- هر نتیجه شامل شناسه پایدار، نوع، عنوان، خلاصه، محصول/گرید، بازار، منبع، زمان انتشار و دریافت، مجوز استفاده، وضعیت تأیید و مسیر جزئیات است.
- جست‌وجوی چندمنبعی از طریق APIهای رسمی/مجاز و adapterهای مستقل انجام می‌شود؛ محدودیت دسترسی، paywall، CAPTCHA یا کنترل ضدربات دور زده نمی‌شود.

### 1.2 Persian Steel Query Engine
- نرمال‌سازی ي/ی، ك/ک، ارقام فارسی و عربی، نیم‌فاصله، اعراب و نشانه‌ها.
- واژه‌نامه تخصصی فارسی/انگلیسی: میلگرد/rebar، ورق/sheet، شمش/billet، اسلب/slab، قراضه/scrap، گندله/pellet، کنسانتره/concentrate و نام‌های تجاری/گریدها.
- تشخیص intent: قیمت لحظه‌ای، تاریخچه، مقایسه، عرضه، تقاضا، تولید، واردات/صادرات، خبر، تحلیل، پیش‌بینی، فرصت خرید/فروش.
- استخراج موجودیت: محصول، گرید، ابعاد، تولیدکننده، بازار، منطقه، ارز، واحد، بازه زمانی و مبنای تحویل.
- تحمل غلط تایپی و جست‌وجوی exact / prefix / fuzzy / semantic؛ embedding فقط پس از ایجاد corpus مجاز و benchmark فارسی.
- گسترش query باید قابل مشاهده و قابل خاموش‌کردن باشد؛ مترادف به‌تنهایی نباید تطبیق دقیق تلقی شود.

### 1.3 Ranking & Retrieval
رتبه‌بندی چندمرحله‌ای:
1. فیلتر سخت تطبیق محصول/گرید/ابعاد/بازار/واحد؛ موارد غیرقابل مقایسه جدا شوند.
2. lexical retrieval (BM25 یا معادل) + exact phrase + synonym expansion.
3. semantic retrieval با embedding چندزبانه، فقط با مجموعه داده مجاز و ارزیابی‌شده.
4. reranking با کیفیت منبع، تازگی، وضعیت verified، استقلال شواهد و ارتباط محصول.
5. dedup در سطح خبر/ناشر/رویداد و canonical URL.
6. نمایش دلیل رتبه و matched terms؛ امتیاز relevance با confidence تحلیل یکی نیست.

نتیجه تأییدنشده نباید به‌صورت داده قطعی بازار نمایش داده شود. نتایج candidate با برچسب جدا و بدون اثرگذاری بر سیگنال معاملاتی ارائه می‌شوند.

## 2. موتور کشف وب و جمع‌آوری منابع

### 2.1 Discovery pipeline
- فهرست allowlist دامنه و endpointهای رسمی، sitemap، RSS/Atom، APIهای عمومی، صفحات ناشر و داده‌های اشتراکی دارای مجوز.
- جست‌وجوی وب از طریق ارائه‌دهنده دارای API و مجوز؛ انتخاب provider با قرارداد قابل تعویض، quota، timeout، retry و ثبت هزینه.
- کشف صفحه محصول/قیمت، گزارش، خبر و اطلاعیه؛ استخراج metadata و لینک canonical.
- خزنده زمان‌بندی‌شده فقط برای میزبان مجاز، نرخ محدود، احترام به robots/terms و با ETag/Last-Modified در صورت پشتیبانی.
- دریافت در Cloudflare Worker/Queue یا سرویس worker جدا؛ هرگز از مرورگر کاربر برای crawl گسترده استفاده نشود.
- صفحه خام candidate evidence است؛ parse موفق به معنی تأیید قیمت/خبر نیست.

### 2.2 Source qualification
برای هر provider ثبت شود: endpoint، مالک اعتبارنامه، terms/license، حوزه جغرافیایی، کالا/گرید، cadence، publication lag، backfill، نرخ خطا، محدودیت نرخ، حقوق ذخیره/نمایش/export و روش attribution.
منابع قیمت اشتراکی مانند Argus/Fastmarkets/Platts/CRU/MEPS/SteelOrbis فقط با مجوز مناسب متصل می‌شوند. داده عمومی نیز قبل از استخراج انبوه از نظر شرایط استفاده ارزیابی می‌شود.

### 2.3 Candidate → Verified workflow
discovered → fetched → parsed_candidate → normalized_candidate → corroborated → verified | rejected | expired
- ثبت published_at, observed_at, fetched_at و ingested_at جداگانه.
- حفظ raw payload hash، parser version، source identity، canonical URL و حقوق استفاده.
- قیمت نیازمند تطبیق مشخصات فنی و مبنای تجاری است.
- خبر/رخداد نیازمند dedup، تعیین جغرافیا/محصول و تأیید یا corroboration مستقل است.
- فقط evidence تأییدشده و تازه وارد محاسبه سیگنال می‌شود.

## 3. موتور تحلیل بازار

### 3.1 لایه توصیفی و تشخیصی
- trend, momentum, volatility, drawdown, support/resistance candidates و regime changes.
- historical percentile و fair-value deviation.
- market spread و parity بین کارخانه/بورس/بازار آزاد/صادرات/بازار جهانی با basis هم‌مبنا.
- تجزیه تغییر قیمت به FX، مواد اولیه، انرژی، حمل، تعرفه/مالیات و عوامل بازار؛ سهم ناشناخته صریحاً گزارش شود.
- anomaly detection با robust z-score/MAD و PCA/K-Means به‌عنوان candidate، نه حذف خودکار داده خام.

### 3.2 عرضه و تقاضا
- عرضه: تولید، ظرفیت، نرخ بهره‌برداری، تعمیرات، توقف، موجودی، واردات، صادرات، عرضه بورس و lead time.
- تقاضا: معاملات، سفارش، مصرف صنایع پایین‌دست، ساخت‌وساز، پروژه‌ها و شاخص‌های جانشین.
- تراز عرضه-تقاضا با بازه پوشش، confidence و تأخیر انتشار هر سری.
- کمبود داده باید در خروجی به‌صورت coverage gap نشان داده شود.

### 3.3 Fundamental & value-chain graph
گراف مسیرهای تولید و انتقال هزینه: سنگ‌آهن → کنسانتره → گندله → آهن اسفنجی → شمش/اسلب → ورق/میلگرد/مقاطع؛ مسیر قراضه/کوره القایی و مسیر احیای مستقیم جدا مدل شوند.
برای هر یال، yield، energy intensity، conversion cost، حمل، زمان تبدیل و مفروضات کاربر ذخیره شود. قیمت جهانی به بازار ایران بدون FX/تعرفه/حمل/کیفیت/تحویل parity مستقیم ندارد.

### 3.4 Event & news intelligence
- دریافت candidate از API/RSS/منابع دارای مجوز.
- LLM فقط برای استخراج ساختاریافته: نوع رویداد، دارایی/کارخانه، جغرافیا، محصول، شدت، زمان شروع/پایان، اثر عرضه/تقاضا/هزینه و گزاره‌های مستند.
- fact-check با متن منبع، source reputation و corroboration مستقل؛ مدل زبانی منبع حقیقت نیست.
- نگاشت به exposure graph و محاسبه اثر احتمالی با تأخیر و expiry.
- تحلیل sentiment عمومی به‌تنهایی هرگز سیگنال معامله نیست.

### 3.5 Forecasting & scenarios
- baseline: naive، seasonal naive، drift، ETS، SARIMA؛ سپس XGBoost/LightGBM و مدل عمیق در صورت کفایت داده.
- rolling-origin / walk-forward، بدون random split و بدون leakage از زمان انتشار/بازبینی داده.
- forecast point + quantiles/interval، benchmark، backtest و توضیح ویژگی‌ها.
- سناریوهای FX، انرژی، قراضه، سنگ‌آهن، حمل، تعرفه، تولید و تقاضا.
- PCA/K-Means/SARIMA ابزارهای قابل ارزیابی‌اند، نه تضمین دقت.

## 4. Decision profiles
- Trader: expected net return، risk/downside، liquidity proxy، horizon، confidence و invalidation.
- Procurement: نیاز، موجودی، lead time، هزینه تمام‌شده، هزینه کمبود و خرید مرحله‌ای.
- Industrial Sales: موجودی قابل فروش، برنامه تولید، تعهد تحویل، margin و demand.
- تابع هدف، آستانه و زمینه هر پروفایل مستقل است؛ یک BUY معاملاتی الزاماً توصیه خرید کارخانه نیست.

## 5. Contract خروجی تحلیل
هر خروجی شامل decision_id, profile, product_key, market_basis, action, confidence, evidence_refs, counter_evidence, data_coverage, freshness, model_version, generated_at, forecast_horizon, risk, scenarios, invalidation_conditions و status است.
status یکی از READY, WATCH, NO_SIGNAL, STALE, CONFLICTED, INSUFFICIENT_EVIDENCE است.
Confidence احتمال تضمین‌شده نیست؛ باید با calibration و داده خارج از نمونه سنجیده شود.

## 6. معماری اجرا
- Frontend: React 19 + TypeScript + Refine + Ant Design + TanStack Query + React Router.
- API & persistence: Cloudflare Worker + D1 فعلی؛ frontend هرگز مستقیم به D1 وصل نمی‌شود.
- Ingestion: adapterها و queue/cron idempotent؛ داده خام و evidence ledger مستقل.
- Search: ابتدا lexical/federated index و provider adapters؛ بعد semantic vector retrieval در صورت وجود corpus و نیاز اثبات‌شده.
- Analytics: ماژول pure فعلی برای شاخص‌های پایه؛ pipeline آموزش/پیش‌بینی سنگین در worker/service جدا.
- Observability: run ID، trace، provider health، latency، freshness، error budget و هزینه provider.

## 7. وضعیت پیاده‌سازی در این مرحله
- React shell مستقل و RTL، پیکربندی Ant Design، QueryClient، Refine و Router در مسیر frontend ایجاد شده است.
- هسته اولیه نرمال‌سازی فارسی، گسترش مترادف و رتبه‌بندی lexical با اعتماد/تازگی/تأیید در frontend/src/domain/intelligent-search.ts قرار دارد.
- اتصال خزنده وب، provider جست‌وجوی بیرونی، semantic embeddings، index سرور، فیدهای زنده و APIهای تحلیل هنوز انجام نشده‌اند.
- این سند معماری هدف را مشخص می‌کند؛ هر قابلیت تا زمان اتصال، تست و استقرار با عنوان فعال معرفی نمی‌شود.
