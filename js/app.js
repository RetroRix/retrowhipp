/* RetroWhipp — meal planner. Whipp-style flow, Rick's stores + your own.
   Static app, all state in localStorage. No accounts, no tracking. */
'use strict';

/* ---------- state ---------- */
const APP_VERSION = 'v12';   // visible marker (start screen + My setup) — bump with asset ?v= stamps in index.html
const LS_KEY = 'retrowhipp.v1';
let S = load();
function load() {
  try { const raw = localStorage.getItem(LS_KEY); if (raw) return JSON.parse(raw); } catch (e) {}
  return null;
}
function freshState() {
  return {
    prefs: null,               // {store,budget,people,days[],chips[],equip[],diet,excludes[]}
    plans: [],                 // history records, oldest first
    currentPlanId: null,
    favorites: [],             // recipe ids
    customRecipes: [],         // user-created recipes (same shape as RECIPES)
    customIngredients: [],     // user-added ingredients {id,n,q,u,a,pq,pp,pl,cat}
    customOptions: { priorities: [], equipment: [], diets: [] },   // user's own chips: priorities/equipment are names, diets are {id,name,avoids[]}
    customStores: [],          // user's own stores {id,name,mult,bulk,icon,custom} (v8)
    edamam: { id: '', key: '', user: '' },   // your own free Edamam key (v12) — this browser only, sent only to api.edamam.com
    pantry: {},                // Costco carryover: ingredient name -> {qty, unit, value}
    insightsCfg: { window: 'month', stores: ['walmart','albertsons','wholefoods','costco','target'],
                   cards: { spend:true, trend:true, budget:true, bought:true, cooked:true, category:true, bystore:true, pantry:true },
                   boughtMode: 'checked' },
  };
}
if (!S) { S = freshState(); save(); }
if (!Array.isArray(S.customIngredients)) S.customIngredients = [];   // migration for pre-existing saves
if (!S.customOptions || typeof S.customOptions !== 'object') S.customOptions = { priorities: [], equipment: [], diets: [] };   // configurable fields (v6)
if (!Array.isArray(S.customOptions.priorities)) S.customOptions.priorities = [];
if (!Array.isArray(S.customOptions.equipment)) S.customOptions.equipment = [];
if (!Array.isArray(S.customOptions.diets)) S.customOptions.diets = [];
if (!Array.isArray(S.customRecipes)) S.customRecipes = [];
if (!Array.isArray(S.customStores)) S.customStores = [];   // your own stores (v8)
if (!S.edamam || typeof S.edamam !== 'object') S.edamam = { id: '', key: '', user: '' };   // Edamam key (v12)
CUSTOM_STORES = S.customStores;   // data.js storeById()/allStores() read through this
if (S.prefs && !Array.isArray(S.prefs.meals)) S.prefs.meals = ['dinner'];   // meal levels (2026-12-27): old prefs planned dinner only
S.plans.forEach(p => (p.days || []).forEach(d => { if (!d.meal) d.meal = 'dinner'; }));   // old plan entries were all dinners
function save() { CUSTOM_STORES = (S && S.customStores) || []; try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) {} }

/* The harvested library (data/library.json — TheMealDB + TheCocktailDB +
   Forkify + DummyJSON, converted at build time) loads async from the app's
   own origin and merges into the pool. Built-ins are always available; if
   the library fetch fails the app still works on built-ins + yours. */
let LIBRARY = [];
let libLoaded = false;
let libFailed = false;
function loadLibrary() {
  fetch('data/library.json?v=2')
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(arr => { LIBRARY = Array.isArray(arr) ? arr : []; libLoaded = true;
      if (view.name === 'library') render();
      if (view.name === 'quick' && QK.searched) { quickSearch(); render(); }
      if (!S.prefs && (view.name === 'start' || view.name === 'boot')) render(); })   // start-screen inspiration rail fills in
    .catch(() => { libFailed = true; if (view.name === 'library') render(); });
}
const allRecipes = () => RECIPES.concat(LIBRARY, S.customRecipes);
const recipeById = id => allRecipes().find(r => r.id === id);
const mealOf = r => (r && r.mealType) || 'dinner';
const planMeals = prefs => (prefs && Array.isArray(prefs.meals) && prefs.meals.length)
  ? MEAL_ORDER.filter(m => prefs.meals.includes(m)) : ['dinner'];
const $app = document.getElementById('app');
const $tabs = document.getElementById('tabs');
const money = n => '$' + n.toFixed(2);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2200); }

/* ---------- pricing ---------- */
/* Pack price at a store. Bulk stores (Costco, or your own warehouse store):
   pack holds 3x, costs 2.2x the base pack, times the store's price level
   (Costco's level is 1.00, so its prices are exactly as they always were).
   Cheaper per unit, bigger outlay — the honest bulk math. */
function priceFor(ing, storeId) {
  const st = storeById(storeId);
  if (st.bulk) return { packQty: ing.pq * 3, packPrice: +(ing.pp * 2.2 * st.mult).toFixed(2), packLabel: ing.pl + ' · bulk ×3' };
  return { packQty: ing.pq, packPrice: +(ing.pp * st.mult).toFixed(2), packLabel: ing.pl };
}

/* ---------- your own stores (v8) ---------- */
/* A store is a name + a price level (a multiplier vs the Walmart base book)
   + an optional warehouse flag. That is ALL the config there is — aisles,
   pack math, pantry and lists already work for any store, which is what
   makes the app usable outside El Paso (a dad's Smith's, a friend's H-E-B)
   with no account and nothing to sync: data is per-device localStorage. */
const BUILTIN_STORE_IDS = new Set(STORES.map(s => s.id));
const PRICE_LEVELS = [
  ['cheaper',    'Cheaper than Walmart',        0.95],
  ['walmart',    'About like Walmart',          1.00],
  ['target',     'A bit more — like Target',    1.02],
  ['albertsons', 'More — like Albertsons',      1.08],
  ['wholefoods', 'Premium — like Whole Foods',  1.25],
];
function relPriceLabel(mult) {
  const pct = Math.round((mult - 1) * 100);
  if (pct === 0) return '≈ same as Walmart prices';
  return pct < 0 ? `≈ ${-pct}% less than Walmart prices` : `≈ ${pct}% more than Walmart prices`;
}
function storeSub(s) {
  if (!s.custom) return s.sub;
  const pct = Math.round((s.mult - 1) * 100);
  const rel = pct === 0 ? '≈ Walmart prices' : (pct < 0 ? `≈ ${-pct}% cheaper than Walmart` : `≈ ${pct}% more than Walmart`);
  return (s.bulk ? 'Bulk mode · ' : 'Your store · ') + rel;
}
/* Store picker rows, shared by onboarding step 1 and My setup. `p` is the
   data-attribute prefix ('ob' | 'su'); your own stores carry a × to delete
   them (built-ins can never be deleted). Ends with the Add-a-store button. */
function storeListHTML(selId, p) {
  return allStores().map(s => `<div class="storerow"><button class="store ${selId === s.id ? 'sel' : ''}" data-${p}store="${s.id}">${s.icon} ${esc(s.name)} <small>${esc(storeSub(s))}</small></button>${s.custom ? `<button class="storedel" data-${p}delstore="${s.id}" title="Delete ${esc(s.name)}">×</button>` : ''}</div>`).join('')
    + `<button class="btn small ghost" id="${p}AddStore" type="button">＋ Add a store</button>`;
}
function wireStoreList(sel, p, rerender, from) {
  $app.querySelectorAll('[data-' + p + 'store]').forEach(b => b.onclick = () => { sel.store = b.dataset[p + 'store']; rerender(); });
  $app.querySelectorAll('[data-' + p + 'delstore]').forEach(b => b.onclick = () => deleteCustomStore(b.dataset[p + 'delstore'], rerender));
  document.getElementById(p + 'AddStore').onclick = () => { AS = { from, name: '', level: 'walmart', exact: 0, bulk: false }; go({ name: 'addstore' }); };
}
function deleteCustomStore(id, after) {
  const st = (S.customStores || []).find(x => x.id === id); if (!st) return;
  if (!confirm('Delete your store "' + st.name + '"?')) return;
  S.customStores = S.customStores.filter(x => x.id !== id);
  if (S.insightsCfg) S.insightsCfg.stores = (S.insightsCfg.stores || []).filter(x => x !== id);
  let fellBack = false;
  if (OB && OB.store === id) OB.store = 'walmart';
  if (SU && SU.store === id) SU.store = 'walmart';
  if (S.prefs && S.prefs.store === id) {
    S.prefs.store = 'walmart'; fellBack = true;
    const plan = currentPlan();
    if (plan && plan.store === id) repricePlan(plan, 'walmart');
  }
  save();
  toast(fellBack ? st.name + ' deleted — switched back to Walmart' : st.name + ' deleted');
  if (after) after();
}

/* ---------- solver ---------- */
const stem = w => w.toLowerCase().replace(/ies$/, 'y').replace(/oes$/, 'o').replace(/s$/, '');
function blockedSet(excludes) { return (excludes || []).map(e => stem(e.trim())).filter(Boolean); }
function ingredientBlocked(ingName, blocked) {
  const words = ingName.toLowerCase().split(/[^a-z]+/).map(stem);
  return blocked.some(b => {
    const ix = words.indexOf(b);
    if (ix >= 0) {
      /* "no olives" means the food — olive oil is a different staple and
         stays in (otherwise half the library dies on one dislike). */
      if (b === 'olive' && words[ix + 1] === 'oil') return false;
      return true;
    }
    return ingName.toLowerCase().includes(b);
  });
}
const BUILTIN_CHIP_IDS = new Set(CHIP_DEFS.map(([id]) => id));
const BUILTIN_EQUIP_IDS = new Set(EQUIP_DEFS.map(([id]) => id));
const BUILTIN_DIET_IDS = new Set(DIET_DEFS.map(([id]) => id));
/* Case-insensitive whole-word/phrase match: "wok" matches "in a wok," but
   not "woke"; "pressure cooker" matches as a phrase. */
function mentionsWord(text, phrase) {
  const p = String(phrase || '').trim().toLowerCase();
  if (!p) return false;
  const escp = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp('(^|[^a-z0-9])' + escp + '([^a-z0-9]|$)').test(String(text || '').toLowerCase());
}
function customDietById(id) { return S.customOptions.diets.find(d => d.id === id) || null; }
function dietLabel(id) {
  const b = DIET_DEFS.find(([k]) => k === id); if (b) return b[1];
  const cd = customDietById(id); return cd ? cd.name : id;
}
function passesDiet(r, diet) {
  if (!diet || diet === 'everything') return true;
  if (BUILTIN_DIET_IDS.has(diet)) return (r.diet || []).includes(diet);
  /* Custom diet: hard-filter on its own avoids list, with the exact same
     matcher as never-include. No avoids = a label, no filtering. */
  const cd = customDietById(diet);
  if (!cd || !cd.avoids || !cd.avoids.length) return true;
  const blocked = blockedSet(cd.avoids);
  return !r.ingredients.some(i => ingredientBlocked(i.n, blocked));
}
/* A recipe needs a custom equipment item when its equipment tags name it OR
   its name/steps mention it. Like built-in kit, that recipe is only
   eligible when the user actually has the item selected. */
function recipeNeedsCustomEquip(r, name) {
  if ((r.equip || []).includes(name)) return true;
  return mentionsWord((r.name || '') + ' ' + ((r.steps || []).join(' ')), name);
}
function recipeEquipOK(r, equip) {
  if ((r.equip || []).some(e => !equip.has(e))) return false;         // hard: kitchen (built-in + tagged custom)
  for (const name of S.customOptions.equipment) {
    if (!equip.has(name) && recipeNeedsCustomEquip(r, name)) return false;
  }
  return true;
}
/* Custom priorities boost recipes that actually mention the word — in the
   name, tags, cuisine/source, protein or ingredients. No match = no boost;
   nothing is invented. */
function customPriorityMatch(r, word) {
  const hay = [r.name || '', (r.tags || []).join(' '), r.protein || '', r.sourceName || '',
               (r.ingredients || []).map(i => i.n).join(' ')].join(' ').toLowerCase();
  return hay.includes(String(word).toLowerCase());
}
function eligibleRecipes(prefs, excludeIds, mealType) {
  const blocked = blockedSet(prefs.excludes);
  const equip = new Set(prefs.equip || []);
  return allRecipes().filter(r => {
    if (mealType && mealOf(r) !== mealType) return false;
    if (excludeIds && excludeIds.includes(r.id)) return false;
    if (!passesDiet(r, prefs.diet)) return false;
    if (!recipeEquipOK(r, equip)) return false;                        // hard: kitchen
    if (r.ingredients.some(i => ingredientBlocked(i.n, blocked))) return false; // hard: dislikes/allergies
    return true;
  });
}
/* Static part of the score: everything that does not depend on what has
   already been picked. Used to pre-rank very large pools (the harvested
   library runs to thousands) before the full dynamic scoring. */
function staticScore(r, prefs) {
  let s = 0;
  (prefs.chips || []).forEach(c => {
    if (BUILTIN_CHIP_IDS.has(c)) { if (r.tags.includes(c)) s += 2; }
    else if (customPriorityMatch(r, c)) s += 2;   // your own priority: boost what mentions it
  });
  if ((prefs.chips || []).includes('quick') && r.time <= 20) s += 1;
  if ((prefs.chips || []).includes('highprotein') && r.pro >= 40) s += 1;
  if ((prefs.chips || []).includes('lowcal') && r.kcal <= 540) s += 1;
  return s;
}
function scoreRecipe(r, prefs, picked, pickedIngs) {
  let s = staticScore(r, prefs);
  const pIngs = pickedIngs || (() => { const st = new Set(); picked.forEach(p => p.ingredients.forEach(i => st.add(i.n))); return st; })();
  r.ingredients.forEach(i => { if (pIngs.has(i.n)) s += 0.3; });   // shared ingredients
  picked.forEach(p => { if (p.protein === r.protein) s -= 1; });        // variety
  const last = picked[picked.length - 1];
  if (last && last.protein === r.protein) s -= 2;                        // no back-to-back protein
  s += Math.random() * 0.6;
  return s;
}
/* Exact cheapest way to fill the slots after the current one: meal types
   partition the slots, so per type it is the sum of the k cheapest recipes
   still available (k = that type's remaining slots). Used as the budget
   guard — a static pool minimum underestimates once cheap recipes are used
   up, which is how a week could drift over budget.
   poolsByCps: per-type pools pre-sorted by cps, so each check only walks
   the cheapest few entries instead of re-sorting thousands of recipes. */
function minCompletionCost(poolsByCps, pickedSet, futureSlots, candidate) {
  const byType = {};
  futureSlots.forEach(s => { byType[s.meal] = (byType[s.meal] || 0) + 1; });
  let total = 0;
  for (const type of Object.keys(byType)) {
    const k = byType[type];
    let need = k, scanned = 0;
    for (const r of poolsByCps[type]) {
      if (!need) break;
      scanned++;
      if (r === candidate || pickedSet.has(r)) continue;
      total += r.cps; need--;
    }
    if (need) return Infinity;
  }
  return total;
}
function solveWeek(prefs, weekStartISO) {
  /* One slot per (cooking day × enabled meal). Picks run slot by slot with a
     single shared budget across every meal level turned on. */
  const meals = planMeals(prefs);
  const slots = [];
  prefs.days.forEach(day => meals.forEach(meal => slots.push({ day, meal })));
  const pools = {};
  const poolsByCps = {};
  meals.forEach(m => { pools[m] = eligibleRecipes(prefs, [], m); poolsByCps[m] = pools[m].slice().sort((a, b) => a.cps - b.cps); });
  const picked = [];   // recipes chosen so far (variety/shared-ingredient scoring)
  const pickedSet = new Set();
  const picks = [];    // {day, meal, recipe}
  let spent = 0;
  for (let s = 0; s < slots.length; s++) {
    const slot = slots[s];
    const avail = pools[slot.meal].filter(r => !pickedSet.has(r));
    if (!avail.length) continue;   // no recipe of this meal type survives the filters — slot stays empty
    /* With the harvested library a pool can hold thousands. Pre-rank by the
       static score and fully score the top 200 plus a random 100 of the
       rest — variety survives, planning stays fast. Small pools (built-ins
       only) are scored in full, exactly as before. */
    let cand = avail;
    if (avail.length > 300) {
      const ranked = avail.map(r => ({ r, s: staticScore(r, prefs) })).sort((a, b) => b.s - a.s);
      cand = ranked.slice(0, 200).map(x => x.r);
      const rest = ranked.slice(200);
      for (let i = 0; i < 100 && rest.length; i++) cand.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0].r);
    }
    const pickedIngs = new Set(); picked.forEach(p => p.ingredients.forEach(i => pickedIngs.add(i.n)));
    const sorted = cand.slice().sort((a, b) => scoreRecipe(b, prefs, picked, pickedIngs) - scoreRecipe(a, prefs, picked, pickedIngs));
    let choice = sorted.find(r => spent + (r.cps + minCompletionCost(poolsByCps, pickedSet, slots.slice(s + 1), r)) * prefs.people <= prefs.budget);
    if (!choice) choice = poolsByCps[slot.meal].find(r => !pickedSet.has(r)); // nothing fits: cheapest, flagged later
    picked.push(choice); pickedSet.add(choice); picks.push({ day: slot.day, meal: slot.meal, recipe: choice }); spent += choice.cps * prefs.people;
  }
  return buildPlan(prefs, weekStartISO, picks);
}
function swapCandidates(prefs, plan, dayIdx) {
  const cur = plan.days[dayIdx];
  const others = plan.days.filter((_, i) => i !== dayIdx).map(d => recipeById(d.recipeId)).filter(Boolean);
  const spentOthers = plan.days.reduce((t, d, i) => i === dayIdx ? t : t + recipeById(d.recipeId).cps * plan.people, 0);
  const room = prefs.budget - spentOthers;
  const pool = eligibleRecipes(prefs, plan.days.map(d => d.recipeId), cur.meal || 'dinner');
  return pool.map(r => ({ r, fits: r.cps * plan.people <= room, score: scoreRecipe(r, prefs, others) }))
             .sort((a, b) => (b.fits - a.fits) || (b.score - a.score));
}

/* ---------- grocery list + plan record ---------- */
function aggregateItems(plan) {
  const map = new Map();
  plan.days.forEach(d => {
    const r = recipeById(d.recipeId); if (!r) return;
    r.ingredients.forEach(i => {
      const key = i.n + '|' + i.u;
      if (!map.has(key)) map.set(key, { name: i.n, unit: i.u, aisle: i.a, cat: i.cat || i.a, qty: 0, ing: i });
      map.get(key).qty += i.q * d.servings;
    });
  });
  const items = [];
  map.forEach(it => {
    const p = priceFor(it.ing, plan.store);
    let packs = Math.max(1, Math.ceil(it.qty / p.packQty - 1e-9));
    let fromPantry = false;
    if (storeById(plan.store).bulk) {
      const have = (S.pantry[it.name] && S.pantry[it.name].unit === it.unit) ? S.pantry[it.name].qty : 0;
      if (have >= it.qty) { packs = 0; fromPantry = true; }
    }
    items.push({ name: it.name, unit: it.unit, aisle: it.aisle, cat: it.cat, qty: +it.qty.toFixed(2),
                 packs, packQty: p.packQty, packPrice: p.packPrice, packLabel: p.packLabel,
                 price: +(packs * p.packPrice).toFixed(2), fromPantry, checked: false });
  });
  return items.sort((a, b) => AISLE_ORDER.indexOf(a.aisle) - AISLE_ORDER.indexOf(b.aisle) || a.name.localeCompare(b.name));
}
function buildPlan(prefs, weekStartISO, picks) {
  const plan = {
    id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 999),
    weekStart: weekStartISO, store: prefs.store, people: prefs.people, budget: prefs.budget,
    days: picks.map(pk => ({ day: pk.day, meal: pk.meal, recipeId: pk.recipe.id, servings: prefs.people })),
    createdAt: new Date().toISOString(),
  };
  plan.consumedTotal = +plan.days.reduce((t, d) => t + recipeById(d.recipeId).cps * d.servings, 0).toFixed(2);
  plan.items = aggregateItems(plan);
  plan.basketTotal = +plan.items.reduce((t, i) => t + i.price, 0).toFixed(2);
  plan.carryover = storeById(plan.store).bulk ? +Math.max(0, plan.basketTotal - plan.consumedTotal).toFixed(2) : 0;
  plan.overBudget = plan.consumedTotal > plan.budget;
  return plan;
}
/* When a Costco plan is saved, stock the pantry with what the packs hold,
   minus what the week eats. Leftovers carry into later weeks at $0. */
