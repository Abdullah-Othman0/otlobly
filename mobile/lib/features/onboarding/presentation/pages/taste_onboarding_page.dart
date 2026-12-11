import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/di/injection.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../chat/data/chat_repository.dart';

/// Plan §5: 4 short taste questions → conversation_memory + taste_tags.
class TasteOnboardingPage extends StatefulWidget {
  const TasteOnboardingPage({super.key});

  static const prefsKey = 'taste_onboarding_done';

  @override
  State<TasteOnboardingPage> createState() => _TasteOnboardingPageState();
}

class _TasteOnboardingPageState extends State<TasteOnboardingPage> {
  int _step = 0;
  final _anchor = TextEditingController();
  final _avoid = TextEditingController();
  String? _style;
  String? _budget;
  bool _saving = false;

  @override
  void dispose() {
    _anchor.dispose();
    _avoid.dispose();
    super.dispose();
  }

  Future<void> _finish({bool skip = false}) async {
    setState(() => _saving = true);
    try {
      if (!skip) {
        final tags = <String>[];
        final anchor = _anchor.text.trim().toLowerCase();
        if (anchor.isNotEmpty) {
          for (final w in anchor.split(RegExp(r'\W+'))) {
            if (w.length > 2) tags.add(w);
          }
        }
        if (_style != null) tags.add(_style!);
        await sl<ChatRepository>().writeOnboarding(
          tags: tags,
          avoid: _avoid.text.trim().isEmpty ? null : _avoid.text.trim(),
          budget: _budget,
          style: _style,
        );
      }
      await sl<SharedPreferences>().setBool(TasteOnboardingPage.prefsKey, true);
      if (mounted) context.go('/chat');
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString())),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _next() {
    if (_step < 3) {
      setState(() => _step++);
    } else {
      _finish();
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(context);
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: c.background,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: _saving ? null : () => _finish(skip: true),
                  child: const Text('Skip — figure me out later'),
                ),
              ),
              const SizedBox(height: 12),
              Text('Otlobly wants to know you', style: theme.textTheme.headlineSmall),
              const SizedBox(height: 8),
              Text('Step ${_step + 1} of 4', style: theme.textTheme.bodySmall),
              const SizedBox(height: 32),
              Expanded(child: _buildStep(theme, c)),
              FilledButton(
                onPressed: _saving ? null : _next,
                child: Text(_saving ? 'Saving…' : (_step == 3 ? 'Start chatting' : 'Next')),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildStep(ThemeData theme, AppColors c) {
    switch (_step) {
      case 0:
        return _field(
          'If you were starving right now — what\'s the first thing that comes to mind?',
          _anchor,
          'e.g. burger, spicy noodles…',
        );
      case 1:
        return _field(
          'Anything you just don\'t eat, no matter what?',
          _avoid,
          'e.g. chicken, shellfish…',
        );
      case 2:
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Stressed or tired — familiar food, or something new?',
              style: theme.textTheme.titleMedium,
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: const Text('Familiar'),
                  selected: _style == 'comfort',
                  onSelected: (_) => setState(() => _style = 'comfort'),
                ),
                ChoiceChip(
                  label: const Text('Something new'),
                  selected: _style == 'adventurous',
                  onSelected: (_) => setState(() => _style = 'adventurous'),
                ),
              ],
            ),
          ],
        );
      default:
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Usual budget for a meal?', style: theme.textTheme.titleMedium),
            const SizedBox(height: 16),
            Wrap(
              spacing: 8,
              children: [
                // EGP: the ranker compares this against menu prices.
                for (final b in ['150', '300', '500'])
                  ChoiceChip(
                    label: Text('Under EGP $b'),
                    selected: _budget == b,
                    onSelected: (_) => setState(() => _budget = b),
                  ),
              ],
            ),
          ],
        );
    }
  }

  Widget _field(String q, TextEditingController ctrl, String hint) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(q, style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 16),
        TextField(
          controller: ctrl,
          decoration: InputDecoration(hintText: hint),
          textInputAction: TextInputAction.done,
          onSubmitted: (_) => _next(),
        ),
      ],
    );
  }
}
