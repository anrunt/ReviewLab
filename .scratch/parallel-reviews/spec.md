# Równoległe review na jednym Harnessie

Status: ready-for-agent

## Problem użytkownika

Każde polecenie `review` lub `resume` próbuje otworzyć własny Harness, czyli instancję pi-durable obsługującą zapisane rozmowy i ich zadania. Wszystkie uruchomienia korzystają z tej samej bazy rozmów. Gdy jedno review trwa, następne polecenie zgłasza zajętą bazę i kończy się. Po awarii procesu pozostawiony katalog blokady może dodatkowo uniemożliwić wznowienie. Użytkownik chce zlecać i wznawiać niezależne review w osobnych terminalach oraz przerwać jedno z nich bez utraty pracy pozostałych.

## Rozwiązanie

Pierwsze polecenie uruchamia na żądanie lokalny proces w tle. Proces otwiera bazę i jeden Harness, a następnie przyjmuje polecenia z wielu terminali. Każde review ma własną rozmowę, kontekst PR-a i snapshot repozytorium. Analizy mogą trwać równocześnie, a CLI pokazuje wynik swojego zlecenia. `Ctrl+C` anuluje review zlecone przez dany terminal. Proces zamyka Harness po zakończeniu lub posprzątaniu ostatniego aktywnego zlecenia. Następne polecenie może automatycznie uruchomić nowy proces i wznowić zapisane review po ID.

## Historie użytkownika

1. Jako osoba zlecająca review chcę uruchomić `review <PR_URL>` z pustego terminala, żeby aplikacja sama przygotowała proces potrzebny do analizy.
2. Jako osoba zlecająca review chcę uruchomić drugie `review` w innym terminalu podczas pierwszej analizy, żeby obie oceny mogły robić postępy w tym samym czasie.
3. Jako osoba wracająca do niedokończonego review chcę użyć `resume <review-id>` podczas innej analizy, żeby kontynuować zapisaną ocenę we wspólnym Harnessie.
4. Jako osoba uruchamiająca dwa polecenia niemal jednocześnie chcę, żeby oba zostały przyjęte po uruchomieniu jednego procesu, żeby wyścig przy starcie nie wymagał ręcznego ponowienia polecenia.
5. Jako osoba zlecająca review po zmianie PR-a chcę otrzymać osobne ID dla nowej oceny, żeby dało się ją odróżnić od poprzedniego review tego PR-a.
6. Jako osoba zlecająca równoległe review chcę, żeby każda analiza czytała właściwy snapshot i kontekst PR-a, żeby pliki, SHA i wyniki poszczególnych ocen się nie mieszały.
7. Jako osoba zlecająca review chcę dostać jego ID i raport lub komunikat o błędzie w swoim terminalu, żeby wiedzieć, której oceny dotyczy wynik.
8. Jako osoba oczekująca na review A chcę przerwać je przez `Ctrl+C` w jego terminalu, żeby zatrzymać także pracę wykonywaną w tle dla A.
9. Jako osoba oczekująca na review B chcę, żeby anulowanie A pozwoliło B pracować dalej, żeby wynik B nie zależał od operacji w innym terminalu.
10. Jako osoba otrzymująca wynik A chcę, żeby wciąż aktywne B mogło korzystać z tego samego Harnessu, żeby zakończenie jednego review nie przerywało drugiego.
11. Jako osoba kończąca ostatnie review chcę, żeby proces sam zamknął Harness i zwolnił blokadę bazy, żeby aplikacja mogła zakończyć pracę bez ręcznego zatrzymywania procesu.
12. Jako osoba zlecająca review w trakcie zamykania poprzedniego Harnessu chcę, żeby CLI ponowiło połączenie po zwolnieniu blokady i w razie potrzeby uruchomiło nowy proces, żeby zlecenie się wykonało.
13. Jako osoba wracająca po awarii chcę wznowić review z zapisanego stanu, żeby nie usuwać ręcznie blokady i nie zaczynać całej oceny od nowa.
14. Jako osoba wznawiająca zapisane review chcę kontynuować ocenę tych samych commitów, kontekstu PR-a i konfiguracji, żeby wznowienie dotyczyło pierwotnego zadania.
15. Jako osoba wracająca po awarii wielu review chcę wskazać konkretne ID do wznowienia, żeby to polecenie dotyczyło pracy, którą wybrałem.
16. Jako osoba wznawiająca to samo review w dwóch terminalach chcę dostać informację, że review już trwa, żeby dwa polecenia nie uruchomiły tej samej analizy podwójnie.
17. Jako osoba używająca CLI chcę dostać czytelny błąd, gdy proces w tle nie może wystartować albo przestanie odpowiadać, żeby wiedzieć, kiedy i jak wrócić do zapisanego review.

