# 04: Automatyczna konfiguracja przez jednorazowy link

Status: done

**Etap 3** — Jednorazowy link i ustawienie hasła

**What to build:** Właściciel klika link z terminala SSH na swoim komputerze. Panel potwierdza kod i otwiera krok ustawiania hasła bez przepisywania sekretu. Obie metody korzystają z tego samego kodu i tej samej sesji konfiguracji.

**Blocked by:** [02 — Udostępnienie panelu przez Hono i obsługa publicznego adresu](02-publiczny-adres-panelu.md), [03 — Jednorazowy kod konfiguracyjny i potwierdzenie dostępu do serwera](03-kod-konfiguracyjny.md)

**Historyjki ze [specyfikacji](../spec.md)** — 2, 6, 7, 9–11, 13

## Kryteria akceptacji

- [x] Interaktywny terminal i prywatny plik zawierają pełny link do `/setup#code=…`, kod do przepisania oraz wspólny termin ważności. Link powstaje na podstawie `PUBLIC_URL` i działa także za proxy HTTPS. Logi procesu w tle nie zawierają linku z kodem.
- [x] Pobranie strony metodą GET nie zużywa kodu. Przeglądarka odczytuje fragment adresu, natychmiast usuwa go z bieżącego wpisu historii i tylko raz przesyła kod w treści żądania weryfikacji. Odświeżenie strony nie ponawia wysyłki.
- [x] Po potwierdzeniu panel przechodzi do `/setup/password` z ważną sesją konfiguracji. Przed integracją z ticketem 05 wynik da się potwierdzić po adresie i statusie sesji. Zapis hasła należy do 05.
- [x] Wejście bez kodu lub nieudana weryfikacja udostępnia formularz ręczny. Wykorzystanie kodu jedną metodą wyklucza ponowne użycie drugą, także w innej przeglądarce.
- [x] Kod nie trafia do parametrów zapytania, lokalnego magazynu przeglądarki, błędów ani logów dostępu. Użycie lub wygaśnięcie kodu usuwa również jego kopię z linkiem.

## Comments

### 2026-12-23 — odbiór lokalny etapu 3

- Na odizolowanych instancjach terminal interaktywny i plik `setup-code` (0600) podały identyczny link, kod i termin. Przy przekierowanym wyjściu sprawdzono brak linku z kodem i sekretu w logach. GET /setup nie zużył kodu. Link z PUBLIC_URL wskazał właściwy host i port HTTPS; przez lokalne proxy TLS sprawdzono GET strony i oba POST-y API.
- W przeglądarce z buildu Hono otwarcie linku spowodowało jeden POST /api/setup/verify (204) i przejście na /setup/password. Adres bez fragmentu i parametrów, brak kodu w bieżącym stanie historii, localStorage i sessionStorage. Po odświeżeniu tylko odczyt statusu, bez powtórki POST. Drugi profil nie mógł ponownie użyć kodu. W drugą stronę sprawdzono ponowienie tym samym API po ręcznym potwierdzeniu.
- Sprawdzono wejście bez fragmentu, błędny link i wklejenie linku na otwartej stronie /setup. Po przeglądzie usunięto osobny nasłuch historii na rzecz beforeLoad i przekierowania TanStack Routera. Powtórzono błąd w tej samej karcie: widoczny komunikat i ręczny formularz; kolejny prawidłowy link działa. Przez Vite sprawdzono całą ścieżkę ręczną.
- Użycie kodu usuwa plik. Wygaśnięcie sprawdzono w osobnej kopii z czasem skróconym do 5 s: plik zniknął, weryfikacja zwróciła 410. W projekcie pozostało 15 minut.
- Po integracji i przeglądzie przeszły `pnpm build:web` i `pnpm check` (lint, typy, 47 istniejących testów). Zachowanie konfiguracji sprawdzono ręcznie. Bez nowych testów, commitów i PR-ów.
