# Personal Job Agent · Application workspace

Find jobs, prepare a master résumé and keep track of applications from a single local dashboard. This project uses FastAPI, SQLite and Next.js. No AI key is needed to create a profile, score roles, track applications, or export a master résumé.

## Run

Install Python 3.10+ and Docker Compose. Windows PowerShell users can run **py -3 scripts/setup.py** in place of the Bash command. See [Installation](INSTALLATION.md) for Windows setup and recovery.

~~~sh
bash scripts/setup.sh
docker compose up --build
~~~

Open [Job Agent](http://localhost:3000). Use **localhost** for the browser origin. The API runs on port 8000. The setup script creates local environment files with a shared token. Keep them out of Git. If editing manually, API_AUTH_TOKEN in the root and backend must match NEXT_PUBLIC_API_TOKEN in the frontend. Rebuild the frontend when changing it.

## First application

1. Fill in **Profile** with contact details, skills, location, education, experience and projects.
2. Open **Documents**, write a professional summary and save a master résumé. Preview it and download PDF or DOCX. Saving a changed master preserves the previous version. Contact details use the current profile at download time.
3. Open **Tracker** and paste a posting URL with the company, job title and skills. The app stores your reference without fetching that page. Pasting the same URL again reuses it.
4. Or select **Refresh jobs** in Matches. Greenhouse, Lever and Ashby use the employers in backend/app/tracked_companies.json. RemoteOK and Himalayas supply feeds. Match scores use skills, location, salary and experience. Search and company preferences apply to the top 100 ranked results. Manual entries are scored when added.
5. In Tracker, open a role to add notes, select the relevant documents and set a follow-up date. Choose **Applied** after you submit on the employer's site. No submissions, messages or emails are sent by Job Agent.
6. Follow-ups appear on the dashboard by local calendar day, excluding rejected and withdrawn roles. Optional desktop alerts require browser permission and an open dashboard. Preferences and alert settings are saved in that browser.

## Interpreting outcomes

The six-week chart groups first recorded applications by Monday (UTC) and shows their current outcomes. Interviewing, offers and rejections count as responses. The offer rate is the number of offers divided by applications sent. Saved and withdrawn items are excluded from both rates. A missing application date on a legacy record stays out of the weekly chart until a submitted stage is saved.

## Optional AI drafts

Set AI_PROVIDER and the matching provider key in backend/.env, then restart the API. Use **Tailor resume** or **Cover letter** on a job. Those requests share relevant profile and job text with the configured provider. Review all facts before sharing any draft. Tailored résumés and cover letters appear in Documents with authenticated download buttons. A keyword score measures text overlap only.

## Local development and verification

Use Python 3.12 and Node 20+. Run the setup script first. From backend, use a virtual environment and run **pip install -r requirements.txt**, then **python -m uvicorn app.main:app --reload**. From frontend run **npm ci** and **npm run dev**.

- Run **python -m pytest -q** from backend. Tests use isolated databases and mock AI responses.
- From frontend run **npm run build**. The browser check in the repository root expects an empty test database, a test token and locally running servers. It creates test data and belongs in CI.
- SQLite creates the follow_ups table on startup. Existing application rows remain intact. Back up the volume before upgrading. For an existing PostgreSQL installation, add the manual enum value to the jobsource type before using manual entry.

This is a single-person app. Docker ports bind to loopback. The shared local API token is embedded in browser code. Keep the frontend and API private and do not deploy them on a public host. See ROADMAP.md for future work.

[Architecture](ARCHITECTURE.md) · [Demo](DEMO.md) · [Checks](TEST_RESULTS.md) · [Changes](CHANGELOG.md)
