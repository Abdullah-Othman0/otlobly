import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../../../core/l10n/lang_cubit.dart';
import '../../../../core/theme/app_colors.dart';

/// Shown while the bot's reply is on its way: a short "thinking" line first,
/// then a bubble with three dots bouncing like someone typing. The real reply
/// replaces it when it lands.
class TypingIndicator extends StatefulWidget {
  /// How long the "thinking" line stays before the dots start.
  final Duration thinkingFor;

  const TypingIndicator({
    super.key,
    this.thinkingFor = const Duration(milliseconds: 1200),
  });

  @override
  State<TypingIndicator> createState() => _TypingIndicatorState();
}

class _TypingIndicatorState extends State<TypingIndicator>
    with SingleTickerProviderStateMixin {
  late final AnimationController _anim = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1200),
  )..repeat();
  Timer? _timer;
  bool _typing = false;

  @override
  void initState() {
    super.initState();
    _timer = Timer(widget.thinkingFor, () {
      if (mounted) setState(() => _typing = true);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _anim.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    return Padding(
      padding: const EdgeInsetsDirectional.only(top: 10, bottom: 2, start: 16, end: 56),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          CircleAvatar(
            radius: 12,
            backgroundColor: c.primaryContainer,
            child: Icon(Icons.restaurant_menu, size: 13, color: c.primary),
          ),
          const SizedBox(width: 8),
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 250),
            child: _typing ? _dots(c) : _thinking(context, c),
          ),
        ],
      ),
    );
  }

  Widget _thinking(BuildContext context, AppColors c) {
    return FadeTransition(
      key: const ValueKey('thinking'),
      opacity: Tween(begin: 0.45, end: 1.0).animate(
        CurvedAnimation(parent: _anim, curve: const _PingPong()),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Text(
          context.tr('بيفكر…', 'Thinking…'),
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: c.onSurfaceVariant,
                fontStyle: FontStyle.italic,
              ),
        ),
      ),
    );
  }

  Widget _dots(AppColors c) {
    return Container(
      key: const ValueKey('dots'),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: const BorderRadiusDirectional.only(
          topStart: Radius.circular(18),
          topEnd: Radius.circular(18),
          bottomEnd: Radius.circular(18),
          bottomStart: Radius.circular(4),
        ),
      ),
      child: AnimatedBuilder(
        animation: _anim,
        builder: (context, _) => Row(
          mainAxisSize: MainAxisSize.min,
          children: List.generate(3, (i) {
            // Each dot rises in turn, a third of a cycle after the last.
            final t = (_anim.value - i * 0.18) % 1.0;
            final lift = t < 0.4 ? math.sin(t / 0.4 * math.pi) : 0.0;
            return Padding(
              padding: EdgeInsetsDirectional.only(end: i < 2 ? 5 : 0),
              child: Transform.translate(
                offset: Offset(0, -4 * lift),
                child: Container(
                  width: 7,
                  height: 7,
                  decoration: BoxDecoration(
                    color: c.onSurfaceVariant.withValues(alpha: 0.4 + 0.5 * lift),
                    shape: BoxShape.circle,
                  ),
                ),
              ),
            );
          }),
        ),
      ),
    );
  }
}

/// 0 → 1 → 0 over one cycle, for a gentle pulse.
class _PingPong extends Curve {
  const _PingPong();

  @override
  double transformInternal(double t) => t < 0.5 ? t * 2 : (1 - t) * 2;
}
