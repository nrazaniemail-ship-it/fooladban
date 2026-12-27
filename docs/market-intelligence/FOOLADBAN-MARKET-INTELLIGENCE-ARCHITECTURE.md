# معماری هوشمندی بازار فولادبان
## Fooladban AI Market Intelligence (FAMI)

- وضعیت: معماری هدف و مبنای توسعه
- اولویت محصول: کشف فرصت‌های خرید و فروش برای معامله‌گران بازار فولاد
- دامنه از روز اول: معامله‌گری و تأمین/فروش صنعتی
- اصل مهم: این سند معماری هدف را تعریف می‌کند؛ وجود هر قابلیت در این سند به معنی پیاده‌سازی فعلی آن نیست.

## 1. هدف و اصول طراحی

فولادبان باید با ترکیب تاریخچه قیمت، کیفیت و تازگی منابع، عرضه و تقاضا، هزینه تولید، انرژی و مواد اولیه، تجارت، سیاست‌های بازار، رخدادهای زنجیره تأمین و ارتباط بین کامودیتی‌ها، فرصت‌های تصمیم‌گیری را شناسایی کند.

اصول غیرقابل مذاکره:
1. **Trader-first, dual-mode by design:** تجربه و رتبه‌بندی معامله‌گر اولویت اول است؛ نیازهای خرید و فروش صنعتی از همان دامنه داده و تحلیل پشتیبانی می‌شوند.
2. **Evidence before opinion:** هر نتیجه باید به داده، منبع، زمان مشاهده، روش تبدیل و نسخه مدل قابل ردیابی باشد.
3. **No data, no signal:** داده ناکافی، قدیمی، متناقض یا کم‌کیفیت باید به «عدم پیشنهاد» منجر شود.
4. **Decision support, not execution:** سامانه پیشنهاد و سناریو ارائه می‌کند؛ معامله یا سفارش خرید/فروش را خودکار اجرا نمی‌کند.
5. **Incremental evolution:** ماژول‌های موجود، PWA، Cloudflare Workers و D1 حفظ می‌شوند؛ بازنویسی یا مهاجرت فناوری بدون شواهد عملیاتی ممنوع است.
6. **Explainability and uncertainty:** امتیاز، سطح اطمینان، عوامل مثبت/منفی، سناریوها و شرایط ابطال همواره همراه پیشنهاد هستند.
7. **Market separation:** قیمت‌های بازار ایران، صادراتی و جهانی فقط با مشخصات، ارز، واحد، مبنای تحویل، مالیات و زمان قابل مقایسه نرمال‌سازی می‌شوند؛ نرمال‌سازی به معنی یکسان بودن بازارها نیست.

## 2. دو پروفایل تصمیم روی یک موتور مشترک

### 2.1 Trader Mode — اولویت اصلی
هدف: یافتن محصول و جهت معامله با بهترین ترکیب بازده مورد انتظار، احتمال موفقیت، نقدشوندگی، افق زمانی و ریسک.

خروجی‌های اصلی:
- فرصت خرید، فرصت فروش، نگهداری/انتظار یا عدم پیشنهاد
- رتبه‌بندی فرصت‌ها بین محصولات و گریدهای قابل مقایسه
- قیمت/ناحیه ورود، اهداف سناریویی، افق زمانی و شرایط ابطال، فقط در صورت پشتیبانی داده
- بازده مورد انتظار خالص از هزینه‌های قابل برآورد، ریسک نزول و نسبت بازده به ریسک
- اعتماد مدل و کیفیت/تازگی شواهد
- عوامل مؤثر، رویدادهای محرک و ریسک‌های خلاف جهت

اولویت تحلیلی Trader Mode:
1. قیمت، ساختار روند، مومنتوم، نوسان و رفتار چرخه‌ای
2. ارزش منصفانه و فاصله قیمت جاری از ارزش برآوردی
3. عرضه، تقاضا، موجودی و نقدشوندگی
4. هزینه نهاده‌ها، انرژی، حمل‌ونقل و حاشیه تولید
5. شوک‌های کلان، سیاستی، تجاری، ژئوپلیتیک و اختلال زنجیره تأمین
6. سرایت و رهبری/پیروی بین کامودیتی‌های مرتبط
7. هزینه معامله، محدودیت‌های بازار و کیفیت داده

