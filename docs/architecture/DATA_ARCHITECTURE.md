# معماری داده فولادبان — Data Architecture

> وضعیت: طرح هدف مرحله‌ای | نسخه: 2.0-draft

## 1. اهداف
معماری داده باید هر عدد بازار را به منبع، زمان، محصول، بازار، واحد و روش استخراج قابل ردیابی کند؛ داده خام را حفظ کند؛ منابع ناهمگون را استاندارد سازد؛ و داده قابل اتکا برای تحلیل و ML بسازد.

## 2. لایه‌های Bronze / Silver / Gold

### Bronze — خام
payload یا snapshot منبع، شناسه و URL منبع، زمان دریافت، HTTP metadata مجاز، content hash، fetch run ID، نسخه adapter/parser و خطاها ذخیره شوند. Bronze immutable است؛ اصلاح parser نباید داده خام را بازنویسی کند.

### Silver — استاندارد
نام محصول به canonical product متصل شود؛ قیمت، ارز، واحد، مبنای تحویل و timestampها استاندارد شوند. داده ناقص یا مشکوک با quality status ثبت شود، نه اینکه بی‌صدا حذف شود. نسخه parser و lineage حفظ شود.

### Gold — تحلیلی
آخرین قیمت معتبر، سری زمانی، spread بازارها، هزینه تمام‌شده، شاخص نوسان و روند، aggregate عرضه/تقاضا و feature setهای نسخه‌بندی‌شده در این لایه قرار می‌گیرند. Gold می‌تواند view یا خروجی job محاسباتی باشد.

## 3. مدل مفهومی

| موجودیت | مسئولیت |
|---|---|
| products | شناسه canonical، خانواده، نوع و نام استاندارد |
| product_specifications | گرید، استاندارد، ابعاد، ضخامت، قطر، طول و پوشش |
| product_aliases | نام‌های رایج منابع و mapping |
| markets / locations | بازار، بورس، شهر، انبار و منطقه |
| units / currencies | واحد اندازه‌گیری، ارز و precision |
| source_registry | منبع، مالک، مجوز، endpoint، تناوب و وضعیت |
| source_fetch_runs | زمان شروع/پایان، status، شمار رکورد و خطا |
| raw_observations | payload reference، hash و metadata |
| price_observations | قیمت استاندارد، محصول، بازار، زمان و کیفیت |
| fx_snapshots | نرخ ارز، نوع نرخ، منبع و زمان |
| market_events | عرضه، معامله، اطلاعیه و رخداد |
| news_articles | منبع، عنوان، زمان انتشار، URL و fingerprint |
| freight_quotes | مسیر، وسیله، بار، هزینه و اعتبار |
| forecasts / model_versions | پیش‌بینی، افق، نسخه و معیار ارزیابی |
| alert_rules / alert_deliveries | شرط هشدار و تاریخچه ارسال |
| audit_logs | actor، action، resource و timestamp |

این فهرست مدل مفهومی است، نه الزام به ساخت همه جداول در یک migration. پیش از هر تغییر باید schema فعلی و داده‌های موجود بررسی شود.

## 4. قرارداد مشاهده قیمت

~~~json
{
  "observation_id": "stable-id",
  "product_id": "canonical-product-id",
  "market_id": "market-id",
  "location_id": null,
  "price": "decimal-string",
  "currency": "IRR",
  "unit": "kg",
  "price_basis": "ex-works",
  "tax_status": "unknown",
  "observed_at": "ISO-8601",
  "fetched_at": "ISO-8601",
  "source_id": "source-id",
  "fetch_run_id": "run-id",
  "raw_payload_ref": "reference",
  "parser_version": "adapter-version",
  "quality_status": "valid",
  "quality_flags": []
}
~~~

قواعد:
- برای پول از decimal یا integer مقیاس‌دار استفاده شود؛ floating point منبع حقیقت نباشد.
- observed_at زمان منبع و fetched_at زمان دریافت سامانه است.
- null با صفر متفاوت است.
- کیلوگرم، تن، شاخه و بسته بدون conversion rule صریح قابل مقایسه نیستند.
- مبنای تحویل و وضعیت مالیات در مقایسه قیمت لحاظ شود.

## 5. استانداردسازی محصول
شناسه محصول نباید فقط از نام متنی یا product_key ساخته شود. خانواده، نوع، گرید، استاندارد، ابعاد، ضخامت، قطر، طول، وزن و در صورت لزوم کارخانه/برند باید جدا باشند. product_aliases نام‌های متفاوت منابع را به محصول canonical متصل می‌کند. تطبیق fuzzy صرفاً پیشنهاددهنده است؛ تطبیق کم‌اطمینان نباید خودکار نهایی شود.

