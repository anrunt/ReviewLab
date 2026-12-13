---
status: accepted
---

# Wspólny pakiet do wykonywania review w monorepo pnpm

W jednym repozytorium z pnpm workspaces utrzymujemy serwer Hono w `apps/server`, narzędzie deweloperskie w `apps/cli` i logikę wykonywania review w `packages/reviewer`. Obie aplikacje wywołują bezpośrednio operacje rozpoczęcia i wznowienia review z tego samego pakietu. Serwer obsługuje zdarzenia i publikuje raport na GitHubie, a CLI pozwala lokalnie sprawdzić wynik bez publikacji.

Osobny pakiet wymaga utrzymania jawnego interfejsu i zależności. Pozwala sprawdzać ten sam przebieg lokalnie i na serwerze bez uruchamiania CLI z serwera, odczytywania komunikatów terminala ani uzależniania analizy od obsługi HTTP.

Podział na pakiety nie zapewnia izolacji wykonania. Docelowo chcemy odizolować całego agenta wraz z narzędziami, aby mógł uruchamiać kod i testy ocenianego projektu we własnym środowisku. Wybór technologii izolacji pozostaje otwarty.
