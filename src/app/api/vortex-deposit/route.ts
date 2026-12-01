import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { phone, amount, orderId, description } = body;

    if (!phone || !amount) {
      return NextResponse.json({ ok: false, error: 'Phone and amount are required' }, { status: 400 });
    }

    const baseAmount = Number(amount);
    if (baseAmount < 500) {
      return NextResponse.json({ ok: false, error: 'Minimum amount is 500 UGX' }, { status: 400 });
    }

    const feePercentage = 0.045;
    const totalToCharge = Math.ceil(baseAmount / (1 - feePercentage));

    let formattedPhone = phone.trim();
    if (formattedPhone.startsWith('0')) {
      formattedPhone = '256' + formattedPhone.substring(1);
    } else if (!formattedPhone.startsWith('256') && !formattedPhone.startsWith('+256')) {
      if (formattedPhone.length === 9) {
        formattedPhone = '256' + formattedPhone;
      }
    }
    formattedPhone = formattedPhone.replace('+', '');

    const response = await fetch('https://vortex-pay.onrender.com/v1/collections', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.VORTEX_API_KEY}`,
        'Idempotency-Key': orderId || `order-${Date.now()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: totalToCharge,
        phone: formattedPhone,
        reference: orderId || `ref-${Date.now()}`,
        description: description || 'Wallet Deposit',
      }),
    });

    const data = await response.json();
    console.log("VORTEX RESPONSE:", JSON.stringify(data));

    if (!response.ok) {
      return NextResponse.json({ ok: false, error: data.error?.message || 'Failed to initiate payment' }, { status: response.status });
    }

    return NextResponse.json({ ok: true, reference: data.id });

  } catch (error) {
    return NextResponse.json({ ok: false, error: 'Internal Server Error' }, { status: 500 });
  }
}