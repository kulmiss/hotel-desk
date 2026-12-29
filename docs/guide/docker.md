# Run with Docker

This is the easiest way to run %PRODUCT%. Docker starts the app and its database together, so you do not install Node.js or PostgreSQL. The steps are written for Ubuntu in WSL on Windows, and steps 2 and 3 work on any Linux computer.

To change the code and see it reload as you type, use [Getting started](./getting-started) instead.

## 1. Get Ubuntu and Docker ready

If you do not have Ubuntu yet, open **PowerShell** as administrator, run this, and restart the computer:

```powershell
wsl --install
```

Then choose **one** way to get Docker. Do not use both, because they can conflict.

### Option A: Docker Desktop

1. Install [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/) and start it.
2. Open **Settings > Resources > WSL Integration**, switch on your Ubuntu, and select **Apply**.

### Option B: Docker inside Ubuntu

In the **Ubuntu** window:

```sh
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER
```

Close the Ubuntu window and open it again, so the last command takes effect.

### Check it

```sh
docker run --rm hello-world
docker compose version
```

## 2. Start the app

Run these in the Ubuntu window:

```sh
cd ~
git clone https://github.com/kulmiss/hotel-desk.git
cd hotel-desk
printf 'DB_PASSWORD=%s\nSUPERADMIN_PASSWORD=%s\n' "$(openssl rand -hex 16)" "$(openssl rand -hex 6)" > .env
docker compose up -d --build --wait
grep SUPERADMIN_PASSWORD .env
```

- `cd ~` keeps the project inside Ubuntu. A folder under `/mnt/c` is much slower.
- `printf` makes two random passwords in a file named `.env`. Run it only once.
- The first start takes a few minutes. The next ones are quick.

## 3. Sign in

Open <http://localhost:3000> in your normal Windows browser. The username is `superadmin`, and the password is on the last line that `grep` printed.

Then choose your own password with **Change Password**, in the account menu at the top right.

## Add sample hotels (optional)

```sh
docker compose run --rm -e NODE_ENV=development app npm run db:seed-demo
```

This prints the sample usernames and their password. It works only while the system has no hotels.

## Every day

Run these inside the `hotel-desk` folder (`cd ~/hotel-desk`):

| Command | What it does |
| --- | --- |
| `docker compose stop` | Stops it. Your data stays |
| `docker compose up -d` | Starts it again |
| `docker compose ps` | Shows if it is running |
| `docker compose logs app` | Shows what the app reported |
| `git pull && docker compose up -d --build --wait` | Updates to the newest version |

Every start applies new database changes by itself.

::: danger This deletes everything
`docker compose down -v` removes the system **and all its data**. Without `-v`, the data stays.
:::

## Backup

This saves everything (hotels, bookings, money, photos and usernames) in one file, inside the `hotel-desk` folder:

```sh
docker compose exec -T db pg_dump -U hotel -Fc hotel_desk > hotel-$(date +%F).dump
```

The file has guests' private details. Keep a copy in a safe place, on another computer or disk, and never put it on GitHub.

To bring a backup back, use the name of your own file. On a new computer, do the setup on this page first.

```sh
docker compose stop app
docker compose exec -T db pg_restore -U hotel -d hotel_desk --clean --if-exists < hotel-2026-12-30.dump
docker compose up -d --wait
```

::: warning This replaces everything
Bringing a backup back removes everything that was saved after it was made.
:::

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `docker: command not found` | Option A: check that WSL Integration is on for your Ubuntu. Option B: repeat the install |
| `Cannot connect to the Docker daemon` | Option A: start Docker Desktop. Option B: run `sudo service docker start` |
| `permission denied` with `docker.sock` | Close the Ubuntu window and open it again. If that does not help, run `wsl --shutdown` in PowerShell first |
| `port is already allocated` or `address already in use` | Add a line `PORT=3001` to `.env`, run `docker compose up -d`, and open <http://localhost:3001> |
| `Create the .env file first` | Run the `printf` line from step 2 |
| `password authentication failed` | `.env` was made again after the first start. The database keeps the first `DB_PASSWORD`, so put that one back |
| The superadmin password in `.env` does not work | It is used only on the very first start. Use the password you chose later |

## Who can open it

Only the same computer can open the app. That is on purpose: this setup has no HTTPS, so it is for trying and developing, not for a real hotel.
