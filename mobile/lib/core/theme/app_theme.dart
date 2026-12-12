import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import 'app_colors.dart';

class AppTheme {
  static TextTheme _textTheme(AppColors c) => TextTheme(
        displayLarge: GoogleFonts.readexPro(
          fontSize: 34,
          fontWeight: FontWeight.w500,
          height: 42 / 34,
          letterSpacing: -0.03,
          color: c.onBackground,
        ),
        displayMedium: GoogleFonts.readexPro(
          fontSize: 28,
          fontWeight: FontWeight.w500,
          height: 36 / 28,
          letterSpacing: -0.03,
          color: c.onBackground,
        ),
        displaySmall: GoogleFonts.readexPro(
          fontSize: 24,
          fontWeight: FontWeight.w500,
          height: 32 / 24,
          letterSpacing: -0.02,
          color: c.onBackground,
        ),
        headlineLarge: GoogleFonts.readexPro(
          fontSize: 22,
          fontWeight: FontWeight.w500,
          height: 30 / 22,
          letterSpacing: -0.02,
          color: c.onBackground,
        ),
        headlineMedium: GoogleFonts.readexPro(
          fontSize: 20,
          fontWeight: FontWeight.w500,
          height: 28 / 20,
          letterSpacing: -0.01,
          color: c.onBackground,
        ),
        headlineSmall: GoogleFonts.readexPro(
          fontSize: 18,
          fontWeight: FontWeight.w500,
          height: 26 / 18,
          letterSpacing: -0.01,
          color: c.onBackground,
        ),
        titleLarge: GoogleFonts.readexPro(
          fontSize: 16,
          fontWeight: FontWeight.w500,
          height: 24 / 16,
          letterSpacing: 0,
          color: c.onBackground,
        ),
        titleMedium: GoogleFonts.readexPro(
          fontSize: 14,
          fontWeight: FontWeight.w500,
          height: 20 / 14,
          letterSpacing: 0,
          color: c.onBackground,
        ),
        titleSmall: GoogleFonts.readexPro(
          fontSize: 12,
          fontWeight: FontWeight.w500,
          height: 16 / 12,
          letterSpacing: 0.02,
          color: c.onBackground,
        ),
        bodyLarge: GoogleFonts.readexPro(
          fontSize: 16,
          fontWeight: FontWeight.w400,
          height: 26 / 16,
          letterSpacing: 0,
          color: c.onSurfaceVariant,
        ),
        bodyMedium: GoogleFonts.readexPro(
          fontSize: 14,
          fontWeight: FontWeight.w400,
          height: 22 / 14,
          letterSpacing: 0,
          color: c.onSurfaceVariant,
        ),
        bodySmall: GoogleFonts.readexPro(
          fontSize: 12,
          fontWeight: FontWeight.w400,
          height: 18 / 12,
          letterSpacing: 0,
          color: c.onSurfaceVariant,
        ),
        labelLarge: GoogleFonts.readexPro(
          fontSize: 14,
          fontWeight: FontWeight.w500,
          height: 20 / 14,
          letterSpacing: 0.02,
          color: c.onBackground,
        ),
        labelMedium: GoogleFonts.readexPro(
          fontSize: 12,
          fontWeight: FontWeight.w500,
          height: 16 / 12,
          letterSpacing: 0.02,
          color: c.onSurfaceVariant,
        ),
        labelSmall: GoogleFonts.readexPro(
          fontSize: 11,
          fontWeight: FontWeight.w500,
          height: 16 / 11,
          letterSpacing: 0.02,
          color: c.onSurfaceVariant,
        ),
      );

