# Deploying Review Lab with Docker Compose

Choose one standalone Compose file. Both use the same `ghcr.io/anrunt/reviewlab` image and the same `review-lab-data` volume. The image includes the Hono server, web panel, review engine, SQLite, Git and ripgrep. You can deploy without cloning the repository, installing pnpm or building the image. No external database or separate worker is required.

## Prerequisites

- A Linux host (AMD64 or ARM64) with Docker Engine and Docker Compose v2 supporting `docker compose up --wait`. Use Docker Engine 28 or newer for [loopback port isolation](https://docs.docker.com/engine/network/port-publishing/).
- A public domain such as `review.example.com`. Point its DNS A record and any AAAA record at the host serving HTTPS.
- A free loopback port `127.0.0.1:1455` on the Docker host for the OpenAI OAuth callback. Never forward port `1455` through the public proxy or open it in the firewall.
- Access to the selected [GitHub release](https://github.com/anrunt/ReviewLab/releases) and its GHCR image. Check that the release workflow has succeeded before deploying. For a private package, [sign in to GHCR](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry#authenticating-to-the-container-registry) with read access.

## Select a release and download one file

In a dedicated deployment directory, set `VERSION` to an actual published stable tag. The version below only illustrates the format.

```sh
VERSION=v1.2.3
SOURCE="https://raw.githubusercontent.com/anrunt/ReviewLab/${VERSION}"
```

Choose **one** option below. Each command saves a complete `compose.yaml` in the current directory. For a private repository, download the corresponding raw file from the selected tag while signed in and save it under the same name.

### Option A — existing HTTPS reverse proxy

```sh
curl -fsSL "$SOURCE/compose.release.yaml" -o compose.yaml
```

[compose.release.yaml](../compose.release.yaml) publishes HTTP on `127.0.0.1:3000`. Terminate TLS at your proxy on the same host and forward all paths to `http://127.0.0.1:3000`. Preserve the original `Host`, `Origin`, `Cookie` and `Set-Cookie` headers, request bodies and GitHub signature headers. To change the upstream port, set `REVIEW_LAB_PORT` in `.env` and adjust your proxy. Keep the upstream private.

### Option B — bundled Caddy on a new VPS

```sh
curl -fsSL "$SOURCE/compose.caddy.yaml" -o compose.yaml
```

[compose.caddy.yaml](../compose.caddy.yaml) requires free TCP ports 80 and 443 reachable from the internet. Use the standard HTTPS port in `PUBLIC_URL`. Caddy [obtains and renews certificates](https://caddyserver.com/docs/automatic-https), redirects HTTP to HTTPS and forwards requests to `server:3000` on the Compose network. Only Caddy publishes public ports. Its configuration is included in the Compose file.

Keep `caddy-data` (certificates, private keys and issuer state) and `caddy-config` across container replacements. If HTTPS is unavailable after startup, check DNS, firewall rules and `docker compose logs caddy`. Container readiness alone does not confirm certificate issuance.

## Configure and start

Create `.env` alongside the downloaded `compose.yaml`. Replace the domain with your own and keep the selected release tag for predictable upgrades.

```sh
printf 'PUBLIC_URL=https://review.example.com\nREVIEW_LAB_VERSION=%s\n' "$VERSION" > .env
```

- `PUBLIC_URL` is the exact public HTTPS origin without a path, query string, fragment or credentials. Review Lab uses it for setup links, browser origin checks and secure sessions.
- `REVIEW_LAB_VERSION` selects the image tag, including the leading `v`. Set it to `latest` or omit it to follow the latest stable image on your next pull. Running containers do not update automatically.
- The GitHub App webhook URL is `https://review.example.com/api/github/webhook` for this example. Allow GitHub to POST to that path over HTTPS without a proxy login or redirect. The manifest uses the origin from `PUBLIC_URL`.

```sh
docker compose pull
docker compose up -d --wait
docker compose ps
docker compose logs server
```

## Initial setup

On a fresh volume, Review Lab generates a 15-minute one-time setup code, prints the setup link and code to the server logs, and stores the same details in `/data/setup-code` (`0600`).

Keep the logs private. Open the newest `https://review.example.com/setup#code=...` link from the logs in your browser (or open `/setup` and enter the code), then set the administrator password (at least 15 characters).

If the setup code expires, restart the container and read the new link after the server becomes healthy.

```sh
docker compose restart server
docker compose up -d --wait
docker compose exec server cat /data/setup-code
```

Review Lab removes `/data/setup-code` when you use the code. Once you set a password, initial setup stays closed for that volume.

## Installing the GitHub App

After registration, select **Install on GitHub** and grant access to repositories on the app owner's account or organization. GitHub redirects you back to the panel. Use **Manage installation on GitHub** to change the selection and **Refresh** to confirm access.

Review Lab synchronizes installation events and the current repository list. It does not retrieve missed events or scan existing pull requests. Installing the app alone does not run reviews.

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

### Paste the callback URL in the HTTPS panel

1. Sign in to the Review Lab panel over HTTPS and click **Connect OpenAI**.
2. Complete authorization in the ChatGPT tab.
3. Because the server runs on a remote host, your browser will show a connection error on `http://127.0.0.1:1455/auth/callback?...`. This is expected.
4. Copy the full URL from the browser address bar, paste it into the masked **Callback URL** field in the panel, and click **Complete sign-in**.
5. Review Lab exchanges the authorization code on the server, stores the OAuth tokens in `/data/auth.json` (`0600`), and refreshes them automatically without your computer afterward.

### Optional automatic redirect with a one-time SSH tunnel

If you prefer not to copy the callback URL, open a temporary local port forward from your computer to the VPS before approving access in ChatGPT:

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:1455:127.0.0.1:1455 <user>@<vps-host>
```

Approve access in ChatGPT so the redirect reaches Review Lab through the tunnel, confirm **Connected** in the panel, and close the SSH command (`Ctrl+C`).

## Persistent data (`/data`)

The container runs as the non-root `node` user with `DATA_DIR=/data` mounted on the named volume `review-lab-data` (permissions `0700`). All persistent instance state lives under `/data`:

- `server.sqlite` — administrator credentials, active sessions, and server state
- `setup-code` — short-lived one-time setup code (removed on use or expiry)
- `auth.json` and `installation-id` — model provider credentials and installation identity
- `reviews/<uuid>/` — per-review durable conversation databases (`conversation.sqlite`) and temporary repository snapshots

Keep the `review-lab-data` volume when recreating or upgrading containers. Do not run `docker compose down -v` unless you intentionally want to erase all instance data.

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

## Upgrading

Back up the volumes first and review the release notes. Keep the same deployment directory and Compose project name so Compose reuses the same volumes. For a pinned installation, change `REVIEW_LAB_VERSION` in `.env` to the new tag. If the release changes deployment settings, download the corresponding Compose file from that tag and apply those changes. For `latest`, leave the tag unchanged.

```sh
docker compose pull
docker compose up -d --wait
docker compose ps
```

Verify HTTPS and sign in with the existing password. If the setup screen reappears, check the project name and volume before configuring anything.

## Local development build

From a source checkout, use the repository's [compose.yaml](../compose.yaml) with the [Dockerfile](../Dockerfile). It uses the same host proxy bindings as option A. Set `PUBLIC_URL` to your HTTPS origin or use loopback HTTP for local testing only.

```sh
PUBLIC_URL=http://127.0.0.1:3000 docker compose up -d --build --wait
```

## Publishing images

The [release workflow](../.github/workflows/release.yml) runs when a stable GitHub release is published with a `vX.Y.Z` tag. A tag push alone does not trigger it. It builds on native Linux AMD64 and ARM64 runners, then publishes one multi-platform version tag. It updates `latest` only if GitHub identifies that release as the current latest when publication runs. Drafts and prereleases do not publish images.

The workflow needs package write access. After the first successful publication, check [package visibility](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry#publishing-container-images). GHCR creates private packages by default. Anonymous pulls require public visibility.
