"""Prototyp dopasowywania ofert przez wektory (numpy, w pamięci).

Każda oferta ma DWA wektory:
  need - czego szuka,
  give - co daje (oferta + wbudowane umiejętności autora).
Dopasowanie A<->B = średnia z cos(A.need, B.give) i cos(B.need, A.give).
Promocja mnoży wynik końcowy, nie wektor.

Kategorie (osoba sama przypisuje je pozycjom): spoleczna, przedmioty, uslugi.
Opcjonalny filtr (domyślnie WYŁĄCZONY) odrzuca oferty, których autor chce w zamian
wyłącznie rzeczy z kategorii, których szukający nie może dać.

Embedder: sentence-transformers (multilingual-e5-small), a gdy go brak
albo nie ma internetu - zapasowy, offline'owy (hashowane n-gramy znaków).
"""
import json
import math
import zlib
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np


# ---------- embedder ----------
class HashEmbedder:
    """Zapasowy: n-gramy znaków 3-5 zahaszowane do 512 wymiarów.
    Działa offline i znosi polską fleksję, ale jest tylko leksykalny."""
    dim = 512

    def encode(self, texts):
        out = np.zeros((len(texts), self.dim))
        for i, t in enumerate(texts):
            t = f" {t.lower()} "
            for n in (3, 4, 5):
                for j in range(len(t) - n + 1):
                    out[i, zlib.crc32(t[j:j + n].encode()) % self.dim] += 1
        return _norm(out)


class STEmbedder:
    def __init__(self, name="intfloat/multilingual-e5-small"):
        from sentence_transformers import SentenceTransformer
        self.m = SentenceTransformer(name)

    def encode(self, texts):
        # e5 wymaga prefiksu; używamy "query: " po obu stronach
        return _norm(self.m.encode([f"query: {t}" for t in texts]))


def _norm(x):
    n = np.linalg.norm(x, axis=1, keepdims=True)
    return x / np.where(n == 0, 1, n)


def get_embedder():
    try:
        e = STEmbedder()
        print("[embedder] sentence-transformers")
        return e
    except Exception as ex:
        print(f"[embedder] zapasowy HashEmbedder ({type(ex).__name__})")
        return HashEmbedder()


# ---------- oferty -> teksty ----------
def _items(lst):
    return ", ".join(x["rzecz"] if "rzecz" in x else x["nazwa"] for x in lst)


def teksty(o):
    """Zwraca (need_text, give_text) niezależnie od typu ogłoszenia."""
    skills = ", ".join(o["autor"].get("wbudowane_umiejetnosci", []))
    glowny = f'{o["tytul"]}. {o.get("opis", "")}'
    if o["typ"] == "potrzebuję":
        need = glowny
        give = f'{_items(o.get("oferuje_w_zamian", []))}. Umiejętności: {skills}'
    else:
        give = f'{glowny} {_items(o.get("produkty", []))} {_items(o.get("oferuje_w_zamian", []))}. Umiejętności: {skills}'
        need = _items(o.get("szuka", [])) or "cokolwiek"
    return need, give


# ---------- kategorie ----------
KATEGORIE = {"spoleczna", "przedmioty", "uslugi"}


def wymagane_kategorie(o):
    """Kategorie tego, czego oferta chce OD PARTNERA (pozycje bez 'kat' są pomijane)."""
    if o["typ"] == "potrzebuję":
        k = o.get("kat_glowna")
        return {k} if k else set()
    return {x["kat"] for x in o.get("szuka", []) if "kat" in x}


def spelnialne(o, zakazane):
    """True, gdy partner z zakazanymi kategoriami może spełnić choć jedną
    wymaganą przez ofertę pozycję (albo oferta nic konkretnego nie wymaga)."""
    wym = wymagane_kategorie(o)
    return not wym or bool(wym - set(zakazane))


# ---------- lokalizacja ----------
# Przybliżone współrzędne (lat, lon). W aplikacji: geokodowanie albo słownik miast.
MIASTA = {
    "Gliwice": (50.2945, 18.6714), "Zabrze": (50.3249, 18.7857),
    "Pyskowice": (50.3978, 18.6256), "Katowice": (50.2649, 19.0238),
    "Bytom": (50.3484, 18.9157), "Rybnik": (50.0971, 18.5463),
}
TRYBY = {"stacjonarnie": {"in"}, "online": {"remote"}, "obojetnie": {"in", "remote"}}