  static ThemeData _build(AppColors c, Brightness brightness) => ThemeData(
        useMaterial3: true,
        brightness: brightness,
        extensions: [c],
        colorScheme: ColorScheme(
          brightness: brightness,
          primary: c.primary,
          onPrimary: c.onPrimary,
          primaryContainer: c.primaryContainer,
          onPrimaryContainer: c.onPrimaryContainer,
          secondary: c.secondary,
          onSecondary: c.onSecondary,
          secondaryContainer: c.secondaryContainer,
          onSecondaryContainer: c.onSecondaryContainer,
          tertiary: c.tertiary,
          onTertiary: c.onTertiary,
          tertiaryContainer: c.tertiaryContainer,
          onTertiaryContainer: c.onTertiaryContainer,
          error: c.error,
          onError: c.onError,
          errorContainer: c.errorContainer,
          onErrorContainer: c.onErrorContainer,
          surface: c.surface,
          onSurface: c.onSurface,
          surfaceContainerHighest: c.surfaceVariant,
          onSurfaceVariant: c.onSurfaceVariant,
          outline: c.outline,
          outlineVariant: c.outlineVariant,
          shadow: c.shadow,
          scrim: c.scrim,
          inverseSurface: c.inverseSurface,
          onInverseSurface: c.inverseOnSurface,
          inversePrimary: c.inversePrimary,
        ),
        textTheme: _textTheme(c),
        scaffoldBackgroundColor: c.background,
        appBarTheme: AppBarTheme(
          backgroundColor: Colors.transparent,
          elevation: 0,
          scrolledUnderElevation: 0,
          surfaceTintColor: Colors.transparent,
          centerTitle: false,
          titleTextStyle: _textTheme(c).headlineSmall?.copyWith(
            color: c.onBackground,
          ),
          iconTheme: IconThemeData(
            color: c.onBackground,
            size: 22,
          ),
        ),
        cardTheme: CardThemeData(
          color: c.surface,
          elevation: 0,
          shadowColor: c.shadow,
          surfaceTintColor: Colors.transparent,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
          ),
          margin: const EdgeInsets.all(0),
        ),
        elevatedButtonTheme: ElevatedButtonThemeData(
          style: ElevatedButton.styleFrom(
            backgroundColor: c.primary,
            foregroundColor: c.onPrimary,
            elevation: 0,
            shadowColor: c.shadow,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 16),
            textStyle: _textTheme(c).labelLarge,
          ),
        ),
        filledButtonTheme: FilledButtonThemeData(
          style: FilledButton.styleFrom(
            backgroundColor: c.primary,
            foregroundColor: c.onPrimary,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 16),
            textStyle: _textTheme(c).labelLarge,
          ),
        ),
        outlinedButtonTheme: OutlinedButtonThemeData(
          style: OutlinedButton.styleFrom(
            foregroundColor: c.primary,
            side: BorderSide(color: c.outline, width: 1),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 16),
            textStyle: _textTheme(c).labelLarge,
          ),
        ),
        textButtonTheme: TextButtonThemeData(
          style: TextButton.styleFrom(
            foregroundColor: c.primary,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            textStyle: _textTheme(c).labelLarge,
          ),
        ),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: c.surface,
          contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: BorderSide(color: c.outline),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: BorderSide(color: c.outline),
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: BorderSide(color: c.primary, width: 1.5),
          ),
          errorBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: BorderSide(color: c.error, width: 1),
          ),
          focusedErrorBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: BorderSide(color: c.error, width: 1.5),
          ),
          hintStyle: _textTheme(c).bodyMedium?.copyWith(color: c.textMuted),
          labelStyle: _textTheme(c).bodyMedium?.copyWith(color: c.textMuted),
          floatingLabelStyle: _textTheme(c).bodyMedium?.copyWith(color: c.primary),
          prefixIconColor: c.textMuted,
          suffixIconColor: c.textMuted,
        ),
        chipTheme: ChipThemeData(
          backgroundColor: c.surfaceVariant,
          selectedColor: c.primaryContainer,
          disabledColor: c.surfaceVariant,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          labelStyle: _textTheme(c).labelMedium?.copyWith(color: c.onSurface),
          secondaryLabelStyle: _textTheme(c).labelMedium?.copyWith(color: c.onPrimary),
          side: BorderSide.none,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(9999),
          ),
          brightness: brightness,
        ),
        dialogTheme: DialogThemeData(
          backgroundColor: c.surface,
          surfaceTintColor: Colors.transparent,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(24),
          ),
          titleTextStyle: _textTheme(c).headlineSmall?.copyWith(color: c.onBackground),
          contentTextStyle: _textTheme(c).bodyMedium?.copyWith(color: c.onSurfaceVariant),
        ),
        bottomSheetTheme: BottomSheetThemeData(
          backgroundColor: c.surface,
          surfaceTintColor: Colors.transparent,
          shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
        ),
        dividerTheme: DividerThemeData(
          color: c.outlineVariant,
          thickness: 1,
          space: 1,
        ),
        floatingActionButtonTheme: FloatingActionButtonThemeData(
          backgroundColor: c.primary,
          foregroundColor: c.onPrimary,
          elevation: 4,
          shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(18)),
          ),
        ),
      );

  static ThemeData get light => _build(AppColors.light, Brightness.light);
  static ThemeData get dark => _build(AppColors.dark, Brightness.dark);
}
