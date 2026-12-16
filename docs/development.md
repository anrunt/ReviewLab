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

GitHub Actions uruchamia tę samą komendę przy utworzeniu lub aktualizacji PR-a.
Pominięcie lokalnego hooka nie pomija sprawdzania na GitHubie.
