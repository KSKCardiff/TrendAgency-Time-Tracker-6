# TrendAgency Daily Hours App – v4 (Lock confirmation, admin week history & unlock)

Bu versiyon:

- Çalışan tarafında:
  - Haftalık günlük saat girişleri (her proje için, Pazartesi–Pazar).
  - Günlük toplam 24 saati geçemez (frontend + backend kontrolü).
  - Seçilebilir haftalar (Turkey week):
    - İçinde bulunulan hafta (default)
    - Bir önceki hafta
  - Save & Lock:
    - **Save**: Saatleri kaydeder, admin ekranına yansır, kullanıcı değiştirmeye devam edebilir.
    - **Lock**: Kilitlemeden önce Türkçe bir uyarı modalı çıkar:
      - “Saatlerinizi kilitlerseniz sadece admin saatlerinizi değiştirebilir veya kilidi açabilir. Saatlerinizi sonradan değiştirmeniz gerekeceğini düşünüyorsanız sadece Save tuşunu kullanmalısınız. Saatlerinizi kilitlemek istediğinizden emin misiniz?”
      - Butonlar: **Evet** / **Hayır**
    - Evet → hafta kilitlenir, kullanıcı inputları pasif olur, yalnızca admin manuel düzeltme veya unlock yapabilir.
    - Hayır → hiçbir işlem yapılmaz.
  - Haftanın kilitli olduğu kullanıcı görünümünde:
    - Üstte “Locked – only admin can change” ibaresi görünür.
    - Inputlar disabled olur.
    - Save & Lock butonları devre dışı kalır.

- Admin tarafında:
  - Haftayı seçme:
    - Sağ üstte dropdown ile **son 8 haftadan** (Türkiye saatine göre Pazartesi başlayan haftalar) istenen hafta seçilebilir.
    - Seçili haftaya göre tablo, manual correction ve lock bilgisi güncellenir.
    - CSV export endpoint’leri de `?weekStart=YYYY-MM-DD` parametresi alır (yoksa current week).
  - Daily hours summary:
    - Satırlar: kullanıcı + proje.
    - Sütunlar: Pazartesi–Pazar + Weekly total.
    - En altta: Her güne ait toplam + global haftalık toplam.
  - Weekly totals per user:
    - Her kullanıcı için o haftaya ait toplam saat.
  - Manual correction (selected week):
    - Kullanıcı + proje + gün seçip saat (0–24) düzeltme.
    - Aynı kullanıcı için o günün toplamı 24’ü geçemez (backend kontrolü).
    - Hem kilitli hem kilitsiz haftalar için çalışır; admin lock’tan etkilenmez.
  - Week locks (selected week):
    - Seçili hafta için tüm kullanıcıların lock durumu listelenir.
    - Locked kullanıcılar için **Unlock** butonu çıkar:
      - Admin, ilgili kullanıcı + hafta kombinasyonu için lock kaydını `locked = false` yapar.
      - Kullanıcı tekrar bu haftayı düzenleyebilir (Save / Lock).
  - Projects:
    - Proje ekleme (aktif tüm kullanıcılara otomatik assign).
    - Projeleri active/inactive toggle.
  - Users:
    - Kullanıcıları active/inactive toggle.
  - CSV export:
    - Gün gün CSV: `/api/admin/export/weekly?weekStart=YYYY-MM-DD`
    - Haftalık kullanıcı toplamları: `/api/admin/export/user-totals?weekStart=YYYY-MM-DD`

## Seed verisi

### Kullanıcılar

- Admin:
  - Email: `can@trendagency.co.uk`
  - Şifre: `passTAword123`
- Uzmanlar:
  - `metehan@trendagency.co.uk` / `password123`
  - `caner.kocabiyik@trendbasket.net` / `password123`
  - `burak.varal@trendbasket.net` / `password123`
  - `sena.demirci@trendbasket.net` / `password123`

### Projeler

- EuroLeague Türkiye
- Mythos Cards
- EuroCup
- TrendBasket
- eFIBA
- PBM
- Diğer ajans işleri

Tüm kullanıcılar tüm projelere atanmıştır.

## Hafta ve lock mantığı (Türkiye saati)

- Hafta başlangıcı: **Pazartesi 00:00 (TR)** → Pazar gecesine kadar.
- Veritabanında tarih UTC olarak tutulur; dönüşümler her yerde Türkiye saati referans alınarak yapılır.
- `WeekLock` tablosu:
  - `userId + weekStart (UTC)` unique.
  - Haftayı lock eden kullanıcı için `locked = true`.
  - Admin unlock yaptığında:
    - Aynı kayıtta `locked = false, lockedAt = null` olarak güncellenir.
  - Kullanıcı yeni lock yaptığında:
    - Kaydı tekrar `locked = true, lockedAt = now` yapar.

## Kullanım (kısaca)

1. `.env` dosyası:
   - `DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DB_NAME?sslmode=require"`

2. İlk setup (localde istersen):
   - `npm install`
   - `npm run dev`

3. GitHub + Vercel:
   - Bu klasörü zip’ten çıkar, GitHub repo’ya push et.
   - Vercel’de:
     - New Project → bu repo.
     - Env var: `DATABASE_URL` (Postgres bağlantın).
     - Build command: `npm run build`
   - Deploy tamamlanınca:
     - `/login` → giriş
     - `/dashboard` → çalışan görünümü
     - `/admin` → admin görünümü

4. CSV export:
   - Mevcut hafta:
     - `/api/admin/export/weekly`
     - `/api/admin/export/user-totals`
   - Belirli bir hafta (ör. 2025-11-24 pazartesi başlayan hafta):
     - `/api/admin/export/weekly?weekStart=2025-11-24`
     - `/api/admin/export/user-totals?weekStart=2025-11-24`
