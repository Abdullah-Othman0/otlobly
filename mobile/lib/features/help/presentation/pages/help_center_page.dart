import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/l10n/lang_cubit.dart';
import '../../../../core/theme/app_colors.dart';

class HelpCenterPage extends StatefulWidget {
  const HelpCenterPage({super.key});

  @override
  State<HelpCenterPage> createState() => _HelpCenterPageState();
}

class _HelpCenterPageState extends State<HelpCenterPage> {
  final TextEditingController _searchController = TextEditingController();
  String _selectedCategory = 'All';

  final List<String> _categories = [
    'All',
    'Orders',
    'Delivery',
    'Payments',
    'Account',
  ];

  // Only what the app actually does today. Add an answer when the feature ships.
  List<FAQItem> get _faqs => [
    FAQItem(
      question: tr('إزاي أطلب؟', 'How do I place an order?'),
      answer: tr('اتكلم مع اطلبلي بالعربي أو الإنجليزي. قوله نفسك في إيه ("عايز كشري"، "حاجة حراقة") وهو يقترحلك طبق واحد في المرة. قول اعتمد عشان تضيفه، وبعدين أكد الطلب.', 'Chat with Otlobly in Arabic or English. Tell it what you\'re craving ("عايز كشري", "something spicy") and it suggests one dish at a time. Say yes to add it, then confirm the order.'),
      category: 'Orders',
    ),
    FAQItem(
      question: tr('ليه اطلبلي بيسأل عن مكاني؟', 'Why does Otlobly ask for my location?'),
      answer: tr('المطاعم بتوصل لمسافة كام كيلو بس. اطلبلي بيستخدم دبوس التوصيل بتاعك عشان يوريك المطابخ اللي توصلك وفاتحة دلوقتي بس.', 'Restaurants only deliver within a few kilometres. Otlobly uses your delivery pin to show only kitchens that can reach you and are open right now.'),
      category: 'Delivery',
    ),
    FAQItem(
      question: tr('إزاي أغير مكان التوصيل؟', 'How do I change my delivery location?'),
      answer: tr('ادخل حسابي ثم بيانات التوصيل. حرك الخريطة لحد ما الدبوس ييجي على بابك، وحدّث رقمك والعمارة والدور والشقة.', 'Go to Profile > Delivery details. Move the map so the pin sits on your door and update your phone, building, floor and apartment.'),
      category: 'Delivery',
    ),
    FAQItem(
      question: tr('مين اللي بيوصل طلبي؟', 'Who delivers my order?'),
      answer: tr('طيار المطعم نفسه. هيكلمك على الرقم اللي حافظه لو ملقاكش، فخليه محدّث.', 'The restaurant\'s own rider. They will call the phone number you saved if they can\'t find you, so keep it up to date.'),
      category: 'Delivery',
    ),
    FAQItem(
      question: tr('إزاي التوصيل وأقل طلب بيتحسبوا؟', 'How do delivery fees and minimums work?'),
      answer: tr('كل مطعم بيحدد سعر التوصيل وأقل طلب بتوعه. الاتنين بيظهروا في كارت الطلب قبل ما تأكد.', 'Each restaurant sets its own delivery fee and minimum order. Both are shown on the order card before you confirm.'),
      category: 'Orders',
    ),
    FAQItem(
      question: tr('بدفع إزاي؟', 'How do I pay?'),
      answer: tr('كاش عند الاستلام. الدفع أونلاين جاي قريب.', 'Cash on delivery. Online payment is coming soon.'),
      category: 'Payments',
    ),
    FAQItem(
      question: tr('أتابع طلبي إزاي؟', 'How do I track my order?'),
      answer: tr('افتح طلباتي. الحالة بتتغير لما المطعم يقبل طلبك، ويبعته، ويوصل.', 'Open Order History. The status changes as the restaurant accepts your order, sends it out and delivers it.'),
      category: 'Orders',
    ),
    FAQItem(
      question: tr('أقدر ألغي طلبي؟', 'Can I cancel my order?'),
      answer: tr('كلمنا بأسرع وقت. لو المطعم بدأ يطبخ ممكن الإلغاء ميبقاش متاح.', 'Contact support as soon as possible. Once the restaurant has started cooking it may not be possible to cancel.'),
      category: 'Orders',
    ),
    FAQItem(
      question: tr('لو في مشكلة في طلبي؟', 'What if something is wrong with my order?'),
      answer: tr('كلمنا ومعاك رقم الطلب، وهنحلها مع المطعم.', 'Contact support with your order number and we will sort it out with the restaurant.'),
      category: 'Orders',
    ),
    FAQItem(
      question: tr('بتوصلوا لأنهي مناطق؟', 'Which areas do you deliver to?'),
      answer: tr('إحنا بنجرب في مناطق مختارة في القاهرة. لو اطلبلي قالك مفيش مطعم بيوصلك، يبقى لسه موصلناش منطقتك.', 'We are piloting in selected Cairo neighbourhoods. If Otlobly says no restaurant delivers to you yet, we are not in your area yet.'),
      category: 'Account',
    ),
  ];

