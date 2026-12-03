/* =====================================================
   منصة عُضد — Service Worker خاص بإشعارات Firebase
   -----------------------------------------------------
   يستقبل إشعارات "حملة جديدة" حتى والمنصة مغلقة.
   الإشعار نفسه يُعرض تلقائيًا من Firebase، والضغط عليه
   يفتح صفحة الحملة (الرابط يأتي من الخادم).
===================================================== */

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
    appId: "1:778856044796:web:15d94bc2b3e9b3b6525f79"
});


// تهيئة الاستقبال في الخلفية
firebase.messaging();
