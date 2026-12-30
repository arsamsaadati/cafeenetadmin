package com.example.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "users")
data class UserEntity(
    @PrimaryKey val phone: String,
    val firstName: String,
    val lastName: String,
    val nationalCode: String,
    val province: String = "تهران",
    val city: String,
    val gender: String = "male",
    val email: String = "",
    val createdAtMs: Long = System.currentTimeMillis(),
) {
    val fullName: String get() = "$firstName $lastName".trim()
    val isFemale: Boolean get() = gender == "female"
}

@Entity(tableName = "orders")
data class OrderEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val trackingCode: String,
    val userPhone: String,
    val serviceId: String,
    val serviceTitle: String,
    val categoryId: String,
    val feeToman: Long,
    val statusCode: String,
    val notes: String,
    val submittedFieldsJson: String = "",
    val attachmentUri: String? = null,
    val estimatedMinutes: Int = 30,
    val estimatedCompletionAtMs: Long = 0L,
    val assignedOperatorName: String? = null,
    val adminNote: String? = null,
    val isDemo: Boolean = false,
    val createdAtMs: Long = System.currentTimeMillis(),
    val updatedAtMs: Long = System.currentTimeMillis(),
)

@Entity(tableName = "order_messages")
data class OrderMessageEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val orderId: Long,
    val serverMessageId: Long? = null,
    val isFromUser: Boolean,
    val senderName: String = "",
    val text: String,
    val timestampMs: Long = System.currentTimeMillis(),
)

@Entity(tableName = "notifications")
data class NotificationEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val serverNotificationId: Long? = null,
    val userPhone: String,
    val title: String,
    val body: String,
    val type: String,
    val isRead: Boolean = false,
    val createdAtMs: Long = System.currentTimeMillis(),
)

@Entity(tableName = "catalog_cache")
data class CatalogCacheEntity(
    @PrimaryKey val id: Int = 1,
    val jsonPayload: String,
    val version: Int,
    val source: String,
    val updatedAtMs: Long = System.currentTimeMillis(),
)
