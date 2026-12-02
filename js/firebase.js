
import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";

import {
    getAuth
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";

import {
    getFirestore
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

import {
    getStorage
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-storage.js";

import {
    getAnalytics
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-analytics.js";

import {
    getMessaging,
    getToken,
    onMessage,
    isSupported
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging.js";

// Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyDm9QdeXwUWSJ334eg5bQrmJjPriDDuZK8",
    authDomain: "oud-platform-613fe.firebaseapp.com",
    projectId: "oud-platform-613fe",
    storageBucket: "oud-platform-613fe.firebasestorage.app",
    messagingSenderId: "778856044796",
    appId: "1:778856044796:web:15d94bc2b3e9b3b6525f79",
    measurementId: "G-WMZVY9QTL9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Firebase services
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
const analytics = getAnalytics(app);

// VAPID public key
const VAPID_KEY =
    "BNJf4vb3gnPj8xtg1orI0-T0RL1Z4S7R0zItvBK3pze9CBHna22eBGb9hPpsKuFTst7Jr6SFUTQnLdy6QUS7TwQ";

// Check Firebase Messaging support safely
const messagingPromise = isSupported()
    .then((supported) => {
        return supported ? getMessaging(app) : null;
    })
    .catch((error) => {
        console.warn("Firebase Messaging unavailable:", error);
        return null;
    });

// Request permission and obtain FCM token
async function enableOudNotifications() {

    if (!("Notification" in window)) {
        throw new Error("Notifications are not supported by this browser.");
    }

    if (!("serviceWorker" in navigator)) {
        throw new Error("Service workers are not supported.");
    }

    const permission = await Notification.requestPermission();

    if (permission !== "granted") {
        throw new Error("Notification permission was not granted.");
    }

    const messaging = await messagingPromise;

    if (!messaging) {
        throw new Error("Firebase Messaging is not supported.");
    }

    // Use the existing OUD Service Worker
    const registration = await navigator.serviceWorker.register("/sw.js");

    await navigator.serviceWorker.ready;

    const token = await getToken(messaging, {
        vapidKey: VAPID_KEY,
        serviceWorkerRegistration: registration
    });

    if (!token) {
        throw new Error("Could not obtain an FCM token.");
    }

    return token;
}

// Listen for foreground notifications
async function listenToOudNotifications(callback) {

    const messaging = await messagingPromise;

    if (!messaging) {
        return null;
    }

    return onMessage(messaging, callback);
}

// Export Firebase services
export {
    app,
    auth,
    db,
    storage,
    analytics,
    messagingPromise,
    enableOudNotifications,
    listenToOudNotifications
};
