import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../theme/app_colors.dart';

/// The Otlobly (اطلبلي) logo: a tomato tile holding a cream chat bubble
/// with the letter "ا" in it.
class BrandMark extends StatelessWidget {
  final double size;

  const BrandMark({super.key, this.size = 56});

  static const _cream = Color(0xFFFFF7EC);

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final bubbleRadius = Radius.circular(size * 0.2);

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: c.primary,
        borderRadius: BorderRadius.circular(size * 0.27),
      ),
      alignment: Alignment.center,
      child: Container(
        width: size * 0.58,
        height: size * 0.5,
        decoration: BoxDecoration(
          color: _cream,
          borderRadius: BorderRadius.only(
            topLeft: bubbleRadius,
            topRight: bubbleRadius,
            bottomRight: bubbleRadius,
            bottomLeft: Radius.circular(size * 0.05),
          ),
        ),
        alignment: Alignment.center,
        child: Text(
          'ا',
          textDirection: TextDirection.rtl,
          style: GoogleFonts.readexPro(
            fontSize: size * 0.32,
            fontWeight: FontWeight.w700,
            color: c.primary,
            height: 1,
          ),
        ),
      ),
    );
  }
}
