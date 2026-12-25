# Review Lab — automatyczne review nowych PR-ów na GitHubie

Status: ready-for-agent

## Problem Statement

Dziś osoba zlecająca review musi uruchomić CLI dla każdego PR-a, odebrać lokalny raport i przekazać wynik autorowi. Łatwo pominąć nowy PR, przeanalizować niedokończony draft albo powtórzyć kosztowną analizę, gdy zawiodła tylko publikacja wyniku.

Właściciel repozytoriów chce raz wybrać, które projekty objąć automatycznym review, i uruchomić usługę na własnym serwerze. Potrzebuje kontroli nad dostępem do prywatnego kodu, wykorzystaniem konta OpenAI i liczbą równoległych analiz. Autor PR-a chce poznać wynik na GitHubie i wiedzieć, której wersji kodu dotyczy.

## Solution

Administrator uruchamia Review Lab przez Docker Compose, zabezpiecza panel, łączy konto OpenAI i instaluje własną aplikację GitHub w wybranych repozytoriach. Jedna instancja obsługuje jedno konto osobiste albo jedną organizację. Po konfiguracji komputer administratora może być wyłączony.

Dla każdego kwalifikującego się nowego PR-a bot czeka na gotowość, potwierdza utworzenie komentarza i wykonuje jedno review. W tym samym komentarzu publikuje wynik z identyfikatorem ocenianego commita i linkiem do raportu. Gdy raport jest za długi, na GitHubie zostaje podsumowanie, a cały raport może przeczytać administrator w panelu.

Serwer zachowuje pracę po restarcie. Po awarii GitHuba ponawia publikację właściwego komentarza. Administrator może ręcznie odblokować pierwszy komentarz albo ponownie wysłać gotowy wynik bez powtarzania analizy.

## User Stories

### Wdrożenie i dostęp

1. Jako administrator chcę pobrać gotowy obraz i uruchomić go przez Docker Compose, żeby zainstalować usługę bez budowania projektu.
2. Jako administrator chcę wybrać konkretne wydanie lub tag `latest`, żeby kontrolować aktualizacje.
3. Jako administrator chcę użyć własnej obsługi HTTPS albo dołączonego Caddy, żeby wdrożyć usługę zarówno za istniejącym serwerem pośredniczącym, jak i na nowym VPS-ie.
4. Jako administrator chcę zachować konfigurację, zlecenia i raporty na trwałym wolumenie, żeby wymiana kontenera nie usuwała moich danych.
5. Jako właściciel serwera chcę potwierdzić pierwszą konfigurację jednorazowym kodem dostępnym na serwerze, żeby przypadkowy odwiedzający nie przejął instancji.
6. Jako administrator chcę ustawić hasło do panelu, żeby wyłącznie uprawniona osoba zmieniała ustawienia i odczytywała raporty.
7. Jako administrator chcę zresetować zapomniane hasło z hosta Dockera i unieważnić stare sesje, żeby odzyskać dostęp bez ponownej instalacji.
8. Jako administrator chcę połączyć konto OpenAI z instancją na VPS-ie bezpośrednio w panelu przeglądarki, żeby nie instalować na swoim komputerze dodatkowych narzędzi ani nie kopiować plików z tokenami.
9. Jako administrator chcę mieć opcjonalną możliwość użycia prostego tunelu SSH (`ssh -L`), żeby na życzenie przekierować powrót OAuth automatycznie bez ręcznego wklejania adresu.
10. Jako administrator chcę sprawdzić w panelu stan połączenia z OpenAI i w razie potrzeby zalogować się ponownie, żeby usługa mogła działać bez mojego komputera.

### Instalacja GitHub App i zakres review

11. Jako właściciel konta lub organizacji chcę zatwierdzić przygotowaną przez serwer konfigurację prywatnej GitHub App, żeby uniknąć ręcznego przenoszenia kluczy i sekretów.
12. Jako właściciel repozytoriów chcę wybrać je podczas instalacji GitHub App, żeby bot działał wyłącznie w dozwolonych projektach.
13. Jako administrator chcę widzieć stan instalacji i listę repozytoriów oraz przejść do ustawień GitHuba, żeby zmienić zakres integracji w jednym miejscu.
14. Jako właściciel instancji chcę przyjmować wyłącznie autentyczne zdarzenia właściwej instalacji, żeby osoby postronne nie mogły zlecać analiz na mój koszt.
15. Jako właściciel repozytorium chcę objąć automatycznym review tylko PR-y otwarte po włączeniu integracji, żeby uniknąć kosztów analizy zaległych zmian.
16. Jako właściciel repozytorium chcę pomijać PR-y z forków, żeby ograniczyć zużycie modelu do zmian z gałęzi tego repozytorium.
17. Jako administrator chcę domyślnie pomijać PR-y botów i móc włączyć ich ocenę, żeby samodzielnie zdecydować o kosztach review automatycznych aktualizacji.
18. Jako właściciel repozytorium chcę, żeby odebranie aplikacji dostępu zatrzymywało pracę i usuwało snapshoty anulowanych review, żeby dalsza analiza nie korzystała z cofniętego dostępu.
19. Jako właściciel repozytorium chcę po ponownym włączeniu integracji objąć nią tylko nowe PR-y, żeby anulowana praca nie wracała do kolejki.

### Gotowość PR-a i przebieg analizy

