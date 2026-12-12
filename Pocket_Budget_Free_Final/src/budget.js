export const DEFAULT_BUDGETS={
 'Housing & Utilities':2100,'Groceries':700,'Restaurants & Treats':150,'Shopping':100,
 'Household & Misc':75,'Fuel, Charging & Parking':150,'Car Payments':1268.16,
 'Car Insurance':300,'Tennis & Fitness':110,'Pet Care':80,'Entertainment':50,
 'Subscriptions':80,'Vehicle Fees':35,'Health':60,'Other':75
};
export function categorize(name='',bankCategory=''){
 const n=name.toLowerCase(),b=bankCategory.toLowerCase();
 if(/cb\s*(?:&|and)\s*cb|corbett|frost gelato|starbucks|restaurant|cafe|coffee/.test(n))return 'Restaurants & Treats';
 if(/amazon prime|icloud|chatgpt|openai|google subscription/.test(n))return 'Subscriptions';
 if(/costco gas|orange charg|supercharg|car wash|fuel/.test(n))return 'Fuel, Charging & Parking';
 if(/hsl|rent\b|xfinity|tucson electric|\btep\b|us mobile|assurant renters/.test(n))return 'Housing & Utilities';
 if(/tesla payment|subaru|auto loan|wells fargo auto/.test(n))return 'Car Payments';
 if(/costco|walmart|trader joe|whole foods|bashas|safeway/.test(n))return 'Groceries';
 if(/geico|progressive/.test(n))return 'Car Insurance';
 if(/reffkin|tennis|gym/.test(n))return 'Tennis & Fitness';
 if(/banfield|petco|petsmart/.test(n))return 'Pet Care';
 if(/arizona mvd|vehicle registration/.test(n))return 'Vehicle Fees';
 if(/dollar tree|lowe|home depot/.test(n))return 'Household & Misc';
 if(/amc|cinema|theatre/.test(n))return 'Entertainment';
 if(/walgreens|pharmacy/.test(n))return 'Health';
 if(/\bapple\b/.test(n)&&!/apple store/.test(n))return 'Subscriptions';
 if(b==='groceries')return 'Groceries';if(b==='dining_drinks')return 'Restaurants & Treats';
 if(b==='pets')return 'Pet Care';if(b==='transportation')return 'Fuel, Charging & Parking';
 if(b==='shopping')return 'Shopping';if(b==='health_wellness')return 'Health';
 if(b==='entertainment')return 'Entertainment';return 'Shopping';
}
export function isInternalMovement(name='',pfc=''){
 const n=name.toLowerCase(),p=pfc.toLowerCase();
 return p==='transfers'||p==='income'||/credit card payment|card payment|payment thank you|direct deposit|salary|payroll|transfer between|zelle.*from|atm cash deposit/.test(n);
}
export function amountDollarsToCents(a){const n=Number(a);if(!Number.isFinite(n))throw Error('Invalid amount');return Math.round(n*100)}
export function installmentForMonth(plan, month){if(plan.status==='cancelled')return 0;const start=plan.first_month.slice(0,7);const [sy,sm]=start.split('-').map(Number),[y,m]=month.split('-').map(Number);const i=(y-sy)*12+m-sm;if(i<0||i>=plan.months)return 0;const per=Math.floor(plan.total_cents/plan.months),remainder=plan.total_cents-per*plan.months;return per+(i<remainder?1:0)}
export function calculateBudget(rows,budgets,plans,month){const byCat=Object.fromEntries(Object.keys(budgets).map(x=>[x,0]));for(const t of rows){if(t.date.slice(0,7)!==month||t.excluded||t.amount_cents<=0||t.financed_plan_id)continue;byCat[t.category]=(byCat[t.category]||0)+t.amount_cents;}for(const p of plans){if(p.card_payment_included)continue;byCat[p.category]=(byCat[p.category]||0)+installmentForMonth(p,month)};return Object.entries(budgets).map(([category,amount])=>({category,budget_cents:amount,spent_cents:byCat[category]||0,remaining_cents:amount-(byCat[category]||0)}))}
