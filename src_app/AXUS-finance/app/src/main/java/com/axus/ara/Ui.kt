package com.axus.ara

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale

/** Palette inspirée de Grok : noir profond, cartes gris très foncé, texte blanc, vert pour les gains. */
object C {
    val bg = Color(0xFF000000)
    val surface = Color(0xFF0E0E0F)
    val surface2 = Color(0xFF1A1A1C)
    val line = Color(0xFF2A2A2D)
    val text = Color(0xFFFFFFFF)
    val dim = Color(0xFF8E8E93)
    val green = Color(0xFF4ADE80)
    val red = Color(0xFFF87171)
    val amber = Color(0xFFFBBF24)
}

fun money(v: Double): String = "\$" + String.format(Locale.US, "%.3f", v)

@Composable
fun AraTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            background = C.bg, surface = C.surface, onSurface = C.text, onBackground = C.text,
            primary = C.text, onPrimary = Color.Black, secondary = C.dim, outline = C.line
        ),
        content = content
    )
}

@Composable
fun Panel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(24.dp)
    Column(
        modifier.fillMaxWidth().clip(shape).background(C.surface).border(1.dp, C.line, shape).padding(18.dp),
        content = content
    )
}

@Composable
fun Dot(ok: Boolean?) {
    val c = when (ok) { true -> C.green; false -> C.red; null -> C.line }
    Box(Modifier.size(9.dp).clip(CircleShape).background(c))
}

@Composable
fun Pill(
    label: String,
    modifier: Modifier = Modifier,
    filled: Boolean = false,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    val shape = RoundedCornerShape(50)
    Box(
        modifier
            .alpha(if (enabled) 1f else 0.4f)
            .clip(shape)
            .background(if (filled) C.text else C.surface2)
            .border(1.dp, if (filled) C.text else C.line, shape)
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 11.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            label,
            color = if (filled) Color.Black else C.text,
            fontSize = 14.sp,
            fontWeight = FontWeight.Medium,
            maxLines = 1
        )
    }
}
