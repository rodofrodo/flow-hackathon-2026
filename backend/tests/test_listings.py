from datetime import datetime, timedelta, timezone

from tests.test_helpers import BackendTestCase


class ListingsTests(BackendTestCase):
    def test_feed_sorted_and_boosted_for_authenticated_user(self):
        guest_feed = self.client.get("/api/v1/listings/feed")
        self.assertEqual(guest_feed.status_code, 200)
        guest_items = guest_feed.json()
        self.assertEqual(len(guest_items), 4)
        self.assertTrue(all(x["score_breakdown"]["passive_skills_points"] == 0 for x in guest_items))

        headers = self.auth_headers("marek@barter.local")
        auth_feed = self.client.get("/api/v1/listings/feed", headers=headers)
        self.assertEqual(auth_feed.status_code, 200)
        auth_items = auth_feed.json()
        scores = [x["match_score"] for x in auth_items]
        self.assertEqual(scores, sorted(scores, reverse=True))
        self.assertTrue(any(x["score_breakdown"]["passive_skills_points"] > 0 for x in auth_items))
        self.assertTrue(any(x["partner_boost"] is not None for x in auth_items))

    def test_create_update_status_and_delete_listing(self):
        headers = self.auth_headers("marek@barter.local")
        create_res = self.client.post(
            "/api/v1/listings",
            headers=headers,
            json_body={
                "title": "Domowy miód lipowy 3 słoiki",
                "description": "Tegoroczny zbiór z pasieki.",
                "pillar": "przedmioty",
                "availability_mode": "FLEXIBLE",
                "items": [
                    {"catalog_item_id": 211, "direction": "OFFERING", "quantity": 3, "weight": 1.0},
                    {"catalog_item_id": 205, "direction": "WANTING", "quantity": 2, "weight": 1.25},
                ],
            },
        )
        self.assertEqual(create_res.status_code, 201, create_res.text)
        created = create_res.json()
        listing_id = created["id"]
        self.assertEqual(created["status"], "ACTIVE")

        mine = self.client.get("/api/v1/listings/mine", headers=headers)
        self.assertEqual(mine.status_code, 200)
        self.assertTrue(any(x["id"] == listing_id for x in mine.json()))

        # Regression test: switching FLEXIBLE -> STRICT without dates must fail with 422
        bad_strict = self.client.put(
            f"/api/v1/listings/{listing_id}",
            headers=headers,
            json_body={"availability_mode": "STRICT"},
        )
        self.assertEqual(bad_strict.status_code, 422)

        now = datetime.now(timezone.utc)
        good_strict = self.client.put(
            f"/api/v1/listings/{listing_id}",
            headers=headers,
            json_body={
                "availability_mode": "STRICT",
                "available_from": (now + timedelta(hours=2)).isoformat(),
                "available_until": (now + timedelta(hours=5)).isoformat(),
                "status": "PAUSED",
            },
        )
        self.assertEqual(good_strict.status_code, 200, good_strict.text)
        self.assertEqual(good_strict.json()["status"], "PAUSED")
        self.assertFalse(good_strict.json()["active"])
        self.assertEqual(good_strict.json()["availability_mode"], "STRICT")

        # Another user cannot edit or delete -> 403
        anna_headers = self.auth_headers("anna@barter.local")
        self.assertEqual(
            self.client.put(
                f"/api/v1/listings/{listing_id}",
                headers=anna_headers,
                json_body={"title": "Próba przejęcia"},
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(f"/api/v1/listings/{listing_id}", headers=anna_headers).status_code,
            403,
        )

        # Owner deletes listing
        del_res = self.client.delete(f"/api/v1/listings/{listing_id}", headers=headers)
        self.assertEqual(del_res.status_code, 200)
        mine_after = self.client.get("/api/v1/listings/mine", headers=headers).json()
        self.assertFalse(any(x["id"] == listing_id for x in mine_after))

    def test_create_strict_listing_validation(self):
        headers = self.auth_headers("marek@barter.local")
        now = datetime.now(timezone.utc)
        res = self.client.post(
            "/api/v1/listings",
            headers=headers,
            json_body={
                "title": "Błędne okno czasowe",
                "availability_mode": "STRICT",
                "available_from": (now + timedelta(hours=5)).isoformat(),
                "available_until": (now + timedelta(hours=2)).isoformat(),
                "items": [
                    {"catalog_item_id": 211, "direction": "OFFERING", "quantity": 1},
                    {"catalog_item_id": 205, "direction": "WANTING", "quantity": 1},
                ],
            },
        )
        self.assertEqual(res.status_code, 422)
