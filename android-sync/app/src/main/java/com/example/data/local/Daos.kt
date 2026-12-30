package com.example.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface UserDao {
    @Query("SELECT * FROM users WHERE phone = :phone LIMIT 1")
    suspend fun getUserByPhone(phone: String): UserEntity?

    @Query("SELECT * FROM users WHERE phone = :phone LIMIT 1")
    fun observeUser(phone: String): Flow<UserEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertUser(user: UserEntity)

    @Update
    suspend fun updateUser(user: UserEntity)
}

@Dao
interface OrderDao {
    @Query("SELECT * FROM orders WHERE userPhone = :phone ORDER BY createdAtMs DESC")
    fun observeOrdersForUser(phone: String): Flow<List<OrderEntity>>

    @Query("SELECT * FROM orders WHERE userPhone = :phone AND isDemo = 0 ORDER BY createdAtMs DESC")
    suspend fun getSyncedOrdersForUser(phone: String): List<OrderEntity>

    @Query("SELECT COUNT(*) FROM orders WHERE userPhone = :phone")
    suspend fun countOrdersForUser(phone: String): Int

    @Query("SELECT * FROM orders WHERE id = :orderId LIMIT 1")
    fun observeOrder(orderId: Long): Flow<OrderEntity?>

    @Query("SELECT * FROM orders WHERE id = :orderId LIMIT 1")
    suspend fun getOrderById(orderId: Long): OrderEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertOrder(order: OrderEntity): Long

    @Query("UPDATE orders SET statusCode = :statusCode, updatedAtMs = :updatedAtMs WHERE id = :orderId")
    suspend fun updateOrderStatus(orderId: Long, statusCode: String, updatedAtMs: Long = System.currentTimeMillis())

    @Query(
        "UPDATE orders SET statusCode = :statusCode, assignedOperatorName = :operatorName, " +
            "adminNote = :adminNote, estimatedMinutes = :estimatedMinutes, " +
            "estimatedCompletionAtMs = :estimatedCompletionAtMs, updatedAtMs = :updatedAtMs " +
            "WHERE id = :orderId"
    )
    suspend fun updateOrderFromServer(
        orderId: Long,
        statusCode: String,
        operatorName: String?,
        adminNote: String?,
        estimatedMinutes: Int,
        estimatedCompletionAtMs: Long,
        updatedAtMs: Long = System.currentTimeMillis(),
    )

    @Query("SELECT * FROM order_messages WHERE orderId = :orderId ORDER BY timestampMs ASC, id ASC")
    fun observeMessages(orderId: Long): Flow<List<OrderMessageEntity>>

    @Query("SELECT serverMessageId FROM order_messages WHERE orderId = :orderId AND serverMessageId IS NOT NULL")
    suspend fun getSyncedMessageIds(orderId: Long): List<Long>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMessage(message: OrderMessageEntity)
}

@Dao
interface NotificationDao {
    @Query("SELECT * FROM notifications WHERE userPhone = :phone OR userPhone = 'ALL' ORDER BY createdAtMs DESC")
    fun observeNotifications(phone: String): Flow<List<NotificationEntity>>

    @Query("SELECT COUNT(*) FROM notifications WHERE (userPhone = :phone OR userPhone = 'ALL') AND isRead = 0")
    fun observeUnreadCount(phone: String): Flow<Int>

    @Query("SELECT serverNotificationId FROM notifications WHERE serverNotificationId IS NOT NULL")
    suspend fun getSyncedNotificationIds(): List<Long>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNotification(notification: NotificationEntity)

    @Query("UPDATE notifications SET isRead = 1 WHERE userPhone = :phone OR userPhone = 'ALL'")
    suspend fun markAllRead(phone: String)

    @Query("UPDATE notifications SET isRead = 1 WHERE id = :id")
    suspend fun markRead(id: Long)
}

@Dao
interface CatalogCacheDao {
    @Query("SELECT * FROM catalog_cache WHERE id = 1 LIMIT 1")
    fun observeCatalog(): Flow<CatalogCacheEntity?>

    @Query("SELECT * FROM catalog_cache WHERE id = 1 LIMIT 1")
    suspend fun getCatalog(): CatalogCacheEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveCatalog(cache: CatalogCacheEntity)
}
