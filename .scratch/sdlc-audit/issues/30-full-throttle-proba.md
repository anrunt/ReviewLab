# 30: Weryfikacja całego workflow full-throttle

Status: ready-for-agent

**Etap 6** — Skill full-throttle

**What to build:** Niezależny agent wykonuje próbę całego workflow na jednorazowym projekcie z przygotowanymi zależnościami i kontrolowaną porażką.

**Blocked by:** [29 — Autonomiczna realizacja i delegowanie zadań](29-full-throttle-realizacja.md)

**[Historyjki ze specyfikacji](../spec.md)** — 60, 61

## Kryteria akceptacji

- [ ] Próba obejmuje dwa zadania niezależne, trzecie zależne od obu, czwarte wymagające decyzji człowieka i piąte z nieudaną weryfikacją. Dane i zmiany są odizolowane od prawdziwego backlogu.
- [ ] Po jednym zatwierdzeniu zakresu agent deleguje dozwoloną pracę, weryfikuje integrację i podejmuje trzecie zadanie dopiero po ukończeniu obu poprzedników.
- [ ] Zadanie wymagające decyzji i niewyjaśniona porażka nie otrzymują `done`. Agent potrafi kontynuować niezależną pracę bez rozszerzenia zgody.
- [ ] Raport końcowy zgadza się z rzeczywistymi statusami, rezultatami i uprawnieniami. Na ponownym uruchomieniu zakończone zadania nie są realizowane drugi raz.

## Dowód wykonania

Porównanie oczekiwanych i faktycznych statusów pięciu ticketów, kolejność delegowania, liczba interwencji użytkownika oraz przykłady dowodów sukcesu i porażki.
