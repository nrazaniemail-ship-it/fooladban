# استقرار پل IME فولادبان روی ArvanCloud PaaS

این استقرار فقط پل read-only بورس کالا را اجرا می‌کند؛ وب‌اپ و Worker فعلی جابه‌جا نمی‌شوند.

## پیش‌نیازهای حساب

1. در پنل آروان وارد بخش PaaS شوید و یک Project بسازید.
2. سهمیه و بسته پایه رایگان را در همان حساب بررسی کنید. منابع اعلام‌شده در اطلاعیه رسمی: ۰٫۵ vCPU، ۰٫۵ GiB RAM و ۰٫۵ GiB فضای موقت؛ دسترسی و سهمیه قابل استفاده را پنل حساب تعیین می‌کند.
3. از بخش API Keys یک کلید بسازید و Arvan CLI لینوکس را روی محیط مدیریتی نصب و با همان کلید وارد کنید.
4. پروژه/Region را انتخاب کنید.

نمونه‌های رسمی CLI و Kubernetes: https://github.com/arvancloud/paas-examples

## ساخت Image

Workflow با هر تغییر مرتبط در main، image را به این نشانی منتشر می‌کند:

`ghcr.io/nrazaniemail-ship-it/fooladban-ime-bridge:main`

اولین انتشار GHCR ممکن است private باشد. در GitHub → Packages → fooladban-ime-bridge → Package settings، visibility را Public کنید تا PaaS بدون imagePullSecret آن را دریافت کند. هیچ credential آروان در GitHub لازم نیست.

## Secretهای سرویس

از این فایل یک نسخه محلی بسازید و آن را هرگز commit نکنید:

```bash
cp deploy/arvan/secret.yaml.example deploy/arvan/secret.yaml
```

در نسخه محلی فقط دو مقدار placeholder را جایگزین کنید:
- `IME_BRIDGE_TOKEN`: یک توکن مستقل و تصادفی برای ورود برنامه فولادبان به پل؛ با توکن Worker یکی نباشد.
- `FOOLADB_IME_TOKEN`: دقیقاً همان مقدار secret موجود در GitHub با نام `FOOLADB_IME_INGEST_TOKEN`؛ مقدار آن را در مخزن یا گفتگو قرار ندهید.

سپس از CLI احراز هویت‌شده، manifest محرمانه را اعمال کنید:

```bash
arvan paas apply -f deploy/arvan/secret.yaml
```

## استقرار Deployment و Route

پس از انتشار image عمومی و ایجاد Secret:

```bash
arvan paas apply -f deploy/arvan/bridge-deployment.yaml -f deploy/arvan/bridge-service-route.yaml
arvan paas get pods
arvan paas get routes
```

Route خروجی را یادداشت کنید. TLS با termination=edge و redirect اجباری به HTTPS تنظیم شده است.

## تأیید دسترسی واقعی

```bash
curl -fsS https://ROUTE_HOST/health
curl -fsS 'https://ROUTE_HOST/v1/catalog?days=3'
```

/health فقط زنده بودن فرایند را ثابت می‌کند. پاسخ موفق /v1/catalog یا /v1/trades دسترسی واقعی به upstream بورس کالا را ثابت می‌کند. اگر timeout یا 502 دریافت شد، مشکل دسترسی شبکه/محدودیت upstream است و صرف استقرار در آروان آن را تضمیناً حل نمی‌کند.

در اپلیکیشن فولادبان، نشانی HTTPS پل و مقدار `IME_BRIDGE_TOKEN` را در بخش تنظیمات پل وارد کنید. سپس یک نماد با تطبیق کامل ثبت و مسیر register/observe را آزمایش کنید؛ فقط پاسخ `d1_saved:true` ثبت مرکزی را تأیید می‌کند.

## امنیت و هزینه

- فقط یک replica؛ منابع در محدوده بسته رایگان هدف‌گذاری شده‌اند.
- پل فقط داده عمومی را می‌خواند؛ هیچ endpoint معاملاتی یا write به IME ندارد.
- secretها فقط در Secret سرویس قرار می‌گیرند؛ هرگز در Git، image، workflow log یا فرانت‌اند قرار نگیرند.
- تعرفه و quota فعلی را در پنل آروان پیش از ایجاد منابع تأیید کنید؛ در صورت نمایش هزینه یا نیاز به ارتقا، ادامه ندهید.
