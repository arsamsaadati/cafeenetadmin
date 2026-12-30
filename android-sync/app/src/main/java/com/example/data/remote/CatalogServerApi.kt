package com.example.data.remote

import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.net.URI
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

private const val TAG = "CatalogServerClient"
private val ALLOWED_LOCAL_HTTP_HOSTS = setOf("10.0.2.2", "127.0.0.1", "localhost")
private const val MAX_CATALOG_BYTES = 1_500_000
private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()

sealed interface CatalogSyncResult {
    data class Success(val json: String, val version: Int) : CatalogSyncResult
    data object Unchanged : CatalogSyncResult
    data class Error(val messageFa: String) : CatalogSyncResult
}

data class RemoteOrderMessage(
    val id: Long,
    val isFromUser: Boolean,
    val senderName: String,
    val text: String,
    val createdAt: String,
)

data class RemoteOrderStatus(
    val trackingCode: String,
    val statusCode: String,
    val assignedOperatorName: String?,
    val adminNote: String?,
    val estimatedMinutes: Int,
    val estimatedCompletionAtMs: Long,
    val updatedAt: String,
    val messages: List<RemoteOrderMessage>,
)

data class RemoteNotification(
    val id: Long,
    val title: String,
    val body: String,
    val type: String,
    val isRead: Boolean,
    val createdAt: String,
)