### 2.2 Procurement & Sales Mode — پشتیبانی از روز اول
دو زیرپروفایل با تابع هدف متفاوت:
- **Procurement:** زمان و مقدار مناسب خرید نهاده/محصول برای پوشش نیاز تولید، کاهش هزینه تمام‌شده و ریسک کمبود.
- **Industrial Sales:** زمان و شرایط مناسب فروش محصول تولیدی با توجه به موجودی، برنامه تولید، تعهدات تحویل، حاشیه سود و تقاضا.

خروجی‌ها:
- خرید اکنون/خرید مرحله‌ای/صبر/عدم خرید
- فروش اکنون/فروش مرحله‌ای/نگهداری موجودی
- قیمت هدف تأمین یا فروش و بازه عدم‌قطعیت
- اثر بر بهای تمام‌شده، حاشیه تبدیل، سرمایه در گردش و ریسک تأمین
- پیشنهاد متناسب با افق نیاز، سطح موجودی، ظرفیت، زمان تحویل و شرایط قرارداد

این پروفایل‌ها از داده و تحلیل مشترک استفاده می‌کنند، اما امتیازدهی و تابع هدف آنها با Trader Mode یکسان نیست. برای مثال سیگنال خرید معاملاتی الزاماً به معنی توصیه خرید برای کارخانه‌ای با موجودی کافی نیست.

## 3. معماری منطقی

```mermaid
flowchart TB
  subgraph Sources["منابع داده"]
    P["قیمت و معاملات: کارخانه، بورس کالا، بازار آزاد، صادرات، جهان"]
    S["عرضه: تولید، ظرفیت، تعمیرات، موجودی، واردات"]
    D["تقاضا: مصرف‌کنندگان، ساخت‌وساز، پروژه‌ها، سفارش‌ها"]
    C["نهاده‌ها: سنگ‌آهن، کنسانتره، گندله، قراضه، کک، انرژی"]
    M["کلان و سیاست: ارز، تعرفه، عوارض، محدودیت‌ها، نرخ بهره"]
    E["رخدادها: جنگ، تحریم، حادثه، آب‌وهوا، بندر، حمل‌ونقل"]
  end
  subgraph Ingestion["دریافت و کنترل داده"]
    A["Source Adapters"]
    Q["Validation, normalization, deduplication"]
    L["Append-only observation & provenance ledger"]
    H["Source health, freshness & anomaly monitoring"]
  end
  subgraph Intelligence["هسته هوشمندی مشترک"]
    G["Product & value-chain graph"]
    F["Feature store / time-aligned features"]
    N["Event extraction, impact & confidence"]
    X["Cross-commodity transmission analysis"]
    V["Fundamental valuation & cost curves"]
    T["Forecasting, scenarios & uncertainty"]
  end
  subgraph Decision["پروفایل‌های تصمیم"]
    TR["Trader decision profile"]
    PR["Procurement profile"]
    SA["Industrial sales profile"]
  end
  R["Risk, evidence, policy gates & explainability"]
  SS["Versioned decision snapshots"]
  UI["Opportunity radar & product workbench"]
  P --> A
  S --> A
  D --> A
  C --> A
  M --> A
  E --> A
  A --> Q --> L
  Q --> H
  L --> G
  L --> F
  L --> N
  G --> X
  F --> X
  F --> V
  N --> T
  X --> T
  V --> T
  T --> TR
  T --> PR
  T --> SA
  TR --> R
  PR --> R
  SA --> R
  R --> SS --> UI
```

## 4. لایه‌ها و مسئولیت‌ها

### A. Source & Ingestion
- Adapter مستقل برای هر ناشر/منبع؛ قرارداد یکسان برای خروجی.
- دریافت قیمت و داده بنیادی با زمان رخداد و زمان دریافت مجزا.
- رعایت مجوز، شرایط استفاده، محدودیت نرخ و robots/دسترسی مجاز؛ دور زدن کنترل دسترسی ممنوع.
- نگهداری payload خام یا hash/مرجع آن، parser version، واحد، ارز، مبنای تحویل و منبع.
- retry با backoff، idempotency، circuit breaker و صف خطاهای دائمی.
- داده استخراج‌شده بدون منبع قابل ردیابی وارد موتور تصمیم نمی‌شود.

