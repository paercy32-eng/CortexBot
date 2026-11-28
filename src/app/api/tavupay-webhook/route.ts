import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@/utils/supabase/server';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('X-TAVUPAY-Signature');

    if (!signature) return NextResponse.json({ error: 'Missing signature' }, { status: 401 });

    const secret = process.env.TAVUPAY_API_SECRET!;
    const expectedSignature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    if (signature !== expectedSignature) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const body = JSON.parse(rawBody);
    console.log('TavuPay Webhook Received:', body.event);

    if (
      body.event === 'collection.success' || body.event === 'collection.failed' ||
      body.event === 'payment.successful' || body.event === 'payment.failed'
    ) {
      const transaction = body.data;
      const status = transaction.transactionStatus || transaction.status;
      const searchReference = transaction.transactionSystemId || transaction.reference;
      const supabase = await createClient();

      // Only update the status. Do NOT credit the user.
      if (status === 'SUCCEEDED' || status === 'successful' || body.event === 'payment.successful') {
        await supabase.from('pending_deposits').update({ status: 'success' }).eq('txid', searchReference);
      } else {
        await supabase.from('pending_deposits').update({ status: 'failed' }).eq('txid', searchReference);
      }
    }

    return new NextResponse(null, { status: 202 });
  } catch (error) {
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
  }
}