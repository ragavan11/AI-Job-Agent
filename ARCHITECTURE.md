# Job Agent

The main flow begins with profile and job feeds. The next stage handles fastapi and sqlite. The output is next.js tracker.

~~~mermaid
flowchart TD
    A["Profile and job feeds"] --> B["FastAPI and SQLite"]
    B --> C["Next.js tracker"]
~~~

## Walkthrough

Add a fictional role manually, assign a résumé, record an application and set a follow-up. Check the six-week response trend.

## Verification

Three setup tests passed, covering missing files, preserved settings and conflicting tokens. The existing verification workflow also builds the UI and checks the API.
