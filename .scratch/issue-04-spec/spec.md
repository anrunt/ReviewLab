# Review Lab — pierwsza konfiguracja i dostęp administratora

Status: ready-for-agent

Projekt nadrzędny — Automatic Review, ticket 04 „Pierwsze uruchomienie Hono i logowanie administratora”, historyjki 5 i 6.

## Problem Statement

Właściciel uruchamia Review Lab na VPS-ie. Serwer może być dostępny w internecie, zanim właściciel po raz pierwszy otworzy panel. Gdyby pierwszy odwiedzający mógł ustawić hasło, obca osoba mogłaby przejąć instancję i uzyskać kontrolę nad przyszłymi integracjami i raportami review.

Właściciel ma dostęp do terminala serwera przez SSH, a z przeglądarki korzysta na swoim komputerze. Potrzebuje działającego na tym komputerze linku, sposobu odzyskania go po zamknięciu terminala i pewności, że po restarcie nadal jest jedynym administratorem.

## Solution

Właściciel odczytuje na serwerze jednorazowy link ważny przez 15 minut. Otwiera go na swoim komputerze, ustawia hasło i od razu trafia do anglojęzycznego panelu. Jeśli nie może kliknąć linku, wpisuje kod ręcznie. Kopia obu pozostaje dostępna w prywatnym pliku na serwerze do wykorzystania lub wygaśnięcia kodu.

Od tej chwili administrator loguje się samym hasłem. Sesja działa do 24 godzin i przeżywa restart serwera. Wylogowanie kończy ją natychmiast. Po zapisaniu hasła pierwsza konfiguracja pozostaje zamknięta.

## User Stories

### Uruchomienie i dostęp z komputera właściciela

1. Jako właściciel chcę uruchomić Review Lab lokalnie z domyślnymi ustawieniami, żeby poznać panel bez konfigurowania domeny.
2. Jako właściciel VPS-a chcę wskazać publiczny adres HTTPS niezależnie od wewnętrznego portu serwera, żeby link z terminala działał w przeglądarce na moim komputerze.
3. Jako właściciel chcę korzystać z tego samego panelu pod automatycznym adresem, własną domeną lub przez własny serwer pośredniczący, żeby wybrać wdrożenie odpowiednie dla mojej infrastruktury.
4. Jako właściciel chcę wskazać trwały katalog danych, żeby kolejne uruchomienia korzystały z tej samej konfiguracji.
5. Jako właściciel chcę otrzymać jasny błąd przy niedostępnej bazie, żeby awaria zapisu lub odczytu nie otworzyła ponownie konfiguracji.

### Potwierdzenie dostępu do serwera

6. Jako właściciel chcę zobaczyć link, kod i termin ważności w interaktywnym terminalu, żeby rozpocząć konfigurację bez szukania pliku.
7. Jako właściciel chcę odzyskać aktywny link i kod po zamknięciu terminala, żeby kontynuować konfigurację bez restartu.
8. Jako właściciel chcę uruchamiać usługę w tle bez ujawniania kodu w logach, żeby dostęp do logów nie wystarczał do przejęcia instancji.
9. Jako właściciel chcę otworzyć link i od razu zobaczyć formularz hasła, żeby nie przepisywać kodu.
10. Jako właściciel chcę wpisać kod ręcznie, żeby dokończyć konfigurację również wtedy, gdy terminal nie obsługuje klikalnych linków.
11. Jako właściciel chcę, żeby kod znikał z paska adresu po otwarciu linku, żeby nie skopiować go przypadkiem razem z adresem strony.
12. Jako właściciel chcę zablokować osobom znającym jedynie adres panelu możliwość ustawienia hasła, podłączenia integracji i odczytu danych, żeby móc bezpiecznie uruchomić usługę przed pierwszą wizytą.
13. Jako właściciel chcę, żeby błędny, wykorzystany lub wygasły kod był odrzucany również przy bezpośrednim wywołaniu API, żeby pominięcie formularza nie omijało zabezpieczeń.
14. Jako właściciel chcę po wygaśnięciu kodu lub przerwaniu konfiguracji uzyskać nowy link przez restart nieskonfigurowanej instancji, żeby odzyskać możliwość ustawienia hasła.

