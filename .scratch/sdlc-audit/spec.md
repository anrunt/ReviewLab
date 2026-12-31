# SDLC Audit — samodzielna weryfikacja zmian i realizacja zadań przez agentów

Status: ready-for-agent

## Problem Statement

Zmiana w silniku review może przejść sprawdzenie typów, a mimo to po restarcie jeszcze raz wysłać płatne żądanie, utracić informację o korekcie albo zwrócić niepełny wynik. Dzisiaj odtworzenie takich sytuacji wymaga znajomości rozmowy pi-durable, danych na dysku i kolejności działań. Recenzent często musi sam sprawdzić, czy agent rzeczywiście dotarł do miejsca awarii.

Programista nie ma też jednej odpowiedzi na pytania, co można już zrealizować i czy połączone zmiany spełniają wymagania. Numery ticketów powtarzają się między funkcjonalnościami, status triage opisuje przeznaczenie zadania, a zależności i dowody trzeba odczytywać osobno. Przy równoległej pracy łatwo pominąć blokadę albo przedwcześnie zamknąć zadanie.

## Solution

Programista uruchamia `pnpm check` lokalnie, przed commitem i w CI. Podczas debugowania agent korzysta ze skilla `$verify`, żeby znaleźć i uruchomić wybrane testy przez `node:test`. Na przykład po zatrzymaniu procesu tuż po zapisie raportu drugi proces ma odzyskać identyczny wynik. Test potwierdza moment przerwania i brak dodatkowych wywołań modelu.

`pnpm tracker` odczytuje lokalne projekty, oblicza zależności i pokazuje pracę dostępną dla agenta. Skill `full-throttle` korzysta z tych informacji, proponuje jeden plan i w zatwierdzonym zakresie prowadzi zadania od odtworzenia problemu do sprawdzenia zintegrowanych zmian. Użytkownik otrzymuje wyniki, dowody oraz decyzje, których agent nie mógł sam podjąć.

## Mapa realizacji

Etapy porządkują zakres. O kolejności rozpoczęcia decydują bezpośrednie zależności z pola **Blocked by** i status zadania. Na początku niezależne są 01, 03, 06, 07 i 24. Przed delegowaniem trzeba jeszcze uwzględnić wspólne pliki i interfejsy.

Tickety 01–30 i 34–37 obejmują bieżący plan. Tickety 31–33 mają status `needs-triage` i osobne warunki podjęcia. Zatwierdzenie podziału i specyfikacji dotyczy dokumentacji. Realizacja wymaga odrębnego zlecenia.

### Etap 1 — Statyczne zabezpieczenia jakości

| Ticket | Wymaga ukończenia | Historyjki |
| --- | --- | --- |
| [01 — Ujednolicenie konfiguracji TypeScript](issues/01-ujednolicenie-typescript.md) | — | 1–2 |
| [02 — Bezpieczne indeksowanie w TypeScript](issues/02-bezpieczne-indeksowanie.md) | 01 | 3 |
| [03 — Rozszerzenie reguł Oxlint](issues/03-reguly-oxlint.md) | — | 4 |
| [04 — Wspólne polecenie sprawdzania projektu](issues/04-wspolne-sprawdzenie.md) | 01, 03 | 5–6 |
| [05 — Automatyczna weryfikacja w CI i pre-commit](issues/05-ci-i-pre-commit.md) | 04 | 7–8 |
| [06 — Aktualizacja ADR-0002](issues/06-aktualizacja-adr-0002.md) | — | 9 |
| [34 — Blokada scalania PR-a bez pomyślnego `pnpm check`](issues/34-wymagany-check-przed-scaleniem.md) | 05 | 8 |

### Etap 2 — Scenariusze w node:test i skill $verify

| Ticket | Wymaga ukończenia | Historyjki |
| --- | --- | --- |
| [07 — Deterministyczne wykonanie pełnego review](issues/07-pelne-review.md) | — | 10–11 |
| [08 — Skill $verify do testowania i debugowania](issues/08-skill-verify.md) | 04, 07 | 12–13 |
| [09 — Diagnostyka scenariuszy](issues/09-dowody-wykonania.md) | 07 | 14–16 |
| [10 — Przerwanie i wznowienie procesu w scenariuszu](issues/10-restart-procesu.md) | 07 | 17 |

### Etap 3 — Deterministyczna weryfikacja silnika

