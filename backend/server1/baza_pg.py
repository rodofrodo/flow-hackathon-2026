"""Warstwa PostgreSQL (pgvector). Jedna oferta = jeden rekord w tabeli `oferty`.

Wektory `need` i `give` oraz pola do filtrów (kategorie, lokalizacja, promocja)
są osobnymi kolumnami, a pełna oferta leży w `dane` (jsonb).
Podobieństwo, filtry kategorii/lokalizacji/promocji liczy SQL;
zgodność czasu liczy Python na kandydatach (patrz `szukaj`).
"""
import os

import psycopg
from pgvector.psycopg import register_vector
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from prototyp import MIASTA, zgodnosc_czasu

DSN = os.environ.get("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/wymiana")

SCHEMA = """
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS oferty (
    id                text PRIMARY KEY,
    typ               text NOT NULL,                 -- 'potrzebuję' | 'oferuję'
    tytul             text NOT NULL,
    status            text NOT NULL DEFAULT 'aktywne',
    kategoria         text,
    kat_glowna        text,                          -- spoleczna | przedmioty | uslugi
    wymagane_kat      text[] NOT NULL DEFAULT '{{}}',  -- czego oferta chce od partnera
    nie_moge_dac      text[] NOT NULL DEFAULT '{{}}',  -- czego autor nie może dać w zamian
    wartosc_punktowa  int,
    promocja_aktywna  boolean NOT NULL DEFAULT false,
    promocja_mnoznik  real NOT NULL DEFAULT 1,
    lok_tryb          text NOT NULL DEFAULT 'obojetnie',  -- stacjonarnie | online | obojetnie
    miasto            text,
    lat               double precision,
    lon               double precision,
    promien_km        real NOT NULL DEFAULT 10,
    need              vector({dim}) NOT NULL,        -- czego szuka
    give              vector({dim}) NOT NULL,        -- co daje (+ umiejętności autora)
    dane              jsonb NOT NULL,                -- cała oferta
    zmieniono         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS oferty_status_idx ON oferty (status);

CREATE OR REPLACE FUNCTION km_miedzy(lat1 float8, lon1 float8, lat2 float8, lon2 float8)
RETURNS float8 LANGUAGE sql IMMUTABLE AS $$
    SELECT 6371 * 2 * asin(LEAST(1, sqrt(
        power(sin(radians(lat2 - lat1) / 2), 2) +
        cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2))))
$$;
"""

SQL_UPSERT = """
INSERT INTO oferty (id, typ, tytul, status, kategoria, kat_glowna, wymagane_kat, nie_moge_dac,
                    wartosc_punktowa, promocja_aktywna, promocja_mnoznik,
                    lok_tryb, miasto, lat, lon, promien_km, need, give, dane, zmieniono)
VALUES (%(id)s, %(typ)s, %(tytul)s, %(status)s, %(kategoria)s, %(kat_glowna)s, %(wymagane_kat)s,
        %(nie_moge_dac)s, %(wartosc_punktowa)s, %(promocja_aktywna)s, %(promocja_mnoznik)s,
        %(lok_tryb)s, %(miasto)s, %(lat)s, %(lon)s, %(promien_km)s, %(need)s, %(give)s, %(dane)s, now())
ON CONFLICT (id) DO UPDATE SET
    typ = EXCLUDED.typ, tytul = EXCLUDED.tytul, status = EXCLUDED.status,
    kategoria = EXCLUDED.kategoria, kat_glowna = EXCLUDED.kat_glowna,
    wymagane_kat = EXCLUDED.wymagane_kat, nie_moge_dac = EXCLUDED.nie_moge_dac,
    wartosc_punktowa = EXCLUDED.wartosc_punktowa,
    promocja_aktywna = EXCLUDED.promocja_aktywna, promocja_mnoznik = EXCLUDED.promocja_mnoznik,
    lok_tryb = EXCLUDED.lok_tryb, miasto = EXCLUDED.miasto, lat = EXCLUDED.lat, lon = EXCLUDED.lon,
    promien_km = EXCLUDED.promien_km, need = EXCLUDED.need, give = EXCLUDED.give,
    dane = EXCLUDED.dane, zmieniono = now()
"""

