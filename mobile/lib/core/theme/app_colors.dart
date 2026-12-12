import 'package:flutter/material.dart';

class AppColors extends ThemeExtension<AppColors> {
  final Color primary;
  final Color primaryLight;
  final Color primaryContainer;
  final Color onPrimary;
  final Color onPrimaryContainer;

  final Color secondary;
  final Color secondaryContainer;
  final Color onSecondary;
  final Color onSecondaryContainer;

  final Color tertiary;
  final Color tertiaryContainer;
  final Color onTertiary;
  final Color onTertiaryContainer;

  final Color background;
  final Color surface;
  final Color surfaceVariant;
  final Color surfaceContainerHighest;
  final Color surfaceDim;
  final Color surfaceBright;

  final Color onBackground;
  final Color onSurface;
  final Color onSurfaceVariant;
  final Color textMuted;

  final Color outline;
  final Color outlineVariant;

  final Color error;
  final Color errorContainer;
  final Color onError;
  final Color onErrorContainer;

  final Color inverseSurface;
  final Color inverseOnSurface;
  final Color inversePrimary;

  final Color shadow;
  final Color scrim;

  const AppColors({
    required this.primary,
    required this.primaryLight,
    required this.primaryContainer,
    required this.onPrimary,
    required this.onPrimaryContainer,
    required this.secondary,
    required this.secondaryContainer,
    required this.onSecondary,
    required this.onSecondaryContainer,
    required this.tertiary,
    required this.tertiaryContainer,
    required this.onTertiary,
    required this.onTertiaryContainer,
    required this.background,
    required this.surface,
    required this.surfaceVariant,
    required this.surfaceContainerHighest,
    required this.surfaceDim,
    required this.surfaceBright,
    required this.onBackground,
    required this.onSurface,
    required this.onSurfaceVariant,
    required this.textMuted,
    required this.outline,
    required this.outlineVariant,
    required this.error,
    required this.errorContainer,
    required this.onError,
    required this.onErrorContainer,
    required this.inverseSurface,
    required this.inverseOnSurface,
    required this.inversePrimary,
    required this.shadow,
    required this.scrim,
  });

  // Sufra palette: tomato red, saffron and cream.
  static const light = AppColors(
    primary: Color(0xFFE8492F),
    primaryLight: Color(0xFFF0654D),
    primaryContainer: Color(0xFFFDE3DC),
    onPrimary: Color(0xFFFFFFFF),
    onPrimaryContainer: Color(0xFF5A1A0E),
    secondary: Color(0xFFF4B23E),
    secondaryContainer: Color(0xFFFFF1DE),
    onSecondary: Color(0xFF1F1A17),
    onSecondaryContainer: Color(0xFF4A3A1A),
    tertiary: Color(0xFF4A3F38),
    tertiaryContainer: Color(0xFFF3E9DD),
    onTertiary: Color(0xFFFFFFFF),
    onTertiaryContainer: Color(0xFF1F1A17),
    background: Color(0xFFFFF7EC),
    surface: Color(0xFFFFFFFF),
    surfaceVariant: Color(0xFFFBEFE0),
    surfaceContainerHighest: Color(0xFFF4E6D4),
    surfaceDim: Color(0xFFEADBC8),
    surfaceBright: Color(0xFFFFF7EC),
    onBackground: Color(0xFF1F1A17),
    onSurface: Color(0xFF1F1A17),
    onSurfaceVariant: Color(0xFF8A7B70),
    textMuted: Color(0xFF6B5E55),
    outline: Color(0xFFE6D6C3),
    outlineVariant: Color(0xFFF1E4D3),
    error: Color(0xFFB3261E),
    errorContainer: Color(0xFFF9DEDC),
    onError: Color(0xFFFFFFFF),
    onErrorContainer: Color(0xFF601410),
    inverseSurface: Color(0xFF2A2320),
    inverseOnSurface: Color(0xFFFFF7EC),
    inversePrimary: Color(0xFFFF8A73),
    shadow: Color(0x0A1F1A17),
    scrim: Color(0x80000000),
  );

