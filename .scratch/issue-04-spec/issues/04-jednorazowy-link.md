# 04: Automatyczna konfiguracja przez jednorazowy link

Status: ready-for-agent

**Etap 3** — Jednorazowy link i ustawienie hasła

**What to build:** Właściciel klika link z terminala SSH na swoim komputerze. Panel potwierdza kod i otwiera krok ustawiania hasła bez przepisywania sekretu. Obie metody korzystają z tego samego kodu i tej samej sesji konfiguracji.

**Blocked by:** [02 — Udostępnienie panelu przez Hono i obsługa publicznego adresu](02-publiczny-adres-panelu.md), [03 — Jednorazowy kod konfiguracyjny i potwierdzenie dostępu do serwera](03-kod-konfiguracyjny.md)

**Historyjki ze [specyfikacji](../spec.md)** — 2, 6, 7, 9–11, 13

## Kryteria akceptacji

- [ ] Interaktywny terminal i prywatny plik zawierają pełny link do `/setup#code=…`, kod do przepisania oraz wspólny termin ważności. Link powstaje na podstawie `PUBLIC_URL` i działa także za proxy HTTPS. Logi procesu w tle nie zawierają linku z kodem.
- [ ] Pobranie strony metodą GET nie zużywa kodu. Przeglądarka odczytuje fragment adresu, natychmiast usuwa go z bieżącego wpisu historii i tylko raz przesyła kod w treści żądania weryfikacji. Odświeżenie strony nie ponawia wysyłki.
- [ ] Po potwierdzeniu panel przechodzi do `/setup/password` z ważną sesją konfiguracji. Przed integracją z ticketem 05 wynik da się potwierdzić po adresie i statusie sesji. Zapis hasła należy do 05.
- [ ] Wejście bez kodu lub nieudana weryfikacja udostępnia formularz ręczny. Wykorzystanie kodu jedną metodą wyklucza ponowne użycie drugą, także w innej przeglądarce.
- [ ] Kod nie trafia do parametrów zapytania, lokalnego magazynu przeglądarki, błędów ani logów dostępu. Użycie lub wygaśnięcie kodu usuwa również jego kopię z linkiem.
