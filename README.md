# Gfiel · Satway

Instagram Reels uchun lokal navbat. Faqat Instagram’dagi `@satway.online` kanaliga ishlaydi. Node.js 22.16+ kerak. Tashqi npm paketlar talab qilinmaydi.

## Ishga tushirish

Mac’da `start.command` faylini oching. Yoki loyiha papkasida `node server.mjs` buyrug‘ini ishlating va [panel](http://127.0.0.1:4837/)ga kiring. Bir vaqtning o‘zida bitta nusxani ishlating.

- `start.command` servisni joriy macOS sessiyasida launchd orqali fonda ishlatadi. Brauzerni yopish mumkin. Tizimga qayta kirganda faylni yana oching yoki uni Login Items ro‘yxatiga qo‘shing. Servisni to‘xtatish uchun `launchctl remove online.satway.gfiel` ishlating.
- “Video yuklash” tugmasidan bir nechta MP4 tanlang (har biri 100 MiB gacha). Captionlarni kiriting yoki Markdown fayl tanlang. Har bo‘lim `## 01 — video.mp4` kabi sarlavha bilan boshlanadi. Keyingi satrlarda caption yoziladi. Yuklashdan oldin tekshiring.
- Server o‘chiq bo‘lganda terminaldan ham import qilish mumkin. `node server.mjs import /papka` shu papkadagi `captions.md` tartibini saqlaydi.
- Video nomini bosib, lokal nusxani ko‘ring, matnni o‘zgartiring yoki uni o‘chiring. Strelkalar lokal tartibni boshqaradi.
- [Buffer API settings](https://publish.buffer.com/settings/api) orqali kerakli tashkilotga tegishli kalit yarating. Ruxsatlar — `account:read`, `posts:read`, `posts:write`, `assets:write`. Avtomatik nashrga mos Instagram professional akkaunti talab qilinadi.
- Panelda “Buffer’ni ulash” tugmasini bosing. “Ulash va rejalashtirish” haqiqiy postlarni rejalashtirishni boshlaydi. “Yangilash” ham navbatni to‘ldiradi. Pauza va kalitni o‘chirish Buffer’ga yuborilgan postlarni bekor qilmaydi.

## Avtomatika

Ishchi yagona mos kanalni topadi va ilk ID’ni saqlaydi. Boshqa ID, pauza, uzilgan yoki qulflangan kanal yuborishni bloklaydi. Mavjud scheduled va sending postlari o‘nlik limitga kiradi. Ishchi eng oxirgi band Toshkent sanasidan keyingi kunni tanlaydi, eng erta vaqt ertaga 10:00. Reels lentada ham ko‘rsatiladi. Boshqa vositalarda bir vaqtda navbatni tahrirlashdan saqlaning. Buffer tekshiruv va yangi post yaratishni bitta tranzaksiyada bajarmaydi.

Tekshiruv har 4 soatda va 10:05 da amalga oshadi. Mac uxlaganda yoki internet uzilganda yangi post qo‘shish kutadi. Buffer tasdiqlagan jadval mustaqil ishlaydi. Navbat doim o‘nta bo‘lishi uchun qo‘shimcha videolarni oldindan yuklang.

SHA-256 takroriy fayllarni aniqlaydi. Ishchi mavjud navbat va sana bo‘yicha oxirgi 50 ta sent/error yozuvini tekshiradi. Bir xil caption avvalgi post sifatida qabul qilinadi. Eski tarix yoki qayta kodlangan nusxalarni alohida tekshiring. Yuborishdan oldin holat diskka yoziladi. Javob yo‘qolsa, ishchi natijani Buffer bilan solishtiradi. Noaniq post avtomatik qayta yuborilmaydi. Buffer va Instagram’da nusxa yo‘qligini aniqlagach video oynasidan lokal navbatga qaytaring. HTTP 429 bo‘lganda Retry-After, uzilishlarda oshib boruvchi kutish vaqti qo‘llanadi.

## Maxfiylik va sinov

Server faqat 127.0.0.1 da tinglaydi. Ishonchli shaxsiy Mac’da ishlating. Shu qurilmadagi jarayonlar lokal interfeysga kira oladi. `.private.nosync/` (0700) ichida media, navbat va kalit (0600, shifrlanmagan) saqlanadi. Papkani ulashmang, bulut bilan sinxronlash sozlamalarini tekshiring. Video bevosita Buffer upload xizmatiga yuboriladi.

`node --test queue.test.mjs` tarmoqsiz ishlaydi. Testlar jonli API ruxsatlarini tasdiqlamaydi.

[Buffer media](https://developers.buffer.com/guides/hosting-media.html) · [Jadval](https://developers.buffer.com/guides/posts-and-scheduling.html) · [Limitlar](https://developers.buffer.com/guides/api-limits.html)
