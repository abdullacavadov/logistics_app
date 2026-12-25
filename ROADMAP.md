# YolDaş / LogisticsApp — Roadmap

> Bu fayl layihənin iş planının əsas mənbəyidir. Hər yeni işə başlamazdan əvvəl oxunmalı, iş tamamlandıqda isə statusu və nəticəsi burada yenilənməlidir.
>
> **Son yenilənmə:** 2026-12-25  
> **İş qaydası:** Mərhələlər verilmiş ardıcıllıqla icra olunur. İş yalnız kod dəyişiklikləri edildikdə və mümkün yoxlamalar aparıldıqda `DONE` kimi işarələnir. Test istifadəçi tərəfindən tələb olunursa, lokal yoxlama nəticəsi ayrıca qeyd edilir.

## Statuslar
- `TODO` — başlanmayıb
- `IN_PROGRESS` — üzərində işlənir
- `DONE` — tamamlanıb
- `BLOCKED` — maneə var; səbəb qeyd edilməlidir

## İş planı

### 1. Məkan yaratmaq və aylıq abunəlik — `DONE`
- [x] Məkan yaratma funksiyasının mövcud backend/frontend vəziyyətini yoxlamaq
- [x] Məkan üçün ilkin məlumat modeli, sahibə bağlı CRUD API və validasiyanı əlavə etmək
- [x] `business_owner` qeydiyyat rolunu və məkan idarəetmə səhifəsini əlavə etmək
- [x] `subscription_settings.monthly_place_price` aylıq USD qiymətini və admin UI idarəsini əlavə etmək
- [x] Məkan üçün Kapital Bank checkout, promo/avtomatik endirim və ödəniş təsdiqindən sonra aktivləşmə axınını əlavə etmək
- [x] Məkan və daşıyıcı (carrier/sürücü) abunəliklərinin eyni təkrar aylıq charge mexanizminə qoşulması; saxlanılmış Kapital Bank tokeni, ölkə əmsalı və avtomatik endirimlə recurring charge
- [x] Məkan redaktə UI-sı və mövcud bank checkout sorğusunu təhlükəsiz davam etdirmə
- [x] Kateqoriya endpoint controller importunu düzəltmək; LoadForm ölkə/şəhər modal seçicisini, sosial platforma brand ikon dropdown-unu və sürüşdürülən xəritə markerini tətbiq etmək
- [x] Məkan statuslarını aktiv/ödəniş xətası/gözləyir/deaktiv statusuna uyğun rəngləmək
- [x] Redaktə düyməsində formaya scroll; URL validation xətalarını input altında göstərmək və xəta sahəsinə scroll etmək
- [x] Məkan yaradıldıqdan sonra ayrıca checkout review səhifəsinə yönləndirmək; qiymət, avtomatik endirim və promokod təklifini göstərmək, bank səhifəsinə yalnız istifadəçi təsdiqi ilə keçmək
- [x] Redaktə edilən məkanın DB koordinatlarını marker və xəritə mərkəzinə tətbiq etmək
- [x] Məkan abunəliyi quote və checkout-da ölkə subscription_multiplier əmsalını qiymətə tətbiq etmək
- [x] Endirim audience_type=country üçün ölkə ID-si və ISO2 formatlarını dəstəkləmək
- [x] Checkout bank sifarişinə endirimdən sonra yekun məbləği göndərmək və köhnə qiymətli pending sifarişin səssiz təkrar istifadəsini bloklamaq
- [x] Təkrar aylıq məkan charge-da ölkə əmsalı və avtomatik endirimi tətbiq etmək
- [x] Checkout səhifəsində baza qiymət, ölkə əmsalı ilə subtotal və endirim məbləğlərini düzgün göstərmək
- [x] Məkan və daşıyıcı checkout-da qiymət/endirim dəyişəndə əvvəlki pending bank sifarişini statusla reconcile etmək; ödənilibsə mövcud payment flow-a yönəltmək, bank statusu yoxlanıb hələ açıqdırsa DB-da lokal supersede edib yeni sifariş yaratmaq (köhnə bank HPP sifarişi ləğv olunmur, gecikmiş ödəniş support/manual refund riskidir)
- [x] Məkan şəkilləri üçün ayrıca `business_place_images` cədvəli və public diskdə fayl saxlanması
- [x] Məkan yaratma/redaktə API-sində 1–10 şəkil limiti, JPG/PNG/WEBP və 5 MB/fayl validasiyası
- [x] Redaktədə mövcud şəkilləri saxlamaq/silmək, yeni şəkil yükləmək və sıralamanı serverdə qorumaq
- [x] Formada şəkil preview, drag-and-drop sıralama, ilk şəkil üçün “Əsas şəkil” nişanı
- [x] Migration, `php artisan storage:link`, backend və frontend build yoxlamaları (istifadəçi tərəfindən tamamlandığı təsdiqləndi)
- [x] Yeni məkan yaratma, redaktə, şəkil silmə/sıralama və legacy şəkilsiz məkan sınaqları (istifadəçi tərəfindən tamamlandığı təsdiqləndi)
- [x] Public məkan kataloqu üçün yalnız `published` məkanları qaytaran, axtarış və kateqoriya/ölkə/şəhər filtrlərini dəstəkləyən təhlükəsiz API
- [x] `business_categories.marker_color` və `marker_icon` DB konfiqurasiyası; public API və xəritə/list markerlərində kateqoriya rəng/ikonunun istifadəsi (konfiqurasiya hələlik yalnız DB-dən idarə olunur)
- [x] `/business-places` public xəritə kataloqu, məkan axtarışı, kateqoriya/ölkə/şəhər filtrləri, nəticə siyahısı və marker klikində yan detal paneli
- [x] Public məkan detalında koordinatlarla Google Maps/Waze/Apple Maps marşrutu, Web Share/clipboard paylaşımı və `?place=<id>` deep-link; API `place_id` ilə konkret dərc edilmiş məkanı açır
- [x] Public kataloqda mobil marker seçimi üçün aşağıdan açılan, backdrop və aşağı swipe ilə bağlanan bottom-sheet; desktop sağ detal paneli saxlanılır
- [x] Məkan detal şəklinə klikdə bütün şəkillər üçün fullscreen carousel, mobil swipe, əvvəlki/növbəti düymələri və Escape bağlanması
- [x] Sidebar-da vahid `Məkanlar` menyusunu public `/business-places` kataloquna yönləndirmək; idarəetmə səhifəsinə keçid public kataloqdan verilir.
- [x] Abunəlik grace müddəti bitəndə business_place məkanını published-dən pending-ə qaytarmaq; manual deactivated statusunu qorumaq
- [x] Grace expiry, hələ grace-da olan abunəlik və manual deactivation üçün Feature test əlavə etmək (lokal icra nəticəsi istifadəçi tərəfindən ayrıca təsdiqlənməlidir)