  static const dark = AppColors(
    primary: Color(0xFFFF6B4F),
    primaryLight: Color(0xFFFF8A73),
    primaryContainer: Color(0xFF5A1F12),
    onPrimary: Color(0xFF2A0A03),
    onPrimaryContainer: Color(0xFFFFDAD2),
    secondary: Color(0xFFF4B23E),
    secondaryContainer: Color(0xFF4A3510),
    onSecondary: Color(0xFF2A1C00),
    onSecondaryContainer: Color(0xFFFFE3B0),
    tertiary: Color(0xFFC9B8A8),
    tertiaryContainer: Color(0xFF3A302A),
    onTertiary: Color(0xFF1F1A17),
    onTertiaryContainer: Color(0xFFF3E9DD),
    background: Color(0xFF17120F),
    surface: Color(0xFF211A16),
    surfaceVariant: Color(0xFF2C241F),
    surfaceContainerHighest: Color(0xFF362D27),
    surfaceDim: Color(0xFF1B1512),
    surfaceBright: Color(0xFF3F352E),
    onBackground: Color(0xFFF5EBDF),
    onSurface: Color(0xFFF5EBDF),
    onSurfaceVariant: Color(0xFFA8998C),
    textMuted: Color(0xFF8A7C70),
    outline: Color(0xFF4A3F38),
    outlineVariant: Color(0xFF362D27),
    error: Color(0xFFF2B8B5),
    errorContainer: Color(0xFF601410),
    onError: Color(0xFF601410),
    onErrorContainer: Color(0xFFF9DEDC),
    inverseSurface: Color(0xFFF5EBDF),
    inverseOnSurface: Color(0xFF211A16),
    inversePrimary: Color(0xFFE8492F),
    shadow: Color(0x14000000),
    scrim: Color(0x80000000),
  );

  static AppColors of(BuildContext context) =>
      Theme.of(context).extension<AppColors>()!;

  @override
  AppColors copyWith({
    Color? primary,
    Color? primaryLight,
    Color? primaryContainer,
    Color? onPrimary,
    Color? onPrimaryContainer,
    Color? secondary,
    Color? secondaryContainer,
    Color? onSecondary,
    Color? onSecondaryContainer,
    Color? tertiary,
    Color? tertiaryContainer,
    Color? onTertiary,
    Color? onTertiaryContainer,
    Color? background,
    Color? surface,
    Color? surfaceVariant,
    Color? surfaceContainerHighest,
    Color? surfaceDim,
    Color? surfaceBright,
    Color? onBackground,
    Color? onSurface,
    Color? onSurfaceVariant,
    Color? textMuted,
    Color? outline,
    Color? outlineVariant,
    Color? error,
    Color? errorContainer,
    Color? onError,
    Color? onErrorContainer,
    Color? inverseSurface,
    Color? inverseOnSurface,
    Color? inversePrimary,
    Color? shadow,
    Color? scrim,
  }) {
    return AppColors(
      primary: primary ?? this.primary,
      primaryLight: primaryLight ?? this.primaryLight,
      primaryContainer: primaryContainer ?? this.primaryContainer,
      onPrimary: onPrimary ?? this.onPrimary,
      onPrimaryContainer: onPrimaryContainer ?? this.onPrimaryContainer,
      secondary: secondary ?? this.secondary,
      secondaryContainer: secondaryContainer ?? this.secondaryContainer,
      onSecondary: onSecondary ?? this.onSecondary,
      onSecondaryContainer: onSecondaryContainer ?? this.onSecondaryContainer,
      tertiary: tertiary ?? this.tertiary,
      tertiaryContainer: tertiaryContainer ?? this.tertiaryContainer,
      onTertiary: onTertiary ?? this.onTertiary,
      onTertiaryContainer: onTertiaryContainer ?? this.onTertiaryContainer,
      background: background ?? this.background,
      surface: surface ?? this.surface,
      surfaceVariant: surfaceVariant ?? this.surfaceVariant,
      surfaceContainerHighest: surfaceContainerHighest ?? this.surfaceContainerHighest,
      surfaceDim: surfaceDim ?? this.surfaceDim,
      surfaceBright: surfaceBright ?? this.surfaceBright,
      onBackground: onBackground ?? this.onBackground,
      onSurface: onSurface ?? this.onSurface,
      onSurfaceVariant: onSurfaceVariant ?? this.onSurfaceVariant,
      textMuted: textMuted ?? this.textMuted,
      outline: outline ?? this.outline,
      outlineVariant: outlineVariant ?? this.outlineVariant,
      error: error ?? this.error,
      errorContainer: errorContainer ?? this.errorContainer,
      onError: onError ?? this.onError,
      onErrorContainer: onErrorContainer ?? this.onErrorContainer,
      inverseSurface: inverseSurface ?? this.inverseSurface,
      inverseOnSurface: inverseOnSurface ?? this.inverseOnSurface,
      inversePrimary: inversePrimary ?? this.inversePrimary,
      shadow: shadow ?? this.shadow,
      scrim: scrim ?? this.scrim,
    );
  }