| Ticket | Wymaga ukończenia | Historyjki |
| --- | --- | --- |
| [11 — Odzyskiwanie review po awarii](issues/11-odzyskiwanie-review.md) | 10 | 18–20 |
| [12 — Jawne ponawianie analizy](issues/12-ponawianie-analizy.md) | 07 | 21–22 |
| [13 — Walidacja raportu i trwały limit korekt](issues/13-walidacja-i-korekta.md) | 10 | 23–25 |
| [14 — Brak raportu i automatyczne przypomnienie](issues/14-brak-raportu.md) | 10 | 26–27 |
| [15 — Przygotowanie i odzyskiwanie snapshotu](issues/15-przygotowanie-snapshotu.md) | 10 | 28–29 |
| [16 — Weryfikacja narzędzi odczytu repozytorium](issues/16-odczyty-snapshotu.md) | 07 | 30–32 |
| [17 — Równoległe review i blokady procesów](issues/17-rownoleglosc-i-blokady.md) | 10 | 33–34 |
| [18 — Anulowanie i limity czasu review](issues/18-anulowanie-i-limity.md) | 07 | 35–36 |
| [19 — Walidacja proponowanych diffów](issues/19-walidacja-diffow.md) | 07 | 37–38 |
| [20 — Integracja scenariuszy z CI](issues/20-verify-w-ci.md) | 05, 09, 11, 12, 13, 14, 15, 16, 17, 18, 19 | 39–40 |

### Etap 4 — Stan i zakończenie review

| Ticket | Wymaga ukończenia | Historyjki |
| --- | --- | --- |
| [21 — Reprezentowanie poprawnych stanów review w TypeScript](issues/21-typy-stanu-review.md) | 11, 12, 13 | 41–42 |
| [22 — Zakończenie analizy po zapisaniu raportu](issues/22-zakonczenie-po-zapisie.md) | 11, 13, 14 | 43–44 |
| [23 — Zachowanie ograniczeń raportu częściowego](issues/23-raport-czesciowy.md) | 11 | 45–46 |

### Etap 5 — CLI lokalnego trackera

| Ticket | Wymaga ukończenia | Historyjki |
| --- | --- | --- |
| [24 — Automatyczne wykrywanie funkcjonalności i odczyt issues](issues/24-odczyt-trackera.md) | — | 47–48 |
| [25 — Obliczanie dostępnych i zablokowanych zadań](issues/25-gotowosc-zadan.md) | 24 | 49–50 |
| [26 — Walidacja lokalnego trackera](issues/26-walidacja-trackera.md) | 04, 25 | 51–52 |
| [27 — Prezentacja grafu zależności](issues/27-graf-zaleznosci.md) | 25 | 53 |

### Etap 6 — Skill full-throttle

| Ticket | Wymaga ukończenia | Historyjki |
| --- | --- | --- |
| [28 — Automatyczne planowanie realizacji funkcjonalności](issues/28-full-throttle-plan.md) | 25, 26 | 54–56 |
| [29 — Autonomiczna realizacja i delegowanie zadań](issues/29-full-throttle-realizacja.md) | 08, 20, 28 | 57–59 |
| [30 — Weryfikacja całego workflow full-throttle](issues/30-full-throttle-proba.md) | 29 | 60–61 |

### Etap 7 — Przyszłe rozszerzenia

| Ticket | Wymaga ukończenia | Historyjki |
| --- | --- | --- |
| [31 — Property-based testing cyklu życia review](issues/31-generowanie-sekwencji.md) | 20, 21 | 62 |
| [32 — Weryfikacja automatycznego review przez HTTP](issues/32-serwer-http.md) | 20 | 63–65 |
| [35 — Scenariuszowa weryfikacja webhooka i pierwszego komentarza](issues/35-webhook-comment.md) | 20 | 63, 64 |
| [36 — Komunikacja silnika review z lokalnym API GitHuba przez HTTP](issues/36-reviewer-github-http.md) | 35 | 28, 29, 68 |
| [37 — Weryfikacja autoryzacji OpenAI podczas review](issues/37-openai-auth.md) | 36 | 19, 69 |
| [33 — Ewaluacja jakości raportów rzeczywistego modelu](issues/33-ewaluacja-modelu.md) | — | 66–67 |

## User Stories

### Etap 1 — Statyczne zabezpieczenia jakości

