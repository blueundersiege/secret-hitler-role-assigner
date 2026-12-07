function AddPlayer({ onAddPlayer }) {
  return (
    <form
      className="add-player-form"
      onSubmit={(event) => {
        event.preventDefault();

        const input = event.target.elements.playerName;
        const name = input.value.trim();

        if (name !== "") {
          onAddPlayer(name);
          input.value = "";
        }
      }}
    >
      <input
        type="text"
        name="playerName"
        placeholder="Enter player name..."
      />

      <button type="submit">+ Add Player</button>
    </form>
  );
}

export default AddPlayer;