20. Jako autor PR-a chcę pracować nad draftem bez komentarzy bota i wywołań modelu, żeby samodzielnie wskazać moment gotowości.
21. Jako autor PR-a chcę zobaczyć potwierdzenie przyjęcia gotowego PR-a do kolejki, żeby wiedzieć, że review zostało zlecone.
22. Jako administrator chcę, żeby analiza ruszała dopiero po potwierdzeniu komentarza przez GitHuba, żeby nie zużywać modelu, gdy bot nie może pisać pod PR-em.
23. Jako autor PR-a chcę wstrzymać oczekujące review przez powrót do draftu i wznowić oczekiwanie po oznaczeniu gotowości, żeby uniknąć przedwczesnej oceny.
24. Jako autor PR-a chcę po zamknięciu lub scaleniu PR-a przed analizą zobaczyć informację o pominięciu w istniejącym komentarzu, żeby wiedzieć, dlaczego bot zakończył oczekiwanie.
25. Jako autor PR-a chcę odzyskać zlecenie po ponownym otwarciu PR-a zamkniętego przed analizą, żeby nadal otrzymać pierwsze review.
26. Jako właściciel repozytorium chcę najwyżej jednego automatycznego review danego PR-a, żeby powtórzone zdarzenia, kolejne commity i zmiany gotowości nie mnożyły kosztów.
27. Jako autor PR-a chcę, żeby analiza uwzględniła zmiany dodane w czasie oczekiwania, żeby wynik dotyczył aktualnej wersji na początku pracy.
28. Jako autor PR-a chcę, żeby po zapisaniu wejścia review zachowało wybraną wersję kodu także po awarii, żeby wnioski dotyczyły jednego zestawu zmian.
29. Jako autor PR-a chcę otrzymać rozpoczęte już review także po zamknięciu, scaleniu lub powrocie do draftu, żeby zachować wynik wykonanej pracy.
30. Jako administrator chcę ograniczyć liczbę równoległych review albo wybrać `Unlimited`, żeby dostosować wykorzystanie zasobów do możliwości serwera.
31. Jako administrator chcę zmienić limit bez zatrzymywania aktywnych analiz, żeby reagować na obciążenie w trakcie pracy.
32. Jako autor kolejnego PR-a chcę, żeby oczekiwanie na publikację komentarza w innym PR-ze nie zajmowało miejsca na analizę, żeby awaria pojedynczego zapisu nie zatrzymała kolejki.

### Raport i komentarz

33. Jako autor PR-a chcę zobaczyć wynik i SHA ocenionego commita w tym samym komentarzu, żeby łatwo powiązać uwagi z wersją kodu.
34. Jako autor PR-a chcę poznać wagę, lokalizację, scenariusz i skutek każdego problemu, żeby ustalić kolejność poprawek i odtworzyć błąd.
35. Jako autor PR-a chcę rozwinąć propozycję naprawy w postaci diffu lub promptu naprawczego, żeby przejść od diagnozy do poprawki.
36. Jako autor PR-a chcę otrzymać jednoznaczny wynik również przy braku znalezionych problemów, żeby odróżnić zakończone review od braku odpowiedzi.
37. Jako autor PR-a chcę widzieć ograniczenia raportu częściowego, żeby wiedzieć, które pliki lub zmiany wymagają dodatkowego sprawdzenia.
38. Jako administrator chcę wybrać angielski lub polski język komentarzy i raportów, żeby dopasować je do zespołu.
39. Jako autor PR-a chcę przeczytać krótkie podsumowanie z liczbą problemów według wagi, gdy raport jest za długi, żeby poznać skalę problemów bez serii komentarzy.
40. Jako administrator chcę otworzyć konkretny raport z każdego komentarza z wynikiem i wrócić do niego po zalogowaniu, żeby nie szukać go w panelu.
41. Jako administrator chcę zobaczyć w panelu pełny raport wraz z ograniczeniami i propozycjami naprawy, żeby mieć dostęp do treści pominiętej w skrócie na GitHubie.
42. Jako autor PR-a chcę zobaczyć bezpieczny opis niepowodzenia, żeby odróżnić błąd analizy od pozytywnego wyniku.

### Odzyskiwanie pracy i utrzymanie

43. Jako administrator chcę zachować przyjęte zlecenia po restarcie, żeby awaria serwera nie wymagała ponownego otwierania PR-ów.
44. Jako administrator chcę, żeby serwer wykorzystał zapisany raport nawet po przerwaniu rozmowy tuż po zapisie, żeby uniknąć kolejnego żądania do modelu.
45. Jako autor PR-a chcę, żeby bot rozpoznał już utworzony komentarz po utracie odpowiedzi GitHuba, żeby uniknąć duplikatów.
46. Jako autor PR-a chcę, żeby bot odtworzył usunięty komentarz przy kolejnej aktualizacji, żeby otrzymać wynik mimo usunięcia wcześniejszej wiadomości.
47. Jako administrator chcę, żeby po przejściowej awarii GitHuba serwer ponawiał zapis przez maksymalnie dobę, żeby odzyskać publikację bez ciągłych żądań do API.
48. Jako administrator chcę ręcznie ponowić nieudaną publikację pierwszego komentarza, żeby umożliwić rozpoczęcie pierwszej analizy po usunięciu przyczyny błędu.
49. Jako administrator chcę ręcznie opublikować zapisany raport po wyczerpaniu prób, żeby dostarczyć wynik bez ponownego zużywania modelu.
50. Jako programista rozwijający Review Lab chcę uruchamiać i wznawiać tę samą logikę review w lokalnym CLI, żeby sprawdzać działanie silnika bez publikowania komentarzy.

## Implementation Decisions

### Zakres instancji

Jedna instancja serwera obsługuje repozytoria jednego właściciela na GitHubie. Właścicielem może być konto osobiste albo organizacja. Użytkownik wybiera repozytoria, w których włącza automatyczne review.

### Integracja z GitHubem

Zgodnie z ADR-0003 instancja rejestruje własną prywatną GitHub App przez manifest.

