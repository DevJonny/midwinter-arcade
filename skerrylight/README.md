# Skerrylight

You keep a lighthouse for one night.

A real-time game for your terminal. A browser version is on its way.

![A lighthouse beam crossing dark water, picking out rocks and a small ship near the harbour](docs/screenshot.png)

Ships come in through the dark, and only you can see the rocks. A ship you light up finds its way for a few seconds, then it's sailing blind again. You have one beam, several ships and not enough oil. You track the ships you can't see by their bells, and the radio gives each new arrival's bearing in morse.

Lose three ships and you're relieved of the light. A full night takes nine minutes.

## In the terminal

You need the [.NET SDK](https://dotnet.microsoft.com/download), version 10 or later.

```sh
dotnet run skerrylight.cs                  # title screen
dotnet run skerrylight.cs -- gannet-ebb    # play a named night
dotnet run skerrylight.cs -- --help        # everything else
```

A window of about 120×38 or bigger works best. Headphones help, because the bells pan towards the ship.

| | |
|---|---|
| Aim the beam | mouse, or arrow keys |
| Long or wide beam | mouse wheel, or up and down |
| Shutter, to save oil | click, or space |
| Foghorn | `h` |

The same name always gives the same night, so you can replay one or challenge someone to it. The default is today's date.