### B. Canonical Steel Domain
کلید محصول باید هویت تجاری را دقیق کند: product family، grade، standard، dimensions، producer، region/market، delivery basis، tax basis، currency و unit.
- نگاشت گریدها و مشخصات فقط با جدول تطبیق کنترل‌شده؛ شباهت نام به معنی هم‌ارزی نیست.
- نرخ ارز و تبدیل واحد با timestamp و منبع مستقل ثبت می‌شود.
- قیمت‌های غیرقابل مقایسه از یک محاسبه مشترک کنار گذاشته می‌شوند.

### C. Value-chain & Causal Context
گراف وابستگی‌ها برای زنجیره‌های سنگ‌آهن تا فولاد و محصولات نهایی:
- مواد اولیه، انرژی، آب، الکترود/مواد مصرفی، حمل‌ونقل و لجستیک
- فناوری/مسیر تولید و شدت مصرف نهاده‌ها
- ظرفیت، توقف، تعمیرات، محدودیت برق/گاز، موجودی و lead time
- بازارهای مصرف‌کننده و جانشین‌ها
هر رابطه باید نوع رابطه، جهت اثر، تأخیر زمانی، دامنه جغرافیایی، شواهد و درجه اطمینان داشته باشد. رابطه همبستگی نباید به‌عنوان رابطه علّی قطعی نمایش داده شود.

### D. Event Intelligence
Taxonomy رویداد:
- supply outage / production curtailment / maintenance
- demand shock / project pipeline / seasonal change
- energy and raw-material shock
- freight, port, rail and logistics disruption
- policy, tariff, export restriction, subsidy and market intervention
- FX, rates, sanctions, conflict, accident and weather
هر رویداد شامل منبع، زمان انتشار، زمان وقوع (در صورت معلوم بودن)، منطقه، محصولات متأثر، کانال اثر، جهت/شدت احتمالی، افق اثر، confidence، تأیید مستقل و وضعیت (unverified/confirmed/expired) است.
خبر خام مستقیماً سیگنال معامله نیست. رویداد باید اعتبارسنجی، deduplicate و به مواجهه محصول نگاشت شود.

### E. Market & Quant Intelligence
- قیمت منصفانه بر اساس روش‌های قابل توضیح: parity، هزینه جایگزینی، منحنی هزینه تولید، حاشیه تبدیل و مقایسه بازارهای هم‌مبنا.
- مدل‌های سری زمانی و یادگیری ماشین با benchmark ساده، walk-forward و out-of-sample.
- روابط کامودیتی: rolling correlation، lead-lag، VAR/cointegration در صورت کفایت داده؛ کنترل ناپایداری و شکست ساختاری.
- تحلیل سناریو: پایه، صعودی و نزولی؛ shock propagation با دامنه و تأخیر.
- داده کم/کیفیت پایین: مدل باید abstain کند و دلیل را ثبت کند.

### F. Decision & Portfolio Policy
یک موتور محاسبه مشترک با سه profile قابل پیکربندی:
- trader
- procurement
- industrial_sales

امتیازها نباید با وزن‌های دلخواه و ثابت hard-code شوند. وزن/قواعد باید نسخه‌دار، مستند، قابل کالیبراسیون و با backtest تأیید شوند. معیارهای پایه شامل:
- expected net return / margin opportunity
- downside risk / volatility / drawdown
- probability calibration and model skill
- liquidity / market depth proxy
- fair-value gap
- supply-demand balance
- event impact and confidence
- data quality and freshness
- transaction, financing, storage and logistics costs
- horizon fit and operational constraints

**قواعد توقف (hard gates):**
- منبع اصلی کهنه یا نامعتبر
- محصول/گرید/واحد/مبنای تحویل غیرقابل تطبیق
- تاریخچه ناکافی یا شکست benchmark مدل
- داده‌های متناقض بدون امکان حل
- رویداد مهم تأییدنشده که عدم‌قطعیت را بالا می‌برد
- هزینه معامله/تحویل نامعلوم در جایی که تصمیم به آن حساس است
نتیجه gate باید «عدم پیشنهاد» یا «نیازمند بررسی» باشد؛ امتیاز بالا نباید gate را دور بزند.

## 5. مدل داده مفهومی

