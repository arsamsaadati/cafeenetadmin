package com.example.data.repository

import android.content.Context
import com.example.core.PersianUtils
import com.example.data.local.CatalogCacheDao
import com.example.data.local.CatalogCacheEntity
import com.example.data.local.NotificationDao
import com.example.data.local.NotificationEntity
import com.example.data.local.OrderDao
import com.example.data.local.OrderEntity
import com.example.data.local.OrderMessageEntity
import com.example.data.local.SessionPreferences
import com.example.data.local.SessionState
import com.example.data.local.UserDao
import com.example.data.local.UserEntity
import com.example.data.model.CatalogJsonParser
import com.example.data.model.CatalogPayload
import com.example.data.model.DynamicService
import com.example.data.model.OrderStatus
import com.example.data.model.ThemeMode
import com.example.data.remote.CatalogServerClient
import com.example.data.remote.CatalogSyncResult
import com.example.data.remote.OtpSendResult
import com.example.data.remote.OtpVerifyResult
import com.example.data.remote.RayganSmsRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import org.json.JSONObject

class KafinetRepository(
    private val context: Context,
    private val userDao: UserDao,
    private val orderDao: OrderDao,
    private val notificationDao: NotificationDao,
    private val catalogCacheDao: CatalogCacheDao,
    private val sessionPreferences: SessionPreferences,
    private val rayganSmsRepository: RayganSmsRepository,
    private val catalogServerClient: CatalogServerClient,
) {
    val sessionFlow: Flow<SessionState> = sessionPreferences.sessionFlow

    val catalogFlow: Flow<CatalogPayload> = catalogCacheDao.observeCatalog().map { cache ->
        val raw = cache?.jsonPayload?.takeIf { it.isNotBlank() } ?: loadBundledCatalogAsset()
        runCatching { CatalogJsonParser.parse(raw) }
            .getOrElse { CatalogJsonParser.parse(loadBundledCatalogAsset()) }
    }

    private fun loadBundledCatalogAsset(): String =
        context.assets.open("catalog.json").bufferedReader().use { it.readText() }

    suspend fun ensureInitialCatalogSeed() = withContext(Dispatchers.IO) {
        val current = catalogCacheDao.getCatalog()
        if (current == null) {
            val assetJson = loadBundledCatalogAsset()
            val parsed = runCatching { CatalogJsonParser.parse(assetJson) }.getOrNull()
            catalogCacheDao.saveCatalog(
                CatalogCacheEntity(
                    id = 1,
                    jsonPayload = assetJson,
                    version = parsed?.version ?: 1,
                    source = "asset",
                )
            )
        }
    }

    suspend fun autoSyncCatalogSilently(baseUrl: String): Boolean = withContext(Dispatchers.IO) {
        val currentVersion = catalogCacheDao.getCatalog()?.version ?: 0
        when (val result = catalogServerClient.fetchCatalog(baseUrl, knownVersion = currentVersion)) {
            is CatalogSyncResult.Success -> {
                catalogCacheDao.saveCatalog(
                    CatalogCacheEntity(
                        id = 1,
                        jsonPayload = result.json,
                        version = result.version,
                        source = "server",
                        updatedAtMs = System.currentTimeMillis(),
                    )
                )
                sessionPreferences.setLastCatalogSyncMs(System.currentTimeMillis())
                true
            }
            CatalogSyncResult.Unchanged, is CatalogSyncResult.Error -> false
        }
    }

    suspend fun syncUserProfileToServer(user: UserEntity, adminServerUrl: String): Boolean =
        withContext(Dispatchers.IO) {
            val payload = JSONObject().apply {
                put("phone", user.phone)
                put("firstName", user.firstName)
                put("lastName", user.lastName)
                put("nationalCode", user.nationalCode)
                put("province", user.province)
                put("city", user.city)
                put("gender", user.gender)
                put("email", user.email)
            }.toString()
            catalogServerClient.syncUser(adminServerUrl, payload)
        }

    suspend fun syncOrderStatusesAndMessages(userPhone: String, adminServerUrl: String) =
        withContext(Dispatchers.IO) {
            if (userPhone.isBlank()) return@withContext
            val localOrders = orderDao.getSyncedOrdersForUser(userPhone)
            for (local in localOrders) {
                val remote = catalogServerClient.fetchOrderStatus(
                    baseUrl = adminServerUrl,
                    trackingCode = local.trackingCode,
                    userPhone = userPhone,
                ) ?: continue

                orderDao.updateOrderFromServer(
                    orderId = local.id,
                    statusCode = remote.statusCode,
                    operatorName = remote.assignedOperatorName,
                    adminNote = remote.adminNote,
                    estimatedMinutes = remote.estimatedMinutes,
                    estimatedCompletionAtMs = remote.estimatedCompletionAtMs,
                )

                val existingIds = orderDao.getSyncedMessageIds(local.id).toSet()
                for (msg in remote.messages) {
                    if (msg.id > 0L && msg.id !in existingIds) {
                        orderDao.insertMessage(
                            OrderMessageEntity(
                                orderId = local.id,
                                serverMessageId = msg.id,
                                isFromUser = msg.isFromUser,
                                senderName = msg.senderName,
                                text = msg.text,
                                timestampMs = System.currentTimeMillis(),
                            )
                        )
                    }
                }
            }
        }

    suspend fun syncNotificationsFromServer(userPhone: String, adminServerUrl: String) =
        withContext(Dispatchers.IO) {
            val remoteList = catalogServerClient.fetchNotifications(adminServerUrl, userPhone)
            if (remoteList.isEmpty()) return@withContext
            val existingIds = notificationDao.getSyncedNotificationIds().toSet()
            for (n in remoteList) {
                if (n.id > 0L && n.id !in existingIds) {
                    notificationDao.insertNotification(
                        NotificationEntity(
                            serverNotificationId = n.id,
                            userPhone = userPhone.ifBlank { "ALL" },
                            title = n.title,
                            body = n.body,
                            type = n.type,
                            isRead = n.isRead,
                        )
                    )
                }
            }
        }

    suspend fun setGuestGender(gender: String) = sessionPreferences.setGuestGender(gender)

    suspend fun findUserByPhone(phone: String): UserEntity? = userDao.getUserByPhone(phone)

    fun observeUser(phone: String): Flow<UserEntity?> = userDao.observeUser(phone)

    fun observeOrders(phone: String): Flow<List<OrderEntity>> = orderDao.observeOrdersForUser(phone)

    fun observeOrder(orderId: Long): Flow<OrderEntity?> = orderDao.observeOrder(orderId)

    fun observeOrderMessages(orderId: Long): Flow<List<OrderMessageEntity>> =
        orderDao.observeMessages(orderId)

    fun observeNotifications(phone: String): Flow<List<NotificationEntity>> =
        notificationDao.observeNotifications(phone)

    fun observeUnreadCount(phone: String): Flow<Int> =
        notificationDao.observeUnreadCount(phone)

    suspend fun sendOtp(mobile: String): OtpSendResult = rayganSmsRepository.sendOtp(mobile)

    suspend fun verifyOtp(mobile: String, code: String): OtpVerifyResult =
        rayganSmsRepository.verifyOtp(mobile, code)

    suspend fun loginExistingUser(phone: String) {
        sessionPreferences.saveLoggedInUser(phone)
        val url = sessionPreferences.sessionFlow.firstOrNull()?.adminServerUrl.orEmpty()
        val user = userDao.getUserByPhone(phone)
        if (user != null && url.isNotBlank()) {
            runCatching { syncUserProfileToServer(user, url) }
        }
        ensureDemoOrdersForUser(phone)
    }

    suspend fun registerNewUser(user: UserEntity) {
        userDao.upsertUser(user)
        sessionPreferences.saveLoggedInUser(user.phone)
        val url = sessionPreferences.sessionFlow.firstOrNull()?.adminServerUrl.orEmpty()
        if (url.isNotBlank()) {
            runCatching { syncUserProfileToServer(user, url) }
        }
        notificationDao.insertNotification(
            NotificationEntity(
                userPhone = user.phone,
                title = "به کافی نت آرسام خوش آمدید",
                body = "${user.firstName} عزیز، حساب کاربری شما فعال شد.",
                type = "system",
            )
        )
        ensureDemoOrdersForUser(user.phone)
    }

    suspend fun ensureDemoOrdersForUser(phone: String) = withContext(Dispatchers.IO) {
        if (phone.isBlank()) return@withContext
        if (orderDao.countOrdersForUser(phone) > 0) return@withContext
        val now = System.currentTimeMillis()
        val minuteMs = 60_000L

        val demo1 = orderDao.insertOrder(
            OrderEntity(
                trackingCode = "ARS-482910",
                userPhone = phone,
                serviceId = "car_violation",
                serviceTitle = "استعلام خلافی و ریز جرایم خودرو",
                categoryId = "vehicle",
                feeToman = 35_000L,
                statusCode = OrderStatus.IN_PROGRESS.code,
                notes = "شماره پلاک: ۶۲ ب ۴۳۸ ایران ۱۱",
                estimatedMinutes = 30,
                estimatedCompletionAtMs = now + 18 * minuteMs,
                assignedOperatorName = "علی رضایی",
                isDemo = true,
                createdAtMs = now - 12 * minuteMs,
                updatedAtMs = now - 2 * minuteMs,
            )
        )
        orderDao.insertMessage(
            OrderMessageEntity(
                orderId = demo1,
                isFromUser = false,
                senderName = "علی رضایی",
                text = "سفارش نمونه در حال استعلام نهایی است.",
                timestampMs = now - 4 * minuteMs,
            )
        )
    }

    suspend fun updateUserProfile(user: UserEntity) {
        userDao.updateUser(user)
        val url = sessionPreferences.sessionFlow.firstOrNull()?.adminServerUrl.orEmpty()
        if (url.isNotBlank()) {
            runCatching { syncUserProfileToServer(user, url) }
        }
    }

    suspend fun enterGuestMode() = sessionPreferences.enterGuestMode()

    suspend fun logout() = sessionPreferences.clearSession()

    suspend fun setThemeMode(mode: ThemeMode) = sessionPreferences.setThemeMode(mode)

    suspend fun setNotificationsEnabled(enabled: Boolean) =
        sessionPreferences.setNotificationsEnabled(enabled)

    suspend fun createOrder(
        userPhone: String,
        service: DynamicService,
        fieldValues: Map<String, String>,
        notes: String,
        attachmentUri: String?,
        adminServerUrl: String,
    ): Long {
        val tracking = PersianUtils.generateTrackingCode()
        val now = System.currentTimeMillis()
        val estMinutes = if (service.estimatedMinutes > 0) service.estimatedMinutes
        else PersianUtils.parseEstimatedMinutes(service.turnaroundFa)
        val estCompletionMs = now + estMinutes * 60_000L

        val fieldsJsonObj = JSONObject()
        val summaryBuilder = StringBuilder()
        fieldValues.forEach { (k, v) ->
            val cleanVal = PersianUtils.sanitizeText(v.trim(), maxLen = 500)
            if (cleanVal.isNotBlank()) {
                fieldsJsonObj.put(k, cleanVal)
                val label = service.formFields.find { it.key == k }?.labelFa ?: k
                val displayVal = when {
                    cleanVal.startsWith("content://") || cleanVal.startsWith("file://") -> "تصویر پیوست شد"
                    cleanVal == "true" -> "تایید شد"
                    else -> cleanVal
                }
                summaryBuilder.append("- $label: $displayVal\n")
            }
        }
        val cleanNotes = PersianUtils.sanitizeText(notes.trim(), maxLen = 800)
        if (cleanNotes.isNotBlank()) {
            summaryBuilder.append("- توضیحات تکمیلی: $cleanNotes")
        }

        val orderId = orderDao.insertOrder(
            OrderEntity(
                trackingCode = tracking,
                userPhone = userPhone,
                serviceId = service.id,
                serviceTitle = service.titleFa,
                categoryId = service.categoryId,
                feeToman = service.feeToman,
                statusCode = OrderStatus.PENDING.code,
                notes = summaryBuilder.toString().trim(),
                submittedFieldsJson = fieldsJsonObj.toString(),
                attachmentUri = attachmentUri,
                estimatedMinutes = estMinutes,
                estimatedCompletionAtMs = estCompletionMs,
                isDemo = false,
                createdAtMs = now,
                updatedAtMs = now,
            )
        )
        orderDao.insertMessage(
            OrderMessageEntity(
                orderId = orderId,
                isFromUser = false,
                senderName = "سامانه آرسام",
                text = "سفارش شما با کد پیگیری $tracking با موفقیت ثبت شد. زمان تحویل تقریبی: ${service.turnaroundFa}.",
                timestampMs = now,
            )
        )
        notificationDao.insertNotification(
            NotificationEntity(
                userPhone = userPhone,
                title = "سفارش جدید ثبت شد ($tracking)",
                body = "درخواست «${service.shortTitleFa}» در صف بررسی قرار گرفت.",
                type = "order",
            )
        )

        val user = userDao.getUserByPhone(userPhone)
        val mirrorJson = JSONObject().apply {
            put("trackingCode", tracking)
            put("userPhone", userPhone)
            put("userName", user?.fullName.orEmpty())
            put("categoryId", service.categoryId)
            put("serviceId", service.id)
            put("serviceTitle", service.titleFa)
            put("feeToman", service.feeToman)
            put("status", OrderStatus.PENDING.code)
            put("estimatedMinutes", estMinutes)
            put("notes", summaryBuilder.toString().trim())
            put("submittedFields", fieldsJsonObj)
        }.toString()
        catalogServerClient.pushOrder(adminServerUrl, mirrorJson)

        return orderId
    }

    suspend fun cancelOrder(userPhone: String, orderId: Long, trackingCode: String) {
        orderDao.updateOrderStatus(orderId, OrderStatus.CANCELLED.code)
        orderDao.insertMessage(
            OrderMessageEntity(
                orderId = orderId,
                isFromUser = false,
                senderName = "سامانه آرسام",
                text = "این سفارش بنا به درخواست شما لغو شد.",
            )
        )
        notificationDao.insertNotification(
            NotificationEntity(
                userPhone = userPhone,
                title = "لغو سفارش $trackingCode",
                body = "سفارش شما با موفقیت لغو شد.",
                type = "order",
            )
        )
        val url = sessionPreferences.sessionFlow.firstOrNull()?.adminServerUrl.orEmpty()
        if (url.isNotBlank()) {
            runCatching { catalogServerClient.cancelOrder(url, trackingCode, userPhone) }
        }
    }

    suspend fun sendOrderMessage(orderId: Long, text: String) {
        val clean = PersianUtils.sanitizeText(text.trim(), maxLen = 800)
        if (clean.isBlank()) return
        val order = orderDao.getOrderById(orderId)
        val user = order?.let { userDao.getUserByPhone(it.userPhone) }
        orderDao.insertMessage(
            OrderMessageEntity(
                orderId = orderId,
                isFromUser = true,
                senderName = user?.fullName.orEmpty(),
                text = clean,
            )
        )
        val url = sessionPreferences.sessionFlow.firstOrNull()?.adminServerUrl.orEmpty()
        if (order != null && !order.isDemo && url.isNotBlank()) {
            runCatching {
                catalogServerClient.sendOrderMessage(
                    baseUrl = url,
                    trackingCode = order.trackingCode,
                    userPhone = order.userPhone,
                    senderName = user?.fullName.orEmpty().ifBlank { order.userPhone },
                    text = clean,
                )
            }
        }
    }

    suspend fun markAllNotificationsRead(phone: String) = notificationDao.markAllRead(phone)

    suspend fun markNotificationRead(id: Long) = notificationDao.markRead(id)
}
