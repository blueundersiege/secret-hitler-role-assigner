# Secret Hitler Role Assigner

A browser-based companion application for setting up and managing
**Secret Hitler** games. It supports local pass-and-play games as well
as online rooms where players can join from separate devices.

## Features

-   **Player Management** -- Add, select, remove, and reuse saved player
    names.
-   **Game Setup** -- Create games with 5--10 players.
-   **Automatic Role Assignment** -- Randomly distribute Liberal,
    Fascist, and Hitler roles according to the player count.
-   **Private Role Reveal** -- Reveal each player's role with a
    press-and-hold animated card.
-   **Team Information** -- Show the appropriate Fascist and Hitler
    teammate information according to the game rules.
-   **Local Game Board** -- Display players and manage affiliation
    investigations.
-   **Investigation Restrictions** -- Apply investigation limits based
    on player count and previous checks.
-   **Online Rooms** -- Create and join rooms using a room code and
    select an available player name.
-   **Online Game Synchronisation** -- Synchronise online game progress
    and shared game state across connected players.
-   **Session Restoration** -- Restore active local or online game
    sessions after a refresh and keep same-browser tabs aligned with the
    active session.
-   **Room Lifecycle Management** -- Manage room exits and inactivity
    using the online backend.
-   **Responsive Design** -- Interface designed for desktop and mobile
    devices.

## Game Rules & Role Distribution

The application supports games with 5--10 players.

   Players   Liberals   Fascists   Hitler
  --------- ---------- ---------- --------
      5         3          1         1
      6         4          1         1
      7         4          2         1
      8         5          2         1
      9         5          3         1
     10         6          3         1

### Team Knowledge

-   **5--6 Players:** Hitler knows the Fascists, and the Fascists know
    Hitler and each other.
-   **7--10 Players:** Fascists know Hitler and each other, while Hitler
    does not know the Fascists.

## Investigation System

The game board applies investigation restrictions based on the number of
players:

-   **5--8 Players:** After the first distinct affiliation check,
    unchecked players become permanently inaccessible. Previously
    checked players remain accessible.
-   **9--10 Players:** After the first distinct check, unchecked players
    are temporarily locked. After the second distinct check, the
    remaining unchecked players become permanently inaccessible.

## Technology Stack

-   **Frontend:** React.js
-   **Build Tool:** Vite
-   **Styling:** CSS
-   **Programming Language:** JavaScript
-   **Online Authentication & Realtime Data:** Firebase Authentication
    and Firebase Realtime Database
-   **Online Backend:** Cloudflare Workers
-   **Room Activity Storage:** Cloudflare D1
-   **Deployment:** Vercel (frontend) and Cloudflare (backend)

## Getting Started

Follow these instructions to run the frontend locally.

### Prerequisites

-   [Node.js](https://nodejs.org/)
-   npm (included with Node.js)

### Installation

1.  Clone the repository:

    ``` bash
    git clone https://github.com/YOUR_USERNAME/secret-hitler-role-assigner.git
    ```

2.  Navigate to the project directory:

    ``` bash
    cd secret-hitler-role-assigner
    ```

3.  Install dependencies:

    ``` bash
    npm install
    ```

4.  Configure Firebase. Create a Firebase project, enable **Anonymous**
    sign-in in Firebase Authentication, and create a Realtime Database.
    Add the project's web configuration to `src/firebase.js` and
    configure the database rules required by the application.

5.  Configure the Cloudflare Worker. Deploy the Worker used by the
    application and configure its required environment variables and D1
    database bindings. Update the Worker endpoint in the frontend if
    your deployment uses a different URL. The Worker and database must
    be configured for online room creation, room lifecycle management,
    and online game operations.

6.  Start the development server:

    ``` bash
    npm run dev
    ```

7.  Open the local URL displayed in your terminal, usually:

    ``` text
    http://localhost:5173
    ```

### Production Build

To generate an optimized production build:

``` bash
npm run build
```

To preview the production build locally:

``` bash
npm run preview
```

The generated production files will be available in the `dist`
directory.

## Deployment

### Frontend

The frontend can be deployed using [Vercel](https://vercel.com/).

1.  Push the project to a GitHub repository.
2.  Import the repository into Vercel.
3.  Select **Vite** as the framework preset.
4.  Set the build command to `npm run build`.
5.  Set the output directory to `dist`.
6.  Configure the required Firebase settings and deploy.

For client-side routes, include a `vercel.json` file in the project
root:

``` json
{
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

### Online Backend

Online functionality also requires the configured Firebase project and
Cloudflare Worker/D1 backend. Deploy and configure these services
separately from the Vercel frontend. Do not commit private service
credentials or secrets to the repository.

## Session Behaviour

-   Local games are saved in browser storage so an active game can be
    restored after a page refresh.
-   Active game state takes priority over unrelated app URLs when the
    application restores a session.
-   Same-origin browser tabs respond to local game session changes,
    including player progression, page changes, and game termination.
-   Online rooms use Firebase for authentication and realtime room data,
    with the Cloudflare backend handling server-side room operations.
-   Local browser-tab synchronisation does not mean that a local
    pass-and-play game is shared between separate devices.

## Project Limitations

-   Local pass-and-play games are intended for players sharing one
    device.
-   Cross-tab local game synchronisation works between tabs on the same
    browser origin; it does not provide cross-device local game
    synchronisation.
-   Online play depends on the Firebase and Cloudflare services being
    correctly configured and available.
-   This is an independent companion application. It does not replace
    the official Secret Hitler game or provide official game services.

## Disclaimer

Secret Hitler is a social deduction board game. This project is an
independent, fan-made companion application intended for personal and
entertainment use. It is not affiliated with or endorsed by the official
creators or publishers of Secret Hitler.

## License

MIT License

Copyright (c) 2026 Neelarnab Dutta

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