جداول/موجودیت‌های هدف (پیاده‌سازی تدریجی و migration نسخه‌دار):
- `products`, `product_specs`, `product_equivalences`
- `sources`, `source_runs`, `observations` (append-only)
- `fx_observations`, `fundamental_observations`
- `supply_assets`, `production_events`, `inventory_observations`
- `demand_indicators`, `trade_flows`
- `market_events`, `event_product_exposures`
- `commodity_relationships`
- `features` یا feature snapshots زمان‌مند
- `model_registry`, `model_runs`, `backtests`
- `decision_profiles`, `decision_snapshots`, `decision_evidence`
- `procurement_contexts`, `inventory_positions`, `production_plans`
- `alerts`, `audit_log`

الزامات:
- timestampها UTC و نمایش محلی در UI؛ زمان مشاهده از زمان دریافت جدا.
- منبع و provenance برای هر داده؛ append-only برای مشاهدات و تصمیم‌های منتشرشده.
- migrationهای شماره‌دار، قابل تکرار و دارای rollback plan.
- شاخص‌های query و retention بر اساس بار واقعی؛ PostgreSQL/دیتابیس جدید تنها با شواهد نیاز، نه پیشاپیش.
- اطلاعات اختصاصی مشتری (موجودی/برنامه تولید/قرارداد) در آینده باید tenant-scoped و محرمانه باشد؛ هرگز در تحلیل عمومی بازار افشا نشود.

## 6. چرخه Refresh و Snapshot

Refresh صفحه نباید اجرای دوباره همه مدل‌ها یا scrape سنگین را تحمیل کند.

1. UI آخرین snapshot منتشرشده و timestampها را دریافت می‌کند.
2. API freshness policy را برای هر خانواده داده بررسی می‌کند.
3. اگر داده تازه و معتبر است، snapshot قبلی ارائه می‌شود.
4. اگر داده جدید/رویداد مهم/انقضای مدل وجود دارد، job idempotent در پس‌زمینه ثبت می‌شود.
5. pipeline داده را دریافت، اعتبارسنجی و نرمال می‌کند.
6. فقط featureها و محصولات متأثر مجدداً محاسبه می‌شوند (incremental recomputation).
7. gates و مدل‌ها اجرا؛ خروجی با نسخه مدل، داده و profile ذخیره می‌شود.
8. UI وضعیت queued/running/ready/stale/failed را نمایش می‌دهد و با polling سبک یا push به‌روزرسانی می‌شود.
9. در خطا، آخرین snapshot معتبر با نشانگر stale نمایش داده می‌شود؛ هرگز داده کهنه به‌عنوان زنده معرفی نمی‌شود.

Triggerها: زمان‌بندی، تغییر معنادار قیمت، تغییر وضعیت منبع، انتشار رویداد تأییدشده، تغییر FX، اقدام کاربر برای «تحلیل مجدد». کنترل نرخ و جلوگیری از اجرای هم‌زمان job تکراری الزامی است.

## 7. API هدف

نمونه قراردادهای نسخه‌دار؛ مسیر نهایی پس از ممیزی API فعلی تثبیت شود:
- `GET /api/v1/intelligence/opportunities?profile=trader`
- `GET /api/v1/intelligence/products/{productKey}`
- `GET /api/v1/intelligence/snapshots/{snapshotId}`
- `POST /api/v1/intelligence/recompute` (با idempotency key و مجوز)
- `GET /api/v1/intelligence/jobs/{jobId}`
- `GET /api/v1/intelligence/events`
- `GET /api/v1/intelligence/profiles`

پاسخ فرصت باید شامل action، profile، horizon، score، confidence، evidence، risks، invalidation conditions، source freshness، model version، generated_at و snapshot_id باشد. API موجود باید تا زمان migration مستند و سازگار بماند.

## 8. تجربه کاربری

### Opportunity Radar (صفحه اول هوشمندی)
اولویت اصلی UI:
- فهرست رتبه‌بندی‌شده فرصت‌های خرید/فروش
- فیلتر بازار، محصول، گرید، افق زمانی، ریسک و کیفیت شواهد
- تفکیک BUY / SELL / HOLD / WATCH / NO_SIGNAL
- نمایش امتیاز جذابیت، confidence، ریسک و زمان snapshot
- برچسب صریح «تحلیل قدیمی» یا «داده ناکافی»
- دلیل کوتاه و قابل باز کردن برای هر پیشنهاد

