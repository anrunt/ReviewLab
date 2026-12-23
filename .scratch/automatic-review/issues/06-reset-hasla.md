# 06: Reset hasła administratora z hosta Dockera

Status: ready-for-agent

**What to build:** Administrator z dostępem do hosta odzyskuje panel po utracie hasła, bez kasowania danych i bez publicznego formularza resetu.

**Blocked by:** [05 — Uruchomienie serwera przez Docker Compose](05-docker-compose.md)

**Historyjki ze specyfikacji** — 7

## Kryteria akceptacji

- [ ] Polecenie administracyjne `reset-password` działa przez Docker Compose w działającej usłudze `server`, również w sesji SSH.
- [ ] Polecenie wymaga dwukrotnego podania nowego hasła bez wyświetlania znaków. Różne wartości lub anulowanie pozostawiają poprzednie hasło bez zmian.
- [ ] Po sukcesie stare hasło i wszystkie dotychczasowe sesje przestają działać. Nowe hasło umożliwia logowanie również po restarcie.
- [ ] Sprawdzono obie kolejności zakończenia logowania starym hasłem i resetu. Jeśli serwer zapisał sesję przed resetem, reset ją unieważnia. Jeśli reset zakończył się podczas weryfikacji starego hasła lub przed zapisem sesji, serwer odrzuca logowanie i nie wydaje sesji.
- [ ] Reset zachowuje stan pierwszej konfiguracji, ustawienia integracji, zlecenia i dane review.