## Decyzje implementacyjne

- **Cykl życia Harnessu.** Jeden lokalny proces Node zarządza bazą rozmów i jednym Harnessem. Rozdzielamy cykl życia tych zasobów od wykonania jednego review. Proces zdobywa wyłączną blokadę dla wspólnej bazy przed otwarciem SQLite i zwalnia ją po zamknięciu Harnessu i magazynu, również przy sprzątaniu po błędzie otwarcia. Zachowujemy ochronę dostępu do plików bazy oraz jej plików pomocniczych.
- **Start i połączenie z CLI.** Obie komendy próbują połączyć się z procesem w tle przez `node:net` pod wspólnym adresem lokalnym. Gdy nie ma gotowego procesu, CLI może uruchomić go przez `child_process.spawn()`. Zwycięzca wyścigu o blokadę otwiera bazę i zaczyna przyjmować polecenia, gdy Harness jest gotowy. Proces, który przegrał wyścig, kończy się przed otwarciem bazy, a jego CLI ponawia połączenie. Nieudany start powinien zakończyć oczekiwanie czytelnym błędem.
- **Komunikacja z właściwym klientem.** Proces przypisuje przyjęte zlecenie do właściwego połączenia, odsyła ID review, gdy jest już dostępne, i dostarcza wynik do terminala, który je zlecił. Połączenie lokalne respektuje prywatność danych aplikacji. Dane uwierzytelniające używane do przygotowania i prowadzenia review pozostają poza komunikatami dla użytkownika.
- **Praca przypisana do rozmowy.** Nowe review dostaje osobną rozmowę. Wznowienie korzysta z istniejącej rozmowy i zapisanych danych. Narzędzia wybierają snapshot, kontekst PR-a i dane do odczytu wersji odniesienia na podstawie rozmowy, która je wywołała. Logika walidacji, korekty i zapisu raportu działa na stanie tej samej rozmowy. Korzystamy z obsługi konfiguracji i środowiska per rozmowa dostępnej w pi-durable.
- **Równoległość i jawne wznowienie.** Zastępujemy obecną kontrolę, która blokuje pracę przy zadaniach innego review. Aktywne A i B mogą korzystać ze wspólnego planisty, a jedno ID może mieć najwyżej jedno aktywne wykonanie. Planista pi-durable działa w skali Harnessu, więc trzeba zachować jawne wznowienie także po restarcie. Przyjęcie A nie może automatycznie wznowić zaległej analizy B, której użytkownik jeszcze nie wybrał. Ten przypadek wymaga osobnego sprawdzenia na używanej wersji pi-durable.
- **Anulowanie.** CLI obsługuje `Ctrl+C` i przekazuje anulowanie przypisane do jego aktywnego zlecenia, również gdy ID review nie zdążyło jeszcze pojawić się w terminalu. Gdy działa już żądanie modelu, proces przerywa właściwą rozmowę przez `conversation.abort` z osobnym kontekstem, żeby biblioteka mogła zapisać przerwanie. Pozostałe review pracują dalej. Licznik maleje po zakończeniu sprzątania zlecenia A.
- **Licznik i zamykanie.** Proces zwiększa licznik przy przyjęciu zlecenia i zmniejsza go raz po posprzątaniu zakończonego, nieudanego lub anulowanego zlecenia. Jeśli klient się rozłączy, a review nadal trwa, pozostaje ono uwzględnione w liczniku. Przy przejściu do zera proces rozstrzyga przed rozpoczęciem asynchronicznego zamykania, czy przyjął już kolejne zlecenie. Gdy rozpocznie zamykanie, nowe CLI ponawia próbę po zwolnieniu blokady.
- **Awaria i przejście ze starej blokady.** Używamy mechanizmu wyłączności, który pozwala wznowić review po śmierci procesu. Oceniany `processLock` z Chorda przejmuje pozostawione gniazda inaczej na systemach z gniazdami plikowymi niż na Linuksie czy Windows. Trzeba potwierdzić, że równoczesne przejęcie po awarii zachowuje jednego właściciela na obsługiwanych systemach. Przejście z blokady katalogowej musi uwzględnić pozostawiony katalog i wykluczyć równoległe otwarcie bazy przez starą i nową wersję.