**Mərhələnin tamamlanma qeydi (2026-12-24):** Məkan yaratma/redaktə, aylıq abunəlik checkout-u, endirim və ölkə əmsalı hesablamaları, recurring charge implementasiyası, şəkil idarəetməsi, public xəritə kataloqu və kateqoriya marker konfiqurasiyası tamamlandı. İstifadəçi funksional yoxlamaların və əsas lokal yoxlamaların tamamlandığını təsdiqləyib. Bu mərhələ `DONE` sayılır. Real Kapital Bank recurring charge, hosting Cron Job-un faktiki işləməsi, son migration/build/vizual yoxlamalar və ümumi production testləri ayrıca yekun test və production mərhələsinə daxildir; bu açıq yoxlamalar hazırkı feature mərhələsinin statusunu dəyişmir.

**Public məkan marşrutu və paylaşımı (2026-12-24):** Məkan detalına koordinat yoxlamalı Google Maps, Waze və Apple Maps keçidləri əlavə edildi. Paylaşım mobil cihazlarda Web Share API, dəstəklənmədikdə Clipboard API istifadə edir; link `?place=<id>` parametrini daşıyır. Public API `place_id` parametrini qəbul edərək paylaşılmış linkdən konkret dərc edilmiş məkanı qaytarır. Kod yeniləndi; build və real cihaz yoxlaması bu sessiyada icra edilməyib.