## 6. مدیریت منبع و چرخه دریافت
هر منبع باید شناسه، نوع داده، محصولات/بازارهای پوشش‌داده‌شده، روش دسترسی، مجوز، تناوب مجاز، rate limit، timezone، وضعیت و آخرین بررسی داشته باشد.

چرخه دریافت:
1. ایجاد fetch run با وضعیت scheduled.
2. تغییر به running و اختصاص run ID.
3. دریافت با timeout، محدودیت حجم و رعایت rate limit.
4. ذخیره payload خام و content hash.
5. تبدیل به رکوردهای استاندارد.
6. validation و ثبت quality flags.
7. ثبت شمار رکورد پذیرفته/ردشده و خطاها.
8. پایان با succeeded، partial یا failed.

disabled یعنی منبع عمداً غیرفعال است. ثبت منبع در registry به معنای فعال یا قابل اعتماد بودن آن نیست.

## 7. کیفیت داده
کنترل‌ها:
- schema و نوع داده؛
- بازه منطقی قیمت؛
- صحت ارجاع محصول/بازار/منبع؛
- تازگی نسبت به SLA؛
- تشخیص duplicate؛
- سازگاری واحد و ارز؛
- outlier detection؛
- مقایسه منابع مستقل با لحاظ تفاوت شرایط معامله.

وضعیت‌ها:
- valid: قابل استفاده؛
- suspect: مشکوک و نیازمند بررسی؛
- invalid: نامعتبر؛
- incomplete: مشخصه ضروری نامعلوم؛
- stale: معتبر تاریخی اما خارج از بازه تازگی؛
- unverified: اعتبارسنجی عملیاتی نشده.

مقدار خام و دلیل علامت‌گذاری حفظ شود.

## 8. Idempotency و lineage
- هر fetch دارای شناسه یکتا باشد.
- hash payload برای تشخیص تکرار نگهداری شود.
- upsert بر اساس کلید طبیعی و idempotency key انجام شود.
- کلید طبیعی مشاهده قیمت معمولاً ترکیبی از محصول، بازار، مکان، زمان مشاهده، منبع و مبنای قیمت است.
- تغییر parser نسخه جدید خروجی Silver بسازد و lineage به Bronze را حفظ کند.
- داده Gold تا حد امکان به رکوردهای Silver و Bronze قابل ردیابی باشد.

## 9. ذخیره‌سازی و مرجع حقیقت
در مرحله فعلی D1 برای metadata و داده عملیاتی سبک حفظ شود. localStorage، IndexedDB و Android local storage صرفاً cache و صف آفلاین باشند، نه مرجع حقیقت مشترک. API سرور مرجع همگام‌سازی چنددستگاهی باشد. R2 برای payload خام و Queues برای پردازش ناهمگام در صورت نیاز افزوده شوند.

مهاجرت به PostgreSQL/TimescaleDB فقط پس از سنجش حجم، رشد، query، concurrency، latency و هزینه بررسی شود. مهاجرت نیازمند reconciliation، برنامه rollback و تست بار است.

## 10. زمان و امنیت
- timestamp در storage به UTC و قالب استاندارد ثبت شود.
- timezone منبع جدا نگهداری شود.
- تقویم شمسی صرفاً در لایه نمایش اعمال شود.
- credentials در log یا جدول عمومی منبع ذخیره نشوند.
- دسترسی raw payloadها بر اساس نقش محدود شود.
- مجوز ذخیره، پردازش و بازنشر هر منبع ثبت شود.
- retention و حذف مطابق تعهدات قراردادی و قانونی باشد.

## 11. مهاجرت بدون اختلال
1. ثبت schema و baseline داده فعلی.
2. افزودن ساختار جدید به‌صورت additive.
3. پیاده‌سازی adapter سازگار.
4. اجرای shadow processing و مقایسه خروجی قدیم/جدید.
5. اصلاح mapping و بررسی اختلاف‌ها.
6. انتقال تدریجی مصرف‌کننده‌ها به API جدید.
7. حفظ rollback تا اثبات پایداری.
8. حذف ساختار قدیمی فقط در release جداگانه و پس از تأیید.

## 12. شاخص‌های پایش و پذیرش
پایش: source success rate، fetch latency، freshness، duplicate rate، mapping coverage، completeness واحد/ارز، مدت pipeline، retry و اختلاف cross-source.

پذیرش:
- هر مشاهده قیمت قابل ردیابی به منبع و زمان باشد.
- payload خام قابل بازیابی یا دلیل عدم نگهداری مشخص باشد.
- اجرای مجدد pipeline duplicate ناخواسته نسازد.
- parser جدید امکان بازپردازش تاریخی داشته باشد.
- واحد و ارز پیش از محاسبه spread یکسان شوند.
- stale و suspect در UI مشخص باشند.
- خرابی منبع واحد، دیگر منابع را متوقف نکند.