## Decyzje dotyczące weryfikacji

- **Punkt weryfikacji.** Sprawdzamy zachowanie przez istniejące publiczne komendy `review` i `resume` uruchamiane w osobnych procesach CLI. Ten sam punkt obejmuje połączenie z procesem w tle, wykonanie review i wynik w terminalu. Weryfikujemy obserwowalne efekty, takie jak równoczesny postęp, wynik, sygnał anulowania, zakończenie procesu i możliwość ponownego otwarcia bazy. Wartość licznika i wewnętrzna postać komunikatów pozostają szczegółami implementacji.
- **Przypadki.** Pierwsze uruchomienie, dwa starty naraz, `review` i `resume` w jednym Harnessie, poprawne przypisanie raportów i snapshotów, anulowanie A podczas pracy B, zamknięcie po ostatnim zleceniu, nowe zgłoszenie podczas zamykania, awaria i jawne wznowienie właściwego ID, dwa równoczesne wznowienia tego samego ID oraz przejście z blokady katalogowej.
- **Dane i przykłady.** Przypadki współbieżności i awarii wymagają odizolowanego katalogu danych oraz kontrolowanego przebiegu wywołań modelu i GitHuba. W repozytorium nie ma obecnie testów CLI. Test współbieżnych rozmów i przykład review z własnym katalogiem oraz narzędziami w pi-durable są punktami odniesienia. [Test współbieżności w pi-durable](https://github.com/earendil-works/pi/blob/4a080252f06caf63a525d7873c5d94d3c23887e0/packages/durable/test/harness-generation.test.ts#L409-L448) · [Przykład konfiguracji review](https://github.com/earendil-works/pi/blob/4a080252f06caf63a525d7873c5d94d3c23887e0/packages/durable/test/examples/28-reviewer.ts#L61-L90)

## Poza zakresem

- Zdalny dostęp do procesu, współdzielenie bazy między maszynami i administracyjny interfejs do zarządzania procesem.
- Zmiana sposobu oceny PR-a, formatu raportu review, modelu lub zasad uwierzytelniania.

## Dalsze uwagi

- Możliwa kolejność prac obejmuje najpierw oddzielenie cyklu życia Harnessu od pojedynczego review i izolację dwóch rozmów w jednym procesie, a potem obsługę startu na żądanie, połączeń CLI oraz zamykania procesu.
- ADR-0001 zachowuje zasadę jednego Harnessu na bazę. Jego uzasadnienie obecnej kontroli zaległych review trzeba zaktualizować w ramach wdrożenia po zapewnieniu izolacji rozmów i zachowaniu jawnego wznowienia. ADR-0002 określa wymagania ochrony rozmów i danych uwierzytelniających. [ADR-0001](../../docs/adr/0001-resumable-review.md) · [ADR-0002](../../docs/adr/0002-protect-credentials-and-conversations.md)
- Zgłoszenie 03 dotyczy zwalniania blokady po awarii i zachowania wyłączności. W tej funkcji kolejne CLI może zlecić pracę właścicielowi bazy przez lokalne połączenie. [Zgłoszenie 03](../comment-cleanup/issues/03-harness-process-lock.md)
