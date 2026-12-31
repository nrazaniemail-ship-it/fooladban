# موتور پیش‌بینی قیمت زنجیره فولاد (نسخه 0.3)
Node 18+، بدون وابستگی.

```
node --test tests/engine.test.cjs
node examples/make-synthetic.js
node cli.js --data examples/synthetic.csv --config examples/config.json
```

## تنظیمات جدید
`stance`: `seller` (ریسک ریزش، پیش‌فرض) یا `buyer` (ریسک گرانی). `alpha`: نرخ مجاز شکست کف/سقف بدبینانه (0.2).
`pessimistic` برای نرخ شکست alpha و `severe` برای دنباله 2.5٪ است (severe جداگانه راستی‌آزمایی نشده).
مبدأ پیش‌بینی پایان آخرین دوره کامل است.

## هنوز پیاده نشده
ablation، سلامت مدل، تشخیص رژیم، Holt/Theta، سنجه جدا برای هر مدل (نسبت به 0.1 حذف شدند)؛ VECM، مدل عمیق، GNN، عوامل رویدادی.

## داده ورودی (CSV)
`series_id,date,available_at,value` و ستون‌های مبنا: `market,price_type,currency,unit,delivery,tax`

- تاریخ‌ها میلادی `YYYY-MM-DD`؛ فیلدها بدون ویرگول و گیومه.
- `available_at` زمان واقعی انتشار است. آن را با تاریخ رخداد پر نکنید مگر واقعاً همان روز منتشر شده باشد.
- ارز و واحد را از قبل (با `core/price-domain.js`) یکسان کنید؛ موتور تبدیل انجام نمی‌دهد.
- هر کالا/گرید/مبنا یک `series_id` جدا دارد.


## نسخه 0.3
بازه‌ها و کف/سقف بدبینانه با نوسان اخیر مقیاس می‌شوند و عرض بازه ۸۰٪ تطبیقی است.
آزمون واقعی: `examples/fred_steel_monthly.csv` با `examples/fred_config.json` (شاخص آمریکا، مقادیر بازنگری‌شده).

## داده بورس کالا
خروجی معاملات را با قالب CSV UTF-8 ذخیره کنید؛ ستون‌های «نام کالا»، «تاریخ معامله»، «قیمت میانگین» (ریال/کیلو، بدون مالیات) و «حجم معامله».
```
node ime-convert.js trades.csv ime.csv
node cli.js --data ime.csv --config examples/config.json
```
در config فقط یال‌هایی را نگه دارید که داده دارند.

## پس از اعلام عرضه
```
node nowcast.js trades.xls "ورق گرم" 1556610
```
فقط وقتی استفاده شود که mape_nowcast از mape_naive کمتر باشد.
