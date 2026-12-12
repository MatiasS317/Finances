const origin=process.env.APP_ORIGIN,secret=process.env.CRON_SECRET;if(!origin||!secret)throw Error('APP_ORIGIN and CRON_SECRET required');
const response=await fetch(`${origin}/internal/nightly`,{method:'POST',headers:{'x-cron-secret':secret,'origin':origin}});if(!response.ok)throw Error(`Nightly job failed: ${response.status} ${await response.text()}`);console.log(await response.json());
