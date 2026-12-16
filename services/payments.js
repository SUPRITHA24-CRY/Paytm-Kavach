const crypto = require('node:crypto');

function getPaymentGatewayStatus() {
  const configured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  return {
    gateway: configured ? 'razorpay_test' : 'simulation',
    liveTestMode: configured,
    keyId: configured ? process.env.RAZORPAY_KEY_ID : null,
    label: configured ? 'Razorpay Test Mode' : 'Payment Simulation Mode (No Razorpay keys)'
  };
}

async function createGatewayOrder({ amountInr, receipt, notes = {} }) {
  const status = getPaymentGatewayStatus();
  const amountPaise = Math.round(Number(amountInr) * 100);

  if (status.liveTestMode) {
    const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${auth}`
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: String(receipt).slice(0, 40),
        notes
      })
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Razorpay order failed (${resp.status}): ${errText.slice(0, 200)}`);
    }
    const order = await resp.json();
    return {
      gateway: 'razorpay_test',
      gatewayOrderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID
    };
  }

  return {
    gateway: 'simulation',
    gatewayOrderId: `order_sim_${crypto.randomBytes(5).toString('hex')}`,
    amountPaise,
    currency: 'INR',
    keyId: null
  };
}

function verifyGatewaySignature({ gateway, orderId, paymentId, signature }) {
  if (gateway === 'simulation') {
    return { verified: Boolean(orderId && paymentId), mode: 'simulation' };
  }
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !orderId || !paymentId || !signature) {
    return { verified: false, mode: 'razorpay_test' };
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  return { verified: ok, mode: 'razorpay_test' };
}

function simulatePartnerIssuanceVerification({ orderId, productId, amountInr }) {
  // Represents synchronous/async handshake with partner insurer before issuing policy
  const valid = Boolean(orderId && productId && Number(amountInr) > 0);
  return {
    partnerVerified: valid,
    partnerVerificationRef: `PARTNER-VER-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    note: valid
      ? 'Partner insurer confirmed payment receipt & issued policy reference (Demo/Test Mode).'
      : 'Partner verification failed: invalid order or amount.'
  };
}

module.exports = {
  getPaymentGatewayStatus,
  createGatewayOrder,
  verifyGatewaySignature,
  simulatePartnerIssuanceVerification
};
