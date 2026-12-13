# 19: Prezentacja problemów i propozycji naprawy

Status: ready-for-agent

**What to build:** Autor PR-a może ocenić wagę problemów i rozwinąć propozycję naprawy bez opuszczania komentarza bota.

**Blocked by:** [14 — Publikacja wyniku review w komentarzu na GitHubie](14-publikacja-wyniku.md)

**Historyjki ze specyfikacji** — 33, 34, 35, 36, 37, 42

## Kryteria akceptacji

- [ ] Wynik zawiera podsumowanie i SHA. Przy każdym problemie widać wagę, plik, lokalizację, scenariusz i skutek.
- [ ] Domyślnie zwinięta sekcja pod problemem pokazuje przewidziany w raporcie diff albo samodzielny prompt naprawczy. Publikacja nie modyfikuje plików.
- [ ] Przy braku problemów autor otrzymuje jednoznaczny komunikat. W raporcie częściowym widzi pominięte pliki i ograniczenia, także gdy lista problemów jest pusta.
- [ ] Formatowanie zachowuje treść kodu i czytelność sekcji na GitHubie. Błąd analizy nie jest prezentowany jako raport bez problemów.