function stockPantry(plan) {
  if (!storeById(plan.store).bulk) return;
  plan.items.forEach(it => {
    if (it.fromPantry) {
      const p = S.pantry[it.name]; if (p) { p.qty = +(p.qty - it.qty).toFixed(2); if (p.qty <= 0) delete S.pantry[it.name]; }
      return;
    }
    const bought = it.packs * it.packQty;
    const left = bought - it.qty;
    const unitValue = it.packPrice / it.packQty;
    if (left > 0.001) S.pantry[it.name] = { qty: +left.toFixed(2), unit: it.unit, value: +(left * unitValue).toFixed(2) };
  });
}
function savePlan(plan) {
  const ix = S.plans.findIndex(p => p.id === plan.id);
  if (ix >= 0) { S.plans[ix] = plan; S.currentPlanId = plan.id; save(); return; }
  /* One record per week: generating a week that already has a record
     REPLACES that record instead of stacking a new one on top. Stacked
     same-week records were the accumulation bug (Dec 28): Insights summed
     every record's basket, so each Regenerate made "total spent" grow for
     the same week — and bulk plans re-stocked the pantry every time too. */
  const sameWeek = S.plans.findIndex(p => p.weekStart === plan.weekStart);
  if (sameWeek >= 0) {
    unstockPantry(S.plans[sameWeek]);
    S.plans[sameWeek] = plan;
    S.currentPlanId = plan.id;
    stockPantry(plan);
    save(); return;
  }
  S.plans.push(plan); stockPantry(plan);
  S.currentPlanId = plan.id; save();
}
/* Mirror of stockPantry: reverse a superseded plan's pantry effect before
   its replacement stocks its own. Valued at the old plan's own pack prices —
   the pantry is an estimate aid, so a close reversal beats a growing one. */
function unstockPantry(plan) {
  if (!plan || !storeById(plan.store).bulk) return;
  plan.items.forEach(it => {
    const unitValue = it.packQty ? it.packPrice / it.packQty : 0;
    if (it.fromPantry) {   // the old plan ate pantry stock — put it back
      const cur = S.pantry[it.name];
      if (cur && cur.unit === it.unit) { cur.qty = +(cur.qty + it.qty).toFixed(2); cur.value = +(cur.qty * unitValue).toFixed(2); }
      else if (!cur) S.pantry[it.name] = { qty: it.qty, unit: it.unit, value: +(it.qty * unitValue).toFixed(2) };
      return;
    }
    const left = it.packs * it.packQty - it.qty;   // what the old plan added
    if (left > 0.001) {
      const cur = S.pantry[it.name];
      if (cur && cur.unit === it.unit) {
        cur.qty = +(cur.qty - left).toFixed(2);
        if (cur.qty <= 0) delete S.pantry[it.name]; else cur.value = +(cur.qty * unitValue).toFixed(2);
      }
    }
  });
}
const currentPlan = () => S.plans.find(p => p.id === S.currentPlanId) || null;
function mondayOf(date) {
  const d = new Date(date); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); d.setHours(0,0,0,0); return d;
}
function fmtRange(plan) {
  const a = new Date(plan.weekStart + 'T00:00:00'); const b = new Date(a); b.setDate(b.getDate() + 6);
  const f = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return f(a) + ' – ' + f(b);
}

/* ---------- router ---------- */
let view = { name: 'boot' };
let histStack = [];   // view-history stack for the back button
function go(v) {
  if (view && view.name !== 'boot' && v.name !== view.name) histStack.push(view);
  view = v; render(); window.scrollTo(0, 0);
}
function goHome(v) { histStack = []; view = v; render(); window.scrollTo(0, 0); }  // tab roots / completed flows
const BACK_FALLBACK = { onboarding: 'start', recipe: 'plan', swap: 'plan', grocery: 'plan', insights: 'plan', library: 'plan',
                        favpick: 'library', create: 'library', addingredient: 'library', historyplan: 'library',
                        online: 'library', onlinepreview: 'online', quickrecipe: 'quick', setup: 'plan', compare: 'grocery', addstore: 'setup' };
function goBack() {
  const prev = histStack.pop();
  if (prev) { view = prev; render(); window.scrollTo(0, 0); return; }
  if (view.name === 'swap') { view = { name: 'recipe', planId: view.planId, dayIdx: view.dayIdx }; }
  else if (view.name === 'quick') { view = { name: S.prefs ? 'plan' : 'start' }; }
  else view = { name: BACK_FALLBACK[view.name] || (S.prefs ? 'plan' : 'start') };
  render(); window.scrollTo(0, 0);
}
const backBtnHTML = (label) => `<button class="btn small ghost backbtn" id="backBtn">‹ ${label || 'Back'}</button>`;
function wireBack() { const b = document.getElementById('backBtn'); if (b) b.onclick = goBack; }
function render() {
  const hasPrefs = !!S.prefs;
  $tabs.style.display = hasPrefs ? 'flex' : 'none';
  const tabFor = { recipe: 'plan', swap: 'plan', quick: 'plan', quickrecipe: 'plan', setup: 'plan', addstore: 'plan', compare: 'grocery', favpick: 'library', create: 'library', addingredient: 'library', historyplan: 'library', online: 'library', onlinepreview: 'library' }[view.name] || view.name;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === tabFor));
  if (!hasPrefs) {
    /* No setup yet: the start screen offers both paths, and Quick mode works
       with zero onboarding — it never writes prefs. */
    switch (view.name) {
      case 'onboarding': return viewOnboarding();
      case 'addstore': return viewAddStore();
      case 'quick': return viewQuick();
      case 'quickrecipe': return viewQuickRecipe();
      default: return viewStart();
    }
  }
  switch (view.name) {
    case 'plan': return viewPlan();
    case 'recipe': return viewRecipe();
    case 'swap': return viewSwap();
    case 'grocery': return viewGrocery();
    case 'compare': return viewCompare();
    case 'addstore': return viewAddStore();
    case 'setup': return viewSetup();
    case 'quick': return viewQuick();
    case 'quickrecipe': return viewQuickRecipe();
    case 'insights': return viewInsights();
    case 'library': return viewLibrary();
    case 'favpick': return viewFavPick();
    case 'create': return viewCreate();
    case 'addingredient': return viewAddIngredient();
    case 'historyplan': return viewHistoryPlan();
    case 'online': return viewOnline();
    case 'onlinepreview': return viewOnlinePreview();
    default: return viewPlan();
  }
}

/* ---------- configurable chip groups (shared: onboarding + My setup) ----------
   Every group is user-extensible. Your own priorities, kitchen kit and diets
   live in S.customOptions and are saved the moment you add them — so a chip
   added in onboarding shows up in My setup and vice versa. Custom chips carry
   a × to delete them (built-ins can never be deleted); deleting also cleans
   the item out of current selections. `sel` is the object being edited
   ({chips[], equip[], diet, excludes[]} — OB in onboarding, SU in My setup)
   and `p` is the data-attribute prefix ('ob' | 'su'). */
function chipGroupsHTML(sel, p) {
  const del = (attr, val, title) => `<button class="chip chipdel" data-${p}${attr}="${esc(val)}" title="${title}">×</button>`;
  return `
  <div class="card"><div class="secttl">Priorities</div>
  ${CHIP_DEFS.map(([id, label]) => `<button class="chip ${sel.chips.includes(id) ? 'on' : ''}" data-${p}chip="${id}">${label}</button>`).join('')}
  ${S.customOptions.priorities.map(name => `<span class="chipwrap"><button class="chip ${sel.chips.includes(name) ? 'on' : ''}" data-${p}chip="${esc(name)}">${esc(name)}</button>${del('delpri', name, 'Delete your priority')}</span>`).join('')}
  <p class="muted" style="margin:6px 0 2px">Your own priorities boost recipes that mention them.</p>
  <div class="minirow"><input type="text" id="${p}PriInput" placeholder="Add your own — e.g. Thai, Spicy, BBQ"><button class="chip" id="${p}PriAdd" type="button">＋ Add</button></div></div>
  <div class="card"><div class="secttl">Your kitchen</div>
  ${EQUIP_DEFS.map(([id, label]) => `<button class="chip ${sel.equip.includes(id) ? 'on' : ''}" data-${p}equip="${id}">${label}</button>`).join('')}
  ${S.customOptions.equipment.map(name => `<span class="chipwrap"><button class="chip ${sel.equip.includes(name) ? 'on' : ''}" data-${p}equip="${esc(name)}">${esc(name)}</button>${del('delequip', name, 'Delete your kitchen item')}</span>`).join('')}
  <p class="muted" style="margin:6px 0 2px">Add kit you own — recipes that need it only appear when it's selected, same as the built-ins.</p>
  <div class="minirow"><input type="text" id="${p}EquipInput" placeholder="Add your own — e.g. Wok, Grill, Smoker"><button class="chip" id="${p}EquipAdd" type="button">＋ Add</button></div></div>
  <div class="card"><div class="secttl">Diet</div>
  ${DIET_DEFS.map(([id, label]) => `<button class="chip ${sel.diet === id ? 'on' : ''}" data-${p}diet="${id}">${label}</button>`).join('')}
  ${S.customOptions.diets.map(d => `<span class="chipwrap"><button class="chip ${sel.diet === d.id ? 'on' : ''}" data-${p}diet="${d.id}">${esc(d.name)}</button>${sel.diet === d.id ? '' : del('deldiet', d.id, 'Delete your diet')}</span>`).join('')}
  <p class="muted" style="margin:6px 0 2px">Your own diet: name it, then list the foods it avoids (comma separated) — recipes containing them are hard-filtered out, just like never-include. <b>No avoids listed = no filtering, just a label.</b></p>
  <div class="minirow"><input type="text" id="${p}DietName" placeholder="Diet name — e.g. No pork nights"><input type="text" id="${p}DietAvoids" placeholder="Avoids — e.g. pork, bacon"></div>
  <button class="btn small ghost" id="${p}DietAdd" type="button">＋ Add your diet</button></div>
  <div class="card"><div class="secttl">Never include — allergies & dislikes (hard exclude)</div>
  ${COMMON_EXCLUDES.map(x => `<button class="chip ${sel.excludes.includes(x) ? 'on' : ''}" data-${p}ex="${esc(x)}">${sel.excludes.includes(x) ? '✕ ' : ''}${esc(x)}</button>`).join('')}
  ${sel.excludes.filter(x => !COMMON_EXCLUDES.includes(x)).map(x => `<button class="chip on" data-${p}ex="${esc(x)}">✕ ${esc(x)}</button>`).join('')}
  <input type="text" id="${p}ExInput" placeholder="Add your own — e.g. olives, peanuts, cilantro">
  <button class="btn small ghost" id="${p}ExAdd" type="button">+ Add to never-include</button></div>`;
}
function wireChipGroups(sel, p, rerender) {
  const tog = (arr, v) => arr.includes(v) ? arr.filter(x => x !== v) : arr.concat(v);
  const cleanPrefs = fn => { if (S.prefs && S.prefs !== sel) fn(S.prefs); };
  $app.querySelectorAll('[data-' + p + 'chip]').forEach(b => b.onclick = () => { sel.chips = tog(sel.chips, b.dataset[p + 'chip']); rerender(); });
  $app.querySelectorAll('[data-' + p + 'equip]').forEach(b => b.onclick = () => { sel.equip = tog(sel.equip, b.dataset[p + 'equip']); rerender(); });
  $app.querySelectorAll('[data-' + p + 'diet]').forEach(b => b.onclick = () => { sel.diet = b.dataset[p + 'diet']; rerender(); });
  $app.querySelectorAll('[data-' + p + 'ex]').forEach(b => b.onclick = () => { sel.excludes = tog(sel.excludes, b.dataset[p + 'ex']); rerender(); });
  const nameTaken = (defs, customs, v) => defs.some(([id, label]) => id === v.toLowerCase() || label.toLowerCase() === v.toLowerCase())
    || customs.some(c => String(typeof c === 'string' ? c : c.name).toLowerCase() === v.toLowerCase());
  document.getElementById(p + 'PriAdd').onclick = () => {
    const v = document.getElementById(p + 'PriInput').value.trim();
    if (!v) return;
    if (nameTaken(CHIP_DEFS, S.customOptions.priorities, v)) { toast('That priority already exists'); return; }
    S.customOptions.priorities.push(v); if (!sel.chips.includes(v)) sel.chips.push(v); save(); rerender();
  };
  document.getElementById(p + 'EquipAdd').onclick = () => {
    const v = document.getElementById(p + 'EquipInput').value.trim();
    if (!v) return;
    if (nameTaken(EQUIP_DEFS, S.customOptions.equipment, v)) { toast('That kitchen item already exists'); return; }
    S.customOptions.equipment.push(v); if (!sel.equip.includes(v)) sel.equip.push(v); save(); rerender();
  };
  document.getElementById(p + 'DietAdd').onclick = () => {
    const name = document.getElementById(p + 'DietName').value.trim();
    if (!name) { toast('Give your diet a name'); return; }
    if (nameTaken(DIET_DEFS, S.customOptions.diets, name)) { toast('That diet already exists'); return; }
    const avoids = document.getElementById(p + 'DietAvoids').value.split(',').map(s => s.trim()).filter(Boolean);
    const d = { id: 'cd' + Date.now().toString(36), name, avoids };
    S.customOptions.diets.push(d); sel.diet = d.id; save(); rerender();
  };
  document.getElementById(p + 'ExAdd').onclick = () => {
    const v = document.getElementById(p + 'ExInput').value.trim();
    if (v && !sel.excludes.includes(v)) { sel.excludes.push(v); rerender(); }
  };
  $app.querySelectorAll('[data-' + p + 'delpri]').forEach(b => b.onclick = () => {
    const v = b.dataset[p + 'delpri'];
    S.customOptions.priorities = S.customOptions.priorities.filter(x => x !== v);
    sel.chips = sel.chips.filter(x => x !== v); cleanPrefs(pr => { pr.chips = (pr.chips || []).filter(x => x !== v); });
    save(); rerender();
  });
  $app.querySelectorAll('[data-' + p + 'delequip]').forEach(b => b.onclick = () => {
    const v = b.dataset[p + 'delequip'];
    S.customOptions.equipment = S.customOptions.equipment.filter(x => x !== v);
    sel.equip = sel.equip.filter(x => x !== v); cleanPrefs(pr => { pr.equip = (pr.equip || []).filter(x => x !== v); });
    S.customRecipes.forEach(r => { r.equip = (r.equip || []).filter(x => x !== v); });   // your recipes no longer require kit you removed
    save(); rerender();
  });
  $app.querySelectorAll('[data-' + p + 'deldiet]').forEach(b => b.onclick = () => {
    const id = b.dataset[p + 'deldiet'];
    if (sel.diet === id) { toast('That diet is selected — pick another diet first'); return; }
    S.customOptions.diets = S.customOptions.diets.filter(d => d.id !== id);
    cleanPrefs(pr => { if (pr.diet === id) pr.diet = 'everything'; });
    save(); rerender();
  });
}

/* ---------- onboarding ---------- */
let OB = null;
let stashPrefs = null;   // prefs kept when "Start over" is tapped, so step 1 can go back to the plan
function viewOnboarding() {
  if (!OB) OB = { step: 1, store: 'walmart', budget: 100, people: 4, days: ['Mon','Tue','Wed','Thu','Fri'],
                  meals: (stashPrefs && Array.isArray(stashPrefs.meals) && stashPrefs.meals.length) ? stashPrefs.meals.slice() : ['dinner'],
                  chips: ['quick','highprotein'], equip: ['stove','oven'], diet: 'everything', excludes: [] };
  if (OB.step === 1) {
    $app.innerHTML = `<div class="logo">RetroWhipp</div><h1>Where do you shop?</h1>
      <p class="step">Step 1 of 3 — pick your store, or add your own below. Somewhere else entirely? Add the store you actually shop at.</p>
      ${storeListHTML(OB.store, 'ob')}
      <p class="muted">Switch stores any week — your tastes, diet and dislikes carry over.</p>
      <button class="btn" id="obNext">Continue</button>
      ${stashPrefs ? `<button class="btn ghost" id="obBackPlan">‹ Back to my plan</button>` : `<button class="btn ghost" id="obBack">‹ Back</button>`}`;
    wireStoreList(OB, 'ob', viewOnboarding, 'ob');
    document.getElementById('obNext').onclick = () => { OB.step = 2; viewOnboarding(); window.scrollTo(0,0); };
    const bb1 = document.getElementById('obBack');
    if (bb1) bb1.onclick = () => { OB = null; goBack(); };   // step 1 is a screen like any other: Back returns to whoever sent you here (the start screen), and nothing is written to prefs on the way
    const bp = document.getElementById('obBackPlan');
    if (bp) bp.onclick = () => { S.prefs = stashPrefs; stashPrefs = null; OB = null; save(); goHome({ name: 'plan' }); };
  } else if (OB.step === 2) {
    $app.innerHTML = `<div class="logo">RetroWhipp</div><h1>What's the week cost?</h1><p class="step">Step 2 of 3</p>
      <div class="card"><div class="muted">Weekly budget · ${storeById(OB.store).name}</div>
      <div class="big" id="obBudgetVal">$${OB.budget}</div>
      <input type="range" id="obBudget" min="25" max="250" step="5" value="${OB.budget}">
      <div class="muted">$25 — $250</div></div>
      <div class="card"><div class="muted" style="margin-bottom:6px">Cooking for</div>
      ${[1,2,3,4,5,6].map(n => `<button class="chip ${OB.people === n ? 'on' : ''}" data-people="${n}">${n} ${n === 1 ? 'person' : 'people'}</button>`).join('')}</div>
      <div class="card"><div class="muted" style="margin-bottom:6px">Cooking days</div>
      ${DAYS.map(d => `<button class="chip ${OB.days.includes(d) ? 'on' : ''}" data-day="${d}">${d}</button>`).join('')}</div>
      <div class="card"><div class="muted" style="margin-bottom:6px">Meals to plan</div>
      ${MEAL_DEFS.map(([id, label]) => `<button class="chip ${OB.meals.includes(id) ? 'on' : ''}" data-mealsel="${id}">${label}</button>`).join('')}
      <div class="muted" style="margin-top:6px">Your budget covers everything you turn on. Dinner only = the classic RetroWhipp week.</div></div>
      <button class="btn" id="obNext" ${OB.days.length && OB.meals.length ? '' : 'disabled'}>Continue</button>
      <button class="btn ghost" id="obBack">Back</button>`;
    document.getElementById('obBudget').oninput = e => { OB.budget = +e.target.value; document.getElementById('obBudgetVal').textContent = '$' + OB.budget; };
    $app.querySelectorAll('[data-people]').forEach(b => b.onclick = () => { OB.people = +b.dataset.people; viewOnboarding(); });
    $app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { const d = b.dataset.day; OB.days = OB.days.includes(d) ? OB.days.filter(x => x !== d) : DAYS.filter(x => OB.days.includes(x) || x === d); viewOnboarding(); });
    $app.querySelectorAll('[data-mealsel]').forEach(b => b.onclick = () => { const m = b.dataset.mealsel; OB.meals = OB.meals.includes(m) ? OB.meals.filter(x => x !== m) : MEAL_ORDER.filter(x => OB.meals.includes(x) || x === m); viewOnboarding(); });
    document.getElementById('obNext').onclick = () => { OB.step = 3; viewOnboarding(); window.scrollTo(0,0); };
    document.getElementById('obBack').onclick = () => { OB.step = 1; viewOnboarding(); };
  } else {
    $app.innerHTML = `<div class="logo">RetroWhipp</div><h1>Make it yours</h1>
      <p class="step">Step 3 of 3 — dislikes and allergies are hard filters, not suggestions. Every group takes your own entries too — add what fits your kitchen and your table.</p>
      ${chipGroupsHTML(OB, 'ob')}
      <button class="btn" id="obCreate">Create my plan</button>
      <button class="btn ghost" id="obBack">Back</button>`;
    wireChipGroups(OB, 'ob', viewOnboarding);
    document.getElementById('obBack').onclick = () => { OB.step = 2; viewOnboarding(); };
    document.getElementById('obCreate').onclick = () => {
      S.prefs = { store: OB.store, budget: OB.budget, people: OB.people, days: OB.days.slice(), meals: OB.meals.slice(),
                  chips: OB.chips.slice(), equip: OB.equip.slice(), diet: OB.diet, excludes: OB.excludes.slice() };
      save(); viewGenerating(mondayOf(new Date()).toISOString().slice(0, 10));
    };
  }
}
function viewGenerating(weekStartISO, offsetWeeks) {
  $tabs.style.display = 'none';
  $app.innerHTML = `<div class="logo">RetroWhipp</div><h1>Planning your week…</h1><div class="spin"></div>
    <p style="text-align:center" class="muted">Filtering by diet, allergies &amp; kitchen<br>Scoring for your priorities<br>Balancing the week under ${money(S.prefs.budget)}<br>Building your grocery list</p>
    <div class="card"><b>How it decides</b><p class="muted">Hard filters first — anything with an excluded ingredient is out, period. Then one meal per slot you turned on (breakfast, lunch, dinner) that keeps the whole week under your cap, favoring variety and shared ingredients.</p></div>`;
  setTimeout(() => {
    const plan = solveWeek(S.prefs, weekStartISO);
    if (!plan.days.length) { toast('No recipes survive those filters — loosen a filter'); OB = null; goHome({ name: 'boot' }); return; }
    savePlan(plan); goHome({ name: 'plan' });
  }, 1500);
}

