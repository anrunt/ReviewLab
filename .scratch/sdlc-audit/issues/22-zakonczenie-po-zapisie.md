# 22: Zakończenie analizy po zapisaniu raportu

Status: done

**Etap 4** — Stan i zakończenie review

**What to build:** Skuteczne samodzielne wywołanie `submit_review_report` kończy generowanie przez wbudowane `control.terminate` w pi-durable. Zapisany raport pozostaje źródłem wyniku.

**Blocked by:** [11 — Odzyskiwanie review po awarii](11-odzyskiwanie-review.md), [13 — Walidacja raportu i trwały limit korekt](13-walidacja-i-korekta.md), [14 — Brak raportu i automatyczne przypomnienie](14-brak-raportu.md)

**[Historyjki ze specyfikacji](../spec.md)** — 43, 44

## Kryteria akceptacji

- [x] Zakończenie jest sygnalizowane dopiero po przejściu walidacji i trwałym zapisie. W rundzie zawierającej tylko skuteczne wysłanie raportu nie ma kolejnego żądania do modelu.
- [x] Prompt nie nakazuje dodatkowej wiadomości potwierdzającej. Nadal wymaga kompletnego raportu przez narzędzie.
- [x] W rundzie mieszanej obowiązuje reguła biblioteki wymagająca zakończenia przez wszystkie wywołania. Wynik jednego narzędzia nie ukrywa pozostałych.
- [x] Odrzucenie, błąd techniczny i brak raportu nie dają sukcesu. Korekta i przypomnienie działają jak wcześniej.
- [x] Awaria między zapisem a zakończeniem rozmowy nadal pozwala odczytać identyczny wynik bez ponowienia analizy.

## Dowód wykonania

Porównanie liczby żądań przed zmianą i po niej dla tej samej sekwencji odpowiedzi, ślad rundy mieszanej oraz wyniki powiązanych scenariuszy awarii i korekty.

## Comments

Zaimplementowano w commicie `7decf36` (`control: { terminate: true }` w `submit_review_report`, blokada rundy mieszanej w `ToolTask.beforeTool` i aktualizacja `SYSTEM-PROMPT.md`) w połączeniu z pierwszeństwem zapisanego raportu w `resumeReview`. Dodano test regresyjny `review:mixed-tool-turn` w `packages/reviewer/test/review-report.test.ts`.

Dowody wykonania:
- Porównanie liczby żądań dla tej samej sekwencji (`read_repo_snapshot_file` -> `submit_review_report` -> zakolejkowana wiadomość potwierdzająca): bez `control.terminate` 3 żądania do modelu; z `control: { terminate: true }` 2 żądania (`review:success` oraz `review:mixed-tool-turn`, brak 3. wywołania).
- Runda mieszana (`review:mixed-tool-turn`): w turze z `[read_repo_snapshot_file, submit_review_report]` narzędzie odczytu zwraca zawartość pliku, `ToolTask.beforeTool` blokuje `submit_review_report` bez przedwczesnego zapisu `ReviewDoc.report` i bez zużycia korekty (`report: null`, `reportToolResultId: null`, `rejectedReportResultIds: []`), oba wyniki trafiają do 2. tury modelu, a samodzielne `submit_review_report` kończy rozmowę bez 3. żądania.
- Powiązane scenariusze awarii, korekty, przypomnienia i błędów technicznych przeszły w pełnym `pnpm check` (47/47 testów, w tym `review:crash-after-report`, `review:cleanup-failure`, `review:resume-without-model-access`, `review:invalid-report`, `review:correction-success`, `review:correction-exhausted`, `review:correction-after-restart`, `review:technical-failure`, `patch:git-unavailable`, `review:missing-report`, `review:report-reminder`, `review:reminder-after-restart`).

Wybrana reprodukcja: `pnpm test review:mixed-tool-turn`.
