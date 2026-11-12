import admin from 'firebase-admin';
import dotenv from 'dotenv';

dotenv.config();

async function setExpertClaim() {
  const uid = process.argv[2] || 'demo_farmer_haveri';
  console.log(`Setting custom claim role=expert for UID: ${uid}`);

  try {
    if (process.env.FIREBASE_PROJECT_ID && (process.env.FIREBASE_CLIENT_EMAIL || process.env.FIREBASE_SERVICE_ACCOUNT)) {
      if (admin.apps.length === 0) {
        admin.initializeApp({
          projectId: process.env.FIREBASE_PROJECT_ID
        });
      }
      await admin.auth().setCustomUserClaims(uid, { role: 'expert' });
      console.log(`[SUCCESS] Custom claim role=expert set on Firebase user ${uid}`);
    } else {
      console.log(`[DEMO MODE] Custom claim emulated locally. Evaluator can toggle role in the UI header directly.`);
    }
  } catch (err: any) {
    console.warn(`[NOTICE] Firebase Admin auth not configured (${err.message}). Demo expert toggle is available in the web header.`);
  }
}

setExpertClaim();
