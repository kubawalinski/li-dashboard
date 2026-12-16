# Li Auto dashboard

Statyczny dashboard dla przeglądarki Li Auto, publikowany przez GitHub Pages pod adresem **https://li.walin.ski**. Nie wymaga instalowania zależności ani budowania projektu. Zachowaj plik `CNAME` przy publikacji.

## Funkcje

- Duży zegar 24-godzinny i polska data według czasu urządzenia.
- Krótka nazwa skrótu „Dashboard” i ikona panelu multimediów w formatach PNG, SVG oraz ICO, z manifestem i ikoną ekranu startowego.
- Oficjalne odtwarzacze playlist Spotify i YouTube; nie rozpoczynają odtwarzania automatycznie.
- Kilka zapisanych playlist osobno dla Spotify i YouTube, duże przyciski przełączania oraz dodawanie przez pełny link lub samo ID playlisty.
- Playlisty domyślne z publicznego pliku `default-playlists.js`, automatyczne nazwy, usuwanie jednej wybranej playlisty po potwierdzeniu i playlisty przykładowe.
- Biblioteki playlist, aktywny wybór i wygląd zapisane w `localStorage` danej przeglądarki; bez własnego backendu, kont dashboardu, tokenów i haseł.
- Formularz dodawania u góry ekranu, bez automatycznego otwierania klawiatury, oraz dołączona czcionka Noto Sans z polskimi znakami.
- Zatrzymanie przez wyładowanie odtwarzacza, ponowne wczytanie, automatyczny (wg wschodu i zachodu słońca) lub ręczny jasny / ciemny wygląd oraz pełny ekran, jeśli przeglądarka go obsługuje.
- Logo i nazwa Spotify / YouTube w nagłówku panelu otwierają pełny serwis w nowej karcie (`target="_blank"`, `rel="noopener"`). Dashboard pozostaje otwarty.

## Playlisty i ograniczenia

**Spotify:** użyj publicznej playlisty. W polu „Link lub ID playlisty” wpisz samo 22-znakowe ID z części adresu po `/playlist/` albo pełny link `https://open.spotify.com/playlist/ID`. Zachowaj wielkość liter. Obsługiwane są też linki z parametrami udostępniania, lokalizacją `/intl-pl/`, `/embed/playlist/` i URI `spotify:playlist:ID`. Krótkie linki przekierowujące, np. `spotify.link`, trzeba najpierw otworzyć i odczytać docelowy adres lub ID playlisty.

**YouTube:** użyj publicznej lub niepublicznej playlisty dostępnej przez link. Wpisz samo ID z części adresu po `list=` albo pełny link `https://www.youtube.com/playlist?list=ID`, zachowując wielkość liter. Obsługiwane są też linki filmów zawierające `list=ID`, linki `youtu.be` z playlistą i YouTube Music. Link do samego filmu nie jest playlistą. Prywatne playlisty, listy „Do obejrzenia”, „Polubione” i automatyczne miksy `RD…` nie są obsługiwane. Niektóre filmy mają blokadę osadzania, ograniczenia wieku lub dostępności.

Każda dodana playlista pojawia się jako przycisk nad odtwarzaczem swojego serwisu. Kliknięcie przycisku zmienia aktywną playlistę i zapamiętuje wybór. Dodanie już zapisanej playlisty wybiera ją, zamiast tworzyć duplikat. „Usuń wybraną playlistę” otwiera potwierdzenie i usuwa tylko tę pozycję z lokalnej biblioteki; nie zmienia playlisty w Spotify ani YouTube. Po usunięciu aktywnej pozycji wybierana jest sąsiednia, a po usunięciu ostatniej wraca pusty panel.

Osadzone odtwarzacze nie są pełnymi aplikacjami. Do logowania, wyszukiwania i biblioteki służą klikalne nagłówki Spotify / YouTube. Zalogowanie w pełnym serwisie nie gwarantuje zalogowania w iframe; wpływają na to pliki cookie i ograniczenia przeglądarki. Pełne odtwarzanie Spotify zależy od konta, DRM i wsparcia przeglądarki — możliwe są tylko krótkie fragmenty. Wymagany test w samochodzie.