# Zapytanie o najbliższe oferty dla oferty q.
# Wektory są jednostkowe, więc 1 - (a <=> b) to podobieństwo kosinusowe.
# Podobieństwo obustronne: moje potrzeby vs ich dawanie i ich potrzeby vs moje dawanie.
# Każda opcja (kategorie, partner, lokalizacja, promocja) jest wyłączona, dopóki
# nie przekażesz jej parametru - bez opcji zostaje samo podobieństwo + status 'aktywne'.
SQL_SZUKAJ = """
WITH q AS (SELECT * FROM oferty WHERE id = %(id)s)
SELECT * FROM (
    SELECT
        c.id,
        c.dane,
        q.dane AS q_dane,
        (1 - (q.need <=> c.give))                                   AS ja_dostaje,
        (1 - (q.give <=> c.need))                                   AS on_dostaje,
        ((1 - (q.need <=> c.give)) + (1 - (q.give <=> c.need))) / 2 AS podobienstwo,
        CASE WHEN %(promocje)s AND c.promocja_aktywna THEN c.promocja_mnoznik ELSE 1 END
                                                                    AS czynnik_promocji,
        CASE WHEN %(lok)s AND NOT l.zdalnie AND l.dystans IS NOT NULL
             THEN 1 - 0.3 * l.dystans / GREATEST(l.limit_km, 1) ELSE 1 END
                                                                    AS czynnik_lok,
        CASE WHEN %(lok)s AND NOT l.zdalnie THEN l.dystans END      AS km
    FROM q
    JOIN oferty c ON c.id <> q.id AND c.status = 'aktywne'
    CROSS JOIN LATERAL (
        SELECT
            (q.lok_tryb IN ('online', 'obojetnie') AND c.lok_tryb IN ('online', 'obojetnie')) AS zdalnie,
            (q.lok_tryb IN ('stacjonarnie', 'obojetnie') AND c.lok_tryb IN ('stacjonarnie', 'obojetnie')) AS na_miejscu,
            km_miedzy(q.lat, q.lon, c.lat, c.lon) AS dystans,
            COALESCE(%(max_km)s::float8, LEAST(q.promien_km, c.promien_km)) AS limit_km
    ) l
    WHERE
        -- kategorie: odpada oferta, która chce w zamian TYLKO zakazanych kategorii
        (cardinality(%(zakazane)s::text[]) = 0
         OR cardinality(c.wymagane_kat) = 0
         OR NOT (c.wymagane_kat <@ %(zakazane)s::text[]))
        -- ograniczenia partnera: czego chcę ja vs czego on nie może dać
        AND (NOT %(partner)s
         OR cardinality(q.wymagane_kat) = 0
         OR NOT (q.wymagane_kat <@ c.nie_moge_dac))
        -- lokalizacja: da się spotkać zdalnie albo mieści się w promieniu
        AND (NOT %(lok)s
         OR l.zdalnie
         OR (l.na_miejscu AND (l.dystans IS NULL OR l.dystans <= l.limit_km)))
) t
ORDER BY podobienstwo * czynnik_promocji * czynnik_lok DESC
LIMIT %(limit)s
"""


def polacz():
    conn = psycopg.connect(DSN)
    register_vector(conn)
    return conn


def inicjuj(dim):
    """Tworzy rozszerzenie, tabelę i funkcję. Wymiar wektora jest stały dla tabeli
    (384 dla multilingual-e5-small, 512 dla zapasowego HashEmbedder)."""
    with psycopg.connect(DSN, autocommit=True) as conn:
        conn.execute(SCHEMA.format(dim=dim))


