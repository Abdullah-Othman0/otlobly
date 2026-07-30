import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:go_router/go_router.dart';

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
    'Account',
    'Payments',
    'Delivery',
    'Restaurants',
  ];

  final List<FAQItem> _faqs = [
    FAQItem(
      question: 'How do I place an order?',
      answer: 'Simply chat with Zo! Tell it what you\'re craving (e.g., "I want something spicy") and it will find the best options and place your order.',
      category: 'Orders',
    ),
    FAQItem(
      question: 'Can I modify or cancel my order?',
      answer: 'You can modify your order within 2 minutes of placing it. After that, the restaurant starts preparing. For cancellations, contact support immediately - we\'ll do our best to stop it before preparation begins.',
      category: 'Orders',
    ),
    FAQItem(
      question: 'How do I track my order?',
      answer: 'Once your order is confirmed, tap the "Track Order" button in the chat or go to Order History. You\'ll see real-time updates: preparing, ready for pickup, driver en route, and delivered.',
      category: 'Orders',
    ),
    FAQItem(
      question: 'What payment methods do you accept?',
      answer: 'We accept all major credit/debit cards (Visa, Mastercard, Amex), Apple Pay, and Google Pay. Payment is processed securely through Stripe.',
      category: 'Payments',
    ),
    FAQItem(
      question: 'Is there a minimum order amount?',
      answer: 'Yes, each restaurant sets its own minimum (usually \$10-\$25). You\'ll see the minimum on the restaurant card and in the cart before checkout.',
      category: 'Orders',
    ),
    FAQItem(
      question: 'How do delivery fees work?',
      answer: 'Delivery fees vary by restaurant and distance (typically \$0-\$5). Some restaurants offer free delivery above a certain order amount. The fee is shown before you place your order.',
      category: 'Delivery',
    ),
    FAQItem(
      question: 'Can I schedule an order for later?',
      answer: 'Yes! Just tell the AI concierge when you want it delivered (e.g., "Order sushi for 7 PM tonight"). We\'ll time it perfectly.',
      category: 'Orders',
    ),
    FAQItem(
      question: 'What if something is wrong with my order?',
      answer: 'Contact support within 30 minutes of delivery. We\'ll refund or credit you for missing items, wrong orders, or quality issues. Your satisfaction is guaranteed.',
      category: 'Orders',
    ),
    FAQItem(
      question: 'How do I update my delivery address?',
      answer: 'Go to Profile > Addresses to add, edit, or remove addresses. You can set a default address and add delivery instructions for each.',
      category: 'Account',
    ),
    FAQItem(
      question: 'Do you offer group ordering?',
      answer: 'Yes! Start a group order in the chat and share the link with friends. Everyone adds their items, and you checkout together. Perfect for office lunches.',
      category: 'Orders',
    ),
    FAQItem(
      question: 'How do I earn loyalty points?',
      answer: 'You earn 1 point per \$1 spent. Points can be redeemed for discounts: 100 points = \$1 off. Higher tiers (Silver, Gold, Platinum) earn bonus points and perks.',
      category: 'Account',
    ),
    FAQItem(
      question: 'Can I request a specific driver?',
      answer: 'We can\'t guarantee specific drivers, but you can rate drivers and add favorites. Highly-rated drivers are prioritized for your future orders.',
      category: 'Delivery',
    ),
  ];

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
          'Help Center',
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
              hintText: 'Search help articles...',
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
                    label: Text(category),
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
              'No articles found',
              style: theme.textTheme.headlineSmall?.copyWith(
                color: c.onBackground,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Try adjusting your search or category filter',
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
