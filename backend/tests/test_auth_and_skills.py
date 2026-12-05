from tests.test_helpers import BackendTestCase


class AuthAndSkillsTests(BackendTestCase):
    def test_health_endpoints(self):
        root_res = self.client.get("/")
        self.assertEqual(root_res.status_code, 200)
        self.assertEqual(root_res.json()["status"], "ok")

        health_res = self.client.get("/api/test-all")
        self.assertEqual(health_res.status_code, 200)
        self.assertEqual(health_res.json()["backend"], "OK")
        self.assertEqual(health_res.json()["database"], "OK")

    def test_register_login_and_duplicate_conflicts(self):
        reg_res = self.client.post(
            "/api/v1/auth/register",
            json_body={
                "email": "Nowy@Example.com",
                "password": "password123",
                "full_name": "Jan Tester",
                "username": "jan_tester",
                "location": {"label": "Katowice", "lat": 50.2649, "lng": 19.0238},
                "skill_ids": [201],
            },
        )
        self.assertEqual(reg_res.status_code, 201, reg_res.text)
        reg_data = reg_res.json()
        self.assertEqual(reg_data["email"], "nowy@example.com")
        self.assertEqual(reg_data["community"], "Katowice")
        self.assertTrue(reg_data["access_token"].startswith("user_token_"))

        # Duplicate email -> 409
        dup_email = self.client.post(
            "/api/v1/auth/register",
            json_body={"email": "nowy@example.com", "password": "password123"},
        )
        self.assertEqual(dup_email.status_code, 409)

        # Duplicate username -> 409
        dup_username = self.client.post(
            "/api/v1/auth/register",
            json_body={
                "email": "inny@example.com",
                "password": "password123",
                "username": "jan_tester",
            },
        )
        self.assertEqual(dup_username.status_code, 409)

        # Login by username
        login_res = self.client.post(
            "/api/v1/auth/login",
            json_body={"username": "jan_tester", "password": "password123"},
        )
        self.assertEqual(login_res.status_code, 200)
        self.assertEqual(login_res.json()["username"], "jan_tester")

        # Wrong password -> 401
        bad_login = self.client.post(
            "/api/v1/auth/login",
            json_body={"email": "nowy@example.com", "password": "wrong"},
        )
        self.assertEqual(bad_login.status_code, 401)

    def test_cookie_auth_profile_update_and_logout(self):
        # Unauthenticated -> 401
        unauth = self.client.get("/api/v1/users/me")
        self.assertEqual(unauth.status_code, 401)

        # Login sets cookie used automatically by ASGITestClient
        login_res = self.client.post(
            "/api/v1/auth/login",
            json_body={"email": "marek@barter.local", "password": "demo1234"},
        )
        self.assertEqual(login_res.status_code, 200)
        self.assertIn("access_token", login_res.cookies)

        me_res = self.client.get("/api/v1/users/me")
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.json()["email"], "marek@barter.local")

        upd_res = self.client.put(
            "/api/v1/users/me",
            json_body={
                "bio": "Nowe bio testowe",
                "location": {"label": "Zabrze", "lat": 50.3249, "lng": 18.745},
            },
        )
        self.assertEqual(upd_res.status_code, 200)
        self.assertEqual(upd_res.json()["bio"], "Nowe bio testowe")
        self.assertEqual(upd_res.json()["community"], "Zabrze")

        # Username conflict on update -> 409
        conflict_res = self.client.put(
            "/api/v1/users/me",
            json_body={"username": "anna_n"},
        )
        self.assertEqual(conflict_res.status_code, 409)

        logout_res = self.client.post("/api/v1/auth/logout")
        self.assertEqual(logout_res.status_code, 200)
        after_logout = self.client.get("/api/v1/users/me")
        self.assertEqual(after_logout.status_code, 401)

    def test_catalog_and_skills_management(self):
        skills_catalog = self.client.get("/api/v1/catalog-items", params={"type": "SKILL"})
        self.assertEqual(skills_catalog.status_code, 200)
        items = skills_catalog.json()
        self.assertTrue(len(items) >= 5)
        self.assertTrue(all(item["type"] == "SKILL" for item in items))

        headers = self.auth_headers()
        my_skills = self.client.get("/api/v1/users/me/skills", headers=headers)
        self.assertEqual(my_skills.status_code, 200)
        self.assertEqual(len(my_skills.json()), 3)

        updated = self.client.put(
            "/api/v1/users/me/skills",
            headers=headers,
            json_body={
                "skills": [
                    {"catalog_item_id": 201, "proficiency_level": 5, "is_active": True},
                    {"catalog_item_id": 202, "proficiency_level": 2, "is_active": False},
                ]
            },
        )
        self.assertEqual(updated.status_code, 200)
        updated_map = {s["catalog_item_id"]: s for s in updated.json()}
        self.assertEqual(set(updated_map.keys()), {201, 202})
        self.assertEqual(updated_map[201]["proficiency_level"], 5)
        self.assertFalse(updated_map[202]["is_active"])

        unknown = self.client.put(
            "/api/v1/users/me/skills",
            headers=headers,
            json_body={"skills": [{"catalog_item_id": 999999, "proficiency_level": 3}]},
        )
        self.assertEqual(unknown.status_code, 400)
