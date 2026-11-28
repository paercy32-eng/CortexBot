import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { phone, amount, orderId, description } = body;

    if (!phone || !amount) {
      return NextResponse.json({ ok: false, error: 'Phone and amount are required' }, { status: 400 });
    }

    if (amount < 500) {
      return NextResponse.json({ ok: false, error: 'Minimum amount is 500 UGX' }, { status: 400 });
    }

    // 🚨 FORMAT PHONE NUMBER FOR TAVUPAY (e.g., 0771234567 -> 256771234567)
    let formattedPhone = phone.trim();
    if (formattedPhone.startsWith('0')) {
      formattedPhone = '256' + formattedPhone.substring(1);
    } else if (!formattedPhone.startsWith('256') && !formattedPhone.startsWith('+256')) {
      if (formattedPhone.length === 9) {
        formattedPhone = '256' + formattedPhone;
      }
    }
    formattedPhone = formattedPhone.replace('+', '');

    // CALCULATE TAVUPAY FEE (2%) TO CHARGE THE USER
    const baseAmount = Number(amount);
    const fee = baseAmount * 0.02;
    const totalToCharge = baseAmount + fee;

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
        amount: totalToCharge, 
        idempotencyKey: orderId || `order-${Date.now()}`,
        description: description || 'Wallet Deposit',
      }),
    });

    const data = await response.json();
    
    // 🚨 THIS WILL PRINT TAVUPAY'S EXACT RESPONSE IN VERCEL LOGS
    console.log("TAVUPAY RESPONSE:", JSON.stringify(data)); 

    if (!response.ok) {
      return NextResponse.json({ ok: false, error: data.error || data.message || 'Failed' }, { status: response.status });
    }

    return NextResponse.json(data);

  } catch (error) {
    return NextResponse.json({ ok: false, error: 'Internal Server Error' }, { status: 500 });
  }
}