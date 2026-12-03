
// Service worker لتطبيق منصة عُضد
// مسؤول عن صفحة عدم الاتصال وإشعارات Firebase.

// ================================
// 1. Firebase Messaging
// ================================

importScripts(
    "https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js"
);

importScripts(
    "https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js"
);

firebase.initializeApp({
    apiKey: "AIzaSyDm9QdeXwUWSJ334eg5bQrmJjPriDDuZK8",
    authDomain: "oud-platform-613fe.firebaseapp.com",
    projectId: "oud-platform-613fe",
    storageBucket: "oud-platform-613fe.firebasestorage.app",
    messagingSenderId: "778856044796",
    appId: "1:778856044796:web:15d94bc2b3e9b3b6525f79",
    measurementId: "G-WMZVY9QTL9"
});

const messaging = firebase.messaging();

// استقبال الإشعارات عندما يكون التطبيق في الخلفية.
messaging.onBackgroundMessage((payload) => {

    const title =
        payload.data?.title || "منصة عُضد";

    const options = {
        body:
            payload.data?.body || "تم نشر حملة تطوعية جديدة",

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

// فتح الصفحة المرتبطة بالإشعار عند الضغط عليه.
self.addEventListener("notificationclick", (event) => {

    event.notification.close();

    const targetUrl = new URL(
        event.notification.data?.url || "/",
        self.location.origin
    ).href;

    event.waitUntil((async () => {

        const windowClients = await clients.matchAll({
            type: "window",
            includeUncontrolled: true
        });

        for (const client of windowClients) {

            if (new URL(client.url).origin === self.location.origin) {

                await client.navigate(targetUrl);
                return client.focus();
            }
        }

        return clients.openWindow(targetUrl);

    })());
});

// ================================
// 2. Offline page
// ================================

const CACHE_NAME = "oud-offline-v2";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", event => {

    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache =>
                cache.add(
                    new Request(OFFLINE_URL, {
                        cache: "reload"
                    })
                )
            )
            .then(() => self.skipWaiting())
    );

});

self.addEventListener("activate", event => {

    event.waitUntil((async () => {

        const names = await caches.keys();

        await Promise.all(
            names
                .filter(name =>
                    name.startsWith("oud-") &&
                    name !== CACHE_NAME
                )
                .map(name => caches.delete(name))
        );

        if (self.registration.navigationPreload) {
            await self.registration.navigationPreload.enable();
        }

        await self.clients.claim();

    })());

});

self.addEventListener("fetch", event => {

    if (event.request.mode !== "navigate") {
        return;
    }

    if (
        new URL(event.request.url)
            .pathname.startsWith("/__/")
    ) {
        return;
    }

    event.respondWith((async () => {

        try {

            const preloaded = await event.preloadResponse;

            return preloaded || await fetch(event.request);

        } catch (error) {

            const cache = await caches.open(CACHE_NAME);

            const offlinePage = await cache.match(OFFLINE_URL);

            return offlinePage || Response.error();

        }

    })());

});