### Product Intelligence Workbench
- قیمت جاری، تاریخچه، قیمت منصفانه و سناریوها
- عوامل بنیادی، نهاده‌ها، عرضه و تقاضا
- نقشه رویدادها و اثر بر محصول
- ارتباط کامودیتی‌ها و lag
- جزئیات مدل، backtest و uncertainty
- شواهد و منابع قابل کلیک

### Procurement & Industrial Sales Workspace
- انتخاب کارخانه/سایت، محصول، مقدار و بازه نیاز
- موجودی، سفارش باز، lead time، ظرفیت و محدودیت انبار
- هزینه حمل، تأمین مالی، نگهداری و توقف خط
- پیشنهاد خرید/فروش مرحله‌ای و سناریوی قیمت تمام‌شده
- دسترسی داده اختصاصی فقط برای کاربر مجاز همان tenant

UI نباید اعداد نمونه یا داده ساختگی را به‌عنوان تحلیل واقعی نشان دهد.

## 9. هم‌نشینی با مخزن فعلی

نقطه شروع، نه بازنویسی:
- `core/market-science.js`: روش‌های سری زمانی و backtest موجود؛ ابتدا قرارداد و آزمون‌ها ممیزی شوند.
- `core/price-domain.js` و `core/extractor.js`: نرمال‌سازی و استخراج قیمت.
- `core/decision-tools.js` و `core/topsis.js`: ابزارهای تصمیم‌گیری موجود؛ فقط پس از اعتبارسنجی به‌عنوان feature/ranking استفاده شوند.
- `core/freight.js`, `core/ime-board.js`, `core/market-config.js`: قابلیت‌های دامنه موجود.
- `workers/steel-api.js` و `workers/schema.sql`: API و D1 فعلی؛ توسعه با migrationهای افزایشی.
- `tests/`: گسترش تست‌های واحد، قرارداد، integration و regression.
- `index.html` و `core/app-shell.js`: حفظ سازگاری PWA و ناوبری؛ صفحه Radar به‌صورت افزایشی اضافه شود.

قبل از هر تغییر کد، مسیرهای واقعی، schema، تست‌ها و رفتار فعلی بررسی شوند. از ایجاد فایل/endpoint موازی با منطق موجود اجتناب شود.

## 10. امنیت، کیفیت و حاکمیت

- secret فقط در محیط protected؛ هرگز در PR یا workflow مربوط به fork/PR افشا نشود.
- RBAC برای تنظیمات منبع، پروفایل تصمیم، مشاهده داده خصوصی و عملیات مدیریتی.
- tenant isolation برای اطلاعات کارخانه و داده عملیاتی اختصاصی.
- rate limit، input validation، output schema validation و audit trail.
- مدل و pipeline باید reproducible باشند: version، parameters، data cutoff و code revision ثبت شوند.
- ارزیابی bias، drift، calibration، false positive و performance پس از هزینه‌ها.
- تمام رخدادها دارای confidence و وضعیت تأیید؛ منابع متعارض حفظ و قابل مشاهده باشند.

## 11. تعریف موفقیت

- هیچ فرصت معاملاتی بدون provenance و timestamp منتشر نشود.
- محصول غیرهم‌مبنا وارد مقایسه نشود.
- عدم‌پیشنهاد در داده ناکافی به‌درستی عمل کند.
- امتیازها با benchmark و backtest خارج از نمونه سنجیده شوند.
- رتبه‌بندی Trader Mode مستقل از Procurement و Sales Mode باشد.
- Refresh فقط snapshot را بخواند یا job سبک/تکرارناپذیر را صف کند؛ scrape و مدل‌سازی سنگین در request صفحه اجرا نشود.
- آخرین snapshot معتبر در اختلال منبع قابل مشاهده باشد و stale بودن آن پنهان نشود.
- API و UI فعلی تا زمان مهاجرت کنترل‌شده سازگار بمانند.

## 12. موارد خارج از دامنه نسخه اول

- اجرای خودکار سفارش یا اتصال به حساب معاملاتی
- ادعای قطعیت درباره اثر جنگ، سیاست یا خبر
- استفاده از مدل پیچیده بدون baseline و آزمون خارج از نمونه
- مهاجرت پیش‌دستانه به microservices یا پایگاه داده جدید
- نمایش قیمت هدف/سیگنال زمانی که داده کافی یا هزینه معامله قابل اتکا موجود نیست
