# Development guide

## Tools needed

You will need to install the following tools:
- Node (https://nodejs.org/en/download/)
	- NPM, the package manager for Node, should be included if you use the installer.
- Git for Windows (https://git-scm.com/install/windows)
    - Or, if working on Mac or Linux, install the appropriate version of Git.

## App modes

There are two different modes you can run the app in:

* **Production mode:** The final, working copy of our app.
* **Development (dev) mode:** A work-in-progress copy of our app optimized for active development.

Here are some pros and cons:
* Production mode
    * Involves a building process, which is slow, but optimizes the app to make it speedy.
    * This makes it ideal when we deploy the app to another service (like AWS).
    * It only requires one server to host both the backend server and the web app.
    * Generally, you cannot modify the build files. You have to rebuild and restart the app
      every time you make changes.
* Dev mode
    * No building process. The app is hosted "live".
    * Not optimized, and not ideal for deployment.
    * Must run the backend and frontend dev servers independently.
    * Making changes to the code will automatically update in the browser. No server restart
      is required.

## Running the app

To start, `cd` into the app folder, and install packages using `npm`:
```sh
cd Turbo-Recipe
npm install
```

MongoDB is declared as a root workspace dependency, so the root `npm install` installs it automatically. The server workspace also declares its server dependencies, including `mongodb`, `dotenv`, `express`, `express-session`, `body-parser`, and `bcryptjs`.

A `.env` file will be shared privately, and is to be placed in the repository root and set.
Set `MONGODB_URI` and a long, random `SESSION_SECRET` in this file. You can
generate a session secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

Do not commit `.env`; it should be excluded in `.gitignore`, but in case it's not, add these entries into `.gitignore`.

.env
.env.*

## Deploying on Vercel

The root `vercel.json` configures the `client` Vite service and the `server`
Express service. Requests under `/api/` are routed to the server; all other
paths are routed to the client. Set `MONGODB_URI` and `SESSION_SECRET` in the
Vercel project's environment variables before deploying. Use the same secret
across instances of an environment and keep it private. Changing it signs out
existing sessions. Enable access to System Environment Variables in Vercel so
the server can recognize Vercel's HTTPS proxy. Sessions are stored in the `db.sessions` MongoDB collection,
so the database user needs permission to read and write it and create its
expiration index. The client calls the server through
the public `/api/` routes, so no service binding is needed.

### Password handling

The browser sends the entered password to the same-origin API; it must not hash
or persist the password. In production, these requests use HTTPS. The server
hashes passwords with `bcryptjs` before storing them and verifies submitted
passwords against those hashes during login. Existing database accounts with
plaintext passwords must be securely migrated or have their passwords reset
before using the hashed-password login; the server does not fall back to
plaintext comparison.

### Modifying recipes

The recipe author can modify or delete their recipe from its detail page. Saving
changes updates the existing MongoDB document and preserves its ID and favorites.
Deleting permanently removes the recipe and its ID from users' favorites in a
MongoDB transaction; the database deployment must support transactions (as Atlas
replica sets do). Favoriting also uses a transaction and increments the internal
`favoriteRevision` field on the recipe to coordinate with deletion. Users must
log in again if their server session expires.

### Development mode

To run in development mode, you must run the backend dev server and the frontend dev server
in two separate terminal windows.

**Backend** (terminal 1):

```sh
npm run dev:server
```

**Frontend** (terminal 2):

```sh
npm run dev:client
```

Then, the relevant endpoints will be:
* API: [`http://localhost:3001/api/`](http://localhost:3001/api/)
* Web: [<code>http://localhost:<b>5173</b>/</code>](http://localhost:5173/)

### Production mode

To run in production mode, you must run the build and start scripts.

```
npm run build
npm run start
```

Then, the relevant endpoints will be:
* API: [`http://localhost:3001/api/`](http://localhost:3001/api/)
* Web: [<code>http://localhost:<b>3001</b>/</code>](http://localhost:3001/)

**Note:** In production mode, there is only one server, so the web address is at port `:3001`,
not `:5173`.

* **Why?** The dev server comes with Vite, our bundling software, and their default port is 
  `:5173`. 
* But when we build for production, there's no need to use Vite for a dev server, so we just 
  host the files ourselves on port `:3001`.