/* ---------- start screen: two paths, nothing locked in ---------- */
/* Inspiration rail for the start screen: built-ins first (local photos,
   always available), then library recipes once the pool has loaded. */
function startRailItems() {
  const withImg = arr => arr.filter(r => r.img);
  const byMeal = { dinner: [], breakfast: [], lunch: [], dessert: [], drink: [] };
  RECIPES.forEach(r => { if (byMeal[mealOf(r)]) byMeal[mealOf(r)].push(r); });
  return withImg(byMeal.dinner).slice(0, 10)
    .concat(withImg(byMeal.breakfast).slice(0, 4), withImg(byMeal.lunch).slice(0, 4),
            withImg(LIBRARY).slice(0, 14));
}
function viewStart() {
  if (view.name === 'boot') view.name = 'start';   // so Back from a rail recipe returns here, not to Quick search
  const rail = startRailItems();
  $app.innerHTML = `<div class="hero">
      <img src="img/burrito.jpg" alt="Chicken Burrito Bowls">
      <div class="hero-shade"></div>
      <div class="hero-txt">
        <div class="logo">RetroWhipp</div>
        <h1>What's cooking?</h1>
        <p>Two ways in — plan a whole week, or just hunt for a recipe. Nothing you pick here locks you into anything.</p>
      </div>
    </div>
    <button class="tile" id="pathPlan">
      <img src="img/sheetpan.jpg" alt="">
      <span class="tile-shade"></span>
      <span class="tile-txt"><b>📅 Plan my week</b><small>the full flow — store, budget, tastes</small></span>
    </button>
    <button class="tile" id="pathQuick">
      <img src="img/bolognese.jpg" alt="">
      <span class="tile-shade"></span>
      <span class="tile-txt"><b>🔍 Just find recipes</b><small>search by the ingredients you have</small></span>
    </button>
    <h3 class="sec">From the library — tap one to look</h3>
    <div class="rail" id="inspRail">
      ${rail.map(r => `<button class="railitem" data-rail="${esc(r.id)}"><img src="${esc(r.img)}" alt="${esc(r.name)}" loading="lazy"><span>${esc(r.name)}</span></button>`).join('')}
    </div>
    <p class="muted startfoot">RetroWhipp ${APP_VERSION} · No account, no tracking — your data stays on this device.</p>`;
  document.getElementById('pathPlan').onclick = () => { OB = null; go({ name: 'onboarding' }); };
  document.getElementById('pathQuick').onclick = () => go({ name: 'quick' });
  $app.querySelectorAll('[data-rail]').forEach(el => el.onclick = () => go({ name: 'quickrecipe', recipeId: el.dataset.rail, servings: S.prefs ? S.prefs.people : 4 }));
}

/* ---------- quick mode: recipe ideas from ingredients, no setup ---------- */
/* Quick mode NEVER writes prefs/store/budget. It reads saved prefs only to
   offer them as optional silent filters (with a visible note + opt-out). */
let QK = { text: '', ings: [], meal: 'any', maxTime: 0, usePrefs: true, results: null, total: 0, searched: false,
           useEdamam: true, edamam: null, edamamNote: '', edamamSig: '' };
function termMatch(ingName, term) {
  const t = String(term || '').trim().toLowerCase(); if (!t) return false;
  const words = ingName.toLowerCase().split(/[^a-z]+/).map(stem);
  if (words.includes(stem(t))) return true;
  if (t.includes(' ')) return t.split(/\s+/).every(w => words.includes(stem(w)) || ingName.toLowerCase().includes(w));
  return ingName.toLowerCase().includes(t);
}
function quickTerms() {
  const fromText = QK.text.split(',').map(s => s.trim()).filter(Boolean);
  return Array.from(new Set(QK.ings.concat(fromText).map(s => s.toLowerCase())));
}
/* Dish match: a term can be a DISH word ("soup", "pasta", "cake", "tacos") —
   those live in the recipe's name / tags / cuisine / meal type, not in its
   ingredient list (the v10 search matched ingredients only, so "soup"
   returned the ONE recipe that lists soup as an ingredient). Level 2 = the
   term is in the recipe NAME (counts as strongly as an ingredient hit);
   level 1 = tags / protein / source-cuisine / meal type. */
function dishMatchLevel(r, term) {
  const t = String(term || '').trim().toLowerCase(); if (!t) return 0;
  const st = stem(t);
  const inText = txt => {
    const s = String(txt || '').toLowerCase();
    return s.split(/[^a-z]+/).map(stem).includes(st) || (t.includes(' ') && s.includes(t));
  };
  if (inText(r.name)) return 2;
  const label = (MEAL_DEFS.find(([id]) => id === mealOf(r)) || [])[1] || '';
  const fields = [(r.tags || []).join(' '), r.protein || '', r.sourceName || '', mealOf(r), label].join(' ');
  return inText(fields) ? 1 : 0;
}
function quickSearch() {
  const terms = quickTerms();
  let pool = allRecipes();
  if (S.prefs && QK.usePrefs) {
    const blocked = blockedSet(S.prefs.excludes);
    const equip = new Set(S.prefs.equip || []);
    pool = pool.filter(r => passesDiet(r, S.prefs.diet)
      && recipeEquipOK(r, equip)
      && !r.ingredients.some(i => ingredientBlocked(i.n, blocked)));
  }
  if (QK.meal !== 'any') pool = pool.filter(r => mealOf(r) === QK.meal);
  if (QK.maxTime) pool = pool.filter(r => r.time <= QK.maxTime);
  const scored = [];
  pool.forEach(r => {
    const used = [], dish = [], missing = [];
    let score = 0;
    terms.forEach(t => {
      const ingHit = r.ingredients.some(i => termMatch(i.n, t));
      const lvl = dishMatchLevel(r, t);
      if (ingHit || lvl === 2) score += 1;        // ingredient or name hit: full term
      else if (lvl === 1) score += 0.6;           // tag/category hit: partial term
      if (ingHit) used.push(t);
      if (lvl) dish.push({ term: t, name: lvl === 2 });
      if (!ingHit && !lvl) missing.push(t);
    });
    if (terms.length && score <= 0) return;
    scored.push({ r, used, dish, missing, score });
  });
  scored.sort((a, b) => b.score - a.score
    || b.used.length - a.used.length
    || (S.prefs ? staticScore(b.r, S.prefs) - staticScore(a.r, S.prefs) : 0)
    || a.r.time - b.r.time || a.r.name.localeCompare(b.r.name));
  QK.total = scored.length;
  QK.results = scored.slice(0, 60);
  QK.searched = true;
}
function quickPrefsNoteHTML() {
  if (!S.prefs) return '';
  const bits = [];
  if (S.prefs.diet && S.prefs.diet !== 'everything') bits.push('diet: ' + dietLabel(S.prefs.diet));
  if (S.prefs.excludes && S.prefs.excludes.length) bits.push('never include: ' + S.prefs.excludes.join(', '));
  if (S.prefs.equip && S.prefs.equip.length) bits.push('your kitchen kit');
  if (!bits.length && !QK.usePrefs) return '';
  return `<div class="card"><p class="muted" style="margin:2px 0">${QK.usePrefs
    ? '🔎 Your saved filters are ON for this search' + (bits.length ? ' (' + esc(bits.join(' · ')) + ')' : '') + ' — results you would never plan are hidden.'
    : '🔎 Your saved filters are OFF for this search — everything in the pool can show up.'}</p>
    <button class="chip" id="qTogPrefs">${QK.usePrefs ? 'Ignore my usual filters' : 'Use my usual filters'}</button></div>`;
}
function viewQuick() {
  const terms = quickTerms();
  $app.innerHTML = `${backBtnHTML('Back')}
    <div class="logo">RetroWhipp</div><h1>Just find recipes</h1>
    <p class="step">What's in the fridge — or what are you hungry for? Dish words work too ("soup", "pasta"). No store, no budget, no plan — just ideas.</p>
    <div class="minirow"><input type="text" id="qText" placeholder="e.g. soup, chicken, spinach, rice" value="${esc(QK.text)}"><button class="chip" id="qAdd" type="button">+ Add</button></div>
    ${QK.ings.length ? `<div>${QK.ings.map((t, i) => `<button class="chip on" data-qing="${i}">✕ ${esc(t)}</button>`).join('')}</div>` : ''}
    <label class="flabel">Meal</label>
    <div><button class="chip ${QK.meal === 'any' ? 'on' : ''}" data-qmeal="any">Any</button>${MEAL_DEFS.map(([id, label]) => `<button class="chip ${QK.meal === id ? 'on' : ''}" data-qmeal="${id}">${label}</button>`).join('')}</div>
    <label class="flabel">Max time</label>
    <div>${[[0,'Any time'],[15,'≤ 15 min'],[30,'≤ 30 min'],[45,'≤ 45 min'],[60,'≤ 60 min']].map(([v, l]) => `<button class="chip ${QK.maxTime === v ? 'on' : ''}" data-qtime="${v}">${l}</button>`).join('')}</div>
    ${quickPrefsNoteHTML()}
    ${edamamReady() ? `<div class="card"><p class="muted" style="margin:2px 0">🌐 Edamam live search is ${QK.useEdamam ? 'ON — one call per search, its results append below your local ones' : 'OFF'}.</p>
    <button class="chip" id="qTogEdamam" type="button">${QK.useEdamam ? 'Turn Edamam off' : 'Also search Edamam'}</button>
    <span class="muted">· <a href="https://www.edamam.com" target="_blank" rel="noopener">Powered by Edamam</a></span></div>` : ''}
    <button class="btn" id="qGo">Find recipes</button>
    ${!libLoaded && !libFailed ? '<p class="muted">The big library is still loading — results below start with built-ins + yours and fill in.</p>' : ''}
    ${libFailed ? '<p class="muted">The big library could not load (offline?) — searching built-ins + your recipes.</p>' : ''}
    <div id="qResults">${quickResultsHTML(terms)}</div>
    <div id="qEdamam">${quickEdamamHTML()}</div>`;
  wireBack();
  const tog = document.getElementById('qTogPrefs');
  if (tog) tog.onclick = () => { QK.usePrefs = !QK.usePrefs; if (QK.searched) quickSearch(); viewQuick(); };
  const addFromText = () => {
    const v = document.getElementById('qText').value;
    v.split(',').map(s => s.trim()).filter(Boolean).forEach(t => { if (!QK.ings.includes(t)) QK.ings.push(t); });
    QK.text = ''; if (QK.searched) quickSearch(); viewQuick();
  };
  document.getElementById('qAdd').onclick = addFromText;
  document.getElementById('qText').addEventListener('keydown', e => { if (e.key === 'Enter') addFromText(); });
  $app.querySelectorAll('[data-qing]').forEach(b => b.onclick = () => { QK.ings.splice(+b.dataset.qing, 1); if (QK.searched) quickSearch(); viewQuick(); });
  $app.querySelectorAll('[data-qmeal]').forEach(b => b.onclick = () => { QK.text = document.getElementById('qText').value; QK.meal = b.dataset.qmeal; if (QK.searched) quickSearch(); viewQuick(); });
  $app.querySelectorAll('[data-qtime]').forEach(b => b.onclick = () => { QK.text = document.getElementById('qText').value; QK.maxTime = +b.dataset.qtime; if (QK.searched) quickSearch(); viewQuick(); });
  document.getElementById('qGo').onclick = () => { QK.text = document.getElementById('qText').value; quickSearch(); viewQuick(); window.scrollTo(0, document.body.scrollHeight); };
  const togE = document.getElementById('qTogEdamam');
  if (togE) togE.onclick = () => { QK.useEdamam = !QK.useEdamam; QK.edamamSig = ''; viewQuick(); };
  wireQuickEdamam();
  if (edamamReady() && QK.useEdamam && QK.searched && terms.length) {
    const sig = terms.join(' ') + '|' + QK.meal;
    if (QK.edamamSig !== sig) {
      QK.edamamSig = sig; QK.edamam = null; QK.edamamNote = '';
      const box = document.getElementById('qEdamam'); if (box) box.innerHTML = quickEdamamHTML();
      const mealParam = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' }[QK.meal] || null;
      edamamFetch(terms.join(' '), null, mealParam)
        .then(rs => {
          QK.edamam = edamamResults(rs).slice(0, 10);
          const b2 = document.getElementById('qEdamam');
          if (b2 && view.name === 'quick') { b2.innerHTML = quickEdamamHTML(); wireQuickEdamam(); }
        })
        .catch(() => {
          QK.edamamNote = 'Edamam didn\'t answer just now (bad key, rate limit, or offline) — your local results above are complete on their own.';
          const b2 = document.getElementById('qEdamam');
          if (b2 && view.name === 'quick') b2.innerHTML = quickEdamamHTML();
        });
    }
  }
  $app.querySelectorAll('[data-qres]').forEach(el => el.onclick = () => go({ name: 'quickrecipe', recipeId: el.dataset.qres, servings: S.prefs ? S.prefs.people : 4 }));
  $app.querySelectorAll('[data-qfav]').forEach(b => b.onclick = e => {
    e.stopPropagation(); const id = b.dataset.qfav;
    S.favorites = S.favorites.includes(id) ? S.favorites.filter(x => x !== id) : S.favorites.concat(id); save(); viewQuick();
  });
}
function quickResultsHTML(terms) {
  if (!QK.searched) return '<div class="empty">Type the ingredients you have, then hit Find recipes.<br>Leave it blank and you just get the pool, fastest first.</div>';
  if (!QK.results.length) return '<div class="empty">Nothing in the pool matches those words with these settings. Remove a word, widen the meal or time, or ignore your usual filters.</div>';
  const head = `<p class="muted">Showing ${QK.results.length} of ${QK.total} matches${terms.length ? ' — ranked by ingredient use and dish matches' : ''}.</p>`;
  return head + QK.results.map(({ r, used, dish, missing }) => `<div class="meal" data-qres="${r.id}"><img class="thumb" src="${esc(r.img)}" alt="${esc(r.name)}" loading="lazy">
    <div><b>${esc(r.name)}</b><span>${mealLabel(mealOf(r))} · ${r.time} min · ${r.kcal} kcal</span>
    ${terms.length ? `${used.length ? `<br><span style="color:var(--acc)">uses ${used.length} of your ${terms.length} ingredients</span>` : ''}${dish && dish.length ? `<br><span style="color:var(--acc)">matches ${dish.map(d => `'${esc(d.term)}'${d.name ? ' in the name' : ''}`).join(', ')}</span>` : ''}${missing.length && (used.length || (dish && dish.length)) ? `<br><span>you'd still need: ${esc(missing.slice(0, 3).join(', '))}${missing.length > 3 ? '…' : ''}</span>` : ''}` : ''}</div>
    <div class="pp"><b>${money(r.cps)}</b><span>per person</span><br><button class="chip" data-qfav="${r.id}">${S.favorites.includes(r.id) ? '♥' : '♡'}</button></div></div>`).join('');
}
/* Edamam live results under the local quick results. Local results render
   instantly and never wait on this; one Edamam call per distinct search
   (signature-guarded), failures land as a small note, never a block. */