1. Jako programista chcę sprawdzić typy aplikacji, pakietów, testów i narzędzi jednym poleceniem, żeby błąd poza kodem produkcyjnym był widoczny od razu.
2. Jako opiekun projektu chcę oddzielić diagnostykę własnego kodu od błędów deklaracji w zależnościach, żeby aktualizacja pi-ai nie wymagała lokalnych poprawek w paczce.
3. Jako autor zmiany chcę, żeby kompilator wymagał obsługi brakującego elementu kolekcji, żeby nie odkrywać tego przypadku dopiero podczas review.
4. Jako recenzent chcę automatycznie wykrywać dziewięć uzgodnionych klas błędów, żeby ograniczyć powtarzalne uwagi w review.
5. Jako agent chcę uruchomić istniejące testy z katalogu głównego, żeby nie wyszukiwać ręcznie plików testowych.
6. Jako programista chcę uzyskać jeden wiarygodny wynik sprawdzenia projektu, żeby wiedzieć, czy mogę przekazać zmianę do review.
7. Jako nowy programista chcę odtworzyć sprawdzenia na świeżym checkoutcie, żeby nie zależały od prywatnej konfiguracji autora.
8. Jako właściciel repozytorium chcę, żeby GitHub Actions uruchamiało `pnpm check` dla PR-ów oraz po pushu na `master` lub `feature/automatic-review`, nawet po pominięciu lokalnego hooka. Na chronionej gałęzi wymagam pomyślnego wyniku z wyjątkiem administratorów, którzy mogą wysłać drobną zmianę bez PR-a lub ominąć kontrolę przy scalaniu.
9. Jako agent czytający decyzje architektoniczne chcę poznać rzeczywiste zachowanie strumienia modelu, żeby nie odtwarzać usuniętej warstwy.

### Etap 2 — Scenariusze w node:test i skill $verify

10. Jako agent chcę wykonać pełne review bez konta GitHub ani OpenAI, żeby odtworzyć wynik bez opłat i zależności od sieci.
11. Jako opiekun silnika chcę sprawdzić wynik po ponownym otwarciu bazy, żeby mieć pewność, że użytkownik odzyska zapisany raport.
12. Jako agent chcę odnaleźć istniejący test według zachowania i potwierdzić jego wykonanie, żeby literówka w filtrze nie dała mi fałszywej pewności.
13. Jako programista chcę uruchomić pojedynczy przypadek, grupę lub całość, żeby dobrać czas weryfikacji do zakresu zmiany.
14. Jako recenzent chcę poznać oczekiwany i rzeczywisty wynik oraz zdarzenia istotne dla danej awarii, żeby ocenić dowód działania.
15. Jako agent chcę rozpoznać nieudany przypadek w wyniku `node:test` i odtworzyć go osobno, żeby szybko zdiagnozować przyczynę.
16. Jako użytkownik chcę udostępnić wynik diagnostyczny bez ujawniania danych konta ani prywatnego kodu.
17. Jako programista chcę przerwać rzeczywisty proces w znanym momencie i uruchomić kolejny, żeby sprawdzić trwałość danych po awarii.

### Etap 3 — Deterministyczna weryfikacja silnika

18. Jako zlecający review chcę po awarii kontynuować ocenę tych samych commitów i z tym samym promptem, żeby wynik pozostał porównywalny.
19. Jako zlecający review chcę odzyskać gotowy raport także po utracie dostępu do modelu, żeby nie płacić drugi raz za analizę.
20. Jako administrator chcę ponowić sprzątanie snapshotu bez utraty raportu, żeby usunąć zbędne pliki po awarii.
21. Jako operator chcę samodzielnie zdecydować o ponowieniu po błędzie modelu, żeby zwykłe wznowienie nie wysłało płatnego żądania.
22. Jako użytkownik chcę zachować gotowy raport mimo przypadkowego ponowienia, żeby nie utracić wyniku.
23. Jako odbiorca raportu chcę otrzymać konkretne opisy problemów i istniejące lokalizacje, żeby móc sprawdzić wnioski.
24. Jako zlecający review chcę dopuścić jedną korektę całego raportu także po restarcie, żeby wadliwe odpowiedzi nie powodowały pętli.
25. Jako operator chcę rozpoznać awarię narzędzia, żeby nie obciążać nią limitu korekt modelu.
26. Jako odbiorca chcę, żeby zwykła wiadomość końcowa nie zastąpiła raportu, żeby wynik zawsze przeszedł walidację.
27. Jako operator chcę zachować informację o wysłanym przypomnieniu po awarii, żeby rozmowa nie zapętliła się przy wznowieniu.
28. Jako autor PR-a chcę, żeby analiza dotyczyła dokładnie mojego commita, żeby kolejne zmiany gałęzi nie wpłynęły na wynik.
29. Jako operator chcę bezpiecznie ponowić pobranie przerwanego snapshotu, żeby model nie otrzymał częściowo rozpakowanych danych.
30. Jako recenzent chcę odczytywać wskazane linie i wyszukiwać zależności w snapshocie, żeby sprawdzić kontekst zmiany.
31. Jako użytkownik chcę ograniczyć lokalne odczyty do snapshotu, żeby prywatne pliki spoza niego pozostały niedostępne.
32. Jako autor PR-a chcę porównania z merge base właściwym dla diffu, żeby ocena nie zależała od późniejszych zmian gałęzi docelowej.
33. Jako operator chcę zapobiec równoczesnej modyfikacji jednego review przez dwa procesy, żeby zachować spójną historię.
34. Jako operator chcę równolegle wykonywać różne review i odzyskiwać pracę po awarii, żeby jedna blokada nie zatrzymała całego systemu.
35. Jako zlecający review chcę zatrzymać pobieranie lub analizę, żeby nie pozostawić aktywnej pracy w tle.
36. Jako operator chcę rozróżniać przekroczenie limitu i anulowanie przez użytkownika, żeby właściwie zareagować na przerwanie.
37. Jako odbiorca raportu chcę otrzymać małą propozycję naprawy pasującą do wskazanego pliku, żeby móc ją ocenić bez zmiany kodu.
38. Jako operator chcę rozróżnić brak programu Git i wadliwy diff, żeby właściwie zdiagnozować przyczynę błędu.
39. Jako opiekun projektu chcę uruchomić wszystkie uzgodnione scenariusze na czystym środowisku, żeby wykryć zależności od lokalnego stanu.
40. Jako autor PR-a chcę otrzymać z CI dowód porażki i polecenie odtworzenia, żeby samodzielnie usunąć regresję.

