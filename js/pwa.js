// تطبيق منصة عضد (PWA)
// 1. تسجيل Service Worker.
// 2. إظهار شريط تثبيت التطبيق.
// 3. تفعيل إشعارات الحملات للأجهزة التي ثبتت التطبيق.

(function () {
    "use strict";

    const DISMISS_DAYS = 14;
    const DISMISS_KEY = "oud-install-dismissed-at";
    const SHOW_DELAY_MS = 3000;

    // تسجيل Service Worker
    if ("serviceWorker" in navigator) {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("/sw.js").catch(error => {
                console.warn("تعذر تسجيل service worker:", error);
            });
        });
    }

   const isInstalled =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.matchMedia("(display-mode: fullscreen)").matches ||
  window.navigator.standalone === true ||
  document.referrer.startsWith("android-app://");

    // =========================================
    // إشعارات منصة عضد للأجهزة المثبت عليها التطبيق
    // =========================================

    const NOTIFICATION_PROMPT_KEY = "oud-notification-prompt-dismissed-v2";
    const REMIND_AFTER = 7 * 24 * 60 * 60 * 1000;

    function getPlatform() {
        const ua = navigator.userAgent.toLowerCase();

        if (/android/.test(ua)) return "android";
        if (/iphone|ipad|ipod/.test(ua)) return "ios";
        if (/windows|macintosh|linux/.test(ua)) return "desktop";

        return "unknown";
    }

    async function registerNotificationDevice() {
        const firebase = await import("/js/firebase.js");

        const token = await firebase.enableOudNotifications();

        const [{ doc, setDoc, serverTimestamp }, hash] = await Promise.all([
            import("https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js"),
            crypto.subtle.digest(
                "SHA-256",
                new TextEncoder().encode(token)
            )
        ]);

        const deviceId = Array.from(new Uint8Array(hash))
            .map(byte => byte.toString(16).padStart(2, "0"))
            .join("");

        await setDoc(
            doc(firebase.db, "notificationDevices", deviceId),
            {
                token: token,
                platform: getPlatform(),
                createdAt: serverTimestamp()
            }
        );
    }

    function showNotificationPrompt() {
        if (!document.body) {
            window.addEventListener(
                "DOMContentLoaded",
                showNotificationPrompt,
                { once: true }
            );
            return;
        }

        let dismissedAt = 0;

        try {
            dismissedAt = Number(
                localStorage.getItem(NOTIFICATION_PROMPT_KEY)
            );
        } catch {}

        if (
            dismissedAt &&
            Date.now() - dismissedAt < REMIND_AFTER
        ) {
            return;
        }

        const prompt = document.createElement("div");

        prompt.style.cssText = `
            position:fixed;
            bottom:20px;
            left:12px;
            right:12px;
            max-width:460px;
            margin:auto;
            z-index:2147483001;
            padding:16px;
            border-radius:16px;
            background:#073B3A;
            color:white;
            box-shadow:0 10px 30px rgba(0,0,0,.25);
            direction:rtl;
            text-align:right;
            font:inherit;
            line-height:1.7;
        `;

        prompt.innerHTML = `
            <strong style="display:block;font-size:16px;margin-bottom:5px">
                فعّل إشعارات منصة عُضد
            </strong>
            <div style="font-size:14px;margin-bottom:12px">
                ليصلك إشعار عند نشر حملات تطوعية جديدة.
            </div>
            <div style="display:flex;gap:8px">
                <button type="button" class="oud-notify-allow"
                    style="background:#D6AD45;color:#073B3A;border:0;
                    border-radius:8px;padding:9px 15px;font-weight:bold;
                    cursor:pointer">
                    تفعيل الإشعارات
                </button>
                <button type="button" class="oud-notify-later"
                    style="background:transparent;color:white;
                    border:1px solid #ffffff80;border-radius:8px;
                    padding:9px 15px;cursor:pointer">
                    لاحقاً
                </button>
            </div>
            <div class="oud-notify-message"
                style="font-size:13px;margin-top:8px"></div>
        `;

        document.body.appendChild(prompt);

        prompt.querySelector(".oud-notify-later")
            .addEventListener("click", () => {
                try {
                    localStorage.setItem(
                        NOTIFICATION_PROMPT_KEY,
                        String(Date.now())
                    );
                } catch {}

                prompt.remove();
            });

        prompt.querySelector(".oud-notify-allow")
            .addEventListener("click", async () => {
                const button = prompt.querySelector(".oud-notify-allow");
                const message = prompt.querySelector(".oud-notify-message");

                button.disabled = true;
                button.textContent = "جارٍ التفعيل...";

                try {
                    const permission =
                        await Notification.requestPermission();

                    if (permission !== "granted") {
                        message.textContent =
                            "لم يتم السماح بالإشعارات.";
                        button.textContent = "إعادة المحاولة";
                        button.disabled = false;
                        return;
                    }

                    await registerNotificationDevice();

                    message.textContent =
                        "تم تفعيل الإشعارات بنجاح.";
                    button.textContent = "تم التفعيل";

                    setTimeout(() => prompt.remove(), 1800);

                } catch (error) {
                    console.error(
                        "OUD notification setup error:",
                        error
                    );

                    message.textContent =
                        "تعذر التفعيل. تحقق من الاتصال بالإنترنت وحاول مجدداً.";

                    button.textContent = "إعادة المحاولة";
                    button.disabled = false;
                }
            });
    }

    // عرض إشعار الحملة (بأزراره) حتى عندما يكون التطبيق مفتوحًا
    async function listenForegroundNotifications() {
        const firebase = await import("/js/firebase.js");

        await firebase.listenToOudNotifications(async payload => {
            const data = payload.data || {};
            const registration = await navigator.serviceWorker.ready;

            const actions = data.registerUrl
                ? [
                    { action: "register", title: "✍️ سجّل الآن" },
                    { action: "open", title: "عرض الحملة" }
                ]
                : [];

            await registration.showNotification(data.title || "منصة عُضد", {
                body: data.body || "تم نشر حملة تطوعية جديدة",
                icon: "/icons/icon-192.png",
                badge: "/icons/icon-192.png",
                dir: "rtl",
                lang: "ar",
                tag: data.campaignId ? `campaign-${data.campaignId}` : "oud-campaign",
                actions,
                data: {
                    url: data.url || "/",
                    registerUrl: data.registerUrl || "",
                    campaignId: data.campaignId || ""
                }
            });
        });
    }

    if (
        "Notification" in window &&
        "serviceWorker" in navigator &&
        Notification.permission === "granted"
    ) {
        listenForegroundNotifications().catch(error => {
            console.warn("OUD foreground notifications:", error);
        });
    }

   if (
    isInstalled &&
    "Notification" in window
) {
    if (Notification.permission === "granted") {
        registerNotificationDevice().catch(error => {
            console.error("OUD notification error:", error);
        });

    } else if (Notification.permission === "default") {
        showNotificationPrompt();
    }
}

    // =========================================
    // شريط تثبيت التطبيق الأصلي
    // =========================================

    const isIos =
        /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" &&
            navigator.maxTouchPoints > 1);

    let installEvent = null;
    let banner = null;

    function wasDismissedRecently() {
        try {
            const dismissedAt = Number(
                localStorage.getItem(DISMISS_KEY)
            );

            return dismissedAt > 0 &&
                Date.now() - dismissedAt <
                DISMISS_DAYS * 24 * 60 * 60 * 1000;
        } catch {
            return false;
        }
    }

    function rememberDismiss() {
        try {
            localStorage.setItem(DISMISS_KEY, String(Date.now()));
        } catch {}
    }

    function addStyles() {
        if (document.getElementById("oud-pwa-style")) {
            return;
        }

        const style = document.createElement("style");
        style.id = "oud-pwa-style";

        style.textContent = `
            .oud-pwa-banner {
                position:fixed;
                left:12px;
                right:12px;
                bottom:calc(12px + env(safe-area-inset-bottom, 0px));
                z-index:2147483000;
                max-width:460px;
                margin:0 auto;
                display:flex;
                align-items:center;
                gap:12px;
                padding:14px 16px;
                border-radius:16px;
                background:linear-gradient(135deg,#073B3A,#0B5D5B);
                color:#ffffff;
                box-shadow:0 12px 32px rgba(7,59,58,.35);
                font:inherit;
                line-height:1.6;
                direction:rtl;
                text-align:right;
                animation:oud-pwa-in .3s ease-out;
            }

            .oud-pwa-banner[hidden] {
                display:none;
            }

            .oud-pwa-logo {
                flex:none;
                width:44px;
                height:44px;
                display:flex;
                align-items:center;
                justify-content:center;
                border-radius:50%;
                background:#D6AD45;
                padding:2px;
                overflow:hidden;
            }

            .oud-pwa-logo img {
                width:100%;
                height:100%;
                display:block;
            }

            .oud-pwa-text {
                flex:1;
                min-width:0;
                font-size:14px;
            }

            .oud-pwa-text strong {
                display:block;
                font-size:15px;
            }

            .oud-pwa-install {
                flex:none;
                padding:9px 16px;
                border:0;
                border-radius:9px;
                background:#D6AD45;
                color:#073B3A;
                font:inherit;
                font-size:14px;
                font-weight:700;
                cursor:pointer;
            }

            .oud-pwa-close {
                flex:none;
                width:32px;
                height:32px;
                border:0;
                border-radius:50%;
                background:rgba(255,255,255,.12);
                color:#ffffff;
                font-size:18px;
                line-height:1;
                cursor:pointer;
            }

            .oud-pwa-install:focus-visible,
            .oud-pwa-close:focus-visible {
                outline:3px solid #ffffff;
                outline-offset:2px;
            }

            @media print {
                .oud-pwa-banner {
                    display:none !important;
                }
            }

            @keyframes oud-pwa-in {
                from {
                    opacity:0;
                    transform:translateY(16px);
                }
                to {
                    opacity:1;
                    transform:none;
                }
            }

            @media (prefers-reduced-motion:reduce) {
                .oud-pwa-banner {
                    animation:none;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function hideBanner() {
        if (banner) {
            banner.remove();
            banner = null;
        }
    }

    function showBanner(mode) {
        if (banner || wasDismissedRecently()) {
            return;
        }

        addStyles();

        banner = document.createElement("div");
        banner.className = "oud-pwa-banner";
        banner.setAttribute("role", "dialog");
        banner.setAttribute("aria-label", "تثبيت تطبيق منصة عضد");

        const text = mode === "ios"
            ? `<strong>ثبّت تطبيق عضد على الآيفون</strong>
               اضغط زر المشاركة ⬆️ في المتصفح، ثم اختر «إضافة إلى الشاشة الرئيسية».`
            : `<strong>ثبّت تطبيق عضد</strong>
               وصول أسرع إلى الحملات ومشاركاتك من الشاشة الرئيسية.`;

        banner.innerHTML = `
            <div class="oud-pwa-logo" aria-hidden="true"><img src="/images/logo.png" alt=""></div>
            <div class="oud-pwa-text">${text}</div>
            ${mode === "ios" ? "" : '<button type="button" class="oud-pwa-install">تثبيت</button>'}
            <button type="button" class="oud-pwa-close" aria-label="إغلاق">×</button>
        `;

        banner.querySelector(".oud-pwa-close")
            .addEventListener("click", () => {
                rememberDismiss();
                hideBanner();
            });

        const installButton =
            banner.querySelector(".oud-pwa-install");

        if (installButton) {
            installButton.addEventListener("click", promptInstall);
        }

        document.body.appendChild(banner);
    }

    async function promptInstall() {
        if (!installEvent) {
            return;
        }

        const event = installEvent;
        installEvent = null;

        hideBanner();
        setCustomButtonsVisible(false);

        event.prompt();
        const choice = await event.userChoice;

        if (choice.outcome !== "accepted") {
            rememberDismiss();
        }
    }

    function setCustomButtonsVisible(visible) {
        document.querySelectorAll("[data-install-app]")
            .forEach(button => {
                button.hidden = !visible;
            });
    }

    document.addEventListener("click", event => {
        if (event.target.closest("[data-install-app]")) {
            promptInstall();
        }
    });

    window.addEventListener("beforeinstallprompt", event => {
        event.preventDefault();
        installEvent = event;

        setCustomButtonsVisible(true);

        setTimeout(() => {
            if (installEvent) {
                showBanner("install");
            }
        }, SHOW_DELAY_MS);
    });

    window.addEventListener("appinstalled", () => {
        installEvent = null;
        hideBanner();
        setCustomButtonsVisible(false);

        if (typeof window.gtag === "function") {
            window.gtag("event", "pwa_installed");
        }
    });

    if (isIos) {
        window.addEventListener("load", () => {
            setTimeout(() => showBanner("ios"), SHOW_DELAY_MS);
        });
    }

})();