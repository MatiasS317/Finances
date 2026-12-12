import pg from 'pg';
import {readFile} from 'node:fs/promises';
export const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.DB_SSL==='true'?{rejectUnauthorized:true}:false,max:6});
export const sql=(q,args=[])=>pool.query(q,args);
export async function migrate(){const schema=await readFile(new URL('../sql/schema.sql',import.meta.url),'utf8');await pool.query(schema)}