**Məkanlar — yekun vəziyyət (2026-12-24):** İstifadəçi məkanların yaradılması, idarə edilməsi, abunəlik axını, şəkillər və public kataloq üzrə işlərin tamamlandığını təsdiqləyib. Məkan yaratma/redaktə, şəkil yükləmə/silmə/sıralama, migration və storage link, backend/frontend build və public kataloq sınaqları tamamlanmış kimi qeyd edildi. Public kataloq yalnız `published` məkanları göstərir; axtarış və kateqoriya/ölkə/şəhər filtrləri, Leaflet/OpenStreetMap xəritəsi, marker seçimi və detal paneli mövcuddur. Mobil marker seçimi aşağıdan açılan bottom-sheet göstərir; backdrop və aşağı swipe ilə bağlanır. Desktop-da sağ detal paneli saxlanılır. Detal şəkli kliklənəndə bütün sıralanmış şəkillər fullscreen qalereyada açılır; mobil swipe, əvvəlki/növbəti düymələri, sayğac və Escape dəstəklənir. Vahid sidebar menyusu və topbar qaydaları qorunub. Lokal yoxlamaların tamamlandığı istifadəçi tərəfindən təsdiqlənib.

**Kateqoriya marker konfiqurasiyası (2026-12-24):** `business_categories` cədvəlinə `marker_color` və `marker_icon` sahələri əlavə edildi. Mövcud standart kateqoriyalara ilkin dəyərlər verilir; kateqoriya API-si və public məkan API-si bu məlumatları qaytarır. Xəritə markerləri və nəticə siyahısındakı ikonlar DB konfiqurasiyasından istifadə edir. Hazırda rəng/ikon yalnız DB-dən idarə olunur; admin idarəetmə UI-sı sonrakı işdir. Production Cron Job, real recurring bank charge və ümumi production testləri ayrıca mərhələdə qalır.

## 2. OTP kodunu yenidən göndərmək problemi — `DONE`
- [x] Register resend endpoint və VerifyPhone frontend axınını audit etmək
- [x] Forgot Password OTP servisi, challenge və reset UI-sını audit etmək
- [x] Forgot Password üçün ayrıca resend endpoint və API client əlavə etmək
- [x] Forgot Password səhifəsinə 60 saniyə countdown, resend düyməsi və xəta/gözləmə mesajları əlavə etmək
- [x] Register resend SMS delivery failure zamanı əvvəlki OTP hash/attempts/expiry məlumatını qorumaq
- [x] Forgot Password resend SMS delivery failure zamanı əvvəlki OTP-ni etibarlı saxlamaq; uğurlu provayder qəbulundan sonra yeni hash-i aktivləşdirmək
- [x] Resend üçün 60 saniyə server cooldown, 5 OTP/SMS challenge limiti və endpoint throttle tətbiq etmək
- [x] Carbon `diffInSeconds` əvəzinə timestamp hesablaması tətbiq etmək; resend cooldown-un yanlış 285 saniyə kimi göstərilməsi problemini register və forgot-password backend-lərində düzəltmək
- [ ] Lokal sınaq: 60 saniyə tamamlandıqdan sonra resend sorğusunun keçməsi və 60 saniyədən əvvəl düzgün qalan saniyənin göstərilməsi
- [x] PHP syntax xətası düzəldildi (istifadəçi tərəfindən təsdiqləndi); Laravel feature test və frontend TypeScript/build yoxlamaları ayrıca yekun test mərhələsində
- [ ] Register və Forgot Password üçün real SMS resend, cooldown, limit, köhnə kod və SMS provider failure sınaqları

**Tamamlanma qeydi (2026-12-25):** Register və Forgot Password OTP resend axınları, 60 saniyə cooldown hesablamasının düzəlişi və syntax xətasının aradan qaldırılması tamamlandı. Syntax düzəlişinin istifadəçi tərəfindən edildiyi təsdiqlənib. Laravel feature test, frontend build və SMS provayderi ilə tam sınaqlar ayrıca yekun test mərhələsində qalır.

