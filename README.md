# Secret Hitler Role Assigner

A browser-based role assignment and game management application for **Secret Hitler**, designed to make setting up and managing a game easier.

Players can create a game room, receive randomly assigned roles, privately reveal their identities, and use the game board to manage player investigations.

## Features

- **Player Management** – Add, select, remove, and reuse saved player names.
- **Game Room Creation** – Create a game with 5–10 players.
- **Automatic Role Assignment** – Randomly distribute Liberal, Fascist, and Hitler roles according to the player count.
- **Private Role Reveal** – Reveal assigned roles using a press-and-hold card interaction.
- **Team Information** – Display relevant teammate information according to the game's player-count rules.
- **Animated Cards** – Card-flipping animations for role reveals.
- **Game Board** – Manage players and conduct affiliation investigations.
- **Investigation Restrictions** – Apply access restrictions based on the number of players and previous investigations.
- **Responsive Design** – Interface designed for desktop and mobile devices.

## Game Rules & Role Distribution

The application supports games with 5–10 players.

| Players | Liberals | Fascists | Hitler |
|:---:|:---:|:---:|:---:|
| 5 | 3 | 1 | 1 |
| 6 | 4 | 1 | 1 |
| 7 | 4 | 2 | 1 |
| 8 | 5 | 2 | 1 |
| 9 | 5 | 3 | 1 |
| 10 | 6 | 3 | 1 |

### Team Knowledge

- **5–6 Players:** Hitler knows the Fascists, and the Fascists know Hitler and each other.
- **7–10 Players:** Fascists know Hitler and each other, while Hitler does not know the Fascists.

## Investigation System

The game board applies investigation restrictions based on the number of players:

- **5–8 Players:** After the first distinct affiliation check, unchecked players become permanently inaccessible. Previously checked players remain accessible.
- **9–10 Players:** After the first distinct check, unchecked players are temporarily locked for two minutes. After the second distinct check, the remaining unchecked players become permanently inaccessible. Previously checked players remain accessible.

## Technology Stack

- **Frontend:** React.js
- **Build Tool:** Vite
- **Styling:** CSS
- **Programming Language:** JavaScript
- **Deployment:** Vercel

## Getting Started

Follow these instructions to run the project locally.

### Prerequisites

Make sure you have installed:

- [Node.js](https://nodejs.org/)
- npm (included with Node.js)

### Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/YOUR_USERNAME/secret-hitler-role-assigner.git
   ```

2. Navigate to the project directory:

   ```bash
   cd secret-hitler-role-assigner
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open the local URL displayed in your terminal, usually:

   ```text
   http://localhost:5173
   ```

### Production Build

To generate an optimized production build:

```bash
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

The generated production files will be available in the `dist` directory.

## Deployment

This project can be deployed using [Vercel](https://vercel.com/).

1. Push the project to a GitHub repository.
2. Import the repository into Vercel.
3. Select **Vite** as the framework preset.
4. Set the build command to `npm run build`.
5. Set the output directory to `dist`.
6. Deploy the project.

For client-side routing, include a `vercel.json` file in the project root:

```json
{
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

## Project Limitations

- The application currently operates within a single browser session.
- Game state is maintained in application memory and is not persisted across page refreshes.
- Multiplayer synchronization between different devices is not currently implemented.
- Players need to share the same device to use the role assignment and reveal flow.

## Disclaimer

Secret Hitler is a social deduction board game. This project is an independent, fan-made companion application intended for personal and entertainment use. It is not affiliated with or endorsed by the official creators or publishers of Secret Hitler.

## License

No license has been specified yet. All rights are reserved by the repository owner unless a license is added.
