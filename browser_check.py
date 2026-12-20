"""Exercise the production dashboard with an empty disposable API database."""
from playwright.sync_api import sync_playwright, expect


def check():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 390, "height": 830})
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto("http://localhost:3000/profile")
        page.get_by_label("Full name").fill("Mira Test")
        page.get_by_label("Email", exact=True).fill("mira@example.com")
        page.get_by_label("Skills (comma-separated)").fill("SQL, Python")
        page.get_by_role("button", name="Save profile").click()
        expect(page.get_by_text("Saved. In Documents", exact=False)).to_be_visible()
        page.goto("http://localhost:3000")
        page.get_by_role("button",name="Documents").click()
        page.get_by_label("Professional summary").fill("I analyse SQL reports.")
        page.get_by_role("button",name="Save master résumé").click()
        page.locator("summary").filter(has_text="Master ·").click()
        with page.expect_download() as event:
            page.get_by_role("button",name="↓ PDF").click()
        assert event.value.path().read_bytes().startswith(b"%PDF")
        page.get_by_role("button",name="Tracker").click()
        page.get_by_text("Track a job from another site",exact=False).click()
        page.get_by_label("Title",exact=True).fill("Data Analyst")
        page.get_by_label("Company",exact=True).fill("Blue Team")
        page.get_by_label("Posting link").fill("https://example.org/jobs/1")
        page.get_by_role("button",name="Track job",exact=True).click()
        page.locator("summary").filter(has_text="Blue Team").click()
        page.locator("select[name=status]").select_option("interviewing")
        page.locator("select[name=resume]").select_option(index=1)
        page.get_by_label("Follow-up date").fill("2020-01-01")
        page.get_by_label("Notes",exact=True).fill("Follow up")
        page.get_by_role("button", name="Save changes").click()
        expect(page.get_by_text("1 follow-ups due")).to_be_visible()
        page.reload()
        page.get_by_role("button",name="Tracker",exact=False).click()
        page.locator("summary").filter(has_text="Blue Team").click()
        expect(page.locator("select[name=status]")).to_have_value("interviewing")
        expect(page.locator("textarea[name=notes]")).to_have_value("Follow up")
        assert page.evaluate("document.body.scrollWidth <= window.innerWidth")
        page.set_viewport_size({"width": 1280, "height": 800})
        page.get_by_role("button",name="Matches").click()
        expect(page.get_by_role("heading",name="Data Analyst")).to_be_visible()
        assert not errors, errors
        print("PASS profile, master, PDF, posting, tracker, notes, reminder and responsive layout")
        browser.close()


if __name__ == "__main__":
    check()
