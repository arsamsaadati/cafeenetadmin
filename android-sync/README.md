# راهنمای همگام‌سازی اپلیکیشن اندروید با پنل مدیریت وب آرسام

این پوشه شامل فایل‌های به‌روزرسانی‌شده سمت اندروید (پروژه `arsamsaadati/cafeenet`) است تا اپلیکیشن به‌طور کامل با پنل وب جدید همگام شود. چون این محیط فقط مخصوص اجرای سرور وب است، دسترسی مستقیم برای ثبت تغییرات در مخزن گیتهاب شما وجود ندارد؛ کافی است فایل‌های زیر را در پروژه اندروید خود جایگزین کنید.

## فایل‌های آماده جایگزینی

1. `app/src/main/java/com/example/data/model/Models.kt`
   - افزودن وضعیت `FAILED` («ناموفق») برای تطابق کامل با وضعیت‌های پنل مدیریت.
2. `app/src/main/java/com/example/data/local/SessionPreferences.kt`
   - تنظیم نشانی پیش‌فرض سرور روی آدرس زنده HTTPS پنل:
     `https://ais-pre-rj5wlhd4t32n7irw7zsp4n-36753083416.europe-west2.run.app`
3. `app/src/main/java/com/example/data/local/Entities.kt`
   - افزودن فیلدهای `assignedOperatorName` و `adminNote` به سفارش‌ها.
   - افزودن `serverMessageId` و `senderName` به پیام‌های سفارش برای جلوگیری از تکرار پیام‌ها هنگام همگام‌سازی.
   - افزودن `serverNotificationId` به اعلان‌ها.
4. `app/src/main/java/com/example/data/local/Daos.kt`
   - افزودن کوئری‌های همگام‌سازی سفارش، پیام‌ها و اعلان‌ها با سرور.
5. `app/src/main/java/com/example/data/local/AppDatabase.kt`
   - ارتقای نسخه دیتابیس Room به `version = 4`.
6. `app/src/main/java/com/example/data/remote/CatalogServerApi.kt`
   - افزودن متدهای دوطرفه:
     - `syncUser` (`POST /api/users/sync`)
     - `fetchOrderStatus` (`GET /api/orders/status`)
     - `sendOrderMessage` (`POST /api/orders/message`)
     - `cancelOrder` (`POST /api/orders/cancel`)
     - `fetchNotifications` (`GET /api/notifications`)
7. `app/src/main/java/com/example/data/repository/KafinetRepository.kt`
   - ارسال `categoryId` و `userName` هنگام ثبت سفارش.
   - همگام‌سازی پروفایل کاربر در زمان ورود، ثبت‌نام و ویرایش پروفایل.
   - ارسال خودکار پیام‌های گفتگو و درخواست لغو سفارش به پنل وب.
   - دریافت وضعیت جدید، نام اپراتور تخصیص‌یافته، یادداشت مدیریت، پیام‌های اپراتور و اعلان‌های عمومی.

## دو تغییر کوچک در `MainViewModel.kt` و `OrderDetailScreen.kt`

### ۱. افزودن همگام‌سازی سفارش‌ها و اعلان‌ها در حلقه پس‌زمینه `MainViewModel.kt`
در حلقه `while (isActive)` داخل `init` فایل `MainViewModel.kt` خطوط زیر را اضافه کنید:

```kotlin
val phone = sessionState.value.currentPhone
if (!phone.isNullOrBlank()) {
    runCatching { repository.syncOrderStatusesAndMessages(phone, url) }
    runCatching { repository.syncNotificationsFromServer(phone, url) }
}
```

### ۲. نمایش نام اپراتور و یادداشت مدیریت در `OrderDetailScreen.kt`
در کارت جزئیات سفارش (زیر `AnimatedOrderTimeline`) می‌توانید کد زیر را قرار دهید:

```kotlin
if (!order.assignedOperatorName.isNullOrBlank()) {
    Spacer(modifier = Modifier.height(10.dp))
    Text(
        text = "اپراتور مسئول: ${order.assignedOperatorName}",
        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
        color = extra.textPrimary,
    )
}
if (!order.adminNote.isNullOrBlank()) {
    Spacer(modifier = Modifier.height(6.dp))
    Text(
        text = "توضیح پیگیری: ${order.adminNote}",
        style = MaterialTheme.typography.bodySmall,
        color = extra.textSecondary,
    )
}
```

## آدرس سرویس‌های جدید سرور
- `GET /api/catalog` (پشتیبانی از `X-Catalog-Version` و پاسخ `304`)
- `POST /api/orders`
- `POST /api/users/sync`
- `GET /api/orders/status?trackingCode=...&phone=...`
- `POST /api/orders/message`
- `POST /api/orders/cancel`
- `GET /api/notifications?phone=...`
