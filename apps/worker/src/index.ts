import * as crypto from 'crypto';
import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6381';
const queues = [
  'whatsapp.outbound',
  'care.adherence_nudge',
  'settlements',
  'sms.otp',
  'care.incentive',
];

type Job = { payload: Record<string, unknown>; at: string };

async function sendWhatsApp(payload: Record<string, unknown>) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const waId = String(payload.waId ?? '');
  const text = String(payload.text ?? payload.template ?? '');
  if (!token || !phoneId || !waId) {
    console.log('[worker:whatsapp:dry-run]', JSON.stringify(payload));
    return;
  }
  const res = await fetch(
    `https://graph.facebook.com/v19.0/${phoneId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: waId.replace(/^\+/, ''),
        type: 'text',
        text: { body: text },
      }),
    },
  );
  if (!res.ok) {
    console.error('[worker:whatsapp:error]', await res.text());
  } else {
    console.log('[worker:whatsapp:sent]', waId);
  }
}

async function sendSms(payload: Record<string, unknown>) {
  // MSG91 / Twilio hook
  console.log('[worker:sms]', JSON.stringify({
    phone: payload.phone,
    // never log OTP in production logs long-term; masked here
    code: payload.code ? '******' : undefined,
  }));
}

async function processJob(queue: string, job: Job) {
  switch (queue) {
    case 'whatsapp.outbound':
      await sendWhatsApp(job.payload);
      break;
    case 'sms.otp':
      await sendSms(job.payload);
      break;
    case 'care.adherence_nudge':
      await sendWhatsApp({
        waId: job.payload.waId,
        text: `AarogyaOne reminder: ${job.payload.title ?? 'Please complete your care task.'}`,
        ...job.payload,
      });
      break;
    case 'settlements':
      console.log('[worker:settlements]', JSON.stringify(job.payload));
      break;
    case 'care.incentive':
      console.log('[worker:incentive]', JSON.stringify(job.payload));
      break;
    default:
      console.log(`[worker:${queue}]`, JSON.stringify(job.payload));
  }
}

async function processQueue(redis: Redis, queue: string) {
  const key = `queue:${queue}`;
  const item = await redis.rpop(key);
  if (!item) return false;
  const parsed = JSON.parse(item) as Job;
  await processJob(queue, parsed);
  return true;
}

async function main() {
  const redis = new Redis(REDIS_URL, { maxRetriesPerRequest: null });
  console.log(`AarogyaOne worker ${crypto.randomBytes(3).toString('hex')}`);
  console.log(`Connected to ${REDIS_URL}`);
  console.log(`Queues: ${queues.join(', ')}`);

  setInterval(async () => {
    try {
      for (const q of queues) {
        let worked = true;
        while (worked) {
          worked = await processQueue(redis, q);
        }
      }
    } catch (err) {
      console.error('[worker] poll error', err);
    }
  }, 1500);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
