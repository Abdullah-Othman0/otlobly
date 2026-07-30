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

  static const light = AppColors(
    primary: Color(0xFF1B3329),
    primaryLight: Color(0xFF2D4A3C),
    primaryContainer: Color(0xFFE8EDE9),
    onPrimary: Color(0xFFFFFFFF),
    onPrimaryContainer: Color(0xFF0D1A14),
    secondary: Color(0xFF9C8B73),
    secondaryContainer: Color(0xFFF0EDE8),
    onSecondary: Color(0xFFFFFFFF),
    onSecondaryContainer: Color(0xFF2C2318),
    tertiary: Color(0xFF5C4A3A),
    tertiaryContainer: Color(0xFFEDE8E3),
    onTertiary: Color(0xFFFFFFFF),
    onTertiaryContainer: Color(0xFF1A120C),
    background: Color(0xFFF7F6F3),
    surface: Color(0xFFFFFFFF),
    surfaceVariant: Color(0xFFF0EFEB),
    surfaceContainerHighest: Color(0xFFEAE9E5),
    surfaceDim: Color(0xFFE2E1DD),
    surfaceBright: Color(0xFFF7F6F3),
    onBackground: Color(0xFF1A1A1A),
    onSurface: Color(0xFF1A1A1A),
    onSurfaceVariant: Color(0xFF8A8A82),
    textMuted: Color(0xFF6B6B66),
    outline: Color(0xFFD4D3CF),
    outlineVariant: Color(0xFFEAE9E5),
    error: Color(0xFFC53030),
    errorContainer: Color(0xFFFDE8E8),
    onError: Color(0xFFFFFFFF),
    onErrorContainer: Color(0xFF7B1D1D),
    inverseSurface: Color(0xFF2C2C2A),
    inverseOnSurface: Color(0xFFF1F0ED),
    inversePrimary: Color(0xFFB5D4C2),
    shadow: Color(0x08000000),
    scrim: Color(0x80000000),
  );

  static const dark = AppColors(
    primary: Color(0xFF6FB88E),
    primaryLight: Color(0xFF8FD0A9),
    primaryContainer: Color(0xFF1B3B2D),
    onPrimary: Color(0xFF0A1F16),
    onPrimaryContainer: Color(0xFFD4F0E0),
    secondary: Color(0xFFC4B39A),
    secondaryContainer: Color(0xFF3D3225),
    onSecondary: Color(0xFF1F180F),
    onSecondaryContainer: Color(0xFFF0EDE8),
    tertiary: Color(0xFFA89282),
    tertiaryContainer: Color(0xFF3D2E22),
    onTertiary: Color(0xFF1A120C),
    onTertiaryContainer: Color(0xFFEDE8E3),
    background: Color(0xFF121212),
    surface: Color(0xFF1E1E1E),
    surfaceVariant: Color(0xFF2A2A2A),
    surfaceContainerHighest: Color(0xFF333333),
    surfaceDim: Color(0xFF1A1A1A),
    surfaceBright: Color(0xFF3A3A3A),
    onBackground: Color(0xFFE8E8E8),
    onSurface: Color(0xFFE8E8E8),
    onSurfaceVariant: Color(0xFF9E9E96),
    textMuted: Color(0xFF7A7A74),
    outline: Color(0xFF3D3D3D),
    outlineVariant: Color(0xFF333333),
    error: Color(0xFFEF6B6B),
    errorContainer: Color(0xFF3D1515),
    onError: Color(0xFF1A0505),
    onErrorContainer: Color(0xFFFDE8E8),
    inverseSurface: Color(0xFFE8E8E5),
    inverseOnSurface: Color(0xFF1E1E1C),
    inversePrimary: Color(0xFF1B3329),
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
