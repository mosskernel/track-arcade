# Specs

| Spec                                                                    | Status | Summary                                                                                              |
|-------------------------------------------------------------------------|--------|------------------------------------------------------------------------------------------------------|
| [0001 Game settings and player removal](0001-game-settings-and-player-removal.md) | Implemented | Lets the host set the target score and starting year, and remove players from the room. |
| [0002 Game modes and Timeline](0002-game-modes-and-timeline.md) | Implemented | Lets the host choose a game mode per game, and adds Timeline: placing each song in a shared row of songs in release order. |
| [0003 Lobby music in every game mode](0003-lobby-music-in-every-game-mode.md) | Implemented | Plays a Starting song in the lobby of every game mode, and starts Higher or Lower at its year. |
| [0004 notch Workspace and versioning](0004-notch-workspace-and-versioning.md) | Implemented | Lets contributors run every target with notch instead of Nx, and gives the server, web app and contracts their own versions, from which the product version follows. |
| [0005 Separate server and web images](0005-separate-server-and-web-images.md) | Implemented | Ships the server and the web app as two images behind Caddy on one origin, so updating one part leaves the other, and its running games, alone. |
