import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/l10n/lang_cubit.dart';

class ContactSupportPage extends StatefulWidget {
  const ContactSupportPage({super.key});

  @override
  State<ContactSupportPage> createState() => _ContactSupportPageState();
}

class _ContactSupportPageState extends State<ContactSupportPage> {
  final TextEditingController _messageController = TextEditingController();
  String _selectedTopic = 'General Inquiry';
  bool _isSubmitting = false;

  final List<String> _topics = [
    'General Inquiry',
    'Order Issue',
    'Refund Request',
    'Technical Problem',
    'Restaurant Feedback',
    'Driver Feedback',
    'Account & Billing',
    'Other',
  ];

  static String _topicLabel(String topic) => switch (topic) {
        'General Inquiry' => tr('استفسار عام', 'General inquiry'),
        'Order Issue' => tr('مشكلة في طلب', 'Order issue'),
        'Refund Request' => tr('استرجاع فلوس', 'Refund request'),
        'Technical Problem' => tr('مشكلة في الأبلكيشن', 'Technical problem'),
        'Restaurant Feedback' => tr('رأيك في مطعم', 'Restaurant feedback'),
        'Driver Feedback' => tr('رأيك في الطيار', 'Rider feedback'),
        'Account & Billing' => tr('الحساب والفلوس', 'Account & billing'),
        _ => tr('حاجة تانية', 'Other'),
      };

  @override
  void dispose() {
    _messageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Scaffold(
      backgroundColor: c.background,
      appBar: AppBar(
        title: Text(
          context.tr('كلمنا', 'Contact support'),
          style: theme.textTheme.headlineMedium?.copyWith(
            fontWeight: FontWeight.w500,
            color: c.onBackground,
          ),
        ),
        backgroundColor: c.background,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          onPressed: () => context.pop(),
          icon: Icon(Icons.arrow_back_ios_new_rounded, color: c.onSurface, size: 18),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              context.tr('مساعدة سريعة', 'Quick help'),
              style: theme.textTheme.titleLarge?.copyWith(
                color: c.onBackground,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: _QuickActionCard(
                    icon: Icons.chat_rounded,
                    title: context.tr('شات مباشر', 'Live chat'),
                    subtitle: context.tr('اتكلم مع حد دلوقتي', 'Chat with an agent now'),
                    color: c.primary,
                    onTap: () => _startLiveChat(),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _QuickActionCard(
                    icon: Icons.phone_rounded,
                    title: context.tr('كلمنا تليفون', 'Call us'),
                    subtitle: '1-800-CULINARE',
                    color: c.secondary,
                    onTap: () => _makeCall(),
                  ),
                ),
              ],
            ).animate().fadeIn(duration: 350.ms).slideY(begin: 0.12, end: 0),

            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: _QuickActionCard(
                    icon: Icons.email_rounded,
                    title: context.tr('ابعتلنا إيميل', 'Email support'),
                    subtitle: 'support@otlobly.app',
                    color: c.tertiary,
                    onTap: () => _sendEmail(),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _QuickActionCard(
                    icon: Icons.help_outline_rounded,
                    title: context.tr('المساعدة', 'Help Center'),
                    subtitle: context.tr('الأسئلة الشائعة', 'Browse FAQs'),
                    color: c.primary,
                    onTap: () => context.push('/help'),
                  ),
                ),
              ],
            ).animate().fadeIn(duration: 350.ms, delay: 100.ms).slideY(begin: 0.12, end: 0),

            const SizedBox(height: 36),

