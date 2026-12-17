// Firebase project settings. These values are not secret:
// access is protected by Google login + Firestore rules.
export const firebaseConfig = {
  apiKey: "AIzaSyDL0AyRCSDB7dzbqpa3ytU9Wztmr1BxEmk",
  authDomain: "encounter-creator.firebaseapp.com",
  projectId: "encounter-creator",
  storageBucket: "encounter-creator.firebasestorage.app",
  messagingSenderId: "176123202917",
  appId: "1:176123202917:web:9d86250bb75bb629f7e58c"
};

// Your Firebase user UID – only this account sees requests and can approve friends.
export const adminUid = "J311miXTpKOKgi61fAwGVS0RItj2";

// Optional push notification for new requests via the free ntfy app (https://ntfy.sh).
// Pick a long, random channel name, subscribe to it in the ntfy app, and paste it here.
// Leave empty ("") to turn notifications off.
export const ntfyTopic = "";