Nazwy aktywnych playlist pobierane są z oficjalnych endpointów oEmbed Spotify i YouTube bez kluczy API i bez danych logowania. Nazwa jest zapisywana przy danej pozycji jako zwykły tekst i aktualizowana przy otwarciu dashboardu oraz zmianie playlisty. Po 8 sekundach lub błędzie pozostaje zapisany tytuł albo neutralny podpis „Playlista Spotify” / „Playlista YouTube”; przyciski pozycji bez tytułu otrzymują dodatkowo numer. Linki do filmów z `list=…` są najpierw zamieniane na adres playlisty, aby nie pobrać tytułu pojedynczego filmu. Spóźnione odpowiedzi poprzedniej playlisty są ignorowane.

Wybrana playlista, w tym domyślna przy pierwszym uruchomieniu, wczytuje iframe swojego serwisu bez automatycznego rozpoczynania odtwarzania. Pusty panel nie wczytuje iframe. Ostatni aktywny wybór wraca przy kolejnym otwarciu dashboardu. Wszystkie osoby używające tej samej przeglądarki widzą te same playlisty. Zatrzymanie nie usuwa zapisanego wyboru; wznowienie wczytuje odtwarzacz od nowa.

## Playlisty domyślne i zapis lokalny

Plik `default-playlists.js` zawiera osobne tablice `spotify` i `youtube` z rekordami `{ url, title }`. Uzupełnij je docelowymi linkami playlist oraz nazwami startowymi, a następnie opublikuj razem ze stroną. Katalog jest częścią publicznego kodu dashboardu: każdy może odczytać zawarte w nim linki, także do niepublicznych playlist YouTube dostępnych przez link. Playlisty dodane później w samochodzie są zapisywane tylko w jego przeglądarce; nie trafiają do repozytorium i nie synchronizują się z telefonem.

Dashboard zachowuje dotychczasowy klucz `localStorage` **`li-dashboard:v1`**. Dla każdego serwisu przechowuje teraz tablicę `playlists` z rekordami `{ url, title }` oraz `activeUrl`. Przy pierwszym uruchomieniu tworzy biblioteki z katalogu domyślnego. Dawny zapis jednej playlisty jest automatycznie migrowany: dotychczasowa pozycja i aktywny wybór pozostają, a poprawne domyślne pozycje są dodawane bez duplikatów.

Utworzona biblioteka nie jest ponownie uzupełniana z katalogu przy odświeżeniu. Dotyczy to również celowo pustej biblioteki, dzięki czemu usunięte playlisty domyślne nie wracają. Późniejsza edycja katalogu nie zastępuje istniejącej biblioteki użytkownika. Jeśli zapis lokalny jest niedostępny, strona sygnalizuje to komunikatem, a dodane playlisty działają tylko do przeładowania.

## Skrót na ekranie startowym Li Auto

Tytuł strony, `application-name`, `apple-mobile-web-app-title` oraz manifestowe `name` i `short_name` mają nazwę **Dashboard** (9 znaków), aby etykieta skrótu była krótka. Strona deklaruje PNG 192/512, osobną ikonę maskable 512, ikonę touch 180, SVG oraz klasyczny wielorozmiarowy ICO 16/32/48. Manifest zachowuje uruchamianie w przeglądarce (`display: browser`).

Już dodany skrót może zachować dawną ikonę i nazwę w pamięci launchera. Po wdrożeniu odśwież stronę i dodaj skrót ponownie w samochodzie. Nie trzeba usuwać danych przeglądarki ani zapisanych playlist. Obsługa aktualizacji istniejącego skrótu zależy od Li Auto.

Źródłem wektorowym jest `favicon.svg`; statyczne PNG i ICO można odtworzyć na Windows poleceniem `pwsh -File scripts/generate-icons.ps1` (System.Drawing, bez zewnętrznych zależności).

## Rozmiar interfejsu w samochodzie

W nagłówku wybierz **Rozmiar → Auto** lub ręczne powiększenie 100–250%. Auto powiększa cały dashboard na ekranach szerszych niż 1440 pikseli CSS (np. 200% przy szerokości 2880), łącznie z kontrolkami osadzonych odtwarzaczy. Ręczny wybór jest zapamiętany w tej przeglądarce i pozostaje taki sam przy wejściu lub wyjściu z pełnego ekranu. Zmiana rozmiaru nie przeładowuje odtwarzaczy.

