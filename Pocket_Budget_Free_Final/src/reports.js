import {sql} from './db.js';import {DEFAULT_BUDGETS,calculateBudget} from './budget.js';
import webpush from 'web-push';
const tz='America/Phoenix';
export function localDay(d=new Date()){const p=new Intl.DateTimeFormat('en-US',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);const x=Object.fromEntries(p.map(y=>[y.type,y.value]));return `${x.year}-${x.month}-${x.day}`}
export function localMonth(d=new Date()){return localDay(d).slice(0,7)}
export async function getSnapshot(month=localMonth(),day=localDay()){
 const [b,t,p,items,sub]=await Promise.all([
 sql('SELECT category,amount_cents FROM category_budgets'),
 sql('SELECT id,account_id,date::text,merchant,amount_cents,pending,category,category_locked,excluded,financed_plan_id,bank_category FROM transactions WHERE date >= $1::date AND date < ($1::date + interval \'1 month\') ORDER BY date DESC, merchant ASC',[month+'-01']),
 sql("SELECT id::text,merchant,total_cents,months,first_month::text,category,card_payment_included,status FROM installment_plans WHERE status='active'"),
 sql('SELECT institution_name,last_sync,last_error FROM plaid_items ORDER BY institution_name'),
 sql('SELECT account_id,name,mask FROM accounts ORDER BY name')]);
 const budgets=Object.keys(DEFAULT_BUDGETS).reduce((o,k)=>({...o,[k]:Math.round(DEFAULT_BUDGETS[k]*100)}),{});for(const x of b.rows)budgets[x.category]=x.amount_cents;
 let categories=calculateBudget(t.rows,budgets,p.rows,month);
 // A monthly cash-flow plan reserves the contracted two-car payment amount, even if a payment is due next month.
 categories=categories.map(c=>c.category==='Car Payments'?{...c,reserved_cents:Math.max(0,c.budget_cents-c.spent_cents),projected_cents:Math.max(c.spent_cents,c.budget_cents)}:{...c,reserved_cents:0,projected_cents:c.spent_cents});
 const totalBudget=categories.reduce((s,c)=>s+c.budget_cents,0),totalSpent=categories.reduce((s,c)=>s+c.spent_cents,0),totalProjected=categories.reduce((s,c)=>s+c.projected_cents,0);
 const today=t.rows.filter(x=>x.date===day&&!x.excluded&&x.amount_cents>0&&!x.financed_plan_id);
 const pending=t.rows.filter(x=>x.pending&&!x.excluded&&x.amount_cents>0&&!x.financed_plan_id);
 return {month,day,income_cents:560000,total_budget_cents:totalBudget,total_spent_cents:totalSpent,total_projected_cents:totalProjected,remaining_cents:totalBudget-totalProjected,categories,transactions:t.rows,today,pending,plans:p.rows,bank_status:items.rows,accounts:sub.rows,generated_at:new Date().toISOString()};
}
export async function nightlyReport(){const day=localDay();const snapshot=await getSnapshot(day.slice(0,7),day);const {transactions,plans,accounts,...safe}=snapshot;await sql('INSERT INTO daily_reports(date,data) VALUES($1,$2) ON CONFLICT(date) DO UPDATE SET data=$2,created_at=now()',[day,JSON.stringify(safe)]);
 const todayTotal=snapshot.today.reduce((s,x)=>s+x.amount_cents,0);const over=snapshot.categories.filter(c=>c.projected_cents>c.budget_cents).map(c=>`${c.category} $${((c.projected_cents-c.budget_cents)/100).toFixed(2)} over`);
 const body=`${snapshot.today.length} purchases · $${(todayTotal/100).toFixed(2)} today. ${over.length?over.slice(0,2).join('; '):'All category targets on track.'}`;
 if(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY&&process.env.VAPID_SUBJECT){webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);const subs=(await sql('SELECT endpoint,body FROM push_subscriptions')).rows;for(const s of subs)try{await webpush.sendNotification(s.body,JSON.stringify({title:'Pocket Budget · 10 PM',body,url:'/'}))}catch(e){if([404,410].includes(e.statusCode))await sql('DELETE FROM push_subscriptions WHERE endpoint=$1',[s.endpoint]);else console.error('Web push error',e.statusCode)}}return {day,todayTotal,push_enabled:!!process.env.VAPID_PRIVATE_KEY}}