1. Właściciel wskazuje konto osobiste albo organizację. Serwer przygotowuje manifest z publicznym adresem HTTPS webhooka, subskrypcją `pull_request`, odczytem zawartości repozytorium oraz odczytem i zapisem PR-ów.
2. Właściciel zatwierdza utworzenie aplikacji na GitHubie. Serwer sprawdza powiązanie odpowiedzi z rozpoczętą konfiguracją i wymienia tymczasowy kod na dane aplikacji. Identyfikator aplikacji, klucz prywatny i sekret webhooka muszą przetrwać restart.
3. Właściciel instaluje aplikację na GitHubie. Wybór repozytoriów w ustawieniach instalacji określa zakres automatycznego review. Sama rejestracja aplikacji nie włącza review.
4. GitHub wysyła zdarzenia na publiczny adres HTTPS serwera. Serwer sprawdza podpis webhooka, tożsamość instalacji i dostęp do repozytorium przed przyjęciem zlecenia. Odrzucone zdarzenie nie może uruchomić modelu ani wywołać publikacji.

### Uruchamianie i podział odpowiedzialności

Podstawowe wdrożenie obejmuje jeden kontener Dockera z serwerem i pakietem wykonującym review, SQLite oraz trwały wolumen danych. Nie wymaga zewnętrznej bazy danych ani osobnej usługi do wykonywania review.

Gotowy obraz Review Lab będzie dostępny w GitHub Container Registry (GHCR) z tagami wersji oraz tagiem `latest`. Użytkownik pobiera plik Docker Compose i konfiguruje instancję bez klonowania repozytorium i budowania obrazu. Dostarczamy dwa warianty wdrożenia.

- Sam Review Lab dla użytkowników, którzy już obsługują HTTPS we własnej infrastrukturze.
- Review Lab z dodatkowym kontenerem Caddy, który obsługuje HTTPS i certyfikaty dla skonfigurowanej domeny.

Zgodnie z ADR-0004 przechodzimy na monorepo z pnpm workspaces. Serwer Hono oraz deweloperskie CLI wywołują bezpośrednio wspólny pakiet wykonujący review. Pakiet udostępnia rozpoczęcie review i wznowienie po identyfikatorze, zwraca zwalidowany raport i rozróżnia przerwaną pracę od końcowego błędu. CLI pozostaje narzędziem lokalnym. Serwer odpowiada za uprawnienia instalacji, webhooki, zlecenia, panel i publikację. Nie uruchamia procesu CLI ani nie odczytuje wyniku z terminala.

Wykorzystujemy dotychczasową integrację z GitHubem przez Octokit. Serwer działa w imieniu właściwej instalacji GitHub App. Wspólny pakiet zachowuje obsługę rozmów pi-durable, przygotowania snapshotu, narzędzi odczytu i walidacji raportu.

### Konfiguracja w przeglądarce

Hono generuje strony HTML do pierwszej konfiguracji i późniejszego zarządzania połączeniami. Pierwsza wersja nie wymaga osobnej aplikacji frontendowej.

1. Przy pierwszym uruchomieniu serwer generuje krótkotrwały, jednorazowy kod konfiguracyjny. Osoba z dostępem do serwera odczytuje go na serwerze i wpisuje w przeglądarce. Znajomość publicznego adresu instancji nie wystarcza do przejęcia konfiguracji.
2. Po potwierdzeniu kodu administrator ustawia hasło do panelu. Kolejne logowania do panelu wymagają tego hasła. Restart skonfigurowanej instancji nie otwiera ponownie pierwszej konfiguracji.
3. Administrator podłącza konto OpenAI przez OAuth zgodnie z ADR-0002. Pozostajemy przy integracji `openai` z logowaniem przez ChatGPT. Na zdalnym VPS-ie administrator kończy logowanie przez wklejenie pełnego adresu powrotnego w panelu HTTPS (bez ręcznego wyciągania parametrów i bez kopiowania plików z tokenami) albo opcjonalnie przez tymczasowy tunel SSH na lokalny port powrotny. Nie używamy kluczy API.
4. Administrator rejestruje i instaluje GitHub App zgodnie z opisem integracji. Logowanie do panelu, autoryzacja OpenAI i rejestracja GitHub App służą do niezależnych operacji.

Po konfiguracji administrator może sprawdzić stan połączenia z OpenAI, ponownie się uwierzytelnić, sprawdzić stan instalacji GitHub App, zobaczyć listę włączonych repozytoriów i przejść do ustawień instalacji na GitHubie.

Panel administracyjny jest po angielsku. Domyślnym językiem raportów i komentarzy serwera jest angielski. Administrator może zmienić go na polski dla całej instancji. Ustawienie obejmuje również komunikaty o stanie zlecenia i błędach. Przy przygotowaniu wejścia review zapisujemy użyty prompt z instrukcją językową. Wznowienie korzysta z zapisanego języka.

Panel udostępnia stronę pojedynczego review pod stałym adresem. Zawiera ona odnośnik do PR-a, oceniany commit i cały zapisany raport wraz z ograniczeniami analizy i propozycjami naprawy. Strona nie udostępnia historii rozmowy z modelem.

W pierwszej wersji raport w panelu może odczytać wyłącznie zalogowany administrator. Gdy otworzy link bez aktywnej sesji, po zalogowaniu wraca bezpośrednio do wybranego raportu. Sam dostęp do repozytorium na GitHubie nie daje dostępu do panelu.