function quickEdamamHTML() {
  if (!edamamReady() || !QK.searched || !QK.useEdamam) return '';
  const head = '<h3 class="sec">🌐 Live from Edamam</h3>';
  if (QK.edamamNote) return head + `<p class="muted">${esc(QK.edamamNote)}</p>`;
  if (!QK.edamam) return head + '<p class="muted">Asking Edamam…</p>';
  if (!QK.edamam.length) return head + '<p class="muted">Edamam had nothing for that — the local results above stand on their own.</p>';
  return head + QK.edamam.map((res, i) => `<div class="meal" data-qed="${i}"><img class="thumb" src="${esc(res.img)}" alt="" loading="lazy">
    <div><b>${esc(res.name)}</b><span>${esc(res.detail.sub)}${res.detail.time ? ' · ' + res.detail.time + ' min' : ''}${res.detail.nutrition ? ' · ' + res.detail.nutrition.kcal + ' kcal (real nutrition)' : ''}</span>
    <br><span style="color:var(--acc)">live result — tap to view &amp; save</span></div>
    <div class="pp"><span class="tag green">Edamam</span></div></div>`).join('')
    + '<p class="muted"><a href="https://www.edamam.com" target="_blank" rel="noopener">Powered by Edamam</a></p>';
}
function wireQuickEdamam() {
  $app.querySelectorAll('[data-qed]').forEach(el => el.onclick = () => {
    ONLINE.results = QK.edamam; ONLINE.searched = true; ONLINE.detail = null; ONLINE.previewKey = '';
    go({ name: 'onlinepreview', ix: +el.dataset.qed });
  });
}
function viewQuickRecipe() {
  const r = recipeById(view.recipeId);
  if (!r) { toast('That recipe could not be found'); goBack(); return; }
  const servings = view.servings || 4;
  const storeId = S.prefs ? S.prefs.store : 'walmart';
  const fav = S.favorites.includes(r.id);
  const plan = currentPlan();
  $app.innerHTML = `${backBtnHTML('Back to results')}
    <h1>${esc(r.name)}</h1><p class="step">${mealLabel(mealOf(r))} · ${r.time} min · Serves <span>${servings}</span>
    <button class="chip" id="qrMinus">−</button> <button class="chip" id="qrPlus">+</button></p>
    <img class="heroimg" src="${esc(r.img)}" alt="${esc(r.name)}">
    <div class="kv"><div><b>${r.kcal}</b><span>kcal</span></div><div><b>${r.pro}g</b><span>protein</span></div><div><b>${r.carbs}g</b><span>carbs</span></div><div><b>${r.fat}g</b><span>fat</span></div><div><b>${money(r.cps)}</b><span>per person</span></div></div>
    ${r.est ? `<p class="muted">${r.lib ? 'Library recipe' : 'Online recipe'} — ${r.nutReal ? `nutrition is real source data (Edamam); cost estimated from its ingredients` : `nutrition &amp; cost estimated from its ingredients`} (${PRICEBOOK.tier}).${r.sourceUrl ? ` Source: <a href="${esc(r.sourceUrl)}" target="_blank" rel="noopener">${esc(r.sourceName || 'original recipe')} ↗</a>` : ''}</p>` : ''}
    <div class="card"><div class="secttl">Ingredients — what you need</div><ul class="ing">
    ${r.ingredients.map(i => `<li>${esc(i.n)} — ${fmtQty(i.q * servings)} ${esc(i.u)} <span class="muted">(${esc(priceFor(i, storeId).packLabel)}, ${money(priceFor(i, storeId).packPrice)} · ${PRICEBOOK.tier})</span></li>`).join('')}</ul>
    <p class="muted">Pack prices shown at ${storeById(storeId).name}${S.prefs ? '' : ' (the default — set your store in setup to change it)'} · ${PRICEBOOK.source}, ${PRICEBOOK.date}.</p></div>
    <div class="card"><div class="secttl">Steps</div><ol class="steps">${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>
    <button class="btn" id="qrPlan">${plan ? 'Add to my plan' : '♡ Save it for a plan'}</button>
    <button class="btn ghost" id="qrFav">${fav ? '♥ Favorited' : '♡ Save favorite'}</button>`;
  wireBack();
  document.getElementById('qrMinus').onclick = () => { view.servings = Math.max(1, servings - 1); viewQuickRecipe(); };
  document.getElementById('qrPlus').onclick = () => { view.servings = Math.min(12, servings + 1); viewQuickRecipe(); };
  document.getElementById('qrFav').onclick = () => { S.favorites = fav ? S.favorites.filter(x => x !== r.id) : S.favorites.concat(r.id); save(); viewQuickRecipe(); };
  document.getElementById('qrPlan').onclick = () => {
    if (plan) { go({ name: 'favpick', recipeId: r.id }); return; }
    /* No plan yet: the robust route is favorite-it — it waits in the Library
       and can be slotted the moment a week exists. */
    if (!S.favorites.includes(r.id)) { S.favorites.push(r.id); save(); }
    toast('Saved to favorites — plan a week and it can slot in from the Library');
    viewQuickRecipe();
  };
}

/* ---------- re-pricing without regenerating ---------- */
/* Rebuild a plan's grocery items at another store's prices. The meals do not
   change; ticked-off state survives (matched by ingredient + unit). */
function repricePlan(plan, storeId) {
  const checked = new Map();
  (plan.items || []).forEach(it => checked.set(it.name + '|' + it.unit, it.checked));
  plan.store = storeId;
  plan.items = aggregateItems(plan);
  plan.items.forEach(it => { if (checked.get(it.name + '|' + it.unit)) it.checked = true; });
  plan.basketTotal = +plan.items.reduce((t, i) => t + i.price, 0).toFixed(2);
  plan.carryover = storeById(storeId).bulk ? +Math.max(0, plan.basketTotal - plan.consumedTotal).toFixed(2) : 0;
}

/* ---------- add a store (v8) ---------- */
/* Deliberately few fields: a name, a price level picked by comparison to
   stores people know (or an exact %), and one warehouse toggle. On save the
   store is selected in whichever picker launched the flow (onboarding or
   My setup) and Back returns there. */
let AS = null;
function viewAddStore() {
  if (!AS) AS = { from: 'su', name: '', level: 'walmart', exact: 0, bulk: false };
  const lvl = PRICE_LEVELS.find(([id]) => id === AS.level);
  const mult = AS.level === 'exact' ? +(1 + AS.exact / 100).toFixed(2) : (lvl ? lvl[2] : 1);
  $app.innerHTML = `${backBtnHTML('Back')}
    <div class="logo">RetroWhipp</div><h1>Add a store</h1>
    <p class="step">For a store RetroWhipp doesn't know — your dad's Smith's, a friend's H-E-B, your local WinCo. A store here is just a name, a price level, and whether it's a warehouse club. Everything else (aisles, packs, lists) already works for any store.</p>
    <label class="flabel">Store name</label>
    <input type="text" id="asName" placeholder="e.g. Smith's, H-E-B, WinCo" value="${esc(AS.name)}">
    <label class="flabel">Price level — compared to Walmart</label>
    <div>${PRICE_LEVELS.map(([id, label]) => `<button class="chip ${AS.level === id ? 'on' : ''}" data-aslevel="${id}" type="button">${label}</button>`).join('')}<button class="chip ${AS.level === 'exact' ? 'on' : ''}" data-aslevel="exact" type="button">Exact % — I know my store</button></div>
    ${AS.level === 'exact' ? `<div class="card"><div class="muted">Price vs Walmart · <b id="asExactVal">${AS.exact > 0 ? '+' : ''}${AS.exact}%</b></div>
    <input type="range" id="asExact" min="-20" max="40" step="1" value="${AS.exact}">
    <div class="muted">−20% (much cheaper) to +40% (much pricier)</div></div>` : ''}
    <p class="muted" id="asRel">Your prices at this store: <b>${relPriceLabel(mult)}</b></p>
    <label class="flabel">Warehouse / bulk store?</label>
    <div><button class="chip ${AS.bulk ? 'on' : ''}" id="asBulk" type="button">${AS.bulk ? '✓ ' : ''}Bulk store — like Costco: big packs, pantry carryover</button></div>
    <p class="muted">Prices stay estimates from the built-in price book, scaled by the level you pick — RetroWhipp has no live prices for any store.</p>
    <button class="btn" id="asSave">Save store</button>
    <p class="muted" id="asMsg"></p>`;
  wireBack();
  const snap = () => { const el = document.getElementById('asName'); if (el) AS.name = el.value; };
  $app.querySelectorAll('[data-aslevel]').forEach(b => b.onclick = () => { snap(); AS.level = b.dataset.aslevel; viewAddStore(); });
  const ex = document.getElementById('asExact');
  if (ex) ex.oninput = e => { AS.exact = +e.target.value; document.getElementById('asExactVal').textContent = (AS.exact > 0 ? '+' : '') + AS.exact + '%'; document.getElementById('asRel').innerHTML = 'Your prices at this store: <b>' + relPriceLabel(+(1 + AS.exact / 100).toFixed(2)) + '</b>'; };
  document.getElementById('asBulk').onclick = () => { snap(); AS.bulk = !AS.bulk; viewAddStore(); };
  document.getElementById('asSave').onclick = () => {
    snap();
    const name = AS.name.trim();
    const msg = document.getElementById('asMsg');
    if (!name) { msg.textContent = 'Give the store a name.'; return; }
    if (allStores().some(s => s.name.toLowerCase() === name.toLowerCase())) { msg.textContent = '"' + name + '" is already in the store list.'; return; }
    const st = { id: 'cs' + Date.now().toString(36), name, mult, bulk: !!AS.bulk, icon: '🏪', custom: true };
    S.customStores.push(st);
    if (!S.insightsCfg.stores.includes(st.id)) S.insightsCfg.stores.push(st.id);   // insights include it from day one
    if (AS.from === 'ob' && OB) OB.store = st.id;
    if (AS.from === 'su' && SU) SU.store = st.id;
    save(); toast('Added ' + name + ' — ' + relPriceLabel(mult));
    AS = null; goBack();
  };
}

/* ---------- my setup: everything editable, nothing locked in ---------- */
let SU = null;
function viewSetup() {
  if (!S.prefs) { view = { name: 'start' }; render(); return; }
  if (!SU) { SU = JSON.parse(JSON.stringify(S.prefs)); if (!Array.isArray(SU.meals) || !SU.meals.length) SU.meals = ['dinner']; }
  const tog = (arr, v) => arr.includes(v) ? arr.filter(x => x !== v) : arr.concat(v);
  $app.innerHTML = `${backBtnHTML('Back')}
    <div class="logo">RetroWhipp</div><h1>My setup</h1>
    <p class="step">Change anything, any time. Saving never erases your favorites, your recipes, your ingredients, past weeks or insights — new settings apply to the next plan, and a store change re-prices this week's list in place (same meals).</p>
    <div class="card"><div class="secttl">Store</div>
    ${storeListHTML(SU.store, 'su')}</div>
    <div class="card"><div class="muted">Weekly budget</div>
    <div class="big" id="suBudgetVal">$${SU.budget}</div>
    <input type="range" id="suBudget" min="25" max="250" step="5" value="${SU.budget}">
    <div class="muted">$25 — $250</div></div>
    <div class="card"><div class="muted" style="margin-bottom:6px">Cooking for</div>
    ${[1,2,3,4,5,6].map(n => `<button class="chip ${SU.people === n ? 'on' : ''}" data-supeople="${n}">${n} ${n === 1 ? 'person' : 'people'}</button>`).join('')}</div>
    <div class="card"><div class="muted" style="margin-bottom:6px">Cooking days</div>
    ${DAYS.map(d => `<button class="chip ${SU.days.includes(d) ? 'on' : ''}" data-suday="${d}">${d}</button>`).join('')}</div>
    <div class="card"><div class="muted" style="margin-bottom:6px">Meals to plan</div>
    ${MEAL_DEFS.map(([id, label]) => `<button class="chip ${SU.meals.includes(id) ? 'on' : ''}" data-sumeal="${id}">${label}</button>`).join('')}</div>
    ${chipGroupsHTML(SU, 'su')}
    <button class="btn" id="suSave">Save setup</button>
    <div class="card danger"><div class="secttl">⚠ Reset app data</div>
    <p class="muted">This is the ONLY destructive button in RetroWhipp. It deletes exactly this, and nothing else lives anywhere else:<br>
    · your setup (store, budget, tastes, diet, never-include list)<br>
    · ${S.plans.length} saved week plan(s) and their grocery lists<br>
    · ${S.favorites.length} favorite(s)<br>
    · ${S.customRecipes.length} recipe(s) you created or saved online<br>
    · ${S.customIngredients.length} ingredient(s) you added<br>
    · ${S.customOptions.priorities.length + S.customOptions.equipment.length + S.customOptions.diets.length} of your own priorities / kitchen items / diets<br>
    · ${S.customStores.length} store(s) you added<br>
    · pantry stock (${Object.keys(S.pantry).length} item(s)) and your insights settings<br>
    · your Insights totals — they're built from your plans, so they return to $0 with them</p>
    <button class="btn dangerbtn" id="suReset">Reset app data</button></div>
    <p class="muted" style="text-align:center">RetroWhipp ${APP_VERSION}</p>
    <div class="modalwrap" id="resetModal" style="display:none"><div class="modal card">
    <div class="secttl">⚠ Really reset RetroWhipp?</div>
    <p class="muted" id="resetList"></p>
    <button class="btn dangerbtn" id="suResetGo">Reset everything</button>
    <button class="btn ghost" id="suResetCancel">Keep my data</button>
    </div></div>`;
  const bb = document.getElementById('backBtn'); if (bb) bb.onclick = () => { SU = null; goBack(); };
  wireStoreList(SU, 'su', viewSetup, 'su');
  document.getElementById('suBudget').oninput = e => { SU.budget = +e.target.value; document.getElementById('suBudgetVal').textContent = '$' + SU.budget; };
  $app.querySelectorAll('[data-supeople]').forEach(b => b.onclick = () => { SU.people = +b.dataset.supeople; viewSetup(); });
  $app.querySelectorAll('[data-suday]').forEach(b => b.onclick = () => { const d = b.dataset.suday; SU.days = SU.days.includes(d) ? SU.days.filter(x => x !== d) : DAYS.filter(x => SU.days.includes(x) || x === d); viewSetup(); });
  $app.querySelectorAll('[data-sumeal]').forEach(b => b.onclick = () => { const m = b.dataset.sumeal; SU.meals = SU.meals.includes(m) ? SU.meals.filter(x => x !== m) : MEAL_ORDER.filter(x => SU.meals.includes(x) || x === m); viewSetup(); });
  wireChipGroups(SU, 'su', viewSetup);
  document.getElementById('suSave').onclick = () => {
    if (!SU.days.length) { toast('Pick at least one cooking day'); return; }
    if (!SU.meals.length) { toast('Pick at least one meal to plan'); return; }
    S.prefs = { store: SU.store, budget: SU.budget, people: SU.people, days: SU.days.slice(), meals: SU.meals.slice(),
                chips: SU.chips.slice(), equip: SU.equip.slice(), diet: SU.diet, excludes: SU.excludes.slice() };
    const plan = currentPlan();
    let msg = 'Setup saved — applies to the next plan you generate';
    if (plan) {
      plan.budget = S.prefs.budget;
      plan.overBudget = plan.consumedTotal > plan.budget;
      if (plan.store !== S.prefs.store) {
        repricePlan(plan, S.prefs.store);
        msg = 'Setup saved — same meals this week, re-priced at ' + storeById(S.prefs.store).name;
      }
    }
    SU = null; save(); toast(msg); goHome({ name: 'plan' });
  };
  /* Reset uses an in-app modal, NOT the native confirm(): some in-app
     browsers / webview wrappers silently suppress JS dialogs (confirm()
     returns falsy without ever showing), which made Reset a silent no-op
     there \u2014 tap it, nothing happens, totals keep their old value. The
     modal is plain DOM, so it works everywhere the app itself works. */
  document.getElementById('suReset').onclick = () => {
    document.getElementById('resetList').innerHTML =
      'This deletes: your setup \u00b7 ' + S.plans.length + ' saved week plan(s) and their grocery lists \u00b7 ' +
      S.favorites.length + ' favorite(s) \u00b7 ' + S.customRecipes.length + ' of your recipes \u00b7 ' +
      S.customIngredients.length + ' of your ingredients \u00b7 ' +
      (S.customOptions.priorities.length + S.customOptions.equipment.length + S.customOptions.diets.length) +
      ' of your own priorities/kitchen items/diets \u00b7 ' + S.customStores.length + ' of your stores \u00b7 pantry stock \u00b7 your insights settings \u00b7 your Edamam key (if saved).' +
      '<br><br>Your Insights totals go back to $0 \u2014 they are built from your plans, and your plans are deleted.<br><br>There is no undo.';
    document.getElementById('resetModal').style.display = 'flex';
  };
  document.getElementById('suResetCancel').onclick = () => { document.getElementById('resetModal').style.display = 'none'; };
  document.getElementById('suResetGo').onclick = () => {
    /* Sweep EVERY localStorage key this app has ever written (exactly one
       exists today \u2014 retrowhipp.v1 \u2014 and the prefix sweep keeps it
       that way), then start from a literally fresh state and persist it. */
    Object.keys(localStorage).filter(k => k.indexOf('retrowhipp') === 0).forEach(k => localStorage.removeItem(k));
    S = freshState(); OB = null; stashPrefs = null; SU = null; AS = null;
    QK = { text: '', ings: [], meal: 'any', maxTime: 0, usePrefs: true, results: null, total: 0, searched: false,
           useEdamam: true, edamam: null, edamamNote: '', edamamSig: '' };
    histStack = [];
    save(); toast('App data reset \u2014 everything is at zero'); goHome({ name: 'start' });
  };
}

/* ---------- store comparison: same list, every store ---------- */
function compareStores(plan) {
  return allStores().map(st => {
    const items = aggregateItems({ store: st.id, days: plan.days });
    const basket = +items.reduce((t, i) => t + i.price, 0).toFixed(2);
    /* "What the meals use" per store: each ingredient priced at that store's
       per-unit pack price for exactly the quantity the recipes need. */
    const consumed = +items.reduce((t, i) => t + (i.fromPantry ? 0 : i.qty * (i.packPrice / i.packQty)), 0).toFixed(2);
    return { st, basket, consumed, current: st.id === plan.store };
  }).sort((a, b) => a.basket - b.basket);
}
function viewCompare() {
  const plan = S.plans.find(p => p.id === view.planId) || currentPlan();
  if (!plan) { $app.innerHTML = `${backBtnHTML('Back')}<h1>Compare stores</h1><div class="empty">No plan yet — comparisons price a week's grocery list, so plan a week first.</div>`; wireBack(); return; }
  const rows = compareStores(plan);
  const cur = rows.find(r => r.current);
  $app.innerHTML = `${backBtnHTML('Back')}
    <div class="logo">RetroWhipp</div><h1>Compare stores</h1>
    <p class="step">The SAME list — week of ${fmtRange(plan)}, ${plan.items.length} items — priced at every store on your list (${rows.length}). Nothing changes unless you tap Switch.</p>
    <div class="card"><p class="muted" style="margin:2px 0">All figures ${PRICEBOOK.tier} · ${PRICEBOOK.source} · ${PRICEBOOK.date} — the same pricing model as your list. "Basket" is the packs you buy; "meals use" is the value of exactly what the recipes eat.</p></div>
    ${rows.map((r, ix) => `<div class="card ${r.current ? 'curstore' : ''}"><div style="display:flex;justify-content:space-between;align-items:center">
      <b>${r.st.icon} ${r.st.name}</b><span>${r.current ? '<span class="tag green">YOUR STORE NOW</span>' : (ix === 0 ? '<span class="tag green">CHEAPEST BASKET</span>' : '')}</span></div>
      <div class="check"><span>Basket total (packs you buy)</span><b>${money(r.basket)}</b></div>
      <div class="check"><span>What the meals actually use</span><b>${money(r.consumed)}</b></div>
      ${r.st.bulk ? '<div class="check"><span>Bulk packs — leftovers stock your pantry</span><b>' + money(Math.max(0, r.basket - r.consumed)) + ' carryover</b></div>' : ''}
      ${r.current ? '<p class="muted" style="margin:4px 0 0">This is the store your list is priced at now.</p>'
        : `<div class="check"><span>vs your store now</span><b>${r.basket <= cur.basket ? '−' + money(cur.basket - r.basket) + ' less' : '+' + money(r.basket - cur.basket) + ' more'}</b></div>
           <button class="btn small" data-switch="${r.st.id}">Switch to ${r.st.name}</button>`}
      </div>`).join('')}`;
  wireBack();
  $app.querySelectorAll('[data-switch]').forEach(b => b.onclick = () => {
    const id = b.dataset.switch;
    if (S.prefs) S.prefs.store = id;
    repricePlan(plan, id); save();
    toast('Switched to ' + storeById(id).name + ' — same meals, list re-priced');
    goHome({ name: 'grocery', planId: plan.id });
  });
}

