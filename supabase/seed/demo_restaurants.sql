-- DEMO DATA — 40 fictional Cairo restaurants modeled on well-known local
-- styles. Not real businesses. Every row is is_demo = true.
-- Run after 004_pilot.sql, on the STAGING project. Safe to re-run.
--
-- Remove before launch:
--   delete from public.orders where restaurant_id in (select id from public.restaurants where is_demo);
--   delete from public.restaurants where is_demo;   -- menu_items cascade
--
-- Prices are EGP (2026, approximate). Hours are Africa/Cairo; a breakfast
-- place shows up only in the morning — that is the point of the test data.

-- The two schema.sql seed kitchens are priced in USD; keep them out of results.
update public.restaurants set is_active = false
where id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');

create temporary table demo_menu (
  cuisine text,
  name text,
  name_ar text,
  description text,
  price numeric,
  category text,
  tags text[]
);

insert into demo_menu values
-- koshary
('koshary','Koshary Small','كشري صغير','Rice, lentils, pasta, chickpeas, crispy onions, tomato sauce.',45,'Mains',array['egyptian','vegetarian','budget','comfort','koshary','كشري']),
('koshary','Koshary Large','كشري كبير','The full bowl with extra crispy onions and dakka.',80,'Mains',array['egyptian','vegetarian','comfort','koshary','كشري']),
('koshary','Koshary with Liver','كشري بالكبدة','Classic koshary topped with spiced Alexandrian liver.',110,'Mains',array['egyptian','spicy','beef','koshary','كشري','كبدة']),
('koshary','Koshary Spicy Mix','كشري حراق','Large koshary with double shatta and garlic vinegar.',85,'Mains',array['egyptian','spicy','vegetarian','koshary','كشري','حراق']),
('koshary','Macarona Bel Bechamel','مكرونة بشاميل','Baked pasta with minced beef and béchamel.',120,'Mains',array['egyptian','beef','comfort','مكرونة']),
('koshary','Roz Bel Laban','رز بلبن','Creamy rice pudding with nuts.',45,'Desserts',array['dessert','sweet','حلو']),
('koshary','Om Ali','أم علي','Warm pastry pudding with milk, nuts and raisins.',70,'Desserts',array['dessert','sweet','egyptian','حلو']),
('koshary','Lemon Mint','ليمون نعناع','Fresh lemon with mint.',40,'Drinks',array['drink','fresh','عصير']),
-- foul & ta'meya
('foul_taameya','Foul Sandwich','ساندوتش فول','Fava beans with oil, cumin and baladi bread.',18,'Sandwiches',array['egyptian','vegetarian','budget','breakfast','foul','فول']),
('foul_taameya','Ta''meya Sandwich','ساندوتش طعمية','Green falafel, tahini, salad.',18,'Sandwiches',array['egyptian','vegetarian','budget','breakfast','taameya','طعمية']),
('foul_taameya','Foul Plate with Egg','طبق فول بالبيض','Foul with olive oil, boiled egg and bread.',55,'Plates',array['egyptian','vegetarian','breakfast','foul','فول']),
('foul_taameya','Stuffed Ta''meya','طعمية محشية','Ta''meya stuffed with chili and onion.',30,'Sides',array['egyptian','vegetarian','spicy','taameya','طعمية']),
('foul_taameya','Shakshuka','شكشوكة','Eggs in spiced tomato and peppers.',65,'Plates',array['egyptian','vegetarian','breakfast','spicy','بيض']),
('foul_taameya','Potato Chips Sandwich','ساندوتش بطاطس','Fries in baladi bread with tahini.',25,'Sandwiches',array['egyptian','vegetarian','budget','بطاطس']),
('foul_taameya','Egyptian Breakfast Box','فطار مصري','Foul, ta''meya, eggs, cheese, pickles and bread for two.',160,'Plates',array['egyptian','vegetarian','breakfast','sharing','فطار']),
('foul_taameya','Mint Tea','شاي بالنعناع','Hot black tea with fresh mint.',20,'Drinks',array['drink','tea','شاي']),
-- feteer
('feteer','Feteer Meshaltet','فطير مشلتت','Flaky layered pie with honey and old cheese.',170,'Feteer',array['egyptian','comfort','sharing','feteer','فطير']),
('feteer','Mixed Cheese Feteer','فطير جبن مشكل','Feteer with mozzarella, roumi and white cheese.',190,'Feteer',array['egyptian','vegetarian','cheese','feteer','فطير']),
('feteer','Sausage Feteer','فطير سجق','Feteer with Egyptian sausage, peppers and cheese.',220,'Feteer',array['egyptian','beef','spicy','feteer','فطير','سجق']),
('feteer','Pastrami Feteer','فطير بسطرمة','Feteer with pastrami and eggs.',230,'Feteer',array['egyptian','beef','feteer','فطير']),
('feteer','Sweet Custard Feteer','فطير كاسترد','Feteer with custard, sugar and nuts.',160,'Desserts',array['dessert','sweet','feteer','فطير']),
('feteer','Nutella Banana Feteer','فطير نوتيلا موز','Feteer with Nutella and banana.',190,'Desserts',array['dessert','sweet','feteer','فطير','نوتيلا']),
('feteer','Hawawshi Feteer','فطير حواوشي','Spiced minced beef baked in feteer dough.',210,'Feteer',array['egyptian','beef','spicy','feteer','حواوشي']),
-- shawarma
('shawarma','Chicken Shawarma Sandwich','ساندوتش شاورما فراخ','Chicken shawarma, garlic toum, pickles.',95,'Sandwiches',array['chicken','shawarma','شاورما','فراخ']),
('shawarma','Beef Shawarma Sandwich','ساندوتش شاورما لحمة','Beef shawarma, tahini, onions and parsley.',125,'Sandwiches',array['beef','shawarma','شاورما','لحمة']),
('shawarma','Chicken Shawarma Plate','طبق شاورما فراخ','Shawarma, fries, rice, garlic and salad.',220,'Plates',array['chicken','shawarma','comfort','شاورما','فراخ']),
('shawarma','Beef Shawarma Plate','طبق شاورما لحمة','Shawarma, fries, rice, tahini and salad.',270,'Plates',array['beef','shawarma','شاورما','لحمة']),
('shawarma','Shawarma Arabi','شاورما عربي','Sliced shawarma wrap with fries and toum.',180,'Plates',array['chicken','shawarma','sharing','شاورما']),
('shawarma','Spicy Shawarma Fatteh','فتة شاورما حراقة','Crispy bread, rice, yoghurt and spicy shawarma.',210,'Plates',array['chicken','spicy','shawarma','فتة','حراق']),
('shawarma','Fries','بطاطس','Crispy fries with spice mix.',45,'Sides',array['vegetarian','budget','بطاطس']),
('shawarma','Garlic Sauce','ثومية','Extra toum.',15,'Sides',array['sauce','ثومية']),
-- grill
('grill','Kofta Plate','طبق كفتة','Charcoal kofta, tahini, salad and bread.',260,'Grills',array['egyptian','beef','grill','kofta','كفتة','مشويات']),
('grill','Kebab Plate','طبق كباب','Charcoal lamb kebab with grilled vegetables.',380,'Grills',array['egyptian','beef','grill','premium','كباب','مشويات']),
('grill','Mixed Grill Platter','مشويات مشكلة','Kofta, kebab, shish tawook and lamb chops for two.',750,'Grills',array['egyptian','grill','sharing','premium','مشويات']),
('grill','Shish Tawook','شيش طاووق','Marinated chicken skewers, garlic and rice.',230,'Grills',array['chicken','grill','شيش','فراخ']),
('grill','Grilled Half Chicken','نص فرخة مشوية','Charcoal half chicken with rice and salad.',240,'Grills',array['chicken','grill','healthy','فراخ','مشوي']),
('grill','Lamb Chops','ريش ضاني','Grilled lamb chops with rosemary potatoes.',520,'Grills',array['grill','premium','ريش','ضاني']),
('grill','Tahini Salad','سلطة طحينة','Tahini with lemon and cumin.',30,'Sides',array['vegetarian','healthy','سلطة']),
('grill','Baba Ghanoug','بابا غنوج','Smoked eggplant dip.',40,'Sides',array['vegetarian','healthy','بابا غنوج']),
-- hawawshi
('hawawshi','Classic Hawawshi','حواوشي','Spiced minced beef baked in baladi bread.',110,'Mains',array['egyptian','beef','spicy','comfort','hawawshi','حواوشي']),
('hawawshi','Cheese Hawawshi','حواوشي بالجبنة','Hawawshi with mozzarella and roumi.',140,'Mains',array['egyptian','beef','cheese','hawawshi','حواوشي']),
('hawawshi','Sausage Hawawshi','حواوشي سجق','Hawawshi with Egyptian sausage.',135,'Mains',array['egyptian','beef','spicy','hawawshi','حواوشي','سجق']),
('hawawshi','Chicken Hawawshi','حواوشي فراخ','Spiced chicken mince baked in bread.',115,'Mains',array['egyptian','chicken','hawawshi','حواوشي']),
('hawawshi','Hawawshi Family Box','بوكس حواوشي عيلة','Four hawawshi, pickles and tahini.',420,'Mains',array['egyptian','beef','sharing','حواوشي']),
('hawawshi','Pickles Plate','طرشي','Mixed Egyptian pickles.',25,'Sides',array['vegetarian','budget','طرشي']),
('hawawshi','Sugarcane Juice','عصير قصب','Fresh sugarcane.',30,'Drinks',array['drink','fresh','عصير','قصب']),
-- seafood
('seafood','Fried Bolti Fish','سمك بلطي مقلي','Whole fried tilapia with rice and salads.',230,'Seafood',array['seafood','fish','egyptian','سمك','بلطي']),
('seafood','Grilled Sea Bass','قاروص مشوي','Grilled sea bass, lemon and herbs.',420,'Seafood',array['seafood','fish','grill','healthy','premium','سمك','قاروص']),
('seafood','Shrimp Tagine','طاجن جمبري','Shrimp baked in spicy tomato sauce.',380,'Seafood',array['seafood','shrimp','spicy','جمبري','طاجن']),
('seafood','Fried Calamari','كاليماري مقلي','Crispy calamari rings with tartar.',300,'Seafood',array['seafood','كاليماري']),
('seafood','Sayadeya Rice','رز صيادية','Caramelized onion rice for fish.',70,'Sides',array['seafood','egyptian','رز','صيادية']),
('seafood','Seafood Soup','شوربة سي فود','Creamy soup with shrimp and calamari.',180,'Soups',array['seafood','comfort','شوربة']),
('seafood','Fish Fillet Sandwich','ساندوتش فيليه','Fried fish fillet, tahini and pickles.',120,'Sandwiches',array['seafood','fish','budget','سمك']),
('seafood','Grilled Shrimp Kilo','جمبري مشوي','Half kilo grilled jumbo shrimp.',650,'Seafood',array['seafood','shrimp','grill','premium','جمبري']),
-- pizza
('pizza','Margherita Pizza','بيتزا مارجريتا','Tomato, mozzarella and basil.',220,'Pizza',array['italian','pizza','vegetarian','cheese','بيتزا']),
('pizza','Pepperoni Pizza','بيتزا بيبروني','Beef pepperoni and mozzarella.',290,'Pizza',array['italian','pizza','beef','بيتزا']),
('pizza','Chicken Ranch Pizza','بيتزا فراخ رانش','Grilled chicken, ranch and onions.',300,'Pizza',array['pizza','chicken','بيتزا','فراخ']),
('pizza','Four Cheese Pizza','بيتزا فور تشيز','Mozzarella, cheddar, parmesan, blue cheese.',320,'Pizza',array['italian','pizza','vegetarian','cheese','premium','بيتزا']),
('pizza','Spicy Sausage Pizza','بيتزا سجق حراقة','Egyptian sausage, jalapeño, mozzarella.',310,'Pizza',array['pizza','spicy','beef','بيتزا','سجق']),
('pizza','Seafood Pizza','بيتزا سي فود','Shrimp, calamari and tuna.',380,'Pizza',array['pizza','seafood','premium','بيتزا']),
('pizza','Garlic Bread','عيش بالثوم','Toasted garlic butter bread.',70,'Sides',array['vegetarian','sides','عيش']),
('pizza','Caesar Salad','سلطة سيزر','Romaine, parmesan, croutons.',140,'Salads',array['healthy','light','salad','سلطة']),
-- burger
('burger','Classic Burger','برجر كلاسيك','Beef patty, cheddar, lettuce, house sauce.',240,'Burgers',array['burger','beef','comfort','برجر']),
('burger','Double Smash Burger','دبل سماش برجر','Two smashed patties, double cheese.',330,'Burgers',array['burger','beef','premium','برجر']),
('burger','Spicy Jalapeño Burger','برجر هالبينو حراق','Beef patty, jalapeños, pepper jack, chipotle.',290,'Burgers',array['burger','beef','spicy','برجر','حراق']),
('burger','Mushroom Swiss Burger','برجر مشروم','Beef patty, sautéed mushrooms, Swiss cheese.',300,'Burgers',array['burger','beef','برجر','مشروم']),
('burger','Crispy Chicken Burger','برجر فراخ كريسبي','Fried chicken breast, coleslaw, pickles.',230,'Burgers',array['burger','chicken','برجر','فراخ']),
('burger','Veggie Burger','برجر نباتي','Bean and vegetable patty, avocado.',220,'Burgers',array['burger','vegetarian','healthy','برجر','نباتي']),
('burger','Loaded Fries','بطاطس لودد','Fries with cheese sauce and beef bacon.',150,'Sides',array['comfort','بطاطس']),
('burger','Chocolate Milkshake','ميلك شيك شوكولاتة','Thick chocolate shake.',120,'Drinks',array['drink','sweet','ميلك شيك']),
-- fried chicken
('fried_chicken','3-Piece Fried Chicken','3 قطع فراخ مقلية','Crispy fried chicken, fries and coleslaw.',210,'Chicken',array['chicken','fried','comfort','فراخ','كريسبي']),
('fried_chicken','Spicy Wings 8 pcs','أجنحة حراقة 8 قطع','Hot buffalo wings with ranch.',190,'Chicken',array['chicken','spicy','wings','فراخ','حراق']),
('fried_chicken','Chicken Strips','استربس','Crispy strips with honey mustard.',180,'Chicken',array['chicken','fried','استربس']),
('fried_chicken','Family Bucket','باكت العيلة','12 pieces, large fries, coleslaw, 4 buns.',650,'Chicken',array['chicken','fried','sharing','فراخ']),
('fried_chicken','Zinger Sandwich','ساندوتش زنجر','Spicy fried fillet, lettuce, mayo.',150,'Sandwiches',array['chicken','spicy','زنجر']),
('fried_chicken','Mac & Cheese','ماك اند تشيز','Baked macaroni with cheddar.',90,'Sides',array['vegetarian','comfort','cheese','مكرونة']),
('fried_chicken','Coleslaw','كول سلو','Creamy cabbage salad.',35,'Sides',array['vegetarian','salad','سلطة']),
-- syrian
('syrian','Syrian Shawarma Wrap','شاورما سوري','Thin saj wrap, chicken shawarma, toum, pickles.',110,'Sandwiches',array['syrian','chicken','shawarma','شاورما','سوري']),
('syrian','Fatteh Hummus','فتة حمص','Chickpeas, yoghurt, crispy bread, pine nuts.',140,'Plates',array['syrian','vegetarian','comfort','فتة','حمص']),
('syrian','Kibbeh 4 pcs','كبيبة','Fried bulgur shells stuffed with spiced beef.',150,'Sides',array['syrian','beef','كبيبة']),
('syrian','Musakhan Roll','مسخن','Chicken, sumac and onions in saj bread.',170,'Mains',array['syrian','chicken','مسخن']),
('syrian','Mansaf Rice with Chicken','رز بالفراخ سوري','Spiced rice with chicken, nuts and yoghurt.',260,'Mains',array['syrian','chicken','comfort','رز']),
('syrian','Muhammara','محمرة','Roasted pepper and walnut dip.',75,'Sides',array['syrian','vegetarian','spicy','محمرة']),
('syrian','Halawet El Jibn','حلاوة الجبن','Sweet cheese rolls with syrup and pistachio.',130,'Desserts',array['syrian','dessert','sweet','حلو']),
-- lebanese
('lebanese','Mezze Platter','طبق مقبلات لبناني','Hummus, moutabal, tabbouleh, fattoush, warak enab.',320,'Mezze',array['lebanese','vegetarian','sharing','healthy','مقبلات']),
('lebanese','Tabbouleh','تبولة','Parsley, bulgur, tomato, lemon.',110,'Salads',array['lebanese','vegetarian','healthy','light','تبولة']),
('lebanese','Fattoush','فتوش','Crisp vegetables, sumac, toasted bread.',110,'Salads',array['lebanese','vegetarian','healthy','light','فتوش']),
('lebanese','Chicken Taouk Plate','طبق طاووق','Grilled taouk, garlic, fries.',260,'Grills',array['lebanese','chicken','grill','طاووق']),
('lebanese','Manakish Zaatar','مناقيش زعتر','Flatbread with zaatar and olive oil.',90,'Bakery',array['lebanese','vegetarian','breakfast','مناقيش']),
('lebanese','Manakish Cheese','مناقيش جبنة','Flatbread with akkawi cheese.',120,'Bakery',array['lebanese','vegetarian','cheese','مناقيش']),
('lebanese','Kafta Bil Sanieh','كفتة بالصينية','Baked kafta with potatoes and tomato.',290,'Mains',array['lebanese','beef','comfort','كفتة']),
-- sushi
('sushi','California Roll','كاليفورنيا رول','Crab, avocado, cucumber, tobiko.',260,'Sushi',array['sushi','japanese','seafood','سوشي']),
('sushi','Salmon Avocado Roll','رول سالمون أفوكادو','Fresh salmon and avocado.',340,'Sushi',array['sushi','japanese','seafood','healthy','سوشي','سالمون']),
('sushi','Spicy Tuna Roll','رول تونة سبايسي','Tuna, spicy mayo, scallion.',320,'Sushi',array['sushi','japanese','seafood','spicy','سوشي']),
('sushi','Crispy Shrimp Tempura Roll','رول جمبري تمبورا','Shrimp tempura, eel sauce.',330,'Sushi',array['sushi','japanese','seafood','shrimp','سوشي','جمبري']),
('sushi','Sushi Boat 24 pcs','مركب سوشي 24 قطعة','Chef selection for sharing.',950,'Sushi',array['sushi','japanese','seafood','sharing','premium','سوشي']),
('sushi','Chicken Teriyaki Bowl','بول تيرياكي فراخ','Teriyaki chicken over rice.',240,'Mains',array['japanese','chicken','تيرياكي']),
('sushi','Edamame','إيدامامي','Steamed soybeans with sea salt.',90,'Sides',array['japanese','vegetarian','healthy','light']),
('sushi','Miso Soup','شوربة ميسو','Tofu, seaweed, scallion.',80,'Soups',array['japanese','vegetarian','light','شوربة']),
-- indian
('indian','Butter Chicken','بتر تشيكن','Creamy tomato curry with chicken and naan.',320,'Curries',array['indian','chicken','comfort','curry','كاري','هندي']),
('indian','Chicken Biryani','برياني فراخ','Spiced basmati with chicken and raita.',330,'Rice',array['indian','chicken','spicy','biryani','برياني','هندي']),
('indian','Lamb Rogan Josh','روجان جوش','Slow-cooked spicy lamb curry.',420,'Curries',array['indian','spicy','premium','curry','كاري']),
('indian','Paneer Tikka Masala','بانير تكا ماسالا','Grilled cottage cheese in masala sauce.',280,'Curries',array['indian','vegetarian','spicy','curry','كاري']),
('indian','Dal Makhani','دال ماخاني','Black lentils in butter and cream.',200,'Curries',array['indian','vegetarian','comfort','عدس']),
('indian','Garlic Naan','نان بالثوم','Tandoor bread with garlic butter.',60,'Bread',array['indian','vegetarian','عيش']),
('indian','Mango Lassi','لاسي مانجو','Yoghurt mango drink.',90,'Drinks',array['indian','drink','sweet','مانجو']),
-- oriental sweets
('sweets','Konafa with Cream','كنافة بالقشطة','Crispy konafa filled with cream and syrup.',140,'Desserts',array['dessert','sweet','egyptian','كنافة']),
('sweets','Konafa with Mango','كنافة مانجو','Konafa with fresh mango and cream.',170,'Desserts',array['dessert','sweet','كنافة','مانجو']),
('sweets','Basbousa','بسبوسة','Semolina cake with syrup and coconut.',80,'Desserts',array['dessert','sweet','egyptian','بسبوسة']),
('sweets','Om Ali Large','أم علي كبير','Baked pastry pudding with nuts.',110,'Desserts',array['dessert','sweet','egyptian','أم علي']),
('sweets','Qatayef 6 pcs','قطايف','Stuffed pancakes with nuts or cream.',120,'Desserts',array['dessert','sweet','قطايف']),
('sweets','Mixed Oriental Sweets 1/2 kg','حلويات شرقي مشكل','Baklava, borma and goulash mix.',260,'Desserts',array['dessert','sweet','sharing','حلويات']),
('sweets','Sahlab','سحلب','Hot milk drink with nuts and coconut.',70,'Drinks',array['drink','sweet','سحلب']),
-- italian
('italian','Penne Arrabbiata','بيني أرابياتا','Penne in spicy tomato sauce.',190,'Pasta',array['italian','pasta','vegetarian','spicy','مكرونة']),
('italian','Fettuccine Alfredo Chicken','فيتوتشيني ألفريدو','Creamy alfredo with grilled chicken.',260,'Pasta',array['italian','pasta','chicken','comfort','مكرونة']),
('italian','Lasagna Bolognese','لازانيا','Baked beef lasagna.',280,'Pasta',array['italian','pasta','beef','comfort','لازانيا']),
('italian','Mushroom Risotto','ريزوتو مشروم','Arborio rice with mushrooms and parmesan.',270,'Mains',array['italian','vegetarian','premium','ريزوتو']),
('italian','Shrimp Pasta','مكرونة جمبري','Linguine, shrimp, garlic and chili.',340,'Pasta',array['italian','pasta','seafood','shrimp','مكرونة','جمبري']),
('italian','Chicken Parmigiana','تشيكن بارميجانا','Breaded chicken, marinara, mozzarella.',290,'Mains',array['italian','chicken','cheese','فراخ']),
('italian','Tiramisu','تيراميسو','Coffee mascarpone dessert.',150,'Desserts',array['italian','dessert','sweet','تيراميسو']);

