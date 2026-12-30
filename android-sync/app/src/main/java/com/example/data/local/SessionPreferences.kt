package com.example.data.local

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.example.data.model.ThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

const val DEFAULT_ADMIN_SERVER_URL = "https://ais-pre-rj5wlhd4t32n7irw7zsp4n-36753083416.europe-west2.run.app"

private val Context.arsamDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "kafinet_arsam_prefs"
)

data class SessionState(
    val currentPhone: String? = null,
    val isGuest: Boolean = false,
    val guestGender: String = "male",
    val themeMode: ThemeMode = ThemeMode.SYSTEM,
    val notificationsEnabled: Boolean = true,
    val adminServerUrl: String = DEFAULT_ADMIN_SERVER_URL,
    val lastCatalogSyncMs: Long = 0L,
) {
    val isLoggedIn: Boolean get() = !currentPhone.isNullOrBlank()
    val canAccessApp: Boolean get() = isLoggedIn || isGuest
}

class SessionPreferences(private val context: Context) {
    private object Keys {
        val CURRENT_PHONE = stringPreferencesKey("current_phone")
        val IS_GUEST = booleanPreferencesKey("is_guest")
        val GUEST_GENDER = stringPreferencesKey("guest_gender")
        val THEME_MODE = stringPreferencesKey("theme_mode")
        val NOTIFICATIONS_ENABLED = booleanPreferencesKey("notifications_enabled")
        val ADMIN_SERVER_URL = stringPreferencesKey("admin_server_url")
        val LAST_CATALOG_SYNC = longPreferencesKey("last_catalog_sync")
    }

    val sessionFlow: Flow<SessionState> = context.arsamDataStore.data.map { prefs ->
        val savedUrl = prefs[Keys.ADMIN_SERVER_URL]?.trim().orEmpty()
        val resolvedUrl = if (savedUrl.isBlank() || savedUrl == "http://10.0.2.2:3001") {
            DEFAULT_ADMIN_SERVER_URL
        } else {
            savedUrl
        }
        SessionState(
            currentPhone = prefs[Keys.CURRENT_PHONE],
            isGuest = prefs[Keys.IS_GUEST] ?: false,
            guestGender = prefs[Keys.GUEST_GENDER] ?: "male",
            themeMode = ThemeMode.fromKey(prefs[Keys.THEME_MODE]),
            notificationsEnabled = prefs[Keys.NOTIFICATIONS_ENABLED] ?: true,
            adminServerUrl = resolvedUrl,
            lastCatalogSyncMs = prefs[Keys.LAST_CATALOG_SYNC] ?: 0L,
        )
    }

    suspend fun saveLoggedInUser(phone: String) {
        context.arsamDataStore.edit { prefs ->
            prefs[Keys.CURRENT_PHONE] = phone
            prefs[Keys.IS_GUEST] = false
        }
    }

    suspend fun enterGuestMode() {
        context.arsamDataStore.edit { prefs ->
            prefs.remove(Keys.CURRENT_PHONE)
            prefs[Keys.IS_GUEST] = true
        }
    }

    suspend fun setGuestGender(gender: String) {
        context.arsamDataStore.edit { prefs ->
            prefs[Keys.GUEST_GENDER] = gender
        }
    }

    suspend fun clearSession() {
        context.arsamDataStore.edit { prefs ->
            prefs.remove(Keys.CURRENT_PHONE)
            prefs[Keys.IS_GUEST] = false
        }
    }

    suspend fun setThemeMode(mode: ThemeMode) {
        context.arsamDataStore.edit { prefs ->
            prefs[Keys.THEME_MODE] = mode.key
        }
    }

    suspend fun setNotificationsEnabled(enabled: Boolean) {
        context.arsamDataStore.edit { prefs ->
            prefs[Keys.NOTIFICATIONS_ENABLED] = enabled
        }
    }

    suspend fun setAdminServerUrl(url: String) {
        context.arsamDataStore.edit { prefs ->
            prefs[Keys.ADMIN_SERVER_URL] = url.trim()
        }
    }

    suspend fun setLastCatalogSyncMs(ts: Long) {
        context.arsamDataStore.edit { prefs ->
            prefs[Keys.LAST_CATALOG_SYNC] = ts
        }
    }
}
