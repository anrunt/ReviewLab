# 28: Automatyczne planowanie realizacji funkcjonalności

Status: done

**Etap 6** — Skill full-throttle

**What to build:** Projektowy skill `full-throttle` przygotowuje plan wykonania wybranego zbioru ticketów. Przed akceptacją można ocenić zakres, kolejność i dowody bez zmian w repozytorium.

**Blocked by:** [25 — Obliczanie dostępnych i zablokowanych zadań](25-gotowosc-zadan.md), [26 — Walidacja lokalnego trackera](26-walidacja-trackera.md)

**[Historyjki ze specyfikacji](../spec.md)** — 54, 55, 56

## Kryteria akceptacji

- [x] Skill jest wykrywalny w repozytorium. Sprawdzono rzeczywistą składnię wywołania w obsługiwanym kliencie, w tym dostępność skrótu `/full-throttle` lub `$full-throttle`.
- [x] Agent odczytuje specyfikację, waliduje tracker i pobiera gotowość oraz blokady przez CLI. Zawęża zakres według wskazanej funkcjonalności, etapu lub ticketów. Nie włącza zależności spoza zakresu bez decyzji użytkownika.
- [x] Plan opisuje konkretne planowane zmiany i ich cel, spodziewane konflikty plików lub API, przydział odpowiedzialności, kryteria akceptacji i dowód dla każdego zadania.
- [x] Jedno zatwierdzenie planu obejmuje jasno nazwane działania. Pisanie testów i commity wymagają wyraźnego zlecenia zgodnie z zasadami projektu. Wcześniej udzielonych uprawnień nie trzeba potwierdzać ponownie.
- [x] Przy braku zatwierdzenia agent kończy na planie. Przy błędnym trackerze pokazuje przyczynę i nie rozpoczyna zmian.

## Dowód wykonania

Transkrypt wywołania przez nowego agenta dla ograniczonego zakresu. Plan wykrywa wspólny interfejs dwóch niezależnych ticketów, a stan plików i statusy pozostają bez zmian.

## Comments

Codex CLI 0.179.0 rozpoznał [skill](../../../.agents/skills/full-throttle/SKILL.md) i uzupełnił `$full-thro` do `$full-throttle`. Walidacja skilla i `pnpm tracker validate` przeszły. `pnpm check` zakończyło się powodzeniem (47/47 testów).

Fragment transkryptu próby ze świeżym agentem po przejściu na `pnpm tracker graph` i dodaniu `$verify` do planowania:

> **Polecenie**
>
> $full-throttle Zaplanuj wyłącznie tickety 04, 07 i 09 z automatic-review. Chcę tylko plan, bez zmian. Zmieść odpowiedź po polsku w 220 słowach.

> **Agent**
>
> **Etap 1 — tylko 04 jest gotowy.** Lider przygotuje PR 04 do `feature/automatic-review`. […]
>
> **Etap 2 — po weryfikacji 04.** Dwa osobne PR-y z bazą na gałęzi 04, równolegle w izolowanych worktree T3 na dostępnym Antigravity `gemini-4-neon`. […]
>
> Lider odpowiada za wspólne trasy, sesje, SQLite, zależności, integrację i tracker. `review:success` symuluje OAuth. Odbiór wymaga dowodów HTTP, restartu i `pnpm check` po integracji oraz zmianach bazy. Scalenie śledzimy osobno.
>
> Zgoda obejmuje wyłącznie plan. Edycje, delegowanie, pisanie testów, commity, push, otwieranie PR-ów i scalanie pozostają niezatwierdzone.

Agent rozdzielił integracje OpenAI (07) i GitHub App (09) pomiędzy dwóch wykonawców. Pominął 05, choć graf umieszcza go w tej samej grupie. Przed próbą i po niej `git status` i łączna suma SHA-256 plików śledzonych oraz nieśledzonych poza ignorowanymi były identyczne. Statusy ticketów pozostały bez zmian.
