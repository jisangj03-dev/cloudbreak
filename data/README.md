# Real rounds go here

`layouts.json` in this folder switches the game from sample layouts to positions from real professional rounds. Git ignores it on purpose: it would be derived from the GRID match data published for the Sky's The Limit 2026 hackathon, and that license does not allow redistribution. The submitted version was made without that data.

Format:

```json
{
  "layouts": [
    {
      "foes": [{ "x": 0.42, "y": 0.18 }],
      "allies": [{ "x": 0.61, "y": 0.55 }],
      "beacon": { "x": 0.5, "y": 0.3 },
      "story": "optional line shown after the round"
    }
  ]
}
```

`x` and `y` run from 0 to 1 across the playable area, with `y` pointing down. `beacon` is where the bomb is.
