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
/* Custom stores (added by the user in the app — a dad's Smith's, a friend's
   H-E-B) live in state; app.js points CUSTOM_STORES at S.customStores.
   A store is just a name + a price multiplier + an optional bulk flag —
   aisles, packs and lists are already store-agnostic. */
let CUSTOM_STORES = [];
const allStores = () => STORES.concat(CUSTOM_STORES);
const storeById = id => allStores().find(s => s.id === id) || STORES[0];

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
 { id:'bolognese', mealType:'dinner', name:'Lentil Spaghetti Bolognese', img:'img/bolognese.jpg', time:35, kcal:580, pro:24, carbs:78, fat:18, cps:1.99, protein:'lentils',
   tags:['comfort','family','batch','plantforward','antiinflammatory'], diet:['vegetarian','vegan','dairyfree'], equip:['stove'],
   ingredients:[ ing('Spaghetti',2,'oz','pantry',16,1.48,'16 oz box'), ing('Brown lentils',0.4,'cup','pantry',16,1.24,'1 lb bag'), ing('Crushed tomatoes',0.5,'can','pantry',1,1.12,'14 oz can'), ing('Yellow onion',0.25,'ct','produce',1,0.78,'each'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Carrots',0.5,'ct','produce',6,1.24,'2 lb bag'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Boil spaghetti in salted water until al dente; save a cup of pasta water.','Simmer lentils in water 20 min until tender; drain.','Soften onion, carrot and garlic in olive oil 5 min.','Add crushed tomatoes and lentils; simmer 10 min, loosening with pasta water.','Toss pasta through the sauce and serve.'] },
 { id:'gochujang', mealType:'dinner', name:'Sticky Gochujang Chicken', img:'img/gochujang.webp', time:30, kcal:750, pro:52, carbs:62, fat:30, cps:4.49, protein:'chicken',
   tags:['quick','highprotein','meatlover'], diet:['dairyfree'], equip:['stove'],
   ingredients:[ ing('Chicken thighs',0.5,'lb','meat',2,6.96,'2 lb pack'), ing('Gochujang paste',0.75,'tbsp','pantry',12,4.48,'8 oz tub'), ing('Soy sauce',0.5,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Honey',0.25,'tbsp','pantry',24,3.98,'12 oz bottle'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Sesame greens',0.5,'bag','produce',2,3.44,'2 bags'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag') ],
   steps:['Whisk gochujang, soy, honey and garlic into a glaze.','Sear chicken 6 min per side until cooked through; brush with glaze.','Wilt the sesame greens in the pan juices.','Serve over jasmine rice with sesame on top.'] },
 { id:'cod', mealType:'dinner', name:'Smoky Paprika Cod', img:'img/cod.jpg', time:25, kcal:540, pro:44, carbs:38, fat:22, cps:3.77, protein:'fish',
   tags:['quick','healthy','lowcarb','antiinflammatory'], diet:['dairyfree','glutenfree','pescatarian','keto'], equip:['oven','stove'],
   ingredients:[ ing('Cod fillets',0.4,'lb','meat',1.5,9.72,'1.5 lb pack'), ing('Smoked paprika',0.25,'tsp','pantry',40,2.98,'2.5 oz jar'), ing('Baby potatoes',0.4,'lb','produce',3,2.48,'3 lb bag'), ing('Green beans',0.3,'lb','produce',2,2.24,'2 lb bag'), ing('Lemon',0.25,'ct','produce',4,1.92,'4 ct bag'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Heat oven to 425°F. Toss potatoes with oil and paprika; roast 15 min.','Rub cod with paprika, salt and lemon zest.','Add cod and green beans to the pan; roast 10–12 min more.','Serve with lemon wedges.'] },
 { id:'bhuna', mealType:'dinner', name:'Chicken Bhuna & Rice', img:'img/bhuna.jpg', time:40, kcal:690, pro:48, carbs:64, fat:26, cps:2.13, protein:'chicken',
   tags:['comfort','batch','family'], diet:['dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.5,'lb','meat',2,11.44,'2 lb pack'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Crushed tomatoes',0.5,'can','pantry',1,1.12,'14 oz can'), ing('Bhuna spice blend',1,'tsp','pantry',30,3.48,'2 oz jar'), ing('Fresh ginger',0.25,'oz','produce',4,1.48,'4 oz piece'), ing('Basmati rice',0.5,'cup','pantry',8,4.48,'4 lb bag'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)') ],
   steps:['Brown the chicken in a hot pan; set aside.','Cook onion, ginger and garlic until deep golden — this is the bhuna base.','Add spices and tomatoes; reduce until thick and glossy.','Return chicken, simmer 10 min. Serve over basmati rice.'] },
 { id:'burritobowl', mealType:'dinner', name:'Chicken Burrito Bowls', img:'img/burrito.jpg', time:30, kcal:640, pro:46, carbs:58, fat:24, cps:4.49, protein:'chicken',
   tags:['family','highprotein','batch'], diet:['glutenfree','dairyfree'], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.5,'lb','meat',2,11.44,'2 lb pack'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Black beans',0.5,'can','pantry',1,0.98,'15 oz can'), ing('Corn kernels',0.4,'cup','frozen',4,1.48,'12 oz bag'), ing('Avocado',0.5,'ct','produce',4,3.96,'4 ct bag'), ing('Lime',0.5,'ct','produce',4,1.92,'4 ct bag'), ing('Salsa',0.25,'cup','pantry',2,2.98,'16 oz jar') ],
   steps:['Cook rice; stir in lime juice and a pinch of salt.','Season and sear the chicken; slice.','Warm beans and corn with a spoon of salsa.','Build bowls: rice, beans, corn, chicken, avocado, salsa on top.'] },
 { id:'tacos', mealType:'dinner', name:'Beef Tacos', img:'img/tacos.jpg', time:20, kcal:620, pro:38, carbs:44, fat:32, cps:3.4, protein:'beef',
   tags:['quick','family','meatlover','comfort'], diet:['dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Ground beef',0.4,'lb','meat',3,11.97,'3 lb pack'), ing('Corn tortillas',3,'ct','bakery',12,1.98,'12 ct pack'), ing('Taco seasoning',1,'tsp','pantry',24,1.48,'1 oz packet ×4'), ing('Yellow onion',0.25,'ct','produce',1,0.78,'each'), ing('Lime',0.5,'ct','produce',4,1.92,'4 ct bag'), ing('Shredded lettuce',0.5,'cup','produce',4,1.78,'8 oz bag'), ing('Salsa',0.25,'cup','pantry',2,2.98,'16 oz jar') ],
   steps:['Brown the beef; drain. Stir in taco seasoning and a splash of water.','Char the tortillas over the burner or in a dry pan.','Fill with beef, onion, lettuce and salsa.','Serve with lime wedges.'] },
 { id:'salmonbowl', mealType:'dinner', name:'Salmon Rice Bowls', img:'img/salmonbowl.webp', time:25, kcal:610, pro:42, carbs:52, fat:25, cps:4.85, protein:'fish',
   tags:['healthy','highprotein','antiinflammatory','quick'], diet:['dairyfree','pescatarian','glutenfree'], equip:['stove','ricecooker'],
   ingredients:[ ing('Salmon fillets',0.4,'lb','meat',2,12.94,'2 lb pack'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Cucumber',0.5,'ct','produce',1,0.88,'each'), ing('Edamame',0.4,'cup','frozen',3,2.48,'12 oz bag'), ing('Soy sauce',0.5,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Avocado',0.5,'ct','produce',4,3.96,'4 ct bag'), ing('Sesame seeds',0.5,'tsp','pantry',20,2.48,'2 oz jar') ],
   steps:['Cook rice (rice cooker or pot).','Sear salmon skin-side down 5 min; flip 1 min. Flake into chunks.','Slice cucumber and avocado; steam edamame.','Bowl it up, drizzle soy, shower with sesame.'] },
 { id:'tuscan', mealType:'dinner', name:'Creamy Tuscan Pasta', img:'img/tuscan.webp', time:30, kcal:720, pro:40, carbs:66, fat:32, cps:3.6, protein:'chicken',
   tags:['comfort','family'], diet:[], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.4,'lb','meat',2,11.44,'2 lb pack'), ing('Penne pasta',2,'oz','pantry',16,1.48,'16 oz box'), ing('Heavy cream',0.25,'cup','dairy',4,3.24,'1 qt carton'), ing('Sun-dried tomatoes',0.25,'cup','pantry',2,3.48,'8 oz jar'), ing('Baby spinach',1,'cup','produce',4,2.98,'5 oz tub'), ing('Parmesan',0.25,'cup','dairy',4,3.98,'8 oz wedge'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)') ],
   steps:['Boil penne; reserve pasta water.','Sear chicken slices; set aside.','Simmer cream, garlic and sun-dried tomatoes 3 min.','Wilt spinach, return chicken and pasta, toss with parmesan.'] },
 { id:'fajitas', mealType:'dinner', name:'Chicken Fajitas', img:'img/fajitas.jpg', time:25, kcal:590, pro:44, carbs:46, fat:24, cps:3.25, protein:'chicken',
   tags:['quick','family','highprotein'], diet:['dairyfree'], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.5,'lb','meat',2,11.44,'2 lb pack'), ing('Bell peppers',0.75,'ct','produce',3,2.94,'3 ct pack'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Flour tortillas',2,'ct','bakery',10,2.48,'10 ct pack'), ing('Fajita seasoning',1,'tsp','pantry',24,1.48,'1 oz packet ×4'), ing('Lime',0.5,'ct','produce',4,1.92,'4 ct bag'), ing('Sour cream',0.25,'cup','dairy',4,1.98,'16 oz tub') ],
   steps:['Slice chicken, peppers and onion into strips.','Sear chicken hard in a hot skillet; set aside.','Char peppers and onion; return chicken with seasoning.','Serve in warm tortillas with lime and sour cream.'] },
 { id:'scampi', mealType:'dinner', name:'Shrimp Scampi Pasta', img:'img/scampi.jpg', time:20, kcal:560, pro:36, carbs:58, fat:20, cps:4.7, protein:'shrimp',
   tags:['quick','family'], diet:['pescatarian'], equip:['stove'],
   ingredients:[ ing('Raw shrimp',0.35,'lb','meat',2,13.96,'2 lb bag'), ing('Spaghetti',2,'oz','pantry',16,1.48,'16 oz box'), ing('Butter',1,'tbsp','dairy',32,3.98,'8 oz (2 sticks)'), ing('Garlic',2,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Lemon',0.5,'ct','produce',4,1.92,'4 ct bag'), ing('Parsley bunch',0.25,'ct','produce',1,0.88,'1 bunch'), ing('White wine',0.25,'cup','pantry',3,9.98,'750 ml bottle') ],
   steps:['Boil spaghetti; save pasta water.','Sizzle garlic in butter; add shrimp 2 min per side.','Splash in wine and lemon; reduce 1 min.','Toss pasta through with parsley and pasta water.'] },
 { id:'stirfry', mealType:'dinner', name:'Crispy Tofu Stir-Fry', img:'img/stirfry.webp', time:25, kcal:520, pro:26, carbs:54, fat:22, cps:2.6, protein:'tofu',
   tags:['plantforward','healthy','quick','antiinflammatory'], diet:['vegetarian','vegan','dairyfree'], equip:['stove','ricecooker'],
   ingredients:[ ing('Extra-firm tofu',0.35,'lb','produce',1,2.28,'14 oz block'), ing('Broccoli florets',1,'cup','produce',4,2.48,'12 oz bag'), ing('Bell peppers',0.5,'ct','produce',3,2.94,'3 ct pack'), ing('Soy sauce',1,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Fresh ginger',0.25,'oz','produce',4,1.48,'4 oz piece'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Sesame oil',0.5,'tbsp','pantry',20,3.48,'5 oz bottle') ],
   steps:['Press and cube tofu; crisp in a hot pan.','Stir-fry broccoli and peppers 4 min, keeping the bite.','Add ginger, soy and sesame oil; toss tofu back in.','Serve over jasmine rice.'] },
 { id:'chili', mealType:'dinner', name:'Slow Cooker Beef Chili', img:'img/chili.webp', time:360, kcal:640, pro:42, carbs:48, fat:30, cps:2.9, protein:'beef',
   tags:['batch','comfort','family','meatlover'], diet:['glutenfree','dairyfree'], equip:['slowcooker','stove'],
   ingredients:[ ing('Ground beef',0.5,'lb','meat',3,11.97,'3 lb pack'), ing('Kidney beans',0.5,'can','pantry',1,1.08,'15 oz can'), ing('Crushed tomatoes',0.5,'can','pantry',1,1.12,'14 oz can'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Chili powder',1,'tsp','pantry',30,2.48,'2.5 oz jar'), ing('Cheddar block',0.25,'cup','dairy',4,2.48,'8 oz block') ],
   steps:['Brown beef and onion; drain.','Load the slow cooker with everything but the cheddar.','Cook low 6 hours (or high 3).','Serve with grated cheddar on top.'] },
 { id:'pulledpork', mealType:'dinner', name:'BBQ Pulled Pork Sandwiches', img:'img/pulledpork.jpg', time:420, kcal:680, pro:45, carbs:52, fat:31, cps:2.7, protein:'pork',
   tags:['batch','comfort','meatlover','family'], diet:['dairyfree'], equip:['slowcooker'],
   ingredients:[ ing('Pork shoulder',0.5,'lb','meat',4,7.96,'4 lb roast'), ing('BBQ sauce',0.25,'cup','pantry',3,2.48,'18 oz bottle'), ing('Burger buns',1,'ct','bakery',8,2.98,'8 ct pack'), ing('Coleslaw mix',0.5,'cup','produce',4,1.88,'14 oz bag'), ing('Pickles',2,'ct','pantry',10,2.98,'24 oz jar'), ing('Brown sugar',0.5,'tbsp','pantry',60,2.24,'2 lb bag') ],
   steps:['Rub pork with brown sugar, salt and paprika.','Slow cook low 7 hours until it falls apart.','Shred and toss with BBQ sauce.','Pile onto buns with coleslaw and pickles.'] },
 { id:'tikka', mealType:'dinner', name:'Chicken Tikka Masala', img:'img/tikka.jpg', time:35, kcal:660, pro:47, carbs:56, fat:27, cps:3.8, protein:'chicken',
   tags:['comfort','family','batch'], diet:['glutenfree'], equip:['stove'],
   ingredients:[ ing('Chicken thighs',0.5,'lb','meat',2,6.96,'2 lb pack'), ing('Tikka masala sauce',0.5,'cup','pantry',2,3.68,'15 oz jar'), ing('Greek yogurt',0.25,'cup','dairy',4,3.48,'32 oz tub'), ing('Basmati rice',0.5,'cup','pantry',8,4.48,'4 lb bag'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Fresh ginger',0.25,'oz','produce',4,1.48,'4 oz piece'), ing('Naan',1,'ct','bakery',4,2.98,'4 ct pack') ],
   steps:['Marinate chicken in yogurt and spices 10 min (or overnight).','Sear chicken; set aside.','Simmer tikka sauce with garlic and ginger; return chicken 8 min.','Serve over basmati with warm naan.'] },
 { id:'greekbowl', mealType:'dinner', name:'Greek Chicken Bowls', img:'img/greekbowl.jpg', time:30, kcal:590, pro:45, carbs:48, fat:23, cps:3.55, protein:'chicken',
   tags:['healthy','highprotein','family'], diet:['glutenfree'], equip:['stove','ricecooker'],
   ingredients:[ ing('Chicken breast',0.5,'lb','meat',2,11.44,'2 lb pack'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Cucumber',0.5,'ct','produce',1,0.88,'each'), ing('Cherry tomatoes',0.5,'cup','produce',2,2.98,'1 pint'), ing('Feta',0.25,'cup','dairy',3,3.48,'6 oz tub'), ing('Kalamata olives',0.25,'cup','pantry',2,3.24,'9.5 oz jar'), ing('Greek yogurt',0.25,'cup','dairy',4,3.48,'32 oz tub') ],
   steps:['Cook rice. Season and sear the chicken; rest and slice.','Chop cucumber and tomatoes.','Stir yogurt with garlic and lemon for a quick tzatziki.','Bowl: rice, chicken, veg, feta, olives, tzatziki.'] },
 { id:'teriyaki', mealType:'dinner', name:'Teriyaki Chicken Bowls', img:'img/teriyaki.webp', time:25, kcal:630, pro:46, carbs:66, fat:19, cps:3.15, protein:'chicken',
   tags:['quick','family','highprotein'], diet:['dairyfree'], equip:['stove','ricecooker'],
   ingredients:[ ing('Chicken thighs',0.5,'lb','meat',2,6.96,'2 lb pack'), ing('Teriyaki sauce',0.25,'cup','pantry',3,2.78,'15 oz bottle'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Broccoli florets',1,'cup','produce',4,2.48,'12 oz bag'), ing('Carrots',0.5,'ct','produce',6,1.24,'2 lb bag'), ing('Sesame seeds',0.5,'tsp','pantry',20,2.48,'2 oz jar') ],
   steps:['Cook rice.','Sear chicken; glaze with teriyaki until sticky.','Steam broccoli and carrots.','Serve over rice with sesame.'] },
 { id:'chickpeacurry', mealType:'dinner', name:'Chickpea Curry', img:'img/chickpeacurry.jpg', time:30, kcal:540, pro:19, carbs:68, fat:21, cps:2.2, protein:'chickpea',
   tags:['plantforward','healthy','batch','antiinflammatory','lowcal'], diet:['vegetarian','vegan','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Chickpeas',1,'can','pantry',1,1.04,'15 oz can'), ing('Coconut milk',0.5,'can','pantry',1,1.78,'13.5 oz can'), ing('Curry powder',1,'tsp','pantry',30,2.98,'2 oz jar'), ing('Baby spinach',1,'cup','produce',4,2.98,'5 oz tub'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Basmati rice',0.5,'cup','pantry',8,4.48,'4 lb bag') ],
   steps:['Soften onion; bloom the curry powder in the oil.','Add chickpeas and coconut milk; simmer 12 min.','Wilt in the spinach.','Serve over basmati rice.'] },
 { id:'sheetpan', mealType:'dinner', name:'Sheet Pan Sausage & Veggies', img:'img/sheetpan.jpg', time:35, kcal:610, pro:28, carbs:42, fat:36, cps:3.3, protein:'sausage',
   tags:['family','batch','comfort'], diet:['glutenfree','dairyfree'], equip:['oven'],
   ingredients:[ ing('Smoked sausage',0.35,'lb','meat',1,4.48,'14 oz link'), ing('Baby potatoes',0.5,'lb','produce',3,2.48,'3 lb bag'), ing('Bell peppers',0.5,'ct','produce',3,2.94,'3 ct pack'), ing('Zucchini',0.5,'ct','produce',1,0.98,'each'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Heat oven to 425°F.','Chop everything chunky; toss with oil and seasoning on the pan.','Roast 25–30 min, turning once, until edges char.','Serve straight from the pan.'] },
 { id:'soup', mealType:'dinner', name:'Chicken Noodle Soup', img:'img/soup.webp', time:40, kcal:480, pro:38, carbs:44, fat:16, cps:2.45, protein:'chicken',
   tags:['comfort','batch','family','lowcal','healthy'], diet:['dairyfree'], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.4,'lb','meat',2,11.44,'2 lb pack'), ing('Egg noodles',1.5,'oz','pantry',12,1.78,'12 oz bag'), ing('Carrots',1,'ct','produce',6,1.24,'2 lb bag'), ing('Celery',1,'stalk','produce',8,1.68,'1 bunch'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Chicken broth',1,'cup','pantry',4,2.48,'32 oz carton') ],
   steps:['Simmer onion, carrot and celery in broth 8 min.','Add chicken; poach 12 min, then shred.','Add noodles; cook 7 min.','Return chicken, season, serve.'] },
 { id:'beefstirfry', mealType:'dinner', name:'Beef & Broccoli Stir-Fry', img:'img/beefstirfry.webp', time:25, kcal:600, pro:44, carbs:50, fat:24, cps:3.9, protein:'beef',
   tags:['quick','highprotein','family'], diet:['dairyfree'], equip:['stove','ricecooker'],
   ingredients:[ ing('Beef stir-fry strips',0.4,'lb','meat',2,12.48,'2 lb pack'), ing('Broccoli florets',1.25,'cup','produce',4,2.48,'12 oz bag'), ing('Soy sauce',1,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Fresh ginger',0.25,'oz','produce',4,1.48,'4 oz piece'), ing('Jasmine rice',0.5,'cup','pantry',8,3.98,'4 lb bag'), ing('Brown sugar',0.5,'tbsp','pantry',60,2.24,'2 lb bag') ],
   steps:['Cook rice. Sear beef in batches; set aside.','Char broccoli 3 min.','Add soy, sugar, garlic, ginger and a splash of water; glaze.','Return beef; serve over rice.'] },
 { id:'pizza', mealType:'dinner', name:'Homemade Margherita Pizza', img:'img/pizza.jpg', time:30, kcal:590, pro:24, carbs:72, fat:22, cps:2.35, protein:'cheese',
   tags:['family','comfort','vegetarian-ok'], diet:['vegetarian'], equip:['oven'],
   ingredients:[ ing('Pizza dough',0.25,'ct','bakery',1,1.98,'1 lb ball'), ing('Crushed tomatoes',0.25,'can','pantry',1,1.12,'14 oz can'), ing('Fresh mozzarella',0.3,'lb','dairy',1,3.98,'8 oz ball ×2'), ing('Basil bunch',0.25,'ct','produce',1,1.98,'1 bunch'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)') ],
   steps:['Heat oven as hot as it goes, with the pan inside.','Stretch dough; top with tomato, mozzarella, garlic oil.','Bake 10–12 min until blistered.','Finish with basil and a thread of olive oil.'] },
 { id:'friedrice', mealType:'dinner', name:'Veggie Egg Fried Rice', img:'img/friedrice.webp', time:15, kcal:510, pro:17, carbs:64, fat:20, cps:1.85, protein:'egg',
   tags:['quick','plantforward','family','lowcal'], diet:['vegetarian','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Jasmine rice',0.6,'cup','pantry',8,3.98,'4 lb bag'), ing('Eggs',2,'ct','dairy',12,2.98,'12 ct carton'), ing('Frozen peas & carrots',0.5,'cup','frozen',3,1.38,'12 oz bag'), ing('Soy sauce',1,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Green onions',1,'ct','produce',6,0.68,'1 bunch'), ing('Sesame oil',0.5,'tbsp','pantry',20,3.48,'5 oz bottle') ],
   steps:['Scramble eggs in a ripping-hot pan; set aside.','Fry cold rice until edges crisp.','Add peas & carrots, soy and sesame oil.','Fold eggs back in; top with green onions.'] },
 { id:'beantacos', mealType:'dinner', name:'Black Bean Tacos', img:'img/beantacos.jpg', time:20, kcal:530, pro:19, carbs:66, fat:20, cps:2.05, protein:'beans',
   tags:['quick','plantforward','family','lowcal'], diet:['vegetarian','vegan','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Black beans',1,'can','pantry',1,0.98,'15 oz can'), ing('Corn tortillas',3,'ct','bakery',12,1.98,'12 ct pack'), ing('Avocado',0.5,'ct','produce',4,3.96,'4 ct bag'), ing('Lime',0.5,'ct','produce',4,1.92,'4 ct bag'), ing('Taco seasoning',1,'tsp','pantry',24,1.48,'1 oz packet ×4'), ing('Shredded lettuce',0.5,'cup','produce',4,1.78,'8 oz bag'), ing('Salsa',0.25,'cup','pantry',2,2.98,'16 oz jar') ],
   steps:['Simmer beans with taco seasoning; mash a few for body.','Char tortillas.','Fill with beans, avocado, lettuce and salsa.','Lime over everything.'] },
 { id:'airsalmon', mealType:'dinner', name:'Air Fryer Salmon & Greens', img:'img/airsalmon.webp', time:18, kcal:520, pro:43, carbs:22, fat:28, cps:4.6, protein:'fish',
   tags:['quick','healthy','lowcarb','keto','antiinflammatory','highprotein'], diet:['pescatarian','glutenfree','dairyfree','keto'], equip:['airfryer'],
   ingredients:[ ing('Salmon fillets',0.4,'lb','meat',2,12.94,'2 lb pack'), ing('Asparagus',0.4,'lb','produce',1,2.98,'1 lb bunch'), ing('Lemon',0.25,'ct','produce',4,1.92,'4 ct bag'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle'), ing('Dill bunch',0.25,'ct','produce',1,1.48,'1 bunch') ],
   steps:['Rub salmon with garlic, lemon zest and oil.','Air fry at 400°F for 8–10 min.','Air fry asparagus alongside for the last 6 min.','Serve with dill and lemon.'] },
 { id:'primavera', mealType:'dinner', name:'Pasta Primavera', img:'img/primavera.webp', time:25, kcal:540, pro:19, carbs:70, fat:20, cps:2.3, protein:'veg',
   tags:['plantforward','healthy','family','quick'], diet:['vegetarian'], equip:['stove'],
   ingredients:[ ing('Penne pasta',2,'oz','pantry',16,1.48,'16 oz box'), ing('Zucchini',0.5,'ct','produce',1,0.98,'each'), ing('Cherry tomatoes',0.5,'cup','produce',2,2.98,'1 pint'), ing('Bell peppers',0.5,'ct','produce',3,2.94,'3 ct pack'), ing('Parmesan',0.25,'cup','dairy',4,3.98,'8 oz wedge'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Boil penne; reserve pasta water.','Sizzle garlic; add peppers and zucchini 4 min.','Burst the cherry tomatoes into a sauce.','Toss pasta through with parmesan and pasta water.'] },
 { id:'meatballs', mealType:'dinner', name:'Turkey Meatballs & Spaghetti', img:'img/meatballs.jpg', time:35, kcal:650, pro:42, carbs:62, fat:25, cps:3.1, protein:'turkey',
   tags:['family','comfort','batch','highprotein'], diet:['dairyfree'], equip:['stove','oven'],
   ingredients:[ ing('Ground turkey',0.45,'lb','meat',3,11.44,'3 lb pack'), ing('Spaghetti',2,'oz','pantry',16,1.48,'16 oz box'), ing('Crushed tomatoes',0.5,'can','pantry',1,1.12,'14 oz can'), ing('Breadcrumbs',0.25,'cup','pantry',6,1.68,'15 oz canister'), ing('Eggs',0.5,'ct','dairy',12,2.98,'12 ct carton'), ing('Yellow onion',0.25,'ct','produce',1,0.78,'each'), ing('Garlic',1,'clove','produce',10,0.58,'1 head (10 cloves)') ],
   steps:['Mix turkey, breadcrumbs, egg, onion and garlic; roll balls.','Brown meatballs; simmer in crushed tomatoes 15 min.','Boil spaghetti.','Serve meatballs and sauce over spaghetti.'] },
];


/* Breakfasts + lunches, converted from TheMealDB's free API (fetched
   2026-12-27, www.themealdb.com/api/json/v1/1 — Breakfast category plus
   Starter/salad light meals for lunch). Photos are TheMealDB's, saved
   locally. Quantities converted to per-serving in our pack format;
   TheMealDB publishes no nutrition or prices, so kcal/macros and
   cost-per-serving here are ESTIMATES in the app's usual labelled style. */
RECIPES.push(
 { id:'fullenglish', mealType:'breakfast', name:'Full English Breakfast', img:'img/fullenglish.jpg', time:30, kcal:780, pro:32, carbs:38, fat:55, cps:3.9, protein:'pork',
   tags:['comfort','meatlover','family'], diet:[], equip:['stove'],
   ingredients:[ ing('Breakfast sausage links',1,'ct','meat',12,3.98,'12 ct pack'), ing('Bacon',1.5,'slice','meat',12,4.98,'12 oz pack'), ing('Eggs',1.5,'ct','dairy',12,2.98,'12 ct carton'), ing('Baked beans',0.25,'can','pantry',1,1.18,'16 oz can'), ing('Mushrooms',1,'ct','produce',4,2.48,'8 oz pack'), ing('Tomatoes',0.5,'ct','produce',4,2.98,'4 ct pack'), ing('Sandwich bread',1,'slice','bakery',20,1.88,'20 oz loaf'), ing('Butter',0.5,'tbsp','dairy',32,3.98,'8 oz (2 sticks)') ],
   steps:['Grill or fry the sausages until browned all over; keep warm.','Fry the bacon until crisp at the edges; fry mushrooms and tomato halves in the bacon fat.','Warm the baked beans in a small pan.','Fry the eggs and toast the bread.','Plate everything together, butter the toast, serve hot.'] },
 { id:'bfpotatoes', mealType:'breakfast', name:'Breakfast Potatoes', img:'img/bfpotatoes.jpg', time:30, kcal:420, pro:8, carbs:52, fat:20, cps:1.7, protein:'potato',
   tags:['comfort','family'], diet:['dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Russet potatoes',0.75,'ct','produce',5,2.98,'5 lb bag'), ing('Bacon',0.5,'slice','meat',12,4.98,'12 oz pack'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle'), ing('Garlic',0.5,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Maple syrup',0.5,'tbsp','pantry',8,3.98,'12 oz bottle'), ing('Parsley bunch',0.1,'ct','produce',1,0.88,'1 bunch') ],
   steps:['Cube the potatoes; chop the bacon (easiest slightly frozen).','Crisp the bacon in a skillet; set aside, keep the fat.','Fry potatoes in the fat plus olive oil until golden and tender, 15–18 min.','Stir in garlic and maple syrup for the last minute.','Top with bacon and parsley; season well.'] },
 { id:'breadomelette', mealType:'breakfast', name:'Bread Omelette', img:'img/breadomelette.jpg', time:10, kcal:310, pro:14, carbs:26, fat:16, cps:1.1, protein:'egg',
   tags:['quick','lowcal'], diet:['vegetarian'], equip:['stove'],
   ingredients:[ ing('Eggs',2,'ct','dairy',12,2.98,'12 ct carton'), ing('Sandwich bread',2,'slice','bakery',20,1.88,'20 oz loaf'), ing('Butter',0.5,'tbsp','dairy',32,3.98,'8 oz (2 sticks)') ],
   steps:['Beat the eggs with a pinch of salt.','Melt butter in a pan; pour in the eggs.','Lay the bread slices on the setting eggs; flip the whole thing.','Fold, slide onto a plate, serve at once.'] },
 { id:'poffertjes', mealType:'breakfast', name:'Dutch Poffertjes (Mini Pancakes)', img:'img/poffertjes.jpg', time:25, kcal:450, pro:11, carbs:62, fat:17, cps:1.6, protein:'pancake',
   tags:['family','comfort','vegetarian-ok'], diet:['vegetarian'], equip:['stove'],
   ingredients:[ ing('All-purpose flour',0.6,'cup','pantry',20,2.98,'5 lb bag'), ing('Whole milk',0.4,'cup','dairy',8,3.98,'1 gal jug'), ing('Eggs',0.5,'ct','dairy',12,2.98,'12 ct carton'), ing('Active dry yeast',0.25,'pkt','pantry',3,1.48,'3 packet strip'), ing('Butter',1,'tbsp','dairy',32,3.98,'8 oz (2 sticks)'), ing('Powdered sugar',1,'tbsp','pantry',16,1.98,'2 lb bag'), ing('Vanilla extract',0.25,'tsp','pantry',12,3.48,'2 oz bottle') ],
   steps:['Stir the yeast into warm milk; rest 5 min until foamy.','Whisk flour, egg, vanilla and the milk into a thick batter; rest 30 min.','Fry tablespoonfuls in a buttered skillet (a poffertjes pan if you have one), flipping once.','Serve in a pile with butter and a snow of powdered sugar.'] },
 { id:'bfpastries', mealType:'breakfast', name:'Fruit & Cream Cheese Breakfast Pastries', img:'img/bfpastries.jpg', time:30, kcal:390, pro:6, carbs:44, fat:21, cps:2.2, protein:'pastry',
   tags:['family','comfort'], diet:['vegetarian'], equip:['oven'],
   ingredients:[ ing('Puff pastry',0.5,'sheet','frozen',2,3.68,'2 sheet box'), ing('Cream cheese',0.25,'ct','dairy',1,1.98,'8 oz block'), ing('Granulated sugar',1,'tbsp','pantry',40,2.68,'4 lb bag'), ing('Strawberries',2,'ct','produce',4,2.98,'1 lb pack'), ing('Mixed berries',0.25,'cup','produce',3,3.48,'12 oz pack'), ing('Vanilla extract',0.25,'tsp','pantry',12,3.48,'2 oz bottle') ],
   steps:['Heat oven to 400°F; line two trays with parchment.','Beat cream cheese, sugar and vanilla until smooth.','Cut pastry into rectangles; score a border, spread filling inside it.','Top with sliced strawberries and berries.','Bake 15–18 min until puffed and golden.'] },
 { id:'oatpancakes', mealType:'breakfast', name:'Oatmeal Pancakes', img:'img/oatpancakes.jpg', time:15, kcal:380, pro:10, carbs:46, fat:17, cps:1.4, protein:'pancake',
   tags:['quick','healthy','family'], diet:['vegetarian'], equip:['stove'],
   ingredients:[ ing('Rolled oats',0.4,'cup','pantry',10,3.48,'42 oz canister'), ing('Whole milk',0.25,'cup','dairy',8,3.98,'1 gal jug'), ing('Eggs',0.5,'ct','dairy',12,2.98,'12 ct carton'), ing('Baking powder',0.5,'tsp','pantry',30,1.48,'10 oz can'), ing('Butter',1,'tbsp','dairy',32,3.98,'8 oz (2 sticks)'), ing('Granulated sugar',0.5,'tbsp','pantry',40,2.68,'4 lb bag'), ing('Strawberries',1,'ct','produce',4,2.98,'1 lb pack'), ing('Maple syrup',0.5,'tbsp','pantry',8,3.98,'12 oz bottle') ],
   steps:['Blend oats, milk, egg, baking powder and sugar into a batter; rest 10 min.','Fry small ladles in butter 2 min per side.','Serve with strawberries and maple syrup.'] },
 { id:'eggsbenedict', mealType:'breakfast', name:'Salmon Eggs Benedict', img:'img/eggsbenedict.jpg', time:25, kcal:560, pro:28, carbs:28, fat:37, cps:4.4, protein:'fish',
   tags:['highprotein','healthy'], diet:['pescatarian'], equip:['stove'],
   ingredients:[ ing('Eggs',1.75,'ct','dairy',12,2.98,'12 ct carton'), ing('English muffins',1,'ct','bakery',6,2.48,'6 ct pack'), ing('Smoked salmon',1,'oz','meat',1,5.48,'4 oz pack'), ing('Butter',1.5,'tbsp','dairy',32,3.98,'8 oz (2 sticks)'), ing('Lemon',0.25,'ct','produce',4,1.92,'4 ct bag'), ing('White vinegar',0.5,'tbsp','pantry',16,1.98,'16 oz bottle') ],
   steps:['Hollandaise: whisk egg yolks with lemon juice over simmering water; drizzle in melted butter until glossy.','Poach the eggs in barely simmering water with a splash of vinegar, 3 min.','Toast the muffins and butter them.','Top muffins with smoked salmon and a poached egg; spoon hollandaise over.'] },
 { id:'grits', mealType:'breakfast', name:'Stone-Ground Grits', img:'img/grits.jpg', time:20, kcal:160, pro:3, carbs:31, fat:2, cps:0.7, protein:'grits',
   tags:['quick','lowcal','comfort'], diet:['vegetarian','vegan','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Stone-ground grits',0.25,'cup','pantry',12,3.24,'24 oz bag'), ing('Butter',0.5,'tbsp','dairy',32,3.98,'8 oz (2 sticks)') ],
   steps:['Bring 1 cup salted water per serving to a boil.','Whisk in the grits; lower the heat and cover.','Cook about 15 min, stirring now and then, until thick and creamy.','Serve hot — butter on top is optional but wise.'] },
 { id:'lahsa', mealType:'breakfast', name:'Yemeni Lahsa (Shakshuka Eggs)', img:'img/lahsa.jpg', time:20, kcal:340, pro:16, carbs:12, fat:25, cps:1.8, protein:'egg',
   tags:['quick','healthy','lowcarb'], diet:['vegetarian','glutenfree'], equip:['stove'],
   ingredients:[ ing('Eggs',1.5,'ct','dairy',12,2.98,'12 ct carton'), ing('Yellow onion',0.25,'ct','produce',1,0.78,'each'), ing('Tomatoes',0.5,'ct','produce',4,2.98,'4 ct pack'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle'), ing('Shredded cheese',0.25,'cup','dairy',4,2.48,'8 oz bag') ],
   steps:['Soften the diced onion in olive oil.','Add diced tomato; cook down until jammy, with allspice and black pepper if you have them.','Crack in the eggs and scramble gently through the tomatoes.','Scatter cheese over; let it melt into the eggs. Serve straight from the pan.'] },
 { id:'torrijas', mealType:'breakfast', name:'Torrijas (Spanish French Toast)', img:'img/torrijas.jpg', time:20, kcal:410, pro:9, carbs:48, fat:19, cps:1.5, protein:'egg',
   tags:['comfort','family'], diet:['vegetarian'], equip:['stove'],
   ingredients:[ ing('Sandwich bread',1,'slice','bakery',20,1.88,'20 oz loaf'), ing('Eggs',0.5,'ct','dairy',12,2.98,'12 ct carton'), ing('Whole milk',0.25,'cup','dairy',8,3.98,'1 gal jug'), ing('Heavy cream',0.25,'cup','dairy',4,3.24,'1 qt carton'), ing('Granulated sugar',1,'tsp','pantry',40,2.68,'4 lb bag'), ing('Sour cream',0.25,'cup','dairy',4,1.98,'16 oz tub'), ing('Powdered sugar',0.5,'tbsp','pantry',16,1.98,'2 lb bag'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Beat eggs with cream, milk and sugar in a shallow dish.','Soak thick bread slices on both sides.','Fry in a film of olive oil until deep golden.','Dust with powdered sugar; serve with a dollop of sour cream (crème fraîche in the original).'] },
 { id:'tomatosoup', mealType:'lunch', name:'Creamy Tomato Soup', img:'img/tomatosoup.jpg', time:40, kcal:290, pro:7, carbs:38, fat:12, cps:1.6, protein:'veg',
   tags:['comfort','batch','healthy','lowcal'], diet:['vegetarian','glutenfree'], equip:['stove'],
   ingredients:[ ing('Crushed tomatoes',0.75,'can','pantry',1,1.12,'14 oz can'), ing('Yellow onion',0.5,'ct','produce',1,0.78,'each'), ing('Celery',1,'stalk','produce',8,1.68,'1 bunch'), ing('Carrots',0.75,'ct','produce',6,1.24,'2 lb bag'), ing('Russet potatoes',0.5,'ct','produce',5,2.98,'5 lb bag'), ing('Tomato paste',1,'tbsp','pantry',12,0.98,'6 oz can'), ing('Whole milk',0.5,'cup','dairy',8,3.98,'1 gal jug'), ing('Vegetable broth',0.5,'cup','pantry',4,2.48,'32 oz carton'), ing('Olive oil',0.75,'tbsp','pantry',33,4.98,'16.9 oz bottle'), ing('Bay leaves',0.5,'ct','pantry',20,2.24,'0.5 oz jar') ],
   steps:['Soften onion, celery, carrot and potato in olive oil, gently, 10 min.','Add tomato paste, crushed tomatoes, broth and bay; simmer 25 min.','Pull the bay leaves; blend until smooth.','Stir in the milk, warm through, season. Soup done.'] },
 { id:'stiltonsoup', mealType:'lunch', name:'Broccoli & Stilton Soup', img:'img/stiltonsoup.jpg', time:30, kcal:310, pro:12, carbs:18, fat:21, cps:2.1, protein:'veg',
   tags:['comfort','healthy','lowcal'], diet:['vegetarian','glutenfree'], equip:['stove'],
   ingredients:[ ing('Broccoli florets',1.5,'cup','produce',4,2.48,'12 oz bag'), ing('Blue cheese crumbles',0.25,'cup','dairy',3,3.48,'5 oz tub'), ing('Yellow onion',0.25,'ct','produce',1,0.78,'each'), ing('Leeks',0.25,'ct','produce',2,2.48,'2 ct bunch'), ing('Russet potatoes',0.25,'ct','produce',5,2.98,'5 lb bag'), ing('Celery',0.5,'stalk','produce',8,1.68,'1 bunch'), ing('Vegetable broth',1,'cup','pantry',4,2.48,'32 oz carton'), ing('Butter',0.5,'tbsp','dairy',32,3.98,'8 oz (2 sticks)') ],
   steps:['Soften onion, celery, leek and potato in butter.','Add broth; simmer 10 min.','Add broccoli; simmer 5 min more, keeping it green.','Blend with most of the blue cheese; crumble the rest on top.'] },
 { id:'clamchowder', mealType:'lunch', name:'Clam Chowder', img:'img/clamchowder.jpg', time:35, kcal:430, pro:18, carbs:32, fat:25, cps:3.4, protein:'fish',
   tags:['comfort'], diet:['pescatarian'], equip:['stove'],
   ingredients:[ ing('Canned clams',0.5,'can','pantry',1,2.98,'10 oz can'), ing('Bacon',1,'slice','meat',12,4.98,'12 oz pack'), ing('Russet potatoes',0.5,'ct','produce',5,2.98,'5 lb bag'), ing('Yellow onion',0.25,'ct','produce',1,0.78,'each'), ing('Whole milk',0.4,'cup','dairy',8,3.98,'1 gal jug'), ing('Heavy cream',0.25,'cup','dairy',4,3.24,'1 qt carton'), ing('Butter',1,'tbsp','dairy',32,3.98,'8 oz (2 sticks)'), ing('All-purpose flour',1,'tbsp','pantry',20,2.98,'5 lb bag'), ing('Parsley bunch',0.1,'ct','produce',1,0.88,'1 bunch') ],
   steps:['Crisp the bacon; set aside, keep the drippings.','Soften onion in butter and drippings; stir in flour.','Add potato and clam juice (from the cans) plus water; simmer until tender.','Stir in clams, milk and cream; warm through — do not boil. Top with bacon and parsley.'] },
 { id:'blackbeansoup', mealType:'lunch', name:'Black Bean Soup', img:'img/blackbeansoup.jpg', time:30, kcal:350, pro:14, carbs:52, fat:9, cps:1.9, protein:'beans',
   tags:['healthy','batch','plantforward','lowcal'], diet:['vegetarian','vegan','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Black beans',0.75,'can','pantry',1,0.98,'15 oz can'), ing('Chicken broth',0.75,'cup','pantry',4,2.48,'32 oz carton'), ing('Red onion',0.25,'ct','produce',1,0.88,'each'), ing('Jalapeño',0.25,'ct','produce',4,1.24,'4 ct pack'), ing('Garlic',0.5,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Tomato paste',0.5,'tbsp','pantry',12,0.98,'6 oz can'), ing('Ground cumin',0.25,'tsp','pantry',30,2.48,'2 oz jar'), ing('Chili powder',0.25,'tsp','pantry',30,2.48,'2.5 oz jar'), ing('Avocado',0.25,'ct','produce',4,3.96,'4 ct bag'), ing('Lime',0.25,'ct','produce',4,1.92,'4 ct bag'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Soften onion and jalapeño in olive oil; add garlic, cumin and chili powder.','Add beans (with their liquid) and broth; simmer 15 min.','Blend a third of the soup and stir it back for body.','Serve with avocado and lime. (Vegetable broth keeps it vegan.)'] },
 { id:'quinoasalad', mealType:'lunch', name:'Chicken Quinoa Greek Salad', img:'img/quinoasalad.jpg', time:25, kcal:480, pro:34, carbs:38, fat:21, cps:3.2, protein:'chicken',
   tags:['healthy','highprotein'], diet:['glutenfree'], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.35,'lb','meat',2,11.44,'2 lb pack'), ing('Quinoa',0.3,'cup','pantry',8,3.48,'16 oz bag'), ing('Feta',0.25,'cup','dairy',3,3.48,'6 oz tub'), ing('Kalamata olives',0.25,'cup','pantry',2,3.24,'9.5 oz jar'), ing('Red onion',0.25,'ct','produce',1,0.88,'each'), ing('Lemon',0.25,'ct','produce',4,1.92,'4 ct bag'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle'), ing('Garlic',0.25,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('Fresh mint',0.1,'ct','produce',1,1.48,'1 bunch') ],
   steps:['Cook the quinoa; rinse cold and drain well.','Grill or sear the chicken with garlic and chili; slice.','Toss quinoa with olives, red onion, lemon and olive oil.','Top with chicken, feta and mint.'] },
 { id:'salmonavocado', mealType:'lunch', name:'Salmon Avocado Salad', img:'img/salmonavocado.jpg', time:20, kcal:460, pro:28, carbs:12, fat:33, cps:4.2, protein:'fish',
   tags:['healthy','highprotein','lowcarb','quick','antiinflammatory'], diet:['pescatarian','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Salmon fillets',0.3,'lb','meat',2,12.94,'2 lb pack'), ing('Avocado',0.75,'ct','produce',4,3.96,'4 ct bag'), ing('Cucumber',0.25,'ct','produce',1,0.88,'each'), ing('Baby spinach',1,'cup','produce',4,2.98,'5 oz tub'), ing('Lime',0.25,'ct','produce',4,1.92,'4 ct bag'), ing('Honey',0.5,'tsp','pantry',24,3.98,'12 oz bottle'), ing('Fresh mint',0.1,'ct','produce',1,1.48,'1 bunch'), ing('Olive oil',0.75,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Season the salmon; sear in a little oil until just cooked.','Whisk lime juice and zest, honey, mint and olive oil into a dressing.','Slice avocado and cucumber over the spinach.','Flake the salmon on top; dress and serve.'] },
 { id:'pastasalad', mealType:'lunch', name:'Mediterranean Pasta Salad', img:'img/pastasalad.jpg', time:20, kcal:520, pro:22, carbs:56, fat:22, cps:2.6, protein:'fish',
   tags:['family','quick','batch'], diet:['pescatarian'], equip:['stove'],
   ingredients:[ ing('Farfalle pasta',1.5,'oz','pantry',16,1.48,'16 oz box'), ing('Canned tuna',0.5,'can','pantry',1,1.48,'5 oz can'), ing('Fresh mozzarella',0.2,'lb','dairy',1,3.98,'8 oz ball ×2'), ing('Cherry tomatoes',0.5,'cup','produce',2,2.98,'1 pint'), ing('Green olives',0.25,'cup','pantry',2,2.98,'10 oz jar'), ing('Basil bunch',0.25,'ct','produce',1,1.98,'1 bunch'), ing('Olive oil',0.75,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Boil the farfalle; drain and cool under cold water.','Halve the tomatoes; tear the mozzarella and basil.','Toss everything with tuna, olives and olive oil.','Rest 10 min so the flavors meet; serve at room temperature.'] },
 { id:'vietnamesesalad', mealType:'lunch', name:'Vietnamese Chicken Salad', img:'img/vietnamesesalad.jpg', time:25, kcal:390, pro:30, carbs:36, fat:13, cps:3, protein:'chicken',
   tags:['healthy','quick','lowcal'], diet:['dairyfree'], equip:['stove'],
   ingredients:[ ing('Chicken breast',0.35,'lb','meat',2,11.44,'2 lb pack'), ing('Rice noodles',0.5,'oz','pantry',8,2.48,'8 oz pack'), ing('Carrots',0.25,'ct','produce',6,1.24,'2 lb bag'), ing('Cucumber',0.25,'ct','produce',1,0.88,'each'), ing('Radishes',0.5,'ct','produce',6,1.48,'6 oz bunch'), ing('Red onion',0.25,'ct','produce',1,0.88,'each'), ing('Peanuts',0.25,'oz','pantry',8,2.98,'16 oz jar'), ing('Fish sauce',0.5,'tbsp','pantry',20,2.98,'10 oz bottle'), ing('Soy sauce',0.5,'tbsp','pantry',30,2.48,'15 oz bottle'), ing('Sesame oil',0.5,'tbsp','pantry',20,3.48,'5 oz bottle'), ing('Lime',0.25,'ct','produce',4,1.92,'4 ct bag'), ing('Fresh mint',0.1,'ct','produce',1,1.48,'1 bunch') ],
   steps:['Whisk lime, fish sauce, soy and sesame oil into the dressing.','Soak the rice noodles per the packet; drain.','Poach or grill the chicken; shred it.','Toss noodles, chicken, carrot, cucumber, radish and onion in the dressing.','Top with peanuts and mint.'] },
 { id:'cucumbersalad', mealType:'lunch', name:'Sesame Cucumber Salad', img:'img/cucumbersalad.jpg', time:15, kcal:90, pro:2, carbs:8, fat:5, cps:0.9, protein:'veg',
   tags:['quick','lowcal','plantforward','healthy'], diet:['vegetarian','vegan','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Cucumber',0.5,'ct','produce',1,0.88,'each'), ing('Sesame oil',0.5,'tsp','pantry',20,3.48,'5 oz bottle'), ing('Rice vinegar',1,'tsp','pantry',20,2.48,'12 oz bottle'), ing('Sesame seeds',0.5,'tsp','pantry',20,2.48,'2 oz jar'), ing('Basil bunch',0.1,'ct','produce',1,1.98,'1 bunch') ],
   steps:['Peel the cucumbers; quarter lengthwise and slice thick.','Salt lightly; rest 10 min, then drain.','Toss with sesame oil, rice vinegar and chili flakes if you like heat.','Finish with sesame seeds and torn basil.'] },
 { id:'gazpacho', mealType:'lunch', name:'Quick Gazpacho', img:'img/gazpacho.jpg', time:10, kcal:110, pro:3, carbs:16, fat:4, cps:1.1, protein:'veg',
   tags:['quick','lowcal','plantforward','healthy','antiinflammatory'], diet:['vegetarian','vegan','dairyfree','glutenfree'], equip:['stove'],
   ingredients:[ ing('Crushed tomatoes',0.5,'can','pantry',1,1.12,'14 oz can'), ing('Bell peppers',0.25,'ct','produce',3,2.94,'3 ct pack'), ing('Garlic',0.25,'clove','produce',10,0.58,'1 head (10 cloves)'), ing('White vinegar',0.25,'tsp','pantry',16,1.98,'16 oz bottle'), ing('Lime',0.25,'ct','produce',4,1.92,'4 ct bag'), ing('Olive oil',0.5,'tbsp','pantry',33,4.98,'16.9 oz bottle') ],
   steps:['Blend tomatoes (passata in the original), pepper, garlic, vinegar and lime until smooth.','Chill at least 30 min — gazpacho is a cold soup.','Serve with a thread of olive oil.'] },
);

const MEAL_DEFS = [ ['breakfast','Breakfast'], ['lunch','Lunch'], ['dinner','Dinner'], ['dessert','Dessert'], ['drink','Drinks'] ];
const MEAL_ORDER = MEAL_DEFS.map(([id]) => id);
const mealLabel = id => (MEAL_DEFS.find(([k]) => k === id) || [,'Dinner'])[1];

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
