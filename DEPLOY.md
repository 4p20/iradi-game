# دليل الاستضافة الدائمة المجانية لـ «إيرادي | IRADI»

لأن **إيرادي** يعتمد على اتصالات **Socket.io WebSockets** الحية وحالة الفرق في الذاكرة، لا تدعمه منصات Serverless مثل Vercel. أفضل وأكفأ استضافة مجانية دائمة تدعم WebSockets على منفذ واحد هي **Render.com** (أو **Koyeb** عبر Docker).

---

## الخيار 1 (الأفضل والأسهل): Render.com (مجاني بدون بطاقة ائتمان)

تم تجهيز ملف [`render.yaml`](./render.yaml) بالكامل داخل المشروع.

1. ارفع هذا المجلد إلى مستودع على **GitHub** (تمت تهيئة `git` مسبقاً وجاهز للرفع).
2. سجّل الدخول إلى [render.com](https://render.com) عبر GitHub، ثم اختر **New + → Blueprint** وحدد المستودع.
3. سيقرأ Render ملف `render.yaml` تلقائياً ويبني المشروع خلال دقيقتين ويعطيك رابط HTTPS دائم مثل:
   `https://iradi-game.onrender.com`
   - صفحة اللوبيات العامة واللعب المباشر: `https://iradi-game.onrender.com/`
   - رابط الانضمام المباشر لأي غرفة: `https://iradi-game.onrender.com/room/ROOMCODE`

### إبقاء السيرفر مستيقظاً 24/7 مجاناً
خطة Render المجانية تدخل السكون بعد 15 دقيقة دون زيارات؛ لمنع السكون تماماً أثناء الدوام أو الورش:
- أنشئ حساباً مجانياً في [uptimerobot.com](https://uptimerobot.com) وأضف مراقب **HTTP(s)** يفحص الرابط التالي كل **10 دقائق**:
  `https://iradi-game.onrender.com/api/health`

---

## الخيار 2: Koyeb أو أي VPS عبر Docker

تم تجهيز [`Dockerfile`](./Dockerfile) جاهزاً للإنتاج:
- على **Koyeb**: أنشئ خدمة جديدة من GitHub واختر **Dockerfile** والمنفذ `3000` ومسار الفحص `/api/health`.
- على أي خادم Linux/VPS:
  ```bash
  docker build -t iradi-game .
  docker run -d -p 3000:3000 --restart unless-stopped -v iradi_data:/app/data iradi-game
  ```
