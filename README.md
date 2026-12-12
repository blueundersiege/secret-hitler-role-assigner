# Secret Hitler Role Assigner

A browser-based companion application for setting up and managing
**Secret Hitler** games. The application supports local pass-and-play
games and online rooms for players joining from separate devices.

## Features

-   **Player Management** -- Add, select, remove, and reuse saved player
    names.
-   **Game Setup** -- Create games with 5--10 players.
-   **Automatic Role Assignment** -- Randomly distribute Liberal,
    Fascist, and Hitler roles according to the player count.
-   **Private Role Reveal** -- Reveal assigned roles through a
    press-and-hold animated card interaction.
-   **Team Information** -- Display teammate information according to
    the game's player-count rules.
-   **Local Game Board** -- Display players and manage affiliation
    investigations.
-   **Investigation Restrictions** -- Apply access restrictions based on
    player count and previous investigations.
-   **Online Rooms** -- Create and join rooms using a room code;
    participants claim an available player name.
-   **Online Game Synchronisation** -- Share online room and game state
    between connected players.
-   **Session Restoration** -- Restore active local or online sessions
    after refresh and prioritise an active session over unrelated
    application URLs.
-   **Cross-Tab Synchronisation** -- Synchronise local game progression
    and page changes between tabs on the same browser origin.
-   **Room Lifecycle Management** -- Handle online room exits and
    inactivity through the online backend.
-   **Responsive Design** -- Interface designed for desktop and mobile
    devices.

## Game Rules & Role Distribution

The application supports games with 5--10 players.

| Players | Liberals | Fascists | Hitler |
|:---:|:---:|:---:|:---:|
| 5 | 3 | 1 | 1 |
| 6 | 4 | 1 | 1 |
| 7 | 4 | 2 | 1 |
| 8 | 5 | 2 | 1 |
| 9 | 5 | 3 | 1 |
| 10 | 6 | 3 | 1 |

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
-   **Authentication & Realtime Database:** Firebase Authentication and
    Firebase Realtime Database
-   **Online Backend:** Cloudflare Workers
-   **Room Activity Database:** Cloudflare D1
-   **Frontend Deployment:** Vercel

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

4.  Configure Firebase:

    -   Create a Firebase project.
    -   Enable **Anonymous** sign-in in Firebase Authentication.
    -   Create a Firebase Realtime Database.
    -   Add the Firebase web-app configuration to the project's Firebase
        configuration file.
    -   Configure database rules appropriate for the application's room
        operations.

5.  Configure the Cloudflare backend:

    -   Deploy the Cloudflare Worker used by the application.
    -   Configure the Worker's required environment variables and D1
        database bindings.
    -   Ensure the frontend Worker endpoint matches the deployed Worker
        URL.

6.  Start the development server:

    ``` bash
    npm run dev
    ```

7.  Open the local URL shown in the terminal, usually:

    ``` text
    http://localhost:5173
    ```

### Production Build

Create an optimized production build:

``` bash
npm run build
```

Preview the production build locally:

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

For client-side routing, add a `vercel.json` file to the project root:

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

Online functionality also requires the Firebase project and Cloudflare
Worker/D1 backend to be deployed and configured. These services are
deployed separately from the Vercel frontend. Do not commit private
credentials or secrets to the repository.

## Session Behaviour & Limitations

-   Local games are saved in browser storage and can be restored after a
    page refresh.
-   Local game updates are synchronised between tabs on the same browser
    origin.
-   Local pass-and-play games are not synchronised between separate
    devices.
-   Online rooms use Firebase for authentication and realtime room data,
    with Cloudflare handling server-side room operations.
-   Online play depends on the Firebase and Cloudflare services being
    correctly configured and available.
-   Session restoration and cross-tab behaviour depend on browser
    storage being available and enabled.

## Disclaimer

Secret Hitler is a social deduction board game. This project is an
independent, fan-made companion application intended for personal and
entertainment use. It is not affiliated with or endorsed by the official
creators or publishers of Secret Hitler.

## License

MIT License

Copyright (c) 2026 Neelarnab Dutta

Permission is hereby granted, free of charge, to any person obtaining a
copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be included
in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