Sekcja „Failed publications” pokazuje administratorowi nieudane publikacje pierwszych komentarzy i gotowych raportów. Dla każdej pozycji udostępnia [ponowienie odpowiedniego etapu](#ręczne-ponowienie-publikacji). Przeglądanie pełnej historii review, statystyki zużycia modelu, edycja promptów, porównywanie wyników review dla różnych promptów i izolacja środowiska agenta pozostają poza zakresem tej wersji.

#### Logowanie do OpenAI na VPS-ie

Docker działa na VPS-ie, a OpenAI w trybie otwartego logowania ChatGPT wymaga [lokalnego adresu powrotnego](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) `http://127.0.0.1:1455/auth/callback`. Domyślną ścieżką na VPS-ie jest wklejenie pełnego adresu powrotnego bezpośrednio w panelu HTTPS: panel otwiera logowanie ChatGPT, uprzedza o oczekiwanym błędzie połączenia z `127.0.0.1:1455` na komputerze administratora i udostępnia zamaskowane pole do wklejenia adresu z paska przeglądarki. Serwer weryfikuje sesję administratora, format adresu oraz `state` przed przekazaniem go do `pi-ai`, dzięki czemu błędny link nie przerywa próby logowania, a dane tajne (`code_verifier`, tokeny) nigdy nie opuszczają serwera.

Opcjonalnie administrator, który woli automatyczne przekierowanie bez wklejania, może na czas logowania uruchomić na swoim komputerze jednorazową komendę systemowego SSH (`ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:1455:127.0.0.1:1455 <user>@<vps-host>`), a po zakończeniu zamknąć tunel. Port powrotny na hoście Dockera pozostaje dostępny wyłącznie lokalnie (`127.0.0.1:1455`). Serwer odświeża tokeny samodzielnie i po konfiguracji komputer administratora nie jest potrzebny do wykonywania review.

#### Odzyskiwanie dostępu do panelu

W razie utraty hasła osoba z uprawnieniami do obsługi kontenera uruchamia na hoście Dockera polecenie administracyjne `reset-password` wewnątrz działającej usługi `server` przez Docker Compose. Na VPS-ie może to zrobić przez SSH. Polecenie prosi o nowe hasło i potwierdzenie bez wyświetlania wpisywanych znaków. Po zmianie hasła serwer unieważnia dotychczasowe sesje administratora. Konfiguracja GitHuba, autoryzacja OpenAI i dane review pozostają zachowane.

### Kiedy zlecamy review

- Automatyczne review obejmuje tylko PR-y otwarte po włączeniu integracji dla danego repozytorium. Serwer nie tworzy zleceń dla wcześniej otwartych PR-ów, nawet jeśli po włączeniu integracji ktoś ponownie je otworzy lub oznaczy wcześniejszy draft jako gotowy.
- Zlecenie powstaje przy obsłudze otwarcia PR-a (`opened`). Kolejne zmiany gotowości oraz ponowne otwarcie (`reopened`) mogą dotyczyć wyłącznie istniejącego zlecenia. Każdy kwalifikujący się PR otrzymuje najwyżej jedno automatyczne review.
- Pomijamy PR-y z forków i PR-y w niewybranych repozytoriach.
- Ustawienie „Oceniaj PR-y botów” jest domyślnie wyłączone. Przed utworzeniem zlecenia sprawdzamy typ konta autora PR-a (`pull_request.user.type`). Jeśli GitHub oznaczył je jako `Bot` i ustawienie jest wyłączone, pomijamy PR bez komentarza. Autor commita i osoba, która ostatnio zmieniła stan PR-a, nie wpływają na tę decyzję.
- Kolejne commity w PR-ze nie zlecają następnego review. Zasady ponownej oceny poprawek pozostają poza zakresem tej wersji.

#### Gotowość PR-a

GitHub wysyła [zdarzenia `pull_request`](https://docs.github.com/en/webhooks/webhook-events-and-payloads#pull_request) na adres webhooka GitHub App. Pole `action` określa rodzaj zmiany. Serwer rozpoznaje akcje i aktualizuje istniejące zlecenie danego PR-a.

| Sytuacja przed rozpoczęciem review | Stan zlecenia | Komentarz bota |
|---|---|---|
| Otwarcie jako draft | `waiting_for_ready` | Bez komentarza do pierwszej gotowości. |
| Otwarcie gotowego PR-a | `queued` | Bot publikuje stan zlecenia. |
| Powrót do draftu w kolejce (`converted_to_draft`) | `waiting_for_ready` | Bot aktualizuje istniejący komentarz i informuje o wstrzymaniu. |
| Oznaczenie jako gotowy (`ready_for_review`) | `queued` | Zlecenie trafia na koniec kolejki. Bot tworzy pierwszy komentarz albo aktualizuje istniejący. |
| Zamknięcie lub scalenie przed rozpoczęciem review | `skipped` | Jeśli istnieje komentarz, bot informuje w nim o pominięciu review. |

Zlecenie w stanie `waiting_for_ready` nie zajmuje miejsca w limicie równoległych review. Ponowienie tej samej informacji o gotowości nie zmienia pozycji zlecenia w kolejce ani nie tworzy kolejnego zlecenia. Po rozpoczęciu analizy powrót do draftu, zamknięcie lub scalenie PR-a nie przerywają pracy. Bot kończy analizę i publikuje raport dla ocenionego commita, o ile nadal ma dostęp do repozytorium.

Dla zlecenia `skipped` zachowujemy w SQLite identyfikatory repozytorium i zlecenia, numer PR-a, stan, przyczynę pominięcia, identyfikator komentarza, jeśli powstał, oraz dane potrzebne do rozpoznania powtórzeń. Pominięcie PR-a przed analizą nie wymaga pobrania snapshotu ani utworzenia rozmowy.

Stan `skipped` wymaga pola `skipReason` o wartości `pr_closed`, `pr_merged` albo `access_revoked`. Tylko `pr_closed` pozwala przywrócić zlecenie po ponownym otwarciu PR-a. Jeśli po zamknięciu PR-a cofnięto dostęp do repozytorium, `access_revoked` zastępuje `pr_closed` również w zapisanym zleceniu.

#### Ponowne otwarcie PR-a

Serwer przywraca istniejące zlecenie tylko wtedy, gdy jedyną przyczyną pominięcia było zamknięcie PR-a przed pierwszą analizą i od tego czasu nie cofnięto dostępu do repozytorium. Serwer sprawdza aktualny stan PR-a. Gotowy PR wraca na koniec kolejki, a draft czeka w `waiting_for_ready`. Bot zachowuje identyfikator zlecenia i aktualizuje ten sam komentarz, jeśli wcześniej go opublikował. Ponowne otwarcie nie uruchamia kolejnej analizy po sukcesie ani po błędzie.

[GitHub może dostarczyć webhooki w innej kolejności](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/troubleshooting-webhooks#webhooks-deliveries-are-out-of-order). Przy otwarciu PR-a i zmianie gotowości serwer sprawdza jego aktualny stan, aby uwzględnić zmiany, które mogły nadejść przed `opened`. Przed uruchomieniem analizy serwer ponownie weryfikuje gotowość i stan otwarcia w ramach pobierania danych PR-a. Spóźnione zdarzenie nie może cofnąć rozpoczętego lub zakończonego review do kolejki.

#### Cofnięcie dostępu do repozytorium

Po wykryciu cofnięcia dostępu serwer zatrzymuje oczekujące zlecenia, trwające analizy i publikacje tego repozytorium. Nadaje im stan `skipped` z przyczyną `access_revoked`. Restart serwera nie przywraca anulowanej pracy. Ponowne dodanie repozytorium obejmuje wyłącznie nowe PR-y otwarte od tego momentu.

Po zatrzymaniu pracy serwer usuwa snapshoty anulowanych review. Zachowuje dotychczasowe raporty i rozmowy, które mogą zawierać fragmenty prywatnego kodu. To wyjątek od zasady zachowania snapshotu do wznowienia opisanej w ADR-0001.

### Wybór ocenianej wersji kodu

Po pobraniu oczekującego zlecenia serwer odczytuje aktualny stan PR-a z GitHuba. Jeśli PR jest już zamknięty lub scalony, serwer pomija analizę. Jeśli PR otwarto z commitem A, a przed rozpoczęciem przygotowania wejścia pojawił się commit B, review obejmuje B. Nie trzeba aktualizować kolejki po każdym commicie.

Zgodnie z ADR-0001 review pozostaje związane z SHA zapisanymi wraz ze spójnym wejściem. Pobieranie snapshotu, analiza i ewentualne wznowienie używają tych samych wersji kodu. Kolejny commit po zapisaniu wejścia nie zmienia trwającej oceny. Nieudane przygotowanie snapshotu zatrzymuje review przed wywołaniem modelu.

### Wykonanie review i zapis raportu

- Wejście zawiera tytuł i opis PR-a, wersje źródłową i docelową, wspólnego przodka gałęzi odpowiadającego porównaniu zmian (merge base), listę plików, dostępne patche i prompt. Serwer nie łączy danych pobranych dla różnych wersji PR-a.
- Narzędzia pozwalają listować, odczytywać i przeszukiwać pliki snapshotu oraz pobierać pojedyncze pliki z wersji odniesienia. Agent nie modyfikuje repozytorium ani nie uruchamia jego kodu. Braki pojedynczych patchy lub plików odniesienia mogą prowadzić do raportu częściowego, jeśli dostępne dane wystarczają do użytecznej oceny.
- Pakiet zachowuje obecny kontrakt raportu. Sprawdza strukturę oraz możliwość zastosowania małego diffu do ocenianego pliku bez zapisywania poprawki. Dla małych zmian obowiązuje limit 30 dodanych i usuniętych linii łącznie w jednym pliku. Większe poprawki opisuje prompt naprawczy.
- Niepoprawny raport otrzymuje jedną próbę korekty w tej samej rozmowie. Wznowienie nie odnawia tej próby. Drugi niepoprawny raport kończy analizę błędem.
- Trwały zapis zwalidowanego raportu kończy analizę. Serwer usuwa snapshot i zachowuje raport, rozmowę i wejście. Błąd sprzątania nie wymaga ponownego użycia modelu. Przerwane review zachowuje snapshot do wznowienia z wyjątkiem cofnięcia dostępu.

### Równoległe review

Administrator ustawia w panelu limit równoległych review dla całej instancji. Przy włączonym ograniczeniu podaje dodatnią liczbę całkowitą. Gdy wszystkie miejsca są zajęte, kolejne zlecenia czekają w kolejce. Wyłączenie ograniczenia oznacza `Unlimited`, czyli brak limitu równoległych review po stronie aplikacji. Limity dostawcy modelu i zasoby serwera nadal obowiązują.

Domyślnie działa jedno review naraz. Zwiększenie limitu od razu pozwala rozpocząć kolejne oczekujące review. Obniżenie limitu pozwala dokończyć aktywne review. Następne może się rozpocząć, gdy liczba aktywnych review spadnie poniżej nowego limitu.

### Wynik

Gdy zlecenie pierwszy raz trafia do kolejki gotowych PR-ów, bot publikuje pod PR-em jeden komentarz o oczekiwaniu na review. Serwer musi potwierdzić utworzenie komentarza i zapisać jego identyfikator przed rozpoczęciem review, w tym przed pobraniem snapshotu i wywołaniem modelu.

Po zakończeniu review bot edytuje ten sam komentarz, wskazuje SHA ocenianego commita i zamieszcza problemy albo informację o braku znalezionych problemów. W przypadku raportu częściowego informacja o braku problemów dotyczy wyłącznie ocenionego zakresu.

Przy każdym problemie widać wagę, lokalizację, scenariusz i skutek. Propozycja naprawy w postaci diffu lub promptu naprawczego znajduje się w osobnej, domyślnie zwiniętej sekcji pod opisem problemu.

Każdy komentarz z wynikiem kończy się bezpośrednim linkiem „View in Review Lab” do raportu w panelu, również gdy cała treść mieści się na GitHubie. W polskiej wersji komentarza link ma polską etykietę.

Jeżeli sformatowany raport wraz z nagłówkiem, linkiem i znacznikiem zlecenia nie mieści się w jednym komentarzu, bot publikuje w nim SHA, liczbę problemów według wagi, informację o ewentualnym ograniczeniu zakresu oraz link do raportu. Nie dzielimy raportu na kolejne komentarze. Skrócenie komentarza nie zmienia zakresu wykonanego review.

Jeśli komentarz przeznaczony do aktualizacji został usunięty, bot publikuje nowy komentarz z aktualną treścią i zapisuje jego identyfikator. Najpierw potwierdza dostęp do PR-a i brak komentarza. [Sam kod HTTP 404 nie rozstrzyga, czy komentarz usunięto](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api#404-not-found-for-an-existing-resource).

W razie końcowego błędu analizy zlecenie otrzymuje stan `failed`. Jeśli GitHub jest dostępny, bot aktualizuje ten sam komentarz bezpiecznym opisem kategorii błędu i identyfikatorem review, jeśli został już nadany. Komentarz nie zawiera surowych błędów dostawcy, danych uwierzytelniających ani lokalnych ścieżek serwera. Błąd analizy nie oznacza braku znalezionych problemów.

### Trwała kolejka zleceń

Jeden proces serwera obsługuje kolejkę we wspólnej bazie SQLite. Osobne bazy rozmów opisane w ADR-0001 nadal przechowują kontekst, postęp analizy i raport.

- Przed potwierdzeniem webhooka serwer zapisuje zlecenie albo rozpoznaje powtórzenie. W tej wersji jedno repozytorium i numer PR-a identyfikują jedno automatyczne zlecenie. Identyfikator dostawy GitHuba pozwala rozpoznać ponowienie tej samej dostawy.
- Zlecenie zawiera identyfikatory instalacji i repozytorium, numer PR-a, SHA ze zdarzenia, czas przyjęcia, czas wejścia do kolejki gotowych PR-ów, stan pracy, powiązanie z review oraz stan publikacji i identyfikator komentarza. Dane logowania pozostają poza kolejką.
- Po zatwierdzeniu zapisu zlecenia obsługa webhooka bezpośrednio wywołuje funkcję planującą pracę w tym samym procesie. Wywołują ją również start serwera, zwolnienie miejsca i zmiana limitu. Nie ma cyklicznego odpytywania SQLite ani nasłuchiwania zmian w bazie. Jeśli inny proces zacznie dodawać zlecenia, trzeba będzie zapewnić mu sposób powiadomienia serwera.
- Publikacja pierwszego komentarza odbywa się poza obsługą webhooka. Zlecenie pozostaje w stanie `queued` do potwierdzenia komentarza i uzyskania wolnego miejsca. Oczekiwanie na komentarz nie zajmuje miejsca w limicie analiz. Zapisanie identyfikatora komentarza ponownie wywołuje funkcję planującą pracę.
- Tylko jedno wywołanie naraz przydziela miejsca. Jeśli w trakcie przydzielania pojawi się kolejny sygnał, funkcja sprawdza kolejkę ponownie przed zakończeniem. Pobiera najstarsze oczekujące zlecenia z potwierdzonym komentarzem do wyczerpania miejsc. Rezerwacja zlecenia odbywa się w krótkiej transakcji. Wywołania GitHuba i modelu odbywają się poza transakcją.
- Po przydzieleniu miejsca i ponownym potwierdzeniu gotowości serwer przechodzi do `running`. Przed rozpoczęciem analizy utrwala powiązanie z identyfikatorem review. Po restarcie sprawdza, czy powstał już stan review, czy trzeba wznowić pracę lub opublikować zapisany raport.
- Jeśli GitHub mógł przyjąć komentarz przed utratą połączenia lub restartem serwera, przed ponowieniem zapisu serwer szuka pod danym PR-em komentarza ze znacznikiem zlecenia ukrytym w źródle Markdown. Sprawdza, czy autorem jest bot tej instancji, i zapisuje odnaleziony identyfikator komentarza. Taki komentarz spełnia warunek rozpoczęcia review.

### Publikacja po awarii GitHuba

Po zapisaniu raportu zlecenie pozostaje w stanie `publishing` do potwierdzenia publikacji wyniku w komentarzu albo stwierdzenia końcowego błędu. Dla długiego raportu wystarcza potwierdzenie publikacji komentarza z linkiem. Oczekiwanie na GitHuba zwalnia miejsce w limicie równoległych analiz. Serwer nie uruchamia ponownie modelu. Po potwierdzeniu publikacji serwer oznacza zlecenie jako `completed`. Cofnięcie dostępu do repozytorium podlega zasadom `access_revoked`.

#### Harmonogram ponowień pierwszego komentarza i raportu

Oba etapy korzystają z tego samego harmonogramu. Każdy ma osobne 24 godziny na ponowienia, liczone od pierwszego błędu na tym etapie. W trakcie ponowień pierwszego komentarza zlecenie czeka w `queued`, a w trakcie ponowień raportu pozostaje w `publishing`.

Przed ponowieniem pierwszego komentarza serwer sprawdza aktualny dostęp i stan PR-a. Draft wraca do `waiting_for_ready`, a zamknięcie, scalenie lub cofnięcie dostępu powoduje przejście do `skipped` z odpowiednią przyczyną. W tych przypadkach serwer przerywa próby utworzenia pierwszego komentarza. Dla gotowego PR-a najpierw sprawdza, czy poprzednia próba utworzenia komentarza się powiodła. Dopiero po potwierdzeniu komentarza zlecenie może otrzymać miejsce na analizę.

- Dla błędów sieciowych i przejściowych błędów serwera GitHuba ponawiamy publikację po 1, 5, 15, 30, 60, 90 i 120 minutach od pierwszego niepowodzenia, a później co 2 godziny do upływu 24 godzin.
- W SQLite zapisujemy postęp publikacji, czas pierwszego błędu i termin kolejnej próby. Scheduler ustawia jeden zegar na najbliższy termin i przelicza go przy zmianie harmonogramu oraz po restarcie. Po dłuższej przerwie podejmuje jedną zaległą próbę zamiast odtwarzać wszystkie pominięte terminy.
- Podczas awarii obejmującej całą instalację jedna zaległa publikacja sprawdza, czy zapis znów działa. Pozostałe czekają. Po sukcesie serwer publikuje je kolejno. Błąd dotyczący tylko jednego PR-a nie zatrzymuje pozostałych.
- Przy ograniczeniu liczby żądań serwer przestrzega [terminów podanych przez GitHuba](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api#handle-rate-limit-errors-appropriately). Ponowienia zapisów kontroluje scheduler, aby automatyczne próby biblioteki nie dublowały wysyłki.

#### Ręczne ponowienie publikacji

Po wyczerpaniu prób lub potwierdzeniu trwałego błędu publikacji zlecenie otrzymuje stan `failed`. Serwer zapisuje etap błędu i zachowuje raport, jeśli już powstał. W sekcji „Failed publications” administrator widzi tylko akcję właściwą dla danego etapu.

| Etap błędu | Akcja | Skutek |
|---|---|---|
| Pierwszy komentarz | „Retry initial comment” | Serwer ponownie sprawdza dostęp i stan PR-a według zasad powyżej. Dla gotowego PR-a wraca do `queued` i potwierdza lub tworzy komentarz. To umożliwia rozpoczęcie pierwszej analizy. |
| Gotowy raport | „Retry publication” | Po sprawdzeniu dostępu serwer wraca do `publishing` i publikuje zapisany wynik bez wywoływania modelu. |

Obie akcje dotyczą istniejącego zlecenia. Żadna nie wznawia analizy zakończonej błędem.

### Zachowanie po restarcie

Stany zlecenia są niezależne od etapów rozmowy pi-durable. Zgodnie z ADR-0005 serwer postępuje następująco.

| Stan zlecenia | Działanie serwera |
|---|---|
| `waiting_for_ready` | Pozostaje poza kolejką do czasu uzyskania gotowości. |
| `queued` | Serwer sprawdza, czy potwierdził utworzenie komentarza. Dopiero po potwierdzeniu może przydzielić zleceniu wolne miejsce. |
| `running` | Serwer najpierw sprawdza zapisany raport. Jeśli go nie ma, rozróżnia przerwaną pracę i końcowy błąd. Tylko przerwaną pracę kontynuuje w ramach limitu współbieżności. |
| `publishing` | Serwer kończy aktualizację komentarza bez uruchamiania modelu. |
| `completed` | Bez zmian. |
| `failed` | Bez zmian. |
| `skipped` | Bez zmian. |

Przy wydzielaniu wspólnego pakietu trzeba poprawić odzyskiwanie raportu. Jeśli narzędzie utrwaliło zwalidowany raport, a rozmowa nie zdążyła uzyskać stanu `done`, zarówno serwer, jak i CLI mają odczytać raport bez kolejnego żądania do modelu.

## Testing Decisions

### Główny punkt weryfikacji

Proponowana granica testów obejmuje publiczny interfejs HTTP całej instancji Review Lab. Scenariusz wysyła podpisane zdarzenie GitHuba albo wykonuje czynność w panelu. Obserwuje odpowiedź, komentarze opublikowane w imieniu aplikacji, widok raportu, żądania do dostawcy modelu i zachowanie po ponownym uruchomieniu serwera.

W tym przebiegu uczestniczą obsługa webhooków, panel, planowanie zleceń, wspólny pakiet review, zapis stanu i publikacja. Używamy rzeczywistej tymczasowej bazy SQLite i katalogu danych, które można otworzyć ponownie po restarcie. Kontrolujemy odpowiedzi zewnętrznych usług GitHuba i OpenAI oraz upływ czasu. Dzięki temu scenariusze obejmujące 24 godziny ponowień są powtarzalne, nie wymagają płatnych analiz ani publikowania na rzeczywistych PR-ach.

Dobry test opisuje skutek widoczny dla użytkownika lub zewnętrznej usługi. Przykładowo po utracie odpowiedzi na utworzenie komentarza i restarcie pod PR-em pozostaje jeden komentarz własnego bota, a analiza rusza raz. Test nie zależy od liczby wywołań wewnętrznych funkcji, treści zapytań SQL ani sposobu ustawiania zegara.

### Scenariusze akceptacyjne

| Obszar | Oczekiwane zachowanie |
|---|---|
| Pierwsza konfiguracja i sesje | Wygasły lub wykorzystany kod nie otwiera konfiguracji. Restart zachowuje ustawienia. Reset hasła unieważnia poprzednie sesje i zachowuje integracje oraz raporty. |
| Instalacja i selekcja | Odpowiedź manifestu musi należeć do rozpoczętej konfiguracji. Sama rejestracja nie aktywuje review. Błędny podpis, obca instalacja, wyłączone repozytorium, fork, wcześniejszy PR i domyślnie PR bota nie powodują komentarza ani analizy. |
| Gotowość | Draft czeka bez komentarza. Gotowość powoduje jeden wpis bota. Ponowny draft wstrzymuje pracę. Bieżący stan PR-a rozstrzyga spóźnione zdarzenia. Powtórzenie nie przesuwa zlecenia ani nie dubluje review. |
| Zamknięcie i odebranie dostępu | Ponowne otwarcie przywraca tylko zlecenie pominięte po zamknięciu przed analizą. Trwające review kończy się po scaleniu lub zmianie na draft. Cofnięcie dostępu zatrzymuje pracę, usuwa snapshot i uniemożliwia wznowienie po ponownym dodaniu repozytorium. |
| Pierwszy komentarz | Do jego potwierdzenia nie ma pobrania snapshotu ani żądania do modelu. Następny gotowy PR może ruszyć. Po utracie odpowiedzi serwer rozpoznaje własny komentarz i ignoruje skopiowany znacznik obcego autora. |
| Kolejka | Przy limicie jeden kolejne gotowe PR-y czekają w kolejności uzyskania gotowości. Podniesienie limitu lub wybór `Unlimited` odblokowuje pracę. Obniżenie nie przerywa już rozpoczętych analiz. |
| Wersja kodu | Commit dodany w kolejce trafia do oceny. Commit dodany po zapisie wejścia nie zmienia ocenianego SHA ani nie uruchamia drugiego review. Awaria snapshotu poprzedza jakiekolwiek wywołanie modelu. |
| Raport | Problemy, brak problemów, ograniczony zakres i błąd analizy dają rozróżnialne komunikaty. Niepoprawny raport ma jedną próbę korekty także po restarcie. Język pozostaje zgodny z zapisanym wejściem. |
| Komentarz i panel | Pełny wynik i wynik przekraczający limit komentarza mają link do właściwego raportu. Skrócenie zachowuje liczbę problemów i ograniczenia. Po logowaniu administrator wraca do pełnego raportu. Bez sesji raport pozostaje niedostępny. |
| Utrata komentarza | Po potwierdzeniu usunięcia bot odtwarza komentarz. Sama niejednoznaczna odpowiedź o braku zasobu nie wystarcza do ponownego utworzenia. |
| Restart | Sprawdzenie przerwania przed analizą, w jej trakcie, po trwałym zapisie raportu przed zakończeniem rozmowy i podczas publikacji. Gotowy raport nie powoduje kolejnego żądania do modelu. Końcowy błąd i zakończone zlecenie pozostają zamknięte. |
| Awaria GitHuba | Osobne okna ponowień, restart w trakcie oczekiwania, jedna próba po przerwie, wspólna awaria instalacji i limity API nie powodują serii zaległych zapisów. Po wyczerpaniu prób panel udostępnia właściwą akcję dla danego etapu. |
| Ręczne ponowienie | Ponowienie pierwszego komentarza uwzględnia aktualny stan PR-a i może odblokować pierwszą analizę. Ponowienie publikacji raportu wykorzystuje wyłącznie zapisany wynik. |

### Istniejące wzorce i sprawdzenia poza HTTP

W repozytorium nie ma obecnie zestawu automatycznych testów aplikacji ani polecenia do ich uruchamiania. Punktem odniesienia są istniejące przebiegi CLI rozpoczynania i wznawiania review oraz opis odzyskiwania pracy w ADR-0001. Porównujemy obserwowalne wyniki CLI po wydzieleniu wspólnego pakietu, w tym odczyt zapisanego raportu bez kolejnego wywołania modelu. Nie zakładamy osobnego zestawu testów dla każdej wewnętrznej funkcji.

Poza HTTP trzeba sprawdzić uruchomienie obu wariantów Docker Compose, zachowanie danych po wymianie kontenera, lokalny reset hasła i logowanie OpenAI z oddzielnego komputera. Próba logowania obejmuje dokończenie autoryzacji przez wklejenie poprawnego adresu powrotnego, odrzucenie błędnego adresu lub obcego `state` bez przerwania sesji, anulowanie, przekroczenie czasu oraz opcjonalny powrót przez tunel `ssh -L`. To plan weryfikacji przed wydaniem.

## Out of Scope

- Wspólna usługa dla wielu właścicieli, centralna GitHub App i udostępnianie panelu czytelnikom repozytorium przez logowanie GitHub.
- Automatyczna ocena wcześniejszych PR-ów, PR-ów z forków i kolejnych commitów tego samego PR-a. Ręczne zlecenie przez komentarz `!reviewlab review` pozostaje na przyszłość.
- Wyszukiwanie i ponowne pobieranie zdarzeń, których serwer nie otrzymał. Okna ponowień dotyczą publikacji dla zapisanych zleceń.
- Dzielenie raportu na wiele komentarzy, automatyczne poprawianie kodu, wysyłanie commitów oraz uruchamianie kodu i testów ocenianego projektu przez agenta.
- Izolowanie agenta w osobnej maszynie wirtualnej, współdzielony cache snapshotów, wiele procesów obsługujących kolejkę i zewnętrzna usługa kolejki.
- Pełna historia review w panelu, statystyki zużycia modelu, edytor promptów i porównywanie wyników dla różnych promptów.
- Inni dostawcy modeli, klucze API i ręczne kopiowanie plików z tokenami.

## Further Notes

- Dokument opisuje zakres pierwszej wersji serwera. Obecny produkt lokalny udostępnia CLI. Decyzje ADR-0001 i ADR-0002 obowiązują dla silnika review, a ADR-0003, ADR-0004 i ADR-0005 opisują integrację, podział aplikacji i trwałą kolejkę.
- Projekt nie zakłada osobnej paczki `npx` ani ręcznego kopiowania plików z tokenami. Logowanie na zdalnym VPS-ie odbywa się bezpośrednio przez panel HTTPS (wklejenie adresu powrotnego `manual_code`) z opcjonalnym wsparciem dla standardowej komendy `ssh -L`.
- Jeżeli serwer nie odebrał [zdarzenia otwarcia PR-a](https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries), po restarcie nie ma zlecenia do odzyskania. Planowana w przyszłości komenda ręczna pozwoli objąć takie PR-y review.
- W organizacji autor PR-a bez hasła administratora zobaczy na GitHubie jedynie opublikowaną tam treść. Przy długim raporcie szczegóły pozostaną dostępne administratorowi. Także po odebraniu dostępu do repozytorium zapisane raporty i rozmowy mogą zawierać prywatny kod.
