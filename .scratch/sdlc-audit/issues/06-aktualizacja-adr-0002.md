# 06: Aktualizacja ADR-0002

Status: ready-for-agent

**Etap 1** — Statyczne zabezpieczenia jakości

**What to build:** Czytelnik ADR-0002 otrzymuje aktualny opis ochrony danych uwierzytelniania i rozmów.

**Blocked by:** None (can start immediately)

**[Historyjki ze specyfikacji](../spec.md)** — 9

## Kryteria akceptacji

- [ ] Usunięte są dwa nieaktualne zdania o zastępowaniu końcowych błędów strumienia przed utrwaleniem i zachowaniu przez ten mechanizm klasyfikacji ponowień.
- [ ] Pozostają ustalenia o OAuth, komunikatach CLI, ukrywaniu sekretów i uprawnieniach SQLite, WAL oraz SHM.
- [ ] Zmiana dotyczy tylko treści decyzji. Nie dodaje wrappera `streamSimple` ani nowych gwarancji dotyczących danych w błędach dostawcy.

## Dowód wykonania

Wąski diff ADR-0002 zestawiony z aktualną obsługą błędów. Bez zmian w zachowaniu aplikacji.
