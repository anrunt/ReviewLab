# 10: Instalacja GitHub App i wybór repozytoriów

Status: ready-for-agent

**What to build:** Właściciel instaluje aplikację na jednym koncie lub w jednej organizacji i zarządza zakresem automatycznych review w ustawieniach GitHuba.

**Blocked by:** [09 — Rejestracja prywatnej GitHub App przez manifest](09-github-app-manifest.md)

**Historyjki ze specyfikacji** — 12, 13, 15, 19

## Kryteria akceptacji

- [ ] Panel prowadzi do instalacji zarejestrowanej aplikacji i rozpoznaje właściwego właściciela oraz instalację. Obca instalacja nie rozszerza zakresu instancji.
- [ ] Po powrocie administrator widzi stan instalacji, rzeczywistą listę objętych nią repozytoriów i odnośnik do ustawień instalacji na GitHubie.
- [ ] Dodanie i usunięcie repozytorium na GitHubie znajduje odzwierciedlenie w panelu. Serwer rozpoznaje początek bieżącego okresu włączenia dla każdego repozytorium również po restarcie.
- [ ] Ponowne dodanie repozytorium ustanawia nowy okres włączenia. Sama zmiana listy repozytoriów nie zleca review istniejących PR-ów.
