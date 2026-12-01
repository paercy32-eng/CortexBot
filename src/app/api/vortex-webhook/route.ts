import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@/utils/supabase/server';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signatureHeader = request.headers.get('X-Vortex-Signature');

    if (!signatureHeader) {
      return NextResponse.json({ error: 'Missing signature' }, { status: 401 });
    }

    const secret = process.env.VORTEX_WEBHOOK_SECRET!;
    const parts = Object.fromEntries(signatureHeader.split(',').map((p) => p.split('=')));
    
    if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) {
      return NextResponse.json({ error: 'Timestamp too old' }, { status: 401 });
    }

    const expected = crypto.createHmac('sha256', secret).update(parts.t + '.' + rawBody).digest('hex');
    const a = Buffer.from(expected), b = Buffer.from(parts.v1 || '');
    
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const body = JSON.parse(rawBody);
    console.log('VORTEX Webhook Received:', body.event);

    if (body.event === 'collection.successful' || body.event === 'collection.failed') {
      const transaction = body.data;
      const searchReference = transaction.reference;
      
      const supabase = await createClient();
      const newStatus = body.event === 'collection.successful' ? 'success' : 'failed';

      await supabase.from('pending_deposits').update({ status: newStatus }).eq('txid', searchReference);
    }

    return new NextResponse(null, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
  }
}