  @override
  AppColors lerp(ThemeExtension<AppColors>? other, double t) {
    if (other is! AppColors) return this;
    return AppColors(
      primary: Color.lerp(primary, other.primary, t)!,
      primaryLight: Color.lerp(primaryLight, other.primaryLight, t)!,
      primaryContainer: Color.lerp(primaryContainer, other.primaryContainer, t)!,
      onPrimary: Color.lerp(onPrimary, other.onPrimary, t)!,
      onPrimaryContainer: Color.lerp(onPrimaryContainer, other.onPrimaryContainer, t)!,
      secondary: Color.lerp(secondary, other.secondary, t)!,
      secondaryContainer: Color.lerp(secondaryContainer, other.secondaryContainer, t)!,
      onSecondary: Color.lerp(onSecondary, other.onSecondary, t)!,
      onSecondaryContainer: Color.lerp(onSecondaryContainer, other.onSecondaryContainer, t)!,
      tertiary: Color.lerp(tertiary, other.tertiary, t)!,
      tertiaryContainer: Color.lerp(tertiaryContainer, other.tertiaryContainer, t)!,
      onTertiary: Color.lerp(onTertiary, other.onTertiary, t)!,
      onTertiaryContainer: Color.lerp(onTertiaryContainer, other.onTertiaryContainer, t)!,
      background: Color.lerp(background, other.background, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surfaceVariant: Color.lerp(surfaceVariant, other.surfaceVariant, t)!,
      surfaceContainerHighest: Color.lerp(surfaceContainerHighest, other.surfaceContainerHighest, t)!,
      surfaceDim: Color.lerp(surfaceDim, other.surfaceDim, t)!,
      surfaceBright: Color.lerp(surfaceBright, other.surfaceBright, t)!,
      onBackground: Color.lerp(onBackground, other.onBackground, t)!,
      onSurface: Color.lerp(onSurface, other.onSurface, t)!,
      onSurfaceVariant: Color.lerp(onSurfaceVariant, other.onSurfaceVariant, t)!,
      textMuted: Color.lerp(textMuted, other.textMuted, t)!,
      outline: Color.lerp(outline, other.outline, t)!,
      outlineVariant: Color.lerp(outlineVariant, other.outlineVariant, t)!,
      error: Color.lerp(error, other.error, t)!,
      errorContainer: Color.lerp(errorContainer, other.errorContainer, t)!,
      onError: Color.lerp(onError, other.onError, t)!,
      onErrorContainer: Color.lerp(onErrorContainer, other.onErrorContainer, t)!,
      inverseSurface: Color.lerp(inverseSurface, other.inverseSurface, t)!,
      inverseOnSurface: Color.lerp(inverseOnSurface, other.inverseOnSurface, t)!,
      inversePrimary: Color.lerp(inversePrimary, other.inversePrimary, t)!,
      shadow: Color.lerp(shadow, other.shadow, t)!,
      scrim: Color.lerp(scrim, other.scrim, t)!,
    );
  }
}