            Text(
              context.tr('ابعت طلب', 'Submit a request'),
              style: theme.textTheme.titleLarge?.copyWith(
                color: c.onBackground,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 16),

            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: c.surface,
                borderRadius: BorderRadius.circular(20),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.tr('الموضوع عن إيه؟', "What's this about?"),
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: c.onSurfaceVariant,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: _topics.map((topic) {
                      final isSelected = topic == _selectedTopic;
                      return FilterChip(
                        label: Text(_topicLabel(topic)),
                        selected: isSelected,
                        onSelected: (_) => setState(() => _selectedTopic = topic),
                        backgroundColor: c.surfaceVariant,
                        selectedColor: c.primaryContainer,
                        labelStyle: theme.textTheme.labelMedium?.copyWith(
                          color: isSelected ? c.primary : c.onSurfaceVariant,
                          fontWeight: FontWeight.w500,
                        ),
                        side: BorderSide.none,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(9999),
                        ),
                      );
                    }).toList(),
                  ),
                ],
              ),
            ).animate().fadeIn(duration: 350.ms, delay: 200.ms).slideY(begin: 0.12, end: 0),

            const SizedBox(height: 16),

            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: c.surface,
                borderRadius: BorderRadius.circular(20),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.tr('احكيلنا المشكلة', 'Describe your issue'),
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: c.onSurfaceVariant,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _messageController,
                    maxLines: 6,
                    decoration: InputDecoration(
                      hintText: context.tr(
                        'اكتب أكبر قدر من التفاصيل…\n\n• رقم الطلب (لو في)\n• إيه اللي حصل\n• حصل امتى\n• أي صور أو تفاصيل',
                        'Please give as much detail as possible…\n\n• Order number (if any)\n• What happened\n• When it happened\n• Any screenshots or details',
                      ),
                      hintStyle: theme.textTheme.bodyMedium?.copyWith(
                        color: c.onSurfaceVariant.withValues(alpha: 0.5),
                      ),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(14),
                        borderSide: BorderSide.none,
                      ),
                      filled: true,
                      fillColor: c.surfaceVariant,
                      contentPadding: const EdgeInsets.all(16),
                    ),
                  ),
                ],
              ),
            ).animate().fadeIn(duration: 350.ms, delay: 300.ms).slideY(begin: 0.12, end: 0),

            const SizedBox(height: 16),

            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: c.surface,
                borderRadius: BorderRadius.circular(20),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.tr('مرفقات (اختياري)', 'Attachments (optional)'),
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: c.onSurfaceVariant,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      _AttachmentButton(
                        icon: Icons.photo_library_rounded,
                        label: context.tr('الصور', 'Gallery'),
                        onTap: () {},
                      ),
                      const SizedBox(width: 12),
                      _AttachmentButton(
                        icon: Icons.camera_alt_rounded,
                        label: context.tr('الكاميرا', 'Camera'),
                        onTap: () {},
                      ),
                      const SizedBox(width: 12),
                      _AttachmentButton(
                        icon: Icons.insert_drive_file_rounded,
                        label: context.tr('الملفات', 'Files'),
                        onTap: () {},
                      ),
                    ],
                  ),
                ],
              ),
            ).animate().fadeIn(duration: 350.ms, delay: 400.ms).slideY(begin: 0.12, end: 0),

            const SizedBox(height: 28),

            SizedBox(
              width: double.infinity,
              height: 52,
              child: FilledButton(
                onPressed: _isSubmitting ? null : _submitRequest,
                style: FilledButton.styleFrom(
                  backgroundColor: c.primary,
                  foregroundColor: c.onPrimary,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                child: _isSubmitting
                    ? SizedBox(
                        width: 22,
                        height: 22,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          valueColor: AlwaysStoppedAnimation<Color>(c.onPrimary),
                        ),
                      )
                    : Text(
                        context.tr('ابعت الطلب', 'Submit request'),
                        style: theme.textTheme.labelLarge,
                      ),
              ),
            ).animate().fadeIn(duration: 350.ms, delay: 500.ms).slideY(begin: 0.12, end: 0),

            const SizedBox(height: 24),

            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: c.primaryContainer,
                borderRadius: BorderRadius.circular(20),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: c.primary,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Icon(
                      Icons.access_time_rounded,
                      color: c.onPrimary,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.tr('وقت الرد', 'Response time'),
                          style: theme.textTheme.labelMedium?.copyWith(
                            color: c.onPrimaryContainer,
                          ),
                        ),
                        Text(
                          context.tr('الشات: أقل من دقيقتين  \u2022  الإيميل: أقل من 4 ساعات', 'Live chat: < 2 min  \u2022  Email: < 4 hours'),
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: c.primary,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ).animate().fadeIn(duration: 350.ms, delay: 600.ms).slideY(begin: 0.12, end: 0),

            const SizedBox(height: 32),
          ],
        ),
      ),
    );
  }

  void _startLiveChat() {
    final c = AppColors.of(context);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(context.tr('بنوصلك بحد من الدعم…', 'Connecting you to a support agent…')),
        behavior: SnackBarBehavior.floating,
        backgroundColor: c.primary,
      ),
    );
  }

  void _makeCall() {
    final c = AppColors.of(context);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(context.tr('بنفتح الاتصال…', 'Opening phone dialer…')),
        behavior: SnackBarBehavior.floating,
        backgroundColor: c.primary,
      ),
    );
  }

  void _sendEmail() {
    final c = AppColors.of(context);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(context.tr('بنفتح الإيميل…', 'Opening email client…')),
        behavior: SnackBarBehavior.floating,
        backgroundColor: c.primary,
      ),
    );
  }

  void _submitRequest() async {
    if (_messageController.text.trim().isEmpty) {
      final c = AppColors.of(context);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(context.tr('احكيلنا المشكلة الأول', 'Please describe your issue')),
          behavior: SnackBarBehavior.floating,
          backgroundColor: c.error,
        ),
      );
      return;
    }

    setState(() => _isSubmitting = true);
    await Future.delayed(const Duration(seconds: 2));

    if (mounted) {
      setState(() => _isSubmitting = false);
      _showSuccessDialog();
    }
  }

  void _showSuccessDialog() {
    final c = AppColors.of(context);

    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) => AlertDialog(
        backgroundColor: c.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 64,
              height: 64,
              decoration: BoxDecoration(
                color: c.primaryContainer,
                shape: BoxShape.circle,
              ),
              child: Icon(
                Icons.check_circle_rounded,
                size: 32,
                color: c.primary,
              ),
            ),
            const SizedBox(height: 24),
            Text(
              context.tr('طلبك وصل', 'Request submitted'),
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w500,
                    color: c.onBackground,
                  ),
            ),
            const SizedBox(height: 12),
            Text(
              context.tr('استلمنا طلبك وهنرد عليك خلال 4 ساعات على الإيميل، وهيوصلك إيميل تأكيد برقم التذكرة.', "We've received your request and will reply within 4 hours by email. You'll get a confirmation email with your ticket number."),
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: c.onSurfaceVariant,
                    height: 1.6,
                  ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 28),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: () {
                  Navigator.of(context).pop();
                  context.pop();
                },
                style: FilledButton.styleFrom(
                  backgroundColor: c.primary,
                  foregroundColor: c.onPrimary,
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                child: Text(context.tr('تمام', 'Done')),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _QuickActionCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final Color color;
  final VoidCallback onTap;

  const _QuickActionCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(20),
          ),
          child: Column(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.08),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(icon, color: color, size: 22),
              ),
              const SizedBox(height: 14),
              Text(
                title,
                style: theme.textTheme.titleMedium?.copyWith(
                  color: c.onBackground,
                  fontWeight: FontWeight.w500,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 4),
              Text(
                subtitle,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: c.onSurfaceVariant,
                ),
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AttachmentButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  const _AttachmentButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Expanded(
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(14),
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 16),
            decoration: BoxDecoration(
              color: c.surfaceVariant,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              children: [
                Icon(icon, color: c.onSurfaceVariant, size: 20),
                const SizedBox(height: 8),
                Text(
                  label,
                  style: theme.textTheme.labelMedium?.copyWith(
                    color: c.onSurfaceVariant,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
