# Panel produktów i kart charakterystyki

Lokalna wersja aplikacji: Node.js, Express i MySQL 8.0+. Interfejs przygotowano na podstawie przekazanych przykładów; nie zawiera kodu ani logo chemIQ.

## Zakres wersji 0.1

- Konta i logowanie; sesje w MySQL, hasła haszowane scrypt.
- Role `admin` i `editor` mogą przeglądać oraz dodawać produkty i PDF; `viewer` może tylko przeglądać. Admin i editor mają obecnie takie same uprawnienia w interfejsie; konta tworzy się w terminalu.
- Wyszukiwanie po nazwie produktu i dostawcy; przy pustych filtrach brak wyników; limit 100 wyników.
- Dodawanie produktu, opisu, miejsc użycia oraz od 1 do 5 plików PDF po maksymalnie 10 MB każdy. Produkt jest zapisywany od razu, bez zatwierdzania.
- Historia ostatnich 200 dokumentów, otwieranie plików w nowej karcie po zalogowaniu; liczniki produktów i aktywnych użytkowników. Lista miejsc użycia ze zrzutu jest w tabeli `usage_places`.

Niezaimplementowane: edycja i usuwanie produktów, zarządzanie miejscami i kontami przez stronę, przypisywanie istniejącego produktu do oddzielnego zakładu, historia zmian, materiały oczekujące, zestawienia, dokumenty jako osobny moduł, wykresy i zagrożenia/SEVESO. System nie blokuje duplikatów produktów. Wszyscy użytkownicy widzą wszystkie produkty i dokumenty; nie ma izolacji według zakładu.

## Wymagania

Node.js 20 lub nowszy, npm oraz serwer MySQL 8.0 lub nowszy. Komputer uruchamiający Node.js musi mieć połączenie z MySQL. Konto MySQL musi mieć uprawnienia do bazy i tabel. Skrypt inicjalizacyjny próbuje utworzyć bazę, co wymaga uprawnienia `CREATE DATABASE`. Jeśli go nie ma, administrator powinien wcześniej utworzyć pustą bazę i nadać kontu uprawnienia do tworzenia i obsługi tabel.

## 1. Przygotowanie projektu

Rozpakuj projekt i otwórz terminal w jego głównym katalogu. Pobierz zależności poleceniem:

```bash
npm install
```

Polecenie tworzy `package-lock.json`; dodaj ten plik do repozytorium. W pakiecie go nie ma. Przy kolejnych instalacjach z lockfile można użyć `npm ci`. Przed wdrożeniem sprawdź ostrzeżenia o zależnościach za pomocą `npm audit`.

Skopiuj `.env.example` jako `.env` w tym samym katalogu. Linux/macOS:

```bash
cp .env.example .env
```

PowerShell:

```powershell
Copy-Item .env.example .env
```

W `.env` wpisz adres, port, nazwę użytkownika i hasło do MySQL oraz nazwę bazy. `DB_HOST=127.0.0.1` oznacza, że MySQL działa na tym samym komputerze; dla zdalnego serwera wpisz jego właściwy adres. `DB_NAME` może zawierać wyłącznie litery łacińskie, cyfry i podkreślenie. `HOST=127.0.0.1` ogranicza serwer aplikacji do bieżącego komputera.

Nie wysyłaj nikomu i nie umieszczaj w GitHubie pliku `.env` z danymi dostępowymi. `.gitignore` wyklucza `.env`, dokumenty z `storage/` oraz `node_modules`.

## 2. Utworzenie tabel i użytkownika

```bash
npm run db:setup
npm run user:create
```

Podczas tworzenia pierwszego konta wybierz rolę `admin`, podaj e-mail, nazwę oraz hasło mające co najmniej 12 znaków. Hasło wpisuje się bez wyświetlania w interaktywnym terminalu. Aby utworzyć kolejne konto, uruchom `npm run user:create` ponownie i wybierz rolę `editor` lub `viewer`. Nie przesyłaj haseł ani danych dostępu do bazy przez czat.

Skrypt `db:setup` tworzy brakujące tabele bez celowego usuwania danych i dodaje listę miejsc użycia z przykładu. Nie jest mechanizmem migracji istniejących tabel: przed zmianami schematu na działającej bazie wykonuj kopię i przygotuj migrację.

## 3. Uruchomienie

```bash
npm start
```

Otwórz `http://127.0.0.1:3000` i zaloguj się utworzonym kontem. Zatrzymaj aplikację, naciskając Ctrl+C w terminalu.

Pliki zapisywane są w katalogu `storage/` na komputerze uruchamiającym aplikację, poza katalogiem publicznym; MySQL przechowuje ich metadane i powiązania. Katalog musi być zapisywalny dla Node.js i nie może być udostępniany jako publiczny. Dokumenty wymagają zalogowania.

## 4. GitHub

1. Utwórz prywatne, puste repozytorium w GitHubie. Nie umieszczaj w nim `.env`, dokumentów ani produkcyjnej bazy.
2. W katalogu projektu wykonaj:

```bash
git init
git add .
git status
git commit -m "Pierwsza wersja panelu produktow"
```

3. Sprawdź przed commitem w `git status`, że nie dodajesz `.env` ani dokumentów z `storage/`. W GitHubie skopiuj adres swojego repozytorium i skorzystaj z instrukcji GitHuba dodania `origin` i pierwszego `push`.

Git przechowuje kod, nie zawartość bazy. Rób bezpieczne kopie **zarówno bazy MySQL, jak i katalogu `storage/`**. Rekordy w bazie nie zawierają treści PDF. Regularnie sprawdzaj możliwość odtworzenia kopii.

## Bezpieczeństwo i wdrożenie

To lokalny punkt startowy, nie gotowy system produkcyjny. Przed wystawieniem go innym użytkownikom wymagany jest przegląd bezpieczeństwa i dostosowanie wdrożenia, w szczególności HTTPS, `COOKIE_SECURE=true`, bezpieczna konfiguracja reverse proxy i obsługa adresu źródłowego, zarządzanie kontami i hasłami, kopie zapasowe oraz monitoring. Nie ustawiaj `HOST=0.0.0.0` w publicznej sieci bez tych zabezpieczeń. Limit prób logowania działa tylko w pamięci pojedynczego procesu i nie zastępuje zabezpieczeń produkcyjnych.

Aplikacja sprawdza rozszerzenie, rozmiar i nagłówek PDF, ale nie gwarantuje, że plik jest bezpieczny, poprawny merytorycznie, aktualny ani kompletny. Przed użyciem produkcyjnym wdroż analizę plików, kontrolę dostępu i politykę przechowywania. Nie traktuj aplikacji jako automatycznie zapewniającej zgodność z wymaganiami BHP lub SEVESO. Wyniki należy weryfikować z osobą odpowiedzialną.

## Rozwiązywanie problemów

- **Brak połączenia z MySQL:** sprawdź host, port, użytkownika, hasło, firewall i uprawnienia. Nie przesyłaj hasła w wiadomości z błędem.
- **Brak uprawnień do tworzenia bazy/tabel:** administrator powinien utworzyć bazę i przyznać uprawnienia do jej obsługi. Potem uruchom ponownie `npm run db:setup`.
- **Port 3000 zajęty:** zmień `PORT` w `.env` i uruchom aplikację ponownie.
- **Nie otwiera się PDF:** sprawdź, czy plik jest w `storage/`, czy jesteś zalogowany i czy przeglądarka pozwala otwierać PDF w nowej karcie.
