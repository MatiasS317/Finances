import {createHash,timingSafeEqual} from 'node:crypto';
import {decodeProtectedHeader,jwtVerify,importJWK} from 'jose';
import {sql,pool} from './db.js';
import {decrypt,encrypt} from './security.js';
import {categorize,isInternalMovement,amountDollarsToCents} from './budget.js';
const hosts={sandbox:'https://sandbox.plaid.com',development:'https://development.plaid.com',production:'https://production.plaid.com'};
export async function plaid(path,data){const base=hosts[process.env.PLAID_ENV||'sandbox'];if(!base)throw Error('Invalid PLAID_ENV');const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:process.env.PLAID_CLIENT_ID,secret:process.env.PLAID_SECRET,...data})});const json=await response.json();if(!response.ok)throw Object.assign(Error(json.error_message||`Plaid ${response.status}`),{code:json.error_code});return json}
export async function linkToken(){return (await plaid('/link/token/create',{client_name:'Pocket Budget',language:'en',country_codes:['US'],user:{client_user_id:'pocket-budget-owner'},products:['transactions'],webhook:`${process.env.APP_ORIGIN}/api/plaid/webhook`,...(process.env.PLAID_REDIRECT_URI?{redirect_uri:process.env.PLAID_REDIRECT_URI}:{})})).link_token}
export async function exchangeToken(public_token){const x=await plaid('/item/public_token/exchange',{public_token});const details=await plaid('/item/get',{access_token:x.access_token});await sql('INSERT INTO plaid_items(item_id, encrypted_access_token,institution_name) VALUES($1,$2,$3) ON CONFLICT(item_id) DO UPDATE SET encrypted_access_token=$2', [x.item_id,encrypt(x.access_token),details.item?.institution_id||'Bank']);return x.item_id}
async function applyUpdate(client,itemId,page){
 const ids=[...page.added,...page.modified].map(t=>t.transaction_id);
 const existing=new Map();if(ids.length){const found=await client.query('SELECT id,category,category_locked,excluded,financed_plan_id FROM transactions WHERE id=ANY($1)',[ids]);for(const r of found.rows)existing.set(r.id,r)}
 const rules=(await client.query('SELECT merchant_normalized,category FROM category_rules')).rows;
 for(const t of [...page.added,...page.modified]){
   const merchant=t.merchant_name||t.name||'Unknown';const norm=merchant.trim().toLowerCase();const rule=rules.find(r=>norm.includes(r.merchant_normalized));let old=existing.get(t.transaction_id);if(!old&&t.pending_transaction_id){const prev=await client.query('SELECT id,category,category_locked,excluded,financed_plan_id FROM transactions WHERE id=$1',[t.pending_transaction_id]);if(prev.rowCount)old=prev.rows[0]}
   const bankCat=t.personal_finance_category?.primary||'';const excluded=isInternalMovement(merchant,bankCat)||t.amount<0;const category=old?.category_locked?old.category:(rule?.category||categorize(merchant,bankCat));
   await client.query(`INSERT INTO transactions(id,item_id,account_id,date,merchant,amount_cents,pending,bank_category,category,category_locked,excluded,pending_transaction_id,financed_plan_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
    ON CONFLICT(id) DO UPDATE SET account_id=$3,date=$4,merchant=$5,amount_cents=$6,pending=$7,bank_category=$8,
    category=CASE WHEN transactions.category_locked THEN transactions.category ELSE $9 END,
    excluded=$11,pending_transaction_id=$12,updated_at=now()`,
   [t.transaction_id,itemId,t.account_id,t.date,merchant,amountDollarsToCents(t.amount),!!t.pending,bankCat,category,!!old?.category_locked,excluded,t.pending_transaction_id||null,old?.financed_plan_id||null]);
   if(t.pending_transaction_id)await client.query('DELETE FROM transactions WHERE id=$1 AND id<>$2',[t.pending_transaction_id,t.transaction_id]);
 }
 for(const id of page.removed.map(x=>x.transaction_id))await client.query('DELETE FROM transactions WHERE id=$1',[id]);
}
export async function syncItem(itemId){
 const row=(await sql('SELECT * FROM plaid_items WHERE item_id=$1',[itemId])).rows[0];if(!row)return;
 const token=decrypt(row.encrypted_access_token),startCursor=row.cursor||undefined;
 try{
   const acc=await plaid('/accounts/get',{access_token:token});for(const a of acc.accounts||[])await sql(`INSERT INTO accounts(account_id,item_id,name,mask,type,subtype) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT(account_id) DO UPDATE SET name=$3,mask=$4,type=$5,subtype=$6,updated_at=now()`,[a.account_id,itemId,a.name,a.mask,a.type,a.subtype]);
   for(let attempt=0;attempt<3;attempt++){
     const pages=[];let cursor=startCursor,next;
     try{do{const p=await plaid('/transactions/sync',{access_token:token,...(cursor?{cursor}:{}) ,count:100});pages.push(p);next=p.next_cursor;cursor=next}while(pages.at(-1)?.has_more)}catch(err){if(err.code==='TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION'&&attempt<2)continue;throw err}
     const client=await pool.connect();try{await client.query('BEGIN');for(const p of pages)await applyUpdate(client,itemId,p);await client.query('UPDATE plaid_items SET cursor=$2,last_sync=now(),last_error=NULL WHERE item_id=$1',[itemId,next]);await client.query('COMMIT')}catch(err){await client.query('ROLLBACK');throw err}finally{client.release()}return;
   }
 }catch(err){await sql('UPDATE plaid_items SET last_error=$2 WHERE item_id=$1',[itemId,`${err.code||'ERROR'}: ${err.message}`.slice(0,250)]);throw err}
}
export async function syncAll(){const items=(await sql('SELECT item_id FROM plaid_items')).rows;const errors=[];for(const item of items){try{await syncItem(item.item_id)}catch(e){errors.push({item:item.item_id,error:e.message})}}return errors}
const keyCache=new Map();
export async function verifyPlaidWebhook(raw,header){if(!header||raw.length>65536)throw Error('Missing signature or oversized webhook');const h=decodeProtectedHeader(header);if(h.alg!=='ES256'||!h.kid)throw Error('Invalid webhook header');let publicKey=keyCache.get(h.kid);if(!publicKey){const data=await plaid('/webhook_verification_key/get',{key_id:h.kid});publicKey=await importJWK(data.key,'ES256');keyCache.set(h.kid,publicKey)}const {payload}=await jwtVerify(header,publicKey,{algorithms:['ES256'],clockTolerance:30});if(!payload.iat||Math.abs(Date.now()/1000-payload.iat)>300)throw Error('Expired webhook');const hash=createHash('sha256').update(raw).digest('hex');const a=Buffer.from(hash),b=Buffer.from(payload.request_body_sha256||'');if(a.length!==b.length||!timingSafeEqual(a,b))throw Error('Webhook body mismatch');return JSON.parse(raw.toString('utf8'))}
