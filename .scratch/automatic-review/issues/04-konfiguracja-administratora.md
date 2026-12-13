# 04: Pierwsze uruchomienie Hono i logowanie administratora

Status: ready-for-agent

**What to build:** Właściciel nowej instancji zabezpiecza ją jednorazowym kodem i ustawia hasło w anglojęzycznym panelu HTML obsługiwanym przez Hono.

**Blocked by:** [02 — Wydzielenie wspólnego silnika review](02-wspolny-silnik.md)

**Historyjki ze specyfikacji** — 5, 6

## Kryteria akceptacji

- [ ] Przed konfiguracją osoba znająca wyłącznie publiczny adres nie może ustawić hasła, podłączyć integracji ani korzystać z panelu.
- [ ] Krótkotrwały kod można odczytać na serwerze. Wygasły, błędny lub wykorzystany kod nie pozwala dokończyć konfiguracji.
- [ ] Po ustawieniu hasła administrator może się zalogować. Chronione strony i operacje wymagają ważnej sesji.
- [ ] Restart zachowuje konfigurację w trwałym magazynie danych i nie przywraca możliwości przejęcia instancji przez pierwszą konfigurację.