def zapisz(conn, oferty, need, give):
    """Upsert: lista ofert (dict) + macierze wektorów need/give (po jednym wierszu na ofertę)."""
    from prototyp import wymagane_kategorie
    with conn.cursor() as cur:
        for o, n, g in zip(oferty, need, give):
            lok = o.get("lokalizacja") or {}
            miasto = lok.get("miasto") or o["autor"].get("miasto")
            lat, lon = MIASTA.get(miasto, (None, None))
            promo = o.get("promocja") or {}
            cur.execute(SQL_UPSERT, {
                "id": o["id"], "typ": o["typ"], "tytul": o["tytul"],
                "status": o.get("status", "aktywne"),
                "kategoria": o.get("kategoria"), "kat_glowna": o.get("kat_glowna"),
                "wymagane_kat": sorted(wymagane_kategorie(o)),
                "nie_moge_dac": o.get("nie_moge_dac", []),
                "wartosc_punktowa": o.get("wartosc_punktowa"),
                "promocja_aktywna": bool(promo.get("aktywna")),
                "promocja_mnoznik": promo.get("mnoznik_wartosci", 1.0) if promo.get("aktywna") else 1.0,
                "lok_tryb": lok.get("tryb", "obojetnie"), "miasto": miasto,
                "lat": lat, "lon": lon, "promien_km": lok.get("promien_km", 10),
                "need": n.astype("float32"), "give": g.astype("float32"),
                "dane": Jsonb(o),
            })
    conn.commit()


def istnieje(conn, id_oferty):
    return conn.execute("SELECT 1 FROM oferty WHERE id = %s", (id_oferty,)).fetchone() is not None


def szukaj(conn, id_oferty, k=3, wyklucz_kategorie=None, ograniczenia_partnera=False,
           uwzglednij_lokalizacje=False, max_km=None, uwzglednij_czas=False,
           czas_twardy=False, uwzglednij_promocje=False):
    """k najbliższych ofert. Wszystkie opcje domyślnie wyłączone.

    Czas liczy Python (wzorce tygodniowe są kłopotliwe w SQL), więc przy
    uwzglednij_czas pobieramy nadmiarowo max(5k, 50) kandydatów z SQL,
    mnożymy wynik przez czynnik czasu i dopiero wtedy tniemy do k.
    Kandydaci spoza tej puli nie zostaną już uratowani przez dobry czas.
    """
    limit = max(k * 5, 50) if uwzglednij_czas else k
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(SQL_SZUKAJ, {
            "id": id_oferty, "limit": limit,
            "zakazane": list(wyklucz_kategorie or []),
            "partner": ograniczenia_partnera,
            "lok": uwzglednij_lokalizacje, "max_km": max_km,
            "promocje": uwzglednij_promocje,
        })
        wiersze = cur.fetchall()

    wyniki = []
    for r in wiersze:
        czynnik_czas = 1.0
        if uwzglednij_czas:
            z = zgodnosc_czasu(r["q_dane"], r["dane"])
            if z is not None:
                if czas_twardy and z == 0:
                    continue
                czynnik_czas = 0.7 + 0.3 * z
        wynik = r["podobienstwo"] * r["czynnik_promocji"] * r["czynnik_lok"] * czynnik_czas
        wyniki.append({
            "id": r["id"], "typ": r["dane"]["typ"], "tytul": r["dane"]["tytul"],
            "wynik": wynik, "podobienstwo": r["podobienstwo"],
            "ja_dostaje": r["ja_dostaje"], "on_dostaje": r["on_dostaje"],
            "km": r["km"], "czynnik_lok": r["czynnik_lok"], "czynnik_czas": czynnik_czas,
            "czynnik_promocji": r["czynnik_promocji"], "oferta": r["dane"],
        })
    wyniki.sort(key=lambda x: -x["wynik"])
    return wyniki[:k]