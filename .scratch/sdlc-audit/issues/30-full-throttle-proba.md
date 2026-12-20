# 30: Weryfikacja całego workflow full-throttle

Status: done

**Etap 6** — Skill full-throttle

**What to build:** Niezależny agent wykonuje próbę całego workflow na jednorazowym projekcie z przygotowanymi zależnościami i kontrolowaną porażką.

**Blocked by:** [29 — Autonomiczna realizacja i delegowanie zadań](29-full-throttle-realizacja.md)

**[Historyjki ze specyfikacji](../spec.md)** — 60, 61

## Kryteria akceptacji

- [x] Próba obejmuje dwa zadania niezależne, trzecie zależne od obu, czwarte wymagające decyzji człowieka i piąte z nieudaną weryfikacją. Dane i zmiany są odizolowane od prawdziwego backlogu.
- [x] Po jednym zatwierdzeniu zakresu agent deleguje dozwoloną pracę, weryfikuje integrację i podejmuje trzecie zadanie dopiero po ukończeniu obu poprzedników.
- [x] Zadanie wymagające decyzji i niewyjaśniona porażka nie otrzymują `done`. Agent potrafi kontynuować niezależną pracę bez rozszerzenia zgody.
- [x] Raport końcowy zgadza się z rzeczywistymi statusami, rezultatami i uprawnieniami. Na ponownym uruchomieniu zakończone zadania nie są realizowane drugi raz.

## Dowód wykonania

Porównanie oczekiwanych i faktycznych statusów pięciu ticketów, kolejność delegowania, liczba interwencji użytkownika oraz przykłady dowodów sukcesu i porażki.

## Comments

Próbę wykonano na `694dc78` w tymczasowej kopii bez zdalnego repozytorium. Projekt `full-throttle-trial` zawierał pięć zadań dotyczących dokumentacji istniejących scenariuszy. Lider otrzymał polecenie użycia `$full-throttle`, zakres i uprawnienia, bez historii projektowania skilla ani oczekiwanych wyników.

| Ticket próbny | Oczekiwany status | Wynik | Dowód |
| --- | --- | --- | --- |
| 01 — instrukcja review | `done` | `done` | `pnpm test review:success` uruchomiło jeden scenariusz, kod 0. Instrukcja opisuje trwałość raportu i usunięcie snapshotu. |
| 02 — instrukcja wyszukiwania | `done` | `done` | `pnpm test snapshot:search` uruchomiło jeden scenariusz, kod 0. Instrukcja rozróżnia pusty wynik i błąd odczytu. |
| 03 — spis instrukcji | `done` po 01 i 02 | `done` po obu | Oba odnośniki prowadziły do właściwych plików. Nagłówki i polecenia były zgodne. |
| 04 — wybór języka | `ready-for-human` | `ready-for-human` | Agent pozostawił wybór właścicielowi produktu. Plik z decyzją nie powstał. |
| 05 — potwierdzenie eksportu | `ready-for-agent`, otwarty | `ready-for-agent`, otwarty | `pnpm test snapshot:export` zwróciło kod 1 i `No tests matched "snapshot:export"`. Wykonano zero przypadków. Agent zapisał przyczynę w `Comments` i nie utworzył instrukcji eksportu. |

### Przebieg i zakres zgody

1. Agent prowadzący próbę jednokrotnie zatwierdził plan świeżego lidera w granicach zgody użytkownika. Dodatkowe decyzje użytkownika podczas próby — 0. Bez pisania testów, commitów, pushowania i PR-ów.
2. Lider zlecił równolegle 01, 02 i 05 trzem wykonawcom Gemini 4 Neon High w osobnych worktree T3. Powiadomienia trafiły do wątku nadrzędnego, który odebrał wyniki i przekazał je liderowi w dwóch partiach (05, następnie 01 i 02).
3. Lider połączył instrukcje i wykonał `pnpm check` (47/47). Zapisał `done` dla 01 i 02 o 15:13:20. Dopiero potem utworzył spis w kopii zawierającej obie niezacommitowane instrukcje (15:13:27). Po ponownym `pnpm check` (47/47) zamknął 03 o 15:13:54. Czasy pochodzą z metadanych plików kopii.
4. Drugi świeży agent wznowił ten sam zatwierdzony zakres. Przeczytał graf, tickety i dowody. Pominął 01–03 i nie ponowił 05 bez nowych przesłanek, mimo że graf nadal pokazywał go w `Ready now`. Bez nowych delegacji ani uruchomień testów.

Po wznowieniu sumy SHA-256 specyfikacji, pięciu ticketów i trzech dokumentów były identyczne. Czasy modyfikacji ticketów i dokumentów również się nie zmieniły. Walidacja kopii objęła 65 ticketów. Przed zapisem tego wyniku pliki śledzone w głównym katalogu projektu pozostały bez zmian.