/* ---------- week plan ---------- */
function planHeaderHTML(plan) {
  const pct = Math.min(100, Math.round(plan.consumedTotal / plan.budget * 100));
  const avgK = plan.days.length ? Math.round(plan.days.reduce((t, d) => t + (recipeById(d.recipeId) || { kcal: 0 }).kcal, 0) / plan.days.length) : 0;
  const nDays = new Set(plan.days.map(d => d.day)).size;
  const planTypes = new Set(plan.days.map(d => d.meal || 'dinner'));
  const multiMeal = planTypes.size > 1;
  const PLURAL = { breakfast: 'breakfasts', lunch: 'lunches', dinner: 'dinners', dessert: 'desserts', drink: 'drinks' };
  const whatTxt = multiMeal ? `${plan.days.length} meals over ${nDays} days` : `${plan.days.length} ${PLURAL[[...planTypes][0]] || 'dinners'}`;
  let h = `<div class="card"><div style="display:flex;justify-content:space-between"><b>${money(plan.consumedTotal)} of ${money(plan.budget)}</b><span class="muted">${storeById(plan.store).name}</span></div>
    <div class="progress"><i class="${plan.overBudget ? 'over' : ''}" style="width:${pct}%"></i></div>
    <div class="muted">${pct}% of budget · ${whatTxt} · avg ${avgK} kcal${multiMeal ? '/meal' : ''}${plan.overBudget ? ' · <span style="color:#e0654f">over budget — nothing in the library fit the cap with these filters</span>' : ''}</div></div>`;
  if (storeById(plan.store).bulk) {
    h += `<div class="card"><div class="secttl">${esc(storeById(plan.store).name)} math — both numbers, honestly</div>
      <div class="check"><span>Basket total at the register (bulk packs)</span><b>${money(plan.basketTotal)}</b></div>
      <div class="check"><span>What this week actually eats</span><b style="color:var(--acc)">${money(plan.consumedTotal)}</b></div>
      <div class="check"><span>Pantry carryover to later weeks</span><b>${money(plan.carryover)}</b></div>
      <p class="muted">Carryover items are priced $0 on future lists at this store while your pantry stock lasts.</p></div>`;
  }
  return h;
}
function mealRowHTML(plan, d, i, grouped) {
  const r = recipeById(d.recipeId); if (!r) return '';
  const title = grouped ? `${mealLabel(d.meal || 'dinner')} — ${esc(r.name)}` : `${d.day} — ${esc(r.name)}`;
  return `<div class="meal" data-meal="${i}"><img class="thumb" src="${esc(r.img)}" alt="${esc(r.name)}">
    <div><b>${title}</b><span>${r.time} min · ${r.kcal} kcal · serves ${d.servings}</span></div>
    <div class="pp"><b>${money(r.cps)}</b><span>per person</span></div></div>`;
}
/* Dinner-only plans render exactly as before (flat rows). Multi-meal plans
   group each day under a day heading with one sub-row per meal slot. */
function planDaysHTML(plan) {
  const multi = new Set(plan.days.map(d => d.meal || 'dinner')).size > 1;
  if (!multi) return plan.days.map((d, i) => mealRowHTML(plan, d, i, false)).join('');
  let h = '', lastDay = null;
  plan.days.forEach((d, i) => {
    if (d.day !== lastDay) { h += `<div class="dayhd">${d.day}</div>`; lastDay = d.day; }
    h += mealRowHTML(plan, d, i, true);
  });
  return h;
}
function viewPlan() {
  const plan = currentPlan();
  if (!plan) { $app.innerHTML = `<h1>No plan yet</h1><div class="empty">Create your first week from your saved preferences.</div><button class="btn" id="mk">Create my plan</button>`; document.getElementById('mk').onclick = () => viewGenerating(mondayOf(new Date()).toISOString().slice(0, 10)); return; }
  const nextMonday = mondayOf(new Date(plan.weekStart + 'T00:00:00')); nextMonday.setDate(nextMonday.getDate() + 7);
  $app.innerHTML = `<div class="logo">RetroWhipp</div><h1>Week of ${fmtRange(plan)}</h1>
    ${planHeaderHTML(plan)}
    ${planDaysHTML(plan)}
    <button class="btn" id="toList">🛒 Grocery list — ${plan.items.length} items · ${money(plan.basketTotal)}</button>
    <div class="bar"><button class="btn ghost" id="regen">↻ Regenerate week</button><button class="btn ghost" id="ahead">Plan next week</button></div>
    <p class="muted" style="text-align:center">Tap a meal for its recipe — or swap just that slot</p>
    <div class="bar"><button class="btn ghost" id="toQuick">🔍 Just find recipes</button><button class="btn ghost" id="toSetup">⚙ My setup</button></div>
    <button class="btn ghost" id="toCompare">⇄ Compare stores for this list</button>`;
  $app.querySelectorAll('[data-meal]').forEach(el => el.onclick = () => go({ name: 'recipe', planId: plan.id, dayIdx: +el.dataset.meal }));
  document.getElementById('toList').onclick = () => go({ name: 'grocery', planId: plan.id });
  document.getElementById('regen').onclick = () => viewGenerating(plan.weekStart);
  document.getElementById('ahead').onclick = () => viewGenerating(nextMonday.toISOString().slice(0, 10));
  document.getElementById('toQuick').onclick = () => go({ name: 'quick' });
  document.getElementById('toSetup').onclick = () => { SU = null; go({ name: 'setup' }); };
  document.getElementById('toCompare').onclick = () => go({ name: 'compare', planId: plan.id });
}

/* ---------- recipe detail ---------- */
function viewRecipe() {
  const plan = S.plans.find(p => p.id === view.planId) || currentPlan();
  const day = plan && plan.days[view.dayIdx]; const r = day && recipeById(day.recipeId);
  if (!r) { toast('That recipe is no longer in your library'); goBack(); return; }
  const fav = S.favorites.includes(r.id);
  const mult = day.servings / plan.people; // servings scaler relative to plan size
  $app.innerHTML = `${backBtnHTML('Back')}
    <h1>${esc(r.name)}</h1><p class="step">${day.day} · ${mealLabel(day.meal || 'dinner')} · ${r.time} min · Serves <span id="srvN">${day.servings}</span>
    <button class="chip" id="srvMinus">−</button> <button class="chip" id="srvPlus">+</button></p>
    <img class="heroimg" src="${esc(r.img)}" alt="${esc(r.name)}">
    <div class="kv"><div><b>${r.kcal}</b><span>kcal</span></div><div><b>${r.pro}g</b><span>protein</span></div><div><b>${r.carbs}g</b><span>carbs</span></div><div><b>${r.fat}g</b><span>fat</span></div><div><b>${money(r.cps)}</b><span>per person</span></div></div>
    ${r.est ? `<p class="muted">${r.lib ? 'Library recipe' : 'Online recipe'} — ${r.nutReal ? `nutrition is real source data (Edamam); cost estimated from its ingredients` : `nutrition &amp; cost estimated from its ingredients`} (${PRICEBOOK.tier}).${r.sourceUrl ? ` Source: <a href="${esc(r.sourceUrl)}" target="_blank" rel="noopener">${esc(r.sourceName || 'original recipe')} ↗</a>` : (r.sourceName ? ` Source: ${esc(r.sourceName)}.` : '')}</p>` : ''}
    <div class="card"><div class="secttl">Ingredients — what you need</div><ul class="ing">
    ${r.ingredients.map(i => `<li>${esc(i.n)} — ${fmtQty(i.q * day.servings)} ${esc(i.u)} <span class="muted">(${esc(priceFor(i, plan.store).packLabel)}, ${money(priceFor(i, plan.store).packPrice)} · ${PRICEBOOK.tier})</span></li>`).join('')}</ul>
    <p class="muted">Prices: ${PRICEBOOK.source}, ${PRICEBOOK.date} — ${PRICEBOOK.tier}. Pack price = the pack you actually buy.</p></div>
    <div class="card"><div class="secttl">Steps</div><ol class="steps">${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>
    <button class="btn" id="swapBtn">Swap this meal</button>
    <button class="btn ghost" id="favBtn">${fav ? '♥ Favorited' : '♡ Save favorite'}</button>`;
  wireBack();
  const rescale = delta => { day.servings = Math.max(1, Math.min(12, day.servings + delta)); plan.consumedTotal = +plan.days.reduce((t, d) => t + recipeById(d.recipeId).cps * d.servings, 0).toFixed(2); plan.items = aggregateItems(plan); plan.basketTotal = +plan.items.reduce((t, i) => t + i.price, 0).toFixed(2); save(); viewRecipe(); };
  document.getElementById('srvMinus').onclick = () => rescale(-1);
  document.getElementById('srvPlus').onclick = () => rescale(1);
  document.getElementById('swapBtn').onclick = () => go({ name: 'swap', planId: plan.id, dayIdx: view.dayIdx });
  document.getElementById('favBtn').onclick = () => { S.favorites = fav ? S.favorites.filter(x => x !== r.id) : S.favorites.concat(r.id); save(); viewRecipe(); };
}
function fmtQty(q) { return (Math.round(q * 100) / 100).toString(); }

/* ---------- swap ---------- */
function viewSwap() {
  const plan = S.plans.find(p => p.id === view.planId); const dayIdx = view.dayIdx;
  const cur = plan && plan.days[dayIdx] && recipeById(plan.days[dayIdx].recipeId);
  if (!cur) { toast('That day is no longer in the plan'); goBack(); return; }
  const cands = swapCandidates(S.prefs, plan, dayIdx);
  $app.innerHTML = `${backBtnHTML('Back')}
    <h1>Swap ${plan.days[dayIdx].day}'s ${mealLabel(plan.days[dayIdx].meal || 'dinner').toLowerCase()}</h1><p class="step">Now: ${esc(cur.name)} · ${money(cur.cps)}/person. Alternatives re-checked against your remaining budget and filters.</p>
    ${cands.length ? cands.map((c, i) => `<div class="meal" data-swap="${i}"><img class="thumb" src="${esc(c.r.img)}" alt="${esc(c.r.name)}">
      <div><b>${esc(c.r.name)}</b><span>${c.r.time} min · ${c.r.kcal} kcal</span></div>
      <div class="pp"><b>${money(c.r.cps)}</b><span>per person</span>${c.fits ? '' : '<br><span class="tag">over budget</span>'}</div></div>`).join('')
    : '<div class="empty">No alternatives survive your filters for this day. Loosen a dislike or add kitchen equipment in My setup (Plan tab).</div>'}`;
  wireBack();
  $app.querySelectorAll('[data-swap]').forEach(el => el.onclick = () => {
    const c = cands[+el.dataset.swap];
    plan.days[dayIdx].recipeId = c.r.id;
    plan.consumedTotal = +plan.days.reduce((t, d) => t + recipeById(d.recipeId).cps * d.servings, 0).toFixed(2);
    plan.overBudget = plan.consumedTotal > plan.budget;
    plan.items = aggregateItems(plan); plan.basketTotal = +plan.items.reduce((t, i) => t + i.price, 0).toFixed(2);
    plan.carryover = storeById(plan.store).bulk ? +Math.max(0, plan.basketTotal - plan.consumedTotal).toFixed(2) : 0;
    save(); toast('Swapped to ' + c.r.name); goHome({ name: 'plan' });
  });
}

/* ---------- grocery list ---------- */
function viewGrocery() {
  const plan = S.plans.find(p => p.id === view.planId) || currentPlan();
  if (!plan) { $app.innerHTML = `${backBtnHTML('Back')}<h1>Grocery list</h1><div class="empty">No plan yet — your list builds itself from a week plan.</div>`; wireBack(); return; }
  const groups = {}; plan.items.forEach(it => { (groups[it.aisle] = groups[it.aisle] || []).push(it); });
  const checkedCount = plan.items.filter(i => i.checked).length;
  $app.innerHTML = `${backBtnHTML('Back')}<div class="logo">RetroWhipp</div><h1>Your list · ${plan.items.length} items</h1>
    <p class="step">${storeById(plan.store).name} · Week of ${fmtRange(plan)} · ${checkedCount} of ${plan.items.length} ticked off</p>
    <div class="card"><div style="display:flex;justify-content:space-between"><b>${money(plan.basketTotal)} basket total</b><span class="tag">${PRICEBOOK.tier} · PACK PRICES</span></div>
    <p class="muted">Priced by the pack you actually buy — not per tablespoon. Meals themselves use ≈ ${money(plan.consumedTotal)} of it.${storeById(plan.store).bulk ? ` Carryover to later weeks: ${money(plan.carryover)}.` : ''}<br>Price source: ${PRICEBOOK.source} · ${PRICEBOOK.date}.</p></div>
    ${AISLE_ORDER.filter(a => groups[a]).map(a => `<div class="card"><div class="secttl">${esc(AISLES[a])}</div>
      ${groups[a].map(it => { const ix = plan.items.indexOf(it); return `<div class="check">
        <label style="display:flex;gap:9px;align-items:center;flex:1"><input type="checkbox" data-item="${ix}" ${it.checked ? 'checked' : ''}>
        <span class="${it.checked ? 'done' : ''}">${esc(it.name)} — need ${fmtQty(it.qty)} ${esc(it.unit)}${it.fromPantry ? ' · <span class="tag green">FROM PANTRY $0</span>' : ` · buy ${it.packs} × ${esc(it.packLabel)}`}</span></label>
        <b>${it.fromPantry ? '$0.00' : money(it.price)}</b></div>`; }).join('')}</div>`).join('')}
    ${plan.store === 'walmart' ? `<a class="btn" style="text-decoration:none" href="https://www.walmart.com/grocery" target="_blank" rel="noopener">Send to Walmart cart ↗</a><p class="muted" style="text-align:center">Opens Walmart Grocery — add the ticked items there to check out.</p>` : ''}
    <button class="btn ghost" id="cmpBtn">⇄ Compare stores — this same list at every store</button>`;
  wireBack();
  document.getElementById('cmpBtn').onclick = () => go({ name: 'compare', planId: plan.id });
  $app.querySelectorAll('[data-item]').forEach(cb => cb.onchange = () => { plan.items[+cb.dataset.item].checked = cb.checked; save(); viewGrocery(); });
}

