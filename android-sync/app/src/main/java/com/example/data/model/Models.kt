package com.example.data.model

import androidx.compose.ui.graphics.Color
import com.example.ui.theme.ArsamAmber
import com.example.ui.theme.ArsamBlue
import com.example.ui.theme.ArsamMint
import com.example.ui.theme.ArsamPurple
import com.example.ui.theme.ArsamRose

enum class ThemeMode(val key: String, val labelFa: String) {
    SYSTEM("system", "سیستم"),
    LIGHT("light", "روشن"),
    DARK("dark", "تاریک");

    companion object {
        fun fromKey(key: String?): ThemeMode = entries.find { it.key == key } ?: SYSTEM
    }
}

enum class OrderStatus(
    val code: String,
    val labelFa: String,
    val stepIndex: Int,
    val color: Color,
) {
    PENDING("pending", "در انتظار بررسی", 0, ArsamAmber),
    REVIEWING("reviewing", "در حال بررسی مدارک", 1, ArsamBlue),
    IN_PROGRESS("in_progress", "در حال انجام", 2, ArsamPurple),
    COMPLETED("completed", "تکمیل‌شده", 3, ArsamMint),
    FAILED("failed", "ناموفق", -1, ArsamRose),
    CANCELLED("cancelled", "لغو شده", -1, ArsamRose);

    companion object {
        fun fromCode(code: String): OrderStatus = entries.find { it.code == code } ?: PENDING
    }
}

data class ChatMessage(
    val id: String,
    val isUser: Boolean,
    val text: String,
    val timestampMs: Long = System.currentTimeMillis(),
    val suggestedServiceId: String? = null,
)

data class AuthState(
    val step: AuthStep = AuthStep.PHONE_INPUT,
    val phoneInput: String = "",
    val normalizedPhone: String = "",
    val isExistingUser: Boolean = false,
    val otpInput: String = "",
    val isLoading: Boolean = false,
    val resendSecondsLeft: Int = 0,
    val statusMessage: String? = null,
    val errorMessage: String? = null,
    val infoBanner: String? = null,
)

enum class AuthStep {
    PHONE_INPUT,
    OTP_VERIFY,
    REGISTER_PROFILE,
}
