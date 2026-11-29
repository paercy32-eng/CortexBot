import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const reference = searchParams.get('reference');

    if (!reference) {
      return NextResponse.json(
        { ok: false, error: 'Reference is required' },
        { status: 400 }
      );
    }

    const response = await fetch(
      `https://api.tavupay.lat/v1/payments?reference=${encodeURIComponent(reference)}`,
      {
        method: 'GET',
        headers: {
          'X-API-Key': process.env.TAVUPAY_API_KEY!,
          'X-API-Secret': process.env.TAVUPAY_API_SECRET!,
        },
      }
    );

    const data = await response.json();
    console.log('TAVUPAY VERIFY:', JSON.stringify(data));

    if (!response.ok) {
      return NextResponse.json(
        { ok: false, error: data.error || 'Failed to verify' },
        { status: response.status }
      );
    }

    const status = String(data.status || '').toLowerCase();
    const successStates = ['successful', 'succeeded', 'success', 'completed', 'paid'];
    const failedStates = ['failed', 'expired', 'cancelled', 'canceled', 'rejected'];

    let newStatus: 'success' | 'failed' | null = null;
    if (successStates.includes(status)) newStatus = 'success';
    else if (failedStates.includes(status)) newStatus = 'failed';

    // Does NOT credit the user. Only updates the deposit status.
    if (newStatus) {
      const supabase = await createClient();
      const { data: updated, error: updateError } = await supabase
        .from('pending_deposits')
        .update({ status: newStatus })
        .eq('txid', reference)
        .eq('status', 'pending')
        .select();

      if (updateError) {
        console.error('Failed to update status:', updateError);
      } else if (!updated || updated.length === 0) {
        console.warn('No pending deposit updated for reference:', reference);
      }
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('Verify Route Error:', error);
    return NextResponse.json(
      { ok: false, error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}