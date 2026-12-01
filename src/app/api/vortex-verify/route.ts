import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const reference = searchParams.get('reference');

    if (!reference) {
      return NextResponse.json({ ok: false, error: 'Reference is required' }, { status: 400 });
    }

    const response = await fetch(`https://vortex-pay.onrender.com/v1/collections/${reference}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${process.env.VORTEX_API_KEY}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json({ ok: false, error: data.error?.message || 'Failed to verify' }, { status: response.status });
    }

    if (data.status === 'successful') {
      const supabase = await createClient();
      await supabase.from('pending_deposits').update({ status: 'success' }).eq('txid', data.reference);
    }

    return NextResponse.json({ ok: true, status: data.status });

  } catch (error) {
    return NextResponse.json({ ok: false, error: 'Internal Server Error' }, { status: 500 });
  }
}