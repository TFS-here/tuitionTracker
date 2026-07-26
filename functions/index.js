const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');
const emailjs = require('@emailjs/nodejs');

admin.initializeApp();
const db = admin.firestore();

// Set these with:
//   firebase functions:secrets:set EMAILJS_SERVICE_ID
//   firebase functions:secrets:set EMAILJS_TEMPLATE_ID
//   firebase functions:secrets:set EMAILJS_PUBLIC_KEY
//   firebase functions:secrets:set EMAILJS_PRIVATE_KEY
const EMAILJS_SERVICE_ID = defineSecret('EMAILJS_SERVICE_ID');
const EMAILJS_TEMPLATE_ID = defineSecret('EMAILJS_TEMPLATE_ID');
const EMAILJS_PUBLIC_KEY = defineSecret('EMAILJS_PUBLIC_KEY');
const EMAILJS_PRIVATE_KEY = defineSecret('EMAILJS_PRIVATE_KEY');

const OTP_TTL_MS = 10 * 60 * 1000; // code valid for 10 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60s between sends, protects the EmailJS quota
const MAX_ATTEMPTS = 5;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000)); // always 6 digits
}

// ---------------------------------------------------------------------------
// requestOtp({ email }) -> { success: true }
// Generates a code, stores it (server-side only — the otpRequests collection
// is locked to all client access in firestore.rules, so this is the only
// writer), and emails it via EmailJS.
// ---------------------------------------------------------------------------
exports.requestOtp = onCall(
  { secrets: [EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY] },
  async (request) => {
    const email = normalizeEmail(request.data?.email);
    if (!isValidEmail(email)) {
      throw new HttpsError('invalid-argument', 'Enter a valid email address.');
    }

    const otpRef = db.collection('otpRequests').doc(email);
    const existing = await otpRef.get();

    if (existing.exists) {
      const age = Date.now() - existing.data().createdAt;
      if (age < RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - age) / 1000);
        throw new HttpsError(
          'resource-exhausted',
          `Please wait ${waitSeconds}s before requesting another code.`
        );
      }
    }

    const code = generateCode();
    const now = Date.now();

    await otpRef.set({
      code,
      createdAt: now,
      expiresAt: now + OTP_TTL_MS,
      attempts: 0,
    });

    try {
      await emailjs.send(
        EMAILJS_SERVICE_ID.value(),
        EMAILJS_TEMPLATE_ID.value(),
        { to_email: email, otp_code: code, app_name: 'Tuition Tracker' },
        { publicKey: EMAILJS_PUBLIC_KEY.value(), privateKey: EMAILJS_PRIVATE_KEY.value() }
      );
    } catch (error) {
      // Don't leave a phantom cooldown-blocking doc behind a failed send.
      await otpRef.delete();
      console.error('EmailJS send failed', error);
      throw new HttpsError('internal', "Couldn't send the code — try again in a moment.");
    }

    return { success: true };
  }
);

// ---------------------------------------------------------------------------
// verifyOtp({ email, code }) -> { token }
// Checks the code server-side, then mints a real Firebase Auth custom token.
// This is the ONLY place a signed session gets created — it requires the
// Admin SDK, which is why this can't happen on the client no matter which
// email-sending approach is used.
// ---------------------------------------------------------------------------
exports.verifyOtp = onCall(async (request) => {
  const email = normalizeEmail(request.data?.email);
  const code = String(request.data?.code || '').trim();

  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    throw new HttpsError('invalid-argument', 'Enter the 6-digit code.');
  }

  const otpRef = db.collection('otpRequests').doc(email);
  const snap = await otpRef.get();

  if (!snap.exists) {
    throw new HttpsError('not-found', 'No pending code for this email — request a new one.');
  }

  const data = snap.data();

  if (Date.now() > data.expiresAt) {
    await otpRef.delete();
    throw new HttpsError('deadline-exceeded', 'That code expired — request a new one.');
  }

  if (data.attempts >= MAX_ATTEMPTS) {
    await otpRef.delete();
    throw new HttpsError('resource-exhausted', 'Too many incorrect attempts — request a new code.');
  }

  if (data.code !== code) {
    await otpRef.update({ attempts: admin.firestore.FieldValue.increment(1) });
    throw new HttpsError('invalid-argument', 'That code is incorrect.');
  }

  // Correct — burn the code immediately so it can't be replayed.
  await otpRef.delete();

  let userRecord;
  try {
    userRecord = await admin.auth().getUserByEmail(email);
  } catch (error) {
    if (error.code === 'auth/user-not-found') {
      // Same flow handles both login and signup — a new email just becomes
      // a new account the first time it successfully verifies.
      userRecord = await admin.auth().createUser({ email, emailVerified: true });
    } else {
      throw error;
    }
  }

  const token = await admin.auth().createCustomToken(userRecord.uid);
  return { token };
});
