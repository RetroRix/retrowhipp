/* Meal Planner — data: stores, price book, recipe library.
   Prices are a built-in price book (Tier 2/3 estimates, per SPEC.md) — every
   price in the app is labelled with this source + date. No live store API in v1. */
'use strict';

const PRICEBOOK = { source: 'Built-in price book', date: 'Dec 27, 2026', tier: 'ESTIMATE' };

const STORES = [
  { id: 'walmart',    name: 'Walmart',     sub: 'El Paso · East', mult: 1.00, icon: '🛒' },
  { id: 'albertsons', name: 'Albertsons',  sub: 'El Paso',        mult: 1.08, icon: '🥬' },
  { id: 'wholefoods', name: 'Whole Foods', sub: 'El Paso · West', mult: 1.25, icon: '🌿' },
  { id: 'costco',     name: 'Costco',      sub: 'Bulk mode',      mult: 1.00, icon: '📦', bulk: true },
  { id: 'target',     name: 'Target',      sub: 'El Paso',        mult: 1.02, icon: '🎯' },
];
const storeById = id => STORES.find(s => s.id === id) || STORES[0];

const AISLES = {
  meat:    'Meat & Seafood',
  produce: 'Produce',
  pantry:  'Pantry',
  dairy:   'Dairy & Eggs',
  bakery:  'Bakery',
  frozen:  'Frozen',
};
const AISLE_ORDER = ['meat', 'produce', 'dairy', 'bakery', 'pantry', 'frozen'];

/* Ingredient tuple: [name, qtyPerServing, unit, aisle, packQty, packPrice, packLabel]
   Grocery math: packs = ceil(totalQtyNeeded / packQty); you pay packs × packPrice
   (the pack you actually buy — never per-tablespoon). */
function ing(n, q, u, a, pq, pp, pl) { return { n, q, u, a, pq, pp, pl }; }

