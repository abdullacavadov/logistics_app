# YolDaş / LogisticsApp — Roadmap

> Bu fayl layihənin iş planının əsas mənbəyidir. Hər yeni işə başlamazdan əvvəl oxunmalı, iş tamamlandıqda isə statusu və nəticəsi burada yenilənməlidir.
>
> **Son yenilənmə:** 2026-12-24  
> **İş qaydası:** Mərhələlər verilmiş ardıcıllıqla icra olunur. İş yalnız kod dəyişiklikləri edildikdə və mümkün yoxlamalar aparıldıqda `DONE` kimi işarələnir. Test istifadəçi tərəfindən tələb olunursa, lokal yoxlama nəticəsi ayrıca qeyd edilir.

## Statuslar
- `TODO` — başlanmayıb
- `IN_PROGRESS` — üzərində işlənir
- `DONE` — tamamlanıb
- `BLOCKED` — maneə var; səbəb qeyd edilməlidir

## İş planı

### 1. Məkan yaratmaq və aylıq abunəlik — `IN_PROGRESS`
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
- [ ] Migration, `php artisan storage:link`, backend və frontend build yoxlamaları
- [ ] Yeni məkan yaratma, redaktə, şəkil silmə/sıralama və legacy şəkilsiz məkan sınaqları
- [x] Public məkan kataloqu üçün yalnız `published` məkanları qaytaran, axtarış və kateqoriya/ölkə/şəhər filtrlərini dəstəkləyən təhlükəsiz API
- [ ] `business_categories` üçün DB-də kateqoriya rəngi və kateqoriyaya uyğun marker ikon/rəngi
- [x] `/business-places` public xəritə kataloqu, məkan axtarışı, kateqoriya/ölkə/şəhər filtrləri, nəticə siyahısı və marker klikində yan detal paneli
- [x] Public kataloqda mobil marker seçimi üçün aşağıdan açılan, backdrop və aşağı swipe ilə bağlanan bottom-sheet; desktop sağ detal paneli saxlanılır
- [x] Məkan detal şəklinə klikdə bütün şəkillər üçün fullscreen carousel, mobil swipe, əvvəlki/növbəti düymələri və Escape bağlanması
- [x] Sidebar-da vahid `Məkanlar` menyusunu public `/business-places` kataloquna yönləndirmək; idarəetmə səhifəsinə keçid public kataloqdan verilir.
- [x] Abunəlik grace müddəti bitəndə business_place məkanını published-dən pending-ə qaytarmaq; manual deactivated statusunu qorumaq
- [x] Grace expiry, hələ grace-da olan abunəlik və manual deactivation üçün Feature test əlavə etmək (lokal icra nəticəsi istifadəçi tərəfindən ayrıca təsdiqlənməlidir)

**Cari texniki vəziyyət (2026-12-23):** İlk implementasiya və istifadəçi testindən sonra UI düzəlişləri GitHub `main` branch-ə commit olunub. Kateqoriya endpoint controller import xətası düzəldilib; ölkə/şəhər LoadForm tipli modal seçicidir, sosial platformalar brand icon dropdown-dan seçilir, xəritə markerini sürüşdürmək olur, koordinatlar input yox span kimi göstərilir. Məkan statusları semantik rəng alır; redaktədə forma və URL xətası sahəsinə scroll edilir; yaradılışdan sonra ayrıca qiymət/endirim/promokod checkout review səhifəsi açılır və bank keçidi istifadəçi təsdiqinə bağlanıb; redaktə zamanı DB koordinatları xəritə markerinə sinxronlanır. Ölkə əmsalı quote/checkout və recurring charge-da nəzərə alınır; country endirimi ölkə ID-si və ISO2 ilə uyğunlaşdırılır; checkout UI subtotal/endirim məbləğini əmsallı qiymətdən hesablayır. Əvvəlki fərqli qiymətli pending bank sifarişi status reconciliation-dan keçir: ödənilibsə normal verified return flow-a keçir, terminal unpaid-dırsa payment/subscription bağlanıb yenilənmiş checkout yaradılır. Bank statusu yoxlanıb hələ açıqdırsa, payment DB-da lokal `failed` kimi supersede edilir, provider order ID/status və checkout audit məlumatı saxlanılır, failure_reason-a köhnə HPP-nin bankda hələ ödəniş qəbul edə biləcəyi və gecikmiş ödənişdə manual refund/reconciliation lazım olduğu yazılır; sonra yeni qiymətə checkout yaradılır. Bu DB əməliyyatı bank sifarişini ləğv etmir və ikiqat ödəniş riskini sıfırlamır. Köhnə superseded sifariş sonradan bankda ödənilibsə, return flow onu verified manual reconciliation kimi saxlayır, subscription period-u ikinci dəfə tətbiq etmir və refund üçün support-a yönəldir. Bank statusu yoxlanmırsa və ya məbləğ/valyuta uyğun gəlmirsə, təhlükəsizlik üçün 409 bloklama saxlanılır. Lokal build/migration/payment testləri hələ təsdiqlənməyib; mərhələ `IN_PROGRESS` saxlanılır.

