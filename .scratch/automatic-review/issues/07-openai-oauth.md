# 07: Połączenie konta OpenAI z panelu

Status: ready-for-agent

**What to build:** Zalogowany administrator łączy lokalnie działający serwer z ChatGPT, widzi stan połączenia i może ponowić autoryzację. Połączenie wykorzystuje istniejącego dostawcę `openai` zgodnie z ADR-0002.

**Blocked by:** [04 — Pierwsze uruchomienie Hono i logowanie administratora](04-konfiguracja-administratora.md)

**Historyjki ze specyfikacji** — 8, 10

## Kryteria akceptacji

- [ ] Panel inicjuje OAuth w przeglądarce i odbiera wynik logowania bez ręcznego wklejania parametrów przekierowania, klucza API lub zmiany dostawcy na wariant legacy.
- [ ] Udane połączenie jest dostępne dla silnika review po zamknięciu przeglądarki i restarcie serwera. Biblioteka obsługuje odświeżanie i trwały zapis tokenów.
- [ ] Panel pokazuje stan połączenia i umożliwia ponowne logowanie. Anulowanie lub błąd autoryzacji nie daje fałszywego potwierdzenia połączenia.
- [ ] Osoba bez sesji administratora nie może rozpocząć ani przejąć konfiguracji. Komunikaty o błędach nie ujawniają tokenów ani adresu powrotnego z parametrami.