### Etap 4 — Stan i zakończenie review

41. Jako autor silnika chcę, żeby etap jednoznacznie określał dostępność identyfikatora żądania, żeby kompilator odrzucał niespójny stan.
42. Jako operator chcę dostać jednoznaczny błąd po odczycie uszkodzonego stanu, żeby nie uruchomić przypadkowo nowej analizy.
43. Jako zlecający review chcę zakończyć analizę po utrwaleniu poprawnego raportu, żeby nie czekać na dodatkowe potwierdzenie modelu.
44. Jako programista chcę zachować semantykę rund z wieloma narzędziami, żeby optymalizacja nie przerywała innych operacji.
45. Jako odbiorca raportu chcę znać braki w danych wejściowych także po wznowieniu, żeby właściwie zinterpretować pustą listę problemów.
46. Jako autor PR-a chcę odróżniać brak patcha od faktycznego pominięcia pliku w analizie, żeby raport nie przypisywał modelowi nieznanego zakresu pracy.

### Etap 5 — CLI lokalnego trackera

47. Jako programista chcę zobaczyć wszystkie lokalne funkcjonalności bez rejestrowania ich ręcznie, żeby pracować także z kolejnymi projektami.
48. Jako agent chcę odczytać właściwy ticket wraz z powiązaną specyfikacją, żeby nie pomylić identycznych numerów z różnych projektów.
49. Jako agent chcę pobrać gotowe zadania dla jednej funkcjonalności lub całego repozytorium, żeby wybrać pracę niezależną.
50. Jako opiekun chcę znać dokładną przyczynę blokady, żeby wiedzieć, które zadania trzeba najpierw ukończyć.
51. Jako autor ticketu chcę wykryć uszkodzony odnośnik i błędny status przed integracją, żeby agent mógł zaufać trackerowi.
52. Jako koordynator chcę poznać pełny cykl zależności, żeby usunąć blokadę bez ręcznego przeglądania wszystkich plików.
53. Jako koordynator chcę zobaczyć powiązania między zadaniami, żeby zaplanować kolejne grupy pracy równoległej.

### Etap 6 — Skill full-throttle

54. Jako właściciel projektu chcę uruchomić `full-throttle` dla wybranej funkcjonalności, żeby dostać jeden plan do decyzji.
55. Jako użytkownik chcę z góry określić zakres zmian, testów i commitów, żeby agent mógł potem samodzielnie pracować w tych granicach.
56. Jako koordynator chcę uwzględnić konflikty w kodzie i interfejsach, żeby nie delegować równolegle sprzecznych zmian.
57. Jako użytkownik chcę, żeby zatwierdzony plan był realizowany bez powtarzanych pytań technicznych, żeby skupić się na decyzjach produktowych.
58. Jako agent prowadzący chcę samodzielnie sprawdzić połączone zmiany, żeby nie zamknąć ticketu na podstawie samej deklaracji subagenta.
59. Jako właściciel projektu chcę, żeby po ukończeniu pracy agent ponownie sprawdził blokady, żeby kontynuować tylko zadania w uzgodnionym zakresie.
60. Jako opiekun skilla chcę sprawdzić go z agentem bez kontekstu poprzedniej rozmowy, żeby przekonać się, czy zadziała samodzielnie.
61. Jako użytkownik chcę wiedzieć, które decyzje faktycznie wymagały mojej interwencji, żeby ograniczyć kolejne przerwy w pracy.

