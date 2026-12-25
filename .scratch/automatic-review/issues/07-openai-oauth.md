# 07: Połączenie konta OpenAI z panelu

Status: done

**What to build:** Zalogowany administrator łączy lokalnie działający serwer z ChatGPT, widzi stan połączenia i może ponowić autoryzację. Połączenie wykorzystuje istniejącego dostawcę `openai` zgodnie z ADR-0002.

**Blocked by:** [04 — Pierwsze uruchomienie Hono i logowanie administratora](04-konfiguracja-administratora.md)

**Historyjki ze specyfikacji** — 8, 10

## Kryteria akceptacji

- [x] Panel inicjuje OAuth w przeglądarce i odbiera wynik logowania bez ręcznego wklejania parametrów przekierowania, klucza API lub zmiany dostawcy na wariant legacy.
- [x] Udane połączenie jest dostępne dla silnika review po zamknięciu przeglądarki i restarcie serwera. Biblioteka obsługuje odświeżanie i trwały zapis tokenów.
- [x] Panel pokazuje stan połączenia i umożliwia ponowne logowanie. Anulowanie lub błąd autoryzacji nie daje fałszywego potwierdzenia połączenia.
- [x] Osoba bez sesji administratora nie może rozpocząć ani przejąć konfiguracji. Komunikaty o błędach nie ujawniają tokenów ani adresu powrotnego z parametrami.

## Comments

`pnpm test openai:` (8/8) sprawdza sesje, odrzucenie obcych powrotów, wylogowanie podczas wymiany, ponowne logowanie, anulowanie, błędy, restart i odświeżanie tokenów dla silnika. Testy używają rzeczywistego lokalnego portu powrotnego i kontrolowanych odpowiedzi dostawcy. Docker + HTTPS: odrzucono obcą odmowę bez przerwania logowania; potwierdzono poprawną odmowę i anulowanie. Poprawka `pi-ai@1.4.0` przez `pnpm patch` jest potrzebna do sprawdzania `state` przy odmowie i neutralnego komunikatu przed zapisem tokenów. Przy aktualizacji biblioteki sprawdzić, czy można ją usunąć. Bez ręcznego logowania do rzeczywistego konta.

Zintegrowane zmiany #05, #07 i #09: `pnpm check` (lint, typy, 71/71 testów) i `pnpm build:web` przeszły. Status dotyczy odbioru implementacji, nie scalenia PR-a.