### 3. Profil məlumatlarının yenilənməsi — `DONE`
- [x] Backend profil endpoint-i: ad və e-poçtun update-i; email dəyişəndə email verification statusunu sıfırlamaq
- [x] Telefon dəyişiklik sorğusu və authenticated-user-ə bağlı, hash-lənmiş OTP challenge
- [x] Telefonu yalnız uğurlu OTP təsdiqindən sonra dəyişmək; köhnə nömrəni təsdiqə qədər saxlamaq
- [x] Profil forması: ad, telefon, e-poçt; qeydiyyat ölkəsi və hesab tipi read-only/disabled
- [x] Cari şifrə yoxlaması ilə şifrə yeniləmə endpoint-i və frontend forması
- [x] Telefon OTP ilə şifrə bərpası, kod cəhd limiti və SMS göndəriş limitləri
- [x] Profil, telefon OTP və şifrə bərpası səhifələrini route-lara qoşmaq; ümumi sidebar/topbar və Profil active state
- [x] Profil şifrəsi inputlarına ayrı göstər/gizlət düymələri əlavə etmək
- [x] OTP rate-limit açarlarını versiyalamaq, target phone üzrə ayrılmasını təmin etmək və Retry-After məlumatını frontend-də göstərmək
- [x] Forgot-password və phone-change sorğularının route throttle limitini normallaşdırmaq
- [x] Backend profil, OTP və şifrə bərpası funksionallığı tamamlandı (istifadəçi təsdiqi)
- [x] Frontend profil, OTP və şifrə axınları tamamlandı (istifadəçi təsdiqi)

**OTP rate-limit və password visibility düzəlişi (2026-12-25, main):** Şifrə yeniləmə forması cari/yeni/təkrar şifrə inputları üçün ayrıca göz göstər/gizlət düymələri aldı. OTP limit açarı `account-otp:v2` namespace-ə keçirildi, user/purpose/target phone ilə ayrıldı; 5 göndəriş/24 saat limiti saxlanılır. Phone-change və forgot-password route throttle 10/dəq oldu, backend 429 cavabında `Retry-After` və konkret gözləmə mesajı qaytarır; frontend rate-limit mesajında gözləmə müddətini göstərir. İstifadəçi lokal funksional yoxlamanın tamamlandığını və mərhələnin hazır olduğunu təsdiqlədi.

**Mərhələnin tamamlanma qeydi (2026-12-25):** Profil məlumatlarının redaktəsi, telefonun OTP ilə təsdiqli dəyişdirilməsi, şifrə yeniləmə və OTP ilə şifrə bərpası tamamlandı. Şifrə inputları üçün show/hide, OTP rate-limit düzəlişi və retry müddətinin göstərilməsi də tətbiq edildi. İstifadəçi işi tamamlanmış kimi təsdiqlədi; mərhələ `DONE`-a keçirildi.

### 4. WhatsApp Web-dən scraping/import — `TODO`
- [ ] İstifadə ssenarisini və məlumat mənbəyini dəqiqləşdirmək
- [ ] Mesajlardan yük/marşrut məlumatını çıxarma və strukturlaşdırma
- [ ] Dublikatların aşkarlanması və istifadəçi təsdiqi axını
- [ ] Məxfilik, razılıq və WhatsApp platforma qaydalarını nəzərə almaq
- [ ] İdxal nəticələrinin yoxlanması

### 5. Sənədlər və bilik bazası səhifələri — `TODO`
- [ ] Səhifələrin strukturu və idarəetmə üsulunu müəyyənləşdirmək
- [ ] Sənəd/bilik bazası siyahısı, kateqoriyalar və axtarış
- [ ] Kontentə baxış və uyğun admin idarəetməsi
- [ ] UI və mobil görünüşü yoxlamaq

### 6. Saytın tərcüməsi və multilang — `TODO`
- [ ] Dil seçimi və tətbiq üzrə dilin yadda saxlanması
- [ ] Frontend statik mətnlərini translation sisteminə keçirmək
- [ ] Backend validation və sistem mesajlarını lokallaşdırmaq
- [ ] Dinamik kontent üçün dil strategiyasını müəyyənləşdirmək
- [ ] Bütün səhifələrdə dil dəyişməsini yoxlamaq