### Etap 7 — Przyszłe rozszerzenia

62. Jako opiekun silnika chcę sprawdzać wiele sekwencji przerwań i ponowień, żeby znajdować błędy ukryte między znanymi scenariuszami.
63. Jako administrator chcę odtworzyć duplikat webhooka i restart kolejki, żeby sprawdzić, czy zlecenie nie ginie i nie uruchamia się podwójnie.
64. Jako autor PR-a chcę otrzymać wynik mimo awarii publikacji, żeby problem z GitHubem nie wymagał nowej analizy.
65. Jako administrator chcę sprawdzić zachowanie po wygaśnięciu sesji, żeby panel nie wykonywał operacji bez ważnego dostępu.
66. Jako właściciel produktu chcę porównać jakość raportów na tych samych PR-ach, żeby ocenić wpływ zmiany modelu lub promptu.
67. Jako właściciel produktu chcę zestawić trafność z kosztem i czasem, żeby wybrać rozwiązanie użyteczne dla użytkowników.
68. Jako opiekun silnika chcę wykryć błędy paginacji, przekierowań i pobierania danych z GitHuba w testach HTTP bez dostępu do zewnętrznych usług.
69. Jako administrator chcę, żeby review wymagało działającego OAuth i nigdy samoczynnie nie używało klucza API po utracie dostępu do OpenAI.

## Implementation Decisions

### Odpowiedzialność za jakość

1. Najpierw usuwamy błędny wzorzec z API lub typu. Dobrze określone naruszenia wykrywa kompilator, linter albo CI. Instrukcje dla agentów opisują decyzje wymagające oceny sytuacji, np. konflikt między niezależnymi zmianami. Powracające uwagi z review powinny prowadzić do poprawy kodu lub narzędzi.
2. Własny TypeScript obejmuje również testy i narzędzia. `skipLibCheck` wyłącza sprawdzanie treści deklaracji bibliotek, a użycie ich API nadal podlega kontroli typów. `noUncheckedIndexedAccess` wymaga obsłużenia brakującej wartości przy indeksowaniu.
3. Oxlint dostaje wyłącznie dziewięć reguł wymienionych w tickecie 03. Każda nowa kontrola obejmuje zastany kod. Usuwamy naruszenia bez supresji i uruchamiamy kontrolę w CI.
4. `pnpm test` uruchamia przez `node:test` istniejące testy oraz wszystkie wdrożone scenariusze dokładnie raz. `pnpm check` obejmuje lint, kontrolę typów i `pnpm test`. Hook pre-commit i GitHub Actions uruchamiają pełne `pnpm check`. Pominięcie hooka pozostawia kontrolę w CI. Przed ewentualnym skróceniem kontroli lokalnej mierzymy czas pełnego przebiegu.
5. ADR-0002 wymaga ograniczonej korekty dotyczącej opisu strumienia modelu. Pozostałe decyzje o OAuth, komunikatach CLI, sekretach i dostępie do bazy pozostają w mocy.

### Wspólny silnik review

- Punktem wyjścia jest działający wspólny silnik oraz pierwszeństwo zapisanego raportu przy wznowieniu zrealizowane w zadaniach 02 i 03 projektu `automatic-review`. Sprawdzamy istniejące zachowanie zgodnie z ADR-0001 i ADR-0004. Wznowienie przez CLI i serwer korzysta z tego samego silnika.
- `runReview` rozpoczyna ocenę. `resumeReview` kontynuuje przerwaną pracę albo zwraca zapisany wynik. `retryReview` pozwala jawnie podjąć kolejną próbę po końcowym błędzie modelu. Nowe commity wymagają nowego review.
- Postęp opisuje unia typów rozróżnianych przez etap. Przed analizą identyfikator żądania jest pusty, a podczas analizy wymagany. Zapisane dane wymagają sprawdzenia przy odczycie, bo kompilator nie kontroluje treści SQLite. Samo zawężenie typów nie wymaga zmiany formatu dokumentu.
- Zatwierdzony i trwale zapisany raport wystarcza do zwrócenia wyniku. Nieudane sprzątanie pozostawia ostrzeżenie i możliwość ponowienia. Poprawne wysłanie raportu sygnalizuje `control.terminate`. pi-durable kończy rundę bez kolejnego żądania tylko wtedy, gdy wszystkie wyniki narzędzi o to proszą.
- Rozróżniamy przypomnienie o brakującym raporcie, pojedynczą korektę raportu odrzuconego oraz awarię techniczną. Restart nie odnawia zużytej próby. Przerwane żądanie bez utrwalonego wyniku może wymagać powtórzenia.
- Walidacja obejmuje strukturę raportu, wymagane teksty po usunięciu białych znaków, lokalizację problemu i propozycję naprawy. Mały diff dotyczy wskazanego pliku, zmienia do 30 linii łącznie i musi dać się zastosować do snapshotu bez zapisu zmiany. Dla większej naprawy pozostaje prompt naprawczy.
- Lista problemów może być pusta. Ostrzeżenie `MISSING_PATCHES` pochodzi z zapisanego wejścia i jest prezentowane również po wznowieniu. Brak patcha nie pozwala ustalić, czy model odczytał plik. Pole `limitations` może pozostać puste. Poprawność struktury i możliwość zastosowania diffu nie rozstrzygają trafności oceny modelu.

