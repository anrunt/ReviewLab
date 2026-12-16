# 06: Aktualizacja ADR-0002

Status: done

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** Czytelnik ADR-0002 otrzymuje aktualny opis ochrony danych uwierzytelniania i rozmów.

**Blocked by:** None (can start immediately)

**[Historyjki ze specyfikacji](../spec.md)** — 9

## Kryteria akceptacji

- [x] Usunięte są dwa nieaktualne zdania o zastępowaniu końcowych błędów strumienia przed utrwaleniem i zachowaniu przez ten mechanizm klasyfikacji ponowień.
- [x] Pozostają ustalenia o OAuth, komunikatach CLI, ukrywaniu sekretów i uprawnieniach SQLite, WAL oraz SHM.
- [x] Zmiana dotyczy tylko treści decyzji. Nie dodaje wrappera `streamSimple` ani nowych gwarancji dotyczących danych w błędach dostawcy.

## Dowód wykonania

Wąski diff ADR-0002 zestawiony z aktualną obsługą błędów. Bez zmian w zachowaniu aplikacji.

## Comments

[PR #5](https://github.com/anrunt/ReviewLab/pull/5) scalono z `feature/automatic-review`. Zmiana ograniczyła się do usunięcia dwóch zdań z ADR-0002. Jak opisano w PR-ze, silnik mapuje zapisany `model_error` na komunikat aplikacji, a `retryReview` korzysta z zapisanego powodu błędu. Zachowanie aplikacji pozostało bez zmian.
