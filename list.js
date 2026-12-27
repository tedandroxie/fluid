// Builds the panels on the games page from games.js.
(() => {
  const root = document.documentElement;
  const list = document.getElementById("games");
  const games = window.FLUID_GAMES || [];

  if (!games.length) {
    const notice = document.createElement("p");
    notice.className = "notice";
    notice.textContent = "No games yet. The first one is on its way.";
    list.replaceWith(notice);
    return;
  }

  for (const game of games) {
    const row = document.createElement(game.href ? "a" : "div");
    row.className = "game";
    if (game.href) row.href = game.href;

    const title = document.createElement("span");
    title.className = "game-title";
    title.textContent = game.title;
    const about = document.createElement("span");
    about.className = "game-about";
    about.textContent = game.about;
    row.append(title, " ", about);

    if (game.liquid) {
      const tint = () => root.style.setProperty("--liquid", game.liquid);
      const clear = () => root.style.removeProperty("--liquid");
      row.addEventListener("pointerenter", tint);
      row.addEventListener("pointerleave", clear);
      row.addEventListener("focus", tint);
      row.addEventListener("blur", clear);
    }

    const item = document.createElement("li");
    item.append(row);
    list.append(item);
  }
})();
