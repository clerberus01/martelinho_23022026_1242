import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import cron from 'node-cron';

const app = express();
app.use(cors());
app.use(
  express.json({
    limit: '2mb',
    verify: (req, res, buf) => {
      req.rawBody = buf.toString('utf8');
    }
  })
);

const PAGBANK_BASE_URL = process.env.PAGBANK_BASE_URL || 'https://api.pagseguro.com';
const PAGBANK_TOKEN = process.env.PAGBANK_TOKEN;
const PAGBANK_WEBHOOK_SECRET = process.env.PAGBANK_WEBHOOK_SECRET;
const PAGBANK_WEBHOOK_HEADER = (process.env.PAGBANK_WEBHOOK_HEADER || 'x-pagbank-signature').toLowerCase();
const ONESIGNAL_APP_ID = process.env.ONESIGNAL_APP_ID;
const ONESIGNAL_REST_API_KEY = process.env.ONESIGNAL_REST_API_KEY;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseAdmin =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false }
      })
    : null;

const finalizeExpiredAds = async () => {
  if (!supabaseAdmin) return;
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from('ads')
    .select('id')
    .eq('status', 'active')
    .lte('end_time', now);
  if (error || !data || data.length === 0) return;
  const ids = data.map((a) => a.id);
  await supabaseAdmin
    .from('ads')
    .update({ status: 'ended', updated_at: now })
    .in('id', ids);
};

const pagbankFetch = async (path, options = {}) => {
  if (!PAGBANK_TOKEN) throw new Error('PAGBANK_TOKEN nao configurada');
  const url = `${PAGBANK_BASE_URL}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${PAGBANK_TOKEN}`,
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error_messages?.[0]?.description || `PagBank erro ${res.status}`;
    throw new Error(message);
  }
  return data;
};

const persistPaymentSupabase = async (payment, userId, adId) => {
  if (!supabaseAdmin) return;
  const payload = {
    id: payment.id,
    ...(userId ? { user_id: userId } : {}),
    ...(adId ? { ad_id: adId } : {}),
    type: payment.type,
    status: payment.status,
    value: payment.value,
    external_reference: payment.externalReference,
    raw: payment,
    updated_at: new Date().toISOString()
  };
  await supabaseAdmin.from('payments').upsert(payload, { onConflict: 'id' });
};

const saveCardSupabase = async (card) => {
  if (!supabaseAdmin) return;
  await supabaseAdmin.from('saved_cards').upsert(card, { onConflict: 'card_token' });
};