### Interfejsy narzędzi

| Polecenie | Wynik |
| --- | --- |
| `pnpm check` | Pełna weryfikacja projektu. |
| `pnpm test` | Wszystkie testy, w tym scenariusze z Pi. |
| `pnpm test review:success` | Jeden test o dokładnie podanej nazwie. Nazwę ze spacjami ujmujemy w cudzysłów. |
| `pnpm test review:` | Wszystkie testy z podanym prefiksem we wszystkich plikach. Końcowy dwukropek oznacza grupę, np. `snapshot:` lub `patch:`. |
| `pnpm tracker list [feature]` | Wykryte funkcjonalności i ich zadania, opcjonalnie zawężone do jednej. |
| `pnpm tracker show <feature> <NN>` | Pojedynczy ticket, odnośnik do specyfikacji i zależności. |
| `pnpm tracker ready [feature]` | Zadania dla agenta ze spełnionymi zależnościami. |
| `pnpm tracker blocked [feature]` | Zadania dla agenta z listą niespełnionych warunków. |
| `pnpm tracker graph <feature>` | Graf zależności i możliwe grupy pracy równoległej. |
| `pnpm tracker validate` | Spójność danych i diagnostyka uszkodzonych relacji. |

Skill `$verify` prowadzi agenta od wyszukania definicji do uruchomienia `pnpm test` i sprawdzenia poprawki. Nazwa jest dosłowna. Skrypt wykrywa pliki automatycznie i sprawdza wyniki przekazane przez `node:test`. Zaliczenie samego pliku nie potwierdza wykonania testu. Brak dopasowania, niejednoznaczna dokładna nazwa, pominięcie, TODO lub błąd wykonania kończą polecenie kodem różnym od zera. Po błędzie wyboru agent sprawdza aktualne definicje i ponawia próbę.

Polecenia `list`, `show`, `ready`, `blocked` i `validate` obsługują `--json`. Ze względu na czytelność grafu w [tickecie 27](issues/27-graf-zaleznosci.md) przyjęliśmy dla `graph` wyłącznie format tekstowy. Wywołanie `pnpm tracker graph <feature> --json` kończy się błędem z kodem 1. Pusta lista gotowych zadań jest poprawnym wynikiem.

### Lokalny tracker i full-throttle

- Zgodnie z [decyzją z ticketu 26](issues/26-walidacja-trackera.md) `pnpm tracker validate` uruchamiamy na żądanie oraz w ramach `full-throttle`. Walidacja pozostaje poza `pnpm check`, hookiem pre-commit i CI, żeby robocze zmiany w `.scratch/` nie blokowały commitów.
- Markdown pozostaje źródłem danych. CLI tylko odczytuje projekty według konwencji lokalnego trackera. Nie zakłada konkretnej nazwy funkcjonalności ani obowiązkowego pola etapu. Para nazwy funkcjonalności i lokalnego numeru identyfikuje zadanie. Projekty z mapą i osobnym cyklem statusów `/wayfinder` pozostają oddzielne.
- Triage określa, komu przeznaczono zadanie. Wartość `done` oznacza ukończenie zgodnie z praktyką istniejącego trackera. Agent wybiera `ready-for-agent` dopiero wtedy, gdy wszyscy poprzednicy mają `done`. Walidacja wykrywa także brakujące cele, cykle i niejednoznaczność numerów.
- Skill `full-throttle` korzysta z `pnpm tracker` przy planowaniu i z `$verify` przy odtwarzaniu błędów oraz sprawdzaniu zmian. Po rozpoznaniu zakresu i możliwych konfliktów przedstawia jeden plan z oczekiwanymi dowodami. Zgody na kod, testy i commity wynikają z polecenia użytkownika i zasad projektu. Zakres nie rozszerza się automatycznie po odblokowaniu następnych zadań.
- Agent prowadzący rozdziela niezależne zadania, chroni niezakończone zmiany użytkownika i weryfikuje zintegrowany wynik. Dopiero wtedy uzupełnia checklisty, dopisuje dowody w sekcji `Comments` i zmienia statusy. Po każdym takim kroku ponownie sprawdza gotowość. Porażka blokuje zadania zależne, a pozostałe mogą być kontynuowane.
- Przed powrotem do użytkownika agent rozwiązuje samodzielnie kwestie techniczne w zatwierdzonym zakresie. Raportuje istotne nierozstrzygnięte decyzje, wyniki, dowody, ograniczenia i następne dostępne zadania.