  static String _categoryLabel(String category) => switch (category) {
        'All' => tr('الكل', 'All'),
        'Orders' => tr('الطلبات', 'Orders'),
        'Delivery' => tr('التوصيل', 'Delivery'),
        'Payments' => tr('الدفع', 'Payments'),
        'Account' => tr('الحساب', 'Account'),
        _ => category,
      };

  List<FAQItem> get _filteredFAQs {
    var list = _faqs;
    if (_selectedCategory != 'All') {
      list = list.where((f) => f.category == _selectedCategory).toList();
    }
    if (_searchController.text.isNotEmpty) {
      final query = _searchController.text.toLowerCase();
      list = list.where((f) =>
          f.question.toLowerCase().contains(query) ||
          f.answer.toLowerCase().contains(query)).toList();
    }
    return list;
  }

  @override
  void dispose() {
    _searchController.dispose();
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
          context.tr('المساعدة', 'Help Center'),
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
        actions: [
          IconButton(
            onPressed: () => context.push('/contact-support'),
            icon: Icon(Icons.contact_support_outlined, color: c.onSurfaceVariant, size: 22),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 12),
            child: SearchBar(
              controller: _searchController,
              hintText: context.tr('دور في المساعدة…', 'Search help articles…'),
              onChanged: (value) => setState(() {}),
            ),
          ).animate().fadeIn(duration: 350.ms).slideY(begin: -0.15, end: 0),

          SizedBox(
            height: 44,
            child: ListView.builder(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 20),
              itemCount: _categories.length,
              itemBuilder: (context, index) {
                final category = _categories[index];
                final isSelected = category == _selectedCategory;
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: FilterChip(
                    label: Text(_categoryLabel(category)),
                    selected: isSelected,
                    onSelected: (_) => setState(() => _selectedCategory = category),
                    backgroundColor: c.surface,
                    selectedColor: c.primaryContainer,
                    labelStyle: theme.textTheme.labelMedium?.copyWith(
                      color: isSelected ? c.primary : c.onSurfaceVariant,
                      fontWeight: FontWeight.w500,
                    ),
                    side: BorderSide.none,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(9999),
                    ),
                  ).animate(delay: Duration(milliseconds: 50 * index)).fadeIn().slideY(begin: 0.15, end: 0),
                );
              },
            ),
          ),

          Expanded(
            child: _filteredFAQs.isEmpty
                ? _buildEmptyState()
                : ListView.builder(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
                    itemCount: _filteredFAQs.length,
                    itemBuilder: (context, index) {
                      final faq = _filteredFAQs[index];
                      return _FAQTile(
                        faq: faq,
                      ).animate(delay: Duration(milliseconds: 50 * index))
                          .fadeIn(duration: 350.ms)
                          .slideY(begin: 0.1, end: 0);
                    },
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildEmptyState() {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(40),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 64,
              height: 64,
              decoration: BoxDecoration(
                color: c.surfaceVariant,
                shape: BoxShape.circle,
              ),
              child: Icon(
                Icons.search_off_rounded,
                size: 28,
                color: c.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 24),
            Text(
              context.tr('ملقيناش حاجة', 'No articles found'),
              style: theme.textTheme.headlineSmall?.copyWith(
                color: c.onBackground,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              context.tr('جرب كلمة تانية أو قسم تاني', 'Try another search or category'),
              style: theme.textTheme.bodyMedium?.copyWith(
                color: c.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FAQTile extends StatelessWidget {
  final FAQItem faq;

  const _FAQTile({required this.faq});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = AppColors.of(context);

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Theme(
        data: Theme.of(context).copyWith(
          dividerColor: Colors.transparent,
        ),
        child: ExpansionTile(
          title: Text(
            faq.question,
            style: theme.textTheme.bodyLarge?.copyWith(
              color: c.onBackground,
              fontWeight: FontWeight.w500,
            ),
          ),
          childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
          expandedCrossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              faq.answer,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: c.onSurfaceVariant,
                height: 1.7,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class FAQItem {
  final String question;
  final String answer;
  final String category;

  FAQItem({
    required this.question,
    required this.answer,
    required this.category,
  });
}
