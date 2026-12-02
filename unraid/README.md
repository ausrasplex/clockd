# Clock'd on Unraid

## Before You Start

1. **PostgreSQL:** create an empty database for Clock'd on your Postgres container, for example `clockd`, owned by a user Clock'd can sign in as.
2. **The image:** pushing this repo to GitHub runs `.github/workflows/docker.yml`, which publishes `ghcr.io/ausrasplex/clockd`. This repo is private, so the image is private too. Either make the package public (your profile › Packages › clockd › Package settings), or sign Unraid in with `docker login ghcr.io`.
3. **The template and icon links:** `TemplateURL` and `Icon` point at raw GitHub files, which a private repo doesn't serve. Copy the template by hand (below); Unraid shows a blank icon until the repo is public or the icon is copied to `/boot/config/plugins/dockerMan/images/Clockd-icon.png`.
4. **The data folder:** create `/mnt/user/appdata/clockd`. It should belong to `nobody:users` (99:100), which Unraid's own shares already do.
5. **A mail server:** Clock'd emails timesheets through SMTP (your email provider's, or a relay). You set it up in the app, not in the template.

## Install

1. Copy `clockd.xml` to `/boot/config/plugins/dockerMan/templates-user/my-Clockd.xml`.
2. Go to **Docker** › **Add Container** and choose **Clockd** from the template list.
3. Fill in:
   - **Database URL:** `postgresql://USER:PASSWORD@UNRAID-IP:5432/clockd?schema=public`
   - **Secret key:** the output of `openssl rand -base64 32`. Keep a copy; changing it signs everyone out and the saved SMTP password has to be entered again.
   - **Clock'd address:** the address people open it on, such as `http://192.168.1.10:3000`. Behind a reverse proxy with a domain, use that (`https://clockd.example.com`) and list the LAN address under **Other addresses** if you also use it.
   - **Time zone:** sets where each Monday–Sunday week starts and ends.
4. Apply. On start, Clock'd waits for the database (up to two minutes), applies any database updates, then starts. Open the Web UI and create the first account; it becomes the admin.
5. In **Settings**, enter the Send-to address and your SMTP details, then press **Send Test to Me**.
6. Invite people from **People**. Add your jobs and sites in **Jobs & sites** so people can pick them.

## Backups

Clock'd backs itself up every night (from 3 am, or soon after it starts if it was off) into the **Backups** folder, `/mnt/user/backups/clockd` by default: the whole database as a `.json.gz` (the newest 14 kept, **Backups kept**). **Settings** › **Backups** shows the last one and has **Back Up Now**. Keep it on a different disk from `appdata` if you can, and copy it off the server.

To restore: point **Database URL** at a new, empty database and start the container once (it creates the tables), then run `docker exec -it Clockd node scripts/restore.mjs /data/backups/database/<file>.json.gz`. It refuses a database that already has records, and loads everything or nothing. `--check` only reads a backup and says what it holds.

## Updating

Pull the new image (**Docker** › **Check for Updates**). Database updates are applied automatically when the container starts.

## Health

The container reports healthy once `/api/health` answers and the database is reachable.
