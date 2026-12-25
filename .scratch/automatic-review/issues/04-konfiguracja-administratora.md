# 04: Pierwsze uruchomienie Hono i logowanie administratora

Status: done

**What to build:** Właściciel nowej instancji zabezpiecza ją jednorazowym kodem i ustawia hasło w anglojęzycznym panelu HTML obsługiwanym przez Hono.

**Blocked by:** [02 — Wydzielenie wspólnego silnika review](02-wspolny-silnik.md)

**Historyjki ze specyfikacji** — 5, 6

## Kryteria akceptacji

- [x] Przed konfiguracją osoba znająca wyłącznie publiczny adres nie może ustawić hasła, podłączyć integracji ani korzystać z panelu.
- [x] Krótkotrwały kod można odczytać na serwerze. Wygasły, błędny lub wykorzystany kod nie pozwala dokończyć konfiguracji.
- [x] Po ustawieniu hasła administrator może się zalogować. Chronione strony i operacje wymagają ważnej sesji.
- [x] Restart zachowuje konfigurację w trwałym magazynie danych i nie przywraca możliwości przejęcia instancji przez pierwszą konfigurację.

## Comments

Użytkownik potwierdził ukończenie. Na `feature/automatic-review` (`64c64b2`) `pnpm check` zakończyło się powodzeniem: lint, kontrola typów i 53/53 testy. Scenariusze `auth:setup-access`, `auth:setup-expiration` i `auth:setup-concurrency` sprawdzają dostęp i jednorazowość kodu, `auth:session-lifecycle` sprawdza logowanie i sesje, a `auth:restart` i `auth:database-recovery` potwierdzają zachowanie konfiguracji po restarcie i ochronę przy uszkodzeniu bazy.