**Public məkan kataloqu (2026-12-24, implementasiya):** Sidebar-dakı vahid `Məkanlar` menyusu artıq public `/business-places` route-una gedir. Public API yalnız `published` məkanları qaytarır, owner və abunəlik daxili məlumatlarını çıxarmır; axtarış, kateqoriya, ölkə və şəhər filtrlərini qəbul edir. Xəritə Leaflet/OpenStreetMap üzərində qurulub, marker seçimi sağ paneldə məkan məlumatını açır. Public səhifədə `Biznesini əlavə et` düyməsi `/my/business-places` ünvanına aparır. Private idarəetmə route-u da sidebar-da `Məkanlar` bölməsini active saxlayır. Kateqoriya üçün DB-də marker rəngi/ikon konfiqurasiyası, build və API smoke testləri hələ qalıb.

**Məkan şəkilləri (2026-12-24, implementasiya):** `business_place_images` cədvəli əlavə edildi; create API-si minimum 1, maksimum 10 JPG/PNG/WEBP şəkil qəbul edir (hər fayl maksimum 5 MB), fayllar Laravel `public` diskində saxlanılır. Mine API şəkilləri sıralanmış URL-lərlə qaytarır. Update API-si mövcud şəkillərin ID-lərini və yeni yüklənən faylları qəbul edir, yekun sıralamanı `sort_order` ilə saxlayır, silinən faylları diskdən təmizləyir və yekun sayın 1–10 olmasını yoxlayır. Frontend preview, drag-and-drop sıralama və ilk şəkil üçün “Əsas şəkil” nişanını təqdim edir. Mövcud şəkilsiz məkanlar dəyişdirilməyib; redaktədə ən azı bir şəkil tələb olunur. Lokal migration/build və manual sınaqlar hələ aparılmayıb; public fayl URL-ləri üçün deploy mühitində `php artisan storage:link` tələb olunur.

#
**Public məkan kataloqu — mobil detal paneli və şəkil qalereyası (2026-12-24, implementasiya):** Mobil/tablet breakpoint-də marker seçildikdə detal paneli aşağıdan animasiya ilə açılan bottom-sheet kimi göstərilir; backdrop klikində və panelin yuxarı tutacağından aşağı swipe ediləndə bağlanır. Desktop-da sağ detal paneli saxlanılıb. Detal kartındakı əsas şəkil kliklənəndə sıralanmış bütün şəkillər fullscreen qalereyada açılır; əvvəlki/növbəti düymələri, mobil üfüqi swipe, şəkil sayğacı, backdrop və Escape ilə bağlanma əlavə edilib. Sidebar/topbar strukturu dəyişdirilməyib. GitHub kod dəyişikliyi tamamlanıb; lokal frontend build və real mobil/desktop vizual-interaksiya sınaqları hələ aparılmayıb, buna görə test statusu açıqdır.