Układ dobiera kolumny według szerokości dostępnej po powiększeniu, a wysokość formularza według dostępnej wysokości. Na małym ekranie opcje, które zostawiłyby mniej niż 360 px szerokości, są wyłączone; zapisany zbyt duży rozmiar tymczasowo przechodzi na Auto. W przeglądarce bez CSS `zoom` pozostaje rozmiar 100%. Powiększona strona zachowuje przewijanie.

Formularz dodawania znajduje się przy górnej krawędzi, z polem i przyciskiem „Dodaj” wysoko w oknie. Po otwarciu fokus otrzymuje dialog, nie pole tekstowe, więc pływająca klawiatura samochodu otwiera się dopiero po dotknięciu pola. Jej położeniem steruje system samochodu.

Czcionka Noto Sans jest dostarczana lokalnie z pliku `fonts/noto-sans-latin-variable.woff2`, z pełnym polskim alfabetem i zakresem grubości 100–900. Nie wymaga CDN ani zainstalowanej w samochodzie czcionki z polskimi znakami. Przy publikacji zachowaj katalog `fonts`, w tym licencję `OFL.txt`; pochodzenie fontu opisuje `fonts/README.md`.

## Automatyczny wygląd (wschód i zachód słońca)

Przy pierwszym uruchomieniu (gdy w `localStorage` nie zapisano jeszcze współrzędnych) dashboard wyświetla okno konfiguracji lokalizacji. Współrzędne nie są zapisane w repozytorium — każdy użytkownik wpisuje własne (np. `52.2297, 21.0122` z Map Google) lub pobiera je z przeglądarki przyciskiem „Pobierz z urządzenia”. Zapis trafia wyłącznie do `localStorage` danej przeglądarki.

- **Harmonogram:** przejście na tryb **jasny 15 minut po wschodzie słońca** i na **ciemny 15 minut przed zachodem** (algorytm astronomiczny NOAA w czasie UTC — działa w pełni offline i jest odporny na zmianę czasu letniego/zimowego).
- **Jeden przycisk w nagłówku:** po ustawieniu lokalizacji przycisk przełącza tryby `Auto` → przeciwny wygląd ręczny → drugi wygląd ręczny → `Auto`, bez przeładowywania odtwarzaczy Spotify i YouTube.
- **Zmiana lub usunięcie lokalizacji:** w stopce strony znajduje się przycisk pozwalający w dowolnym momencie zmienić lub usunąć zapisane współrzędne (albo wrócić do ich konfiguracji po wcześniejszym pominięciu).

## Sprawdzenie lokalne

Można użyć dowolnego serwera statycznego. Otwieraj przez HTTP(S), nie `file://`: YouTube wymaga nagłówka Referer. Strona i iframe'y używają `strict-origin-when-cross-origin`.

```sh
node --check app.js
node --check playlist-links.js
node --check playlist-library.js
node --check default-playlists.js
node --check display-scale.js
node --check solar-theme.js
node --test tests/*.test.cjs
```

Testy obejmują parsery linków i samych ID, bibliotekę playlist (migrację, domyślne pozycje, duplikaty, wybór i usuwanie) oraz obliczenia skali interfejsu. Przed publikacją sprawdź również w przeglądarce: katalog startowy, zachowanie starego zapisu, dodanie kilku playlist dla każdego serwisu, przełączanie i zachowanie wyboru po odświeżeniu, błędny link lub ID, potwierdzenie usunięcia jednej pozycji i trwałe opróżnienie biblioteki. Sprawdź oba przykłady, zatrzymanie/wznowienie, tryby wyglądu, szerokości i powiększenia ekranu oraz formularz i polskie znaki w samochodzie.

## Dokumentacja usług

- [Spotify Embeds](https://developer.spotify.com/documentation/embeds/tutorials/creating-an-embed)
- [Spotify — rozwiązywanie problemów](https://developer.spotify.com/documentation/embeds/tutorials/troubleshooting)
- [Spotify — prywatność playlist](https://support.spotify.com/us/article/playlist-privacy-and-access/)
- [YouTube — osadzanie filmów i playlist](https://support.google.com/youtube/answer/171780?hl=en)
- [YouTube — prywatność playlist](https://support.google.com/youtube/answer/3127309?hl=en)