## Testing Decisions

### Co sprawdzamy

Zachowujemy 11 istniejących testów mapowania wejścia PR-a. Główną metodą weryfikacji silnika są scenariusze integracyjne z Pi. Sprawdzają wynik widoczny dla wywołującego oraz trwałe skutki operacji. Po zmianie implementacji przy tym samym zachowaniu scenariusz nadal powinien przechodzić.

Najpierw szukamy istniejącego sprawdzenia. Nowy test wymaga wyraźnej zgody i konkretnego ryzyka, którego obecne kontrole nie wykrywają. Wybieramy najtańszy wiarygodny sposób weryfikacji. Nie wymagamy testu jednostkowego dla każdego modułu, procentowego progu pokrycia ani powtarzania tego samego scenariusza na kilku poziomach. Jednorazowa próba może wystarczyć jako dowód wykonania zadania.

- Silnik uruchamiamy przez publiczne operacje review. Kontrolujemy zewnętrzne odpowiedzi GitHuba i modelu, korzystając z syntetycznego PR-a, `fauxProvider` i `fauxToolCall` z pi-ai. Rzeczywiste pi-durable, SQLite, system plików, Git i ripgrep wykonują swoją pracę. Każdy przebieg dostaje osobny katalog danych.
- Granice walidacji diffu, np. 30 i 31 zmienionych linii, można sprawdzić bezpośrednio na plikach z użyciem Gita. Przebieg z Pi sprawdza reakcję silnika na odrzucenie raportu lub błąd techniczny.
- Przy awarii pierwszy proces musi osiągnąć oznaczony punkt, zanim zostanie przerwany. Drugi proces otwiera tę samą bazę. Dowód uwzględnia tożsamość review, stan zapisu i różnice w licznikach. Anulowanie sygnałem i nagłe zatrzymanie procesu mają osobne przypadki.
- Polecenia sprawdzamy na świeżym checkoutcie po instalacji z pliku blokady. `pnpm test` automatycznie wykrywa pliki `*.test.ts`. Pełny przebieg kończy się błędem m.in. przy pominięciu testu (`skip` lub `todo`), pustym pliku testowym albo powtórzonej nazwie testu.
- Tracker sprawdzamy na rzeczywistych danych w trybie odczytu oraz syntetycznych projektach z powtarzającymi się numerami i wadliwymi relacjami. Skill `full-throttle` przechodzi oddzielną próbę prowadzoną przez agenta bez wcześniejszego kontekstu.
- Zamknięcie zadania wymaga artefaktu określonego przed zmianą. Zależnie od zadania jest to diagnostyka, historia zdarzeń, porównanie wyniku lub zapis pracy agenta. Sam kod wyjścia nie pokazuje, czy osiągnięto właściwy warunek.

### Zestaw bazowy — 35 scenariuszy

Kompletność zestawu potwierdziliśmy przy integracji w [tickecie 20](issues/20-verify-w-ci.md). Uzgodniliśmy, że CI nie porównuje nazw testów z tą tabelą ani z osobną listą w kodzie. Dzięki temu uruchamianie testów pozostaje niezależne od lokalnego trackera, a zmiana nazw scenariuszy nie wymaga synchronizacji dwóch list.

