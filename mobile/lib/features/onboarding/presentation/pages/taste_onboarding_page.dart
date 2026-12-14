import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/di/injection.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../chat/data/chat_repository.dart';
import '../../../../core/l10n/lang_cubit.dart';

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
          for (final w in anchor.split(RegExp(r'[^\p{L}\p{N}]+', unicode: true))) {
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
          SnackBar(content: Text(context.tr('معرفناش نحفظ إجاباتك. جرب تاني أو اضغط تخطي.', "We couldn't save your answers. Try again or tap Skip."))),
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
                alignment: AlignmentDirectional.centerEnd,
                child: TextButton(
                  onPressed: _saving ? null : () => _finish(skip: true),
                  child: Text(context.tr('تخطي، هتعرفني بعدين', "Skip, you'll get to know me later")),
                ),
              ),
              const SizedBox(height: 12),
              Text(context.tr('عايزين نعرف ذوقك', 'Tell us your taste'), style: theme.textTheme.headlineSmall),
              const SizedBox(height: 8),
              Text(context.tr('سؤال ${_step + 1} من 4', 'Question ${_step + 1} of 4'), style: theme.textTheme.bodySmall),
              const SizedBox(height: 32),
              Expanded(child: _buildStep(theme, c)),
              FilledButton(
                onPressed: _saving ? null : _next,
                child: Text(_saving ? context.tr('بنحفظ…', 'Saving…') : (_step == 3 ? context.tr('يلا نطلب', "Let's order") : context.tr('التالي', 'Next'))),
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
          context.tr('لو جعان جدًا دلوقتي، إيه أول أكلة تيجي في بالك؟', "If you were really hungry now, what's the first dish that comes to mind?"),
          _anchor,
          context.tr('مثلًا: كشري، برجر، كفتة…', 'For example: koshary, burger, kofta…'),
        );
      case 1:
        return _field(
          context.tr('في أكل مبتاكلوش خالص؟', "Anything you never eat?"),
          _avoid,
          context.tr('مثلًا: فراخ، جمبري…', 'For example: chicken, shrimp…'),
        );
      case 2:
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              context.tr('لما تكون تعبان، بتحب أكل متعود عليه ولا حاجة جديدة؟', "When you're tired, do you like something familiar or something new?"),
              style: theme.textTheme.titleMedium,
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: Text(context.tr('المتعود عليه', 'Familiar')),
                  selected: _style == 'comfort',
                  onSelected: (_) => setState(() => _style = 'comfort'),
                ),
                ChoiceChip(
                  label: Text(context.tr('حاجة جديدة', 'Something new')),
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
            Text(context.tr('ميزانيتك للوجبة عادة كام؟', 'How much do you usually spend on a meal?'), style: theme.textTheme.titleMedium),
            const SizedBox(height: 16),
            Wrap(
              spacing: 8,
              children: [
                // EGP: the ranker compares this against menu prices.
                for (final b in ['150', '300', '500'])
                  ChoiceChip(
                    label: Text(context.tr('أقل من $b جنيه', 'Under EGP $b')),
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
