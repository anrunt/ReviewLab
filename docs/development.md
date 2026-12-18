# Sprawdzanie projektu

Na świeżym checkoutcie użyj wersji Node z `.nvmrc` i wersji pnpm z pola
`packageManager` w `package.json`, a następnie uruchom:

```sh
pnpm install --frozen-lockfile
pnpm check
```

Aby opt-in włączyć sprawdzanie przed commitem, uruchom z katalogu głównego:

```sh
sh tools/install-git-hooks.sh
```

Instalator ustawia `core.hooksPath` tylko dla klona, nie zmienia konfiguracji
globalnej ani nie zastępuje istniejących hooków. Jeśli masz własny hook,
możesz dodać do niego `pnpm check`. Aby cofnąć instalację, usuń lokalne
ustawienie poleceniem `git config --local --unset core.hooksPath`, o ile
nadal ma wartość `.githooks`.

GitHub Actions uruchamia `pnpm check` w dwóch przypadkach.

- Przy otwarciu PR-a, jego ponownym otwarciu lub zmianie kodu na gałęzi
  źródłowej. Nowy przebieg anuluje trwające sprawdzenie tego samego PR-a.
- Po pushu na `master` lub `feature/automatic-review`, także po scaleniu PR-a.

CI pomija tagi oraz pushe na inne gałęzie bez otwartego PR-a.
Jeśli `feature/automatic-review` jest źródłem PR-a do `master`, push na nią
uruchamia osobno sprawdzenie gałęzi i PR-a. Pominięcie lokalnego hooka
nie wyłącza CI.

Na `feature/automatic-review` [reguła GitHuba](https://github.com/anrunt/ReviewLab/rules/29739933)
wymaga pomyślnego wyniku zadania `check`. Administratorzy repozytorium
mogą ominąć tę regułę przy bezpośrednim pushu i scalaniu PR-a.
Po bezpośrednim pushu błąd CI nie cofa przyjętych zmian.