### Ustawienie hasła

15. Jako właściciel chcę dokończyć konfigurację tylko w przeglądarce, w której potwierdziłem kod, żeby inna osoba nie mogła wykorzystać tego potwierdzenia.
16. Jako właściciel chcę poznać minimalną długość hasła przed wysłaniem formularza, żeby móc od razu wybrać poprawne hasło.
17. Jako właściciel chcę potwierdzić hasło i poprawić pomyłkę bez ponownego wpisywania kodu, żeby nie stracić dostępu przez literówkę.
18. Jako właściciel chcę, żeby przy równoczesnych próbach konfiguracji tylko jedna mogła zakończyć się sukcesem, żeby drugie żądanie nie podmieniło hasła.
19. Jako administrator chcę od razu po ustawieniu hasła wejść do panelu, żeby nie wpisywać go ponownie.
20. Jako administrator chcę, żeby ponowne otwarcie starego linku po konfiguracji prowadziło do panelu albo logowania, żeby nie można było ponownie utworzyć administratora.

### Sesja i codzienny dostęp

21. Jako administrator chcę logować się samym hasłem, żeby nie pamiętać nazwy jedynego konta.
22. Jako administrator chcę, żeby wielokrotne próby zgadywania kodu lub hasła były ograniczane, żeby utrudnić przejęcie instancji.
23. Jako administrator chcę, żeby każda chroniona operacja wymagała ważnej sesji, żeby znajomość adresu API nie dawała dostępu do panelu.
24. Jako administrator chcę zachować ważną sesję po restarcie, żeby nie logować się ponownie po każdej aktualizacji.
25. Jako administrator chcę, żeby sesja wygasała po 24 godzinach, żeby pozostawiona przeglądarka nie dawała bezterminowego dostępu.
26. Jako administrator chcę wylogować się z panelu i natychmiast unieważnić bieżącą sesję, żeby jej wcześniejsza kopia przestała działać.
27. Jako administrator chcę, żeby obca strona internetowa nie mogła wysyłać skutecznych poleceń w moim imieniu, gdy jestem zalogowany.
28. Jako administrator chcę otwierać i odświeżać strony panelu bez utraty właściwego widoku, żeby móc korzystać z bezpośrednich linków.

### Rozwój i utrzymanie

29. Jako programista chcę rozwijać panel z automatycznym odświeżaniem i korzystać z działającego API pod tym samym adresem przeglądarki, żeby sprawdzać rzeczywisty przebieg logowania.
30. Jako operator chcę uruchamiać zbudowany panel i API w jednym procesie serwera, żeby wdrożenie nie wymagało osobnej usługi frontendowej.
31. Jako programista chcę sprawdzać typy i budować panel po czystej instalacji zależności, żeby wykrywać problemy z trasami również w CI.
32. Jako programista chcę zachować dotychczasowe uruchamianie CLI i dostęp do danych review, żeby móc nadal pracować nad silnikiem niezależnie od panelu.

## Implementation Decisions

### Aplikacja i konfiguracja środowiska

