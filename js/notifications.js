/* =====================================================
   منصة عُضد — إشعارات الحملات الجديدة (جهة المتصفح)
   -----------------------------------------------------
   - يعرض زر "فعّل إشعارات الحملات الجديدة" للزائر.
   - بعد الموافقة يحفظ رمز الجهاز (FCM token) في
     المجموعة pushTokens، مرتبطًا بالحساب إن وُجد.
   - إشعار الحملة يرسله الخادم (Cloud Function
     notifyNewCampaign) عند نشر حملة جديدة.
   - إذا كانت المنصة مفتوحة لحظة النشر، يظهر الإشعار
     كبطاقة صغيرة داخل الصفحة.
===================================================== */

import { app, auth, db } from "./firebase.js";

import {
    getMessaging,
    getToken,
    onMessage,
    isSupported
}
from "https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging.js";

import {
    doc,
    setDoc,
    serverTimestamp
}
from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

import {
    onAuthStateChanged
}
from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";


/* =====================================================
   مفتاح Web Push العام (VAPID)
   -----------------------------------------------------
   Firebase Console ← Project settings ← Cloud Messaging
   ← Web Push certificates ← Generate key pair
   ثم انسخ قيمة "Key pair" والصقها بين علامتي التنصيص.
   هذا المفتاح عام وليس سرًّا.
===================================================== */

const VAPID_KEY =
    "BNJf4vb3gnPj8xtg1orI0-T0RL1Z4S7R0zItvBK3pze9CBHna22eBGb9hPpsKuFTst7Jr6SFUTQnLdy6QUS7TwQ";


const SW_URL = "/firebase-messaging-sw.js";

const SW_SCOPE = "/firebase-cloud-messaging-push-scope";

const SAVED_KEY = "oud-push-saved";

const DISMISSED_KEY = "oud-push-dismissed";

// إعادة حفظ الرمز كل 7 أيام حتى يبقى "حيًّا" في قاعدة البيانات
const RESAVE_EVERY_MS = 7 * 24 * 60 * 60 * 1000;

// إعادة إظهار زر التفعيل بعد 14 يومًا من إخفائه
const DISMISS_FOR_MS = 14 * 24 * 60 * 60 * 1000;


let messaging = null;

let swRegistration = null;

let started = false;

let syncing = false;


/* =====================================================
   نقطة البداية
===================================================== */

export async function initCampaignNotifications() {

    if (started) return;

    started = true;

    try {

        if (
            !("Notification" in window) ||
            !("serviceWorker" in navigator) ||
            !(await isSupported())
        ) {
            return;
        }

    } catch (error) {

        return;

    }


    if (!VAPID_KEY) {

        console.warn(
            "[عضد] أضف مفتاح VAPID في js/notifications.js لتفعيل إشعارات الحملات."
        );

        return;

    }


    messaging = getMessaging(app);

    injectStyles();

    onMessage(messaging, showForegroundNotice);


    if (Notification.permission === "granted") {

        startTokenSync();

        return;

    }


    if (
        Notification.permission === "default" &&
        !wasDismissed()
    ) {

        showEnableButton();

    }

}


/* =====================================================
   حفظ رمز الجهاز
===================================================== */

async function getDeviceToken() {

    if (!swRegistration) {

        swRegistration =
            await navigator.serviceWorker.register(
                SW_URL,
                { scope: SW_SCOPE }
            );

    }


    return getToken(messaging, {
        vapidKey: VAPID_KEY,
        serviceWorkerRegistration: swRegistration
    });

}


async function saveToken() {

    const token = await getDeviceToken();

    if (!token) return null;


    const userId =
        auth.currentUser
        ? auth.currentUser.uid
        : null;

    const savedKey = `${token}|${userId || "guest"}`;

    const saved = readStorage(SAVED_KEY);


    // لا داعي للكتابة إذا لم يتغير شيء منذ أقل من 7 أيام
    if (
        saved &&
        saved.key === savedKey &&
        Date.now() - saved.at < RESAVE_EVERY_MS
    ) {
        return token;
    }


    await setDoc(
        doc(db, "pushTokens", token),
        {
            token: token,
            userId: userId,
            updatedAt: serverTimestamp()
        }
    );


    writeStorage(SAVED_KEY, {
        key: savedKey,
        at: Date.now()
    });


    return token;

}


// يحفظ الرمز الآن، ثم يعيد حفظه عند تسجيل الدخول أو الخروج
function startTokenSync() {

    if (syncing) return;

    syncing = true;


    onAuthStateChanged(auth, () => {

        saveToken().catch((error) => {

            console.error(
                "[عضد] تعذر حفظ رمز الإشعارات:",
                error
            );

        });

    });

}


/* =====================================================
   زر التفعيل
===================================================== */

