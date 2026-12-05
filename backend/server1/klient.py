"""Klient API: dodawanie ofert i wyszukiwanie dopasowań.

Wymaga działającego serwera:  uvicorn serwer:app --reload
Zależność:  pip install requests
"""
import json

import requests

ADRES = "http://localhost:8000"


def dodaj_oferte(oferta, adres=ADRES):
    """Zapisuje jedną ofertę (dict) albo listę ofert. Istniejące `id` są nadpisywane.

    Przyjmuje też całą zawartość offers.json ({"zgloszenia": [...]}).
    Zwraca odpowiedź serwera, np. {"zapisano": 1, "id": ["ogl_008"]}.
    """
    if isinstance(oferta, dict) and "zgloszenia" in oferta:
        paczka = oferta
    else:
        lista = oferta if isinstance(oferta, list) else [oferta]
        paczka = {"zgloszenia": lista}

    r = requests.post(f"{adres}/oferty", json=paczka, timeout=60)
    if not r.ok:
        raise RuntimeError(f"Błąd {r.status_code}: {r.text}")
    return r.json()


def znajdz_dopasowania(id_oferty, k=3, adres=ADRES, **opcje):
    """Zwraca k najbliższych ofert dla zapisanej oferty `id_oferty`.

    Opcje (wszystkie domyślnie wyłączone) przekazujesz jako argumenty nazwane:
      wyklucz_kategorie=["uslugi"]      kategorie, których nie mogę dać w zamian
      ograniczenia_partnera=True        respektuj 'nie_moge_dac' drugiej strony
      uwzglednij_lokalizacje=True       odrzuć za dalekie, obniżaj z odległością
      max_km=15                         własny promień (włącza lokalizację)
      uwzglednij_czas=True              uwzględnij zgodność terminów
      czas_twardy=True                  odrzuć oferty bez zgodności terminów
      uwzglednij_promocje=True          uwzględnij mnożnik promocji

    Zwraca listę słowników (klucze: id, tytul, wynik, podobienstwo, km, oferta...).
    """
    params = {"k": k}
    for nazwa, wartosc in opcje.items():
        if wartosc is None:
            continue
        # requests zamieniłby True na "True"; serwer woli "true"
        params[nazwa] = str(wartosc).lower() if isinstance(wartosc, bool) else wartosc

    r = requests.get(f"{adres}/oferty/{id_oferty}/dopasowania", params=params, timeout=60)
    if r.status_code == 404:
        raise LookupError(f"Nie ma oferty {id_oferty}. Najpierw ją dodaj.")
    if not r.ok:
        raise RuntimeError(f"Błąd {r.status_code}: {r.text}")
    return r.json()


if __name__ == "__main__":
    # 1) dodaj ofertę
    nowa = {
        "id": "ogl_008",
        "typ": "potrzebuję",
        "tytul": "Pomoc z instalacją routera",
        "opis": "Nie mogę skonfigurować sieci w nowym mieszkaniu.",
        "autor": {"id": "usr_108", "imie": "Adam", "miasto": "Gliwice",
                  "wbudowane_umiejetnosci": ["gotowanie"]},
        "oferuje_w_zamian": [{"rzecz": "obiad", "ilosc": "2 porcje", "kat": "przedmioty"}],
        "czas": {"tryb": "elastyczny"},
        "lokalizacja": {"tryb": "stacjonarnie", "miasto": "Gliwice", "promien_km": 10},
        "kat_glowna": "uslugi",
        "nie_moge_dac": ["uslugi"],
    }
    print(dodaj_oferte(nowa))

    # (opcjonalnie) wgraj wszystkie oferty z pliku
    # with open("offers.json", encoding="utf-8") as f:
    #     print(dodaj_oferte(json.load(f)))

    # 2) znajdź dopasowania
    for w in znajdz_dopasowania("ogl_008", k=5, wyklucz_kategorie=["uslugi"], max_km=15):
        print(f'{w["wynik"]:.3f}  {w["id"]}  {w["tytul"]}')