- Monorepo pnpm z ADR-0004 otrzymuje pakiety serwera i panelu. CLI i wspólny silnik review zachowują dotychczasowe działanie. Dostęp administratora jest niezależny od uwierzytelniania u dostawcy modelu.
- Serwer Node.js z Hono i adapterem dla Node.js obsługuje API JSON oraz zbudowany panel. Zod 4 waliduje konfigurację i dane wejściowe. Serwer egzekwuje reguły nawet wtedy, gdy klient pomija walidację formularza.
- Panel jest aplikacją jednostronicową w React i TypeScript, budowaną przez Vite. TanStack Router definiuje trasy na podstawie plików. Tailwind CSS odpowiada za wygląd, a przeglądarkowe `fetch` za komunikację z API. Panel jest anglojęzyczny i responsywny.
- W produkcji Hono zwraca stronę startową aplikacji dla bezpośrednich wejść na trasy panelu. Nieznana trasa API zwraca błąd API. Zasoby statyczne i strona startowa nie zawierają prywatnych danych.
- Podczas pracy lokalnej Vite przekazuje żądania API do Hono. Adres widoczny w przeglądarce jest wtedy adresem Vite. Generowanie drzewa tras musi działać także na czystym checkoutcie przed sprawdzaniem typów. Kontrole projektu obejmują kod React i TypeScript obu pakietów.

| Zmienna | Ustawienie lokalne | Znaczenie |
|---|---|---|
| `PUBLIC_URL` | `http://localhost:3000` przy obsłudze panelu przez Hono | Zewnętrzny adres aplikacji używany do linków, weryfikacji pochodzenia żądań i ustawień cookies. W trybie Vite wskazuje adres Vite. |
| `HOST` | `127.0.0.1` | Interfejs nasłuchiwania procesu. W kontenerze może to być `0.0.0.0`. |
| `PORT` | `3000` | Port procesu Hono, niezależny od portu publicznego. |
| `DATA_DIR` | Dotychczasowy katalog danych Review Lab | Trwała baza serwera i tymczasowy plik z kodem. |

Publiczne wdrożenie korzysta z HTTPS. Serwer pośredniczący może kończyć połączenie TLS i przekazywać ruch wewnętrznie po HTTP. Nagłówki przekazane przez niezaufanego klienta nie mogą zmienić adresu linku ani osłabić zabezpieczeń cookies. Informacje o protokole od serwera pośredniczącego uwzględniamy wyłącznie w zaufanej konfiguracji.

### Pierwsza konfiguracja i trwałość

| Stan | Co może zrobić właściciel | Co kończy ten stan |
|---|---|---|
| Brak administratora, aktywny kod | Otworzyć link lub wpisać kod na stronie konfiguracji | Jednorazowe potwierdzenie, upływ 15 minut lub restart |
| Kod potwierdzony | Ustawić hasło w przeglądarce z ważną sesją konfiguracji | Zapis hasła, upływ 10 minut od potwierdzenia lub restart |
| Brak administratora i ważnego uprawnienia | Odczytać instrukcję odnowienia dostępu na serwerze | Restart wydaje nowy kod |
| Administrator zapisany | Zalogować się lub korzystać z ważnej sesji | Pierwsza konfiguracja pozostaje zamknięta również po restarcie i wylogowaniu |