def km(a, b):
    """Odległość w linii prostej (haversine)."""
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def _lok(o):
    return o.get("lokalizacja") or {}


def czynnik_lokalizacji(a, b, max_km=None):
    """(czynnik 0.7-1.0, km) albo None, gdy spotkanie jest niemożliwe.
    Brak pola 'lokalizacja' = nie dotyczy (tryb 'obojetnie', bez promienia).
    Online po obu stronach (lub 'obojetnie') = odległość nie gra roli."""
    ta = TRYBY[_lok(a).get("tryb", "obojetnie")]
    tb = TRYBY[_lok(b).get("tryb", "obojetnie")]
    wspolne = ta & tb
    if not wspolne:
        return None                       # np. tylko online vs tylko stacjonarnie
    if "remote" in wspolne:
        return 1.0, None
    pa = MIASTA.get(_lok(a).get("miasto") or a["autor"].get("miasto"))
    pb = MIASTA.get(_lok(b).get("miasto") or b["autor"].get("miasto"))
    if not pa or not pb:
        return 1.0, None                  # nieznane miasto: nie karzemy
    d = km(pa, pb)
    limit = max_km if max_km is not None else min(
        _lok(a).get("promien_km", 10), _lok(b).get("promien_km", 10))
    if d > limit:
        return None
    return 1 - 0.3 * d / max(limit, 1), d


# ---------- czas ----------
DNI = {"pn": 0, "wt": 1, "sr": 2, "cz": 3, "pt": 4, "sb": 5, "nd": 6}


def _okno(o):
    """Konkretny termin (od, do) albo None. Data bez godziny = cały dzień."""
    c = o["czas"]
    if c.get("tryb") != "konkretny":
        return None
    od, do = datetime.fromisoformat(c["od"]), datetime.fromisoformat(c["do"])
    if len(c["do"]) == 10:
        do += timedelta(days=1)
    return od, do


def _min(hhmm):
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def _wzorzec(o):
    """Tygodniowy wzorzec (zbiór dni, (od_min, do_min)) z terminu albo preferowanego_czasu."""
    w = _okno(o)
    if w:
        od, do = w
        n = min((do.date() - od.date()).days + 1, 7)
        dni = {(od + timedelta(days=i)).weekday() for i in range(n)}
        godz = (od.hour * 60 + od.minute, do.hour * 60 + do.minute) if od.date() == do.date() else (0, 1440)
        return dni, godz
    p = o.get("preferowany_czas")
    if not p:
        return None
    dni = {DNI[x] if isinstance(x, str) else x for x in p.get("dni", range(7))}
    return dni, (_min(p.get("od", "00:00")), _min(p.get("do", "24:00")) if p.get("do") != "24:00" else 1440)


def zgodnosc_czasu(a, b):
    """0..1 albo None, gdy któraś strona nie podaje czasu (nie dotyczy)."""
    wa, wb = _okno(a), _okno(b)
    if wa and wb:                         # dwa konkretne terminy: faktyczna część wspólna
        wspolne = (min(wa[1], wb[1]) - max(wa[0], wb[0])).total_seconds()
        krotszy = min((wa[1] - wa[0]).total_seconds(), (wb[1] - wb[0]).total_seconds())
        return max(0.0, wspolne) / krotszy if krotszy > 0 else 0.0
    pa, pb = _wzorzec(a), _wzorzec(b)
    if not pa or not pb:
        return None
    dni = len(pa[0] & pb[0]) / min(len(pa[0]), len(pb[0]))
    dlug = min(pa[1][1] - pa[1][0], pb[1][1] - pb[1][0])
    godz = max(0, min(pa[1][1], pb[1][1]) - max(pa[1][0], pb[1][0])) / dlug if dlug > 0 else 0
    return dni * godz


