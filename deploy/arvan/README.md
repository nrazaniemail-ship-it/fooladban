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

### انتخاب روش دسترسی به GHCR

نکته مهم: بسته‌های Container Registry در GitHub هنگام اولین انتشار به‌صورت پیش‌فرض Private هستند. عمومی‌کردن بسته از Package settings امکان pull بدون ورود را می‌دهد، اما GitHub هشدار می‌دهد که پس از Public شدن نمی‌توان آن را دوباره Private کرد. پیش از انتخاب این روش، این پیامد را بپذیرید.

دو روش وجود دارد:

**روش A — ایمیج عمومی**
- در GitHub → Packages → fooladban-ime-bridge → Package settings → Danger Zone → Change visibility، گزینه Public را انتخاب کنید.
- این روش فقط برای ایمیج بدون secret مناسب است؛ ایمیج پل فولادبان هیچ توکن یا رمز اجرایی را درون خود قرار نمی‌دهد.
- از manifest معمولی `bridge-deployment.yaml` استفاده کنید.

**روش B — نگه‌داشتن ایمیج خصوصی (پیشنهاد محافظه‌کارانه)**
- بسته را Private نگه دارید.
- یک GitHub Personal Access Token (classic) با حداقل مجوز `read:packages` بسازید؛ آن را فقط در محیط امن مدیریت وارد کنید و هرگز در گفتگو یا Git قرار ندهید.
- روی محیط Linux دارای Python 3 اجرا کنید:
  `python3 deploy/arvan/create-ghcr-pull-secret.py`
- اسکریپت نام کاربری و توکن را می‌پرسد، ورودی توکن را نمایش نمی‌دهد و فایل `deploy/arvan/ghcr-pull-secret.yaml` را با مجوز فایل محدود ایجاد می‌کند. این فایل base64 است، رمزنگاری‌شده نیست؛ آن را به اشتراک نگذارید و commit نکنید.
- Secret رجیستری را اعمال کنید:
  `arvan paas apply -f deploy/arvan/ghcr-pull-secret.yaml`
- سپس از manifest مخصوص ایمیج خصوصی استفاده کنید:
  `arvan paas apply -f deploy/arvan/bridge-deployment-private-ghcr.yaml`

فایل تولیدشده در `.gitignore` قرار دارد. برای ابطال دسترسی، PAT را از GitHub لغو کنید و Secret را از محیط حذف کنید.

## Secretهای زمان اجرا

از این فایل یک نسخه محلی بسازید و آن را هرگز commit نکنید:

```bash
cp deploy/arvan/secret.yaml.example deploy/arvan/secret.yaml
```

در نسخه محلی فقط دو مقدار placeholder را جایگزین کنید:
- `IME_BRIDGE_TOKEN`: یک توکن مستقل و تصادفی برای ورود برنامه فولادبان به پل؛ با توکن Worker یکی نباشد.
- `FOOLADB_IME_TOKEN`: دقیقاً همان مقدار secret موجود در GitHub با نام `FOOLADB_IME_INGEST_TOKEN`؛ مقدار آن را در مخزن یا گفتگو قرار ندهید.

سپس manifest محرمانه را اعمال کنید:

```bash
arvan paas apply -f deploy/arvan/secret.yaml
```

## استقرار Deployment و Route

اگر ایمیج را Public کرده‌اید:

```bash
arvan paas apply -f deploy/arvan/bridge-deployment.yaml -f deploy/arvan/bridge-service-route.yaml
```

اگر ایمیج Private است، Secret رجیستری را طبق روش B ساخته‌اید و باید manifest خصوصی را اعمال کنید:

```bash
arvan paas apply -f deploy/arvan/bridge-deployment-private-ghcr.yaml -f deploy/arvan/bridge-service-route.yaml
```

سپس وضعیت را بررسی کنید:

```bash
arvan paas get pods
arvan paas get routes
```

Route خروجی را یادداشت کنید. TLS با termination=edge و redirect اجباری به HTTPS تنظیم شده است.

## تأیید دسترسی واقعی

```bash
curl -fsS https://ROUTE_HOST/health
curl -fsS 'https://ROUTE_HOST/v1/catalog?days=3' -H 'X-Bridge-Token: BRIDGE_TOKEN'
```

/health فقط زنده بودن فرایند را ثابت می‌کند. پاسخ موفق /v1/catalog یا /v1/trades دسترسی واقعی به upstream بورس کالا را ثابت می‌کند. اگر timeout یا 502 دریافت شد، مشکل دسترسی شبکه/محدودیت upstream است و صرف استقرار در آروان آن را تضمیناً حل نمی‌کند.

در اپلیکیشن فولادبان، نشانی HTTPS پل و مقدار `IME_BRIDGE_TOKEN` را در بخش تنظیمات پل وارد کنید. سپس یک نماد با تطبیق کامل ثبت و مسیر register/observe را آزمایش کنید؛ فقط پاسخ `d1_saved:true` ثبت مرکزی را تأیید می‌کند.

## امنیت و هزینه

- فقط یک replica؛ منابع در محدوده بسته رایگان هدف‌گذاری شده‌اند.
- پل فقط داده عمومی را می‌خواند؛ هیچ endpoint معاملاتی یا write به IME ندارد.
- secretها فقط در Kubernetes Secret قرار می‌گیرند؛ هرگز در Git، image، workflow log یا فرانت‌اند قرار نگیرند.
- تعرفه و quota فعلی را در پنل آروان پیش از ایجاد منابع تأیید کنید؛ در صورت نمایش هزینه یا نیاز به ارتقا، ادامه ندهید.