1. Przy starcie serwer otwiera bazę SQLite przez `node:sqlite`. Nowa instancja może utworzyć bazę. Błąd otwarcia, odczytu lub rozpoznania istniejącej bazy zatrzymuje start przed wydaniem kodu. Zgodnie z ADR-0002 baza i pliki pomocnicze są dostępne tylko dla właściciela. Tryb bazy to `0600` przed otwarciem przez SQLite.
2. Jeśli brakuje administratora, serwer generuje losowy kod za pomocą `node:crypto`. W pamięci procesu przechowuje skrót SHA-256 i termin ważności. Restart przed ukończeniem konfiguracji unieważnia stary kod i tymczasową sesję konfiguracji.
3. Prywatny plik z uprawnieniami `0600` zawiera aktywny kod, pełny link i termin ważności. Interaktywny terminal pokazuje je bezpośrednio. W tle serwer podaje wyłącznie informację, gdzie odczytać plik. Po wykorzystaniu lub wygaśnięciu kodu serwer usuwa plik. Przy starcie skonfigurowanej instancji usuwa też ewentualną pozostałość po awarii.
4. Link prowadzi do `/setup#code=…`. Przeglądarka pobiera kod z fragmentu adresu, usuwa fragment z bieżącego wpisu historii i wysyła kod raz w treści żądania weryfikacji. Samo pobranie strony nie zużywa kodu. Wejście bez fragmentu lub nieudana weryfikacja udostępnia formularz ręczny.
5. Serwer sprawdza termin, porównuje skróty w stałym czasie i pozwala tylko jednemu żądaniu zużyć kod. Wydaje tej przeglądarce tymczasowe cookie `setup_session`. Sesja konfiguracji uprawnia wyłącznie do ustawienia hasła. Błąd formularza pozwala poprawić dane do końca jej ważności.
6. Hasło musi mieć co najmniej 15 znaków i zgadzać się z potwierdzeniem. Serwer używa Argon2id z losową solą. Przed zapisem ponownie sprawdza uprawnienie do konfiguracji. W jednej transakcji SQLite zapisuje administratora i pierwszą sesję administratora. Ograniczenie w bazie pozwala na najwyżej jeden rekord administratora. Równoczesna próba nie może nadpisać hasła ani uzyskać drugiej sesji z tej samej konfiguracji.
7. Po udanym zapisie serwer unieważnia sesję konfiguracji, wydaje nowe cookie administratora i trwale zamyka operacje konfiguracji. Awaria po zapisie pozwala zalogować się ustalonym hasłem.

### Kontrakt panelu i API

| Operacja HTTP | Dane i wynik widoczny dla klienta |
|---|---|
| `GET /api/auth/status` | `configured` oznacza istnienie administratora. `authenticated` i `setupInProgress` dotyczą wyłącznie ważnych sesji bieżącej przeglądarki. Odpowiedź nie zawiera sekretów. |
| `POST /api/setup/verify` | Przyjmuje `code`. Poprawny kod wydaje tymczasową sesję. Błędny, zużyty lub wygasły kod nie nadaje uprawnień. |
| `POST /api/setup/password` | Przyjmuje `password` i `confirmPassword`. Wymaga sesji konfiguracji. Sukces otwiera zalogowany panel. |
| `POST /api/login` | Przyjmuje `password`. Wydaje sesję po poprawnym sprawdzeniu hasła zapisanej instancji. |
| `POST /api/logout` | Unieważnia bieżącą sesję po stronie serwera i usuwa cookie przeglądarki. |

- `/setup` obsługuje link i ręczne wpisanie kodu. `/setup/password` wymaga ważnej sesji konfiguracji. Po skonfigurowaniu obie strony kierują do `/login` lub do zalogowanego panelu. Obie operacje API konfiguracji pozostają zablokowane.
- `/login` wyświetla formularz hasła. Po zalogowaniu domyślnym celem jest `/`. Ewentualny adres powrotu musi wskazywać dozwoloną trasę tej samej aplikacji.
- `/` to chroniony panel z możliwością wylogowania. TanStack Router sprawdza sesję przed otwarciem chronionych widoków. Hono niezależnie autoryzuje każdą chronioną operację. Błąd pobrania statusu nie oznacza zgody na dostęp ani zgody na pierwszą konfigurację.

### Sesje i bezpieczeństwo HTTP

- SQLite przechowuje dane administratora potrzebne do sprawdzenia hasła oraz skróty SHA-256 losowych identyfikatorów sesji i ich terminy wygaśnięcia. Sesja administratora wygasa 24 godziny od wydania. Restart nie wydłuża tego czasu.
- Identyfikatory trafiają do cookies z `HttpOnly` i `SameSite=Lax`, ograniczonych do hosta aplikacji. Dla publicznego HTTPS obowiązuje `Secure`. Panel nie zapisuje sekretów w lokalnym magazynie przeglądarki.
- Serwer ogranicza częstotliwość prób weryfikacji kodu i logowania. Używa mechanizmów Hono do obsługi cookies i nagłówków bezpieczeństwa. Dla operacji panelu zmieniających stan wymaga JSON i jawnie sprawdza zgodność nagłówka `Origin` z adresem aplikacji. Chroni to przed wymuszaniem operacji przez obce strony.
- Odpowiedzi błędów i zwykłe logi nie ujawniają kodów, haseł, identyfikatorów sesji ani skrótów. Odpowiedzi HTTP nie ujawniają wewnętrznych ścieżek serwera.