/* ---------- insights ---------- */
function windowStart(cfg) {
  const now = new Date();
  if (cfg.window === 'week') { const d = mondayOf(now); return d.toISOString().slice(0, 10); }
  if (cfg.window === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  if (cfg.window === 'quarter') return new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString().slice(0, 10);
  return '0000-01-01';
}
/* The plan records Insights may count: ONE per week — the latest. Older
   saves can hold several records for the same week (every Regenerate used
   to stack another); counting them all is what made "total spent" grow
   without anything being bought. Derived fresh on every read, so existing
   saves heal themselves — no migration, no data rewritten. */
function historyPlans() {
  const byWeek = new Map();
  S.plans.forEach(p => byWeek.set(p.weekStart, p));   // later records win
  return Array.from(byWeek.values()).sort((a, b) => a.weekStart < b.weekStart ? -1 : 1);
}
/* What a week actually cost, under the user's own "bought" definition:
   'all' = the week's whole basket (the plan IS the shop); 'checked' = only
   the items ticked off on the list. Derived from state on every read —
   never accumulated from tap events — so tick → untick → re-tick can
   never double-count, and a plan nobody shopped adds $0 in 'checked' mode. */
function planSpend(p) {
  if (S.insightsCfg.boughtMode === 'all') return p.basketTotal;
  return +p.items.reduce((t, i) => t + (i.checked ? i.price : 0), 0).toFixed(2);
}
function insightsData() {
  const cfg = S.insightsCfg; const from = windowStart(cfg);
  const plans = historyPlans().filter(p => p.weekStart >= from && cfg.stores.includes(p.store));
  const boughtItems = [];
  plans.forEach(p => p.items.forEach(it => { if (cfg.boughtMode === 'all' || it.checked) boughtItems.push({ it, plan: p }); }));
  const spend = +plans.reduce((t, p) => t + planSpend(p), 0).toFixed(2);
  const weeks = plans.length;
  const meals = plans.reduce((t, p) => t + p.days.length, 0);
  const cpp = meals ? plans.reduce((t, p) => t + p.consumedTotal, 0) / plans.reduce((t, p) => t + p.days.reduce((x, d) => x + d.servings, 0), 0) : 0;
  const onBudget = plans.filter(p => !p.overBudget).length;
  const ingMap = new Map();
  boughtItems.forEach(({ it }) => { const e = ingMap.get(it.name) || { n: it.name, count: 0, spent: 0, aisle: it.aisle }; e.count++; e.spent += it.price; ingMap.set(it.name, e); });
  const bought = Array.from(ingMap.values()).sort((a, b) => b.count - a.count).slice(0, 8);
  const mealMap = new Map();
  plans.forEach(p => p.days.forEach(d => { const r = recipeById(d.recipeId); if (r) mealMap.set(r.name, (mealMap.get(r.name) || 0) + 1); }));
  const cooked = Array.from(mealMap.entries()).map(([n, c]) => ({ n, c })).sort((a, b) => b.c - a.c).slice(0, 5);
  const catMap = {};
  boughtItems.forEach(({ it }) => { const ck = it.cat || it.aisle; catMap[ck] = (catMap[ck] || 0) + it.price; });
  const catTotal = Object.values(catMap).reduce((a, b) => a + b, 0) || 1;
  const category = Object.entries(catMap).map(([a, v]) => ({ a: AISLES[a] || a, pct: Math.round(v / catTotal * 100) })).sort((a, b) => b.pct - a.pct);
  const byStore = {};
  plans.forEach(p => { byStore[p.store] = +(((byStore[p.store] || 0) + planSpend(p))).toFixed(2); });
  const pantryValue = Object.values(S.pantry).reduce((t, p) => t + (p.value || 0), 0);
  // trend: this window vs the equally-long previous window
  const fromD = new Date(from + 'T00:00:00'); const span = Date.now() - fromD.getTime();
  const prevFrom = new Date(fromD.getTime() - span).toISOString().slice(0, 10);
  const prev = historyPlans().filter(p => p.weekStart >= prevFrom && p.weekStart < from && cfg.stores.includes(p.store));
  const prevSpend = +prev.reduce((t, p) => t + planSpend(p), 0).toFixed(2);
  return { plans, spend, weeks, meals, cpp, onBudget, bought, cooked, category, byStore, pantryValue, prevSpend };
}
function viewInsights() {
  const cfg = S.insightsCfg; const C = cfg.cards; const d = insightsData();
  const cfgHTML = `<details class="cfg"><summary>⚙ Configure insights</summary>
    <label class="flabel">Time window</label>
    <div>${[['week','This week'],['month','This month'],['quarter','Last 3 months'],['all','All time']].map(([v, l]) => `<button class="chip ${cfg.window === v ? 'on' : ''}" data-win="${v}">${l}</button>`).join('')}</div>
    <label class="flabel">Stores included</label>
    <div>${allStores().map(s => `<button class="chip ${cfg.stores.includes(s.id) ? 'on' : ''}" data-cfgstore="${s.id}">${esc(s.name)}</button>`).join('')}</div>
    <label class="flabel">"Bought" counts…</label>
    <div><button class="chip ${cfg.boughtMode === 'checked' ? 'on' : ''}" data-bmode="checked">Ticked-off items only</button><button class="chip ${cfg.boughtMode === 'all' ? 'on' : ''}" data-bmode="all">The full list</button></div>
    <label class="flabel">Cards shown</label>
    <div>${[['spend','Spend'],['trend','Trend'],['budget','Budget record'],['bought','Bought most'],['cooked','Cooked most'],['category','Categories'],['bystore','By store'],['pantry','Pantry']].map(([k, l]) => `<button class="chip ${C[k] ? 'on' : ''}" data-card="${k}">${l}</button>`).join('')}</div>
  </details>`;
  if (!S.plans.length) {
    $app.innerHTML = `${backBtnHTML('Back')}<div class="logo">RetroWhipp</div><h1>Your food, in numbers</h1>${cfgHTML}
      <div class="empty">No history yet — insights build themselves from your plans and grocery lists.<br>Create a week, tick items off as you shop, and this page fills in on its own. Nothing to enter by hand.</div>`;
    wireBack(); wireCfg(); return;
  }
  const trendTxt = d.prevSpend ? (d.spend <= d.prevSpend
      ? `Spending is trending down — ${money(d.spend)} vs ${money(d.prevSpend)} in the previous period (${Math.round((1 - d.spend / d.prevSpend) * 100)}% less).`
      : `Spending is up — ${money(d.spend)} vs ${money(d.prevSpend)} in the previous period.`)
    : 'Not enough history yet for a trend — one more period and this card comes alive.';
  $app.innerHTML = `${backBtnHTML('Back')}<div class="logo">RetroWhipp</div><h1>Your food, in numbers</h1>
    <p class="step">Built automatically from your plans and lists — nothing to enter by hand.</p>${cfgHTML}
    ${C.spend ? `<div class="kv"><div><b>${money(d.spend)}</b><span>spent in window</span></div><div><b>${d.weeks ? money(d.spend / d.weeks) : '$0'}</b><span>avg / week</span></div><div><b>${money(d.cpp)}</b><span>cost / person / meal</span></div></div>` : ''}
    ${C.trend ? `<div class="card"><b>📈 Trend</b><p class="muted">${trendTxt}</p></div>` : ''}
    ${C.budget ? `<div class="card"><b>🎯 Budget record</b><p class="muted">${d.onBudget} of ${d.weeks} weeks landed on budget in this window.</p></div>` : ''}
    ${C.bought ? `<div class="card"><b>🛒 Bought most often</b>${d.bought.length ? d.bought.map(b => `<div class="check"><span>${esc(b.n)}</span><b>${b.count}× · ${money(b.spent)}</b></div>`).join('') : '<p class="muted">Nothing ticked off yet in this window.</p>'}</div>` : ''}
    ${C.cooked ? `<div class="card"><b>🍽️ Cooked most</b>${d.cooked.map(c => `<div class="check"><span>${esc(c.n)}</span><b>${c.c}×</b></div>`).join('')}</div>` : ''}
    ${C.category ? `<div class="card"><b>Where the money goes</b><p class="muted">${d.category.map(c => `${esc(c.a)} ${c.pct}%`).join(' · ') || 'No purchases counted yet.'}</p></div>` : ''}
    ${C.bystore ? `<div class="card"><b>By store</b><p class="muted">${Object.entries(d.byStore).map(([s, v]) => `${storeById(s).name} ${money(v)}`).join(' · ')}</p></div>` : ''}
    ${C.pantry ? `<div class="card"><b>🧺 Pantry working for you</b><p class="muted">${money(d.pantryValue)} of bulk-store shopping is in the pantry right now, priced $0 on future lists until it runs out.${Object.keys(S.pantry).length ? '<br>' + Object.entries(S.pantry).map(([n, p]) => `${esc(n)}: ${fmtQty(p.qty)} ${esc(p.unit)} left`).join(' · ') : ''}</p></div>` : ''}
    <button class="btn ghost" id="csvBtn">Export history (CSV)</button>`;
  wireBack(); wireCfg();
  document.getElementById('csvBtn').onclick = exportCSV;
}
function wireCfg() {
  const cfg = S.insightsCfg;
  $app.querySelectorAll('[data-win]').forEach(b => b.onclick = () => { cfg.window = b.dataset.win; save(); viewInsights(); });
  $app.querySelectorAll('[data-cfgstore]').forEach(b => b.onclick = () => { const s = b.dataset.cfgstore; cfg.stores = cfg.stores.includes(s) ? cfg.stores.filter(x => x !== s) : cfg.stores.concat(s); save(); viewInsights(); });
  $app.querySelectorAll('[data-bmode]').forEach(b => b.onclick = () => { cfg.boughtMode = b.dataset.bmode; save(); viewInsights(); });
  $app.querySelectorAll('[data-card]').forEach(b => b.onclick = () => { cfg.cards[b.dataset.card] = !cfg.cards[b.dataset.card]; save(); viewInsights(); const det = $app.querySelector('details.cfg'); if (det) det.open = true; });
}
function exportCSV() {
  const rows = [['week_start','store','item','aisle','qty_needed','unit','packs_bought','pack_price','line_total','ticked_off']];
  historyPlans().forEach(p => p.items.forEach(it => rows.push([p.weekStart, storeById(p.store).name, it.name, AISLES[it.aisle] || it.aisle, it.qty, it.unit, it.packs, it.packPrice.toFixed(2), it.price.toFixed(2), it.checked ? 'yes' : 'no'])));
  const csv = rows.map(r => r.map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'retrowhipp-history.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- library: favorites, history, import ---------- */
function poolCountsHTML() {
  const byType = {}; LIBRARY.forEach(r => { const t = mealOf(r); byType[t] = (byType[t] || 0) + 1; });
  const total = RECIPES.length + LIBRARY.length + S.customRecipes.length;
  const libLine = libLoaded ? `${LIBRARY.length} library` : (libFailed ? 'library unavailable offline — built-ins only' : 'library loading…');
  return `<h3 class="sec">📚 Planner pool</h3>
    <div class="card"><div class="check"><span><b>Planner pool: ${total} recipes</b></span></div>
    <div class="check"><span>${RECIPES.length} built-in, fully priced</span><b>${RECIPES.length}</b></div>
    <div class="check"><span>Library — free sources, nutrition &amp; cost estimated</span><b>${libLoaded ? LIBRARY.length : '…'}</b></div>
    ${MEAL_ORDER.map(m => `<div class="check"><span style="padding-left:14px">· library ${mealLabel(m).toLowerCase()}</span><b>${libLoaded ? (byType[m] || 0) : '…'}</b></div>`).join('')}
    <div class="check"><span>Yours — created + saved online</span><b>${S.customRecipes.length}</b></div>
    <p class="muted">${total} recipes = ${RECIPES.length} built-in fully priced · ${libLine} · ${S.customRecipes.length} yours. Library recipes come from TheMealDB, TheCocktailDB, Forkify and DummyJSON (all free); their photos load from the source sites.</p></div>`;
}
function viewLibrary() {
  const favs = S.favorites.map(recipeById).filter(Boolean);
  $app.innerHTML = `${backBtnHTML('Back')}<div class="logo">RetroWhipp</div><h1>Library</h1>
    ${poolCountsHTML()}
    ${edamamCardHTML()}
    <h3 class="sec">♥ Favorites</h3>
    ${favs.length ? favs.map(r => `<div class="meal" data-fav="${r.id}"><img class="thumb" src="${esc(r.img)}" alt="${esc(r.name)}"><div><b>${esc(r.name)}</b><span>${r.time} min · ${r.kcal} kcal · ${mealLabel(mealOf(r))}</span></div><div class="pp"><b>${money(r.cps)}</b><span>per person</span></div></div>`).join('') : '<div class="empty">No favorites yet — tap ♡ on any recipe.</div>'}
    <h3 class="sec">📅 Past weeks</h3>
    ${S.plans.length ? S.plans.slice().reverse().map(p => `<div class="meal" data-hist="${p.id}"><div><b>Week of ${fmtRange(p)}</b><span>${storeById(p.store).name} · ${p.days.length} meals · ${p.overBudget ? 'over budget' : 'on budget'}</span></div><div class="pp"><b>${money(p.basketTotal)}</b><span>basket</span></div></div>`).join('') : '<div class="empty">No weeks planned yet.</div>'}
    <h3 class="sec">🍳 Your recipes</h3>
    <p class="muted">Recipes you create join the planner pool like any other recipe — tap one to slot it into this week.</p>
    ${S.customRecipes.length ? S.customRecipes.map(r => `<div class="meal" data-mine="${r.id}"><img class="thumb" src="${esc(r.img)}" alt="${esc(r.name)}"><div><b>${esc(r.name)}</b><span>${r.time} min · ${r.kcal} kcal · ${mealLabel(mealOf(r))}${r.est ? ' · online' : ' · yours'}</span></div>
      <div class="pp"><b>${money(r.cps)}</b><span>per person</span><br>
      <button class="chip" data-favmine="${r.id}">${S.favorites.includes(r.id) ? '♥' : '♡'}</button>
      <button class="chip" data-delrecipe="${r.id}">🗑</button></div></div>`).join('') : '<div class="empty">No recipes of your own yet — create your first one below.</div>'}
    <button class="btn" id="toCreate">Create a recipe</button>
    <button class="btn ghost" id="toOnline">🌐 Browse online recipes — free</button>
    <p class="muted">Search TheMealDB and Forkify (both free, no accounts). Save any recipe and it joins your planner pool, favorites and grocery lists.</p>
    <h3 class="sec">🧂 Your ingredients</h3>
    <p class="muted">Your own ingredients, with your prices — they show up in the recipe creator and on grocery lists.</p>
    ${S.customIngredients.length ? S.customIngredients.map(ci => `<div class="check"><span>${esc(ci.n)} <span class="muted">· ${esc(ci.pl)} · ${esc(AISLES[ci.a] || ci.a)}</span></span><span><b>${money(ci.pp)}</b> <button class="chip" data-deling="${ci.id}">🗑</button></span></div>`).join('') : '<div class="empty">No ingredients of your own yet.</div>'}
    <button class="btn" id="toAddIng">Add an ingredient</button>
    <button class="btn ghost" id="toSetup2">⚙ My setup — store, budget, tastes (reset lives there)</button>`;
  wireBack();
  wireEdamamCard();
  $app.querySelectorAll('[data-fav]').forEach(el => el.onclick = () => {
    const plan = currentPlan(); if (!plan) { toast('Plan a week first, then slot favorites in'); return; }
    go({ name: 'favpick', recipeId: el.dataset.fav });
  });
  $app.querySelectorAll('[data-hist]').forEach(el => el.onclick = () => go({ name: 'historyplan', planId: el.dataset.hist }));
  $app.querySelectorAll('[data-mine]').forEach(el => el.onclick = () => {
    const plan = currentPlan(); if (!plan) { toast('Plan a week first, then slot your recipes in'); return; }
    go({ name: 'favpick', recipeId: el.dataset.mine });
  });
  $app.querySelectorAll('[data-favmine]').forEach(b => b.onclick = e => {
    e.stopPropagation(); const id = b.dataset.favmine;
    S.favorites = S.favorites.includes(id) ? S.favorites.filter(x => x !== id) : S.favorites.concat(id); save(); viewLibrary();
  });
  $app.querySelectorAll('[data-delrecipe]').forEach(b => b.onclick = e => {
    e.stopPropagation(); const id = b.dataset.delrecipe; const r = recipeById(id);
    const plan = currentPlan();
    if (plan && plan.days.some(d => d.recipeId === id)) { toast('That recipe is in this week’s plan — swap it out first'); return; }
    if (!confirm('Delete your recipe "' + (r ? r.name : '') + '"?')) return;
    S.customRecipes = S.customRecipes.filter(x => x.id !== id);
    S.favorites = S.favorites.filter(x => x !== id); save(); viewLibrary();
  });
  $app.querySelectorAll('[data-deling]').forEach(b => b.onclick = () => {
    const ci = S.customIngredients.find(x => x.id === b.dataset.deling);
    if (!confirm('Delete your ingredient "' + (ci ? ci.n : '') + '"? Recipes already using it keep their copy.')) return;
    S.customIngredients = S.customIngredients.filter(x => x.id !== b.dataset.deling); save(); viewLibrary();
  });
  document.getElementById('toCreate').onclick = () => { CR = defaultCR(); go({ name: 'create' }); };
  document.getElementById('toOnline').onclick = () => go({ name: 'online' });
  document.getElementById('toAddIng').onclick = () => go({ name: 'addingredient' });
  document.getElementById('toSetup2').onclick = () => { SU = null; go({ name: 'setup' }); };
}
function viewFavPick() {
  const plan = currentPlan(); const r = recipeById(view.recipeId);
  if (!plan || !r) { toast('Nothing to slot in right now'); goBack(); return; }
  const mt = mealOf(r);
  const multi = new Set(plan.days.map(d => d.meal || 'dinner')).size > 1;
  const slots = plan.days.map((d, i) => ({ d, i })).filter(x => (x.d.meal || 'dinner') === mt);
  $app.innerHTML = `${backBtnHTML('Back')}
    <h1>Slot ${esc(r.name)} into this week</h1><p class="step">${multi ? `Pick the ${mealLabel(mt).toLowerCase()} it replaces (week of ${fmtRange(plan)}).` : `Pick the day it replaces (week of ${fmtRange(plan)}).`}</p>
    ${slots.length ? slots.map(({ d, i }) => `<div class="meal" data-day="${i}"><img class="thumb" src="${esc(recipeById(d.recipeId).img)}" alt=""><div><b>${d.day}${multi ? ' ' + mealLabel(mt) : ''} — now: ${esc(recipeById(d.recipeId).name)}</b><span>tap to replace with ${esc(r.name)}</span></div></div>`).join('')
    : `<div class="empty">This week has no ${mealLabel(mt)} slots — turn ${mealLabel(mt)} on under "Meals to plan" in My setup (Plan tab), and ${esc(r.name)} can slot in.</div>`}`;
  wireBack();
  $app.querySelectorAll('[data-day]').forEach(el => el.onclick = () => {
    plan.days[+el.dataset.day].recipeId = r.id;
    plan.consumedTotal = +plan.days.reduce((t, d) => t + recipeById(d.recipeId).cps * d.servings, 0).toFixed(2);
    plan.overBudget = plan.consumedTotal > plan.budget;
    plan.items = aggregateItems(plan); plan.basketTotal = +plan.items.reduce((t, i) => t + i.price, 0).toFixed(2);
    save(); toast(r.name + ' slotted in'); goHome({ name: 'plan' });
  });
}
function viewHistoryPlan() {
  const plan = S.plans.find(p => p.id === view.planId); if (!plan) return go({ name: 'library' });
  $app.innerHTML = `${backBtnHTML('Back')}
    <h1>Week of ${fmtRange(plan)}</h1><p class="step">${storeById(plan.store).name} · planned ${new Date(plan.createdAt).toLocaleDateString('en-US')}</p>
    ${planHeaderHTML(plan)}
    ${planDaysHTML(plan)}
    <button class="btn" id="reuse">Make this my current week</button>
    <button class="btn ghost" id="histList">See its grocery list</button>`;
  wireBack();
  document.getElementById('reuse').onclick = () => { S.currentPlanId = plan.id; if (S.prefs) { S.prefs.store = plan.store; S.prefs.budget = plan.budget; S.prefs.people = plan.people; } save(); goHome({ name: 'plan' }); };
  document.getElementById('histList').onclick = () => go({ name: 'grocery', planId: plan.id });
  $app.querySelectorAll('[data-meal]').forEach(el => el.onclick = () => go({ name: 'recipe', planId: plan.id, dayIdx: +el.dataset.meal }));
}
/* ---------- your ingredients + create-a-recipe ---------- */
/* The picker catalog: every ingredient used by the built-in library (deduped
   by name, with its pack pricing) plus the user's own custom ingredients. */
function builtinIngredients() {
  const map = new Map();
  RECIPES.forEach(r => r.ingredients.forEach(i => { const k = i.n.toLowerCase(); if (!map.has(k)) map.set(k, i); }));
  return Array.from(map.values()).sort((a, b) => a.n.localeCompare(b.n));
}
const ingredientCatalog = () => builtinIngredients().concat(S.customIngredients);
function catalogKey(ci) { return ci.id ? 'ci:' + ci.id : 'b:' + ci.n; }
function findCatalog(key) { return ingredientCatalog().find(ci => catalogKey(ci) === key) || null; }
function defaultPhotoFor(ingName) {
  const n = (ingName || '').toLowerCase();
  if (/chicken|turkey|poultry/.test(n)) return 'img/fajitas.jpg';
  if (/beef|steak/.test(n)) return 'img/tacos.jpg';
  if (/pork|sausage|bacon/.test(n)) return 'img/pulledpork.jpg';
  if (/salmon|fish|cod|shrimp|tuna/.test(n)) return 'img/salmonbowl.webp';
  if (/pasta|spaghetti|noodle/.test(n)) return 'img/bolognese.jpg';
  if (/rice/.test(n)) return 'img/friedrice.webp';
  if (/bean|lentil|chickpea|tofu/.test(n)) return 'img/chickpeacurry.jpg';
  if (/egg/.test(n)) return 'img/friedrice.webp';
  if (/cheese|pizza|dough/.test(n)) return 'img/pizza.jpg';
  if (/soup|broth/.test(n)) return 'img/soup.webp';
  return 'img/burrito.jpg';
}

function viewAddIngredient() {
  const deptOpts = sel => AISLE_ORDER.map(a => `<option value="${a}" ${a === sel ? 'selected' : ''}>${AISLES[a]}</option>`).join('');
  $app.innerHTML = `${backBtnHTML('Back')}
    <h1>Add your own ingredient</h1>
    <p class="step">It joins your ingredient list with your price — pick it in the recipe creator, and grocery lists price it from what you enter here.</p>
    <label class="flabel">Ingredient name</label><input type="text" id="aiName" placeholder="e.g. Hatch green chile">
    <label class="flabel">Unit (what quantities are measured in)</label><input type="text" id="aiUnit" placeholder="lb, cup, ct, oz, can…">
    <label class="flabel">Department / aisle</label><select id="aiDept">${deptOpts('produce')}</select>
    <label class="flabel">Category (for Insights)</label><select id="aiCat">${deptOpts('produce')}</select>
    <label class="flabel">Pack size (what you buy)</label><input type="text" id="aiPackLabel" placeholder="e.g. 1 lb bag, 12 ct carton">
    <label class="flabel">How much is in one pack? (in the unit above)</label><input type="text" id="aiPackQty" placeholder="e.g. 1" inputmode="decimal">
    <label class="flabel">Pack price $</label><input type="text" id="aiPackPrice" placeholder="e.g. 3.48" inputmode="decimal">
    <button class="btn" id="aiSave">Save ingredient</button>
    <p class="muted" id="aiMsg"></p>`;
  wireBack();
  document.getElementById('aiSave').onclick = () => {
    const msg = document.getElementById('aiMsg');
    const name = document.getElementById('aiName').value.trim();
    const pp = parseFloat(document.getElementById('aiPackPrice').value);
    const pq = parseFloat(document.getElementById('aiPackQty').value);
    if (!name) { msg.textContent = 'Give the ingredient a name.'; return; }
    if (isNaN(pp) || pp < 0) { msg.textContent = 'Enter the pack price (0 is fine for something from the garden).'; return; }
    if (ingredientCatalog().some(ci => ci.n.toLowerCase() === name.toLowerCase())) { msg.textContent = '"' + name + '" is already in the ingredient list.'; return; }
    S.customIngredients.push({ id: 'ci' + Date.now().toString(36), n: name, q: 1,
      u: document.getElementById('aiUnit').value.trim() || 'ct',
      a: document.getElementById('aiDept').value, cat: document.getElementById('aiCat').value,
      pq: pq > 0 ? pq : 1, pp,
      pl: document.getElementById('aiPackLabel').value.trim() || 'pack' });
    save(); toast('Ingredient saved'); goHome({ name: 'library' });
  };
}

/* Create-recipe form state lives in CR so chip/photo re-renders never lose typed text. */
let CR = null;
function blankRow() { return { sel: '', qty: '', unit: '', nName: '', nDept: 'produce', nPackLabel: '', nPackPrice: '', nPackQty: '' }; }
function defaultCR() { return { name: '', mealType: 'dinner', img: '', imgUrl: '', time: '', serves: '4', kcal: '', pro: '', carbs: '', fat: '', cps: '', steps: '', diet: [], tags: [], equip: [], rows: [blankRow()] }; }
function snapshotCR() {
  if (!CR) return;
  const g = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  CR.name = g('crName'); CR.imgUrl = g('crImgUrl'); CR.time = g('crTime'); CR.serves = g('crServes');
  CR.kcal = g('crKcal'); CR.pro = g('crPro'); CR.carbs = g('crCarbs'); CR.fat = g('crFat'); CR.cps = g('crCps'); CR.steps = g('crSteps');
  CR.rows = Array.from(document.querySelectorAll('.ingrow')).map(row => ({
    sel: row.querySelector('.rSel').value, qty: row.querySelector('.rQty').value, unit: row.querySelector('.rUnit').value,
    nName: (row.querySelector('.nName') || {}).value || '', nDept: (row.querySelector('.nDept') || {}).value || 'produce',
    nPackLabel: (row.querySelector('.nPack') || {}).value || '', nPackPrice: (row.querySelector('.nPrice') || {}).value || '',
    nPackQty: (row.querySelector('.nPq') || {}).value || '' }));
}
function crRowHTML(row, ix) {
  const cat = ingredientCatalog();
  const builtins = cat.filter(ci => !ci.id), mine = cat.filter(ci => ci.id);
  const opts = [`<option value="">Choose ingredient…</option>`,
    `<optgroup label="Recipe library">${builtins.map(ci => `<option value="${esc(catalogKey(ci))}" ${row.sel === catalogKey(ci) ? 'selected' : ''}>${esc(ci.n)} (${esc(ci.pl)})</option>`).join('')}</optgroup>`,
    mine.length ? `<optgroup label="Your ingredients">${mine.map(ci => `<option value="${esc(catalogKey(ci))}" ${row.sel === catalogKey(ci) ? 'selected' : ''}>${esc(ci.n)} (${esc(ci.pl)})</option>`).join('')}</optgroup>` : '',
    `<option value="__new__" ${row.sel === '__new__' ? 'selected' : ''}>＋ New ingredient…</option>`].join('');
  const newBlock = row.sel === '__new__' ? `<div class="newing">
      <label class="flabel">New ingredient name</label><input type="text" class="nName" placeholder="e.g. Hatch green chile" value="${esc(row.nName)}">
      <label class="flabel">Department / aisle</label><select class="nDept">${AISLE_ORDER.map(a => `<option value="${a}" ${a === row.nDept ? 'selected' : ''}>${AISLES[a]}</option>`).join('')}</select>
      <label class="flabel">Pack size · Pack price $ · Amount in pack (in the unit above)</label>
      <div class="minirow"><input type="text" class="nPack" placeholder="1 lb bag" value="${esc(row.nPackLabel)}"><input type="text" class="nPrice" placeholder="3.48" inputmode="decimal" value="${esc(row.nPackPrice)}"><input type="text" class="nPq" placeholder="1" inputmode="decimal" value="${esc(row.nPackQty)}"></div>
      <p class="muted">Saved to your ingredients when the recipe is saved.</p></div>` : '';
  return `<div class="ingrow"><div class="minirow"><select class="rSel">${opts}</select></div>
    <div class="minirow"><input type="text" class="rQty" placeholder="Qty (whole recipe)" inputmode="decimal" value="${esc(row.qty)}"><input type="text" class="rUnit" placeholder="Unit (lb, cup…)" value="${esc(row.unit)}">
    <button class="chip rDel" type="button">✕ row</button></div>${newBlock}</div>`;
}
function viewCreate() {
  if (!CR) CR = defaultCR();
  const photos = Array.from(new Set(allRecipes().map(r => r.img).filter(x => x && !/^https?:/.test(x))));
  $app.innerHTML = `${backBtnHTML('Back')}
    <h1>Create your own recipe</h1>
    <p class="step">Build it from the ingredient list — or add brand-new ingredients right in the rows. It joins the planner pool, can be favorited and slotted into a week, and its ingredients land on the grocery list with real pack pricing.</p>
    <label class="flabel">Recipe name</label><input type="text" id="crName" placeholder="Grandma's chicken soup" value="${esc(CR.name)}">
    <label class="flabel">Meal</label>
    <div>${MEAL_DEFS.map(([id, label]) => `<button class="chip ${CR.mealType === id ? 'on' : ''}" data-crmeal="${id}" type="button">${label}</button>`).join('')}</div>
    <label class="flabel">Photo — tap one of the app's photos…</label>
    <div class="photopick">${photos.map(p => `<img src="${esc(p)}" data-photo="${esc(p)}" class="${CR.img === p && !CR.imgUrl ? 'sel' : ''}" alt="">`).join('')}</div>
    <label class="flabel">…or paste a photo link</label><input type="url" id="crImgUrl" placeholder="https://…" value="${esc(CR.imgUrl)}">
    <div class="minirow"><div><label class="flabel">Time (minutes)</label><input type="text" id="crTime" placeholder="35" inputmode="numeric" value="${esc(CR.time)}"></div>
    <div><label class="flabel">Serves</label><input type="text" id="crServes" placeholder="4" inputmode="numeric" value="${esc(CR.serves)}"></div></div>
    <label class="flabel">Ingredients — amounts for the whole recipe (serves above)</label>
    <div id="crRows">${CR.rows.map((row, ix) => crRowHTML(row, ix)).join('')}</div>
    <button class="btn small ghost" id="crAddRow" type="button">+ Add ingredient row</button>
    <label class="flabel">Steps — one per line</label>
    <textarea id="crSteps" rows="5" placeholder="Brown the chicken.&#10;Simmer 20 minutes.">${esc(CR.steps)}</textarea>
    <div class="card"><div class="secttl">Diet (hard filters — the planner respects these)</div>
    ${DIET_DEFS.filter(([id]) => id !== 'everything').map(([id, label]) => `<button class="chip ${CR.diet.includes(id) ? 'on' : ''}" data-crdiet="${id}" type="button">${label}</button>`).join('')}</div>
    <div class="card"><div class="secttl">Priorities it fits</div>
    ${CHIP_DEFS.map(([id, label]) => `<button class="chip ${CR.tags.includes(id) ? 'on' : ''}" data-crtag="${id}" type="button">${label}</button>`).join('')}
    ${S.customOptions.priorities.map(name => `<button class="chip ${CR.tags.includes(name) ? 'on' : ''}" data-crtag="${esc(name)}" type="button">${esc(name)}</button>`).join('')}</div>
    <div class="card"><div class="secttl">Kitchen it needs</div>
    ${EQUIP_DEFS.map(([id, label]) => `<button class="chip ${CR.equip.includes(id) ? 'on' : ''}" data-crequip="${id}" type="button">${label}</button>`).join('')}
    ${S.customOptions.equipment.map(name => `<button class="chip ${CR.equip.includes(name) ? 'on' : ''}" data-crequip="${esc(name)}" type="button">${esc(name)}</button>`).join('')}</div>
    <div class="minirow"><div><label class="flabel">Calories (optional)</label><input type="text" id="crKcal" placeholder="550" inputmode="numeric" value="${esc(CR.kcal)}"></div>
    <div><label class="flabel">Protein g</label><input type="text" id="crPro" placeholder="30" inputmode="numeric" value="${esc(CR.pro)}"></div>
    <div><label class="flabel">Carbs g</label><input type="text" id="crCarbs" placeholder="50" inputmode="numeric" value="${esc(CR.carbs)}"></div>
    <div><label class="flabel">Fat g</label><input type="text" id="crFat" placeholder="22" inputmode="numeric" value="${esc(CR.fat)}"></div></div>
    <label class="flabel">Cost per serving $ — optional override (blank = worked out from ingredient pack prices)</label>
    <input type="text" id="crCps" placeholder="auto" inputmode="decimal" value="${esc(CR.cps)}">
    <button class="btn" id="crSave">Save recipe</button>
    <p class="muted" id="crMsg"></p>`;
  wireBack();
  const tog = (arr, v) => arr.includes(v) ? arr.filter(x => x !== v) : arr.concat(v);
  $app.querySelectorAll('[data-crmeal]').forEach(b => b.onclick = () => { snapshotCR(); CR.mealType = b.dataset.crmeal; viewCreate(); });
  $app.querySelectorAll('[data-crdiet]').forEach(b => b.onclick = () => { snapshotCR(); CR.diet = tog(CR.diet, b.dataset.crdiet); viewCreate(); });
  $app.querySelectorAll('[data-crtag]').forEach(b => b.onclick = () => { snapshotCR(); CR.tags = tog(CR.tags, b.dataset.crtag); viewCreate(); });
  $app.querySelectorAll('[data-crequip]').forEach(b => b.onclick = () => { snapshotCR(); CR.equip = tog(CR.equip, b.dataset.crequip); viewCreate(); });
  $app.querySelectorAll('[data-photo]').forEach(im => im.onclick = () => { snapshotCR(); CR.img = im.dataset.photo; CR.imgUrl = ''; viewCreate(); });
  $app.querySelectorAll('.rSel').forEach(sel => sel.onchange = () => { snapshotCR(); viewCreate(); });
  $app.querySelectorAll('.rDel').forEach(b => b.onclick = () => { snapshotCR(); const ix = Array.from(document.querySelectorAll('.rDel')).indexOf(b); CR.rows.splice(ix, 1); if (!CR.rows.length) CR.rows = [blankRow()]; viewCreate(); });
  document.getElementById('crAddRow').onclick = () => { snapshotCR(); CR.rows.push(blankRow()); viewCreate(); };
  document.getElementById('crSave').onclick = saveCreatedRecipe;
}
function saveCreatedRecipe() {
  snapshotCR();
  const msg = document.getElementById('crMsg');
  const fail = t => { msg.textContent = t; window.scrollTo(0, document.body.scrollHeight); };
  const name = CR.name.trim();
  const serves = Math.max(1, parseInt(CR.serves) || 4);
  const stepLines = CR.steps.split('\n').map(x => x.trim()).filter(Boolean);
  if (!name) return fail('Give the recipe a name.');
  if (!stepLines.length) return fail('Add at least one step.');
  const ings = [];
  for (const row of CR.rows) {
    const qty = parseFloat(row.qty);
    if (!row.sel) { if (qty > 0 || row.nName.trim()) return fail('Pick an ingredient for every row — or clear the row.'); continue; }
    if (!(qty > 0)) return fail('Every ingredient row needs a quantity.');
    if (row.sel === '__new__') {
      const nName = row.nName.trim();
      if (!nName) return fail('Name the new ingredient, or pick one from the list.');
      let ci = S.customIngredients.find(x => x.n.toLowerCase() === nName.toLowerCase());
      if (!ci) {
        const pp = parseFloat(row.nPackPrice); const pq = parseFloat(row.nPackQty);
        ci = { id: 'ci' + Date.now().toString(36) + Math.floor(Math.random() * 99), n: nName, q: 1,
               u: row.unit.trim() || 'ct', a: row.nDept, cat: row.nDept,
               pq: pq > 0 ? pq : qty, pp: isNaN(pp) ? 0 : pp, pl: row.nPackLabel.trim() || 'pack' };
        S.customIngredients.push(ci);
      }
      ings.push(Object.assign(ing(ci.n, +(qty / serves).toFixed(3), row.unit.trim() || ci.u, ci.a, ci.pq, ci.pp, ci.pl), { cat: ci.cat || ci.a }));
    } else {
      const ci = findCatalog(row.sel);
      if (!ci) return fail('One ingredient could not be found — pick it again.');
      ings.push(Object.assign(ing(ci.n, +(qty / serves).toFixed(3), row.unit.trim() || ci.u, ci.a, ci.pq, ci.pp, ci.pl), { cat: ci.cat || ci.a }));
    }
  }
  if (!ings.length) return fail('Add at least one ingredient.');
  const cpsOverride = parseFloat(CR.cps);
  const cps = cpsOverride > 0 ? +cpsOverride.toFixed(2) : +(ings.reduce((t, i) => t + (i.pq > 0 ? i.pp * i.q / i.pq : 0), 0)).toFixed(2) || 2.5;
  const img = CR.imgUrl.trim() || CR.img || defaultPhotoFor(ings[0].n);
  S.customRecipes.push({ id: 'custom' + Date.now().toString(36), name, mealType: CR.mealType || 'dinner', img,
    time: parseInt(CR.time) || 30,
    kcal: parseInt(CR.kcal) || 550, pro: parseInt(CR.pro) || 30, carbs: parseInt(CR.carbs) || 50, fat: parseInt(CR.fat) || 22,
    cps, protein: ings[0].n.toLowerCase().split(/[^a-z]+/)[0] || 'custom',
    tags: CR.tags.slice(), diet: CR.diet.slice(), equip: CR.equip.slice(), ingredients: ings, steps: stepLines });
  CR = null; save(); toast('Recipe saved — it can now appear in plans'); goHome({ name: 'library' });
}

/* ---------- online library: TheMealDB + Forkify (both free, no keys) ---------- */
let ONLINE = { q: '', source: 'both', results: [], status: '', searched: false, detail: null, previewKey: '', mealType: 'dinner', mealTypeTouched: false };
async function fetchJSON(url, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms || 12000);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
async function searchMealDB(q) {
  const j = await fetchJSON('https://www.themealdb.com/api/json/v1/1/search.php?s=' + encodeURIComponent(q));
  return (j.meals || []).map(m => ({ src: 'mealdb', id: m.idMeal, name: m.strMeal, img: m.strMealThumb,
    sub: [m.strCategory, m.strArea].filter(Boolean).join(' · '), raw: m }));
}
async function searchForkify(q) {
  const j = await fetchJSON('https://forkify-api.herokuapp.com/api/v2/recipes?search=' + encodeURIComponent(q));
  return ((j.data && j.data.recipes) || []).map(r => ({ src: 'forkify', id: r.id, name: r.title,
    img: String(r.image_url || '').replace(/^http:\/\//, 'https://'), sub: r.publisher || '', raw: r }));
}
/* ---------- Edamam (optional, your own free key) ---------- */
/* Recipe Search API v2. Credentials live ONLY in this browser's state and
   are sent ONLY to api.edamam.com — never logged, never sent anywhere else.
   Request shape verified against Edamam's v2 documentation 2026-12-29:
   GET https://api.edamam.com/api/recipes/v2?type=public&q=..&app_id=..&
   app_key=.. with field= selectors, plus an Edamam-Account-User header
   carrying a stable per-install user id (v2 rejects requests without it).
   Edamam is a LIVE search source — nothing is harvested into the pool;
   the planner never calls it (free tier is ~10 calls/min). Nutrition in
   Edamam results is REAL source data; Edamam has no prices, so cost per
   serving still comes from the ESTIMATE heuristic when a recipe is saved. */
const EDAMAM_FIELDS = ['uri','label','image','source','url','yield','totalTime','calories','totalNutrients','ingredients','ingredientLines','mealType','dishType','dietLabels','healthLabels'];
const edamamReady = () => !!(S.edamam && S.edamam.id && S.edamam.key);
function edamamUser() {
  if (!S.edamam.user) { S.edamam.user = 'retrowhipp-' + Math.random().toString(36).slice(2, 10); save(); }
  return S.edamam.user;
}
async function edamamFetch(q, creds, mealType) {
  const c = creds || S.edamam;
  const p = new URLSearchParams({ type: 'public', q: q, app_id: c.id, app_key: c.key });
  EDAMAM_FIELDS.forEach(f => p.append('field', f));
  if (mealType) p.append('mealType', mealType);
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch('https://api.edamam.com/api/recipes/v2?' + p.toString(),
      { headers: { 'Edamam-Account-User': edamamUser() }, signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    return (j.hits || []).map(h => h.recipe).filter(Boolean);
  } finally { clearTimeout(t); }
}
function edamamResults(rs) {
  return rs.map(r => { const d = edamamDetail(r); return { src: 'edamam', id: (r.uri || r.url || r.label), name: d.name, img: d.img, sub: d.sub, detail: d }; });
}
async function searchEdamam(q) { return edamamResults(await edamamFetch(q)); }
function edamamMealGuess(r) {
  const mt = (r.mealType || []).join(' ').toLowerCase();
  const dt = (r.dishType || []).join(' ').toLowerCase();
  if (/drink|cocktail|beverage/.test(dt)) return 'drink';
  if (/dessert/.test(dt)) return 'dessert';
  if (mt.includes('breakfast')) return 'breakfast';
  if (mt.includes('lunch')) return 'lunch';
  if (mt.includes('snack') || mt.includes('teatime')) return guessMealType(r.label, '');
  return 'dinner';
}
function edamamDetail(r) {
  const servings = Math.max(1, Math.round(r.yield || 4));
  const nut = r.totalNutrients || {};
  const per = k => (nut[k] && typeof nut[k].quantity === 'number') ? Math.round(nut[k].quantity / servings) : null;
  const kcal = r.calories ? Math.round(r.calories / servings) : null;
  const nutrition = (kcal || per('PROCNT')) ? { kcal: kcal || 0, pro: per('PROCNT') || 0, carbs: per('CHOCDF') || 0, fat: per('FAT') || 0 } : null;
  return { key: 'edamam:' + (r.uri || r.url || r.label), name: r.label, img: r.image || '',
    sub: 'Edamam · ' + (r.source || ''), servings: servings,
    time: r.totalTime ? Math.round(r.totalTime) : null,
    ingredients: (r.ingredients || []).map(i => ({ qty: (typeof i.quantity === 'number' && i.quantity > 0) ? i.quantity : null,
      unit: (i.measure && i.measure !== '<unit>') ? i.measure : '', name: i.food || '', line: i.text || '' })).filter(i => i.name),
    lines: (r.ingredientLines && r.ingredientLines.length) ? r.ingredientLines : null,
    steps: null, sourceUrl: r.url || '', sourceName: r.source || 'Edamam',
    mealTypeGuess: edamamMealGuess(r), nutrition: nutrition };
}
function edamamCardHTML() {
  const has = edamamReady();
  return `<h3 class="sec">🌐 Edamam — free, optional</h3>
  <div class="card">
  <p class="muted" style="margin-top:0">Search <b>2.3M+ recipes live</b> (Edamam's own count) with <b>real nutrition</b> — from Browse online, or appended under your "Just find recipes" results. Edamam is a live search, not part of the planner pool above; save a result and it joins your recipes like any other.</p>
  <p class="muted">It needs a free Edamam key: <b>developer.edamam.com</b> → sign up → Recipe Search API → create an application → copy its <b>Application ID</b> and <b>Application Key</b> here. Your key is stored only in this browser and sent only to api.edamam.com. The app works 100% without it.</p>
  ${has ? `<p>✓ Key saved — app id ending <b>…${esc(String(S.edamam.id).slice(-4))}</b></p>
  <button class="chip" id="edTest" type="button">Test my key</button> <button class="chip" id="edRemove" type="button">Remove key</button>`
  : `<label class="flabel">Application ID</label><input type="text" id="edId" placeholder="e.g. a1b2c3d4" autocomplete="off">
     <label class="flabel">Application Key</label><input type="password" id="edKey" placeholder="your app key" autocomplete="off">
     <div style="margin-top:8px"><button class="chip" id="edSave" type="button">Save key</button> <button class="chip" id="edTest" type="button">Test my key</button></div>`}
  <p class="muted" id="edMsg"></p>
  <p class="muted"><a href="https://www.edamam.com" target="_blank" rel="noopener">Powered by Edamam</a></p></div>`;
}
function wireEdamamCard() {
  const saveBtn = document.getElementById('edSave');
  if (saveBtn) saveBtn.onclick = () => {
    const id = document.getElementById('edId').value.trim(), key = document.getElementById('edKey').value.trim();
    const msg = document.getElementById('edMsg');
    if (!id || !key) { msg.textContent = 'Paste both the Application ID and the Application Key.'; return; }
    S.edamam = { id: id, key: key, user: S.edamam.user || '' }; save();
    toast('Edamam key saved — this browser only'); viewLibrary();
  };
  const test = document.getElementById('edTest');
  if (test) test.onclick = async () => {
    const msg = document.getElementById('edMsg');
    const idEl = document.getElementById('edId'), keyEl = document.getElementById('edKey');
    const creds = edamamReady() ? null : { id: idEl ? idEl.value.trim() : '', key: keyEl ? keyEl.value.trim() : '' };
    if (creds && (!creds.id || !creds.key)) { msg.textContent = 'Paste both fields first, then test.'; return; }
    msg.textContent = 'Testing — asking Edamam for "chicken"…';
    try {
      const rs = await edamamFetch('chicken', creds);
      msg.textContent = '✓ Your key works — Edamam answered with ' + rs.length + ' recipes.' + (creds ? ' Hit "Save key" to keep it.' : '');
    } catch (e) {
      msg.textContent = '✗ Edamam didn\'t accept that (' + e.message + '). Check the ID/key pair — both must come from the same Recipe Search API application.';
    }
  };
  const rem = document.getElementById('edRemove');
  if (rem) rem.onclick = () => { S.edamam = { id: '', key: '', user: S.edamam.user || '' }; save(); toast('Edamam key removed'); viewLibrary(); };
}
function guessMealType(name, category) {
  if (category === 'Breakfast') return 'breakfast';
  if (category === 'Dessert') return 'dessert';
  const s = ((name || '') + ' ' + (category || '')).toLowerCase();
  if (/breakfast|pancake|omelette|omelet|porridge|french toast|waffle|benedict|shakshuka|granola/.test(s)) return 'breakfast';
  if (/cake|cookie|brownie|cheesecake|tiramisu|pudding|ice cream|fudge|cupcake|sorbet|gelato|flan|mousse|panna cotta|baklava/.test(s)) return 'dessert';
  if (/smoothie|lemonade|milkshake|cocktail|mojito|margarita|sangria|latte|frappe|iced tea/.test(s)) return 'drink';
  if (/salad|soup|gazpacho|sandwich|wrap|starter|chowder|bruschetta|side/.test(s)) return 'lunch';
  return 'dinner';
}
function parseQty(str) {
  if (!str) return { qty: null, unit: '' };
  const s = String(str).trim().replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4').replace(/⅓/g, ' 1/3').replace(/⅔/g, ' 2/3');
  const m = s.match(/^([\d\s\/\.]+)\s*(.*)$/);
  if (!m) return { qty: null, unit: s.slice(0, 14) };
  let qty = 0, ok = false;
  m[1].trim().split(/\s+/).forEach(tok => {
    if (!tok) return;
    if (tok.includes('/')) { const ab = tok.split('/'); const v = parseFloat(ab[0]) / parseFloat(ab[1]); if (!isNaN(v)) { qty += v; ok = true; } }
    else { const v = parseFloat(tok); if (!isNaN(v)) { qty += v; ok = true; } }
  });
  const unit = ((m[2] || '').trim().split(/[\s,]+/)[0] || '').slice(0, 12);
  return { qty: ok ? qty : null, unit };
}
function mealdbDetail(res) {
  const m = res.raw; const ings = [];
  for (let i = 1; i <= 20; i++) {
    const n = (m['strIngredient' + i] || '').trim(); if (!n) continue;
    const pq = parseQty(m['strMeasure' + i] || '');
    ings.push({ qty: pq.qty, unit: pq.unit, name: n });
  }
  const steps = String(m.strInstructions || '').split(/\r?\n+/).map(s => s.replace(/^\s*(step\s*)?\d+[\.\)]?\s*/i, '').trim()).filter(s => s.length > 2);
  return { key: 'mealdb:' + res.id, name: res.name, img: res.img, sub: 'TheMealDB · ' + res.sub, servings: 4, time: null,
           ingredients: ings, steps: steps.length ? steps : null,
           sourceUrl: m.strSource || '', sourceName: 'TheMealDB', mealTypeGuess: guessMealType(res.name, m.strCategory) };
}
function forkifyDetail(res, d) {
  return { key: 'forkify:' + res.id, name: d.title || res.name,
    img: String(d.image_url || res.img).replace(/^http:\/\//, 'https://'),
    sub: 'Forkify · ' + (d.publisher || res.sub), servings: d.servings || 4, time: d.cooking_time || null,
    ingredients: (d.ingredients || []).map(i => ({ qty: (typeof i.quantity === 'number' ? i.quantity : null), unit: i.unit || '', name: i.description || '' })),
    steps: null, sourceUrl: d.source_url || '', sourceName: d.publisher || 'the source',
    mealTypeGuess: guessMealType(res.name, '') };
}
function onlineResultsHTML() {
  if (ONLINE.status) return `<div class="empty">${esc(ONLINE.status)}</div>`;
  if (!ONLINE.searched) return '<div class="empty">Type what you are hungry for and hit Search.</div>';
  if (!ONLINE.results.length) return '<div class="empty">No matches from the online libraries. Try a shorter word — "chicken", "pasta", "soup".</div>';
  const srcName = s => s === 'mealdb' ? 'TheMealDB' : s === 'edamam' ? 'Edamam' : 'Forkify';
  return ONLINE.results.map((r, i) => `<div class="meal" data-on="${i}"><img class="thumb" src="${esc(r.img)}" alt="" loading="lazy">
    <div><b>${esc(r.name)}</b><span>${esc(r.sub)}</span></div>
    <div class="pp"><span class="tag ${r.src === 'forkify' ? '' : 'green'}">${srcName(r.src)}</span></div></div>`).join('')
    + (ONLINE.results.some(r => r.src === 'edamam') ? '<p class="muted" style="margin-top:8px"><a href="https://www.edamam.com" target="_blank" rel="noopener">Powered by Edamam</a></p>' : '');
}
function viewOnline() {
  $app.innerHTML = `${backBtnHTML('Back')}
    <h1>Browse online recipes</h1>
    <p class="step">Free libraries: TheMealDB and Forkify need nothing. Edamam (2.3M+ recipes, real nutrition) joins in when you've added your free key in the Library tab. Save one and it joins your recipes — planner, favorites, grocery list and all.</p>
    <div class="minirow"><input type="text" id="onQ" placeholder="Search — chicken, pancakes, soup…" value="${esc(ONLINE.q)}"><button class="chip" id="onGo" type="button">Search</button></div>
    <div>${[['both','All sources'],['mealdb','TheMealDB'],['forkify','Forkify'],['edamam','Edamam']].map(([v, l]) => `<button class="chip ${ONLINE.source === v ? 'on' : ''}" data-onsrc="${v}">${l}</button>`).join('')}</div>
    <div id="onResults">${onlineResultsHTML()}</div>`;
  wireBack();
  const run = async () => {
    const q = document.getElementById('onQ').value.trim(); ONLINE.q = q;
    if (!q) { ONLINE.status = 'Type something to search for first.'; ONLINE.searched = false; viewOnline(); return; }
    if (ONLINE.source === 'edamam' && !edamamReady()) {
      ONLINE.status = 'Edamam needs your free key first — add it in the Library tab (the Edamam card). TheMealDB and Forkify work without one.';
      ONLINE.searched = false; viewOnline(); return;
    }
    ONLINE.status = 'Searching the free libraries…'; ONLINE.searched = true; ONLINE.results = [];
    const box = document.getElementById('onResults'); if (box) box.innerHTML = onlineResultsHTML();
    const want = s => ONLINE.source === 'both' || ONLINE.source === s;
    const jobs = [];
    if (want('mealdb')) jobs.push(searchMealDB(q).then(rs => ({ ok: true, rs })).catch(() => ({ ok: false, rs: [] })));
    if (want('forkify')) jobs.push(searchForkify(q).then(rs => ({ ok: true, rs })).catch(() => ({ ok: false, rs: [] })));
    if (want('edamam') && edamamReady()) jobs.push(searchEdamam(q).then(rs => ({ ok: true, rs })).catch(() => ({ ok: false, rs: [] })));
    const settled = await Promise.all(jobs);
    if (view.name !== 'online') return;
    ONLINE.results = settled.reduce((t, x) => t.concat(x.rs), []).slice(0, 40);
    ONLINE.status = settled.every(x => !x.ok) ? 'The online libraries did not answer — check your connection and try again. Your saved recipes still work offline.' : '';
    viewOnline();
  };
  document.getElementById('onGo').onclick = run;
  document.getElementById('onQ').addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
  $app.querySelectorAll('[data-onsrc]').forEach(b => b.onclick = () => { ONLINE.q = document.getElementById('onQ').value; ONLINE.source = b.dataset.onsrc; viewOnline(); });
  $app.querySelectorAll('[data-on]').forEach(el => el.onclick = () => go({ name: 'onlinepreview', ix: +el.dataset.on }));
}
function viewOnlinePreview() {
  const res = ONLINE.results[view.ix];
  if (!res) { goBack(); return; }
  const key = res.src + ':' + res.id;
  if (ONLINE.previewKey !== key) { ONLINE.previewKey = key; ONLINE.detail = null; ONLINE.mealTypeTouched = false; }
  if (res.src === 'mealdb') return renderOnlinePreview(mealdbDetail(res));
  if (res.src === 'edamam') return renderOnlinePreview(res.detail);   // search already returned the full recipe — no second call
  if (ONLINE.detail && ONLINE.detail.key === key) return renderOnlinePreview(ONLINE.detail.d);
  $app.innerHTML = `${backBtnHTML('Back')}<h1>${esc(res.name)}</h1><div class="spin"></div><p style="text-align:center" class="muted">Fetching the recipe from Forkify…</p>`;
  wireBack();
  fetchJSON('https://forkify-api.herokuapp.com/api/v2/recipes/' + encodeURIComponent(res.id))
    .then(j => { ONLINE.detail = { key, d: forkifyDetail(res, (j.data && j.data.recipe) || {}) }; if (view.name === 'onlinepreview') renderOnlinePreview(ONLINE.detail.d); })
    .catch(() => { if (view.name === 'onlinepreview') { $app.innerHTML = `${backBtnHTML('Back')}<h1>${esc(res.name)}</h1><div class="empty">Forkify did not answer just now. Try again, or pick another recipe.</div>`; wireBack(); } });
}
function renderOnlinePreview(d) {
  if (!ONLINE.mealTypeTouched) ONLINE.mealType = d.mealTypeGuess;
  $app.innerHTML = `${backBtnHTML('Back')}
    <h1>${esc(d.name)}</h1><p class="step">${esc(d.sub)} · the photo stays linked from the source</p>
    <img class="heroimg" src="${esc(d.img)}" alt="${esc(d.name)}">
    ${d.nutrition ? `<div class="kv"><div><b>${d.nutrition.kcal}</b><span>kcal</span></div><div><b>${d.nutrition.pro}g</b><span>protein</span></div><div><b>${d.nutrition.carbs}g</b><span>carbs</span></div><div><b>${d.nutrition.fat}g</b><span>fat</span></div></div>
    <p class="muted">Nutrition per serving — <b>real data from Edamam</b>, not an estimate. Cost is still estimated when you save it (Edamam has no prices). <a href="https://www.edamam.com" target="_blank" rel="noopener">Powered by Edamam</a></p>` : ''}
    <div class="card"><div class="secttl">Ingredients</div><ul class="ing">
    ${d.lines ? d.lines.map(l => `<li>${esc(l)}</li>`).join('') : d.ingredients.map(i => `<li>${esc(i.name)}${i.qty ? ' — ' + fmtQty(i.qty) + (i.unit ? ' ' + esc(i.unit) : '') : ''}</li>`).join('')}</ul></div>
    ${d.steps ? `<div class="card"><div class="secttl">Steps</div><ol class="steps">${d.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>`
      : `<div class="card"><div class="secttl">Steps</div><p class="muted">This source lists ingredients only — the steps live on its own page.</p>${d.sourceUrl ? `<a class="btn small" style="text-decoration:none" href="${esc(d.sourceUrl)}" target="_blank" rel="noopener">See steps at ${esc(d.sourceName)} ↗</a>` : ''}</div>`}
    <div class="card"><div class="secttl">Add to my recipes as…</div>
    ${MEAL_DEFS.map(([id, label]) => `<button class="chip ${ONLINE.mealType === id ? 'on' : ''}" data-onmeal="${id}">${label}</button>`).join('')}
    <p class="muted">Nutrition and cost get estimated from the ingredients and labelled ${PRICEBOOK.tier}, like everywhere else in the app.</p></div>
    <button class="btn" id="onAdd">Add to my recipes</button>`;
  wireBack();
  $app.querySelectorAll('[data-onmeal]').forEach(b => b.onclick = () => { ONLINE.mealType = b.dataset.onmeal; ONLINE.mealTypeTouched = true; renderOnlinePreview(d); });
  document.getElementById('onAdd').onclick = () => { if (saveOnlineRecipe(d)) { toast('Saved — find it under Your Recipes'); goHome({ name: 'library' }); } };
}
/* Aisle guess for online ingredients that match nothing in the catalog. */
function guessAisle(name) {
  const n = ' ' + String(name).toLowerCase() + ' ';
  if (/chicken|beef|pork|bacon|sausage|ham|turkey|lamb|steak|salmon|shrimp|prawn|fish|tuna|clam|crab|meat|mince|anchov/.test(n)) return 'meat';
  if (/milk|cheese|butter|cream|yogurt|yoghurt|\begg/.test(n)) return 'dairy';
  if (/bread|bun|tortilla|muffin|bagel|pita|naan|roll/.test(n)) return 'bakery';
  if (/frozen/.test(n)) return 'frozen';
  if (/onion|garlic|tomato|potato|carrot|celery|pepper|cucumber|lettuce|spinach|parsley|cilantro|basil|mint|dill|lemon|lime|avocado|mushroom|broccoli|zucchini|ginger|chill|chili|leek|cabbage|apple|banana|berr|strawberr|radish|herb|salad|vegetable|corn|pea\b|bean sprout/.test(n)) return 'produce';
  return 'pantry';
}
const GENERIC_PACK = { meat: [1, 6.00, '1 pack (est.)'], produce: [1, 1.50, '1 ct/bunch (est.)'], dairy: [1, 2.50, '1 pack (est.)'],
                       bakery: [1, 2.50, '1 pack (est.)'], pantry: [1, 2.50, '1 pack (est.)'], frozen: [1, 2.50, '1 bag (est.)'] };
function catalogMatch(name) {
  const cat = ingredientCatalog();
  const low = String(name).toLowerCase().trim();
  const exact = cat.find(ci => ci.n.toLowerCase() === low);
  if (exact) return exact;
  const words = low.split(/[^a-z]+/).filter(w => w.length > 2);
  let best = null, bestScore = 0;
  cat.forEach(ci => {
    const cn = ci.n.toLowerCase();
    let score = words.filter(w => cn.includes(w)).length + (low.includes(cn) ? 2 : 0);
    if (score > bestScore) { bestScore = score; best = ci; }
  });
  return bestScore > 0 ? best : null;
}
/* Documented heuristic for online recipes — TheMealDB and Forkify publish no
   nutrition and no prices. Start from a per-meal-type base, nudge by the
   ingredient count and whether a meat/seafood is present. Every number this
   produces renders with the app's ESTIMATE labelling. */
function estimateNutrition(mealType, ings) {
  const base = { breakfast: { kcal: 430, pro: 16, carbs: 48, fat: 18, cps: 1.90, time: 20 },
                 lunch:     { kcal: 560, pro: 26, carbs: 52, fat: 24, cps: 2.70, time: 25 },
                 dinner:    { kcal: 650, pro: 34, carbs: 58, fat: 28, cps: 3.50, time: 35 },
                 dessert:   { kcal: 420, pro: 5,  carbs: 55, fat: 20, cps: 1.60, time: 30 },
                 drink:     { kcal: 160, pro: 1,  carbs: 22, fat: 1,  cps: 1.30, time: 8 } }[mealType]
               || { kcal: 600, pro: 28, carbs: 55, fat: 25, cps: 3.00, time: 30 };
  const n = ings.length;
  const meaty = ings.some(i => i.a === 'meat');
  const proteinIng = ings.find(i => i.a === 'meat') || ings[0];
  return { kcal: Math.max(60, Math.min(950, Math.round(base.kcal + (n - 6) * 12 + (meaty ? 40 : 0)))),
           pro: base.pro + (meaty ? 8 : 0), carbs: base.carbs, fat: base.fat,
           cps: +(base.cps + n * 0.12 + (meaty ? 0.80 : 0)).toFixed(2), time: base.time,
           protein: proteinIng ? proteinIng.n.toLowerCase().split(/[^a-z]+/)[0] : 'mixed' };
}
function saveOnlineRecipe(d) {
  const servings = Math.max(1, d.servings || 4);
  const ings = d.ingredients.filter(i => i.name && i.name.trim()).map(i => {
    const per = (i.qty && i.qty > 0 ? i.qty : 0.25) / servings;
    const hit = catalogMatch(i.name);
    if (hit) return Object.assign(ing(hit.n, +per.toFixed(3), i.unit || hit.u, hit.a, hit.pq, hit.pp, hit.pl), { cat: hit.cat || hit.a });
    const aisle = guessAisle(i.name);
    const gp = GENERIC_PACK[aisle];
    const nm = i.name.trim().replace(/^\w/, c => c.toUpperCase());
    return Object.assign(ing(nm, +per.toFixed(3), i.unit || 'ct', aisle, gp[0], gp[1], gp[2]), { cat: aisle });
  });
  if (!ings.length) { toast('No ingredients to save from that one'); return null; }
  const est = estimateNutrition(ONLINE.mealType, ings);
  const nut = d.nutrition || null;   // Edamam saves carry REAL nutrition; only the cost stays estimated
  const r = { id: 'online' + Date.now().toString(36), name: d.name, img: d.img, mealType: ONLINE.mealType,
    time: d.time || est.time, kcal: nut ? nut.kcal : est.kcal, pro: nut ? nut.pro : est.pro,
    carbs: nut ? nut.carbs : est.carbs, fat: nut ? nut.fat : est.fat, cps: est.cps,
    protein: est.protein, tags: [], diet: [], equip: [], ingredients: ings,
    steps: (d.steps && d.steps.length) ? d.steps : ['Full steps are at the source — open the source link on this recipe.'],
    est: true, nutReal: !!nut, sourceUrl: d.sourceUrl || '', sourceName: d.sourceName || '' };
  S.customRecipes.push(r); save();
  return r;
}

/* ---------- tabs + boot ---------- */
$tabs.innerHTML = [['plan','📅','Plan'], ['grocery','🛒','List'], ['insights','📊','Insights'], ['library','📚','Library']]
  .map(([v, ic, l]) => `<button data-view="${v}"><span class="ic">${ic}</span>${l}</button>`).join('');
$tabs.querySelectorAll('button').forEach(b => b.onclick = () => {
  if (b.dataset.view === 'grocery') { const p = currentPlan(); goHome(p ? { name: 'grocery', planId: p.id } : { name: 'grocery' }); }
  else goHome({ name: b.dataset.view });
});
if (S.prefs) goHome({ name: 'plan' }); else { view = { name: 'boot' }; render(); }
loadLibrary();
