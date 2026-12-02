
// Firebase Messaging Service Worker

importScripts(
  "https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js"
);

importScripts(
  "https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js"
);

// Firebase configuration
firebase.initializeApp({
  apiKey: "AIzaSyDm9QdeXwUWSJ334eg5bQrmJjPriDDuZK8",
  authDomain: "oud-platform-613fe.firebaseapp.com",
  projectId: "oud-platform-613fe",
  storageBucket: "oud-platform-613fe.firebasestorage.app",
  messagingSenderId: "778856044796",
  appId: "1:778856044796:web:15d94bc2b3e9b3b6525f79",
  measurementId: "G-WMZVY9QTL9"
});

// Initialize Firebase Messaging
const messaging = firebase.messaging();

// Handle background notifications
messaging.onBackgroundMessage((payload) => {
  console.log(
    "[OUD] Background message received:",
    payload
  );

  const title =
    payload.notification?.title ||
    payload.data?.title ||
    "منصة عُضد";

  const options = {
    body:
      payload.notification?.body ||
      payload.data?.body ||
      "لديك إشعار جديد",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: {
      url: payload.data?.url || "/"
    }
  };

  return self.registration.showNotification(
    title,
    options
  );
});

// Open the related page when notification is clicked
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const url = event.notification.data?.url || "/";

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          return client.navigate(url).then(() => client.focus());
        }
      }

      return clients.openWindow(url);
    })
  );
});
