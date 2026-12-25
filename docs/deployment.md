# Deploying Review Lab with Docker Compose

This guide covers the basic self-hosted deployment of Review Lab in a single locally built container behind your own HTTPS reverse proxy. Pre-built release images and a bundled Caddy variant are outside this setup.

## What the container includes

The `server` service in [compose.yaml](../compose.yaml) builds a single image from [Dockerfile](../Dockerfile) containing:

- The Hono server and built web panel (`apps/web/dist`)
- The `@review-lab/reviewer` engine with local SQLite (`node:sqlite`)
- `git` and bundled `@vscode/ripgrep` for snapshot search and patch validation

No external database or separate worker container is required.

## Prerequisites

- Docker Engine and Docker Compose v2 (`docker compose`)
- A trusted HTTPS reverse proxy on the host forwarding your public HTTPS origin (for example `https://review.example.com`) to `http://127.0.0.1:3000` (or the port set in `REVIEW_LAB_PORT`)

## Configuration and network bindings

Set `PUBLIC_URL` to the exact HTTPS origin served by your reverse proxy (scheme and host, with optional port and no path, query string, or credentials):

- `PUBLIC_URL` (required): Public HTTPS origin, e.g. `https://review.example.com`. Review Lab uses it for the setup link, browser `Origin` checks, `Secure` session cookies, and `Strict-Transport-Security`. Local `http://localhost:<port>` or `http://127.0.0.1:<port>` is accepted for local testing only.
- `REVIEW_LAB_PORT` (optional, default `3000`): Host loopback port bound to `127.0.0.1` for your reverse proxy upstream.

Both published ports are bound strictly to `127.0.0.1` on the Docker host:

- `127.0.0.1:${REVIEW_LAB_PORT:-3000}:3000` — HTTP upstream for your trusted reverse proxy. Do not publish port `3000` directly to a public interface.
- `127.0.0.1:1455:1455` — local-only loopback callback port for OpenAI OAuth (`PI_OAUTH_CALLBACK_HOST=0.0.0.0` inside the container). Keep port `1455` local-only; do not expose it through your reverse proxy or firewall.

Reverse proxy requirements:

- Terminate TLS for `PUBLIC_URL` and forward HTTP requests to `http://127.0.0.1:3000`.
- Preserve `Origin`, `Cookie`, and `Set-Cookie` headers.

Secrets are never passed at image build time. [.dockerignore](../.dockerignore) excludes `.env`, `.env.*`, credentials, local SQLite databases, and setup codes from the build context.

## Persistent data (`/data`)

The container runs as the non-root `node` user with `DATA_DIR=/data` mounted on the named volume `review-lab-data` (permissions `0700`). All persistent instance state lives under `/data`:

- `server.sqlite` — administrator credentials, active sessions, and server state
- `setup-code` — short-lived one-time setup code (removed once setup completes or expires)
- `auth.json` and `installation-id` — model provider credentials and installation identity
- `reviews/<uuid>/` — per-review durable conversation databases (`conversation.sqlite`) and temporary repository snapshots

Keep the `review-lab-data` volume when recreating or upgrading containers. Do not run `docker compose down -v` unless you intentionally want to erase all instance data.

## Build and start

Create a `.env` file alongside `compose.yaml` with your public HTTPS origin (or export `PUBLIC_URL` in your shell):

```env
PUBLIC_URL=https://review.example.com
```

Build, start the container in the background, and print the initial setup link:

```sh
docker compose up -d --build --wait && docker compose logs server
```

Check that the container is running and healthy:

```sh
docker compose ps
```

## Initial setup

On a fresh volume, Review Lab generates a 15-minute one-time setup code, prints the setup link and code to the server logs, and stores the same details in `/data/setup-code` (`0600`).

Open the printed `https://review.example.com/setup#code=...` URL in your browser (or open `/setup` and enter the code), then set the administrator password (at least 15 characters).

If the setup code expires before setup finishes, restart the container to generate a new code and view the new link:

```sh
docker compose restart server && docker compose logs server
```

Once setup completes, `/data/setup-code` is deleted and initial setup is permanently closed for that volume.

## Resetting the administrator password

On the Docker host, open an interactive terminal in the deployment directory.
For a remote host, sign in over SSH first. With the configured server running, run:

```sh
docker compose exec server reset-password
```

Enter the new password twice (at least 15 characters). Neither entry is shown.
Press Ctrl+C to cancel. Cancelling or entering different passwords leaves the
current password and sessions unchanged.

A successful reset signs out every administrator session. Sign in again with
the new password. Setup stays closed, and integrations and review data remain
on the same volume.

## Connecting OpenAI on a remote VPS

OpenAI Sign in with ChatGPT always redirects the browser to `http://127.0.0.1:1455/auth/callback`. Keep port `1455` bound strictly to `127.0.0.1` on the Docker host (`127.0.0.1:1455:1455`) and never expose it through your reverse proxy or firewall.

### Default: paste the callback URL in the HTTPS panel

1. Sign in to the Review Lab panel over HTTPS and click **Connect OpenAI**.
2. Complete authorization in the ChatGPT tab.
3. Because the server runs on a remote host, your browser will show a connection error on `http://127.0.0.1:1455/auth/callback?...`. This is expected.
4. Copy the full URL from the browser address bar, paste it into the masked **Callback URL** field in the panel, and click **Complete sign-in**.
5. Review Lab exchanges the authorization code on the server, stores the OAuth tokens in `/data/auth.json` (`0600`), and refreshes them automatically without your computer afterward.

### Optional: automatic redirect with a one-time SSH tunnel

If you prefer not to copy the callback URL, open a temporary local port forward from your computer to the VPS before approving access in ChatGPT:

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:1455:127.0.0.1:1455 <user>@<vps-host>
```

Approve access in ChatGPT so the redirect reaches Review Lab through the tunnel, confirm **Connected** in the panel, and close the SSH command (`Ctrl+C`).

## Verifying persistence across container recreation

After completing initial setup:

1. Recreate the container while keeping the named volume:

   ```sh
   docker compose up -d --force-recreate --wait
   ```

   Alternatively, stop and remove the container without `-v`, then start it again:

   ```sh
   docker compose down
   docker compose up -d --wait
   ```

2. Confirm `/data/setup-code` is not recreated and your database remains in `/data`:

   ```sh
   docker compose exec server ls -la /data
   ```

3. Open `PUBLIC_URL` in your browser:
   - Initial setup does not reopen.
   - An existing administrator session remains valid, and signing out and signing back in with the configured password succeeds.

## Common commands

```sh
# View server logs
docker compose logs -f server

# Rebuild the image and recreate the container without losing /data
docker compose up -d --build --wait

# Stop and remove the container while preserving the volume
docker compose down
```