### 7. Backend testləri — `TODO`
- [ ] Əsas API, auth, permission, CRUD, subscription və payment testlərini yazmaq
- [ ] Validation və error response testləri
- [ ] Matching və kritik biznes məntiqi testləri
- [ ] Testləri lokalda işlətmək və nəticələri qeyd etmək

### 8. Frontend responsivlik testləri — `TODO`
- [ ] Mobil, tablet və desktop ölçülərində əsas səhifələri yoxlamaq
- [ ] Formlar, cədvəllər, modallar, sidebar və topbar responsivliyi
- [ ] Overflow, layout və interaktiv element problemlərini düzəltmək
- [ ] Yoxlama nəticəsini qeyd etmək

### 9. Production hazırlığı və deploy — `TODO`
- [ ] Production environment və secrets konfiqurasiyası
- [ ] Database migration/backup və deploy proseduru
- [ ] Payment və SMS provayderlərinin production parametrləri
- [ ] HTTPS, təhlükəsizlik, logging, monitoring və error handling
- [ ] Build, smoke test və deploy checklist
- [ ] Deploy nəticəsi və rollback planını qeyd etmək

### 10. Sifarişlərdə naviqator seçimi — `DONE`
- [x] `AssignmentsPage.tsx`-də yük və çatdırılma ünvanı düymələrini naviqator seçim modalına çevirmək
- [x] Google Maps, Waze və Apple Maps keçidlərini mövcud məkan səhifəsindəki ikonlarla tətbiq etmək
- [x] Koordinat olmadıqda ünvan mətnindən istifadə etmək
- [x] Frontend TypeScript/build yoxlamasını icra etmək
- [x] Lokal brauzerdə hər iki düymə və üç naviqator keçidini yoxlamaq

**Tamamlanma qeydi (2026-12-24):** İstifadəçi lokal yoxlamaların uğurla tamamlandığını və funksionallığın hazır olduğunu təsdiqlədi. Hər iki ünvan düyməsi naviqator seçim modalını açır; Google Maps, Waze və Apple Maps seçimi koordinat və ya ünvan məlumatı ilə işləyir.

## Layihə üzrə daimi UI/UX qaydaları
- Bütün səhifələrdə sidebar və topbar eyni quruluşda olmalıdır.
- Səhifə açıldıqda uyğun sidebar elementi (və ya ana bölmə) active olmalıdır.
- Topbar: səhifə adı, dil dropdown-u, saved/favorites, notifications, theme, profil adı və profil dropdown-u.
- Valyuta seçimi olmayacaq; bütün qiymətlər USD ilə göstəriləcək.