## Testing Decisions

Na tym etapie weryfikacja jest ręczna. Nie powstają nowe testy automatyczne ani infrastruktura testowa. Sprawdzamy działającą instancję Review Lab z prawdziwym SQLite w odizolowanym katalogu danych. Przy restarcie uruchamiamy nowy proces z tym samym katalogiem.

W przeglądarce przechodzimy przez panel jak właściciel. Następnie wysyłamy żądania bezpośrednio do tego samego serwera, żeby sprawdzić, co się stanie po pominięciu formularza. Przykładowo ukrycie strony hasła nie wystarczy, jeśli serwer nadal przyjmie hasło bez potwierdzonego kodu. W terminalu sprawdzamy sposób wydania kodu i zachowanie prywatnego pliku.

Oceniamy widok, odpowiedź HTTP, rzeczywiste uprawnienia przeglądarki i trwałość wyniku. Sposób podziału funkcji, treść zapytań SQL i liczba wywołań wewnętrznych pozostają swobodne. Wzorcem są istniejące scenariusze `review:success` i `review:crash-after-report`, które sprawdzają wynik całego przebiegu oraz odzyskanie danych w kolejnym procesie. Dotyczą silnika review i nie pokrywają logowania administratora.

### Kryteria odbioru

| Historyjki | Czynność | Oczekiwany wynik |
|---|---|---|
| 1–5, 29–32 | Uruchom panel lokalnie, przez Vite i z produkcyjnego buildu za serwerem pośredniczącym. | Link wskazuje adres widoczny w przeglądarce. Odświeżenie trasy działa. Nieznana operacja API nie zwraca strony panelu. CLI nadal działa jak dotychczas. |
| 6–8 | Porównaj start interaktywny ze startem w tle. Odczytaj plik jako właściciel. | W terminalu jest link i kod, a w zwykłych logach brak sekretu. Prywatny plik pozwala odzyskać ten sam aktywny link. |
| 9–13, 15 | W osobnych przeglądarkach sprawdź link i formularz ręczny na świeżych instancjach. Spróbuj pominąć weryfikację, wysyłając samo hasło. | Obie poprawne ścieżki otwierają formularz hasła. Kod znika z adresu. Obca przeglądarka nie może zapisać hasła ani uzyskać dostępu do panelu. |
| 13–15, 22 | Podaj błędny, wykorzystany i wygasły kod. Ponów wiele błędnych prób. Po przerwaniu konfiguracji uruchom serwer ponownie. | Brak uprawnień po błędnych próbach, a ich seria podlega ograniczeniu. Stary kod i wcześniejsza sesja konfiguracji przestają działać. Nowy kod umożliwia rozpoczęcie od początku. |
| 15–19 | Sprawdź zbyt krótkie hasło, różne potwierdzenia, poprawkę w ciągu 10 minut i próbę po wygaśnięciu sesji konfiguracji. | Poprawka w ważnej sesji kończy się zalogowaniem. Po jej wygaśnięciu nie można ustawić hasła. |
| 18–20 | Wyślij dwie równoczesne próby użycia tego samego kodu, a potem dwie próby ustawienia różnych haseł w jednej sesji konfiguracji. | Na każdym etapie tylko jedna próba się udaje. Po wylogowaniu działa wyłącznie hasło zapisane przez zwycięskie żądanie. |
| 20–26 | Zaloguj się, zrestartuj serwer, wyloguj się i spróbuj ponownie użyć poprzedniego cookie. Sprawdź też wygasłą sesję i błędne hasło. | Ważna sesja przetrwa restart. Po wylogowaniu lub wygaśnięciu traci dostęp. Błędne hasło nie daje sesji. Pierwsza konfiguracja pozostaje zamknięta. |
| 12, 23, 27–28 | Pomiń panel i wywołaj chronioną operację bez sesji lub ze zmienionym cookie. Wyślij operację z obcego źródła. | Serwer odmawia dostępu. Żądanie z obcej strony nie zmienia stanu. |
| 4–5, 20, 24 | Na odizolowanej kopii danych uruchom serwer z nieczytelną lub uszkodzoną bazą, następnie przywróć prawidłowe dane. | Serwer zatrzymuje start bez wydania kodu. Po przywróceniu danych działa dotychczasowe hasło. |