| Ticket | Nazwy testów w `node:test` |
| --- | --- |
| 07 | `review:success` |
| 11 | `review:resume`, `review:crash-after-report`, `review:cleanup-failure`, `review:resume-without-model-access`, `review:resume-preserves-input` |
| 12 | `review:retry-model-error`, `review:retry-completed` |
| 13 | `review:invalid-report`, `review:correction-success`, `review:correction-exhausted`, `review:correction-after-restart`, `review:technical-failure` |
| 14 | `review:missing-report`, `review:report-reminder`, `review:reminder-after-restart` |
| 15 | `snapshot:download`, `snapshot:interrupted-download`, `snapshot:missing` |
| 16 | `snapshot:read-range`, `snapshot:search`, `snapshot:path-validation`, `snapshot:merge-base` |
| 17 | `review:concurrent-resume`, `review:parallel-reviews`, `review:lock-release` |
| 18 | `review:cancel-analysis`, `review:cancel-snapshot`, `review:timeout` |
| 19 | `patch:valid`, `patch:invalid`, `patch:line-limit`, `patch:multiple-files`, `patch:wrong-file`, `patch:git-unavailable` |

Pierwszy scenariusz wyznacza wzorzec. Pozostałe 34 można rozdzielić na pięć obszarów odpowiedzialności. Odzyskiwanie i ponowienia obejmują 7 przypadków, raport i korekty 8, snapshoty 7, równoległość i anulowanie 6, diffy 6. Ticket 20 scala wyniki. Zależności i dostępne zasoby wyznaczają faktyczną liczbę jednoczesnych wykonawców.

### Co uznajemy za dowód

Dla `review:crash-after-report` artefakt pokazuje kolejno zapis poprawnego raportu, przerwanie przed zakończeniem rozmowy i odczyt przez drugi proces. Raporty są zgodne, a przyrost liczby żądań modelu, pobrań snapshotu i prób korekty wynosi zero. Brak potwierdzenia momentu awarii unieważnia wynik.

Korzystamy ze standardowego wyniku `node:test`. Przy porażce podajemy nazwę przypadku, oczekiwany i rzeczywisty wynik oraz polecenie odtworzenia. Chronologię i liczniki zachowujemy tam, gdzie potwierdzają wymagane zachowanie. Diagnostyka pomija sekrety, prywatny kod i surowe rozmowy. Diagram przebiegu powstaje tylko przy wyjaśnianiu nowego zachowania albo konkretnego błędu.

## Out of Scope

- Osobne CLI do uruchamiania scenariuszy, własny format wyników testów w JSON i obowiązkowa chronologia każdego udanego przebiegu.
- Naprawianie deklaracji pi-ai w zależnościach, włączanie całej kategorii `correctness`, reguły `no-loss-of-precision` lub kolejnych reguł anti-slop.
- Przywrócenie wrappera strumienia modelu, kompatybilność z historycznymi tekstami przypomnień i osobna przebudowa walidacji ścieżek bez wykazanego problemu.
- Migracja historycznych baz, automatyczne kasowanie danych, powtórna implementacja ukończonego wznowienia i zmiany w trackerze projektu `automatic-review`.
- TLA+, TLC, eksperymenty z usuwaniem instrukcji agentów, stałe generowanie diagramów i formalne modelowanie prostych operacji CRUD lub widoków.
- Automatyczna publikacja zmian, wydania i operacje wykraczające poza uprawnienia nadane przez użytkownika.
- W etapach 1–6 pomijamy generowanie sekwencji przez `fast-check`, pełne przebiegi serwera HTTP i płatne ewaluacje modeli.

## Further Notes

### Kiedy wrócić do etapu 7

Po ujawnieniu ryzyka w kombinacjach przejść można dodać generowanie sekwencji działań przez `fast-check`. Znaleziony błąd powinien dać się sprowadzić do krótkiego, powtarzalnego przykładu. Po dostarczeniu serwera można weryfikować zlecenia, kolejkę, sesje i ponowienia publikacji zgodnie z ADR-0003 i ADR-0005.

Po ukończeniu dashboardu można osobno ocenić rzeczywisty model. Precision oznacza udział prawdziwych problemów wśród zgłoszeń, a recall udział wykrytych problemów wśród znanych błędów. Porównanie obejmuje też fałszywe alarmy, czas i koszt. Ten pomiar odpowiada na pytanie o trafność oceny, którego nie rozstrzyga kontrolowany dostawca.

### Jak wykorzystać kolejną awarię

Zachować minimalne wejście i przebieg prowadzący do błędu. Odtworzyć go przed poprawką, usunąć mylący przykład lub zawęzić API, a następnie sprawdzić tę samą reprodukcję i całe powiązane zachowanie. Jeśli podobny błąd może wrócić, sprawdzić, czy istniejące kontrole go wykrywają, i w razie luki zaproponować najtańszą wiarygodną kontrolę. Jeśli agent nie potrafił dostarczyć dowodu, uzupełnić narzędzie o brakującą obserwację.
