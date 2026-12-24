# Skerrylight

You keep a lighthouse for one night.

**[Play it in your browser](https://devjonny.github.io/midwinter-arcade/skerrylight/)**, or run it in your terminal.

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

## The browser version

It's the same `skerrylight.cs`, compiled to WebAssembly by the small project in `web/`. To build it, use .NET SDK 11:

```sh
dotnet workload install wasm-tools
dotnet publish web/skerrylight-web.csproj -c Release -o publish
```

The site is then in `publish/wwwroot`, and any static file server can host it. Pushes to `main` publish it to GitHub Pages.
