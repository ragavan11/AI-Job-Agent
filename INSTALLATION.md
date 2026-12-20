# Set up Job Agent on Windows

Install Python 3.12 and Docker Desktop with Compose. Start Docker Desktop. Open the repository folder in PowerShell and check that both tools respond.

~~~powershell
py -3 --version
docker compose version
py -3 -m unittest -v test_setup
py -3 scripts/setup.py
docker compose up --build
~~~

Open [the dashboard](http://localhost:3000) and [API health](http://localhost:8000/health). Use the hostname localhost for the dashboard. If a port is occupied, stop the conflicting local program. Stop the project with Ctrl+C and then run `docker compose down`. Keep the named volume for your application history.

## Recover settings

Run the setup script again after losing a file. It preserves existing values and reuses one consistent shared token. The root and backend `.env` files use `API_AUTH_TOKEN`. The frontend file `frontend/.env.local` uses `NEXT_PUBLIC_API_TOKEN`. When nonblank values disagree, the script stops before writing. Choose the intended local token, reconcile the three values locally and rerun setup. Rebuild the frontend after a token change. Provider credentials belong only in `backend/.env`.

On Linux or macOS run `bash scripts/setup.sh`, then use the same Docker commands. The shared-token design is for local use. Keep the ports on loopback and the environment files out of version control.