const listCardsSupabase = async (userId) => {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin
    .from('saved_cards')
    .select('card_token, brand, last_digits, payment_type, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  return data || [];
};

const logPaymentEventSupabase = async (event) => {
  if (!supabaseAdmin) return;
  await supabaseAdmin.from('payment_events').insert(event);
};

const isWebhookSignatureValid = (req) => {
  if (!PAGBANK_WEBHOOK_SECRET) return true;
  const signature = req.headers[PAGBANK_WEBHOOK_HEADER];
  if (!signature || !req.rawBody) return false;
  const expected = crypto
    .createHmac('sha256', PAGBANK_WEBHOOK_SECRET)
    .update(req.rawBody)
    .digest('hex');
  return String(signature).trim() === expected;
};

const isDuplicateEvent = async (paymentId, status, eventId, eventName) => {
  if (!supabaseAdmin) return false;
  const { data } = await supabaseAdmin
    .from('payment_events')
    .select('id')
    .eq('payment_id', paymentId)
    .eq('status', status || null)
    .eq('event', eventName || null)
    .limit(1);
  return (data || []).length > 0 && !eventId;
};

const creditWallet = async (userId, amount) => {
  if (!supabaseAdmin || !userId || !amount) return;
  const { data, error } = await supabaseAdmin
    .from('wallets')
    .select('user_id, balance')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return;
  const current = data?.balance || 0;
  const next = current + amount;
  await supabaseAdmin
    .from('wallets')
    .upsert({ user_id: userId, balance: next, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
};

app.post('/api/pagbank/checkout', async (req, res) => {
  try {
    const { referenceId, customer, item } = req.body || {};
    if (!referenceId || !customer?.name || !customer?.taxId || !item?.amount) {
      return res.status(400).json({ error: 'Dados incompletos.' });
    }

    const totalAmount = Number(item.amount) + Number(item.feeAmount || 0);

    const checkoutResp = await pagbankFetch('/checkouts', {
      method: 'POST',
      body: JSON.stringify({
        reference_id: referenceId,
        customer: {
          name: customer.name,
          email: customer.email,
          tax_id: customer.taxId
        },
        items: [
          {
            reference_id: referenceId,
            name: item.name,
            quantity: 1,
            unit_amount: Math.round(totalAmount * 100)
          }
        ],
        additional_amount: 0
      })
    });

    const paymentUrl =
      checkoutResp?.links?.find((l) => l.rel === 'PAY')?.href ||
      checkoutResp?.links?.find((l) => l.rel === 'SELF')?.href;

    await persistPaymentSupabase(
      {
        id: checkoutResp.id,
        type: 'PAGBANK_CHECKOUT',
        status: checkoutResp.status,
        value: totalAmount,
        externalReference: referenceId,
        createdAt: checkoutResp.created_at
      },
      customer.taxId,
      referenceId
    );

    res.json({
      id: checkoutResp.id,
      status: checkoutResp.status,
      createdAt: checkoutResp.created_at,
      paymentUrl
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Erro ao criar checkout.' });
  }
});

app.post('/api/pagbank/pix', async (req, res) => {
  try {
    const { referenceId, customer, item } = req.body || {};
    if (!referenceId || !customer?.name || !customer?.taxId || !item?.amount) {
      return res.status(400).json({ error: 'Dados incompletos.' });
    }

    const totalAmount = Number(item.amount) + Number(item.feeAmount || 0);
    const orderResp = await pagbankFetch('/orders', {
      method: 'POST',
      body: JSON.stringify({
        reference_id: referenceId,
        customer: {
          name: customer.name,
          email: customer.email,
          tax_id: customer.taxId
        },
        items: [
          {
            reference_id: referenceId,
            name: item.name,
            quantity: 1,
            unit_amount: Math.round(totalAmount * 100)
          }
        ],
        qr_codes: [
          {
            amount: { value: Math.round(totalAmount * 100) }
          }
        ]
      })
    });

    const qr = orderResp?.qr_codes?.[0];
    const base64Link = qr?.links?.find((l) => l.rel === 'QRCODE.BASE64')?.href;
    let base64 = '';
    if (base64Link) {
      const base64Res = await fetch(base64Link, {
        headers: { Authorization: `Bearer ${PAGBANK_TOKEN}` }
      });
      base64 = await base64Res.text();
    }

    await persistPaymentSupabase(
      {
        id: orderResp.id,
        type: 'PIX',
        status: orderResp.status,
        value: totalAmount,
        externalReference: referenceId,
        createdAt: orderResp.created_at
      },
      customer.taxId,
      referenceId
    );

    res.json({
      id: orderResp.id,
      status: orderResp.status,
      text: qr?.text,
      base64,
      expirationDate: qr?.expiration_date
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Erro ao gerar PIX.' });
  }
});

app.post('/api/pagbank/order-card', async (req, res) => {
  try {
    const { referenceId, customer, item, card, paymentType, saveCard } = req.body || {};
    if (!referenceId || !customer?.name || !customer?.taxId || !item?.amount || !card?.number) {
      return res.status(400).json({ error: 'Dados incompletos.' });
    }

    const totalAmount = Number(item.amount) + Number(item.feeAmount || 0);
    const type = paymentType === 'DEBIT' ? 'DEBIT_CARD' : 'CREDIT_CARD';

    const orderResp = await pagbankFetch('/orders', {
      method: 'POST',
      body: JSON.stringify({
        reference_id: referenceId,
        customer: {
          name: customer.name,
          email: customer.email,
          tax_id: customer.taxId
        },
        items: [
          {
            reference_id: referenceId,
            name: item.name,
            quantity: 1,
            unit_amount: Math.round(totalAmount * 100)
          }
        ],
        charges: [
          {
            reference_id: referenceId,
            description: item.name,
            amount: {
              value: Math.round(totalAmount * 100),
              currency: 'BRL'
            },
            payment_method: {
              type,
              installments: type === 'CREDIT_CARD' ? 1 : undefined,
              capture: true,
              card: {
                number: card.number,
                exp_month: card.expMonth,
                exp_year: card.expYear,
                security_code: card.cvv,
                holder: {
                  name: customer.name,
                  tax_id: customer.taxId
                },
                store: Boolean(saveCard)
              }
            }
          }
        ]
      })
    });

    const charge = orderResp?.charges?.[0];
    const cardData = charge?.payment_method?.card;
    const cardToken = cardData?.id;

    await persistPaymentSupabase(
      {
        id: orderResp.id,
        type: type,
        status: charge?.status || orderResp.status,
        value: totalAmount,
        externalReference: referenceId,
        createdAt: orderResp.created_at
      },
      customer.taxId,
      referenceId
    );

    if (saveCard && cardToken) {
      await saveCardSupabase({
        user_id: customer.taxId,
        card_token: cardToken,
        brand: cardData?.brand || null,
        last_digits: cardData?.last_digits || null,
        payment_type: type,
        lgpd_consent_at: new Date().toISOString()
      });
    }

    res.json({
      id: orderResp.id,
      status: charge?.status || orderResp.status,
      cardToken,
      brand: cardData?.brand,
      lastDigits: cardData?.last_digits
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Erro ao criar pagamento.' });
  }
});

app.post('/api/pagbank/order-token', async (req, res) => {
  try {
    const { referenceId, customer, item, cardToken, paymentType, securityCode } = req.body || {};
    if (!referenceId || !customer?.name || !customer?.taxId || !item?.amount || !cardToken) {
      return res.status(400).json({ error: 'Dados incompletos.' });
    }

    const totalAmount = Number(item.amount) + Number(item.feeAmount || 0);
    const type = paymentType === 'DEBIT' ? 'DEBIT_CARD' : 'CREDIT_CARD';

    const orderResp = await pagbankFetch('/orders', {
      method: 'POST',
      body: JSON.stringify({
        reference_id: referenceId,
        customer: {
          name: customer.name,
          email: customer.email,
          tax_id: customer.taxId
        },
        items: [
          {
            reference_id: referenceId,
            name: item.name,
            quantity: 1,
            unit_amount: Math.round(totalAmount * 100)
          }
        ],
        charges: [
          {
            reference_id: referenceId,
            description: item.name,
            amount: {
              value: Math.round(totalAmount * 100),
              currency: 'BRL'
            },
            payment_method: {
              type,
              installments: type === 'CREDIT_CARD' ? 1 : undefined,
              capture: true,
              card: {
                id: cardToken,
                security_code: securityCode || '000',
                holder: {
                  name: customer.name,
                  tax_id: customer.taxId
                },
                store: true
              }
            }
          }
        ]
      })
    });

    const charge = orderResp?.charges?.[0];
    await persistPaymentSupabase(
      {
        id: orderResp.id,
        type: type,
        status: charge?.status || orderResp.status,
        value: totalAmount,
        externalReference: referenceId,
        createdAt: orderResp.created_at
      },
      customer.taxId,
      referenceId
    );

    res.json({
      id: orderResp.id,
      status: charge?.status || orderResp.status
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Erro ao cobrar cartao salvo.' });
  }
});

app.get('/api/pagbank/cards/:userId', async (req, res) => {
  try {
    const cards = await listCardsSupabase(req.params.userId);
    res.json({ cards });
  } catch {
    res.status(500).json({ error: 'Erro ao listar cartoes.' });
  }
});

app.post('/api/pagbank/webhook', async (req, res) => {
  if (!isWebhookSignatureValid(req)) {
    return res.status(401).json({ error: 'Assinatura invalida.' });
  }
  const body = req.body || {};
  try {
    const paymentId = body?.data?.id || body?.id;
    const status = body?.data?.status || body?.status || body?.event;
    const eventName = body?.event || 'WEBHOOK';
    const eventId = body?.id || body?.data?.id;
    if (paymentId && (await isDuplicateEvent(paymentId, status, eventId, eventName))) {
      return res.status(200).json({ received: true, duplicate: true });
    }
    const paid =
      status === 'PAID' ||
      status === 'AUTHORIZED' ||
      status === 'AVAILABLE' ||
      status === 'RECEIVED' ||
      status === 'CONFIRMED';
    if (paymentId && supabaseAdmin) {
      await supabaseAdmin
        .from('payments')
        .update({
          status,
          raw: body,
          updated_at: new Date().toISOString()
        })
        .eq('id', paymentId);
      await logPaymentEventSupabase({
        payment_id: paymentId,
        event: eventName,
        status,
        raw: body
      });
      if (paid) {
        const userId = body?.data?.customer?.tax_id || body?.data?.customer?.taxId || body?.data?.customer?.id || body?.data?.customer;
        const totalCents = body?.data?.charges?.[0]?.amount?.value || body?.data?.amount?.value;
        const amount = totalCents ? Number(totalCents) / 100 : 0;
        await creditWallet(userId, amount);
      }
    }
  } catch {
    // ignore
  }
  res.status(200).json({ received: true });
});

const port = process.env.PORT || 4177;
app.listen(port, () => {
  console.log(`PagBank server on :${port}`);
});

app.post('/api/onesignal/notify', async (req, res) => {
  try {
    if (!ONESIGNAL_APP_ID || !ONESIGNAL_REST_API_KEY) {
      return res.status(400).json({ error: 'OneSignal nao configurado.' });
    }
    const { playerIds, title, message } = req.body || {};
    if (!playerIds || !title || !message) {
      return res.status(400).json({ error: 'Dados incompletos.' });
    }
    const resp = await fetch('https://onesignal.com/api/v1/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${ONESIGNAL_REST_API_KEY}`
      },
      body: JSON.stringify({
        app_id: ONESIGNAL_APP_ID,
        include_player_ids: playerIds,
        headings: { en: title },
        contents: { en: message }
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return res.status(resp.status).json({ error: data?.errors || 'Erro OneSignal' });
    }
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Erro OneSignal' });
  }
});

if (supabaseAdmin) {
  cron.schedule('*/1 * * * *', () => {
    finalizeExpiredAds();
  });
}
