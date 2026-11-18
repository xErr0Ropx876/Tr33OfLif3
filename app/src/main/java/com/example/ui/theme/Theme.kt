package com.example.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

private val LightColorScheme = lightColorScheme(
    primary = TolCoral,
    onPrimary = TolInk,
    primaryContainer = TolButter,
    onPrimaryContainer = TolInk,
    secondary = TolMint,
    onSecondary = TolInk,
    secondaryContainer = TolPeach,
    onSecondaryContainer = TolInk,
    tertiary = TolLavender,
    onTertiary = TolInk,
    background = TolCream,
    onBackground = TolInk,
    surface = TolCream,
    onSurface = TolInk,
    surfaceVariant = TolButter,
    onSurfaceVariant = TolInk,
    outline = TolInk
)

private val DarkColorScheme = darkColorScheme(
    primary = TolCoral,
    onPrimary = TolInk,
    primaryContainer = TolDarkCard,
    onPrimaryContainer = TolPink,
    secondary = TolMint,
    onSecondary = TolDarkBackground,
    secondaryContainer = TolDarkCard,
    onSecondaryContainer = TolPeach,
    tertiary = TolLavender,
    onTertiary = TolInk,
    background = TolDarkBackground,
    onBackground = TolDarkInk,
    surface = TolDarkSurface,
    onSurface = TolDarkInk,
    surfaceVariant = TolDarkCard,
    onSurfaceVariant = TolDarkInk,
    outline = TolDarkBorder
)

@Composable
fun TreeOfLifeTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            (view.context as? Activity)?.window?.let { window ->
                window.statusBarColor = colorScheme.background.toArgb()
                WindowCompat.getInsetsController(window, view).isAppearanceLightStatusBars = !darkTheme
            }
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}