## 2. OTP kodunu yenidən göndərmək problemi — `TODO`
- [ ] OTP resend endpoint və frontend axınını yoxlamaq
- [ ] Müddət, limit, əvvəlki kodun etibarsızlaşdırılması və SMS göndərişini yoxlamaq
- [ ] Xətaları istifadəçiyə uyğun mesajlarla göstərmək
- [ ] Sınaq və nəticəni qeyd etmək

### 3. Profil məlumatlarının yenilənməsi — `TODO`
- [ ] Backend profil update endpoint-i və icazələri yoxlamaq
- [ ] Frontend forması, validasiya və uğur/xəta mesajlarını hazırlamaq
- [ ] Məlumatların təhlükəsiz saxlanmasını və yenidən yüklənməsini yoxlamaq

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

## Layihə üzrə daimi UI/UX qaydaları
- Bütün səhifələrdə sidebar və topbar eyni quruluşda olmalıdır.
- Səhifə açıldıqda uyğun sidebar elementi (və ya ana bölmə) active olmalıdır.
- Topbar: səhifə adı, dil dropdown-u, saved/favorites, notifications, theme, profil adı və profil dropdown-u.
- Valyuta seçimi olmayacaq; bütün qiymətlər USD ilə göstəriləcək.

## Tamamlanmış işlərin qeydi
| Tarix | Mərhələ | Nəticə | Yoxlama |
|---|---|---|---|
| 2026-12-24 | Ödəniş və avtomatik abunəlik yenilənməsi (carrier + business_place) — implementasiya | Hər iki abunəlik növü `subscriptions:charge-due` tərəfindən seçilir; aktiv saxlanılmış Kapital Bank tokeni ilə recurring ödəniş başladılır, bank statusu yoxlanılır və uğurlu ödənişdə abunəlik dövrü tətbiq edilir. | Kod auditi: `ChargeDueSubscriptions` hər iki `kind`-i emal edir; carrier checkout-da token saxlananda `auto_renew=true` və `payment_method_id` yazılır. Real bank recurring sınağı və hosting Cron Job konfiqurasiyası ayrıca təsdiq gözləyir. |

## Yeniləmə qaydası
Hər mərhələ tamamlananda:
1. Statusu `DONE` et və alt tapşırıqları işarələ.
2. Tamamlanma tarixini və qısa texniki nəticəni “Tamamlanmış işlərin qeydi” cədvəlinə əlavə et.
3. Test nəticəsini, varsa, qeyd et; yoxlanmamış hissələri tamamlanmış kimi göstərmə.
4. Növbəti mərhələnin statusunu `IN_PROGRESS` et.


**Ödəniş mexanizmi qeydi (2026-12-24):** Carrier/sürücü və business_place abunəlikləri eyni recurring command-dan istifadə edir. Carrier checkout uğurlu olduqda Kapital Bank-dan qaytarılan stored token `payment_methods`-da saxlanır və abunəliyə bağlanır; bundan sonra saatlıq command həmin tokenlə ödəniş edə bilir. Bu səbəbdən payment recurring implementasiyası tamamlanmış sayılır, lakin shared hosting Cron Job və real recurring charge ayrıca deploy/inteqrasiya yoxlamasıdır.

**Abunəlik expiry bugfix qeydi (2026-12-24, branch: fix/place-subscription-expiry-deactivation):** Grace müddəti bitmiş business_place abunəliyi payment_failed-ə keçərkən bağlı məkanın published statusu artıq pending-ə qaytarılır. Bu sinxronizasiya command-ın grace-expiry mərhələsində, recurring ödənişdə retry limiti bitəndə və HPP payment return final failure verəndə tətbiq edilir. Yalnız published məkan dəyişir; owner tərəfindən deactivated edilmiş məkan bərpa olunmur. tests/Feature/PlaceSubscriptionExpiryTest.php expired grace, hələ grace-da olan abunəlik və manual deactivation hallarını yoxlamaq üçün əlavə edilib. GitHub inteqrasiyası lokal PHP/PHPUnit mühitini işlətmədiyi üçün bu branch-də testin nəticəsi hələ lokal təsdiqlənməyib; roadmap mərhələsi IN_PROGRESS qalır.
