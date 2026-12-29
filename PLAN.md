# Fluid: site plan

A small, quiet website for playing games in the browser.

## The idea

The page is a body of liquid. The wordmark sits half in it, and the dot of the
"i" floats on the surface. A game
controller icon on the home page opens Games, a separate page below the surface:
the dot of the "i" leaps up, dives in, and the camera follows it down until it
splits into the game panels. Going home
merges them back into the dot, which pops up through the surface. Each game has its own liquid colour, and pointing at a game tints the whole page.

Behind it is a slowly drifting night sky with real constellations (the Big Dipper,
Cassiopeia, Orion and Cygnus), faintly reflected in the liquid. Stars near
the mouse lean in and connect to it. A nearly full moon lays a path of light on
the water, broken up by the waves. The whole surface is
simulated: each wave mirrors the stars or shows the dark below.

Everything else stays plain: one typeface, no cards, no tagline.

## Look

Sleek, dark and minimal. Black and grey, fine lines, lots of empty space.
Colour appears only when a game is pointed at.

| Token  | Value     | Use                                       |
| ------ | --------- | ----------------------------------------- |
| Air    | `#000000` | Above the surface                         |
| Liquid | `#0F1215` | Below the surface                         |
| Text   | `#F2F4F5` | Game names, wordmark above water, the dot |
| Muted  | `#929AA1` | Descriptions, wordmark underwater         |
| Tints  | `#34102A` `#111A4A` `#3A1808` | One deep colour per game |

Type is Gabarito. The wordmark is drawn in code, not set in a font.

## Structure

    index.html      home page: wordmark and the icon into Games
    games.html      the list of games
    play.html       the player: one game in a frame, with the back button
    styles.css      styles for every page
    fluid.js        liquid surface, wordmark, floating dot
    list.js         builds the panels on the games page
    transition.js   the dive between home and games
    open.js         a panel growing into its game, and shrinking back
    motion.js       animation speed and the reduced motion switch
    moon.js         the moon and the simulated water surface
    stars.js        the constellations behind both pages
    games.js        the list of games (the only file to edit when adding one)
    games/<slug>/   one self-contained folder per game

Plain HTML, CSS and JavaScript with no build step, so it can be hosted anywhere.

## Stages

1. Home page and games page (built)
2. First game: put it in `games/<slug>/` and replace a placeholder in `games.js`
3. Shared game frame: a way back to the home page, pause, restart, full screen
4. Best scores saved on the player's device
5. Launch: domain, hosting, share image, phone testing

## Adding a game

    { title: "Name", about: "What you do, in a few words.", href: "games/name/", liquid: "#34102A" }

Pick a very dark liquid, so the page stays dark and the text stays readable.
Leave out `href` and the game shows as coming soon.
