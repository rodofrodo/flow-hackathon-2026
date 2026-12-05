from datetime import datetime, timedelta, timezone
from sqlalchemy import event

from tests.test_helpers import BackendTestCase


class MatchesAndScoringTests(BackendTestCase):
    def _find_listing_id(self, title_fragment: str) -> int:
        feed = self.client.get("/api/v1/listings/feed").json()
        for item in feed:
            if title_fragment in item["title"]:
                return item["id"]
        self.fail(f"Listing containing {title_fragment!r} not found")

    def test_full_proposal_lifecycle_and_permissions(self):
        marek_headers = self.auth_headers("marek@barter.local")
        anna_headers = self.auth_headers("anna@barter.local")

        # Listing 2 belongs to Anna; Marek matches on skill 203 (math tutoring)
        anna_listing_id = self._find_listing_id("Wiertarko-wkrętarka")

        # Anna cannot propose to her own listing
        own_res = self.client.post(
            f"/api/v1/matches/{anna_listing_id}/propose",
            headers=anna_headers,
            json_body={"offered_items": [{"catalog_item_id": 206, "quantity": 5}], "note": "test"},
        )
        self.assertEqual(own_res.status_code, 422)

        # Marek proposes with extra item + matching auto skill
        propose_res = self.client.post(
            f"/api/v1/matches/{anna_listing_id}/propose",
            headers=marek_headers,
            json_body={
                "offered_items": [{"catalog_item_id": 206, "quantity": 4}],
                "note": "Mogę pomóc z matematyką i dorzucić warzywa.",
            },
        )
        self.assertEqual(propose_res.status_code, 201, propose_res.text)
        match_data = propose_res.json()
        match_id = match_data["id"]
        self.assertEqual(match_data["status"], "PENDING")
        self.assertTrue(len(match_data["auto_included_skills"]) >= 1)

        # Duplicate active proposal -> 422
        dup_res = self.client.post(
            f"/api/v1/matches/{anna_listing_id}/propose",
            headers=marek_headers,
            json_body={"offered_items": [{"catalog_item_id": 206, "quantity": 1}]},
        )
        self.assertEqual(dup_res.status_code, 422)

        # Candidate edits proposal
        upd_res = self.client.put(
            f"/api/v1/matches/{match_id}",
            headers=marek_headers,
            json_body={
                "offered_items": [{"catalog_item_id": 211, "quantity": 2}],
                "note": "Zmiana: zamiast warzyw proponuję 2 słoiki miodu.",
            },
        )
        self.assertEqual(upd_res.status_code, 200, upd_res.text)
        self.assertEqual(upd_res.json()["offered_items"][0]["catalog_item_id"], 211)

        # Candidate sends message
        msg_res = self.client.post(
            f"/api/v1/matches/{match_id}/message",
            headers=marek_headers,
            json_body={"message": "Pasuje w sobotę rano."},
        )
        self.assertEqual(msg_res.status_code, 200)
        self.assertEqual(len(msg_res.json()["messages"]), 1)

        # Candidate cannot call /respond (author-only) -> 403
        forbidden_respond = self.client.post(
            f"/api/v1/matches/{match_id}/respond",
            headers=marek_headers,
            json_body={"action": "ACCEPT", "message": ""},
        )
        self.assertEqual(forbidden_respond.status_code, 403)

        # Author sees incoming and accepts
        incoming = self.client.get("/api/v1/matches/incoming", headers=anna_headers).json()
        self.assertTrue(any(m["id"] == match_id for m in incoming))

        accept_res = self.client.post(
            f"/api/v1/matches/{match_id}/respond",
            headers=anna_headers,
            json_body={"action": "ACCEPT", "message": "Super, widzimy się!"},
        )
        self.assertEqual(accept_res.status_code, 200)
        self.assertEqual(accept_res.json()["status"], "ACCEPTED")
        self.assertEqual(len(accept_res.json()["messages"]), 2)

        # Cannot delete active ACCEPTED match -> 422
        self.assertEqual(
            self.client.delete(f"/api/v1/matches/{match_id}", headers=marek_headers).status_code,
            422,
        )

        # Candidate withdraws, then deletes
        withdraw_res = self.client.post(
            f"/api/v1/matches/{match_id}/withdraw", headers=marek_headers
        )
        self.assertEqual(withdraw_res.status_code, 200)
        self.assertEqual(withdraw_res.json()["status"], "WITHDRAWN")

        del_res = self.client.delete(f"/api/v1/matches/{match_id}", headers=marek_headers)
        self.assertEqual(del_res.status_code, 200)

    def test_admin_boost_increases_score_in_feed(self):
        park_listing_id = self._find_listing_id("porządkowanie parku")
        before_feed = self.client.get("/api/v1/listings/feed").json()
        before_item = next(x for x in before_feed if x["id"] == park_listing_id)
        self.assertIsNone(before_item["partner_boost"])

        now = datetime.now(timezone.utc)
        boost_res = self.client.post(
            "/api/v1/admin/boosts",
            json_body={
                "item_id": 104,
                "sponsor_name": "Miasto Gliwice",
                "multiplier": 1.5,
                "starts_at": (now - timedelta(hours=1)).isoformat(),
                "ends_at": (now + timedelta(days=7)).isoformat(),
            },
        )
        self.assertEqual(boost_res.status_code, 201, boost_res.text)

        after_feed = self.client.get("/api/v1/listings/feed").json()
        after_item = next(x for x in after_feed if x["id"] == park_listing_id)
        self.assertIsNotNone(after_item["partner_boost"])
        self.assertGreater(after_item["score_breakdown"]["sponsor_bonus"], 0)
        self.assertGreater(after_item["match_score"], before_item["match_score"])

    def test_no_n_plus_one_queries_on_feed_and_incoming_matches(self):
        headers = self.auth_headers("kacper@barter.local")
        marek_headers = self.auth_headers("marek@barter.local")

        # Create 8 extra listings and incoming proposals so N+1 would explode query count
        for idx in range(8):
            res = self.client.post(
                "/api/v1/listings",
                headers=headers,
                json_body={
                    "title": f"Dodatkowa usługa WWW #{idx}",
                    "pillar": "uslugi",
                    "items": [
                        {"catalog_item_id": 103, "direction": "OFFERING", "quantity": 1},
                        {"catalog_item_id": 205, "direction": "WANTING", "quantity": 2},
                    ],
                },
            )
            self.assertEqual(res.status_code, 201)
            listing_id = res.json()["id"]
            self.client.post(
                f"/api/v1/matches/{listing_id}/propose",
                headers=marek_headers,
                json_body={"offered_items": [{"catalog_item_id": 206, "quantity": 2}]},
            )

        query_count = 0

        def count_queries(_conn, _cursor, _statement, _parameters, _context, _executemany):
            nonlocal query_count
            query_count += 1

        event.listen(self.test_engine, "before_cursor_execute", count_queries)
        try:
            query_count = 0
            feed_res = self.client.get("/api/v1/listings/feed", headers=marek_headers)
            self.assertEqual(feed_res.status_code, 200)
            self.assertEqual(len(feed_res.json()), 12)
            # auth + skills + boosts + listings + batch listing_items = 5 queries total
            self.assertLessEqual(query_count, 7, f"Too many feed queries: {query_count}")

            query_count = 0
            incoming_res = self.client.get("/api/v1/matches/incoming", headers=headers)
            self.assertEqual(incoming_res.status_code, 200)
            self.assertEqual(len(incoming_res.json()), 9)
            # auth + matches + boosts + skills + listing_items + offered_items + messages = 7 queries total
            self.assertLessEqual(query_count, 8, f"Too many incoming queries: {query_count}")
        finally:
            event.remove(self.test_engine, "before_cursor_execute", count_queries)
