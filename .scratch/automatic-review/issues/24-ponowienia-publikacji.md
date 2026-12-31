# 24: Automatyczne ponawianie weryfikacji PR-a i publikacji po awarii GitHuba

Status: ready-for-agent

**What to build:** Wspólny mechanizm ponawia odczyt aktualnego stanu PR-a po przyjęciu zlecenia, publikację pierwszego komentarza i publikację raportu. Każdy etap ma własny postęp ponowień. Oczekiwanie na GitHuba nie zajmuje miejsca na analizę.

**Blocked by:** [18 — Zatrzymanie pracy po cofnięciu dostępu do repozytorium](18-cofniecie-dostepu.md), [23 — Odzyskiwanie zleceń po restarcie serwera](23-restart-serwera.md)

**Historyjki ze specyfikacji** — 22, 32, 43, 45, 47

## Kryteria akceptacji

- [ ] Po błędzie przejściowym weryfikacji zlecenie pozostaje w `pending_verification`. Serwer ponawia odczyt stanu PR-a dla tego samego zlecenia, bez ponownej dostawy webhooka. Do czasu potwierdzenia gotowości nie publikuje komentarza, nie pobiera snapshotu i nie wywołuje modelu.
- [ ] Po udanym odczycie serwer sprawdza aktualny dostęp i stan PR-a. Draft przechodzi do `waiting_for_ready`, gotowy PR do `queued` z ustawionym `ready_at`. Zamknięcie, scalenie lub potwierdzone cofnięcie dostępu skutkuje `skipped` z właściwą przyczyną. Spóźniona odpowiedź nie cofa zlecenia, które opuściło `pending_verification`.
- [ ] Serwer ponawia próby po przekroczeniu czasu oczekiwania, przejściowych błędach sieci i odpowiedziach HTTP 500, 502, 503 lub 504. Przy 403 lub 429 rozpoznaje ograniczenie liczby żądań i przestrzega [terminów GitHuba](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api#handle-rate-limit-errors-appropriately). Samo 404 nie potwierdza utraty dostępu.
- [ ] Pierwszy komentarz w `queued` i gotowy raport w `publishing` mają osobne okna 24 godzin od pierwszego błędu danego etapu. Próby przypadają po 1, 5, 15, 30, 60, 90 i 120 minutach od tego błędu, następnie co 2 godziny do końca okna.
- [ ] Dla każdego etapu serwer zachowuje w SQLite liczbę ponowień, bezpieczną kategorię ostatniego błędu, czas pierwszego błędu i termin kolejnej próby. Jeden zegar wybudza scheduler na najbliższy termin. Po restarcie serwer podejmuje także zaległą weryfikację, wykonując jedną próbę zamiast serii za wszystkie pominięte terminy.
- [ ] Przed ponowieniem pierwszego komentarza serwer weryfikuje dostęp, stan PR-a i wynik poprzedniego zapisu. Draft wraca do oczekiwania, a zamknięcie, scalenie lub utrata dostępu zatrzymują ponowienia z właściwą przyczyną.
- [ ] Gotowy raport jest ponawiany bez kolejnej analizy. Przed zapisem serwer uwzględnia cofnięcie dostępu i wcześniejsze niejednoznaczne odpowiedzi GitHuba.
- [ ] Podczas awarii całej instalacji jedna zaległa publikacja sprawdza dostępność zapisu. Po sukcesie pozostałe ruszają kolejno. Błąd jednego PR-a nie wstrzymuje innych.
- [ ] Octokit nie dubluje prób zaplanowanych przez serwer. Błąd trwały lub wyczerpanie prób daje `failed` z etapem i przyczyną błędu oraz zachowanym raportem, jeśli powstał.

## Comments

### Ustalenia z [#11 — przyjęcie webhooka](11-webhook-i-komentarz.md)

W #11 serwer zapisuje zlecenie przed odpowiedzią HTTP 204 i wykonuje pierwszą weryfikację w tle. Po błędzie przejściowym pozostawia `pending_verification` i loguje bezpieczną przyczynę. Automatyczne ponowienia weryfikacji wdrażamy w #24 razem z ponowieniami publikacji. Po wysłaniu 204 błąd weryfikacji dotyczy już zapisanego zlecenia.

Przy braku odpowiedzi HTTP nie ma nagłówków. W używanej wersji Octokita błąd sieciowy może mieć `error.status === 500` bez `error.response`. Przy klasyfikacji sprawdzamy też przyczynę wyjątku. Przy ograniczeniu liczby żądań uwzględniamy `Retry-After` i `X-RateLimit-Reset` zgodnie z dokumentacją. Do bazy i logów nie trafiają surowe wyjątki ani dane uwierzytelniające.

**Do ustalenia w #24** pozostają odstępy i limit ponowień weryfikacji PR-a. Uzgodnione okna 24 godzin dotyczą obu etapów publikacji.