Po integracji sprawdzamy budowanie panelu, istniejące `pnpm check` i `pnpm tracker validate`. Wyniki ręcznego odbioru zapisujemy bez sekretów. Same kontrole projektu nie potwierdzają działania panelu.

## Out of Scope

- Docker Compose, polecenie odczytu kodu z kontenera, instalator VPS, wykrywanie IP, konfiguracja DNS, Caddy, certyfikaty i publikacja obrazu w GHCR należą do ticketów 05 i 26.
- Reset hasła z hosta należy do ticketu 06. Wiele kont, role, publiczna rejestracja i publiczny formularz resetu pozostają poza zakresem.
- Autoryzacja OpenAI i tunel SSH należą do ticketów 07 i 08. Rejestracja GitHub App, instalacja, webhooki i automatyczne wykonywanie review pozostają w kolejnych ticketach.
- Panel nie obejmuje jeszcze raportów review, zarządzania zleceniami, monitorowania systemu, edytora promptów ani atrap przyszłych funkcji. Powrót z linku do konkretnego raportu należy do ticketu 20.
- Zmiana wersji Node.js w całym projekcie i pisanie nowych testów automatycznych wymagają osobnej decyzji.

## Further Notes

### Powiązanie z Automatic Review

Ticket 02 dostarczył wspólny silnik review. Ticket 04 pozostaje punktem zależności dla 05, 07 i 09. Ta specyfikacja rozwija jego cztery kryteria akceptacji. W zakresie renderowania panelu obowiązuje późniejsza decyzja o React, Vite i TanStack Routerze. Hono udostępnia zbudowany panel i API. Wcześniejszy opis generowania widoków przez Hono w specyfikacji nadrzędnej wymaga ujednolicenia przy aktualizacji projektu.

Przy późniejszym podziale można przypisać historyjki według grup powyżej. Weryfikacja całości musi objąć dostęp z dwóch niezależnych przeglądarek, wygaśnięcie uprawnień i ponowne otwarcie tej samej bazy. Publikacja dokumentu nie zmienia statusu ani zależności ticketu 04.

### Docelowe wdrożenie na VPS-ie

Właściciel łączy się z VPS-em przez SSH. Kreator zapisuje ustawienia w zmiennych środowiskowych używanych również przy kolejnych uruchomieniach. Wariant domyślny wykrywa publiczny IPv4, tworzy nazwę w domenie sslip.io i uruchamia Caddy. Właściciel może zamiast tego podać własną domenę dla Caddy albo gotowy adres HTTPS obsługiwany przez własne proxy lub Tailscale Funnel.

Kreator powinien potwierdzić dostępność HTTPS przed pokazaniem aktywnego linku. Adres w sslip.io zależy od zachowania IP. Przy zmianie adresu trzeba uwzględnić konfigurację aplikacji, serwera pośredniczącego i zarejestrowanej GitHub App. Przeglądarka korzysta z publicznego adresu panelu bez tunelu SSH. Tymczasowy tunel do autoryzacji OpenAI ma odrębne przeznaczenie.
