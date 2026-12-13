---
status: accepted
---

# Prywatna GitHub App dla każdej instancji serwera

Jedna instancja serwera obsługuje konto osobiste albo organizację, do której należy prywatna GitHub App. Od pierwszej wersji serwer przygotowuje [GitHub App Manifest](https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest) z adresem webhooka, uprawnieniami i zdarzeniami. Właściciel zatwierdza rejestrację na GitHubie, a następnie instaluje aplikację i wybiera repozytoria objęte automatycznym review.

Serwer wymienia tymczasowy kod rejestracji na dane aplikacji bezpośrednio z GitHubem. Dzięki temu właściciel nie musi ręcznie przenosić klucza prywatnego ani sekretu webhooka. Nadal odpowiada za publiczny adres HTTPS i kontroluje dostęp do repozytoriów. Każda instancja samodzielnie odbiera zdarzenia i publikuje komentarze w imieniu swojej aplikacji, bez centralnej usługi pośredniczącej.

Webhooki pozwalają reagować na nowe PR-y bez regularnego odpytywania wszystkich wybranych repozytoriów. [GitHub nie ponawia samoczynnie nieudanych dostaw](https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries). Odzyskanie pominiętego zdarzenia jest osobnym zagadnieniem od [wznowienia rozpoczętego review](0001-resumable-review.md).
