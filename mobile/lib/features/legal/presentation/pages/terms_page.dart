import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/l10n/lang_cubit.dart';
import '../../../../core/theme/app_colors.dart';

class TermsPage extends StatefulWidget {
  const TermsPage({super.key});

  @override
  State<TermsPage> createState() => _TermsPageState();
}

class _TermsPageState extends State<TermsPage> {
  final ScrollController _scrollController = ScrollController();
  bool _hasScrolledToBottom = false;

  List<TermSection> get _sections => [
    TermSection(
      title: tr('١. قبول الشروط', '1. Acceptance of Terms'),
      content: tr(
        'باستخدامك اطلبلي ("الخدمة")، أنت توافق على الالتزام بشروط الخدمة دي ("الشروط"). لو مش موافق على أي جزء منها، متستخدمش الخدمة.',
        'By accessing or using Otlobly ("the Service"), you agree to be bound by these Terms of Service ("Terms"). If you disagree with any part of the Terms, you may not access the Service.',
      ),
    ),
    TermSection(
      title: tr('٢. وصف الخدمة', '2. Description of Service'),
      content: tr(
        'اطلبلي منصة لطلب الأكل بتوصل المستخدمين بالمطاعم القريبة من خلال محادثة مع مساعد ذكي. إحنا بنسهّل الطلب والدفع والتوصيل من المطاعم الشريكة. إحنا مش مطعم ومش بنحضّر الأكل.',
        'Otlobly is a food ordering platform that connects users with local restaurants through an AI-powered conversational interface. We facilitate the ordering, payment, and delivery of food from partner restaurants. We are not a restaurant and do not prepare food.',
      ),
    ),
    TermSection(
      title: tr('٣. حسابات المستخدمين', '3. User Accounts'),
      content: tr(
        'عشان تستخدم بعض المميزات لازم تعمل حساب. أنت مسؤول عن سرية بيانات الدخول بتاعتك وعن كل اللي بيحصل من حسابك. لازم تدي بيانات صحيحة وحديثة وكاملة. لازم يكون سنك 18 سنة على الأقل عشان تعمل حساب.',
        'To use certain features, you must create an account. You are responsible for maintaining the confidentiality of your account credentials and for all activities under your account. You must provide accurate, current, and complete information. You must be at least 18 years old to create an account.',
      ),
    ),
    TermSection(
      title: tr('٤. الطلبات والدفع', '4. Orders and Payments'),
      content: tr(
        'لما تعمل طلب، أنت بتسمحلنا نحاسبك بطريقة الدفع اللي اخترتها على المبلغ الكامل شامل الأكل والضرايب والتوصيل والبقشيش. الأسعار بيحددها المطاعم وممكن تتغير. بندفع عن طريق شركات دفع خارجية (Stripe)، وكل المدفوعات خاضعة لشروطها.',
        'When you place an order, you authorize us to charge your selected payment method for the total amount including food, taxes, delivery fees, and tips. Prices are set by restaurants and may change. We process payments through third-party payment processors (Stripe). All payments are subject to their terms.',
      ),
    ),
    TermSection(
      title: tr('٥. التوصيل', '5. Delivery'),
      content: tr(
        'مواعيد التوصيل تقديرية بس. بنستعين بشركاء توصيل خارجيين. التوصيل ممكن يتأخر بسبب الزحمة أو الجو أو وقت تحضير المطعم أو أسباب تانية برة إيدينا. إحنا مش مسؤولين عن التأخير.',
        'Delivery times are estimates only. We use third-party delivery partners. Delivery may be delayed due to traffic, weather, restaurant preparation time, or other factors beyond our control. We are not liable for late deliveries.',
      ),
    ),
    TermSection(
      title: tr('٦. الإلغاء والاسترجاع', '6. Cancellations and Refunds'),
      content: tr(
        'تقدر تلغي الطلب خلال دقيقتين من عمله. بعد كده المطعم بيبدأ يحضّر. طلبات الاسترجاع للطلبات الغلط أو الناقصة أو مشاكل الجودة لازم تتقدم خلال 30 دقيقة من التوصيل. الفلوس بترجع لنفس طريقة الدفع خلال 5 لـ 10 أيام عمل.',
        'Orders can be cancelled within 2 minutes of placement. After that, the restaurant begins preparation. Refunds for incorrect orders, missing items, or quality issues must be requested within 30 minutes of delivery. Refunds are issued to the original payment method within 5-10 business days.',
      ),
    ),
    TermSection(
      title: tr('٧. سلوك المستخدم', '7. User Conduct'),
      content: tr(
        'أنت توافق إنك متعملش الآتي: (أ) تستخدم الخدمة لأي غرض مخالف للقانون؛ (ب) تنتحل شخصية أي حد أو جهة؛ (ج) تعطّل الخدمة أو تأثر عليها؛ (د) تبعت فيروسات أو كود ضار؛ (هـ) تجمع بيانات شخصية لمستخدمين تانيين؛ (و) تستخدم الخدمة لأغراض تجارية من غير إذن.',
        'You agree not to: (a) use the Service for any unlawful purpose; (b) impersonate any person or entity; (c) interfere with or disrupt the Service; (d) transmit viruses or harmful code; (e) collect personal information of other users; (f) use the Service for commercial purposes without permission.',
      ),
    ),
    TermSection(
      title: tr('٨. الملكية الفكرية', '8. Intellectual Property'),
      content: tr(
        'الخدمة بمحتواها الأصلي ومميزاتها ووظايفها ملك اطلبلي ومحمية بقوانين حقوق النشر والعلامات التجارية وبراءات الاختراع والأسرار التجارية الدولية. ممنوع استخدام علاماتنا التجارية من غير موافقة مكتوبة مسبقة.',
        'The Service, including its original content, features, and functionality, is owned by Otlobly and is protected by international copyright, trademark, patent, and trade secret laws. Our trademarks and trade dress may not be used without prior written consent.',
      ),
    ),
    TermSection(
      title: tr('٩. الخصوصية', '9. Privacy'),
      content: tr(
        'استخدامك للخدمة خاضع كمان لسياسة الخصوصية بتاعتنا، اللي بتشرح إزاي بنجمع بياناتك الشخصية وبنستخدمها وبنشاركها. باستخدامك للخدمة أنت موافق على جمع البيانات واستخدامها حسب سياسة الخصوصية.',
        'Your use of the Service is also governed by our Privacy Policy, which explains how we collect, use, and disclose your personal information. By using the Service, you consent to the collection and use of information in accordance with our Privacy Policy.',
      ),
    ),
    TermSection(
      title: tr('١٠. إخلاء المسؤولية عن الضمانات', '10. Disclaimer of Warranties'),
      content: tr(
        'الخدمة مقدمة "كما هي" و"حسب المتاح" من غير أي ضمانات صريحة أو ضمنية. إحنا مش بنضمن إن الخدمة هتشتغل من غير انقطاع أو بأمان كامل أو من غير أخطاء. بيانات المطاعم والمنيو والأسعار بتيجي من المطاعم وممكن يكون فيها أخطاء.',
        'THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED. WE DO NOT WARRANT THAT THE SERVICE WILL BE UNINTERRUPTED, SECURE, OR ERROR-FREE. RESTAURANT INFORMATION, MENUS, AND PRICES ARE PROVIDED BY RESTAURANTS AND MAY CONTAIN INACCURACIES.',
      ),
    ),
    TermSection(
      title: tr('١١. حدود المسؤولية', '11. Limitation of Liability'),
      content: tr(
        'لأقصى حد يسمح بيه القانون، اطلبلي مش مسؤول عن أي أضرار غير مباشرة أو عرضية أو خاصة أو تبعية أو عقابية، بما فيها خسارة الأرباح أو البيانات أو السمعة. مسؤوليتنا الكلية مش هتزيد عن المبلغ اللي دفعته في آخر 12 شهر.',
        'TO THE MAXIMUM EXTENT PERMITTED BY LAW, OTLOBLY SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING LOSS OF PROFITS, DATA, OR GOODWILL. OUR TOTAL LIABILITY SHALL NOT EXCEED THE AMOUNT YOU PAID IN THE LAST 12 MONTHS.',
      ),
    ),
    TermSection(
      title: tr('١٢. التعويض', '12. Indemnification'),
      content: tr(
        'أنت توافق إنك تدافع عن اطلبلي ومسؤوليه ومديريه وموظفيه ووكلائه وتعوضهم وتحميهم من أي مطالبات أو أضرار أو مصاريف بسبب استخدامك للخدمة، أو مخالفتك للشروط دي، أو تعديك على حقوق أي طرف تالت.',
        'You agree to defend, indemnify, and hold harmless Otlobly and its officers, directors, employees, and agents from any claims, damages, or expenses arising from your use of the Service, violation of these Terms, or violation of any rights of third parties.',
      ),
    ),
    TermSection(
      title: tr('١٣. القانون الحاكم', '13. Governing Law'),
      content: tr(
        'الشروط دي خاضعة لقوانين ولاية كاليفورنيا، من غير اعتبار لقواعد تنازع القوانين. أي نزاع هيتحل في المحاكم الولائية أو الفيدرالية في مقاطعة سان فرانسيسكو، كاليفورنيا.',
        'These Terms shall be governed by the laws of the State of California, without regard to its conflict of law provisions. Any disputes shall be resolved in the state or federal courts located in San Francisco County, California.',
      ),
    ),
    TermSection(
      title: tr('١٤. تعديل الشروط', '14. Changes to Terms'),
      content: tr(
        'ممكن نعدّل الشروط دي في أي وقت. هنبلغك بالتغييرات المهمة بنشر الشروط الجديدة في الصفحة دي وتحديث تاريخ "آخر تحديث". استمرارك في الاستخدام بعد التغيير معناه إنك موافق.',
        'We may modify these Terms at any time. We will provide notice of material changes by posting the new Terms on this page and updating the "Last Updated" date. Your continued use after changes constitutes acceptance.',
      ),
    ),
    TermSection(
      title: tr('١٥. تواصل معانا', '15. Contact Us'),
      content: tr(
        'لو عندك أي سؤال عن الشروط دي، كلمنا على:\n\nOtlobly, Inc.\n123 Market Street, Suite 400\nSan Francisco, CA 94105\n\nالإيميل: legal@otlobly.app\nالتليفون: 1-800-OTLOBLY',
        'If you have any questions about these Terms, please contact us at:\n\nOtlobly, Inc.\n123 Market Street, Suite 400\nSan Francisco, CA 94105\n\nEmail: legal@otlobly.app\nPhone: 1-800-OTLOBLY',
      ),
    ),
  ];

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
  }

  void _onScroll() {
    if (_scrollController.position.pixels >=
        _scrollController.position.maxScrollExtent - 100) {
      if (!_hasScrolledToBottom) {
        setState(() => _hasScrolledToBottom = true);
      }
    }
  }

  @override
  void dispose() {
    _scrollController.dispose();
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
          context.tr('الشروط والأحكام', 'Terms & Conditions'),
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
      body: Column(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
            child: Row(
              children: [
                Expanded(
                  child: LinearProgressIndicator(
                    value: _hasScrolledToBottom ? 1.0 : 0.3,
                    backgroundColor: c.outlineVariant,
                    valueColor: AlwaysStoppedAnimation<Color>(c.primary),
                    minHeight: 2,
                    borderRadius: BorderRadius.circular(1),
                  ),
                ),
                const SizedBox(width: 16),
                Text(
                  _hasScrolledToBottom ? context.tr('جاهز للموافقة', 'Ready to accept') : context.tr('انزل لآخر الصفحة', 'Scroll to bottom'),
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: _hasScrolledToBottom ? c.primary : c.onSurfaceVariant,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),

          Expanded(
            child: ListView.builder(
              controller: _scrollController,
              padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
              itemCount: _sections.length,
              itemBuilder: (context, index) {
                final section = _sections[index];
                return _TermSectionWidget(section: section)
                    .animate(delay: Duration(milliseconds: 50 * index))
                    .fadeIn(duration: 350.ms)
                    .slideY(begin: 0.1, end: 0);
              },
            ),
          ),

          AnimatedContainer(
            duration: const Duration(milliseconds: 300),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
            child: SafeArea(
              top: false,
              child: FilledButton(
                onPressed: _hasScrolledToBottom
                    ? () {
                        final lc = AppColors.of(context);
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(context.tr('وافقت على الشروط', 'Terms accepted')),
                            behavior: SnackBarBehavior.floating,
                            backgroundColor: lc.primary,
                          ),
                        );
                        context.pop();
                      }
                    : null,
                style: FilledButton.styleFrom(
                  backgroundColor: _hasScrolledToBottom ? c.primary : c.onSurfaceVariant.withValues(alpha: 0.2),
                  foregroundColor: _hasScrolledToBottom ? c.onPrimary : c.onSurfaceVariant,
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                child: Text(
                  _hasScrolledToBottom ? context.tr('موافق', 'I accept') : context.tr('انزل عشان توافق', 'Scroll to accept'),
                  style: theme.textTheme.labelLarge,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class TermSection {
  final String title;
  final String content;

  TermSection({required this.title, required this.content});
}

class _TermSectionWidget extends StatelessWidget {
  final TermSection section;

  const _TermSectionWidget({required this.section});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Padding(
      padding: const EdgeInsets.only(bottom: 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            section.title,
            style: theme.textTheme.titleMedium?.copyWith(
              color: c.onBackground,
              fontWeight: FontWeight.w500,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            section.content,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: c.onSurfaceVariant,
              height: 1.7,
            ),
          ),
        ],
      ),
    );
  }
}
