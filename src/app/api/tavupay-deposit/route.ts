import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { phone, amount, orderId, description } = body;

    if (!phone || !amount) {
      return NextResponse.json(
        { ok: false, error: 'Phone and amount are required' },
        { status: 400 }
      );
    }

    const baseAmount = Math.round(Number(amount));
    if (!Number.isFinite(baseAmount) || baseAmount < 15000) {
      return NextResponse.json(
        { ok: false, error: 'Minimum amount is 15000 UGX' },
        { status: 400 }
      );
    }

    // Normalize phone: digits only, then force 256XXXXXXXXX
    let formattedPhone = String(phone).replace(/\D/g, '');
    if (formattedPhone.startsWith('0')) {
      formattedPhone = '256' + formattedPhone.substring(1);
    } else if (formattedPhone.length === 9) {
      formattedPhone = '256' + formattedPhone;
    }

    if (!/^256\d{9}$/.test(formattedPhone)) {
      return NextResponse.json(
        { ok: false, error: 'Invalid phone number' },
        { status: 400 }
      );
    }

    console.log('TAVUPAY SENDING TO:', formattedPhone, 'AMOUNT:', baseAmount);

    // Tavupay adds its own 2% fee on top, so send the base amount only
    const response = await fetch('https://api.tavupay.lat/v1/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': process.env.TAVUPAY_API_KEY!,
        'X-API-Secret': process.env.TAVUPAY_API_SECRET!,
      },
      body: JSON.stringify({
        type: 'collection',
        phone: formattedPhone,
        amount: baseAmount,
        idempotencyKey: orderId || `order-${Date.now()}`,
        description: description || 'Wallet Deposit',
      }),
    });

    const data = await response.json();
    console.log('TAVUPAY RESPONSE:', JSON.stringify(data));

    if (!response.ok || data.ok === false) {
      return NextResponse.json(
        { ok: false, error: data.error || data.message || 'Payment request failed' },
        { status: response.ok ? 400 : response.status }
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('TAVUPAY DEPOSIT ERROR:', error);
    return NextResponse.json(
      { ok: false, error: 'Internal Server Error' },
      { status: 500 }
    );
  }
}