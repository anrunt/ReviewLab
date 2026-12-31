# 37: Weryfikacja autoryzacji OpenAI podczas review

Status: done

**Etap 7** — Przyszłe rozszerzenia

**What to build:** Scenariusze silnika używają rzeczywistego mechanizmu OAuth i tymczasowego magazynu danych logowania zgodnie z [ADR-0002](../../../docs/adr/0002-protect-credentials-and-conversations.md). Odpowiedzi modelu i usługi wymiany tokenów pozostają kontrolowane przez testy.

**Blocked by:** [36 — Komunikacja silnika review z lokalnym API GitHuba przez HTTP](36-reviewer-github-http.md)

**[Historyjki ze specyfikacji](../spec.md)** — 19, 69

## Kryteria akceptacji

- [x] Brak danych, sam zapisany klucz API oraz sam klucz w środowisku zatrzymują review z OPENAI_LOGIN_REQUIRED bez rozpoczęcia analizy.
- [x] Prawidłowy OAuth pozwala na review. Odświeżenie wygasłego tokenu zapisuje nowe dane, a odmowa odświeżenia wyklucza użycie klucza API.
- [x] Po usunięciu OAuth wznowienie wymagające analizy prosi o logowanie. Gotowy raport można odczytać bez danych logowania.
- [x] Sześć istniejących zestawów używa wspólnego przygotowania OAuth bez podawania sztucznych wyników listCredentials i getAuth.
- [x] Testy serwera blokują niespodziewane połączenia zewnętrzne, zachowując lokalny callback i symulowaną wymianę tokenów.

## Dowód wykonania

Wyniki scenariuszy autoryzacji, liczba wywołań modelu i odświeżeń, wynik pełnej weryfikacji. Testy korzystają wyłącznie z danych syntetycznych.

## Comments

Na bazie `fde0c4a` przeszły 104 testy. Sześć plików testowych używa teraz tymczasowego `auth.json` i rzeczywistej obsługi OAuth w `ModelRuntime`. W osobnej kopii wskazanie `wrong-auth.json` nadal pozwalało zaliczyć poprzedni `review:success`. Nowa wersja wykryła błąd i zgłosiła `OPENAI_LOGIN_REQUIRED`.

- `pnpm test review-auth:` — 8/8. Brak danych, sam klucz w pliku i sam klucz w środowisku zatrzymały review przed pobraniem archiwum i wywołaniem modelu. Ważny OAuth dał jedno wywołanie modelu bez odświeżania. Po wygaśnięciu tokenu wystarczyło jedno odświeżenie. Model otrzymał nowy token, a magazyn zapisał też zmieniony token odświeżania i datę ważności. HTTP 401 dało jedną próbę odświeżenia i zero wywołań modelu.
- Po przeglądzie Gemini Neon High dodano sprawdzenie utraty OAuth podczas analizy. Po pierwszym wywołaniu usunięto dane logowania przy dostępnym kluczu w środowisku. Analiza zakończyła się błędem `MODEL_ERROR` przed drugim wywołaniem. W osobnej kopii przywrócenie obsługi klucza API w konfiguracji dostawcy spowodowało dwa wywołania. Tylko nowy scenariusz wykrył tę regresję.
- Po przerwaniu procesu i usunięciu danych logowania niedokończona analiza wymagała logowania, a gotowy raport pozostał dostępny. Oba wznowienia wykonały zero żądań do GitHuba i zero wywołań modelu.
- `pnpm test openai:` — 10/10. W osobnej kopii próba połączenia zewnętrznego podczas sprzątania zasobów została zablokowana i spowodowała błąd testu nawet po przechwyceniu wyjątku.
- `pnpm test review:` — 23/23, `pnpm test snapshot:` — 10/10, `pnpm test patch:` — 6/6. Końcowe `pnpm check` potwierdziło lint, typy i 112/112 testów bez pominięć.

Model i odpowiedzi serwera wymiany tokenów są symulowane. Nie wykonywano płatnych zapytań ani ewaluacji jakości modelu.
