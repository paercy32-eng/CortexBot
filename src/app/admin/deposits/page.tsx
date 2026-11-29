'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/utils/supabase/client';
import { useRouter } from 'next/navigation';

export default function AdminDeposits() {
  const [deposits, setDeposits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  
  const supabase = createClient();
  const router = useRouter();

  const fetchDeposits = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('pending_deposits')
      .select(`
        *,
        profiles (
          full_name,
          phone,
          referred_by
        )
      `)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });

    if (data) setDeposits(data);
    setLoading(false);
  };

  useEffect(() => {
    const checkAdmin = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return router.push('/login');
      
      const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      if (profile?.role !== 'admin') return router.push('/');

      fetchDeposits();
    };
    checkAdmin();
  }, [router, supabase]);

  const handleApprove = async (deposit: any) => {
    if (!confirm(`Approve deposit of ${Number(deposit.amount_usd).toLocaleString()} UGX for ${deposit.profiles?.phone}?`)) return;
    setProcessing(deposit.id);

    try {
      const depositAmount = Number(deposit.amount_usd);

      // 1. Mark deposit as success
      const { error: depError } = await supabase
        .from('pending_deposits')
        .update({ status: 'success' })
        .eq('id', deposit.id);

      if (depError) throw depError;

      // 2. Fetch current profile to add balance
      const { data: profile } = await supabase
        .from('profiles')
        .select('balance_usd, total_deposited')
        .eq('id', deposit.user_id)
        .single();
      
      const currentBalance = Number(profile?.balance_usd || 0);
      const currentTotal = Number(profile?.total_deposited || 0);

      // 3. Credit the user (Deposit goes ONLY to Wallet)
      await supabase.from('profiles').update({
        balance_usd: currentBalance + depositAmount,
        total_deposited: currentTotal + depositAmount
      }).eq('id', deposit.user_id);

      // 4. Log the transaction in user's history
      await supabase.from('transactions').insert({
        user_id: deposit.user_id,
        type: 'DEPOSIT',
        amount_usd: depositAmount,
        status: 'completed'
      });

      // 🚨 5. REFERRAL COMMISSION LOGIC
      if (deposit.profiles?.referred_by) {
        const commissionAmount = depositAmount * 0.20; // 20% Commission
        
        // Fetch referrer's current balance
        const { data: referrer } = await supabase
          .from('profiles')
          .select('balance_usd, withdrawable_balance')
          .eq('id', deposit.profiles.referred_by)
          .single();

        if (referrer) {
          // Add commission to BOTH Wallet and Withdrawable
          await supabase.from('profiles').update({
            balance_usd: Number(referrer.balance_usd || 0) + commissionAmount,
            withdrawable_balance: Number(referrer.withdrawable_balance || 0) + commissionAmount
          }).eq('id', deposit.profiles.referred_by);

          // Log the commission in referrer's history
          await supabase.from('transactions').insert({
            user_id: deposit.profiles.referred_by,
            type: 'COMMISSION',
            amount_usd: commissionAmount,
            status: 'completed'
          });
        }
      }

      alert('Deposit approved, user credited, and referrer commissioned!');
      fetchDeposits(); 

    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (deposit: any) => {
    if (!confirm(`Are you sure you want to reject this deposit?`)) return;
    setProcessing(deposit.id);

    try {
      const { error: reqError } = await supabase
        .from('pending_deposits')
        .update({ status: 'failed' })
        .eq('id', deposit.id);

      if (reqError) throw reqError;
      
      alert('Deposit marked as failed.');
      fetchDeposits(); 

    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setProcessing(null);
    }
  };

  if (loading) return <div style={{ color: '#D4AF37', padding: '50px', textAlign: 'center', backgroundColor: '#0a0a0a', minHeight: '100vh' }}>Loading Deposits...</div>;

  return (
    <div style={{ backgroundColor: '#0a0a0a', minHeight: '100vh', color: 'white', padding: '20px 15px', paddingBottom: '40px' }}>
      
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '20px' }}>
        <button onClick={() => router.push('/admin')} style={{ background: 'none', border: 'none', color: '#D4AF37', cursor: 'pointer', marginRight: '15px' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </button>
        <h1 style={{ fontFamily: 'Playfair Display, serif', fontSize: '1.5rem', color: '#D4AF37', margin: 0 }}>Pending Deposits</h1>
      </div>

      {deposits.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px', backgroundColor: '#111', borderRadius: '12px', border: '1px dashed #333' }}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="1.5" style={{ marginBottom: '15px' }}>
             <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
          </svg>
          <p style={{ color: '#888', margin: 0 }}>No pending deposits.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          {deposits.map((dep) => {
            const displayName = dep.profiles?.full_name || 'No Name';
            const displayPhone = dep.profiles?.phone || 'No Phone';

            return (
              <div key={dep.id} style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '15px' }}>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px' }}>
                  <div>
                    <h3 style={{ margin: '0 0 5px 0', fontSize: '1.1rem', color: '#fff' }}>{displayName}</h3>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: '#D4AF37', fontWeight: 'bold', fontFamily: 'monospace' }}>
                      {displayPhone}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ margin: '0 0 5px 0', fontSize: '0.75rem', color: '#888' }}>Requested On</p>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: '#ccc' }}>
                      {new Date(dep.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>

                <div style={{ backgroundColor: '#0a0a0a', borderRadius: '8px', padding: '15px', marginBottom: '15px', border: '1px dashed #333' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem', color: '#D4AF37', fontWeight: 'bold' }}>
                    <span>DEPOSIT AMOUNT:</span>
                    <span>{Number(dep.amount_usd).toLocaleString()} UGX</span>
                  </div>
                  <p style={{ margin: '8px 0 0 0', fontSize: '0.75rem', color: '#666', fontFamily: 'monospace' }}>Ref: {dep.txid}</p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <button 
                    onClick={() => handleApprove(dep)}
                    disabled={processing === dep.id}
                    style={{ padding: '12px', borderRadius: '8px', border: 'none', backgroundColor: '#D4AF37', color: '#000', fontWeight: 'bold', cursor: processing === dep.id ? 'not-allowed' : 'pointer', opacity: processing === dep.id ? 0.5 : 1 }}
                  >
                    {processing === dep.id ? 'Processing...' : 'Approve'}
                  </button>
                  
                  <button 
                    onClick={() => handleReject(dep)}
                    disabled={processing === dep.id}
                    style={{ padding: '12px', borderRadius: '8px', border: '1px solid #ff4444', backgroundColor: 'transparent', color: '#ff4444', fontWeight: 'bold', cursor: processing === dep.id ? 'not-allowed' : 'pointer', opacity: processing === dep.id ? 0.5 : 1 }}
                  >
                    {processing === dep.id ? 'Processing...' : 'Reject'}
                  </button>
                </div>

              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}