insert into public.restaurants
  (id, name, name_ar, cuisine, area, location, price_level,
   delivery_radius_km, delivery_fee, min_order, prep_minutes,
   opens_at, closes_at, is_demo)
select
  v.id::uuid, v.name, v.name_ar, v.cuisine, v.area,
  ST_SetSRID(ST_MakePoint(v.lng, v.lat), 4326)::geography,
  v.price_level, v.radius, v.fee, v.min_order, v.prep,
  v.opens::time, v.closes::time, true
from (values
  -- Maadi
  ('d0000000-0000-4000-8000-000000000001','Koshary El Nil','كشري النيل','koshary','Maadi',29.9612,31.2578,1,4.0,15,0,10,'10:00','02:00'),
  ('d0000000-0000-4000-8000-000000000002','Ta''meya House Road 9','بيت الطعمية','foul_taameya','Maadi',29.9598,31.2561,1,3.5,15,0,10,'07:00','15:00'),
  ('d0000000-0000-4000-8000-000000000003','Maadi Grill House','مشويات المعادي','grill','Maadi',29.9645,31.2523,3,5.0,30,150,30,'13:00','01:00'),
  ('d0000000-0000-4000-8000-000000000004','Forno Maadi','فورنو المعادي','pizza','Maadi',29.9561,31.2620,2,5.0,25,100,25,'12:00','01:00'),
  ('d0000000-0000-4000-8000-000000000005','Degla Burger Lab','برجر لاب دجلة','burger','Maadi',29.9580,31.2710,3,5.0,30,150,20,'12:00','02:00'),
  ('d0000000-0000-4000-8000-000000000006','Koi Sushi Maadi','كوي سوشي','sushi','Maadi',29.9625,31.2495,4,6.0,35,250,30,'13:00','00:00'),
  ('d0000000-0000-4000-8000-000000000007','Masala Maadi','ماسالا المعادي','indian','Maadi',29.9540,31.2550,3,5.5,30,200,30,'13:00','00:00'),
  ('d0000000-0000-4000-8000-000000000008','Sham Shawarma','شاورما الشام','shawarma','Maadi',29.9660,31.2600,2,4.5,20,0,15,'11:00','03:00'),
  ('d0000000-0000-4000-8000-000000000009','Feteer El Hara','فطير الحارة','feteer','Maadi',29.9590,31.2640,2,4.0,20,0,25,'09:00','02:00'),
  ('d0000000-0000-4000-8000-000000000010','Konafa Corner','ركن الكنافة','sweets','Maadi',29.9630,31.2545,2,5.0,20,80,10,'12:00','03:00'),
  -- Zamalek / Dokki / Mohandessin
  ('d0000000-0000-4000-8000-000000000011','Zamalek Pasta Bistro','بيسترو الزمالك','italian','Zamalek',30.0640,31.2205,3,4.5,30,200,25,'12:00','00:00'),
  ('d0000000-0000-4000-8000-000000000012','Nile Fish Market Dokki','سوق سمك النيل','seafood','Dokki',30.0390,31.2140,3,5.0,30,200,35,'12:00','00:00'),
  ('d0000000-0000-4000-8000-000000000013','Shawarma Station','محطة الشاورما','shawarma','Mohandessin',30.0570,31.2010,2,5.0,20,0,15,'11:00','03:00'),
  ('d0000000-0000-4000-8000-000000000014','Beirut Mezze','مزة بيروت','lebanese','Zamalek',30.0610,31.2180,3,5.0,30,150,25,'12:00','01:00'),
  ('d0000000-0000-4000-8000-000000000015','Crispy Wings Mohandessin','كريسبي وينجز','fried_chicken','Mohandessin',30.0545,31.1985,2,5.0,25,100,15,'12:00','03:00'),
  ('d0000000-0000-4000-8000-000000000016','Hawawshi El Doqqi','حواوشي الدقي','hawawshi','Dokki',30.0375,31.2110,1,4.0,15,0,20,'11:00','02:00'),
  ('d0000000-0000-4000-8000-000000000017','Koshary Sayeda','كشري السيدة','koshary','Dokki',30.0400,31.2100,1,4.0,15,0,10,'10:00','02:00'),
  ('d0000000-0000-4000-8000-000000000018','Aleppo Kitchen','مطبخ حلب','syrian','Mohandessin',30.0580,31.2030,2,5.0,25,100,20,'12:00','02:00'),
  ('d0000000-0000-4000-8000-000000000019','Zamalek Sushi Bar','زمالك سوشي بار','sushi','Zamalek',30.0655,31.2215,4,5.5,35,250,30,'13:00','00:00'),
  ('d0000000-0000-4000-8000-000000000020','Dowal Grill','مشويات الدول','grill','Mohandessin',30.0525,31.2020,3,5.0,30,150,30,'13:00','02:00'),
  -- Heliopolis / Nasr City
  ('d0000000-0000-4000-8000-000000000021','Korba Pizza','بيتزا الكوربة','pizza','Heliopolis',30.0900,31.3225,2,5.0,25,100,25,'12:00','01:00'),
  ('d0000000-0000-4000-8000-000000000022','Heliopolis Burger Co.','هليوبوليس برجر','burger','Heliopolis',30.0925,31.3270,3,5.0,30,150,20,'12:00','02:00'),
  ('d0000000-0000-4000-8000-000000000023','Akkad Fish','أسماك العقاد','seafood','Nasr City',30.0580,31.3380,3,5.5,30,200,35,'12:00','00:00'),
  ('d0000000-0000-4000-8000-000000000024','Foul El Sabaa','فول السبع','foul_taameya','Nasr City',30.0550,31.3430,1,4.0,15,0,10,'07:00','15:00'),
  ('d0000000-0000-4000-8000-000000000025','Damascus Gate','باب دمشق','syrian','Nasr City',30.0600,31.3460,2,5.0,25,100,20,'12:00','02:00'),
  ('d0000000-0000-4000-8000-000000000026','Merghany Grill','مشويات الميرغني','grill','Heliopolis',30.0880,31.3300,3,5.0,30,150,30,'13:00','01:00'),
  ('d0000000-0000-4000-8000-000000000027','Golden Fried Chicken','جولدن فرايد تشيكن','fried_chicken','Nasr City',30.0530,31.3400,2,5.0,25,100,15,'12:00','03:00'),
  ('d0000000-0000-4000-8000-000000000028','Feteer Heliopolis','فطير مصر الجديدة','feteer','Heliopolis',30.0945,31.3240,2,4.5,20,0,25,'09:00','02:00'),
  ('d0000000-0000-4000-8000-000000000029','Basbousa & Co.','بسبوسة وشركاه','sweets','Heliopolis',30.0915,31.3205,2,5.0,20,80,10,'12:00','03:00'),
  ('d0000000-0000-4000-8000-000000000030','Roxy Koshary','كشري روكسي','koshary','Heliopolis',30.0870,31.3150,1,4.0,15,0,10,'10:00','02:00'),
  -- New Cairo
  ('d0000000-0000-4000-8000-000000000031','Fifth Steak & Grill','ستيك وجريل الخامس','grill','New Cairo',30.0270,31.4720,4,6.0,35,250,30,'13:00','01:00'),
  ('d0000000-0000-4000-8000-000000000032','Tagamoa Sushi','سوشي التجمع','sushi','New Cairo',30.0290,31.4680,4,6.0,35,250,30,'13:00','00:00'),
  ('d0000000-0000-4000-8000-000000000033','Point 90 Burgers','بوينت 90 برجر','burger','New Cairo',30.0260,31.4750,3,6.0,30,150,20,'12:00','02:00'),
  ('d0000000-0000-4000-8000-000000000034','Cedar Lebanese','الأرز اللبناني','lebanese','New Cairo',30.0300,31.4650,3,6.0,30,150,25,'12:00','01:00'),
  ('d0000000-0000-4000-8000-000000000035','Spice Route','طريق التوابل','indian','New Cairo',30.0240,31.4700,3,6.0,30,200,30,'13:00','00:00'),
  ('d0000000-0000-4000-8000-000000000036','Napoli 90','نابولي 90','pizza','New Cairo',30.0285,31.4790,3,6.0,25,100,25,'12:00','01:00'),
  ('d0000000-0000-4000-8000-000000000037','Red Sea Seafood','سي فود البحر الأحمر','seafood','New Cairo',30.0225,31.4660,4,6.0,35,250,35,'12:00','00:00'),
  ('d0000000-0000-4000-8000-000000000038','Tagamoa Shawarma','شاورما التجمع','shawarma','New Cairo',30.0310,31.4730,2,5.5,20,0,15,'11:00','03:00'),
  ('d0000000-0000-4000-8000-000000000039','Crispy Hut','كريسبي هت','fried_chicken','New Cairo',30.0255,31.4620,2,6.0,25,100,15,'12:00','03:00'),
  ('d0000000-0000-4000-8000-000000000040','Pasta Fresca','باستا فريسكا','italian','New Cairo',30.0275,31.4770,3,6.0,30,200,25,'12:00','00:00')
) as v(id, name, name_ar, cuisine, area, lat, lng, price_level, radius, fee, min_order, prep, opens, closes)
on conflict (id) do nothing;

-- Same cuisine, different kitchen: price follows the restaurant's level,
-- rounded to the nearest 5 EGP like real menus.
insert into public.menu_items
  (restaurant_id, name, name_ar, description, image_url, price, category, tags, taste_vector_base)
select
  r.id, m.name, m.name_ar, m.description, '',
  round(m.price * case r.price_level when 1 then 0.85 when 2 then 1.0 when 3 then 1.2 else 1.45 end / 5) * 5,
  m.category, m.tags,
  (select coalesce(jsonb_object_agg(t, 1), '{}'::jsonb) from unnest(m.tags) t where t ~ '^[a-z]')
from public.restaurants r
join demo_menu m on m.cuisine = r.cuisine
where r.is_demo
  and r.id::text like 'd0000000-%'
  and not exists (
    select 1 from public.menu_items mi where mi.restaurant_id = r.id and mi.name = m.name
  );

drop table demo_menu;