class CatalogServerClient {
    private val client: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(8, TimeUnit.SECONDS)
            .followRedirects(false)
            .followSslRedirects(false)
            .build()
    }

    private fun validateBaseUrl(raw: String): String? {
        val trimmed = raw.trim().trimEnd('/')
        if (trimmed.isBlank()) return null
        val uri = runCatching { URI(trimmed) }.getOrNull() ?: return null
        val scheme = uri.scheme?.lowercase() ?: return null
        val host = uri.host?.lowercase() ?: return null
        val allowed = scheme == "https" || (scheme == "http" && host in ALLOWED_LOCAL_HTTP_HOSTS)
        return if (allowed) trimmed else null
    }

    suspend fun fetchCatalog(baseUrl: String, knownVersion: Int = -1): CatalogSyncResult =
        withContext(Dispatchers.IO) {
            val safeBase = validateBaseUrl(baseUrl)
                ?: return@withContext CatalogSyncResult.Error("نشانی سرور نامعتبر یا ناامن است.")
            val url = "$safeBase/api/catalog"
            try {
                val request = Request.Builder()
                    .url(url)
                    .header("Accept", "application/json")
                    .apply {
                        if (knownVersion > 0) header("X-Catalog-Version", knownVersion.toString())
                    }
                    .get()
                    .build()
                client.newCall(request).execute().use { response ->
                    if (response.code == 304) return@withContext CatalogSyncResult.Unchanged
                    if (!response.isSuccessful) {
                        return@withContext CatalogSyncResult.Error("ارتباط با سرور برقرار نشد.")
                    }
                    val body = response.body?.string().orEmpty()
                    if (body.length > MAX_CATALOG_BYTES) {
                        return@withContext CatalogSyncResult.Error("حجم داده دریافتی بیش از حد مجاز است.")
                    }
                    val root = runCatching { JSONObject(body) }.getOrNull()
                        ?: return@withContext CatalogSyncResult.Error("ساختار داده نامعتبر است.")
                    val version = root.optInt("version", 1)
                    if (knownVersion > 0 && version == knownVersion) {
                        return@withContext CatalogSyncResult.Unchanged
                    }
                    if (root.has("categories") && root.has("services")) {
                        CatalogSyncResult.Success(body, version)
                    } else {
                        CatalogSyncResult.Error("ساختار کاتالوگ نامعتبر است.")
                    }
                }
            } catch (_: Exception) {
                Log.d(TAG, "Silent auto-sync skipped (server unavailable)")
                CatalogSyncResult.Error("سرور در دسترس نیست.")
            }
        }

    suspend fun pushOrder(baseUrl: String, payloadJson: String): Boolean =
        postJson(baseUrl, "/api/orders", payloadJson)

    suspend fun syncUser(baseUrl: String, payloadJson: String): Boolean =
        postJson(baseUrl, "/api/users/sync", payloadJson)

    suspend fun sendOrderMessage(
        baseUrl: String,
        trackingCode: String,
        userPhone: String,
        senderName: String,
        text: String,
    ): Boolean {
        val payload = JSONObject().apply {
            put("trackingCode", trackingCode)
            put("phone", userPhone)
            put("senderName", senderName)
            put("text", text)
        }.toString()
        return postJson(baseUrl, "/api/orders/message", payload)
    }

    suspend fun cancelOrder(
        baseUrl: String,
        trackingCode: String,
        userPhone: String,
    ): Boolean {
        val payload = JSONObject().apply {
            put("trackingCode", trackingCode)
            put("phone", userPhone)
        }.toString()
        return postJson(baseUrl, "/api/orders/cancel", payload)
    }

    suspend fun fetchOrderStatus(
        baseUrl: String,
        trackingCode: String,
        userPhone: String,
    ): RemoteOrderStatus? = withContext(Dispatchers.IO) {
        val safeBase = validateBaseUrl(baseUrl) ?: return@withContext null
        val tEnc = URLEncoder.encode(trackingCode, "UTF-8")
        val pEnc = URLEncoder.encode(userPhone, "UTF-8")
        val url = "$safeBase/api/orders/status?trackingCode=$tEnc&phone=$pEnc"
        try {
            val request = Request.Builder()
                .url(url)
                .header("Accept", "application/json")
                .get()
                .build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return@withContext null
                val root = runCatching { JSONObject(response.body?.string().orEmpty()) }.getOrNull()
                    ?: return@withContext null
                val ord = root.optJSONObject("order") ?: return@withContext null
                val msgArr = root.optJSONArray("messages")
                val messages = buildList {
                    if (msgArr != null) {
                        for (i in 0 until msgArr.length()) {
                            val m = msgArr.optJSONObject(i) ?: continue
                            add(
                                RemoteOrderMessage(
                                    id = m.optLong("id", 0L),
                                    isFromUser = m.optInt("is_from_user", 0) == 1,
                                    senderName = m.optString("sender_name", ""),
                                    text = m.optString("message_text", ""),
                                    createdAt = m.optString("created_at", ""),
                                )
                            )
                        }
                    }
                }
                val opName = ord.optString("assigned_operator_name", "").takeIf {
                    it.isNotBlank() && it != "null"
                }
                val adminNote = ord.optString("admin_note", "").takeIf {
                    it.isNotBlank() && it != "null"
                }
                RemoteOrderStatus(
                    trackingCode = ord.optString("tracking_code", trackingCode),
                    statusCode = ord.optString("status_code", "pending"),
                    assignedOperatorName = opName,
                    adminNote = adminNote,
                    estimatedMinutes = ord.optInt("estimated_minutes", 30),
                    estimatedCompletionAtMs = ord.optLong("estimated_completion_at_ms", 0L),
                    updatedAt = ord.optString("updated_at", ""),
                    messages = messages,
                )
            }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun fetchNotifications(
        baseUrl: String,
        userPhone: String,
    ): List<RemoteNotification> = withContext(Dispatchers.IO) {
        val safeBase = validateBaseUrl(baseUrl) ?: return@withContext emptyList()
        val pEnc = URLEncoder.encode(userPhone, "UTF-8")
        val url = "$safeBase/api/notifications?phone=$pEnc"
        try {
            val request = Request.Builder()
                .url(url)
                .header("Accept", "application/json")
                .get()
                .build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return@withContext emptyList()
                val root = runCatching { JSONObject(response.body?.string().orEmpty()) }.getOrNull()
                    ?: return@withContext emptyList()
                val arr = root.optJSONArray("notifications") ?: return@withContext emptyList()
                buildList {
                    for (i in 0 until arr.length()) {
                        val n = arr.optJSONObject(i) ?: continue
                        add(
                            RemoteNotification(
                                id = n.optLong("id", 0L),
                                title = n.optString("title", ""),
                                body = n.optString("body", ""),
                                type = n.optString("notif_type", "system"),
                                isRead = n.optInt("is_read", 0) == 1,
                                createdAt = n.optString("created_at", ""),
                            )
                        )
                    }
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private suspend fun postJson(
        baseUrl: String,
        path: String,
        payloadJson: String,
    ): Boolean = withContext(Dispatchers.IO) {
        val safeBase = validateBaseUrl(baseUrl) ?: return@withContext false
        val url = "$safeBase$path"
        try {
            val body = payloadJson.toRequestBody(JSON_MEDIA_TYPE)
            val request = Request.Builder()
                .url(url)
                .header("Accept", "application/json")
                .post(body)
                .build()
            client.newCall(request).execute().use { it.isSuccessful }
        } catch (_: Exception) {
            Log.d(TAG, "POST $path deferred offline")
            false
        }
    }
}
