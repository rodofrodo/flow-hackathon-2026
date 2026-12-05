"""API (FastAPI) do zapisywania ofert w PostgreSQL i wyszukiwania najbliższych.

Uruchomienie:
    export DATABASE_URL=postgresql://postgres:postgres@localhost:5432/wymiana
    uvicorn serwer:app --reload
Dokumentacja i testowanie w przeglądarce: http://localhost:8000/docs
"""
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, model_validator

import baza_pg
from prototyp import get_embedder, teksty

Kat = Literal["spoleczna", "przedmioty", "uslugi"]
DniTygodnia = Literal["pn", "wt", "sr", "cz", "pt", "sb", "nd"]


class Sztywny(BaseModel):
    model_config = ConfigDict(extra="forbid")   # literówki w polach dają błąd 422


class Autor(Sztywny):
    id: str
    imie: str
    miasto: str | None = None
    typ_konta: str | None = None
    wbudowane_umiejetnosci: list[str] = []


class Pozycja(Sztywny):
    rzecz: str
    ilosc: str | None = None
    kat: Kat | None = None            # kategorię wybiera sam użytkownik


class Produkt(Sztywny):
    nazwa: str
    ilosc_dostepna: int | None = None


class Czas(Sztywny):
    tryb: Literal["konkretny", "elastyczny"]
    od: str | None = None             # "2026-12-12T10:00" albo samo "2026-12-23"
    do: str | None = None
    opis: str | None = None

    @model_validator(mode="after")
    def konkretny_wymaga_dat(self):
        if self.tryb == "konkretny" and not (self.od and self.do):
            raise ValueError("czas 'konkretny' wymaga pól 'od' i 'do'")
        return self


class Lokalizacja(Sztywny):
    tryb: Literal["stacjonarnie", "online", "obojetnie"] = "obojetnie"
    miasto: str | None = None
    promien_km: float = Field(10, gt=0)


class PreferowanyCzas(Sztywny):
    dni: list[DniTygodnia] | None = None
    od: str | None = None             # "17:00"
    do: str | None = None


class Promocja(Sztywny):
    # Prototyp: w produkcji promocji nie wolno przyjmować od klienta, tylko ustawiać po płatności.
    aktywna: bool = False
    mnoznik_wartosci: float = Field(1.0, ge=1)
    oznaczenie: str | None = None


class Oferta(Sztywny):
    id: str
    typ: Literal["potrzebuję", "oferuję"]
    tytul: str
    opis: str = ""
    autor: Autor
    oferuje_w_zamian: list[Pozycja] = []
    szuka: list[Pozycja] = []
    produkty: list[Produkt] = []
    czas: Czas
    lokalizacja: Lokalizacja | None = None
    preferowany_czas: PreferowanyCzas | None = None
    kategoria: str | None = None
    kat_glowna: Kat | None = None
    nie_moge_dac: list[Kat] = []
    wartosc_punktowa: int | None = None
    promocja: Promocja | None = None
    status: str = "aktywne"


class Paczka(Sztywny):
    """Ten sam kształt co offers.json: {"zgloszenia": [...]}. Może mieć jedną ofertę."""
    zgloszenia: list[Oferta] = Field(min_length=1)


class Dopasowanie(BaseModel):
    id: str
    typ: str
    tytul: str
    wynik: float
    podobienstwo: float
    ja_dostaje: float
    on_dostaje: float
    km: float | None
    czynnik_lok: float
    czynnik_czas: float
    czynnik_promocji: float
    oferta: dict


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.emb = get_embedder()
    dim = int(app.state.emb.encode(["x"]).shape[1])
    baza_pg.inicjuj(dim)
    yield


app = FastAPI(title="Wymiana ofert", lifespan=lifespan)


def get_conn():
    conn = baza_pg.polacz()     # w produkcji: pula połączeń (psycopg_pool)
    try:
        yield conn
    finally:
        conn.close()


@app.post("/oferty", status_code=201)
def zapisz_oferty(paczka: Paczka, conn=Depends(get_conn)):
    """Zapisuje (lub aktualizuje po `id`) oferty; każda to jeden rekord."""
    oferty = [o.model_dump(exclude_none=True) for o in paczka.zgloszenia]
    pary = [teksty(o) for o in oferty]
    emb = app.state.emb
    need = emb.encode([p[0] for p in pary])
    give = emb.encode([p[1] for p in pary])
    baza_pg.zapisz(conn, oferty, need, give)
    return {"zapisano": len(oferty), "id": [o["id"] for o in oferty]}


@app.get("/oferty/{id_oferty}/dopasowania", response_model=list[Dopasowanie])
def dopasowania(
    id_oferty: str,
    k: int = Query(3, ge=1, le=100, description="ile najbliższych ofert zwrócić"),
    wyklucz_kategorie: list[Kat] | None = Query(
        None, description="kategorie, których NIE mogę dać w zamian (powtórz parametr)"),
    ograniczenia_partnera: bool = Query(False, description="respektuj 'nie_moge_dac' drugiej strony"),
    uwzglednij_lokalizacje: bool = Query(False, description="odrzuć za dalekie, obniżaj wynik z odległością"),
    max_km: float | None = Query(None, gt=0, description="nadpisuje promienie z ofert; włącza lokalizację"),
    uwzglednij_czas: bool = Query(False, description="mnóż wynik przez zgodność terminów (0.7-1.0)"),
    czas_twardy: bool = Query(False, description="odrzuć zerową zgodność terminów; włącza czas"),
    uwzglednij_promocje: bool = Query(False, description="mnóż wynik przez mnożnik promocji"),
    conn=Depends(get_conn),
):
    """k najbliższych aktywnych ofert dla danej oferty. Bez opcji: samo podobieństwo wektorowe."""
    if not baza_pg.istnieje(conn, id_oferty):
        raise HTTPException(404, f"Nie ma oferty {id_oferty}")
    return baza_pg.szukaj(
        conn, id_oferty, k=k,
        wyklucz_kategorie=wyklucz_kategorie,
        ograniczenia_partnera=ograniczenia_partnera,
        uwzglednij_lokalizacje=uwzglednij_lokalizacje or max_km is not None,
        max_km=max_km,
        uwzglednij_czas=uwzglednij_czas or czas_twardy,
        czas_twardy=czas_twardy,
        uwzglednij_promocje=uwzglednij_promocje,
    )