## Tamamlanmış işlərin qeydi
| Tarix | Mərhələ | Nəticə | Yoxlama |
|---|---|---|---|
| 2026-12-25 | OTP resend — DONE | Register/Forgot Password resend endpoint və UI, 60 saniyə cooldown, limitlər, SMS failure zamanı əvvəlki OTP-nin qorunması; Carbon cooldown bugfix və syntax xətasının düzəldilməsi. | Syntax xətası istifadəçi tərəfindən düzəldildi; Laravel feature test, frontend build və real SMS sınaqları ayrıca yekun test mərhələsindədir. |\n| 2026-12-25 | Profil məlumatlarının yenilənməsi — DONE | Profil redaktəsi, telefon OTP təsdiqi, şifrə yeniləmə/bərpası, show/hide ikonları və OTP rate-limit mesajları. | İstifadəçi lokal funksional yoxlamanın tamamlandığını təsdiqlədi. |
|---|---|---|---|
| 2026-12-24 | Sifarişlərdə naviqator seçimi — DONE | Yük və çatdırılma ünvanı düymələri üçün Google Maps, Waze və Apple Maps seçim modalı; koordinat yoxdursa ünvan əsasında keçid. | İstifadəçi lokal build və brauzer yoxlamalarının tamamlandığını təsdiqlədi. |
| 2026-12-24 | Public məkan marşrutu və paylaşımı — implementasiya | Detal panelində Google Maps/Waze/Apple Maps istiqamətləri, Web Share/clipboard fallback və konkret məkan deep-link-i. | Kod dəyişiklikləri edildi; frontend build və real cihaz testləri hələ aparılmayıb. |
| 2026-12-24 | Kateqoriya marker rəngi və ikonu — tamamlandı | `business_categories` üçün DB konfiqurasiyası, API ötürülməsi və xəritə/list markerlərində tətbiqi. Admin UI bu mərhələyə daxil deyil. | Kod və migration commit edildi; migration icrası, build və vizual yoxlama layihənin yekun test mərhələsində aparılacaq. |
| 2026-12-24 | Məkan yaratmaq və aylıq abunəlik — DONE | Məkan CRUD və aylıq abunəlik axını, checkout/discount, recurring charge implementasiyası, şəkil idarəetməsi, public xəritə kataloqu, mobil bottom-sheet, fullscreen şəkil qalereyası və DB əsaslı marker konfiqurasiyası tamamlandı. | Əsas lokal yoxlamaların tamamlandığı istifadəçi tərəfindən təsdiqlənib. Real recurring bank charge və hosting Cron Job, eləcə də yekun production testləri ayrıca yekun mərhələdədir. |
| 2026-12-24 | Ödəniş və avtomatik abunəlik yenilənməsi (carrier + business_place) — implementasiya | Hər iki abunəlik növü `subscriptions:charge-due` tərəfindən seçilir; aktiv saxlanılmış Kapital Bank tokeni ilə recurring ödəniş başladılır, bank statusu yoxlanılır və uğurlu ödənişdə abunəlik dövrü tətbiq edilir. | Kod auditi: `ChargeDueSubscriptions` hər iki `kind`-i emal edir; carrier checkout-da token saxlananda `auto_renew=true` və `payment_method_id` yazılır. Real bank recurring sınağı və hosting Cron Job konfiqurasiyası ayrıca təsdiq gözləyir. |

## Yeniləmə qaydası
Hər mərhələ tamamlananda:
1. Statusu `DONE` et və alt tapşırıqları işarələ.
2. Tamamlanma tarixini və qısa texniki nəticəni “Tamamlanmış işlərin qeydi” cədvəlinə əlavə et.
3. Test nəticəsini, varsa, qeyd et; yoxlanmamış hissələri tamamlanmış kimi göstərmə.
4. Növbəti mərhələnin statusunu `IN_PROGRESS` et.


**Ödəniş mexanizmi qeydi (2026-12-24):** Carrier/sürücü və business_place abunəlikləri eyni recurring command-dan istifadə edir. Carrier checkout uğurlu olduqda Kapital Bank-dan qaytarılan stored token `payment_methods`-da saxlanır və abunəliyə bağlanır; bundan sonra saatlıq command həmin tokenlə ödəniş edə bilir. Bu səbəbdən payment recurring implementasiyası tamamlanmış sayılır, lakin shared hosting Cron Job və real recurring charge ayrıca deploy/inteqrasiya yoxlamasıdır.

**Abunəlik expiry bugfix qeydi (2026-12-24, branch: fix/place-subscription-expiry-deactivation):** Grace müddəti bitmiş business_place abunəliyi payment_failed-ə keçərkən bağlı məkanın published statusu artıq pending-ə qaytarılır. Bu sinxronizasiya command-ın grace-expiry mərhələsində, recurring ödənişdə retry limiti bitəndə və HPP payment return final failure verəndə tətbiq edilir. Yalnız published məkan dəyişir; owner tərəfindən deactivated edilmiş məkan bərpa olunmur. tests/Feature/PlaceSubscriptionExpiryTest.php expired grace, hələ grace-da olan abunəlik və manual deactivation hallarını yoxlamaq üçün əlavə edilib. GitHub inteqrasiyası lokal PHP/PHPUnit mühitini işlətmədiyi üçün bu branch-də testin nəticəsi hələ lokal təsdiqlənməyib; yekun test mərhələsində icra olunmalıdır.