# ---------- "baza" ----------
class Baza:
    def __init__(self, oferty, emb):
        self.oferty = [o for o in oferty if o.get("status", "aktywne") == "aktywne"]
        self.idx = {o["id"]: i for i, o in enumerate(self.oferty)}
        pary = [teksty(o) for o in self.oferty]
        self.need = emb.encode([p[0] for p in pary])
        self.give = emb.encode([p[1] for p in pary])

    def dopasuj(self, id_oferty, k=3, miasto=None,
                wyklucz_kategorie=None, ograniczenia_partnera=False,
                uwzglednij_lokalizacje=True, max_km=None,
                uwzglednij_czas=True, czas_twardy=False):
        """wyklucz_kategorie: kategorie, których szukający NIE może dać w zamian
        (domyślnie None = filtr wyłączony). Odpadają oferty, które chcą w zamian
        tylko takich rzeczy.
        ograniczenia_partnera: gdy True, respektuje też pole 'nie_moge_dac'
        drugiej oferty (czy moja oferta da się przyjąć na jej warunkach).
        uwzglednij_lokalizacje: odrzuca oferty, z którymi nie da się spotkać
        (poza promieniem, albo tylko online vs tylko stacjonarnie) i lekko obniża
        wynik z odległością; max_km nadpisuje promienie z ofert.
        uwzglednij_czas: mnoży wynik przez 0.7-1.0 zależnie od zgodności terminów
        (oferty bez czasu są neutralne); czas_twardy=True odrzuca zgodność 0."""
        zakazane = set(wyklucz_kategorie or ())
        if not zakazane <= KATEGORIE:
            raise ValueError(f"Nieznane kategorie: {zakazane - KATEGORIE}")
        i = self.idx[id_oferty]
        # moje potrzeby vs ich dawanie, ich potrzeby vs moje dawanie
        ja_biore = self.need[i] @ self.give.T
        oni_biora = self.give[i] @ self.need.T
        sim = (ja_biore + oni_biora) / 2
        wyniki = []
        for j, o in enumerate(self.oferty):
            if j == i:
                continue
            if miasto and o["autor"]["miasto"] != miasto:
                continue
            if zakazane and not spelnialne(o, zakazane):
                continue
            if ograniczenia_partnera and not spelnialne(
                    self.oferty[i], o.get("nie_moge_dac", [])):
                continue
            czyn_lok, dyst = 1.0, None
            if uwzglednij_lokalizacje:
                lok = czynnik_lokalizacji(self.oferty[i], o, max_km)
                if lok is None:
                    continue
                czyn_lok, dyst = lok
            czyn_czas = 1.0
            if uwzglednij_czas:
                z = zgodnosc_czasu(self.oferty[i], o)
                if z is not None:
                    if czas_twardy and z == 0:
                        continue
                    czyn_czas = 0.7 + 0.3 * z
            promo = o.get("promocja", {})
            mnoz = promo.get("mnoznik_wartosci", 1.0) if promo.get("aktywna") else 1.0
            wyniki.append({
                "id": o["id"], "tytul": o["tytul"],
                "podobienstwo": float(sim[j]),
                "ja_dostaje": float(ja_biore[j]),
                "on_dostaje": float(oni_biora[j]),
                "wynik": float(sim[j]) * mnoz * czyn_lok * czyn_czas,
                "km": dyst, "czynnik_lok": czyn_lok, "czynnik_czas": czyn_czas,
                "promocja": mnoz,
            })
        return sorted(wyniki, key=lambda r: -r["wynik"])[:k]


def _pokaz(baza, id_oferty, **kw):
    for r in baza.dopasuj(id_oferty, **kw):
        km_txt = f'{r["km"]:.0f} km' if r["km"] is not None else "online/brak"
        print(f'   {r["wynik"]:.3f} [{km_txt}, lok x{r["czynnik_lok"]:.2f}, '
              f'czas x{r["czynnik_czas"]:.2f}] {r["id"]} {r["tytul"]}')


if __name__ == "__main__":
    dane = json.loads(Path("offers.json").read_text(encoding="utf-8"))["zgloszenia"]
    baza = Baza(dane, get_embedder())
    for o in baza.oferty:
        print(f'\n[{o["id"]}] {o["tytul"]}')
        _pokaz(baza, o["id"], k=4)

    print("\n=== ogl_001, max 5 km ===")
    _pokaz(baza, "ogl_001", k=4, max_km=5)
    print("\n=== ogl_001, bez lokalizacji i czasu ===")
    _pokaz(baza, "ogl_001", k=4, uwzglednij_lokalizacje=False, uwzglednij_czas=False)
    print("\n=== ogl_001, bez możliwości dania usług ===")
    _pokaz(baza, "ogl_001", wyklucz_kategorie={"uslugi"})
    print("\n=== ogl_001, czas twardy ===")
    _pokaz(baza, "ogl_001", k=4, czas_twardy=True)