# 01: Migracja CLI do pnpm workspaces

Status: done

**What to build:** Programista może zainstalować zależności z katalogu głównego monorepo i nadal używać dotychczasowego CLI. Ten krok przygotowuje podział aplikacji opisany w ADR-0004.

**Blocked by:** None (can start immediately)

**Historyjki ze specyfikacji** — 50

## Kryteria akceptacji

- [x] Po instalacji z jednego pliku blokady pnpm rozpoznaje CLI jako pakiet w workspace.
- [x] Z katalogu głównego można sprawdzić stan logowania, zlecić review dla URL-a PR-a i wznowić review po identyfikatorze.
- [x] CLI odnajduje istniejące dane logowania, prompt i zapisane rozmowy. Migracja nie wymaga ponownego logowania ani przenoszenia danych użytkownika.
- [x] Sprawdzenie typów i lint uruchamiane z katalogu głównego nadal obejmują przeniesiony kod.

## Comments

Zamknięte decyzją użytkownika. Potwierdzono czystą instalację ze wspólnym plikiem blokady, wykrycie pakietu CLI, odczyt stanu OAuth, ścieżkę promptu oraz objęcie 12 plików przez lint i TypeScript.

Weryfikacja poleceń `review` i `resume` objęła obsługę braku tokenu i nieistniejącego identyfikatora. Nie uruchamiano analizy rzeczywistego PR-a. Brakowało zapisanej rozmowy do wznowienia. Pełny typecheck zgłosił te same 43 błędy deklaracji zależności co przed migracją. Lint i sprawdzenie typów z pominięciem deklaracji bibliotek przeszły.