const RECIPES = [
 { id:'bolognese', name:'Lentil Spaghetti Bolognese', img:'img/bolognese.jpg', time:35, kcal:580, pro:24, carbs:78, fat:18, cps:1.99, protein:'lentils',
   tags:['comfort','family','batch','plantforward','antiinflammatory'], diet:['vegetarian','vegan','dairyfree'], equip:['stove'],
   ingredients:[ ing('Spaghetti',2,'oz','pantry',16,1.48,'16 oz box'), ing('Brown lentils',0.4,'cup','pantry',16,1.24,'1 lb bag'), ing('Crushed tomatoes',0.5,'can','pantry',1,1.12,'14 oz can'), ing('Yellow onion',0.25,'ct','produce',1,0.78,'each'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Carrots',0.5,'ct','produce',6,1.24,'2 lb bag'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Boil spaghetti in salted water until al dente; save a cup of pasta water.','Simmer lentils in water 20 min until tender; drain.','Soften onion, carrot and garlic in olive oil 5 min.','Add crushed tomatoes and lentils; simmer 10 min, loosening with pasta water.','Toss pasta through the sauce and serve.'] },
 { id:'gochujang', name:'Sticky Gochujang Chicken', img:'img/gochujang.webp', time:30, kcal:750, pro:52, carbs:62, fat:30, cps:4.49, protein:'chicken',
   tags:['quick','highprotein','meatlover'], diet:['dairyfree'], equip:['stove'],
   ingredients:[ ing('Chicken thighs',0.5,'lb','meat',2,6.96,'2 lb pack'), ing('Gochujang paste',0.75,'tbsp','pantry',12,4.48,'8 oz tub'), ing('Soy sauce',0.5,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Honey',0.25,'tbsp','pantry',24,3.98,'12 oz bottle'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Sesame greens',0.5,'bag','produce',2,3.44,'2 bags'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag') ],
   steps:['Whisk gochujang, soy, honey and garlic into a glaze.','Sear chicken 6 min per side until cooked through; brush with glaze.','Wilt the sesame greens in the pan juices.','Serve over jasmine rice with sesame on top.'] },
 { id:'cod', name:'Smoky Paprika Cod', img:'img/cod.jpg', time:25, kcal:540, pro:44, carbs:38, fat:22, cps:3.77, protein:'fish',
   tags:['quick','healthy','lowcarb','antiinflammatory'], diet:['dairyfree','glutenfree','pescatarian','keto'], equip:['oven','stove'],
   ingredients:[ ing('Cod fillets',0.4,'lb','meat',1.5,9.72,'1.5 lb pack'), ing('Smoked paprika',0.25,'tsp','pantry',40,2.98,'2.5 oz jar'), ing('Baby potatoes',0.4,'lb','produce',3,2.48,'3 lb bag'), ing('Green beans',0.3,'lb','produce',2,2.24,'2 lb bag'), ing('Lemon',0.25,'ct','produce',4,1.92,'4 ct bag'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Heat oven to 425°F. Toss potatoes with oil and paprika; roast 15 min.','Rub cod with paprika, salt and lemon zest.','Add cod and green beans to the pan; roast 10–12 min more.','Serve with lemon wedges.'] },
 { id:'bhuna', name:'Chicken Bhuna & Rice', img:'img/bhuna.jpg', time:40, kcal:690, pro:48, carbs:64, fat:26, cps:2.13, protein:'chicken',
   tags:['comfort','batch','family'], diet:['dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.5,'lb','meat',2,11.44,'2 lb pack'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Crushed tomatoes',0.5,'can','pantry',1,1.12,'14 oz can'), ing('Bhuna spice blend',1,'tsp','pantry',30,3.48,'2 oz jar'), ing('Fresh ginger',0.25,'oz','produce',4,1.48,'4 oz piece'), ing('Basmati rice',0.5,'cup','pantry',8,4.48,'4 lb bag'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)') ],
   steps:['Brown the chicken in a hot pan; set aside.','Cook onion, ginger and garlic until deep golden — this is the bhuna base.','Add spices and tomatoes; reduce until thick and glossy.','Return chicken, simmer 10 min. Serve over basmati rice.'] },
 { id:'burritobowl', name:'Chicken Burrito Bowls', img:'img/burrito.jpg', time:30, kcal:640, pro:46, carbs:58, fat:24, cps:4.49, protein:'chicken',
   tags:['family','highprotein','batch'], diet:['glutenfree','dairyfree'], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.5,'lb','meat',2,11.44,'2 lb pack'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Black beans',0.5,'can','pantry',1,0.98,'15 oz can'), ing('Corn kernels',0.4,'cup','frozen',4,1.48,'12 oz bag'), ing('Avocado',0.5,'ct','produce',4,3.96,'4 ct bag'), ing('Lime',0.5,'ct','produce',4,1.92,'4 ct bag'), ing('Salsa',0.25,'cup','pantry',2,2.98,'16 oz jar') ],
   steps:['Cook rice; stir in lime juice and a pinch of salt.','Season and sear the chicken; slice.','Warm beans and corn with a spoon of salsa.','Build bowls: rice, beans, corn, chicken, avocado, salsa on top.'] },
 { id:'tacos', name:'Beef Tacos', img:'img/tacos.jpg', time:20, kcal:620, pro:38, carbs:44, fat:32, cps:3.4, protein:'beef',
   tags:['quick','family','meatlover','comfort'], diet:['dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Ground beef',0.4,'lb','meat',3,11.97,'3 lb pack'), ing('Corn tortillas',3,'ct','bakery',12,1.98,'12 ct pack'), ing('Taco seasoning',1,'tsp','pantry',24,1.48,'1 oz packet ×4'), ing('Yellow onion',0.25,'ct','produce',1,0.78,'each'), ing('Lime',0.5,'ct','produce',4,1.92,'4 ct bag'), ing('Shredded lettuce',0.5,'cup','produce',4,1.78,'8 oz bag'), ing('Salsa',0.25,'cup','pantry',2,2.98,'16 oz jar') ],
   steps:['Brown the beef; drain. Stir in taco seasoning and a splash of water.','Char the tortillas over the burner or in a dry pan.','Fill with beef, onion, lettuce and salsa.','Serve with lime wedges.'] },
 { id:'salmonbowl', name:'Salmon Rice Bowls', img:'img/salmonbowl.webp', time:25, kcal:610, pro:42, carbs:52, fat:25, cps:4.85, protein:'fish',
   tags:['healthy','highprotein','antiinflammatory','quick'], diet:['dairyfree','pescatarian','glutenfree'], equip:['stove','ricecooker'],
   ingredients:[ ing('Salmon fillets',0.4,'lb','meat',2,12.94,'2 lb pack'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Cucumber',0.5,'ct','produce',1,0.88,'each'), ing('Edamame',0.4,'cup','frozen',3,2.48,'12 oz bag'), ing('Soy sauce',0.5,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Avocado',0.5,'ct','produce',4,3.96,'4 ct bag'), ing('Sesame seeds',0.5,'tsp','pantry',20,2.48,'2 oz jar') ],
   steps:['Cook rice (rice cooker or pot).','Sear salmon skin-side down 5 min; flip 1 min. Flake into chunks.','Slice cucumber and avocado; steam edamame.','Bowl it up, drizzle soy, shower with sesame.'] },
 { id:'tuscan', name:'Creamy Tuscan Pasta', img:'img/tuscan.webp', time:30, kcal:720, pro:40, carbs:66, fat:32, cps:3.6, protein:'chicken',
   tags:['comfort','family'], diet:[], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.4,'lb','meat',2,11.44,'2 lb pack'), ing('Penne pasta',2,'oz','pantry',16,1.48,'16 oz box'), ing('Heavy cream',0.25,'cup','dairy',4,3.24,'1 qt carton'), ing('Sun-dried tomatoes',0.25,'cup','pantry',2,3.48,'8 oz jar'), ing('Baby spinach',1,'cup','produce',4,2.98,'5 oz tub'), ing('Parmesan',0.25,'cup','dairy',4,3.98,'8 oz wedge'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)') ],
   steps:['Boil penne; reserve pasta water.','Sear chicken slices; set aside.','Simmer cream, garlic and sun-dried tomatoes 3 min.','Wilt spinach, return chicken and pasta, toss with parmesan.'] },
 { id:'fajitas', name:'Chicken Fajitas', img:'img/fajitas.jpg', time:25, kcal:590, pro:44, carbs:46, fat:24, cps:3.25, protein:'chicken',
   tags:['quick','family','highprotein'], diet:['dairyfree'], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.5,'lb','meat',2,11.44,'2 lb pack'), ing('Bell peppers',0.75,'ct','produce',3,2.94,'3 ct pack'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Flour tortillas',2,'ct','bakery',10,2.48,'10 ct pack'), ing('Fajita seasoning',1,'tsp','pantry',24,1.48,'1 oz packet ×4'), ing('Lime',0.5,'ct','produce',4,1.92,'4 ct bag'), ing('Sour cream',0.25,'cup','dairy',4,1.98,'16 oz tub') ],
   steps:['Slice chicken, peppers and onion into strips.','Sear chicken hard in a hot skillet; set aside.','Char peppers and onion; return chicken with seasoning.','Serve in warm tortillas with lime and sour cream.'] },
 { id:'scampi', name:'Shrimp Scampi Pasta', img:'img/scampi.jpg', time:20, kcal:560, pro:36, carbs:58, fat:20, cps:4.7, protein:'shrimp',
   tags:['quick','family'], diet:['pescatarian'], equip:['stove'],
   ingredients:[ ing('Raw shrimp',0.35,'lb','meat',2,13.96,'2 lb bag'), ing('Spaghetti',2,'oz','pantry',16,1.48,'16 oz box'), ing('Butter',1,'tbsp','dairy',32,3.98,'8 oz (2 sticks)'), ing('Garlic',2,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Lemon',0.5,'ct','produce',4,1.92,'4 ct bag'), ing('Parsley bunch',0.25,'ct','produce',1,0.88,'1 bunch'), ing('White wine',0.25,'cup','pantry',3,9.98,'750 ml bottle') ],
   steps:['Boil spaghetti; save pasta water.','Sizzle garlic in butter; add shrimp 2 min per side.','Splash in wine and lemon; reduce 1 min.','Toss pasta through with parsley and pasta water.'] },
 { id:'stirfry', name:'Crispy Tofu Stir-Fry', img:'img/stirfry.webp', time:25, kcal:520, pro:26, carbs:54, fat:22, cps:2.6, protein:'tofu',
   tags:['plantforward','healthy','quick','antiinflammatory'], diet:['vegetarian','vegan','dairyfree'], equip:['stove','ricecooker'],
   ingredients:[ ing('Extra-firm tofu',0.35,'lb','produce',1,2.28,'14 oz block'), ing('Broccoli florets',1,'cup','produce',4,2.48,'12 oz bag'), ing('Bell peppers',0.5,'ct','produce',3,2.94,'3 ct pack'), ing('Soy sauce',1,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Fresh ginger',0.25,'oz','produce',4,1.48,'4 oz piece'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Sesame oil',0.5,'tbsp','pantry',20,3.48,'5 oz bottle') ],
   steps:['Press and cube tofu; crisp in a hot pan.','Stir-fry broccoli and peppers 4 min, keeping the bite.','Add ginger, soy and sesame oil; toss tofu back in.','Serve over jasmine rice.'] },
 { id:'chili', name:'Slow Cooker Beef Chili', img:'img/chili.webp', time:360, kcal:640, pro:42, carbs:48, fat:30, cps:2.9, protein:'beef',
   tags:['batch','comfort','family','meatlover'], diet:['glutenfree','dairyfree'], equip:['slowcooker','stove'],
   ingredients:[ ing('Ground beef',0.5,'lb','meat',3,11.97,'3 lb pack'), ing('Kidney beans',0.5,'can','pantry',1,1.08,'15 oz can'), ing('Crushed tomatoes',0.5,'can','pantry',1,1.12,'14 oz can'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Chili powder',1,'tsp','pantry',30,2.48,'2.5 oz jar'), ing('Cheddar block',0.25,'cup','dairy',4,2.48,'8 oz block') ],
   steps:['Brown beef and onion; drain.','Load the slow cooker with everything but the cheddar.','Cook low 6 hours (or high 3).','Serve with grated cheddar on top.'] },
 { id:'pulledpork', name:'BBQ Pulled Pork Sandwiches', img:'img/pulledpork.jpg', time:420, kcal:680, pro:45, carbs:52, fat:31, cps:2.7, protein:'pork',
   tags:['batch','comfort','meatlover','family'], diet:['dairyfree'], equip:['slowcooker'],
   ingredients:[ ing('Pork shoulder',0.5,'lb','meat',4,7.96,'4 lb roast'), ing('BBQ sauce',0.25,'cup','pantry',3,2.48,'18 oz bottle'), ing('Burger buns',1,'ct','bakery',8,2.98,'8 ct pack'), ing('Coleslaw mix',0.5,'cup','produce',4,1.88,'14 oz bag'), ing('Pickles',2,'ct','pantry',10,2.98,'24 oz jar'), ing('Brown sugar',0.5,'tbsp','pantry',60,2.24,'2 lb bag') ],
   steps:['Rub pork with brown sugar, salt and paprika.','Slow cook low 7 hours until it falls apart.','Shred and toss with BBQ sauce.','Pile onto buns with coleslaw and pickles.'] },
 { id:'tikka', name:'Chicken Tikka Masala', img:'img/tikka.jpg', time:35, kcal:660, pro:47, carbs:56, fat:27, cps:3.8, protein:'chicken',
   tags:['comfort','family','batch'], diet:['glutenfree'], equip:['stove'],
   ingredients:[ ing('Chicken thighs',0.5,'lb','meat',2,6.96,'2 lb pack'), ing('Tikka masala sauce',0.5,'cup','pantry',2,3.68,'15 oz jar'), ing('Greek yogurt',0.25,'cup','dairy',4,3.48,'32 oz tub'), ing('Basmati rice',0.5,'cup','pantry',8,4.48,'4 lb bag'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Fresh ginger',0.25,'oz','produce',4,1.48,'4 oz piece'), ing('Naan',1,'ct','bakery',4,2.98,'4 ct pack') ],
   steps:['Marinate chicken in yogurt and spices 10 min (or overnight).','Sear chicken; set aside.','Simmer tikka sauce with garlic and ginger; return chicken 8 min.','Serve over basmati with warm naan.'] },
 { id:'greekbowl', name:'Greek Chicken Bowls', img:'img/greekbowl.jpg', time:30, kcal:590, pro:45, carbs:48, fat:23, cps:3.55, protein:'chicken',
   tags:['healthy','highprotein','family'], diet:['glutenfree'], equip:['stove','ricecooker'],
   ingredients:[ ing('Chicken breast',0.5,'lb','meat',2,11.44,'2 lb pack'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Cucumber',0.5,'ct','produce',1,0.88,'each'), ing('Cherry tomatoes',0.5,'cup','produce',2,2.98,'1 pint'), ing('Feta',0.25,'cup','dairy',3,3.48,'6 oz tub'), ing('Kalamata olives',0.25,'cup','pantry',2,3.24,'9.5 oz jar'), ing('Greek yogurt',0.25,'cup','dairy',4,3.48,'32 oz tub') ],
   steps:['Cook rice. Season and sear the chicken; rest and slice.','Chop cucumber and tomatoes.','Stir yogurt with garlic and lemon for a quick tzatziki.','Bowl: rice, chicken, veg, feta, olives, tzatziki.'] },
 { id:'teriyaki', name:'Teriyaki Chicken Bowls', img:'img/teriyaki.webp', time:25, kcal:630, pro:46, carbs:66, fat:19, cps:3.15, protein:'chicken',
   tags:['quick','family','highprotein'], diet:['dairyfree'], equip:['stove','ricecooker'],
   ingredients:[ ing('Chicken thighs',0.5,'lb','meat',2,6.96,'2 lb pack'), ing('Teriyaki sauce',0.25,'cup','pantry',3,2.78,'15 oz bottle'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Broccoli florets',1,'cup','produce',4,2.48,'12 oz bag'), ing('Carrots',0.5,'ct','produce',6,1.24,'2 lb bag'), ing('Sesame seeds',0.5,'tsp','pantry',20,2.48,'2 oz jar') ],
   steps:['Cook rice.','Sear chicken; glaze with teriyaki until sticky.','Steam broccoli and carrots.','Serve over rice with sesame.'] },
 { id:'chickpeacurry', name:'Chickpea Curry', img:'img/chickpeacurry.jpg', time:30, kcal:540, pro:19, carbs:68, fat:21, cps:2.2, protein:'chickpea',
   tags:['plantforward','healthy','batch','antiinflammatory','lowcal'], diet:['vegetarian','vegan','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Chickpeas',1,'can','pantry',1,1.04,'15 oz can'), ing('Coconut milk',0.5,'can','pantry',1,1.78,'13.5 oz can'), ing('Curry powder',1,'tsp','pantry',30,2.98,'2 oz jar'), ing('Baby spinach',1,'cup','produce',4,2.98,'5 oz tub'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Basmati rice',0.5,'cup','pantry',8,4.48,'4 lb bag') ],
   steps:['Soften onion; bloom the curry powder in the oil.','Add chickpeas and coconut milk; simmer 12 min.','Wilt in the spinach.','Serve over basmati rice.'] },
 { id:'sheetpan', name:'Sheet Pan Sausage & Veggies', img:'img/sheetpan.jpg', time:35, kcal:610, pro:28, carbs:42, fat:36, cps:3.3, protein:'sausage',
   tags:['family','batch','comfort'], diet:['glutenfree','dairyfree'], equip:['oven'],
   ingredients:[ ing('Smoked sausage',0.35,'lb','meat',1,4.48,'14 oz link'), ing('Baby potatoes',0.5,'lb','produce',3,2.48,'3 lb bag'), ing('Bell peppers',0.5,'ct','produce',3,2.94,'3 ct pack'), ing('Zucchini',0.5,'ct','produce',1,0.98,'each'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Heat oven to 425°F.','Chop everything chunky; toss with oil and seasoning on the pan.','Roast 25–30 min, turning once, until edges char.','Serve straight from the pan.'] },
 { id:'soup', name:'Chicken Noodle Soup', img:'img/soup.webp', time:40, kcal:480, pro:38, carbs:44, fat:16, cps:2.45, protein:'chicken',
   tags:['comfort','batch','family','lowcal','healthy'], diet:['dairyfree'], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.4,'lb','meat',2,11.44,'2 lb pack'), ing('Egg noodles',1.5,'oz','pantry',12,1.78,'12 oz bag'), ing('Carrots',1,'ct','produce',6,1.24,'2 lb bag'), ing('Celery',1,'stalk','produce',8,1.68,'1 bunch'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Chicken broth',1,'cup','pantry',4,2.48,'32 oz carton') ],
   steps:['Simmer onion, carrot and celery in broth 8 min.','Add chicken; poach 12 min, then shred.','Add noodles; cook 7 min.','Return chicken, season, serve.'] },
 { id:'beefstirfry', name:'Beef & Broccoli Stir-Fry', img:'img/beefstirfry.webp', time:25, kcal:600, pro:44, carbs:50, fat:24, cps:3.9, protein:'beef',
   tags:['quick','highprotein','family'], diet:['dairyfree'], equip:['stove','ricecooker'],
   ingredients:[ ing('Beef stir-fry strips',0.4,'lb','meat',2,12.48,'2 lb pack'), ing('Broccoli florets',1.25,'cup','produce',4,2.48,'12 oz bag'), ing('Soy sauce',1,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Fresh ginger',0.25,'oz','produce',4,1.48,'4 oz piece'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Brown sugar',0.5,'tbsp','pantry',60,2.24,'2 lb bag') ],
   steps:['Cook rice. Sear beef in batches; set aside.','Char broccoli 3 min.','Add soy, sugar, garlic, ginger and a splash of water; glaze.','Return beef; serve over rice.'] },
 { id:'pizza', name:'Homemade Margherita Pizza', img:'img/pizza.jpg', time:30, kcal:590, pro:24, carbs:72, fat:22, cps:2.35, protein:'cheese',
   tags:['family','comfort','vegetarian-ok'], diet:['vegetarian'], equip:['oven'],
   ingredients:[ ing('Pizza dough',0.25,'ct','bakery',1,1.98,'1 lb ball'), ing('Crushed tomatoes',0.25,'can','pantry',1,1.12,'14 oz can'), ing('Fresh mozzarella',0.3,'lb','dairy',1,3.98,'8 oz ball ×2'), ing('Basil bunch',0.25,'ct','produce',1,1.98,'1 bunch'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)') ],
   steps:['Heat oven as hot as it goes, with the pan inside.','Stretch dough; top with tomato, mozzarella, garlic oil.','Bake 10–12 min until blistered.','Finish with basil and a thread of olive oil.'] },
 { id:'friedrice', name:'Veggie Egg Fried Rice', img:'img/friedrice.webp', time:15, kcal:510, pro:17, carbs:64, fat:20, cps:1.85, protein:'egg',
   tags:['quick','plantforward','family','lowcal'], diet:['vegetarian','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Jasmine rice',0.6,'cup','pantry',8,3.98,'4 lb bag'), ing('Eggs',2,'ct','dairy',12,2.98,'12 ct carton'), ing('Frozen peas & carrots',0.5,'cup','frozen',3,1.38,'12 oz bag'), ing('Soy sauce',1,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Green onions',1,'ct','produce',6,0.68,'1 bunch'), ing('Sesame oil',0.5,'tbsp','pantry',20,3.48,'5 oz bottle') ],
   steps:['Scramble eggs in a ripping-hot pan; set aside.','Fry cold rice until edges crisp.','Add peas & carrots, soy and sesame oil.','Fold eggs back in; top with green onions.'] },
 { id:'beantacos', name:'Black Bean Tacos', img:'img/beantacos.jpg', time:20, kcal:530, pro:19, carbs:66, fat:20, cps:2.05, protein:'beans',
   tags:['quick','plantforward','family','lowcal'], diet:['vegetarian','vegan','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Black beans',1,'can','pantry',1,0.98,'15 oz can'), ing('Corn tortillas',3,'ct','bakery',12,1.98,'12 ct pack'), ing('Avocado',0.5,'ct','produce',4,3.96,'4 ct bag'), ing('Lime',0.5,'ct','produce',4,1.92,'4 ct bag'), ing('Taco seasoning',1,'tsp','pantry',24,1.48,'1 oz packet ×4'), ing('Shredded lettuce',0.5,'cup','produce',4,1.78,'8 oz bag'), ing('Salsa',0.25,'cup','pantry',2,2.98,'16 oz jar') ],
   steps:['Simmer beans with taco seasoning; mash a few for body.','Char tortillas.','Fill with beans, avocado, lettuce and salsa.','Lime over everything.'] },
 { id:'airsalmon', name:'Air Fryer Salmon & Greens', img:'img/airsalmon.webp', time:18, kcal:520, pro:43, carbs:22, fat:28, cps:4.6, protein:'fish',
   tags:['quick','healthy','lowcarb','keto','antiinflammatory','highprotein'], diet:['pescatarian','glutenfree','dairyfree','keto'], equip:['airfryer'],
   ingredients:[ ing('Salmon fillets',0.4,'lb','meat',2,12.94,'2 lb pack'), ing('Asparagus',0.4,'lb','produce',1,2.98,'1 lb bunch'), ing('Lemon',0.25,'ct','produce',4,1.92,'4 ct bag'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle'), ing('Dill bunch',0.25,'ct','produce',1,1.48,'1 bunch') ],
   steps:['Rub salmon with garlic, lemon zest and oil.','Air fry at 400°F for 8–10 min.','Air fry asparagus alongside for the last 6 min.','Serve with dill and lemon.'] },
 { id:'primavera', name:'Pasta Primavera', img:'img/primavera.webp', time:25, kcal:540, pro:19, carbs:70, fat:20, cps:2.3, protein:'veg',
   tags:['plantforward','healthy','family','quick'], diet:['vegetarian'], equip:['stove'],
   ingredients:[ ing('Penne pasta',2,'oz','pantry',16,1.48,'16 oz box'), ing('Zucchini',0.5,'ct','produce',1,0.98,'each'), ing('Cherry tomatoes',0.5,'cup','produce',2,2.98,'1 pint'), ing('Bell peppers',0.5,'ct','produce',3,2.94,'3 ct pack'), ing('Parmesan',0.25,'cup','dairy',4,3.98,'8 oz wedge'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Boil penne; reserve pasta water.','Sizzle garlic; add peppers and zucchini 4 min.','Burst the cherry tomatoes into a sauce.','Toss pasta through with parmesan and pasta water.'] },
 { id:'meatballs', name:'Turkey Meatballs & Spaghetti', img:'img/meatballs.jpg', time:35, kcal:650, pro:42, carbs:62, fat:25, cps:3.1, protein:'turkey',
   tags:['family','comfort','batch','highprotein'], diet:['dairyfree'], equip:['stove','oven'],
   ingredients:[ ing('Ground turkey',0.45,'lb','meat',3,11.44,'3 lb pack'), ing('Spaghetti',2,'oz','pantry',16,1.48,'16 oz box'), ing('Crushed tomatoes',0.5,'can','pantry',1,1.12,'14 oz can'), ing('Breadcrumbs',0.25,'cup','pantry',6,1.68,'15 oz canister'), ing('Eggs',0.5,'ct','dairy',12,2.98,'12 ct carton'), ing('Yellow onion',0.25,'ct','produce',1,0.78,'each'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)') ],
   steps:['Mix turkey, breadcrumbs, egg, onion and garlic; roll balls.','Brown meatballs; simmer in crushed tomatoes 15 min.','Boil spaghetti.','Serve meatballs and sauce over spaghetti.'] },
];

const CHIP_DEFS = [
  ['quick','Quick prep'], ['highprotein','High protein'], ['family','Family favorites'],
  ['healthy','Healthy'], ['lowcarb','Low carb'], ['comfort','Comfort food'],
  ['plantforward','Plant-forward'], ['batch','Batch cook'], ['lowcal','Low calorie'],
  ['lowsugar','Lower sugar'], ['antiinflammatory','Anti-inflammatory'], ['meatlover','Meat lover'],
];
const EQUIP_DEFS = [
  ['stove','Stove'], ['oven','Oven'], ['airfryer','Air fryer'], ['microwave','Microwave'],
  ['ricecooker','Rice cooker'], ['slowcooker','Slow cooker'],
];
const DIET_DEFS = [
  ['everything','Everything'], ['vegetarian','Vegetarian'], ['vegan','Vegan'],
  ['pescatarian','Pescatarian'], ['keto','Keto'], ['dairyfree','Dairy-free'], ['glutenfree','Gluten-free'],
];
const COMMON_EXCLUDES = ['Olives','Mushrooms','Cilantro','Peanuts','Shrimp','Spicy heat','Bell peppers','Onion'];
const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
