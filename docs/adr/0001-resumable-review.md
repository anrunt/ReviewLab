---
status: accepted
---

# Wznawianie niedokończonego review w pierwszej wersji

Pierwsza wersja umożliwia wznowienie niedokończonego review po awarii. Review jest związane z ustalonymi SHA, kontekstem PR-a i konfiguracją, w tym treścią użytego system promptu; nowe commity wymagają nowego review.

Przygotowanie wejścia, przygotowanie snapshotu, analiza oraz walidacja i zapis raportu mają zapisywany postęp. Korzystamy z trwałej rozmowy i mechanizmów zadań pi-durable, a aplikacja odpowiada za powiązanie tego stanu z wejściem review i dostępnością plików właściwego snapshotu. Sam zapis rozmowy nie zapewnia odtworzenia całego procesu. Niepoprawny raport otrzymuje jedną próbę korekty w tej samej rozmowie, bez rozpoczynania całej analizy od nowa.

Przyjmujemy koszt obsługi trwałego stanu i odtwarzania przerwanej pracy, aby awaria na późnym etapie nie wymuszała ponownej analizy całego PR-a. Nie gwarantujemy zachowania niedokończonego żądania do modelu: operacja przerwana przed zapisaniem wyniku może wymagać ponowienia.

Każde review otrzymuje identyfikator i jest wznawiane jawną komendą. Wznowienie wykorzystuje zapisane wejście i konfigurację; zwykłe uruchomienie review dla URL-a PR-a rozpoczyna nową ocenę.

Każdy snapshot znajduje się we własnym katalogu danych aplikacji, poza systemowym katalogiem tymczasowym. Review oczekujące na wznowienie zachowuje snapshot między uruchomieniami. Po poprawnym zakończeniu review usuwamy pliki snapshotu, zachowując raport, rozmowę i dane wejściowe. Nowe commity wymagają pobrania nowego snapshotu.

Wyjątkiem jest cofnięcie dostępu do repozytorium podczas automatycznego review. Serwer zatrzymuje pracę i usuwa snapshot anulowanego review, ponieważ nie będzie go wznawiał. Dotychczasowe raporty i rozmowy pozostają zapisane i mogą zawierać fragmenty kodu.

Ponowienie przygotowania snapshotu usuwa poprzednią zawartość katalogu ekstrakcji, ponieważ przerwane rozpakowywanie może pozostawić częściowe pliki. Podczas ekstrakcji pomijamy jeden segment ścieżki, ponieważ GitHub umieszcza zawartość archiwum w katalogu nadrzędnym. Dzięki temu narzędzia snapshotu używają ścieżek względnych wobec katalogu głównego repozytorium.

Poprawne zakończenie oznacza przejście walidacji raportu i jego trwały zapis. Następnie aplikacja automatycznie usuwa snapshot, bez dodatkowego potwierdzenia użytkownika. Samo otrzymanie końcowej odpowiedzi modelu nie oznacza zakończenia review.

Nie ograniczamy liczby wywołań narzędzi. Wznowienie po awarii zachowuje wykorzystaną próbę korekty raportu. Włączamy automatyczną kompakcję kontekstu podczas długich analiz.

Każde review ma własny UUID i katalog `reviews/<uuid>/` z bazą `conversation.sqlite` oraz snapshotem w `snapshot/`. Proces CLI otwiera osobny Harness dla tej bazy. Polecenie `review` tworzy w niej główną rozmowę pi-durable, a `resume <uuid>` odczytuje istniejącą rozmowę. Identyfikator rozmowy jest lokalny dla bazy. Planowanie pracy przez Harness obejmuje tylko wybrane review.

Adapter SQLite pi-durable nie koordynuje wielu instancji Harnessu. Przed otwarciem bazy proces uzyskuje blokadę `processLock` dla jej pełnej ścieżki i zwalnia ją po zamknięciu Harnessu. Różne review mogą działać równolegle. Próba równoczesnego wznowienia tego samego review kończy się błędem w drugim procesie.

Anulowanie oczekiwania zostawia generowanie aktywne. Gdy przerywamy aktywne żądanie, wywołujemy `conversation.abort` z osobnym kontekstem, aby pi-durable mógł zapisać przerwanie i wysłać sygnał do żądania modelu. Zamykanie zasobów też używa kontekstu niezależnego od limitu review. Po otwarciu Harness odpowiada za zamknięcie swojej bazy. Jeśli otwarcie Harnessu się nie powiedzie, bazę zamyka aplikacja.

Cache współdzielony między review, analiza kolejnych commitów w ramach istniejącego review oraz automatyczna implementacja poprawek po komentarzu na GitHubie pozostają poza zakresem pierwszej wersji.
