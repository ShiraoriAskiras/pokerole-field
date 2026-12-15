Pokérole – Weather & Terrain
by Shiraori Askiras · Foundry VTT V13–V14 · Pokérole system 0.6.8+ · English / German

Weather, terrains, time of day and other battlefield effects, with the rules
applied automatically. Everything is stored per scene.

Support my work: https://ko-fi.com/shiraori_askiras

INSTALL
Paste this manifest URL into Foundry (Add-on Modules → Install Module):
https://github.com/ShiraoriAskiras/pokerole-field/releases/latest/download/module.json

SETTING THE FIELD (GM)
- One button in the scene controls opens the overview: weather, terrain,
  field effects, time of day, environment and environmental challenges.
- Durations count down with the combat rounds.
- Moves like Sunny Day, Reflect or Stealth Rock get an "activate" button in
  their chat card.

AUTOMATED
- Damage rolls: extra dice and reductions from weather and terrain, Reflect,
  Light Screen, type changes. The dialog shows every adjustment.
- Moves that fail in the weather, status protection (no Frozen in Sun …),
  stat bonuses, Trick Room, entry hazards and round damage.
- Night ends Sunny weather; optional Darkness challenge at night.
- Environmental challenges (rulebook p. 90–91), optional.

DISPLAY
Badges above the battlefield show what's active; click them to read the rules.
Optional visuals: Foundry's weather effects, colour filters and extra ambient
weather (no rule effects).

MACROS
game.modules.get("pokerole-field").api  (setWeather, setTerrain, addCondition, setTime …)