function showEnableButton() {

    const box = document.createElement("div");

    box.className = "oud-push-prompt";

    box.setAttribute("dir", "rtl");


    const enableButton = document.createElement("button");

    enableButton.type = "button";

    enableButton.className = "oud-push-enable";

    enableButton.textContent = "🔔 فعّل إشعارات الحملات الجديدة";


    const closeButton = document.createElement("button");

    closeButton.type = "button";

    closeButton.className = "oud-push-close";

    closeButton.setAttribute("aria-label", "إخفاء");

    closeButton.textContent = "×";


    box.append(enableButton, closeButton);

    document.body.appendChild(box);


    closeButton.addEventListener("click", () => {

        writeStorage(DISMISSED_KEY, { at: Date.now() });

        box.remove();

    });


    enableButton.addEventListener("click", async () => {

        enableButton.disabled = true;

        enableButton.textContent = "جاري التفعيل...";


        try {

            const permission =
                await Notification.requestPermission();


            if (permission !== "granted") {

                box.remove();

                if (permission === "denied") {

                    showNotice(
                        "تم رفض الإشعارات. يمكنك تفعيلها لاحقًا من إعدادات المتصفح."
                    );

                }

                return;

            }


            await saveToken();

            startTokenSync();

            box.remove();


            showNotice(
                "✅ تم تفعيل الإشعارات. سنخبرك عند نشر أي حملة جديدة."
            );

        } catch (error) {

            console.error(
                "[عضد] تعذر تفعيل الإشعارات:",
                error
            );

            enableButton.disabled = false;

            enableButton.textContent = "🔔 فعّل إشعارات الحملات الجديدة";

            showNotice(
                "تعذر تفعيل الإشعارات حاليًا. حاول مرة أخرى."
            );

        }

    });

}


/* =====================================================
   إشعار داخل الصفحة (عندما تكون المنصة مفتوحة)
===================================================== */

function showForegroundNotice(payload) {

    const title =
        (payload.notification && payload.notification.title) ||
        "📢 حملة جديدة";

    const body =
        (payload.notification && payload.notification.body) ||
        "";

    const link =
        safeLocalLink(payload.data && payload.data.link);


    showNotice(body ? `${title}\n${body}` : title, link, 12000);

}


function showNotice(text, link = null, duration = 6000) {

    const card = document.createElement("div");

    card.className = "oud-push-notice";

    card.setAttribute("dir", "rtl");

    card.setAttribute("role", "status");


    const message = document.createElement("div");

    message.className = "oud-push-text";

    message.textContent = text;

    card.appendChild(message);


    if (link) {

        const open = document.createElement("a");

        open.className = "oud-push-link";

        open.href = link;

        open.textContent = "عرض الحملة";

        card.appendChild(open);

    }


    const close = document.createElement("button");

    close.type = "button";

    close.className = "oud-push-close";

    close.setAttribute("aria-label", "إغلاق");

    close.textContent = "×";

    close.addEventListener("click", () => card.remove());

    card.appendChild(close);


    document.body.appendChild(card);

    setTimeout(() => card.remove(), duration);

}


// يقبل فقط روابط https ويحوّلها إلى رابط داخل نفس الموقع
function safeLocalLink(value) {

    if (!value) return null;

    try {

        const url = new URL(value, window.location.href);

        if (url.protocol !== "https:" && url.origin !== window.location.origin) {
            return null;
        }

        return url.pathname + url.search;

    } catch (error) {

        return null;

    }

}


/* =====================================================
   أدوات مساعدة
===================================================== */

function wasDismissed() {

    const dismissed = readStorage(DISMISSED_KEY);

    return Boolean(
        dismissed &&
        Date.now() - dismissed.at < DISMISS_FOR_MS
    );

}


function readStorage(key) {

    try {

        return JSON.parse(localStorage.getItem(key) || "null");

    } catch (error) {

        return null;

    }

}


function writeStorage(key, value) {

    try {

        localStorage.setItem(key, JSON.stringify(value));

    } catch (error) {

        // التخزين غير متاح (وضع التصفح الخاص مثلًا) — لا مشكلة

    }

}


function injectStyles() {

    if (document.getElementById("oud-push-styles")) return;


    const style = document.createElement("style");

    style.id = "oud-push-styles";

    style.textContent = `
        .oud-push-prompt,
        .oud-push-notice {
            position: fixed;
            left: 20px;
            bottom: 20px;
            z-index: 900;
            display: flex;
            align-items: center;
            gap: 8px;
            max-width: 360px;
            padding: 10px 12px;
            border-radius: 14px;
            background: #073b3a;
            color: #ffffff;
            box-shadow: 0 10px 30px rgba(0, 0, 0, 0.22);
            font-family: inherit;
            animation: oudPushIn 0.25s ease-out;
        }

        .oud-push-notice {
            z-index: 1500;
            align-items: flex-start;
            bottom: 84px;
        }

        .oud-push-enable {
            border: 0;
            border-radius: 10px;
            padding: 10px 14px;
            background: #ffffff;
            color: #073b3a;
            font: inherit;
            font-weight: 700;
            cursor: pointer;
        }

        .oud-push-enable:disabled {
            opacity: 0.7;
            cursor: wait;
        }

        .oud-push-close {
            border: 0;
            background: transparent;
            color: #ffffff;
            font-size: 22px;
            line-height: 1;
            padding: 2px 6px;
            cursor: pointer;
            opacity: 0.8;
        }

        .oud-push-text {
            flex: 1;
            white-space: pre-line;
            line-height: 1.7;
            font-size: 14px;
        }

        .oud-push-link {
            align-self: center;
            white-space: nowrap;
            color: #073b3a;
            background: #ffffff;
            border-radius: 8px;
            padding: 6px 10px;
            font-weight: 700;
            font-size: 13px;
            text-decoration: none;
        }

        @media (max-width: 480px) {
            .oud-push-prompt,
            .oud-push-notice {
                left: 12px;
                right: 12px;
                max-width: none;
            }
        }

        @keyframes oudPushIn {
            from { transform: translateY(20px); opacity: 0; }
            to { transform: translateY(0); opacity: 1; }
        }
    `;

    document.head.appendChild(style);

}
